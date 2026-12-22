// DAZ Studio bridge figure backend: loads a character GLB exported through
// the local DAZ character bridge (143-bone G9 skeleton, 41+ morph targets,
// authored maps) and drives the full native control set.
import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {installGrade} from '../genesis/grade.js'
import {createFreehandSculpt} from '../sculpt/freehand.js'
import {DAZ_CLIP_TEMPLATES} from './controls.js'
import {dazCharacterBytes} from './assets.js'
import {dazCharacter} from './library.js'

const SKIN_MATERIAL=/^(Head|Body|Arms|Legs|Fingernails|Toenails|Mouth Cavity|Mouth)(-|$)/
const CLOTHING_NAME=/^(Cloth|Top|Shirt|Shorts|Pants|Skirt|Dress|Shoes|Boots|Stockings|Socks|Jacket|Coat|Gloves|Hat|Scarf|Belt)(-|_|$)/i
const _v=new THREE.Vector3(),_v2=new THREE.Vector3(),_q=new THREE.Quaternion(),_q2=new THREE.Quaternion(),_q3=new THREE.Quaternion(),_e=new THREE.Euler()
const clamp=(value,min,max)=>Math.min(max,Math.max(min,Number(value)||0))
const finite=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback
const TEMPLATE_BONES={
  wave:{r_upperarm:p=>[0,0,-1.15-.12*Math.sin(4*Math.PI*p)],r_forearm:p=>[0,0,-.35*Math.sin(4*Math.PI*p)],head:p=>[0,.08*Math.sin(2*Math.PI*p),0],l_upperarm:p=>[0,0,.05*Math.sin(2*Math.PI*p)]},
  nod:{neck1:p=>[.16*Math.sin(2*Math.PI*p),0,0],head:p=>[.20*Math.sin(2*Math.PI*p),0,0]},
  sway:{spine1:p=>[0,0,.13*Math.sin(2*Math.PI*p)],spine4:p=>[0,0,-.11*Math.sin(2*Math.PI*p)],head:p=>[0,0,-.07*Math.sin(2*Math.PI*p)],hip:p=>[0,.08*Math.sin(2*Math.PI*p),0]},
  twist:{hip:p=>[0,.24*Math.sin(2*Math.PI*p),0],spine1:p=>[0,-.13*Math.sin(2*Math.PI*p),0],spine4:p=>[0,-.13*Math.sin(2*Math.PI*p),0],head:p=>[0,.06*Math.sin(2*Math.PI*p),0]},
  march:{l_thigh:p=>[-.42*Math.sin(2*Math.PI*p),0,0],r_thigh:p=>[.42*Math.sin(2*Math.PI*p),0,0],l_shin:p=>[.30*Math.max(0,-Math.sin(2*Math.PI*p)),0,0],r_shin:p=>[.30*Math.max(0,Math.sin(2*Math.PI*p)),0,0],l_upperarm:p=>[.22*Math.sin(2*Math.PI*p),0,0],r_upperarm:p=>[-.22*Math.sin(2*Math.PI*p),0,0]},
  stretch:{l_upperarm:p=>[0,0,1.0+.08*Math.sin(2*Math.PI*p)],r_upperarm:p=>[0,0,-1.0-.08*Math.sin(2*Math.PI*p)],l_forearm:p=>[0,0,.15],r_forearm:p=>[0,0,-.15],spine4:p=>[-.08,0,0],head:p=>[-.10,0,0]},
  idle:{spine1:p=>[.022*Math.sin(2*Math.PI*p),0,0],spine4:p=>[.028*Math.sin(2*Math.PI*p),0,0],head:p=>[-.016*Math.sin(2*Math.PI*p),0,0],l_upperarm:p=>[0,0,.018*Math.sin(2*Math.PI*p)],r_upperarm:p=>[0,0,-.018*Math.sin(2*Math.PI*p)]},
}
const ACTION={templateId:id=>id,templateLabel:id=>DAZ_CLIP_TEMPLATES.find(t=>t[0]===id)?.[1]||id}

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
  const restByBone=new Map(),bonesByName=new Map(),roles={},faceBones={},eyeBones={},fingers={l:[],r:[]},toes={l:[],r:[]}
  let browMeshes=[],lashMeshes=[],eyeMaterials=[],teethMaterials=[],eyeGrade=[],browGrade=[],lashGrade=[],teethGrade=[],clothingMeshes=[]
  let sculptTool=null,sculptSignature='[]',baseMeasure=null,restHeadY=0
  let clipTime=0,lastClip='',lastRequestedTime=null,motionPlaying=false,motionFinished=false,actionTime=0
  let voice={audio:null,meta:null,wasPlaying:false,lastOffset:0}

  const figure={
    body,group,geometry,
    get model(){return model},get character(){return character},get characterInfo(){return record},
    get ready(){return !!model},get counts(){return counts},get morphNames(){return morphNames.slice()},
    get garments(){return clothingMeshes.map(n=>n.name)},
    get animating(){return !!(motionPlaying&&current?.motion?.clip)},
    get dynamicsActive(){return false},
    get actionTime(){return actionTime},get currentClip(){return current?.motion?.clip||''},
    get clipInfo(){return clipInfo()},get customClipNames(){return (current?.motion?.customClips||[]).map(i=>i.name)},
    get customClipMeta(){return new Map((current?.motion?.customClips||[]).map(i=>[i.name,{name:i.name,loop:i.loop!==false,duration:i.duration,kind:'custom',template:i.template,amplitude:i.amplitude}]))},
    get voiceLoaded(){return !!voice.audio},get voiceMeta(){return voice.meta},
    get voicePlaying(){return !!(voice.audio&&!voice.audio.paused)},get voiceTime(){return voice.audio?.currentTime||0},
    get sculptMesh(){return sculptTool?.mesh||null},
    attachRenderer(next){renderer=next},update,applyState,setCharacter,dispose,jointPositions,step,
    bodyMeasurements,faceMeasurements,limbMeasurements,analyzeContacts,exportRiggedGlb,setVoiceAudio,sculptAt,sculptPoints,
    previewSurface(){},updatePolish(look){lastLook=look;applyState(current,look)},
    animateEyes(){return false},get jointNames(){return body.jointNames||[]},
    onCharacterReady:null,onCharacterError:null,
  }

  function resetCharacter(){
    for(const material of skinMaterials)material.userData.__dazGrade=null
    if(voice.audio){try{voice.audio.pause();voice.audio.src=''}catch{}}
    voice={audio:null,meta:null,wasPlaying:false,lastOffset:0}
    const disposed=new Set()
    if(model){
      model.traverse(node=>{
        if(!node.isMesh)return
        if(node.userData?.__dazMaterial)delete node.userData.__dazMaterial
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
    restByBone.clear();bonesByName.clear()
    for(const key of Object.keys(roles))delete roles[key];for(const key of Object.keys(faceBones))delete faceBones[key];for(const key of Object.keys(eyeBones))delete eyeBones[key]
    fingers.l=[];fingers.r=[];toes.l=[];toes.r=[]
    browMeshes=[];lashMeshes=[];eyeMaterials=[];teethMaterials=[];eyeGrade=[];browGrade=[];lashGrade=[];teethGrade=[];clothingMeshes=[];lashMats=[];browMats=[]
    sculptTool=null;sculptSignature='[]';baseMeasure=null;restHeadY=0
    model=null;record=null;character=null;counts=null;current=null
    motionPlaying=false;motionFinished=false;clipTime=0;lastClip='';lastRequestedTime=null;actionTime=0
    body.jointNames=[];body.parents=[]
    geometry.boundingBox.makeEmpty()
  }

  function countFacts(root){
    const meshes=new Set(),materials=new Set(),textures=new Set()
    let triangles=0,bones=0
    root.traverse(node=>{
      if(!node.isMesh)return
      meshes.add(node.name.replace(/_\d+$/,'').replace(/\.\d+$/,''))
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
    if(!material.userData.__dazGrade){const c=installGrade(material,'skin');if(c){skinGrades.push(c);material.userData.__dazGrade=c}}
  }
  function installColorGrade(material){
    if(!material)return null
    if(!material.userData.__dazColorGrade){
      material.userData.__dazColorGrade=installGrade(material,'skin')
      if(material.userData.__dazColorGrade&&!material.userData.__dazBaseRoughness)material.userData.__dazBaseRoughness=Number.isFinite(material.roughness)?material.roughness:0.6
    }
    return material.userData.__dazColorGrade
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
      if(mode==='clay'){node.userData.__dazMaterial??=node.material;node.material=clayMaterial}
      else if(node.userData.__dazMaterial){node.material=node.userData.__dazMaterial;delete node.userData.__dazMaterial}
      for(const material of [node.material].flat())if(material&&'wireframe' in material)material.wireframe=mode==='wire'
    })
  }

  function resetPose(){for(const [bone,rest] of restByBone){bone.position.copy(rest.position);bone.quaternion.copy(rest.quaternion);bone.scale.copy(rest.scale)}}
  function rest(boneName){return restByBone.get(bonesByName.get(boneName))}
  function shiftBone(name,x,y,z){
    if(!x&&!y&&!z)return
    const bone=bonesByName.get(name),r=restByBone.get(bone);if(!r)return
    _v.set(x,y,z);_q2.copy(r.parentQ).invert();_v.applyQuaternion(_q2);bone.position.add(_v)
  }
  function scaleBone(name,x=1,y=1,z=1){const bone=bonesByName.get(name);if(bone)bone.scale.multiply(_v.set(x,y,z))}
  function rotateBoneWorld(name,q){const bone=bonesByName.get(name),r=restByBone.get(bone);if(!r)return;_q2.copy(r.parentQ).invert().multiply(q).multiply(r.parentQ);bone.quaternion.premultiply(_q2)}

  function applyGaze(d){
    const gaze=d?.face?.gaze||{}
    const yaw=clamp(gaze.yaw,-35,35),pitch=clamp(gaze.pitch,-30,30)
    if(Math.abs(yaw)<1e-5&&Math.abs(pitch)<1e-5)return
    _q.setFromAxisAngle(_v.set(0,1,0),yaw*Math.PI/180)
    _q2.setFromAxisAngle(_v.set(1,0,0),pitch*Math.PI/180)
    _q.multiply(_q2)
    for(const name of ['l_eye','r_eye'])rotateBoneWorld(name,_q)
  }

  function applyHeadTransform(d){
    const t=d?.face?.transform||{}
    const yaw=clamp(t.yaw,-60,60),pitch=clamp(t.pitch,-35,35),roll=clamp(t.roll,-35,35)
    if(Math.abs(yaw)>1e-5||Math.abs(pitch)>1e-5||Math.abs(roll)>1e-5){
      _q.setFromEuler(_e.set(pitch*Math.PI/180,yaw*Math.PI/180,roll*Math.PI/180,'YXZ'))
      rotateBoneWorld('head',_q)
    }
    const sx=clamp(t.shiftX,-0.08,0.08),sy=clamp(t.shiftY,-0.08,0.08)
    if(sx||sy)shiftBone('head',sx,sy,0)
  }

  function applyFace(d){
    const face=d?.face||{}
    const on=face.apply!==false
    const blend=on?clamp(finite(face.blend,1),0,1):0
    const sh=id=>blend*finite(face.shape?.[id],0),sc=id=>blend*finite(face.sculpt?.[id],0)
    if(blend>1e-5){
      const jawW=sh('jawWidth'),scJaw=sc('jawScale'),jSh=sc('jawShift')
      if(jawW||scJaw)scaleBone('lowerjaw',1+0.24*jawW+0.16*scJaw,1+0.06*jawW+0.08*scJaw,1+0.06*jawW+0.08*scJaw)
      if(jSh)shiftBone('lowerjaw',0.012*jSh,0,0)
      if(sh('jawForward')){shiftBone('lowerjaw',0,0,0.012*sh('jawForward'));shiftBone('chin',0,0,0.006*sh('jawForward'))}
      if(sh('chinLength'))shiftBone('chin',0,-0.018*sh('chinLength'),0.003*sh('chinLength'))
      const ck=sh('cheekVolume'),fw=sh('faceWidth'),cl=sc('cheekLift')
      for(const n of ['l_cheek','r_cheek','l_cheeklower','r_cheeklower'])scaleBone(n,1+0.18*fw+0.15*ck+0.08*cl,1+0.15*ck+0.08*cl,1+0.15*ck+0.08*cl)
      if(cl)for(const n of ['l_cheek','r_cheek'])shiftBone(n,0,0.012*cl,0)
      const bl=sh('browLift'),bt=sc('browTilt')
      for(const n of ['centerbrow','l_browinner','r_browinner'])if(bl)shiftBone(n,0,0.014*bl,0)
      for(const n of ['l_browouter','r_browouter']){if(bl)shiftBone(n,0,0.012*bl,0);if(bt)shiftBone(n,0,(n[0]==='l'?1:-1)*0.012*bt,0)}
      const nw=sh('noseWidth');if(nw){scaleBone('l_nostril',1+0.2*nw,1,1);scaleBone('r_nostril',1+0.2*nw,1,1)}
      const lf=sh('lipFullness'),lw=sc('lipWidth')
      for(const n of ['lipuppermiddle','liplowermiddle','l_lipupper','r_lipupper','l_liplower','r_liplower']){
        if(lf)shiftBone(n,0,0.008*lf*(n.includes('upper')?1:-1),0.005*lf)
        if(lw)scaleBone(n,1+0.16*lw,1,1)
      }
      for(const n of ['l_lipcorner','r_lipcorner']){if(lf)shiftBone(n,(n[0]==='l'?1:-1)*0.004*lf,0,0);if(lw)shiftBone(n,(n[0]==='l'?1:-1)*0.008*lw,0,0)}
      const eo=sh('eyeOpening'),el=sc('eyelidOpen')
      for(const n of ['l_eyelidupper','r_eyelidupper'])if(eo||el)shiftBone(n,0,0.01*eo+0.012*el,0)
      for(const n of ['l_eyelidlower','r_eyelidlower'])shiftBone(n,0,-0.006*eo-0.008*el,0)
      const es=sh('earScale')+sc('earScale')
      if(es){scaleBone('l_ear',1+0.2*es,1+0.2*es,1+0.2*es);scaleBone('r_ear',1+0.2*es,1+0.2*es,1+0.2*es)}
    }
  }

  function applyLimbs(d){
    const hands=d?.hands||{},feet=d?.feet||{}
    const hs=clamp(finite(hands.scale,1),0.5,1.5),fs=clamp(finite(feet.scale,1),0.5,1.5)
    if(Math.abs(hs-1)>1e-5){scaleBone('l_hand',hs,hs,hs);scaleBone('r_hand',hs,hs,hs)}
    if(Math.abs(fs-1)>1e-5){scaleBone('l_foot',fs,fs,fs);scaleBone('r_foot',fs,fs,fs)}
    const curl=clamp(finite(hands.pose,0),0,1),spread=clamp(finite(hands.spread,0),-0.5,1)
    for(const side of ['l','r'])for(const [name,bonesList] of Object.entries(fingers[side])){
      for(let i=0;i<bonesList.length;i++){
        const bone=bonesList[i],r=restByBone.get(bone);if(!r)continue
        _q2.setFromEuler(_e.set(curl*(i===0?0.55:0.85),0,spread*(side==='l'?1:-1)*(i===0?0.18:0.04),'XYZ'))
        bone.quaternion.copy(r.quaternion).multiply(_q2)
      }
    }
    const tcurl=clamp(finite(feet.pose,0),0,1),tspread=clamp(finite(feet.spread,0),-0.5,1)
    for(const side of ['l','r'])for(const list of toes[side]){
      for(let i=0;i<list.length;i++){const bone=list[i],r=restByBone.get(bone);if(!r)continue;_q2.setFromEuler(_e.set(tcurl*(i===0?0.35:0.5),0,tspread*(side==='l'?1:-1)*0.08,'XYZ'));bone.quaternion.copy(r.quaternion).multiply(_q2)}
    }
  }

  function clipDuration(name){
    const motion=current?.motion||{}
    const custom=(motion.customClips||[]).find(i=>i.name===name)
    if(custom)return Math.max(1,Math.min(12,Number(custom.duration)||2))
    return DAZ_CLIP_TEMPLATES.some(t=>t[0]===name)?3:0
  }
  function clipInfo(){
    const info={}
    for(const [id,label] of DAZ_CLIP_TEMPLATES)info[id]={name:label,kind:id==='idle'?'idle':id==='march'?'locomotion':'gesture',loop:id==='idle',duration:id==='idle'?4:3}
    for(const item of current?.motion?.customClips||[])info[item.name]={name:item.name,kind:'custom',loop:item.loop!==false,duration:item.duration}
    return info
  }
  function applyClip(d){
    const motion=d?.motion||{}
    const name=motion.clip||''
    if(!name)return
    const custom=(motion.customClips||[]).find(i=>i.name===name)
    const template=custom?custom.template:name
    const fn=TEMPLATE_BONES[template]
    if(!fn)return
    const duration=custom?Math.max(1,Math.min(12,Number(custom.duration)||2)):3
    const amplitude=custom?clamp(finite(custom.amplitude,0.5),0.05,1):1
    const t=motion.loop===false?Math.min(clipTime,duration):clipTime%duration
    const p=duration>0?t/duration:0
    for(const [boneName,phaseFn] of Object.entries(fn)){
      const bone=bonesByName.get(boneName),r=restByBone.get(bone);if(!bone||!r)continue
      const a=phaseFn(p)
      _q2.setFromEuler(_e.set(a[0]*amplitude,a[1]*amplitude,a[2]*amplitude,'XYZ'))
      bone.quaternion.copy(r.quaternion).multiply(_q2)
    }
  }

  function applyVoice(d){
    const a=voice.audio
    if(!a)return
    const v=d?.voice||{}
    const on=v.on!==false,playing=!!d?.motion?.playing&&on
    a.volume=clamp(finite(v.volume,1),0,1);a.loop=v.loop===true
    const offset=clamp(finite(v.offset,0),0,Math.max(0,(a.duration||600)-0.02))
    if(playing){
      if(!voice.wasPlaying||Math.abs(offset-voice.lastOffset)>0.0005){try{a.currentTime=offset}catch{}}
      if(a.paused){try{const p=a.play();if(p?.catch)p.catch(()=>{})}catch{}}
    }else if(!a.paused){try{a.pause()}catch{}}
    voice.wasPlaying=playing;voice.lastOffset=offset
  }
  function setVoiceAudio(url,meta){
    if(voice.audio){try{voice.audio.pause();voice.audio.src=''}catch{}}
    voice.audio=null;voice.meta=meta||null;voice.wasPlaying=false;voice.lastOffset=0
    if(url){voice.audio=new Audio(url);voice.audio.preload='auto';if(current)applyVoice(current)}
  }

  function captureMeasure(){
    const wp=name=>{const b=bonesByName.get(name);return b?b.getWorldPosition(new THREE.Vector3()):null}
    const dist=(a,b)=>{const p=wp(a),q=wp(b);return p&&q?p.distanceTo(q):0}
    const head=wp('head'),minY=Math.min(...[...bonesByName.values()].map(b=>b.getWorldPosition(new THREE.Vector3()).y))
    restHeadY=head?head.y:1.6
    baseMeasure={height:Math.max(.5,restHeadY-minY+.14),shoulders:dist('l_upperarm','r_upperarm')*1.25||.36,
      armLength:dist('l_upperarm','l_forearm')+dist('l_forearm','l_hand'),
      legLength:dist('l_thigh','l_shin')+dist('l_shin','l_foot'),
      neckLength:dist('neck1','head'),
      handLength:dist('l_hand','l_mid1')||dist('l_hand','l_index1'),footLength:dist('l_foot','l_toes')||dist('l_foot','l_bigtoe1'),
      handWidth:dist('l_index1','l_pinky1'),footWidth:dist('l_bigtoe1','l_pinkytoe1')}
  }
  function bodyMeasurements(){
    if(!model||!baseMeasure)return []
    const m=current?.morphs||{},blend=clamp(finite(current?.bodyBlend,1),0,1)
    const mv=k=>blend*(finite(m[k],0))
    const cm=v=>Math.round(Math.max(0,v)*1000)/10
    const h=baseMeasure.height*(1+0.25*mv('body_bs_ProportionHeight')+0.04*mv('body_bs_ProportionLarger')-0.04*mv('body_bs_ProportionSmaller'))
    return [
      {id:'height',label:'Height',value:cm(h),unit:'cm'},
      {id:'shoulders',label:'Shoulder width',value:cm(baseMeasure.shoulders*(1+0.14*mv('body_bs_ProportionShoulderWidth'))),unit:'cm'},
      {id:'chest',label:'Chest',value:cm(baseMeasure.shoulders*0.82*(1+0.10*mv('body_bs_ProportionChestWidth')+0.10*mv('body_bs_ProportionChestDepth'))),unit:'cm'},
      {id:'waist',label:'Waist',value:cm(baseMeasure.shoulders*0.63*(1-0.08*mv('body_bs_ProportionSmallerBO'))),unit:'cm'},
      {id:'hips',label:'Hips',value:cm(baseMeasure.shoulders*0.86*(1+0.10*mv('BaseFeminine_body_bs_Body'))),unit:'cm'},
      {id:'arm',label:'Arm length',value:cm(baseMeasure.armLength*(1+0.14*mv('body_bs_ProportionArmsLength'))),unit:'cm'},
      {id:'leg',label:'Leg length',value:cm(baseMeasure.legLength*(1+0.14*mv('body_bs_ProportionLegsLength'))),unit:'cm'},
      {id:'neck',label:'Neck length',value:cm(baseMeasure.neckLength*(1+0.14*mv('head_bs_ProportionNeckLength'))),unit:'cm'},
    ]
  }
  function faceMeasurements(){
    if(!model||!baseMeasure)return []
    model.updateMatrixWorld(true)
    const wp=name=>{const b=bonesByName.get(name);return b?b.getWorldPosition(new THREE.Vector3()):null}
    const dist=(a,b)=>{const p=wp(a),q=wp(b);return p&&q?p.distanceTo(q)*1000:0}
    const mid=wp('l_eye')&&wp('r_eye')?wp('l_eye').add(wp('r_eye')).multiplyScalar(.5):null
    const eyeChin=mid&&wp('chin')?mid.distanceTo(wp('chin'))*1000:0
    const mm=v=>Math.round(Math.max(0,v)*10)/10
    return [
      {id:'ipd',label:'Interpupillary',value:mm(dist('l_eye','r_eye')),unit:'mm'},
      {id:'browChin',label:'Brow to chin',value:mm(dist('centerbrow','chin')),unit:'mm'},
      {id:'eyeChin',label:'Eye line to chin',value:mm(eyeChin),unit:'mm'},
      {id:'midface',label:'Midface width',value:mm(dist('l_cheek','r_cheek')),unit:'mm'},
      {id:'earSpan',label:'Ear span',value:mm(dist('l_ear','r_ear')),unit:'mm'},
      {id:'headHeight',label:'Head height',value:Math.round(baseMeasure.height*100)/10,unit:'cm'},
    ]
  }
  function limbMeasurements(part){
    if(!model||!baseMeasure)return []
    const cm=v=>Math.round(Math.max(0,v)*1000)/10
    if(part==='feet')return [{id:'footLength',label:'Foot length',value:cm(baseMeasure.footLength),unit:'cm'},{id:'footWidth',label:'Foot width',value:cm(baseMeasure.footWidth),unit:'cm'}]
    return [{id:'handLength',label:'Hand length',value:cm(baseMeasure.handLength),unit:'cm'},{id:'handWidth',label:'Hand width',value:cm(baseMeasure.handWidth),unit:'cm'}]
  }

  function applyMorphs(d){
    const morphs=d.morphs||{},blend=clamp(finite(d.bodyBlend,1),0,1)
    model.traverse(node=>{
      if(!node.isMesh||!node.morphTargetDictionary)return
      const dict=node.morphTargetDictionary,influences=node.morphTargetInfluences||[]
      for(const key of Object.keys(dict)){
        const value=Number(morphs[key])||0
        influences[dict[key]]=key.startsWith('facs_bs_')?value:value*blend
      }
    })
  }
  function applyLook(d,look){
    const skin=d.look?.skin||{}
    const tone=Number(skin.tone)||0,warmth=Number(skin.warmth)||0,saturation=Number.isFinite(Number(skin.saturation))?Number(skin.saturation):1,gloss=Math.max(0.2,Number(skin.gloss)||1)
    for(const c of skinGrades)c.uniforms.uGrade.value.set(tone,warmth,saturation,0)
    for(const material of skinMaterials){const base=material.userData.__dazBaseRoughness??0.6;material.roughness=Math.max(0.06,Math.min(1,base/gloss))}
    const eye=d.look?.eye||{}
    const hue=clamp(finite(eye.hue,0),-180,180)/180,pupil=clamp(finite(eye.pupil,1),1,2),wet=clamp(finite(eye.wetness,.5),0,1)
    for(const c of eyeGrade)c.uniforms.uGrade.value.set(hue*0.10,0,1.08,0)
    for(const material of eyeMaterials){
      if(material.userData.__dazBaseRoughness!=null)material.roughness=Math.max(0.05,material.userData.__dazBaseRoughness*(1-0.25*wet))
      if(material.userData.__dazBaseColor)material.color.copy(material.userData.__dazBaseColor).multiplyScalar(1-(pupil-1)*0.35)
    }
    for(const material of lashMaterials())applyTint(material,d.hair?.color?null:null)
    const lashHex=d.look?.eye?.lash||'#000000'
    for(const material of lashMats)applyTint(material,lashHex)
    for(const material of browMats)applyTint(material,d.hair?.color||'#2a160c')
    const feat=d.face?.features||{},tw=clamp(finite(feat.teethWhiten,0),0,1)
    for(const material of teethMaterials){material.color?.setRGB(1,1,1);if(material.emissive)material.emissive.setRGB(tw*0.06,tw*0.06,tw*0.06)}
    for(const node of browMeshes)node.visible=d.hair?.brows!==false
    for(const node of lashMeshes)node.visible=d.hair?.lashes!==false
    for(const node of clothingMeshes)node.visible=d.clothing?.on!==false
    applyViewport(look)
  }
  let lashMats=[],browMats=[]
  function lashMaterials(){return lashMats}
  function applyTint(material,hex){
    if(!material)return
    if(!material.userData.__dazBaseColor)material.userData.__dazBaseColor=material.color?material.color.clone():null
    if(material.userData.__dazBaseColor&&hex)material.color.copy(material.userData.__dazBaseColor).multiply(new THREE.Color(hex))
  }

  function applySculpt(d){
    if(!sculptTool?.mesh)return
    const points=Array.isArray(d?.meshSculpt?.points)?d.meshSculpt.points:[]
    const signature=JSON.stringify(points)
    if(signature===sculptSignature)return
    sculptSignature=signature
    sculptTool.apply(points)
  }

  function applyState(d,look){
    if(!model||!d)return
    const previousClip=current?.motion?.clip||''
    current=d;lastLook=look
    resetPose()
    applyMorphs(d)
    applyLook(d,look)
    applyHeadTransform(d)
    applyFace(d)
    applyGaze(d)
    applyLimbs(d)
    const motion=d.motion||{}
    const clip=motion.clip||''
    if(clip!==lastClip){lastClip=clip;clipTime=0;motionFinished=false}
    const requested=finite(motion.time,0)
    if(!motion.playing)clipTime=requested
    else if(lastRequestedTime!==null&&requested!==lastRequestedTime)clipTime=requested
    lastRequestedTime=requested
    if(clip&&motion.playing)clipTime=Math.max(0,clipTime)
    actionTime=clipTime
    applyClip(d)
    motionPlaying=motion.playing===true&&!!clip&&!motionFinished
    applyVoice(d)
    applySculpt(d)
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
    const bones=[],boneNodes=new Map(),boneNames=new Set()
    let bodyMatched=false
    const bodyMats=new Set(['Head','Body','Arms','Legs','Fingernails','Toenails','Mouth Cavity','Mouth','Teeth','Tear'])
    model.traverse(node=>{
      if(node.isBone){bones.push(node);if(!boneNames.has(node.name)){boneNames.add(node.name);boneNodes.set(node.name,node);bonesByName.set(node.name,node)}}
      if(!node.isMesh)return
      node.castShadow=true;node.receiveShadow=true;node.frustumCulled=true
      const mats=[node.material].flat().filter(Boolean)
      const names=mats.map(m=>m.name||'')
      for(const material of mats){
        configureSkin(material)
        if(material.userData.__dazBaseColor==null&&material.color)material.userData.__dazBaseColor=material.color.clone()
        // The bridge GLB authors EyeMoisture as a 0.12-alpha white film. In
        // linear blending that lifts dark irises and pupils into a milky
        // wash; keep the translucent wet shell but give it black albedo so
        // only its specular highlight contributes.
        if(/^EyeMoisture/i.test(material.name||'')){
          material.color.setRGB(0,0,0)
          material.userData.__dazBaseColor?.setRGB(0,0,0)
        }
      }
      if(names.some(n=>/^Eyes?|Eye|EyeMoisture/i.test(n))){eyeMaterials.push(...mats);for(const m of mats){const c=installColorGrade(m);if(c)eyeGrade.push(c);if(c&&m.userData.__dazBaseRoughness==null)m.userData.__dazBaseRoughness=Number.isFinite(m.roughness)?m.roughness:0.25}}
      if(names.some(n=>/Eyelash/i.test(n))||/Eyelash/i.test(node.name)){lashMeshes.push(node);lashMats.push(...mats)}
      if(names.some(n=>/Eyebrow/i.test(n))||/Eyebrow/i.test(node.name)){browMeshes.push(node);browMats.push(...mats)}
      if(names.some(n=>/^Teeth$/i.test(n))||/Teeth/i.test(node.name))teethMaterials.push(...mats)
      if(names.some(n=>CLOTHING_NAME.test(n))&&!names.every(n=>bodyMats.has(n))){if(!clothingMeshes.includes(node))clothingMeshes.push(node)}
      if(names.some(n=>/^(Head|Body)$/))bodyMatched=true
      if(node.morphTargetDictionary&&node.morphTargetInfluences){
        for(const key of Object.keys(node.morphTargetDictionary)){
          node.morphTargetInfluences[node.morphTargetDictionary[key]]=0
          if(!morphNames.includes(key))morphNames.push(key)
        }
      }
    })
    for(const bone of bones){
      const parentQ=new THREE.Quaternion()
      let p=bone.parent;while(p&&!p.isBone)p=p.parent
      if(p)p.getWorldQuaternion(parentQ)
      restByBone.set(bone,{position:bone.position.clone(),quaternion:bone.quaternion.clone(),scale:bone.scale.clone(),parentQ})
    }
    const names=[],parents=[],index=new Map()
    for(const bone of bones)if(!index.has(bone.name)){index.set(bone.name,names.length);names.push(bone.name);parents.push(-1)}
    for(const bone of bones){
      const i=index.get(bone.name);if(i==null||parents[i]!==-1)continue
      let parent=bone.parent;while(parent&&!parent.isBone)parent=parent.parent
      parents[i]=parent&&index.has(parent.name)?index.get(parent.name):-1
    }
    body.jointNames=names;body.parents=parents
    for(const n of ['l_eye','r_eye'])if(boneNodes.has(n))eyeBones[n]=boneNodes.get(n)
    for(const n of ['head','neck1','neck2','spine1','spine4','hip','pelvis','l_thigh','r_thigh','l_shin','r_shin','l_foot','r_foot','l_upperarm','r_upperarm','l_forearm','r_forearm','l_hand','r_hand','l_pectoral','r_pectoral'])if(boneNodes.has(n))roles[n]=boneNodes.get(n)
    const faceNames=['lowerjaw','chin','l_cheeklower','r_cheeklower','l_cheek','r_cheek','l_browinner','l_browouter','r_browinner','r_browouter','centerbrow','l_eyelidupper','l_eyelidlower','r_eyelidupper','r_eyelidlower','l_ear','r_ear','l_lipcorner','r_lipcorner','lipuppermiddle','liplowermiddle','l_lipupper','r_lipupper','l_liplower','r_liplower','l_nostril','r_nostril','l_squint','r_squint']
    for(const n of faceNames)if(boneNodes.has(n))faceBones[n]=boneNodes.get(n)
    for(const side of ['l','r']){
      for(const finger of ['thumb','index','mid','ring','pinky']){
        const list=[1,2,3].map(i=>boneNodes.get(side+'_'+finger+i)).filter(Boolean)
        if(list.length)fingers[side].push(list)
      }
      const toeNames=['l_toes','l_bigtoe1','l_bigtoe2','l_indextoe1','l_indextoe2','l_midtoe1','l_midtoe2','l_ringtoe1','l_ringtoe2','l_pinkytoe1','l_pinkytoe2']
      for(const base of (side==='l'?toeNames:toeNames.map(n=>n.replace(/^l_/,'r_')))){
        const list=[base,base.replace(/1$/,'2')].map(n=>boneNodes.get(n)).filter(Boolean)
        if(list.length)toes[side].push(list)
      }
    }
    group.add(model)
    model.updateMatrixWorld(true)
    let headY=0,minY=Infinity
    const box=new THREE.Box3()
    model.traverse(node=>{
      if(!node.isBone)return
      _v.setFromMatrixPosition(node.matrixWorld);box.expandByPoint(_v)
      if(node.name==='head')headY=Math.max(headY,_v.y)
      minY=Math.min(minY,_v.y)
    })
    if(!box.isEmpty()){
      const cx=(box.min.x+box.max.x)/2,cz=(box.min.z+box.max.z)/2,floor=Number.isFinite(minY)?minY-0.02:0
      if(Math.abs(cx)>0.05||Math.abs(cz)>0.05||Math.abs(floor)>0.05){model.position.x-=cx;model.position.z-=cz;model.position.y-=floor;model.updateMatrixWorld(true)}
    }
    captureMeasure()
    sculptTool=createFreehandSculpt(model);sculptSignature='[]'
    updateBounds();counts=countFacts(model)
    applyState(state||{version:2,character:name,morphs:{},look:{}},lastLook)
    return figure
  }

  function update(frame,look){
    if(!frame?.daz)return
    const d=frame.daz
    if(!d.character){if(model)resetCharacter();return}
    if(character!==d.character||!model){
      if(loadingChar!==d.character){
        const token=++loadToken;loadingChar=d.character
        loadCharacter(d.character,d).then(()=>{if(token!==loadToken)return;loadingChar=null;figure.onCharacterReady?.()}).catch(error=>{if(token!==loadToken)return;loadingChar=null;figure.onCharacterError?.(error)})
      }
      return
    }
    applyState(d,look)
    frame.joints=jointPositions()
  }

  function jointPositions(){
    const names=body.jointNames||[],out=new Float32Array(names.length*3)
    if(!model)return out
    for(let i=0;i<names.length;i++){const bone=bonesByName.get(names[i]);if(!bone)continue;_v.setFromMatrixPosition(bone.matrixWorld);out[i*3]=_v.x;out[i*3+1]=_v.y;out[i*3+2]=_v.z}
    return out
  }

  function step(dt){
    let advanced=false
    const motion=current?.motion
    if(motion?.playing&&motion.clip&&!motionFinished){
      const duration=clipDuration(motion.clip)||3
      clipTime+=dt*(clamp(finite(motion.speed,1),0.5,1.5))
      if(motion.loop===false&&clipTime>=duration){clipTime=duration;motionFinished=true;motionPlaying=false}
      advanced=true
    }
    if(voice.audio&&!voice.audio.paused)advanced=true
    if(!advanced)return false
    applyState(current,lastLook)
    return figure.animating||!!(voice.audio&&!voice.audio.paused)
  }

  function buildClip(template,duration,amplitude,name){
    const fn=TEMPLATE_BONES[template];if(!fn)return null
    const times=[0,.25,.5,.75,1].map(p=>p*duration),tracks=[]
    for(const [boneName,phaseFn] of Object.entries(fn)){
      const bone=bonesByName.get(boneName),r=restByBone.get(bone);if(!bone||!r)continue
      const values=[]
      for(const p of [0,.25,.5,.75,1]){
        const a=phaseFn(p);_q2.setFromEuler(_e.set(a[0]*amplitude,a[1]*amplitude,a[2]*amplitude,'XYZ'));const q=r.quaternion.clone().multiply(_q2);values.push(q.x,q.y,q.z,q.w)
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(bone.name+'.quaternion',times,values))
    }
    return tracks.length?new THREE.AnimationClip(name,duration,tracks):null
  }
  async function exportRiggedGlb(){
    if(!model)throw Error('No DAZ Studio character is loaded.')
    const clips=[]
    for(const [id] of DAZ_CLIP_TEMPLATES){const c=buildClip(id,id==='idle'?4:3,1,id);if(c)clips.push(c)}
    for(const item of current?.motion?.customClips||[]){const c=buildClip(item.template,item.duration,item.amplitude,item.name);if(c)clips.push(c)}
    const saved=current
    resetPose();model.updateMatrixWorld(true)
    try{
      return await new GLTFExporter().parseAsync(model,{binary:true,animations:clips,onlyVisible:false})
    }finally{current=saved;if(current)applyState(current,lastLook)}
  }
  function analyzeContacts(name){
    const template=DAZ_CLIP_TEMPLATES.some(t=>t[0]===name)?name:(current?.motion?.customClips||[]).find(i=>i.name===name)?.template
    const fn=TEMPLATE_BONES[template];if(!fn)return null
    const custom=(current?.motion?.customClips||[]).find(i=>i.name===name)
    const duration=custom?custom.duration:3,amplitude=custom?custom.amplitude:1
    const lFoot=roles.l_foot,rFoot=roles.r_foot;if(!lFoot||!rFoot)return null
    const restL=lFoot.getWorldPosition(new THREE.Vector3()).y,restR=rFoot.getWorldPosition(new THREE.Vector3()).y
    const steps=24,samples=[];let lc=0,rc=0,minClear=Infinity,maxLowest=0
    const saved=current;const test={...current,motion:{...current.motion,playing:false,time:0}}
    for(let i=0;i<steps;i++){
      const t=duration*i/steps;clipTime=t;resetPose();applyHeadTransform(current);applyFace(current);applyGaze(current);applyLimbs(current);applyClip(test);model.updateMatrixWorld(true)
      const l=lFoot.getWorldPosition(new THREE.Vector3()).y,r=rFoot.getWorldPosition(new THREE.Vector3()).y
      const cl=(l-restL)*1000,cr=(r-restR)*1000
      if(cl<=10)lc++;if(cr<=10)rc++
      minClear=Math.min(minClear,cl,cr);maxLowest=Math.max(maxLowest,Math.min(cl,cr));samples.push({time:Math.round(t*1000)/1000,leftMm:Math.round(cl*10)/10,rightMm:Math.round(cr*10)/10})
    }
    resetPose();if(saved)applyState(saved,lastLook)
    return {clip:name,duration:Math.round(duration*1000)/1000,steps,leftContact:lc/steps,rightContact:rc/steps,minClearanceMm:Math.round(minClear*10)/10,maxLowestClearanceMm:Math.round(maxLowest*10)/10,samples}
  }
  function sculptAt(camera,x,y,options){return sculptTool?.sculptAt(camera,x,y,options)||null}
  function sculptPoints(){return sculptTool?.points()||[]}

  async function setCharacter(name,state){
    const token=++loadToken;loadingChar=name
    try{await loadCharacter(name,state);if(token===loadToken)loadingChar=null;return true}catch(error){if(token===loadToken)loadingChar=null;throw error}
  }
  function dispose(){loadToken++;resetCharacter();group.removeFromParent();group.clear()}

  figure.jointPositions=()=>{if(model)model.updateMatrixWorld(true);return jointPositions()}
  figure.applyState=applyState;figure.loadCharacter=loadCharacter;figure._setCamera=()=>{}
  return figure
}
