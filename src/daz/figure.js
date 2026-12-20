// DAZ Studio bridge figure backend: loads a character GLB exported through
// the local DAZ character bridge, with its skinned meshes, skeleton, exported
// morph targets, authored Daz material maps and skin grade. Applies s.daz.
import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {installGrade} from '../genesis/grade.js'
import {dazCharacterBytes} from './assets.js'
import {dazCharacter} from './library.js'

const SKIN_MATERIAL=/^(Head|Body|Arms|Legs|Fingernails|Toenails|Mouth Cavity|Mouth)(-|$)/
const _v=new THREE.Vector3()
const clamp=(value,min,max)=>Math.min(max,Math.max(min,Number(value)||0))

export async function createDazFigure(body){
  if(body.engine!=='daz')throw Error('DAZ figure needs the daz engine.')
  const group=new THREE.Group()
  group.name='DAZ Studio character'
  const geometry={boundingBox:new THREE.Box3(),attributes:{position:{array:new Float32Array(0)}}}
  const gltfLoader=new GLTFLoader()
  let renderer=null
  let loadToken=0,character=null,record=null,model=null,loadingChar=null
  let counts=null,current=null,lastLook=null,clayMaterial=null
  const skinGrades=[],skinMaterials=[],morphNames=[]

  const figure={
    body,group,geometry,
    get model(){return model},get character(){return character},get characterInfo(){return record},
    get ready(){return !!model},get counts(){return counts},
    get morphNames(){return morphNames.slice()},
    get animating(){return false},
    attachRenderer(next){renderer=next},
    update,applyState,setCharacter,dispose,jointPositions,
    step(){return false},previewSurface(){},updatePolish(look){lastLook=look;applyState(current,look)},
    animateEyes(){return false},
    get jointNames(){return body.jointNames||[]},
    onCharacterReady:null,onCharacterError:null,
  }

  function resetCharacter(){
    for(const material of skinMaterials)material.userData.__riverGrade=null
    const disposed=new Set()
    if(model){
      model.traverse(node=>{
        if(!node.isMesh)return
        if(node.userData?.__dazMaterial){delete node.userData.__dazMaterial}
        if(node.geometry)disposed.add(node.geometry)
        for(const material of [node.material].flat()){
          if(!material)continue
          disposed.add(material)
          for(const value of Object.values(material))if(value&&value.isTexture)disposed.add(value)
        }
      })
      model.removeFromParent()
    }
    for(const item of disposed){try{item.dispose()}catch{}}
    if(clayMaterial){clayMaterial.dispose();clayMaterial=null}
    skinGrades.length=0;skinMaterials.length=0;morphNames.length=0
    model=null;record=null;character=null;counts=null;current=null
    body.jointNames=[];body.parents=[]
    geometry.boundingBox.makeEmpty()
  }

  function countFacts(root){
    const meshes=new Set(),materials=new Set(),textures=new Set()
    let triangles=0,bones=0
    root.traverse(node=>{
      if(!node.isMesh)return
      meshes.add(node.name.replace(/_(\d+)$/,'').replace(/\.\d+$/,''))
      const geo=node.geometry
      triangles+=geo.index?geo.index.count/3:(geo.attributes.position?.count||0)/3
      if(node.isSkinnedMesh&&node.skeleton)bones=Math.max(bones,node.skeleton.bones.length)
      for(const material of [node.material].flat()){
        if(!material)continue
        materials.add(material)
        for(const value of Object.values(material))if(value&&value.isTexture)textures.add(value)
      }
    })
    return {meshes:meshes.size,materials:materials.size,textures:textures.size,triangles:Math.round(triangles),bones}
  }

  function updateBounds(){
    if(!model)return
    const box=geometry.boundingBox
    box.makeEmpty()
    let headY=0,minY=Infinity
    const boneBox=new THREE.Box3()
    model.traverse(node=>{
      if(!node.isBone)return
      _v.setFromMatrixPosition(node.matrixWorld)
      boneBox.expandByPoint(_v)
      if(node.name==='head')headY=Math.max(headY,_v.y)
      minY=Math.min(minY,_v.y)
    })
    if(boneBox.isEmpty())return
    box.copy(boneBox)
    if(headY)box.max.y=Math.max(box.max.y,headY+0.13)
    else box.max.y=Math.max(box.max.y,box.min.y+1.75)
    box.min.y=Math.min(0,Number.isFinite(minY)?minY-0.03:0)
    box.min.x-=0.14;box.max.x+=0.14;box.min.z-=0.16;box.max.z+=0.16
    if(!Number.isFinite(box.min.x)||box.isEmpty())box.set(new THREE.Vector3(-0.5,0,-0.3),new THREE.Vector3(0.5,1.75,0.3))
  }

  function configureSkin(material){
    if(!material||skinMaterials.includes(material))return
    const name=material.name||''
    if(!SKIN_MATERIAL.test(name))return
    skinMaterials.push(material)
    if(material.userData.__dazBaseRoughness==null)material.userData.__dazBaseRoughness=Number.isFinite(material.roughness)?material.roughness:0.6
    if(!material.userData.__dazGrade){
      const c=installGrade(material,'skin')
      if(c)skinGrades.push(c)
    }
  }

  function applyViewport(look){
    const mode=look?.shade
    if(!clayMaterial)clayMaterial=new THREE.MeshStandardMaterial({name:'DAZ clay',color:new THREE.Color(0.48,0.477,0.485),roughness:0.72})
    const clayLook=look?.clayShading??look?.pipelineSettings?.clay
    if(clayLook?.tint&&clayLook.tint!=='#b8b8b9')clayMaterial.color.set(clayLook.tint)
    else clayMaterial.color.setRGB(0.48,0.477,0.485)
    clayMaterial.roughness=(clayLook?.roughness??72)*0.01
    if(!model)return
    model.traverse(node=>{
      if(!node.isMesh)return
      if(mode==='clay'){
        node.userData.__dazMaterial??=node.material
        node.material=clayMaterial
      }else if(node.userData.__dazMaterial){
        node.material=node.userData.__dazMaterial
        delete node.userData.__dazMaterial
      }
      for(const material of [node.material].flat())if(material&&'wireframe' in material)material.wireframe=mode==='wire'
    })
  }

  function applyState(d,look){
    if(!model||!d)return
    current=d;lastLook=look
    const morphs=d.morphs||{}
    model.traverse(node=>{
      if(!node.isMesh||!node.morphTargetDictionary)return
      const dict=node.morphTargetDictionary,influences=node.morphTargetInfluences||[]
      for(const key of Object.keys(dict))influences[dict[key]]=Number(morphs[key])||0
    })
    const skin=d.look?.skin||{}
    const tone=Number(skin.tone)||0,warmth=Number(skin.warmth)||0,saturation=Number.isFinite(Number(skin.saturation))?Number(skin.saturation):1
    const gloss=Math.max(0.2,Number(skin.gloss)||1)
    for(const c of skinGrades)c.uniforms.uGrade.value.set(tone,warmth,saturation,0)
    for(const material of skinMaterials){
      const base=material.userData.__dazBaseRoughness??0.6
      material.roughness=Math.max(0.06,Math.min(1,base/gloss))
    }
    applyViewport(look)
    model.updateMatrixWorld(true)
    updateBounds()
  }

  async function loadCharacter(name,state){
    const info=dazCharacter(name)
    if(!info)throw Error('This character is not in the DAZ character bridge: '+name)
    const bytes=await dazCharacterBytes(name)
    const gltf=await gltfLoader.parseAsync(bytes,'')
    resetCharacter()
    character=name;record=info;model=gltf.scene
    model.name=info.name||name
    const bones=[],boneNames=new Set()
    model.traverse(node=>{
      if(node.isBone){bones.push(node);if(!boneNames.has(node.name)){boneNames.add(node.name)}}
      if(!node.isMesh)return
      node.castShadow=true;node.receiveShadow=true;node.frustumCulled=true
      for(const material of [node.material].flat())configureSkin(material)
      if(node.morphTargetDictionary&&node.morphTargetInfluences){
        for(const key of Object.keys(node.morphTargetDictionary)){
          node.morphTargetInfluences[node.morphTargetDictionary[key]]=0
          if(!morphNames.includes(key))morphNames.push(key)
        }
      }
    })
    const names=[],parents=[],index=new Map()
    for(const bone of bones)if(!index.has(bone.name)){index.set(bone.name,names.length);names.push(bone.name);parents.push(-1)}
    for(const bone of bones){
      const i=index.get(bone.name)
      if(i==null||parents[i]!==-1)continue
      let parent=bone.parent
      while(parent&&!parent.isBone)parent=parent.parent
      parents[i]=parent&&index.has(parent.name)?index.get(parent.name):-1
    }
    body.jointNames=names;body.parents=parents
    group.add(model)
    model.updateMatrixWorld(true)
    // Center the character horizontally and stand it on the floor plane.
    let headY=0,minY=Infinity
    const box=new THREE.Box3()
    model.traverse(node=>{
      if(!node.isBone)return
      _v.setFromMatrixPosition(node.matrixWorld)
      box.expandByPoint(_v)
      if(node.name==='head')headY=Math.max(headY,_v.y)
      minY=Math.min(minY,_v.y)
    })
    if(!box.isEmpty()){
      const cx=(box.min.x+box.max.x)/2,cz=(box.min.z+box.max.z)/2,floor=Number.isFinite(minY)?minY-0.02:0
      if(Math.abs(cx)>0.05||Math.abs(cz)>0.05||Math.abs(floor)>0.05){
        model.position.x-=cx;model.position.z-=cz;model.position.y-=floor
        model.updateMatrixWorld(true)
      }
    }
    updateBounds()
    counts=countFacts(model)
    applyState(state||{version:1,character:name,morphs:{},look:{}},lastLook)
    return figure
  }

  function update(frame,look){
    if(!frame?.daz)return
    const d=frame.daz
    if(!d.character){
      if(model)resetCharacter()
      return
    }
    if(character!==d.character||!model){
      if(loadingChar!==d.character){
        const token=++loadToken
        loadingChar=d.character
        loadCharacter(d.character,d).then(()=>{
          if(token!==loadToken)return
          loadingChar=null
          figure.onCharacterReady?.()
        }).catch(error=>{
          if(token!==loadToken)return
          loadingChar=null
          figure.onCharacterError?.(error)
        })
      }
      return
    }
    applyState(d,look)
    frame.joints=jointPositions()
  }

  function jointPositions(){
    const names=body.jointNames||[]
    const out=new Float32Array(names.length*3)
    if(!model)return out
    for(let i=0;i<names.length;i++){
      const bone=model.getObjectByName(names[i])
      if(!bone)continue
      _v.setFromMatrixPosition(bone.matrixWorld)
      out[i*3]=_v.x;out[i*3+1]=_v.y;out[i*3+2]=_v.z
    }
    return out
  }

  async function setCharacter(name,state){
    const token=++loadToken
    loadingChar=name
    try{
      await loadCharacter(name,state)
      if(token===loadToken)loadingChar=null
      return true
    }catch(error){if(token===loadToken)loadingChar=null;throw error}
  }

  function dispose(){
    loadToken++
    resetCharacter()
    group.removeFromParent();group.clear()
  }

  figure.jointPositions=()=>{if(model)model.updateMatrixWorld(true);return jointPositions()}
  figure.applyState=applyState
  figure.loadCharacter=loadCharacter
  figure._setCamera=()=>{}
  return figure
}
