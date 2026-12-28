// Local GLB character figure backend: loads a character GLB from the local
// GLB library with its own skinned multi-mesh scene, skeleton, authored PBR
// materials, morph targets, hair/eye/garment metadata and embedded animation
// clips. Applies s.glb.
import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {installGrade,measureEyeMap,measureSingleEyeMap} from '../genesis/grade.js'
import {glbCharacterBytes} from './assets.js'
import {glbCharacter} from './library.js'
import {defaultGlbState} from './state.js'
import {GNM_FACE_SHAPE_COEFF} from './face-sculpt.js'
import {GNM_BODY_FACE_SHAPE_COEFF} from './face-sculpt-body.js'
import {GLB_BODY_DIALS,GLB_BODY_VOLUME,GLB_BODY_SCULPT} from './controls.js'
import {gnmBodyMorphWeights} from '../kernel/standards/gnm.js'
import {optimizeGlbBytes} from '../kernel/standards/gltf-optimize.js'
import {reencodeGlbImages} from './image-reencode.js'
import {createFreehandSculpt} from '../sculpt/freehand.js'

const SKIN_MATERIAL=/^(Head|Body|Arms|Legs|Fingernails|Toenails|Mouth Cavity|Mouth|Torso|Face|Ears|Lips|Genitalia|EyeSocket|GNM Head|GNM Body)(-|$)/
const LASH_HEX={Black:'#000000',Brown:'#3a2214',Blonde:'#8a6a3a',Auburn:'#6b1f1f'}
const GAZE_AXIS_Y=new THREE.Vector3(0,1,0),GAZE_AXIS_X=new THREE.Vector3(1,0,0)
const DOWN_AXIS=new THREE.Vector3(0,-1,0)
const _v=new THREE.Vector3(),_v2=new THREE.Vector3(),_v3=new THREE.Vector3()
const _q=new THREE.Quaternion(),_qy=new THREE.Quaternion(),_qx=new THREE.Quaternion(),_qd=new THREE.Quaternion()
const clamp=(value,min,max)=>Math.min(max,Math.max(min,Number(value)||0))
const hexCss=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)?value.toLowerCase():'#ffffff'
const baseName=node=>(node.name||'').replace(/_\\d+$/,'').replace(/\\.\\d+$/,'')

const SWAY_COMMON='uniform float uSwayTime; uniform float uSwayAmp; uniform float uSwayKind;'
const SWAY_GLSL=`
  {
    float swayW = smoothstep(1.58, 1.02, transformed.y);
    float clothW = smoothstep(1.28, 0.05, transformed.y) * 0.45;
    float w = mix(swayW, clothW, uSwayKind);
    transformed.x += sin(uSwayTime * 2.1 + transformed.y * 5.0) * uSwayAmp * w;
    transformed.z += cos(uSwayTime * 1.65 + transformed.y * 4.2) * uSwayAmp * w * 0.75;
  }
`
function installSway(material,kind){
  if(!material||material.userData.__glbSway)return material?.userData?.__glbSway||null
  const uniforms={uSwayTime:{value:0},uSwayAmp:{value:0},uSwayKind:{value:kind==='cloth'?1:0}}
  const previousCompile=material.onBeforeCompile
  material.onBeforeCompile=(shader,renderer)=>{
    if(previousCompile&&previousCompile!==THREE.Material.prototype.onBeforeCompile)previousCompile(shader,renderer)
    for(const [key,uniform] of Object.entries(uniforms))shader.uniforms[key]=uniform
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\n'+SWAY_COMMON)
      .replace('#include <skinning_vertex>','#include <skinning_vertex>\n'+SWAY_GLSL)
  }
  const prevKey=material.customProgramCacheKey?.bind(material)
  material.customProgramCacheKey=()=>(prevKey?prevKey():'')+'|glb-sway|'+kind
  material.needsUpdate=true
  const controller={kind,material,uniforms}
  material.userData.__glbSway=controller
  return controller
}

