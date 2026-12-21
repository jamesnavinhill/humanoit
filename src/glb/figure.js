// Local GLB character figure backend: loads a character GLB from the local
// GLB library with its own skinned multi-mesh scene, skeleton, authored PBR
// materials, morph targets, hair/eye/garment metadata and embedded animation
// clips. Applies s.glb.
import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {installGrade,measureEyeMap} from '../genesis/grade.js'
import {glbCharacterBytes} from './assets.js'
import {glbCharacter} from './library.js'
import {defaultGlbState} from './state.js'

const SKIN_MATERIAL=/^(Head|Body|Arms|Legs|Fingernails|Toenails|Mouth Cavity|Mouth|Torso|Face|Ears|Lips|Genitalia|EyeSocket|GNM Head)(-|$)/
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
  let restBones=[],eyeRig=null,fingerRig=[],toeRig=[],handBones=[],footBones=[],swayTime=0
  let counts=null,current=null,lastLook=null,clayMaterial=null
  const skinGrades=[],skinMaterials=[],morphNames=[]
  const hairParts=new Map(),hairMaterials=[],lashMaterials=[],browMaterials=[],lashMeshes=[],browMeshes=[]
  const eyeGrades=[],wetMaterials=[],lashGrades=[]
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
    get actionTime(){return currentAction?currentAction.time:0},
    get clipDuration(){return currentAction?.getClip?.()?.duration||0},
    get finished(){return finished},
    get animating(){return !!currentAction&&wasPlaying&&!currentAction.paused&&currentAction.isRunning()},
    get dynamicsActive(){return swayControllers.some(c=>c.uniforms.uSwayAmp.value>0.00001)},
    get hasHair(){return hairParts.size>0},
    get hasClothing(){return garmentSlots.size>0},
    get hairPartNames(){return Array.from(hairParts.keys())},
    get garments(){return Array.from(garmentSlots.values()).map(({id,name,object,materials,colors})=>({id,name,object,materials,colors:{...colors}}))},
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
    eyeGrades.length=0;wetMaterials.length=0;lashGrades.length=0
    garmentSlots.clear();garmentMaterials.length=0;dyeControls.length=0;garmentSlotByMaterial.clear()
    swayControllers.length=0
    materialByName=new Map()
    model=null;gltf=null;record=null;character=null;counts=null;current=null
    mixer=null;actions=new Map();currentAction=null;currentClip='';wasPlaying=false;finished=false;lastSeek=-1
    restBones=[];eyeRig=null;fingerRig=[];toeRig=[];handBones=[];footBones=[];swayTime=0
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
    if(name==='Irises'&&!eyeGrades.some(c=>c.material===material)){
      if(material.userData.__glbBaseRoughness==null)material.userData.__glbBaseRoughness=Number.isFinite(material.roughness)?material.roughness:0.5
      const c=installGrade(material,'eye')
      if(c){
        c.uniforms.uEyeMap.value.set(0.249,0.252,0.748,0.250)
        c.uniforms.uEyePupil.value.set(0.046,1)
        try{
          const image=material.map?.image
          if(image&&image.width&&image.height){
            const measured=measureEyeMap(image)
            if(measured?.found>=2){
              c.uniforms.uEyeMap.value.set(...measured.centers)
              c.uniforms.uEyePupil.value.set(measured.radius,1)
            }
          }
        }catch{}
        eyeGrades.push(c)
      }
    }
    if(/^(Cornea|EyeMoisture|EyeMoisture_Lash)$/.test(name)&&!wetMaterials.includes(material)){
      if(material.userData.__glbBaseRoughness==null)material.userData.__glbBaseRoughness=Number.isFinite(material.roughness)?material.roughness:0.4
      wetMaterials.push(material)
    }
    if(name==='Eyelashes'&&!lashGrades.some(c=>c.material===material)){
      const c=installGrade(material,'tint')
      if(c){lashGrades.push(c);lashMaterials.push(material)}
    }
    if(name==='Brows01'&&!browMaterials.includes(material))browMaterials.push(material)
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

  function applyShape(g){
    const shape=g?.shape||{}
    const hs=Math.min(1.5,Math.max(0.5,finiteOr(shape.hands,1)))
    const fs=Math.min(1.5,Math.max(0.5,finiteOr(shape.feet,1)))
    for(const {bone} of handBones)bone.scale.setScalar(hs)
    for(const {bone} of footBones)bone.scale.setScalar(fs)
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
    for(const c of lashGrades)c.uniforms.uTint.value.set(lash)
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
    applyViewport(look)
  }

  function applyMotion(g){
    if(!mixer)return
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
    const info=record?.clips?.find(item=>item.name===clip)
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

  function applyState(g,look){
    if(!model||!g)return
    current=g;lastLook=look
    const morphs=g.morphs||{}
    model.traverse(node=>{
      if(!node.isMesh||!node.morphTargetDictionary)return
      const dict=node.morphTargetDictionary,influences=node.morphTargetInfluences||[]
      for(const key of Object.keys(dict))influences[dict[key]]=Number(morphs[key])||0
    })
    applyVisibility(g)
    applyMotion(g)
    applyGaze(g)
    applyShape(g)
    applyPose(g)
    applyDynamics(g)
    applyLook(g,look)
    model.updateMatrixWorld(true)
  }

  function captureRestBones(){
    restBones=[]
    model.traverse(node=>{
      if(!node.isBone)return
      restBones.push({node,position:node.position.clone(),quaternion:node.quaternion.clone(),scale:node.scale.clone()})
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
    eyeRig={}
    for(const side of ['l','r']){
      const bone=findBone([new RegExp('^'+side+'Eye(_|$)'),new RegExp('^'+side+'_eye$')])
      if(bone)eyeRig[side]={
        bone,restLocal:bone.quaternion.clone(),
        parentRestWorld:(bone.parent?.getWorldQuaternion(new THREE.Quaternion()))||new THREE.Quaternion().identity(),
      }
    }
    handBones=[];footBones=[]
    model.traverse(node=>{
      if(!node.isBone)return
      if(/^lHand(_|$)/.test(node.name)||/^rHand(_|$)/.test(node.name)||/^[lr]_hand$/.test(node.name))handBones.push({bone:node})
      if(/^lFoot(_|$)/.test(node.name)||/^rFoot(_|$)/.test(node.name)||/^[lr]_foot$/.test(node.name))footBones.push({bone:node})
    })
    fingerRig=[];toeRig=[]
    const wp=bone=>bone.getWorldPosition(new THREE.Vector3())
    const fingerSpecs=[
      ['Thumb',0.46],['Index',0.6],['Mid',0.62],['Ring',0.64],['Pinky',0.66],
    ]
    for(const side of ['l','r']){
      const S=side==='l'?'l':'r',C=side==='l'?'L':'R'
      const hand=findBone([new RegExp('^'+S+'Hand(_|$)'),new RegExp('^'+S+'_hand$')])
      const index1=findBone([new RegExp('^'+S+'Index1(_|$)'),new RegExp('^'+S+'_index1$')])
      const pinky1=findBone([new RegExp('^'+S+'Pinky1(_|$)'),new RegExp('^'+S+'_pinky1$')])
      if(!hand||!index1||!pinky1)continue
      const wrist=wp(hand),ip=wp(index1),kp=wp(pinky1)
      const fwd=_v.copy(ip).add(kp).multiplyScalar(0.5).sub(wrist).normalize().clone()
      const sideAxis=_v2.copy(kp).sub(ip).normalize().clone()
      const palm=sideAxis.clone().cross(fwd).normalize()
      for(const [name,angle] of fingerSpecs){
        const chain=[]
        for(const digit of [1,2,3]){
          const bone=findBone([
            new RegExp('^'+S+name+digit+'(_|$)'),
            new RegExp('^'+S+'_'+name.toLowerCase()+digit+'$'),
            new RegExp('^'+S+name+digit+'_'),
          ])
          if(bone)chain.push(bone)
        }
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
            bone,restLocal:bone.quaternion.clone(),
            parentRestWorld:(bone.parent?.getWorldQuaternion(new THREE.Quaternion()))||new THREE.Quaternion().identity(),
            axis,angle,
          })
        }
      }
      const foot=findBone([new RegExp('^'+S+'Foot(_|$)'),new RegExp('^'+S+'_foot$')])
      const toe=findBone([new RegExp('^'+S+'Toe(_|$)'),new RegExp('^'+S+'_toes$')])
      if(foot&&toe){
        const dir=wp(toe).sub(wp(foot)).normalize()
        const axis=dir.cross(DOWN_AXIS).normalize()
        toeRig.push({
          bone:toe,restLocal:toe.quaternion.clone(),
          parentRestWorld:(toe.parent?.getWorldQuaternion(new THREE.Quaternion()))||new THREE.Quaternion().identity(),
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
      const base=baseName(node)
      for(const material of [node.material].flat()){
        if(!material)continue
        if(!materialByName.has(material.name||''))materialByName.set(material.name||'',material)
        configureSkin(material)
        configureEyes(material)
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
    captureRigRefs()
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
    applyGaze(current)
    applyShape(current)
    applyPose(current)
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

  figure.jointPositions=()=>{if(model)model.updateMatrixWorld(true);return jointPositions()}
  figure.applyState=applyState
  figure.loadCharacter=loadCharacter
  figure._setCamera=()=>{}
  return figure
}
