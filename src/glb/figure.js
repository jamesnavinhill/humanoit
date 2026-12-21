// Local GLB character figure backend: loads a character GLB from the local
// GLB library with its own skinned multi-mesh scene, skeleton, authored PBR
// materials, morph targets and embedded animation clips. Applies s.glb.
import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {installGrade} from '../genesis/grade.js'
import {glbCharacterBytes} from './assets.js'
import {glbCharacter} from './library.js'
import {defaultGlbState} from './state.js'

const SKIN_MATERIAL=/^(Head|Body|Arms|Legs|Fingernails|Toenails|Mouth Cavity|Mouth|Torso|Face|Ears|Lips|Genitalia|GNM Head)(-|$)/
const _v=new THREE.Vector3()
const clamp=(value,min,max)=>Math.min(max,Math.max(min,Number(value)||0))

export async function createGlbFigure(body){
  if(body.engine!=='glb')throw Error('Local GLB figure needs the glb engine.')
  const group=new THREE.Group()
  group.name='Local GLB character'
  const geometry={boundingBox:new THREE.Box3(),attributes:{position:{array:new Float32Array(0)}}}
  const gltfLoader=new GLTFLoader()
  gltfLoader.setMeshoptDecoder(MeshoptDecoder)
  let renderer=null
  let loadToken=0,character=null,record=null,gltf=null,model=null,loadingChar=null
  let mixer=null,actions=new Map(),currentAction=null,currentClip='',motionKey='',wasPlaying=false
  let restBones=[]
  let counts=null,current=null,lastLook=null,clayMaterial=null
  const skinGrades=[],skinMaterials=[],morphNames=[]

  const figure={
    body,group,geometry,
    get model(){return model},get character(){return character},get characterInfo(){return record},
    get ready(){return !!model},get counts(){return counts},get gltf(){return gltf},
    get morphNames(){return morphNames.slice()},
    get clips(){return Array.from(actions.keys())},
    get currentClip(){return currentClip},
    get animating(){return !!currentAction&&wasPlaying},
    attachRenderer(next){renderer=next},
    update,applyState,setCharacter,dispose,jointPositions,step,
    previewSurface(){},updatePolish(look){lastLook=look;applyState(current,look)},
    animateEyes(){return false},
    get jointNames(){return body.jointNames||[]},
    onCharacterReady:null,onCharacterError:null,
  }

  function resetCharacter(){
    for(const material of skinMaterials)material.userData.__riverGrade=null
    if(mixer){try{mixer.stopAllAction();if(model)mixer.uncacheRoot(model)}catch{}}
    const disposed=new Set()
    if(model){
      model.traverse(node=>{
        if(!node.isMesh)return
        if(node.userData?.__glbMaterial)delete node.userData.__glbMaterial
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
    model=null;gltf=null;record=null;character=null;counts=null;current=null
    mixer=null;actions=new Map();currentAction=null;currentClip='';motionKey='';wasPlaying=false;restBones=[]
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
    let headY=0,minY=Infinity,maxY=-Infinity
    const boneBox=new THREE.Box3()
    model.updateMatrixWorld(true)
    model.traverse(node=>{
      if(!node.isBone)return
      _v.setFromMatrixPosition(node.matrixWorld)
      boneBox.expandByPoint(_v)
      if(node.name==='head'||node.name==='head_091')headY=Math.max(headY,_v.y)
      minY=Math.min(minY,_v.y);maxY=Math.max(maxY,_v.y)
    })
    if(boneBox.isEmpty())return
    box.copy(boneBox)
    if(headY)box.max.y=Math.max(box.max.y,headY+0.19,1.73)
    else box.max.y=Math.max(box.max.y,box.min.y+1.75,1.75)
    box.min.y=Math.min(0,Number.isFinite(minY)?minY-0.03:0)
    box.min.x-=0.16;box.max.x+=0.16;box.min.z-=0.16;box.max.z+=0.16
    if(!Number.isFinite(box.min.x)||box.isEmpty())box.set(new THREE.Vector3(-0.5,0,-0.3),new THREE.Vector3(0.5,1.75,0.3))
  }

  function configureSkin(material){
    if(!material||skinMaterials.includes(material))return
    const name=material.name||''
    if(!SKIN_MATERIAL.test(name))return
    skinMaterials.push(material)
    if(material.userData.__glbBaseRoughness==null)material.userData.__glbBaseRoughness=Number.isFinite(material.roughness)?material.roughness:0.6
    if(!material.userData.__glbGrade){
      const c=installGrade(material,'skin')
      if(c)skinGrades.push(c)
    }
  }

  function applyViewport(look){
    const mode=look?.shade
    if(!clayMaterial)clayMaterial=new THREE.MeshStandardMaterial({name:'GLB clay',color:new THREE.Color(0.48,0.477,0.485),roughness:0.72})
    const clayLook=look?.clayShading??look?.pipelineSettings?.clay
    if(clayLook?.tint&&clayLook.tint!=='#b8b8b9')clayMaterial.color.set(clayLook.tint)
    else clayMaterial.color.setRGB(0.48,0.477,0.485)
    clayMaterial.roughness=(clayLook?.roughness??72)*0.01
    if(!model)return
    model.traverse(node=>{
      if(!node.isMesh)return
      if(mode==='clay'){
        node.userData.__glbMaterial??=node.material
        node.material=clayMaterial
      }else if(node.userData.__glbMaterial){
        node.material=node.userData.__glbMaterial
        delete node.userData.__glbMaterial
      }
      for(const material of [node.material].flat())if(material&&'wireframe' in material)material.wireframe=mode==='wire'
    })
  }

  function restoreRestBones(){
    for(const {node,position,quaternion,scale} of restBones){
      node.position.copy(position);node.quaternion.copy(quaternion);node.scale.copy(scale)
    }
  }

  function applyMotion(g){
    if(!mixer){return}
    const clips=Array.from(actions.keys())
    const requested=g.motion?.clip&&actions.has(g.motion.clip)?g.motion.clip:''
    const clip=requested||(record?.clips?.[0]?.name&&actions.has(record.clips[0].name)?record.clips[0].name:(clips[0]||''))
    const playing=!!g.motion?.playing
    const key=clip+'|'+(playing?1:0)
    if(key===motionKey)return
    const previousPlaying=wasPlaying
    const previousClip=currentClip
    motionKey=key
    const next=actions.get(clip)||null
    if(next!==currentAction){
      if(currentAction)currentAction.stop()
      currentAction=next
      currentClip=clip
      if(currentAction){currentAction.reset();currentAction.setLoop(THREE.LoopRepeat,Infinity);currentAction.clampWhenFinished=false}
      if(!playing)restoreRestBones()
    }
    if(currentAction){
      if(playing){
        currentAction.paused=false
        if(!currentAction.isRunning())currentAction.reset().play()
        else if(!previousPlaying||previousClip!==clip)currentAction.play()
      }else{
        currentAction.paused=true
      }
    }
    wasPlaying=playing
  }

  function applyState(g,look){
    if(!model||!g)return
    current=g;lastLook=look
    const morphs=g.morphs||{}
    model.traverse(node=>{
      if(!node.isMesh||!node.morphTargetDictionary)return
      const dict=node.morphTargetDictionary,influences=node.morphTargetInfluences||[]
      for(const key of Object.keys(dict))influences[dict[key]]=Number(morphs[key])||0
    })
    const skin=g.look?.skin||{}
    const tone=Number(skin.tone)||0,warmth=Number(skin.warmth)||0,saturation=Number.isFinite(Number(skin.saturation))?Number(skin.saturation):1
    const gloss=Math.max(0.2,Number(skin.gloss)||1)
    for(const c of skinGrades)c.uniforms.uGrade.value.set(tone,warmth,saturation,0)
    for(const material of skinMaterials){
      const base=material.userData.__glbBaseRoughness??0.6
      material.roughness=Math.max(0.06,Math.min(1,base/gloss))
    }
    applyViewport(look)
    applyMotion(g)
    model.updateMatrixWorld(true)
    updateBounds()
  }

  function captureRestBones(){
    restBones=[]
    model.traverse(node=>{
      if(!node.isBone)return
      restBones.push({node,position:node.position.clone(),quaternion:node.quaternion.clone(),scale:node.scale.clone()})
    })
  }

  async function loadCharacter(name,state){
    const info=glbCharacter(name)
    if(!info)throw Error('This character is not in the Local GLB library: '+name)
    const bytes=await glbCharacterBytes(name)
    const parsed=await gltfLoader.parseAsync(bytes,'')
    resetCharacter()
    character=name;record=info;gltf=parsed;model=parsed.scene
    model.name=info.name||name
    const bones=[],boneNames=new Set()
    model.traverse(node=>{
      if(node.isBone){bones.push(node);if(!boneNames.has(node.name))boneNames.add(node.name)}
      if(!node.isMesh)return
      node.castShadow=true;node.receiveShadow=true;node.frustumCulled=false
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
    captureRestBones()
    if(parsed.animations&&parsed.animations.length){
      mixer=new THREE.AnimationMixer(model)
      actions=new Map()
      for(const clip of parsed.animations){
        const action=mixer.clipAction(clip)
        action.loop=THREE.LoopRepeat
        action.clampWhenFinished=false
        actions.set(clip.name,action)
      }
    }
    group.add(model)
    model.updateMatrixWorld(true)
    updateBounds()
    counts=countFacts(model)
    applyState(state||defaultGlbState(name),lastLook)
    return figure
  }

  function update(frame,look){
    if(!frame?.glb)return
    const g=frame.glb
    if(!g.character){
      if(model)resetCharacter()
      return
    }
    if(character!==g.character||!model){
      if(loadingChar!==g.character){
        const token=++loadToken
        loadingChar=g.character
        loadCharacter(g.character,g).then(()=>{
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
    applyState(g,look)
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

  function step(dt){
    if(!mixer||!currentAction||!wasPlaying)return false
    mixer.update(dt)
    return true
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