export async function createGlbFigure(body){
  if(body.engine!=='glb')throw Error('Local GLB figure needs the glb engine.')
  const group=new THREE.Group()
  group.name='Local GLB character'
  const geometry={boundingBox:new THREE.Box3(),attributes:{position:{array:new Float32Array(0)}}}
  const gltfLoader=new GLTFLoader()
  gltfLoader.setMeshoptDecoder(MeshoptDecoder)
  let renderer=null
  let loadToken=0,character=null,record=null,gltf=null,model=null,loadingChar=null
  let mixer=null,actions=new Map(),currentAction=null,currentClip='',wasPlaying=false,finished=false,lastSeek=-1
  let restBones=[],restByBone=new Map(),eyeRig=null,fingerRig=[],toeRig=[],handBones=[],footBones=[],swayTime=0
  let rigRoles={},faceBones={},headRig=null,aliveBones=[]
let activeHumanoid={}
  let restModelPos=new THREE.Vector3(),restModelScale=new THREE.Vector3(1,1,1),restFootMinY=0,baseMeasure=null,hasIdentityMorphs=false,hasFaceIdentityMorphs=false,hasBodyMorphs=false
  let groundMarkers=[],restGroundY=0,groundLift=0,groundBaseY=0
  let customClipSignature='',customClipMeta=new Map()
  let voice={audio:null,meta:null,wasPlaying:false,lastOffset:0}
  let sculptTool=null,sculptSignature=''
  let counts=null,current=null,lastLook=null,clayMaterial=null
  const skinGrades=[],skinMaterials=[],morphNames=[]
  const hairParts=new Map(),hairMaterials=[],lashMaterials=[],browMaterials=[],lashMeshes=[],browMeshes=[]
  const eyeGrades=[],wetMaterials=[],lashGrades=[],teethGrades=[],lipDyes=[]
  const garmentSlots=new Map(),garmentMaterials=[],dyeControls=[],garmentSlotByMaterial=new Map()
  const swayControllers=[]
  let materialByName=new Map()

  const figure={
    body,group,geometry,
    get model(){return model},get character(){return character},get characterInfo(){return record},
    get ready(){return !!model},get counts(){return counts},get gltf(){return gltf},
    get morphNames(){return morphNames.slice()},
    get clips(){return Array.from(actions.keys())},
    get currentClip(){return currentClip},
    get clipInfo(){return Array.isArray(record?.clips)?record.clips:[]},
    get customClipNames(){return Array.from(customClipMeta.keys())},
    get customClipInfo(){return Array.from(customClipMeta.values())},
    get voiceLoaded(){return !!voice.audio},get voiceMeta(){return voice.meta},
    get voicePlaying(){return !!(voice.audio&&!voice.audio.paused)},get voiceTime(){return voice.audio?.currentTime||0},
    get sculptMesh(){return sculptTool?.mesh||null},
    get groundLift(){return groundLift},
    get actionTime(){return currentAction?currentAction.time:0},
    get clipDuration(){return currentAction?.getClip?.()?.duration||0},
    get finished(){return finished},
    get animating(){return !!currentAction&&wasPlaying&&!currentAction.paused&&currentAction.isRunning()},
    get dynamicsActive(){return swayControllers.some(c=>c.uniforms.uSwayAmp.value>0.00001)},
    get hasHair(){return hairParts.size>0},
    get hasClothing(){return garmentSlots.size>0},
    get hairPartNames(){return Array.from(hairParts.keys())},
    get garments(){return Array.from(garmentSlots.values()).map(({id,name,object,materials,colors})=>({id,name,object,materials,colors:{...colors}}))},
    bodyMeasurements,faceMeasurements,exportRiggedGlb,analyzeContacts,setVoiceAudio,
    attachRenderer(next){renderer=next},
    update,applyState,setCharacter,dispose,jointPositions,step,
    previewSurface(){},updatePolish(look){lastLook=look;applyState(current,look)},
    animateEyes(){return false},
    get jointNames(){return body.jointNames||[]},
    onCharacterReady:null,onCharacterError:null,
  }

  function resetCharacter(){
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
    hairParts.clear();hairMaterials.length=0;lashMaterials.length=0;browMaterials.length=0
    lashMeshes.length=0;browMeshes.length=0
    eyeGrades.length=0;wetMaterials.length=0;lashGrades.length=0;teethGrades.length=0;lipDyes.length=0
    garmentSlots.clear();garmentMaterials.length=0;dyeControls.length=0;garmentSlotByMaterial.clear()
    swayControllers.length=0
    materialByName=new Map()
    model=null;gltf=null;record=null;character=null;counts=null;current=null
    mixer=null;actions=new Map();currentAction=null;currentClip='';wasPlaying=false;finished=false;lastSeek=-1
    restBones=[];restByBone=new Map();eyeRig=null;fingerRig=[];toeRig=[];handBones=[];footBones=[];swayTime=0;aliveBones=[]
    rigRoles={};faceBones={};headRig=null
    restModelPos=new THREE.Vector3();restModelScale=new THREE.Vector3(1,1,1);restFootMinY=0;baseMeasure=null;hasIdentityMorphs=false;hasFaceIdentityMorphs=false;hasBodyMorphs=false
    groundMarkers=[];restGroundY=0;groundLift=0;groundBaseY=0
    customClipSignature='';customClipMeta=new Map()
    if(voice.audio){try{voice.audio.pause();voice.audio.src=''}catch{}}
    voice={audio:null,meta:null,wasPlaying:false,lastOffset:0}
    sculptTool=null;sculptSignature=''
    body.jointNames=[];body.parents=[]
    geometry.boundingBox.makeEmpty()
  }

  function countFacts(root){
    const meshes=new Set(),materials=new Set(),textures=new Set()
    let triangles=0,bones=0
    root.traverse(node=>{
      if(!node.isMesh)return
      meshes.add(baseName(node))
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

  function configureEyes(material){
    if(!material)return
    const name=material.name||''
    const singleEye=name==='GNM Left Eye'||name==='GNM Right Eye'
    if((name==='Irises'||singleEye)&&!eyeGrades.some(c=>c.material===material)){
      if(material.userData.__glbBaseRoughness==null)material.userData.__glbBaseRoughness=Number.isFinite(material.roughness)?material.roughness:0.5
      const c=installGrade(material,'eye')
      if(c){
        c.uniforms.uEyeMap.value.set(0.249,0.252,0.748,0.250)
        c.uniforms.uEyePupil.value.set(0.046,1)
        try{
          const image=material.map?.image
          if(image&&image.width&&image.height){
            if(singleEye){
              const measured=measureSingleEyeMap(image)
              if(measured){
                c.uniforms.uEyeMap.value.set(measured.center[0],measured.center[1],measured.center[0],measured.center[1])
                c.uniforms.uEyePupil.value.set(measured.radius,1)
              }
            }else{
              const measured=measureEyeMap(image)
              if(measured?.found>=2){
                c.uniforms.uEyeMap.value.set(...measured.centers)
                c.uniforms.uEyePupil.value.set(measured.radius,1)
              }
            }
          }
        }catch{}
        eyeGrades.push(c)
      }
    }
    if((singleEye||/^(Cornea|GNM Left Cornea|GNM Right Cornea|EyeMoisture|EyeMoisture_Lash)$/.test(name))&&!wetMaterials.includes(material)){
      if(material.userData.__glbBaseRoughness==null)material.userData.__glbBaseRoughness=Number.isFinite(material.roughness)?material.roughness:0.4
      wetMaterials.push(material)
    }
    if(name==='Eyelashes'&&!lashGrades.some(c=>c.material===material)){
      const c=installGrade(material,'tint')
      if(c){lashGrades.push(c);lashMaterials.push(material)}
    }
    if(name==='Brows01'&&!browMaterials.includes(material))browMaterials.push(material)
  }

  function configureFeatures(material){
    if(!material)return
    const name=material.name||''
    if(/^(Teeth|GNM Upper Teeth|GNM Lower Teeth)$/.test(name)&&!teethGrades.some(c=>c.material===material)){
      if(material.userData.__glbBaseRoughness==null)material.userData.__glbBaseRoughness=Number.isFinite(material.roughness)?material.roughness:0.5
      const c=installGrade(material,'whiten')
      if(c)teethGrades.push(c)
    }
    if(/^Lips$/.test(name)&&!lipDyes.some(c=>c.material===material)){
      if(material.userData.__glbBaseRoughness==null)material.userData.__glbBaseRoughness=Number.isFinite(material.roughness)?material.roughness:0.5
      const c=installGrade(material,'dye')
      if(c)lipDyes.push(c)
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

  function ellipseCirc(w,d){
    const a=Math.max(w,1e-5)/2,b=Math.max(d,1e-5)/2
    const h=Math.pow((a-b)/(a+b),2)
    return Math.PI*(a+b)*(1+3*h/(10+Math.sqrt(Math.max(0,4-3*h))))
  }
  function captureBodyData(){
    if(!model)return
    model.updateMatrixWorld(true)
    restModelPos.copy(model.position)
    restModelScale.copy(model.scale)
    restFootMinY=Infinity
    for(const {bone} of footBones){
      _v.setFromMatrixPosition(bone.matrixWorld)
      if(_v.y<restFootMinY)restFootMinY=_v.y
    }
    if(!Number.isFinite(restFootMinY))restFootMinY=0
    const points=[]
    model.traverse(node=>{
      if(!node.isMesh||!node.geometry?.attributes?.position)return
      const pos=node.geometry.attributes.position
      const step=Math.max(1,Math.floor(pos.count/1800))
      const v=new THREE.Vector3()
      for(let i=0;i<pos.count;i+=step){
        if(typeof node.getVertexPosition==='function'){
          try{node.getVertexPosition(i,v)}catch{v.fromBufferAttribute(pos,i)}
        }else v.fromBufferAttribute(pos,i)
        v.applyMatrix4(node.matrixWorld)
        points.push([v.x,v.y,v.z])
      }
    })
    const height=points.length?Math.max(...points.map(p=>p[1]))-Math.min(...points.map(p=>p[1])):1.73
    const bands={chest:[0.69,0.76],waist:[0.59,0.65],hips:[0.50,0.57],thigh:[0.335,0.415],calf:[0.16,0.245]}
    const torso=[],legs=[]
    model.traverse(node=>{
      if(!node.isMesh||!node.geometry?.attributes?.position)return
      const names=[node.material].flat().filter(Boolean).map(m=>m.name||'')
      const isTorso=names.some(n=>/^(Torso|Body)$/i.test(n))
      const isLegs=names.some(n=>/^Legs$/i.test(n))
      if(!isTorso&&!isLegs)return
      const pos=node.geometry.attributes.position
      const step=Math.max(1,Math.floor(pos.count/1400))
      const v=new THREE.Vector3()
      for(let i=0;i<pos.count;i+=step){
        if(typeof node.getVertexPosition==='function'){
          try{node.getVertexPosition(i,v)}catch{v.fromBufferAttribute(pos,i)}
        }else v.fromBufferAttribute(pos,i)
        v.applyMatrix4(node.matrixWorld)
        if(isTorso)torso.push([v.x,v.y,v.z])
        if(isLegs)legs.push([v.x,v.y,v.z])
      }
    })
    const bandCirc=(list,y0,y1)=>{
      let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,count=0
      for(const [x,y,z] of list){
        if(y<y0||y>y1)continue
        if(x<minX)minX=x;if(x>maxX)maxX=x;if(z<minZ)minZ=z;if(z>maxZ)maxZ=z;count++
      }
      if(count<8)return 0
      return ellipseCirc(maxX-minX,maxZ-minZ)
    }
    const circ=(list,key)=>{
      if(!list.length)return 0
      const [a,b]=bands[key];const y0=a*height,y1=b*height
      if(key==='thigh'||key==='calf'){
        const left=list.filter(p=>p[0]>=0),right=list.filter(p=>p[0]<0)
        const a1=bandCirc(left,y0,y1),a2=bandCirc(right,y0,y1)
        if(a1&&a2)return (a1+a2)/2
        return a1||a2||0
      }
      return bandCirc(list,y0,y1)
    }
    const wp=bone=>bone?bone.getWorldPosition(new THREE.Vector3()):null
    const dist=(a,b)=>{const p=wp(a),q=wp(b);return p&&q?p.distanceTo(q):0}
    let headRestY=height*0.89
    if(rigRoles.head){
      _v.setFromMatrixPosition(rigRoles.head.matrixWorld);headRestY=_v.y
    }
    baseMeasure={
      height,
      headRestY,
      crownOffset:Math.max(0.05,height-headRestY),
      chest:circ(torso,'chest')||height*0.52,
      waist:circ(torso,'waist')||height*0.42,
      hips:circ(torso,'hips')||height*0.58,
      thigh:circ(legs,'thigh')||height*0.33,
      calf:circ(legs,'calf')||height*0.22,
      shoulders:dist(rigRoles.lUpper,rigRoles.rUpper)*1.25||height*0.21,
      armLength:dist(rigRoles.lUpper,rigRoles.lForearm)+dist(rigRoles.lForearm,rigRoles.lHand),
      legLength:dist(rigRoles.lThigh,rigRoles.lShin)+dist(rigRoles.lShin,rigRoles.lFoot),
      neckLength:dist(rigRoles.neckLower,rigRoles.head),
    }
  }

  function measuredHeight(bp){
    if(!baseMeasure)return 0
    if(hasBodyMorphs)return baseMeasure.height*bp.heightScale
      +(bp.legS-1)*baseMeasure.legLength
      +(bp.torsoY-1)*baseMeasure.height*0.28
      +(bp.neckS-1)*baseMeasure.neckLength
      +(bp.headS-1)*baseMeasure.crownOffset
    if(rigRoles.head){
      _v.setFromMatrixPosition(rigRoles.head.matrixWorld)
      return _v.y+baseMeasure.crownOffset*bp.heightScale*bp.headS
    }
    return baseMeasure.height*bp.heightScale
  }

  function bodyMeasurements(){
    if(!model||!baseMeasure)return []
    model.updateMatrixWorld(true)
    const bp=bodyParams(current||{})
    const height=measuredHeight(bp)
    const cm=v=>Math.round(Math.max(0,v)*1000)/10
    const rows=[
      {id:'height',label:'Height',value:cm(height),unit:'cm'},
      {id:'shoulders',label:'Shoulder width',value:cm(baseMeasure.shoulders*bp.sx),unit:'cm'},
      {id:'chest',label:'Chest',value:cm(baseMeasure.chest*Math.sqrt(Math.max(0.05,bp.sx*bp.sz))*(1+0.06*bp.bustVol)),unit:'cm'},
      {id:'waist',label:'Waist',value:cm(baseMeasure.waist*Math.sqrt(Math.max(0.05,bp.wx*bp.wz))),unit:'cm'},
      {id:'hips',label:'Hips',value:cm(baseMeasure.hips*Math.sqrt(Math.max(0.05,bp.hx*bp.hz))),unit:'cm'},
      {id:'thigh',label:'Thigh',value:cm(baseMeasure.thigh*bp.thighV),unit:'cm'},
      {id:'calf',label:'Calf',value:cm(baseMeasure.calf*bp.calfV),unit:'cm'},
      {id:'arm',label:'Arm length',value:cm(baseMeasure.armLength*bp.armS),unit:'cm'},
      {id:'leg',label:'Leg length',value:cm(baseMeasure.legLength*bp.legS),unit:'cm'},
      {id:'neck',label:'Neck length',value:cm(baseMeasure.neckLength*bp.neckS),unit:'cm'},
    ]
    return rows
  }

  function faceMeasurements(){
    if(!model)return []
    model.updateMatrixWorld(true)
    const bp=bodyParams(current||{})
    const wp=bone=>bone?bone.getWorldPosition(new THREE.Vector3()):null
    const dist=(a,b)=>{const p=wp(a),q=wp(b);return p&&q?p.distanceTo(q)*1000:0}
    const lEye=eyeRig?.l?.bone,rEye=eyeRig?.r?.bone
    const midEye=(()=>{
      const a=wp(lEye),b=wp(rEye)
      if(!a||!b)return null
      return a.add(b).multiplyScalar(0.5)
    })()
    const chin=wp(faceBones.Chin_0112?.bone)||wp(faceBones.lowerJaw_093?.bone)
    let eyeToChin=0
    if(midEye&&chin)eyeToChin=midEye.distanceTo(chin)*1000
    const height=measuredHeight(bp)
    const mm=v=>Math.round(Math.max(0,v)*10)/10
    return [
      {id:'ipd',label:'Interpupillary',value:mm(dist(lEye,rEye)),unit:'mm'},
      {id:'browChin',label:'Brow to chin',value:mm(dist(faceBones.CenterBrow_0126?.bone,chin?faceBones.Chin_0112?.bone:null)),unit:'mm'},
      {id:'eyeChin',label:'Eye line to chin',value:mm(eyeToChin),unit:'mm'},
      {id:'midface',label:'Midface width',value:mm(dist(faceBones.lCheekUpper_0148?.bone,faceBones.rCheekUpper_0149?.bone)),unit:'mm'},
      {id:'earSpan',label:'Ear span',value:mm(dist(faceBones.lEar_0167?.bone,faceBones.rEar_0168?.bone)),unit:'mm'},
      {id:'headHeight',label:'Head height',value:Math.round(Math.max(0,height)*100)/10,unit:'cm'},
    ]
  }

  function analyzeContacts(name){
    if(!mixer)return null
    const action=actions.get(name)
    if(!action)return null
    const clip=action.getClip()
    const duration=clip.duration||0
    const savedAction=currentAction,savedClip=currentClip,savedWas=wasPlaying,savedLastSeek=lastSeek
    const savedTime=action.time,savedPaused=action.paused,savedLoop=action.loop,savedClamp=action.clampWhenFinished,savedScale=action.getEffectiveTimeScale()
    if(savedAction&&savedAction!==action){try{savedAction.stop()}catch{}}
    action.reset();action.loop=THREE.LoopRepeat;action.clampWhenFinished=false;action.paused=true;action.setEffectiveTimeScale(1);action.setEffectiveWeight(1);action.play()
    const steps=Math.max(8,Math.min(48,Math.round(duration*24)||24))
    let leftContact=0,rightContact=0,minClear=Infinity,maxLowest=0
    const samples=[]
    const rest=restFootMinY
    for(let i=0;i<steps;i++){
      const t=duration*i/steps
      action.time=t
      mixer.update(0)
      model.updateMatrixWorld(true)
      const l=rigRoles.lFoot?rigRoles.lFoot.getWorldPosition(new THREE.Vector3()).y:rest
      const r=rigRoles.rFoot?rigRoles.rFoot.getWorldPosition(new THREE.Vector3()).y:rest
      const cl=(l-rest)*1000,cr=(r-rest)*1000
      if(cl<=10)leftContact++
      if(cr<=10)rightContact++
      minClear=Math.min(minClear,cl,cr)
      maxLowest=Math.max(maxLowest,Math.min(cl,cr))
      samples.push({t:Math.round(t*1000)/1000,left:Math.round(cl*10)/10,right:Math.round(cr*10)/10})
    }
    action.stop();action.paused=true;action.time=savedTime;action.loop=savedLoop;action.clampWhenFinished=savedClamp;action.setEffectiveTimeScale(savedScale)
    currentAction=savedAction;currentClip=savedClip;wasPlaying=savedWas;lastSeek=savedLastSeek
    if(savedAction){
      savedAction.reset();savedAction.paused=savedPaused;savedAction.time=savedTime
      if(savedWas)savedAction.play()
    }
    try{mixer.update(0)}catch{}
    if(current)applyState(current,lastLook)
    return {
      clip:name,duration:Math.round(duration*1000)/1000,steps,
      leftContact:leftContact/steps,rightContact:rightContact/steps,
      minClearanceMm:Math.round(minClear*10)/10,maxLowestClearanceMm:Math.round(maxLowest*10)/10,
      samples,
    }
  }

  // --- Authored custom clips -------------------------------------------------
  const CUSTOM_TEMPLATES={
    wave:{
      lUpper:p=>[0,0,0.05*Math.sin(2*Math.PI*p)],
      rUpper:p=>[0,0,-1.15-0.12*Math.sin(2*Math.PI*p*2)],
      rForearm:p=>[0,0,-0.35*Math.sin(2*Math.PI*p*2)],
      head:p=>[0,0.08*Math.sin(2*Math.PI*p),0],
    },
    nod:{
      neckLower:p=>[0.16*Math.sin(2*Math.PI*p),0,0],
      head:p=>[0.20*Math.sin(2*Math.PI*p),0,0],
    },
    sway:{
      spineLower:p=>[0,0,0.13*Math.sin(2*Math.PI*p)],
      chestUpper:p=>[0,0,-0.11*Math.sin(2*Math.PI*p)],
      head:p=>[0,0,-0.07*Math.sin(2*Math.PI*p)],
      hips:p=>[0,0.08*Math.sin(2*Math.PI*p),0],
    },
    twist:{
      hips:p=>[0,0.24*Math.sin(2*Math.PI*p),0],
      spineLower:p=>[0,-0.13*Math.sin(2*Math.PI*p),0],
      chestUpper:p=>[0,-0.13*Math.sin(2*Math.PI*p),0],
      head:p=>[0,0.06*Math.sin(2*Math.PI*p),0],
    },
    march:{
      lThigh:p=>[-0.42*Math.sin(2*Math.PI*p),0,0],
      rThigh:p=>[0.42*Math.sin(2*Math.PI*p),0,0],
      lShin:p=>[0.30*Math.max(0,-Math.sin(2*Math.PI*p)),0,0],
      rShin:p=>[0.30*Math.max(0,Math.sin(2*Math.PI*p)),0,0],
      lUpper:p=>[0.22*Math.sin(2*Math.PI*p),0,0],
      rUpper:p=>[-0.22*Math.sin(2*Math.PI*p),0,0],
    },
    stretch:{
      lUpper:p=>[0,0,1.0+0.08*Math.sin(2*Math.PI*p)],
      rUpper:p=>[0,0,-1.0-0.08*Math.sin(2*Math.PI*p)],
      lForearm:p=>[0,0,0.15],
      rForearm:p=>[0,0,-0.15],
      chestUpper:p=>[-0.08,0,0],
      head:p=>[-0.10,0,0],
    },
    idle:{
      spineLower:p=>[0.022*Math.sin(2*Math.PI*p),0,0],
      chestUpper:p=>[0.028*Math.sin(2*Math.PI*p),0,0],
      head:p=>[-0.016*Math.sin(2*Math.PI*p),0,0],
      lUpper:p=>[0,0,0.018*Math.sin(2*Math.PI*p)],
      rUpper:p=>[0,0,-0.018*Math.sin(2*Math.PI*p)],
    },
  }
  function buildCustomClip(item){
    const template=CUSTOM_TEMPLATES[item.template]
    if(!template)return null
    const duration=Math.min(12,Math.max(1,Number(item.duration)||2))
    const amplitude=Math.min(1,Math.max(0.05,Number(item.amplitude)||0.5))
    const phases=[0,0.125,0.25,0.375,0.5,0.625,0.75,0.875,1]
    const times=phases.map(p=>p*duration)
    const tracks=[]
    for(const [role,fn] of Object.entries(template)){
      const bone=rigRoles[role]
      if(!bone)continue
      const rest=restByBone.get(bone)
      if(!rest)continue
      const values=[]
      const e=new THREE.Euler(),dq=new THREE.Quaternion()
      for(const p of phases){
        const a=fn(p)
        e.set(a[0]*amplitude,a[1]*amplitude,a[2]*amplitude,'XYZ')
        dq.setFromEuler(e)
        const q=rest.quaternion.clone().multiply(dq)
        values.push(q.x,q.y,q.z,q.w)
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(bone.name+'.quaternion',times,values))
    }
    if(!tracks.length)return null
    return new THREE.AnimationClip(item.name,duration,tracks)
  }
  function syncCustomClips(g){
    if(!mixer)return
    const list=Array.isArray(g?.motion?.customClips)?g.motion.customClips:[]
    const signature=JSON.stringify(list)
    if(signature===customClipSignature)return
    customClipSignature=signature
    for(const [name,action] of Array.from(actions.entries())){
      if(!customClipMeta.has(name))continue
      if(currentAction===action){try{currentAction.stop()}catch{};currentAction=null;currentClip='';lastSeek=-1}
      try{mixer.uncacheClip(action.getClip())}catch{}
      actions.delete(name)
    }
    customClipMeta.clear()
    for(const item of list){
      if(!item||actions.has(item.name))continue
      const clip=buildCustomClip(item)
      if(!clip)continue
      const action=mixer.clipAction(clip)
      action.loop=THREE.LoopRepeat
      action.clampWhenFinished=false
      action.paused=true
      actions.set(item.name,action)
      customClipMeta.set(item.name,{name:item.name,loop:item.loop!==false,duration:item.duration,kind:'custom',template:item.template,amplitude:item.amplitude})
    }
  }

  // Delivery export: raw (default), or optimized (prune + sparse morphs),
  // with optional JPEG texture re-encode and morph baking. Returns the GLB
  // bytes; delivery reports live on the result via .deliveryReport.
  async function exportRiggedGlb(options={}){
    if(!model)throw Error('No Local GLB character is loaded.')
    const exporter=new GLTFExporter()
    const clips=Array.from(actions.values()).map(action=>action.getClip())
    const previousLook=lastLook
    let bytes
    try{
      if(lastLook&&lastLook.shade&&lastLook.shade!=='studio')applyViewport({...lastLook,shade:'studio'})
      bytes=await exporter.parseAsync(model,{binary:true,animations:clips,onlyVisible:false})
    }finally{
      if(previousLook)applyViewport(previousLook)
    }
    const deliveryReport={rawBytes:bytes.byteLength, steps:[]}
    if(options.optimize){
      const bakedWeights=options.bake?.weights??null
      const {bytes:optBytes,report}=optimizeGlbBytes(bytes,{sparseThreshold:options.sparseThreshold??0.9,pruneZeroTargets:options.pruneZeroTargets??true,stripAnimations:options.stripAnimations??false,bakeMorphs:bakedWeights?{weights:bakedWeights}:null})
      deliveryReport.steps.push({step:'optimize',...report})
      bytes=optBytes
    }
    if(options.imageQuality!=null){
      const {bytes:imgBytes,report}=await reencodeGlbImages(bytes,{quality:options.imageQuality})
      deliveryReport.steps.push({step:'images',...report})
      bytes=imgBytes
    }
    deliveryReport.bytes=bytes.byteLength
    bytes.deliveryReport=deliveryReport
    return bytes
  }

  function applyGaze(g){
    if(!eyeRig)return
    const gaze=g?.face?.gaze||{}
    const yaw=clamp(gaze.yaw,-35,35),pitch=clamp(gaze.pitch,-30,30)
    _qy.setFromAxisAngle(GAZE_AXIS_Y,yaw*Math.PI/180)
    _qx.setFromAxisAngle(GAZE_AXIS_X,pitch*Math.PI/180)
    _q.copy(_qy).multiply(_qx)
    for(const side of ['l','r']){
      const entry=eyeRig[side]
      if(!entry)continue
      if(Math.abs(yaw)<1e-5&&Math.abs(pitch)<1e-5)continue
      _qd.copy(entry.parentRestWorld).invert().multiply(_q).multiply(entry.parentRestWorld)
      entry.bone.quaternion.premultiply(_qd)
    }
  }

  function finiteOr(value,fallback){const number=Number(value);return Number.isFinite(number)?number:fallback}

  function bodyParams(g){
    const body=g?.body||{}
    const on=body.apply!==false
    const blend=on?Math.min(1,Math.max(0,finiteOr(body.blend,1))):0
    const dial=id=>blend*finiteOr(body.dials?.[id],0)
    const vol=id=>on?blend*finiteOr(body.volume?.[id],0):0
    const sculpt=id=>on?blend*finiteOr(body.sculpt?.[id],0):0
    const heightScale=1+0.07*dial('height')
    const legS=1+0.14*dial('legs')
    const armS=1+0.14*dial('arms')
    const torsoY=1+0.11*dial('torso')
    const neckS=1+0.14*dial('neck')
    const headS=1+0.08*dial('headSize')
    const sx=1+0.14*dial('shoulders')+0.10*dial('chestWidth')+0.06*sculpt('taper')
    const sz=1+0.14*dial('chestDepth')+0.06*sculpt('taper')
    const wx=1+0.12*dial('waistWidth')+0.08*sculpt('abdomen')
    const wz=1+0.12*dial('waistDepth')+0.06*sculpt('abdomen')
    const hx=1+0.14*dial('hipsWidth')+0.05*vol('glutes')
    const hz=1+0.12*dial('hipsDepth')+0.22*vol('glutes')
    const bustVol=vol('bust')
    const bust=1+0.35*bustVol
    const thighV=1+0.20*vol('thighs')
    const calfV=1+0.18*vol('calves')
    const armV=1+0.14*vol('armVolume')
    const deltoid=1+0.12*sculpt('deltoid')
    const armProf=1+0.10*sculpt('armProfile')
    const foreProf=1+0.10*sculpt('forearmProfile')
    const hands=1+0.14*sculpt('hands')
    const shinDef=1+0.10*sculpt('shinDefinition')
    const ankle=1+0.06*sculpt('ankles')
    const feetS=1+0.10*sculpt('feet')
    const posture=sculpt('posture')
    return {on,blend,dial,vol,sculpt,heightScale,legS,armS,torsoY,neckS,headS,sx,sz,wx,wz,hx,hz,bustVol,bust,thighV,calfV,armV,deltoid,armProf,foreProf,hands,shinDef,ankle,feetS,posture}
  }

  // Grounding clamp: the lowest sole vertices of the bind pose are kept from
  // cutting through the floor when a clip points the toes or rolls a foot.
  // Markers are the lowest vertices of every visible skinned mesh in the rest
  // pose (one per 3 cm cell per mesh), deformed by the live skeleton each frame.
  function captureGroundData(){
    groundMarkers=[];restGroundY=0;groundLift=0;groundBaseY=0
    if(!model)return
    model.updateMatrixWorld(true)
    const meshes=[]
    model.traverse(node=>{
      if(node.isSkinnedMesh&&typeof node.applyBoneTransform==='function'&&node.geometry?.attributes?.position)meshes.push(node)
    })
    if(!meshes.length)return
    const v=new THREE.Vector3()
    let approxMin=Infinity
    for(const mesh of meshes){
      const pos=mesh.geometry.attributes.position
      const step=Math.max(1,Math.floor(pos.count/6000))
      for(let i=0;i<pos.count;i+=step){v.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);if(v.y<approxMin)approxMin=v.y}
    }
    if(!Number.isFinite(approxMin))return
    const height=Math.max(1.5,baseMeasure?.height||1.7)
    const band=Math.max(0.045,0.038*height)
    const buckets=new Map()
    for(const mesh of meshes){
      const pos=mesh.geometry.attributes.position
      for(let i=0;i<pos.count;i++){
        v.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld)
        if(v.y>approxMin+band)continue
        v.fromBufferAttribute(pos,i)
        mesh.applyBoneTransform(i,v);v.applyMatrix4(mesh.matrixWorld)
        const key=mesh.uuid+'|'+Math.round(v.x/0.03)+'|'+Math.round(v.z/0.03)
        const prev=buckets.get(key)
        if(!prev||v.y<prev.restY)buckets.set(key,{mesh,index:i,x:pos.getX(i),y:pos.getY(i),z:pos.getZ(i),restY:v.y})
      }
    }
    groundMarkers=Array.from(buckets.values())
    let minY=Infinity
    for(const m of groundMarkers)if(m.restY<minY)minY=m.restY
    restGroundY=Number.isFinite(minY)?minY:0
  }

  function applyGrounding(g){
    if(!model)return
    const enabled=g?.motion?.ground!==false
    let lift=0
    if(enabled&&groundMarkers.length){
      const shown=new Map()
      const isShown=mesh=>{
        let state=shown.get(mesh)
        if(state==null){
          state=true
          for(let node=mesh;node&&node!==model.parent;node=node.parent)if(node.visible===false){state=false;break}
          shown.set(mesh,state)
        }
        return state
      }
      const target=restGroundY*(restModelScale.y?model.scale.y/restModelScale.y:1)
      let minY=Infinity
      for(const m of groundMarkers){
        if(!isShown(m.mesh))continue
        _v.set(m.x,m.y,m.z)
        m.mesh.applyBoneTransform(m.index,_v)
        _v.applyMatrix4(m.mesh.matrixWorld)
        if(_v.y<minY)minY=_v.y
      }
      if(Number.isFinite(minY)&&minY<target-0.0005)lift=target-minY
    }
    const nextY=groundBaseY+lift
    if(Math.abs(model.position.y-nextY)>1e-9){
      model.position.y=nextY
      model.updateMatrixWorld(true)
    }
    groundLift=lift
  }

  function applyBody(g){
    if(!model)return
    const bp=bodyParams(g)
    const roles=rigRoles
    model.scale.copy(restModelScale).multiplyScalar(hasBodyMorphs?1:bp.heightScale)
    model.position.copy(restModelPos)
    const bones=[]
    model.traverse(node=>{if(node.isBone)bones.push(node)})
    const cum=new Map()
    for(const bone of bones)cum.set(bone,new THREE.Vector3(1,1,1))
    const cumOf=node=>{
      let v=cum.get(node)
      if(!v){v=new THREE.Vector3(1,1,1);cum.set(node,v)}
      return v
    }
    const addSubtree=(root,vec,stops=[])=>{
      if(!root)return
      const stop=new Set((stops||[]).filter(Boolean))
      const v=new THREE.Vector3(vec[0],vec[1],vec[2])
      const walk=node=>{
        if(stop.has(node))return
        cumOf(node).multiply(v)
        for(const child of node.children)if(child.isBone)walk(child)
      }
      walk(root)
    }
    const addOwn=(root,vec)=>{if(root)cumOf(root).multiply(new THREE.Vector3(vec[0],vec[1],vec[2]))}
    const near=(v,target)=>Math.abs(v-target)>1e-6
    if(!hasBodyMorphs){
    if(near(bp.legS,1)){
      addSubtree(roles.lThigh,[1,bp.legS,1],[roles.lFoot])
      addSubtree(roles.rThigh,[1,bp.legS,1],[roles.rFoot])
    }
    if(near(bp.torsoY,1))addSubtree(roles.spineLower,[1,bp.torsoY,1],[roles.neckLower,roles.lUpper,roles.rUpper])
    if(near(bp.neckS,1))addSubtree(roles.neckLower,[1,bp.neckS,1],[roles.head])
    if(near(bp.headS,1))addSubtree(roles.head,[bp.headS,bp.headS,bp.headS])
    if(near(bp.sx,1)||near(bp.sz,1))addSubtree(roles.chestLower,[bp.sx,1,bp.sz],[roles.neckLower,roles.lUpper,roles.rUpper])
    if(near(bp.wx,1)||near(bp.wz,1))addSubtree(roles.spineLower,[bp.wx,1,bp.wz],[roles.chestLower])
    if(near(bp.hx,1)||near(bp.hz,1))addSubtree(roles.pelvis,[bp.hx,1,bp.hz],[roles.lThigh,roles.rThigh])
    if(near(bp.bust,1)){
      addSubtree(roles.lPect,[bp.bust,bp.bust,bp.bust])
      addSubtree(roles.rPect,[bp.bust,bp.bust,bp.bust])
    }
    if(near(bp.thighV,1)){
      addSubtree(roles.lThigh,[bp.thighV,1,bp.thighV],[roles.lShin])
      addSubtree(roles.rThigh,[bp.thighV,1,bp.thighV],[roles.rShin])
    }
    if(near(bp.calfV,1)){
      addSubtree(roles.lShin,[bp.calfV,1,bp.calfV],[roles.lFoot])
      addSubtree(roles.rShin,[bp.calfV,1,bp.calfV],[roles.rFoot])
    }
    if(near(bp.armV,1)){
      addSubtree(roles.lUpper,[bp.armV,bp.armV,bp.armV],[roles.lHand])
      addSubtree(roles.rUpper,[bp.armV,bp.armV,bp.armV],[roles.rHand])
    }
    if(near(bp.armS,1)){
      addSubtree(roles.lUpper,[bp.armS,bp.armS,bp.armS],[roles.lHand])
      addSubtree(roles.rUpper,[bp.armS,bp.armS,bp.armS],[roles.rHand])
    }
    if(near(bp.deltoid,1)||near(bp.armProf,1)){
      const f=bp.deltoid*bp.armProf
      addOwn(roles.lUpper,[f,f,f]);addOwn(roles.rUpper,[f,f,f])
    }
    if(near(bp.foreProf,1)){
      addOwn(roles.lForearm,[bp.foreProf,bp.foreProf,bp.foreProf])
      addOwn(roles.rForearm,[bp.foreProf,bp.foreProf,bp.foreProf])
    }
    if(near(bp.shinDef,1)){
      addOwn(roles.lShin,[bp.shinDef,1,bp.shinDef])
      addOwn(roles.rShin,[bp.shinDef,1,bp.shinDef])
    }
    if(near(bp.ankle,1)){
      addOwn(roles.lFoot,[bp.ankle,bp.ankle,bp.ankle])
      addOwn(roles.rFoot,[bp.ankle,bp.ankle,bp.ankle])
    }
    if(near(bp.feetS,1)){
      addSubtree(roles.lFoot,[bp.feetS,bp.feetS,bp.feetS])
      addSubtree(roles.rFoot,[bp.feetS,bp.feetS,bp.feetS])
    }
    if(near(bp.hands,1)){
      addSubtree(roles.lHand,[bp.hands,bp.hands,bp.hands])
      addSubtree(roles.rHand,[bp.hands,bp.hands,bp.hands])
    }
    }
    const shape=g?.shape||{}
    const hs=Math.min(1.5,Math.max(0.5,finiteOr(shape.hands,1)))
    const fs=Math.min(1.5,Math.max(0.5,finiteOr(shape.feet,1)))
    if(near(hs,1))addSubtree(roles.lHand,[hs,hs,hs])
    if(near(fs,1))addSubtree(roles.lFoot,[fs,fs,fs])
    if(near(hs,1)&&!roles.lHand)for(const {bone} of handBones)bone.scale.multiplyScalar(hs)
    if(near(fs,1)&&!roles.lFoot)for(const {bone} of footBones)bone.scale.multiplyScalar(fs)
    const one=new THREE.Vector3(1,1,1)
    for(const bone of bones){
      const rest=restByBone.get(bone)
      if(!rest)continue
      const parentBone=bone.parent&&bone.parent.isBone?bone.parent:null
      const pc=parentBone?(cum.get(parentBone)||one):one
      const bc=cum.get(bone)||one
      bone.scale.set(
        rest.scale.x*(bc.x/pc.x),
        rest.scale.y*(bc.y/pc.y),
        rest.scale.z*(bc.z/pc.z),
      )
    }
    if(Math.abs(bp.posture)>1e-5){
      const angle=bp.posture*0.09
      _q.setFromAxisAngle(GAZE_AXIS_X,angle)
      for(const entry of [rigRoles.spineLower,rigRoles.chestUpper]){
        if(!entry)continue
        const rest=restByBone.get(entry)
        if(!rest)continue
        _qd.copy(rest.parentRestWorld).invert().multiply(_q).multiply(rest.parentRestWorld)
        entry.quaternion.premultiply(_qd)
      }
    }
    model.updateMatrixWorld(true)
    if(footBones.length&&Number.isFinite(restFootMinY)){
      let minFoot=Infinity
      for(const {bone} of footBones){
        _v.setFromMatrixPosition(bone.matrixWorld)
        if(_v.y<minFoot)minFoot=_v.y
      }
      if(Number.isFinite(minFoot)){
        model.position.y+=restFootMinY*bp.heightScale-minFoot
        model.updateMatrixWorld(true)
      }
    }
    groundBaseY=model.position.y
    groundLift=0
  }

  function faceParams(g){
    const face=g?.face||{}
    const on=face.apply!==false
    const blend=on?Math.min(1,Math.max(0,finiteOr(face.blend,1))):0
    const shape=id=>blend*finiteOr(face.shape?.[id],0)
    const sculpt=id=>blend*finiteOr(face.sculpt?.[id],0)
    const transform=face.transform||{}
    return {
      on,blend,shape,sculpt,
      t:{
        yaw:finiteOr(transform.yaw,0),pitch:finiteOr(transform.pitch,0),roll:finiteOr(transform.roll,0),
        shiftX:finiteOr(transform.shiftX,0),shiftY:finiteOr(transform.shiftY,0),
      },
    }
  }

  function computeFaceMorphWeights(g){
    const extra={}
    const face=g?.face||{}
    if(face.apply===false||!hasIdentityMorphs)return extra
    const blend=Math.min(1,Math.max(0,finiteOr(face.blend,1)))
    if(blend<=1e-5)return extra
    for(const [key,terms] of Object.entries(hasFaceIdentityMorphs?GNM_BODY_FACE_SHAPE_COEFF:GNM_FACE_SHAPE_COEFF)){
      const value=blend*finiteOr(face.shape?.[key],0)
      if(Math.abs(value)<1e-5)continue
      for(const [name,coef] of terms)extra[name]=(extra[name]||0)+value*coef
    }
    return extra
  }

  // Body proportions resolve through the Character Kernel GNM standard (one
  // source shared with the arena and the kernel operations).
  function computeBodyMorphWeights(g){
    const body=g?.body||{}
    const on=body.apply!==false
    const blend=on?Math.min(1,Math.max(0,finiteOr(body.blend,1))):0
    if(!hasBodyMorphs||blend<=1e-5)return {}
    const proportions={}
    for(const spec of GLB_BODY_DIALS)proportions[spec.id]=finiteOr(body.dials?.[spec.id],0)
    for(const spec of GLB_BODY_VOLUME)proportions[spec.id]=finiteOr(body.volume?.[spec.id],0)
    for(const spec of GLB_BODY_SCULPT)proportions[spec.id]=finiteOr(body.sculpt?.[spec.id],0)
    return gnmBodyMorphWeights(proportions,{blend}).weights
  }

  function applyFace(g){
    if(!model)return
    const fp=faceParams(g)
    for(const entry of Object.values(faceBones)){
      entry.bone.quaternion.copy(entry.restLocal)
      entry.bone.position.copy(entry.restPos)
      entry.bone.scale.copy(entry.restScale)
    }
    const B=name=>faceBones[name]||null
    const shift=(entry,x,y,z)=>{
      if(!entry||(!x&&!y&&!z))return
      _v3.set(x,y,z)
      _qd.copy(entry.parentRestWorld).invert()
      _v3.applyQuaternion(_qd)
      entry.bone.position.add(_v3)
    }
    const scale=(entry,x=1,y=1,z=1)=>{
      if(!entry)return
      entry.bone.scale.x*=x;entry.bone.scale.y*=y;entry.bone.scale.z*=z
    }
    const sh=id=>fp.shape(id)
    const sc=id=>fp.sculpt(id)
    if(fp.on&&!hasIdentityMorphs){
      scale(B('lowerJaw_093'),1+0.24*sh('jawWidth'),1+0.06*sh('jawWidth'),1+0.06*sh('jawWidth'))
      if(sh('jawForward')){
        shift(B('lowerJaw_093'),0,0,0.012*sh('jawForward'))
        shift(B('Chin_0112'),0,0,0.006*sh('jawForward'))
        shift(B('BelowJaw_0115'),0,0,0.006*sh('jawForward'))
      }
      if(sh('chinLength')){
        shift(B('Chin_0112'),0,-0.018*sh('chinLength'),0.003*sh('chinLength'))
        shift(B('BelowJaw_0115'),0,-0.008*sh('chinLength'),0)
      }
      for(const name of ['lCheekUpper_0148','rCheekUpper_0149']){
        scale(B(name),1+0.18*sh('faceWidth')+0.15*sh('cheekVolume'),1+0.15*sh('cheekVolume'),1+0.15*sh('cheekVolume'))
        if(sh('cheekVolume'))shift(B(name),0,0.004*sh('cheekVolume'),0.006*sh('cheekVolume'))
      }
      for(const name of ['CenterBrow_0126','lBrowMid_0124','rBrowMid_0120']){
        if(sh('browLift'))shift(B(name),0,0.014*sh('browLift'),0)
      }
      scale(B('Nose_0150'),1+0.22*sh('noseWidth'),1+0.06*sh('noseWidth'),1+0.06*sh('noseWidth'))
      for(const name of ['LipUpperMiddle_0161','LipLowerMiddle_0107']){
        scale(B(name),1+0.18*sh('lipFullness'),1+0.18*sh('lipFullness'),1+0.22*sh('lipFullness'))
        if(sh('lipFullness'))shift(B(name),0,0,0.004*sh('lipFullness'))
      }
      for(const name of ['lEyelidUpper_0130','lEyelidUpperInner_0129','lEyelidUpperOuter_0131','rEyelidUpper_0138','rEyelidUpperInner_0137','rEyelidUpperOuter_0139']){
        if(sh('eyeOpening'))shift(B(name),0,0.010*sh('eyeOpening'),0)
      }
    }
    if(fp.on){
      const js=sc('jawShift')
      if(js){
        shift(B('lowerJaw_093'),0.010*js,0,0)
        shift(B('Chin_0112'),0.010*js,0,0)
        shift(B('BelowJaw_0115'),0.006*js,0,0)
      }
      const jsc=1+0.10*sc('jawScale')
      scale(B('lowerJaw_093'),jsc,jsc,jsc)
      const cl=sc('cheekLift')
      if(cl){
        for(const name of ['lCheekUpper_0148','rCheekUpper_0149']){
          scale(B(name),1+0.06*cl,1+0.06*cl,1+0.06*cl)
          shift(B(name),0,0.010*cl,0)
        }
      }
      const bt=sc('browTilt')
      if(bt){
        shift(B('lBrowOuter_0125'),0,0.012*bt,0)
        shift(B('rBrowOuter_0122'),0,-0.012*bt,0)
      }
      const eo=sc('eyelidOpen')
      if(eo){
        for(const name of ['lEyelidUpper_0130','lEyelidUpperInner_0129','lEyelidUpperOuter_0131','rEyelidUpper_0138','rEyelidUpperInner_0137','rEyelidUpperOuter_0139']){
          shift(B(name),0,0.008*eo,0)
        }
      }
      const lw=sc('lipWidth')
      if(lw){
        shift(B('lLipCorner_0104'),0.008*lw,0,0)
        shift(B('rLipCorner_0110'),-0.008*lw,0,0)
      }
      const ears=sh('earScale')+sc('earScale')
      if(ears){
        scale(B('lEar_0167'),1+0.15*ears,1+0.15*ears,1+0.15*ears)
        scale(B('rEar_0168'),1+0.15*ears,1+0.15*ears,1+0.15*ears)
      }
    }
    if(fp.on&&headRig){
      const t=fp.t
      if(Math.abs(t.yaw)+Math.abs(t.pitch)+Math.abs(t.roll)>1e-5){
        _qy.setFromAxisAngle(GAZE_AXIS_Y,t.yaw*Math.PI/180)
        _qx.setFromAxisAngle(GAZE_AXIS_X,t.pitch*Math.PI/180)
        _qd.setFromAxisAngle(new THREE.Vector3(0,0,1),t.roll*Math.PI/180)
        _q.copy(_qy).multiply(_qx).multiply(_qd)
        _qd.copy(headRig.parentRestWorld).invert().multiply(_q).multiply(headRig.parentRestWorld)
        headRig.bone.quaternion.premultiply(_qd)
      }
      if(t.shiftX||t.shiftY){
        _v3.set(t.shiftX,t.shiftY,0)
        _qd.copy(headRig.parentRestWorld).invert()
        _v3.applyQuaternion(_qd)
        headRig.bone.position.add(_v3)
      }
    }
  }

  function applyPose(g){
    const pose=g?.pose||{}
    const curl=Math.min(1,Math.max(0,finiteOr(pose.fingers,0)))
    const toes=Math.min(1,Math.max(0,finiteOr(pose.toes,0)))
    // Finger and toe gestures are rest-pose adjustments. Leave animated
    // finger tracks untouched while a clip is selected or playing.
    const clipApplied=!!current?.motion?.clip||wasPlaying
    if(clipApplied)return
    for(const entry of fingerRig){
      if(curl>0.0005){
        _q.setFromAxisAngle(entry.axis,curl*entry.angle)
        _qd.copy(entry.parentRestWorld).invert().multiply(_q).multiply(entry.parentRestWorld)
        entry.bone.quaternion.copy(entry.restLocal).premultiply(_qd)
      }else entry.bone.quaternion.copy(entry.restLocal)
    }
    for(const entry of toeRig){
      if(toes>0.0005){
        _q.setFromAxisAngle(entry.axis,toes*entry.angle)
        _qd.copy(entry.parentRestWorld).invert().multiply(_q).multiply(entry.parentRestWorld)
        entry.bone.quaternion.copy(entry.restLocal).premultiply(_qd)
      }else entry.bone.quaternion.copy(entry.restLocal)
    }
  }

  function applyVisibility(g){
    const hair=g.hair||{}
    const hairOn=hair.on!==false
    for(const [name,meshes] of hairParts){
      const visible=hairOn&&hair.parts?.[name]!==false
      for(const mesh of meshes)mesh.visible=visible
    }
    for(const mesh of lashMeshes)mesh.visible=hair.lashes!==false
    for(const mesh of browMeshes)mesh.visible=hair.brows!==false
    const clothing=g.clothing||{}
    const clothingOn=clothing.on!==false
    for(const slot of garmentSlots.values()){
      const visible=clothingOn&&clothing.garments?.[slot.id]!==false
      for(const mesh of slot.meshes)mesh.visible=visible
    }
  }

  // Deterministic alive bone layer: breathing opens the ribcage slightly and
  // micro-sway turns the neck. Morph blink arrives through the resolved morph
  // weights. Applied after the clip/rest pose so it composes with playback.
  function applyAlive(g){
    if(!model)return
    const playing=!!(currentAction&&wasPlaying&&!currentAction.paused)
    if(!playing)for(const entry of aliveBones)entry.bone.quaternion.copy(entry.restLocal)
    const alive=g?.alive
    if(!alive)return
    const breath=Math.max(-1.5,Math.min(1.5,finiteOr(alive.breath,0)))
    const sway=alive.sway||{}
    const yaw=finiteOr(sway.yaw,0)*Math.PI/180
    const pitch=finiteOr(sway.pitch,0)*Math.PI/180
    const roll=finiteOr(sway.roll,0)*Math.PI/180
    const apply=(entry,q)=>{
      if(!entry||!entry.parentRestWorld)return
      _qd.copy(entry.parentRestWorld).invert().multiply(q).multiply(entry.parentRestWorld)
      entry.bone.quaternion.premultiply(_qd)
    }
    if(Math.abs(breath)>1e-5){
      _qx.setFromAxisAngle(GAZE_AXIS_X,-breath*0.014)
      apply(rigRoles.chestUpper,_qx)
      _qx.setFromAxisAngle(GAZE_AXIS_X,-breath*0.007)
      apply(rigRoles.chestLower,_qx)
      _qx.setFromAxisAngle(GAZE_AXIS_X,-breath*0.003)
      apply(rigRoles.spineLower,_qx)
    }
    if(Math.abs(yaw)+Math.abs(pitch)+Math.abs(roll)>1e-6){
      _qy.setFromAxisAngle(GAZE_AXIS_Y,yaw*0.5)
      _qx.setFromAxisAngle(GAZE_AXIS_X,pitch*0.5)
      _qd.setFromAxisAngle(new THREE.Vector3(0,0,1),roll*0.5)
      _q.copy(_qy).multiply(_qx).multiply(_qd)
      apply(rigRoles.neckLower,_q)
      _qy.setFromAxisAngle(GAZE_AXIS_Y,yaw*0.5)
      _qx.setFromAxisAngle(GAZE_AXIS_X,pitch*0.5)
      _qd.setFromAxisAngle(new THREE.Vector3(0,0,1),roll*0.5)
      _q.copy(_qy).multiply(_qx).multiply(_qd)
      apply(rigRoles.neckUpper,_q)
    }
  }

  function applyDynamics(g){
    const dynamics=g?.dynamics||{}
    const hair=clamp(dynamics.hairSway,0,1)*0.035
    const cloth=clamp(dynamics.clothSway,0,1)*0.022
    for(const c of swayControllers){
      c.uniforms.uSwayAmp.value=c.kind==='cloth'?cloth:hair
      c.uniforms.uSwayTime.value=swayTime
    }
  }

  function applyLook(g,look){
    const l=g.look||{}
    const skin=l.skin||{}
    const tone=Number(skin.tone)||0,warmth=Number(skin.warmth)||0,saturation=Number.isFinite(Number(skin.saturation))?Number(skin.saturation):1
    const gloss=Math.max(0.2,Number(skin.gloss)||1)
    for(const c of skinGrades){
      c.uniforms.uGrade.value.set(tone,warmth,saturation,0)
      const base=c.material.userData.__glbBaseRoughness??0.6
      c.material.roughness=Math.max(0.06,Math.min(1,base/gloss))
    }
    const eye=l.eye||{}
    const wet=clamp(eye.wetness,0,1)
    for(const c of eyeGrades){
      c.uniforms.uEye.value.set((Number(eye.hue)||0)/360,1,0,0)
      const baseRadius=c.uniforms.uEyePupil.value.x||0.046
      c.uniforms.uEyePupil.value.set(baseRadius,Math.max(1,Math.min(2,Number(eye.pupil)||1)))
      const base=c.material.userData.__glbBaseRoughness??0.5
      c.material.roughness=Math.max(0.04,Math.min(1,base-0.42*wet))
      c.material.envMapIntensity=0.6+0.8*wet
    }
    for(const material of wetMaterials){
      const base=material.userData.__glbBaseRoughness??0.4
      material.roughness=Math.max(0.03,Math.min(1,base-0.32*wet))
      material.envMapIntensity=0.5+1.0*wet
      if('clearcoatRoughness' in material)material.clearcoatRoughness=Math.max(0.03,0.35-0.25*wet)
    }
    const lash=LASH_HEX[eye.lash]||LASH_HEX.Black
    const lashColor=new THREE.Color(hexCss(lash))
    for(const c of lashGrades)c.uniforms.uTint.value.set(lashColor.r,lashColor.g,lashColor.b)
    for(const material of browMaterials)material.color.set(hexCss(g.hair?.browColor||'#000000'))
    const hair=g.hair||{}
    for(const material of hairMaterials){
      material.color.set(hexCss(hair.color||'#ffffff'))
      const base=material.userData.__glbBaseRoughness??1
      material.roughness=Math.max(0.05,Math.min(1,base/Math.max(0.3,Number(hair.gloss)||1)))
    }
    const clothing=g.clothing||{}
    const dye=l.dye||{}
    const dyeColor=new THREE.Color(hexCss(dye.color||'#ffffff'))
    for(const slot of garmentSlots.values()){
      for(const name of slot.materials){
        const material=materialByName.get(name)
        if(!material)continue
        const override=clothing.colors?.[name]
        const color=override||slot.colors[name]||material.userData.__glbDefaultColor||'#ffffff'
        material.color.set(hexCss(color))
      }
    }
    for(const c of dyeControls){
      const material=c.material
      const slot=garmentSlotByMaterial.get(material)
      const on=!dye.target||dye.target==='all'||(slot&&(slot.id===dye.target||slot.name.toLowerCase()===String(dye.target).toLowerCase()))
      c.uniforms.uDye.value.set(dyeColor.r,dyeColor.g,dyeColor.b,on?(Number(dye.strength)||0):0)
      const base=material.userData.__glbBaseRoughness??material.roughness??0.8
      material.roughness=Math.max(0.05,Math.min(1,base*(Number(dye.roughness)||1)))
    }
    const features=g.face?.features||{}
    const whiten=clamp(features.teethWhiten,0,1)
    for(const c of teethGrades)c.uniforms.uFeature.value.set(whiten,0,0,0)
    const lipColor=new THREE.Color(hexCss(features.lipColor||'#b64f5b'))
    const lipTint=clamp(features.lipTint,0,1)
    for(const c of lipDyes)c.uniforms.uDye.value.set(lipColor.r,lipColor.g,lipColor.b,lipTint)
    applyViewport(look)
  }

  function applyMotion(g){
    if(!mixer)return
    syncCustomClips(g)
    const motion=g.motion||{}
    const clips=Array.from(actions.keys())
    const explicit=typeof motion.clip==='string'&&actions.has(motion.clip)?motion.clip:''
    const fallback=record?.clips?.[0]?.name&&actions.has(record.clips[0].name)?record.clips[0].name:(clips[0]||'')
    const clip=explicit||fallback
    const playing=!!motion.playing&&!!clip
    const speed=clamp(motion.speed||1,0.25,2.5)||1
    const loopSetting=motion.loop!==false
    const seek=Math.max(0,Number(motion.time)||0)
    const next=actions.get(clip)||null
    const rest=!explicit&&!playing
    if(next!==currentAction){
      if(currentAction)currentAction.stop()
      currentAction=next
      currentClip=clip
      lastSeek=-1
      finished=false
      if(currentAction){currentAction.reset();currentAction.paused=true}
      restoreRestBones()
    }
    if(!currentAction){wasPlaying=false;return}
    const info=record?.clips?.find(item=>item.name===clip)||customClipMeta.get(clip)
    const duration=currentAction.getClip().duration||0
    const shouldLoop=(info?.loop!==false)&&loopSetting
    const mode=shouldLoop?THREE.LoopRepeat:THREE.LoopOnce
    if(currentAction.loop!==mode||currentAction.clampWhenFinished!==!shouldLoop){
      currentAction.loop=mode
      currentAction.clampWhenFinished=!shouldLoop
    }
    currentAction.setEffectiveTimeScale(speed)
    if(rest){
      currentAction.paused=true
      currentAction.time=0
      lastSeek=0
      finished=false
      restoreRestBones()
      wasPlaying=false
      return
    }
    if(Math.abs(seek-lastSeek)>0.0005){
      currentAction.time=Math.min(Math.max(0,seek),Math.max(0,duration-1e-4))
      lastSeek=seek
      currentAction.paused=true
      finished=false
      mixer.update(0)
    }
    if(playing){
      if(currentAction.paused||!currentAction.isRunning()){
        if(!shouldLoop&&currentAction.time>=duration-1e-4){currentAction.reset();lastSeek=seek;finished=false}
        currentAction.paused=false
        currentAction.play()
      }
      mixer.update(0)
    }else{
      currentAction.paused=true
      if(wasPlaying){
        // Freeze the frame where playback paused.
      }else if(explicit){
        if(Math.abs(seek-lastSeek)>0.0005){
          currentAction.time=Math.min(Math.max(0,seek),Math.max(0,duration-1e-4))
          lastSeek=seek
          finished=false
        }
        mixer.update(0)
      }else{
        restoreRestBones()
      }
    }
    wasPlaying=playing
  }

  function applyVoice(g){
    const a=voice.audio
    if(!a)return
    const v=g?.voice||{}
    const on=v.on!==false
    const playing=!!g?.motion?.playing&&on
    a.volume=clamp(Number(v.volume)||1,0,1)
    a.loop=v.loop===true
    const offset=clamp(Number(v.offset)||0,0,Math.max(0,(a.duration||600)-0.02))
    if(playing){
      if(!voice.wasPlaying||Math.abs(offset-voice.lastOffset)>0.0005){
        try{a.currentTime=offset}catch{}
      }
      if(a.paused){try{const p=a.play();if(p?.catch)p.catch(()=>{})}catch{}}
    }else if(!a.paused){try{a.pause()}catch{}}
    voice.wasPlaying=playing
    voice.lastOffset=offset
  }
  function setVoiceAudio(url,meta){
    if(voice.audio){try{voice.audio.pause();voice.audio.src=''}catch{}}
    voice.audio=null;voice.meta=meta||null;voice.wasPlaying=false;voice.lastOffset=0
    if(url){
      voice.audio=new Audio(url)
      voice.audio.preload='auto'
      if(current)applyVoice(current)
    }
  }

  function applySculpt(g){
    if(!sculptTool?.mesh)return
    const points=Array.isArray(g?.meshSculpt?.points)?g.meshSculpt.points:[]
    const signature=JSON.stringify(points)
    if(signature===sculptSignature)return
    sculptSignature=signature
    sculptTool.apply(points)
  }

  function sameHumanoidMap(a,b){
    if(a===b)return true
    const ka=Object.keys(a||{}),kb=Object.keys(b||{})
    if(ka.length!==kb.length)return false
    for(const key of ka)if(a[key]!==b[key])return false
    return true
  }

  function applyState(g,look){
    if(!model||!g)return
    if(g.humanoid&&!sameHumanoidMap(g.humanoid,activeHumanoid)){activeHumanoid=g.humanoid;captureRigRefs()}
    current=g;lastLook=look
    const morphs=g.morphs||{}
    const extraMorphs=computeFaceMorphWeights(g)
    if(hasBodyMorphs)Object.assign(extraMorphs,computeBodyMorphWeights(g))
    model.traverse(node=>{
      if(!node.isMesh||!node.morphTargetDictionary)return
      const dict=node.morphTargetDictionary,influences=node.morphTargetInfluences||[]
      for(const key of Object.keys(dict))influences[dict[key]]=(Number(morphs[key])||0)+(extraMorphs[key]||0)
    })
    applyVisibility(g)
    applyMotion(g)
    applyAlive(g)
    applyBody(g)
    applyGaze(g)
    applyFace(g)
    applyPose(g)
    applyDynamics(g)
    applyLook(g,look)
    applyVoice(g)
    applySculpt(g)
    model.updateMatrixWorld(true)
    applyGrounding(g)
  }

  function captureRestBones(){
    restBones=[];restByBone=new Map()
    model.updateMatrixWorld(true)
    model.traverse(node=>{
      if(!node.isBone)return
      const entry={
        node,position:node.position.clone(),quaternion:node.quaternion.clone(),scale:node.scale.clone(),
        parentRestWorld:node.parent&&node.parent.isBone?node.parent.getWorldQuaternion(new THREE.Quaternion()):new THREE.Quaternion(),
        worldPosition:node.getWorldPosition(new THREE.Vector3()).clone(),
        worldQuaternion:node.getWorldQuaternion(new THREE.Quaternion()).clone(),
      }
      restBones.push(entry)
      restByBone.set(node,entry)
    })
  }

  function findBone(patterns){
    for(const pattern of patterns){
      let found=null
      model.traverse(node=>{if(!found&&node.isBone&&pattern.test(node.name))found=node})
      if(found)return found
    }
    return null
  }

  function captureRigRefs(){
    const viaHumanoid=vrm=>{const n=activeHumanoid[vrm];const b=n?model.getObjectByName(n):null;return b&&b.isBone?b:null}
    // Rest-pose snapshots keep the rig valid even when the map is refreshed
    // after a document edit (the skeleton may be posed at that moment).
    const restLocalOf=bone=>(restByBone.get(bone)?.quaternion||bone.quaternion).clone()
    const parentRestWorldOf=bone=>((restByBone.get(bone)?.parentRestWorld)||(bone.parent?.getWorldQuaternion(new THREE.Quaternion()))||new THREE.Quaternion().identity()).clone()
    eyeRig={}
    for(const [side,vrm] of [['l','leftEye'],['r','rightEye']]){
      const bone=viaHumanoid(vrm)||findBone([new RegExp('^'+side+'Eye(_|$)'),new RegExp('^'+side+'_eye$')])
      if(bone)eyeRig[side]={
        bone,restLocal:restLocalOf(bone),
        parentRestWorld:parentRestWorldOf(bone),
      }
    }
    handBones=[];footBones=[]
    model.traverse(node=>{
      if(!node.isBone)return
      if(/^lHand(_|$)/.test(node.name)||/^rHand(_|$)/.test(node.name)||/^[lr]_hand$/.test(node.name))handBones.push({bone:node})
      if(/^lFoot(_|$)/.test(node.name)||/^rFoot(_|$)/.test(node.name)||/^[lr]_foot$/.test(node.name))footBones.push({bone:node})
    })
    for(const vrm of ['leftHand','rightHand']){const b=viaHumanoid(vrm);if(b&&!handBones.some(item=>item.bone===b))handBones.push({bone:b})}
    for(const vrm of ['leftFoot','rightFoot']){const b=viaHumanoid(vrm);if(b&&!footBones.some(item=>item.bone===b))footBones.push({bone:b})}
    const role=(...names)=>findBone(names.map(n=>new RegExp('^(?:'+n+')$')))
    rigRoles={
      head:role('head_091','head'),
      neckLower:role('neckLower_089','neck1'),
      neckUpper:role('neckUpper_090','neck2'),
      spineLower:role('abdomenLower_037','spine1'),
      spineMid:role('abdomenUpper_038','spine2'),
      chestLower:role('chestLower_039','spine3'),
      chestUpper:role('chestUpper_040','spine4'),
      hipsRoot:role('hip_03','hip'),
      pelvis:role('pelvis_04','pelvis'),
      lThigh:role('lThighBend_05','l_thigh'),rThigh:role('rThighBend_021','r_thigh'),
      lShin:role('lShin_07','l_shin'),rShin:role('rShin_023','r_shin'),
      lFoot:role('lFoot_08','l_foot'),rFoot:role('rFoot_024','r_foot'),
      lUpper:role('lShldrBend_042','l_upperarm'),rUpper:role('rShldrBend_067','r_upperarm'),
      lForearm:role('lForearmBend_044','l_forearm'),rForearm:role('rForearmBend_069','r_forearm'),
      lHand:role('lHand_046','l_hand'),rHand:role('rHand_071','r_hand'),
      lCollar:role('lCollar_041','l_shoulder'),rCollar:role('rCollar_066','r_shoulder'),
      lPect:role('lPectoral_0169','l_pectoral'),rPect:role('rPectoral_0170','r_pectoral'),
    }
    const makeRef=bone=>{
      if(!bone)return null
      const rest=restByBone.get(bone)
      return {
        bone,restLocal:restLocalOf(bone),restPos:(rest?.position||bone.position).clone(),
        restScale:(rest?.scale||bone.scale).clone(),
        parentRestWorld:parentRestWorldOf(bone),
      }
    }
    aliveBones=[]
    for(const entry of [rigRoles.spineLower,rigRoles.chestLower,rigRoles.chestUpper,rigRoles.neckLower,rigRoles.neckUpper]){
      if(!entry)continue
      const rest=restByBone.get(entry)
      if(!rest)continue
      aliveBones.push({bone:entry,restLocal:rest.quaternion.clone(),parentRestWorld:rest.parentRestWorld.clone()})
    }
    headRig=makeRef(rigRoles.head)
    faceBones={}
    const faceNames=['lowerJaw_093','BelowJaw_0115','Chin_0112','lCheekUpper_0148','rCheekUpper_0149','CenterBrow_0126','lBrowMid_0124','rBrowMid_0120','lBrowOuter_0125','rBrowOuter_0122','Nose_0150','LipUpperMiddle_0161','LipLowerMiddle_0107','lLipCorner_0104','rLipCorner_0110','lEyelidUpper_0130','lEyelidUpperInner_0129','lEyelidUpperOuter_0131','rEyelidUpper_0138','rEyelidUpperInner_0137','rEyelidUpperOuter_0139','lEar_0167','rEar_0168']
    for(const name of faceNames){
      const bone=model.getObjectByName(name)
      if(bone&&bone.isBone)faceBones[name]=makeRef(bone)
    }
    fingerRig=[];toeRig=[]
    const wp=bone=>{const rest=restByBone.get(bone);return (rest?.worldPosition?rest.worldPosition.clone():bone.getWorldPosition(new THREE.Vector3()))}
    // Finger/toe curl rigs: resolve digits through the VRM humanoid map first
    // (any mapped skeleton), then fall back to the legacy bone-name patterns.
    const fingerSpecs=[
      ['Thumb',0.46,['ThumbMetacarpal','ThumbProximal','ThumbDistal']],
      ['Index',0.6,['IndexProximal','IndexIntermediate','IndexDistal']],
      ['Mid',0.62,['MiddleProximal','MiddleIntermediate','MiddleDistal']],
      ['Ring',0.64,['RingProximal','RingIntermediate','RingDistal']],
      ['Pinky',0.66,['LittleProximal','LittleIntermediate','LittleDistal']],
    ]
    for(const [S,pre] of [['l','left'],['r','right']]){
      const chains=fingerSpecs.map(([name,angle,rm])=>({name,angle,bones:rm.map(b=>viaHumanoid(pre+b)).filter(Boolean)}))
      for(const c of chains){
        if(c.bones.length)continue
        const lower=c.name.toLowerCase()
        for(const digit of [1,2,3]){
          const bone=findBone([
            new RegExp('^'+S+c.name+digit+'(_|$)'),
            new RegExp('^'+S+'_'+lower+digit+'$'),
            new RegExp('^'+S+c.name+digit+'_'),
          ])
          if(bone)c.bones.push(bone)
        }
      }
      const indexChain=chains[1].bones,pinkyChain=chains[4].bones
      const hand=viaHumanoid(pre+'Hand')||findBone([new RegExp('^'+S+'Hand(_|$)'),new RegExp('^'+S+'_hand$')])
      if(!hand||!indexChain.length||!pinkyChain.length)continue
      const wrist=wp(hand),ip=wp(indexChain[0]),kp=wp(pinkyChain[0])
      const fwd=_v.copy(ip).add(kp).multiplyScalar(0.5).sub(wrist).normalize().clone()
      const sideAxis=_v2.copy(kp).sub(ip).normalize().clone()
      const palm=sideAxis.clone().cross(fwd).normalize()
      // Mirror the palm normal for the right hand: the cross product is a
      // pseudovector, so without the flip the right fingers curl backwards.
      if(S==='r')palm.negate()
      for(const {name,angle,bones:chain} of chains){
        if(!chain.length)continue
        for(let i=0;i<chain.length;i++){
          const bone=chain[i],p0=wp(bone)
          const p1=i+1<chain.length?wp(chain[i+1]):null
          let dir
          if(p1)dir=p1.clone().sub(p0).normalize()
          else if(i>0)dir=p0.clone().sub(wp(chain[i-1])).normalize()
          else dir=fwd.clone()
          const axis=dir.cross(palm).normalize()
          fingerRig.push({
            bone,restLocal:restLocalOf(bone),
            parentRestWorld:parentRestWorldOf(bone),
            axis,angle,
          })
        }
      }
      const foot=viaHumanoid(pre+'Foot')||findBone([new RegExp('^'+S+'Foot(_|$)'),new RegExp('^'+S+'_foot$')])
      const toe=viaHumanoid(pre+'Toes')||findBone([new RegExp('^'+S+'Toe(_|$)'),new RegExp('^'+S+'_toes$')])
      if(foot&&toe){
        const dir=wp(toe).sub(wp(foot)).normalize()
        const axis=dir.cross(DOWN_AXIS).normalize()
        toeRig.push({
          bone:toe,restLocal:restLocalOf(toe),
          parentRestWorld:parentRestWorldOf(toe),
          axis,angle:0.5,
        })
      }
    }
  }
  // Auto-detect garments from the common Cloth_* convention and, for generic
  // third-party GLBs, from reasonable clothing mesh/material words (tops,
  // dresses, bottoms, footwear, outerwear, accessories).
  const GARMENT_HINT=/(?:^|[^a-z])(tops?|shirts?|blouses?|tees?|tanks?|hoodies?|sweaters?|jackets?|coats?|vests?|cardigans?|dresses?|skirts?|shorts?|pants?|trousers?|jeans?|leggings?|socks?|stockings?|boots?|shoes?|sneakers?|sandals?|heels?|gloves?|hats?|scarves?|belts?|aprons?|cloaks?|bras?|underwear|panties|briefs?|lingerie|robes?|kimonos?|uniforms?|armou?r)(?:$|[^a-z])/i
  const NON_GARMENT_NAME=/^(Hair|Eyelash|Brow|Eye|EyeMoisture|Moisture|Teeth|Tongue|Head|Body|Face|Ears?|Lips?|Mouth|Sclera|Iris|Pupil|Cornea|Genitalia|Fingernails?|Toenails?|GNM|Liminara_(Face|Lips|Teeth|Ears|EyeSocket|Mouth|Torso|Legs|Arms|EyeMoisture))(?=$|[\s_.-]|\d)/i
  function garmentIdFromWord(word){
    return String(word||'').toLowerCase().replace(/s$/,'').replace(/[^a-z0-9]+/g,'_').slice(0,40)
  }
  function garmentNameFromWord(word){
    const text=String(word||'').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_-]+/g,' ').trim()
    return text?text[0].toUpperCase()+text.slice(1).toLowerCase():'Garment'
  }
  function addAutoGarment(defs,id,name,object,materials){
    if(!id||!materials.length)return
    let def=defs.get(id)
    if(!def){
      def={id,name,object,materials:[],colors:{},default:true}
      defs.set(id,def)
    }
    for(const material of materials){
      const materialName=material.name||''
      if(!materialName||def.materials.includes(materialName))continue
      def.materials.push(materialName)
      if(!def.colors[materialName])def.colors[materialName]='#'+material.color.getHexString()
    }
  }
  function autoGarmentDefs(root){
    const defs=new Map()
    root.traverse(node=>{
      if(!node.isMesh)return
      const base=baseName(node)
      const materials=[node.material].flat().filter(Boolean)
      // Explicit Cloth_* material names always win.
      const clothMaterials=materials.filter(material=>/^Cloth_/i.test(material.name||''))
      if(clothMaterials.length){
        for(const material of clothMaterials){
          const match=(material.name||'').match(/^Cloth_(.+)$/i)
          if(!match)continue
          addAutoGarment(defs,garmentIdFromWord(match[1]),garmentNameFromWord(match[1]),base,[material])
        }
        return
      }
      // Generic clothing heuristic for third-party GLBs without Cloth_* names.
      const meshHint=base.match(GARMENT_HINT)
      if(NON_GARMENT_NAME.test(base)&&!meshHint)return
      let word=meshHint?meshHint[1]:null
      if(!word){
        for(const material of materials){
          const name=material.name||''
          if(SKIN_MATERIAL.test(name)||NON_GARMENT_NAME.test(name))continue
          const match=name.match(GARMENT_HINT)
          if(match){word=match[1];break}
        }
      }
      if(!word)return
      const garmentMats=materials.filter(material=>{
        const name=material.name||''
        if(!name||SKIN_MATERIAL.test(name)||NON_GARMENT_NAME.test(name))return false
        return true
      })
      addAutoGarment(defs,garmentIdFromWord(word),garmentNameFromWord(word),base,garmentMats)
    })
    return Array.from(defs.values())
  }

  function collectGarments(){
    const defs=Array.isArray(record?.garments)&&record.garments.length?record.garments:autoGarmentDefs(model)
    for(const def of defs){
      const meshes=[]
      const wanted=new Set(def.materials||[])
      model.traverse(node=>{
        if(!node.isMesh)return
        const base=baseName(node)
        const names=[node.material].flat().filter(Boolean).map(material=>material.name||'')
        if((def.object&&base===def.object)||names.some(name=>wanted.has(name)))meshes.push(node)
      })
      if(!meshes.length&&!wanted.size)continue
      const slot={id:def.id,name:def.name||def.id,object:def.object||'',materials:[...(def.materials||[])],meshes,colors:{...(def.colors||{})},default:def.default!==false}
      garmentSlots.set(slot.id,slot)
      for(const name of slot.materials){
        const material=materialByName.get(name)
        if(!material)continue
        if(!garmentMaterials.includes(material)){
          garmentMaterials.push(material)
          garmentSlotByMaterial.set(material,slot)
          if(material.userData.__glbBaseRoughness==null)material.userData.__glbBaseRoughness=Number.isFinite(material.roughness)?material.roughness:0.8
          if(material.userData.__glbDefaultColor==null)material.userData.__glbDefaultColor='#'+material.color.getHexString()
          if(!slot.colors[name])slot.colors[name]=material.userData.__glbDefaultColor
          const c=installGrade(material,'dye')
          if(c)dyeControls.push(c)
          const sway=installSway(material,'cloth')
          if(sway)swayControllers.push(sway)
        }
      }
    }
  }

  // GLTFLoader fills a morph target without a NORMAL accessor with the base
  // normal attribute. With relative morph targets that adds the base normal
  // once per missing target, so weights summing below -1 flip the lighting.
  // Share one zero delta attribute for every missing normal target instead.
  function sanitizeMorphNormals(node){
    const geometry=node.geometry
    const normals=geometry?.morphAttributes?.normal
    const base=geometry?.attributes?.normal
    if(!normals||!base)return
    let zero=null
    for(let i=0;i<normals.length;i++){
      if(normals[i]!==base)continue
      if(!zero)zero=new THREE.BufferAttribute(new Float32Array(base.count*3),3)
      normals[i]=zero
    }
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
      sanitizeMorphNormals(node)
      const base=baseName(node)
      for(const material of [node.material].flat()){
        if(!material)continue
        if(!materialByName.has(material.name||''))materialByName.set(material.name||'',material)
        configureSkin(material)
        configureEyes(material)
        configureFeatures(material)
        if(/^Hair/i.test(material.name||'')&&!hairMaterials.includes(material)){
          hairMaterials.push(material)
          if(material.userData.__glbBaseRoughness==null)material.userData.__glbBaseRoughness=Number.isFinite(material.roughness)?material.roughness:1
          const sway=installSway(material,'hair')
          if(sway)swayControllers.push(sway)
        }
      }
      if(/^Hair/i.test(base)){
        if(!hairParts.has(base))hairParts.set(base,[])
        hairParts.get(base).push(node)
      }
      if(/Eyelash/i.test(base)&&!lashMeshes.includes(node))lashMeshes.push(node)
      if(/Brows/i.test(base)&&!browMeshes.includes(node))browMeshes.push(node)
      if(node.morphTargetDictionary&&node.morphTargetInfluences){
        for(const key of Object.keys(node.morphTargetDictionary)){
          node.morphTargetInfluences[node.morphTargetDictionary[key]]=0
          if(!morphNames.includes(key))morphNames.push(key)
        }
      }
    })
    collectGarments()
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
    captureRestBones()
    activeHumanoid=state?.humanoid??{}
    captureRigRefs()
    hasIdentityMorphs=morphNames.some(key=>key.startsWith('GNM_Identity_'))
    hasFaceIdentityMorphs=morphNames.some(key=>key.startsWith('GNM_Identity_face_'))
    hasBodyMorphs=morphNames.some(key=>key.startsWith('Body_'))
    captureBodyData()
    captureGroundData()
    sculptTool=createFreehandSculpt(model);sculptSignature='[]'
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
    let advanced=false
    if(mixer&&currentAction&&wasPlaying&&!currentAction.paused){
      mixer.update(dt)
      const duration=currentAction.getClip().duration||0
      if(currentAction.loop===THREE.LoopOnce&&currentAction.time>=duration-1e-4){
        currentAction.paused=true
        finished=true
        wasPlaying=false
      }
      advanced=true
    }
    const dynamics=figure.dynamicsActive
    if(dynamics){
      swayTime+=dt
      for(const c of swayControllers)c.uniforms.uSwayTime.value=swayTime
    }
    if(!advanced&&!dynamics)return false
    if(!advanced&&dynamics)restoreRestBones()
    applyAlive(current)
    applyBody(current)
    applyGaze(current)
    applyFace(current)
    applyPose(current)
    if(model){model.updateMatrixWorld(true);applyGrounding(current)}
    applyVoice(current)
    return figure.animating||dynamics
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

  figure.rigRefs=()=>({fingers:fingerRig.length,toes:toeRig.length,hands:handBones.length,feet:footBones.length,eyes:Object.keys(eyeRig||{}).length,humanoid:Object.keys(activeHumanoid).length,roles:Object.keys(rigRoles).filter(k=>rigRoles[k]).length})
  figure.jointPositions=()=>{if(model)model.updateMatrixWorld(true);return jointPositions()}
  figure.sculptAt=(camera,x,y,options)=>sculptTool?.sculptAt(camera,x,y,options)||null
  figure.sculptPoints=()=>sculptTool?.points()||[]
  figure.applyState=applyState
  figure.loadCharacter=loadCharacter
  figure._setCamera=()=>{}
  return figure
}
