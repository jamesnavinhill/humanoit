// Genesis 9 figure backend for the Humanoit stage: loads a character GLB from
// the local pack, builds the multi-mesh group, official DSF body rig, strand
// hair, authored iris/garment maps and clip mixer, and applies s.genesis.
import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {createBodyRig} from './bodyrig.js'
import {createHairStrands,parseHairStrands} from './hair.js'
import {installGrade,measureEyeMap} from './grade.js'
import {genesisBytes,genesisJSON,genesisFileUrl} from './assets.js'
import {
  characterConfig,BODY_MORPHS,BODY_KEYS,GENESIS_BODY_SCULPT_TARGETS,GENESIS_BROW_SHAPE,HAIR_STYLES,CLIP_FALLBACK_SPEEDS,GNM_EYE_AIM,GNM_EYE_DOWN,GNM_EYE_UP,
} from './controls.js'
import {GNM_FACE_SHAPE_COEFF} from '../glb/face-sculpt.js'
import {createFreehandSculpt} from '../sculpt/freehand.js'

const SWAY_COMMON='uniform float uSwayTime; uniform float uSwayAmp;'
const CLOTH_SWAY_GLSL=`
  {
    float clothW = smoothstep(1.35, 0.05, transformed.y) * (1.0 - smoothstep(1.35, 1.60, transformed.y));
    transformed.x += sin(uSwayTime * 1.9 + transformed.y * 4.5) * uSwayAmp * clothW;
    transformed.z += cos(uSwayTime * 1.5 + transformed.y * 3.8) * uSwayAmp * clothW * 0.7;
  }
`
function installClothSway(material){
  if(!material||material.userData.__genesisSway)return material?.userData?.__genesisSway||null
  const uniforms={uSwayTime:{value:0},uSwayAmp:{value:0}}
  const previous=material.onBeforeCompile
  material.onBeforeCompile=(shader,renderer)=>{
    if(previous&&previous!==THREE.Material.prototype.onBeforeCompile)previous(shader,renderer)
    for(const [key,uniform] of Object.entries(uniforms))shader.uniforms[key]=uniform
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\n'+SWAY_COMMON)
      .replace('#include <skinning_vertex>','#include <skinning_vertex>\n'+CLOTH_SWAY_GLSL)
  }
  const prevKey=material.customProgramCacheKey?.bind(material)
  material.customProgramCacheKey=()=>(prevKey?prevKey():'')+'|genesis-sway'
  material.needsUpdate=true
  const c={material,uniforms}
  material.userData.__genesisSway=c
  return c
}

const SKIN_MATERIAL=/^(Head|Body|Arms|Legs|Fingernails|Toenails|Mouth Cavity|Mouth)-/
const LASH_HEX={Black:0x000000,Brown:0x3a2214,Blonde:0x8a6a3a,Auburn:0x6b1f1f}
const SKIN_BASE_ROUGH=0.603960394859314
const HAIR_SLUG={Pixie:'pixie',Ponytail:'ponytail'}
const GAZE_AXIS_Y=new THREE.Vector3(0,1,0),GAZE_AXIS_X=new THREE.Vector3(1,0,0)
const _v=new THREE.Vector3(),_v3=new THREE.Vector3(),_p=new THREE.Vector3(),_q=new THREE.Quaternion(),_qy=new THREE.Quaternion(),_qx=new THREE.Quaternion(),_qd=new THREE.Quaternion()
const sat01=v=>Math.max(0,Math.min(1,Number(v)||0))
const hexCss=v=>typeof v==='string'&&v.startsWith('#')?v:'#'+(Number(v)&0xffffff).toString(16).padStart(6,'0')
const baseName=node=>(node.name||'').replace(/_\d+$/,'')
const isBoneNamed=(node,name)=>!!node&&node.isBone&&node.name===name

export async function createGenesisFigure(body){
  if(body.engine!=='genesis')throw Error('Genesis figure needs the genesis engine.')
  const group=new THREE.Group()
  group.name='Genesis 9'
  const geometry={boundingBox:new THREE.Box3(),attributes:{position:{array:new Float32Array(0)}}}
  const textureLoader=new THREE.TextureLoader()
  const gltfLoader=new GLTFLoader()
  gltfLoader.setMeshoptDecoder(MeshoptDecoder)
  let renderer=null
  let loadToken=0,character=null,cfg=null,model=null,bodyRig=null,rigData=null,meta=null
  let mixer=null,currentAction=null,clipActions=new Map(),clipInfo={},currentClip='Idle'
  let restRig={rotations:new Map(),parents:new Map(),positions:new Map(),scales:new Map()},customClipSignature='',customClipMeta=new Map()
  let faceRig={},teethGrades=[],clothSways=[],lashMeshes=[],browGrades=[],baseMeasure=null,baseRootScale=1,swayTime=1.2,hasAuthoredBodySculpt=false,hasAuthoredBrowShapes=false
  let voice={audio:null,meta:null,wasPlaying:false,lastOffset:0}
  let sculptTool=null,sculptSignature=''
  const boneNamesFinger=['l_thumb1','l_thumb2','l_thumb3','l_index1','l_index2','l_index3','l_mid1','l_mid2','l_mid3','l_ring1','l_ring2','l_ring3','l_pinky1','l_pinky2','l_pinky3','r_thumb1','r_thumb2','r_thumb3','r_index1','r_index2','r_index3','r_mid1','r_mid2','r_mid3','r_ring1','r_ring2','r_ring3','r_pinky1','r_pinky2','r_pinky3']
  let loadingChar=null,eyeToken=0,clothToken=0,currentEyeLabel=null,currentEyeTexture=null,currentClothLabel=null,currentClothToken=0
  let current=null,lastLook=null,hairDetail=0
  let counts=null
  const eyeCache=new Map(),garmentCache=new Map()
  const eyeMaterials=[],eyeGrades=[],skinGrades=[],lashMaterials=[],wetMaterials=[],garmentMaterials=[],dyeControls=[]
  const dyeTargets=new Map()
  const clothingMeshes=[],accessoryMeshes={Necklace:[],Earrings:[],Stockings:[],Shoes:[],Boots:[]}
  const headMeshes=[],mouthMeshes=[],eyeMeshes=[],bodyMorphMeshes=[]
  const hairStyleMeshes={Pixie:[],Ponytail:[]},proxyHairStyleMeshes={Pixie:[],Ponytail:[]}
  const proxyHairMaterialByName=new Map(),strandHairMeshes=[]
  const clothingSlots={}
  let hairMaterial=null,eyeRig=null,clayMaterial=null
  const originalEyeMaps=new WeakMap(),originalGarmentMaps=new WeakMap()

  const figure={
    body,group,geometry,get model(){return model},get character(){return character},
    get ready(){return !!model&&!!bodyRig},get counts(){return counts},get cfg(){return cfg},
    get bodyRig(){return bodyRig},get clipInfo(){return clipInfo},get currentClip(){return currentClip},
    get customClipNames(){return Array.from(customClipMeta.keys())},get customClipInfo(){return Array.from(customClipMeta.values())},
    get clips(){return Array.from(clipActions.keys())},get customClipMeta(){return customClipMeta},
    get voiceLoaded(){return !!voice.audio},get voiceMeta(){return voice.meta},
    get voicePlaying(){return !!(voice.audio&&!voice.audio.paused)},get voiceTime(){return voice.audio?.currentTime||0},
    get sculptMesh(){return sculptTool?.mesh||null},
    get eyeLabel(){return currentEyeLabel},get clothingColor(){return currentClothLabel},
    get strandHairMeshes(){return strandHairMeshes},get eyeMaterials(){return eyeMaterials},
    get clothingMeshes(){return clothingMeshes},get accessoryMeshes(){return accessoryMeshes},
    get animating(){return !!(currentAction&&!currentAction.paused&&currentAction.isRunning())},
    get actionTime(){return currentAction?currentAction.time:0},
    get mesh(){return bodyMorphMeshes.find(m=>/^Genesis9($|_)/.test(m.name||''))||headMeshes[0]||null},
    get surface(){return null},get studio(){return null},get wardrobe(){return null},
    exportRiggedGlb,bodyMeasurements,faceMeasurements,limbMeasurements,analyzeContacts,setVoiceAudio,
    attachRenderer(next){renderer=next},
    update,previewSurface(){},updatePolish(look){lastLook=look;applyLook(current,look)},animateEyes(){return false},
    setCharacter,dispose,get jointNames(){return body.jointNames||[]},
    onCharacterReady:null,onCharacterError:null,
  }

  function resetCharacter(){
    if(mixer){mixer.stopAllAction();if(model)mixer.uncacheRoot(model);mixer=null}
    clipActions=new Map();currentAction=null;currentClip='Idle';clipInfo={}
    restRig={rotations:new Map(),parents:new Map(),positions:new Map(),scales:new Map()};customClipSignature='';customClipMeta=new Map()
    faceRig={};teethGrades=[];clothSways=[];lashMeshes=[];browGrades=[];baseMeasure=null;baseRootScale=1;swayTime=1.2;hasAuthoredBodySculpt=false;hasAuthoredBrowShapes=false
    if(voice.audio){try{voice.audio.pause();voice.audio.src=''}catch{}}
    voice={audio:null,meta:null,wasPlaying:false,lastOffset:0}
    sculptTool=null;sculptSignature=''
    const disposed=new Set(),disposeValue=value=>{
      if(!value)return
      if(Array.isArray(value)){value.forEach(disposeValue);return}
      if(value.isTexture||value.isMaterial||value.isBufferGeometry)disposed.add(value)
    }
    const skeletons=new Set()
    if(model){
      model.traverse(node=>{
        if(!node.isMesh)return
        if(node.userData?.__genesisMaterial){disposeValue(node.userData.__genesisMaterial);delete node.userData.__genesisMaterial}
        disposeValue(node.geometry);disposeValue(node.material)
        for(const material of [node.material].flat()){
          if(!material)continue
          for(const value of Object.values(material))disposeValue(value)
        }
        if(node.isSkinnedMesh&&node.skeleton)skeletons.add(node.skeleton)
      })
      model.removeFromParent()
    }
    for(const skeleton of skeletons){try{skeleton.dispose()}catch{}}
    for(const promise of eyeCache.values())promise.then(tex=>disposed.add(tex)).catch(()=>{})
    for(const promise of garmentCache.values())promise.then(tex=>disposed.add(tex)).catch(()=>{})
    for(const slot of Object.values(clothingSlots))if(slot.customMap)disposed.add(slot.customMap)
    for(const item of disposed){try{item.dispose()}catch{}}
    for(const mesh of strandHairMeshes){try{mesh.parent?.remove(mesh);mesh.disposeStrands?.()}catch{}}
    eyeCache.clear();garmentCache.clear()
    strandHairMeshes.length=0;eyeMaterials.length=0;headMeshes.length=0;mouthMeshes.length=0;eyeMeshes.length=0;bodyMorphMeshes.length=0
    proxyHairMaterialByName.clear()
    for(const style of HAIR_STYLES){hairStyleMeshes[style].length=0;proxyHairStyleMeshes[style].length=0}
    for(const list of Object.values(accessoryMeshes))list.length=0
    clothingMeshes.length=0;skinGrades.length=0;eyeGrades.length=0;dyeControls.length=0;dyeTargets.clear()
    garmentMaterials.length=0;lashMaterials.length=0;wetMaterials.length=0
    for(const key of Object.keys(clothingSlots))delete clothingSlots[key]
    hairMaterial=null;eyeRig=null;bodyRig=null;model=null;meta=null;character=null;cfg=null;counts=null;current=null
    if(clayMaterial){clayMaterial.dispose();clayMaterial=null}
    currentEyeLabel=null;currentEyeTexture=null;currentClothLabel=null
    geometry.boundingBox.makeEmpty()
  }

  async function loadCharacter(name,state){
    const nextConfig=characterConfig(name)
    const key=nextConfig.key
    const [rig,bytes,metaDoc,...hairLoaded]=await Promise.all([
      genesisJSON('rig/g9_body_rig.json'),
      genesisBytes(`models/${key}_outfit.glb`),
      genesisJSON(`characters/${key}.json`).catch(()=>null),
      ...HAIR_STYLES.map(style=>genesisBytes(`hair/${key}_${HAIR_SLUG[style]}.bin`)
        .then(parseHairStrands).then(parsed=>({style,parsed}),error=>({style,error}))),
    ])
    const gltf=await gltfLoader.parseAsync(bytes.slice(0),'')
    resetCharacter()
    cfg=nextConfig;meta=metaDoc;character=name;rigData=rig
    body.character=name;body.presetMeta=metaDoc
    const hairParsed={}
    for(const item of hairLoaded){
      if(item.parsed)hairParsed[item.style]=item.parsed
      else console.warn('Genesis strand hair unavailable: '+name+' '+item.style,item.error)
    }
    model=gltf.scene
    model.traverse(node=>{
      if(!node.isMesh)return
      node.castShadow=true;node.receiveShadow=true;node.frustumCulled=false
      const mats=[node.material].flat()
      for(const material of mats){
        if(!material)continue
        const matName=material.name||''
        if(/^Eye (Left|Right)/.test(matName)&&!/Moisture/.test(matName)){
          if(!eyeMaterials.includes(material)){eyeMaterials.push(material);originalEyeMaps.set(material,material.map||null)}
          if(!eyeGrades.some(g=>g.material===material)){
            const g=installGrade(material,'eye');if(g)eyeGrades.push(g)
          }
        }
        if(SKIN_MATERIAL.test(matName)&&!skinGrades.some(g=>g.material===material)){
          const g=installGrade(material,'skin');if(g)skinGrades.push(g)
        }
        if(/^Head/i.test(matName)&&material.map&&!browGrades.some(b=>b.material===material)){
          const entry=installBrowGrade(material);if(entry)browGrades.push(entry)
        }
        if(/^Teeth/i.test(matName)&&!teethGrades.some(g=>g.material===material)){
          if(material.userData.__genesisBaseRoughness==null)material.userData.__genesisBaseRoughness=material.roughness
          const g=installGrade(material,'whiten');if(g)teethGrades.push(g)
        }
        if(/Eyelash/i.test(matName)&&!lashMaterials.includes(material))lashMaterials.push(material)
        if(/Eyelash/i.test(matName)&&!lashMeshes.includes(node))lashMeshes.push(node)
        if(/^(EyeMoisture|Tear)/.test(matName)&&!wetMaterials.includes(material))wetMaterials.push(material)
        const name0=baseName(node)
        if((cfg.clothingNames||['Top','Shorts']).includes(name0)){
          if(!clothingMeshes.includes(node))clothingMeshes.push(node)
          if(cfg.hasClothingColors!==false){
            const part=name0.toLowerCase()
            const clothMat=mats.find(m=>m&&m.map)||mats[0]
            if(clothMat&&!clothingSlots[part]){
              clothingSlots[part]={material:clothMat,originalMap:clothMat.map||null,customMap:null}
              originalGarmentMaps.set(clothMat,clothMat.map||null)
            }
          }
        }
        if(name0 in accessoryMeshes&&!accessoryMeshes[name0].includes(node))accessoryMeshes[name0].push(node)
        if(node.morphTargetDictionary&&'Smile' in node.morphTargetDictionary&&!headMeshes.includes(node))headMeshes.push(node)
        if(node.morphTargetDictionary&&'GNM_tongue_out' in node.morphTargetDictionary&&!mouthMeshes.includes(node))mouthMeshes.push(node)
        if(node.morphTargetDictionary&&Object.keys(node.morphTargetDictionary).some(k=>k.startsWith('GNM_Identity_eyes_'))&&!eyeMeshes.includes(node))eyeMeshes.push(node)
        if(node.morphTargetDictionary&&Object.keys(node.morphTargetDictionary).some(k=>k.startsWith('Body_'))&&!bodyMorphMeshes.includes(node))bodyMorphMeshes.push(node)
        if(/^Hair/.test(node.name||'')){
          const style=/Ponytail/i.test(node.name||'')?'Ponytail':'Pixie'
          if(!proxyHairStyleMeshes[style].includes(node))proxyHairStyleMeshes[style].push(node)
          const hm=mats.find(m=>m&&m.name===cfg.hairMaterial)||mats.find(m=>m)||null
          if(hm){hairMaterial=hm;proxyHairMaterialByName.set(style,hm)}
        }
      }
    })
    hasAuthoredBodySculpt=bodyMorphMeshes.some(mesh=>mesh.morphTargetDictionary&&'Body_Sculpt_Shoulders' in mesh.morphTargetDictionary)
    hasAuthoredBrowShapes=headMeshes.some(mesh=>mesh.morphTargetDictionary&&'Brow_Shape_Arch' in mesh.morphTargetDictionary)
    group.add(model)
    model.updateMatrixWorld(true)
    restRig={rotations:new Map(),parents:new Map(),positions:new Map(),scales:new Map()}
    model.traverse(node=>{
      if(!node.isBone)return
      restRig.rotations.set(node.name,node.quaternion.clone())
      restRig.positions.set(node.name,node.position.clone())
      restRig.scales.set(node.name,node.scale.clone())
      restRig.parents.set(node.name,node.parent?.isBone?node.parent.getWorldQuaternion(new THREE.Quaternion()):new THREE.Quaternion())
    })
    const faceNames=['centerbrow','chin','l_browinner','l_browouter','r_browinner','r_browouter','l_cheek','r_cheek','l_cheeklower','r_cheeklower','l_ear','r_ear','l_eyelidupper','r_eyelidupper','l_lipcorner','r_lipcorner','lipuppermiddle','liplowermiddle','l_nostril','r_nostril','lowerjaw','l_infraorbital','r_infraorbital','l_squint','r_squint']
    faceRig={}
    for(const name of faceNames){
      const bone=model.getObjectByName(name)
      if(!bone?.isBone)continue
      faceRig[name]={bone,restQ:bone.quaternion.clone(),restP:bone.position.clone(),restS:bone.scale.clone(),parentQ:bone.parent?.isBone?bone.parent.getWorldQuaternion(new THREE.Quaternion()):new THREE.Quaternion()}
    }
    bodyRig=createBodyRig(model,rig,cfg.label)
    bodyRig.update({})
    model.updateMatrixWorld(true)
    baseRootScale=bodyRig.rootScale()||1
    baseMeasure=captureGenesisMeasure(model)
    sculptTool=createFreehandSculpt(model);sculptSignature='[]'
    const names=bodyRig.boneNames.slice()
    const index=new Map(names.map((n,i)=>[n,i]))
    const parents=names.map(n=>{
      let p=model.getObjectByName(n)?.parent
      while(p&&!p.isBone)p=p.parent
      return p?index.get(p.name)??-1:-1
    })
    body.jointNames=names;body.parents=parents
    // Initial rig/state so hair binding and bounds use the character rest.
    const initial=state?.character===name?state:(current?.character===name?current:null)
    applyMorphs(initial)
    bodyRig.update(initial?.body||{})
    model.updateMatrixWorld(true)
    // Strand hair: attach exported base-G9 centerlines through the head bone.
    const headBone=model.getObjectByName('head')
    if(headBone?.isBone){
      const invHead=new THREE.Matrix4().copy(headBone.matrixWorld).invert().multiply(model.matrixWorld)
      for(const style of HAIR_STYLES){
        const parsed=hairParsed[style]
        if(!parsed)continue
        const mesh=createHairStrands(parsed,{name:cfg.key+' '+style+' strands',color:0x2a160c})
        mesh.material.name=cfg.hairMaterial
        mesh.matrixAutoUpdate=false;mesh.matrix.copy(invHead)
        headBone.add(mesh)
        strandHairMeshes.push(mesh);hairStyleMeshes[style].push(mesh)
      }
    }
    for(const style of HAIR_STYLES){
      if(hairStyleMeshes[style].length===0&&proxyHairStyleMeshes[style].length)
        for(const mesh of proxyHairStyleMeshes[style])hairStyleMeshes[style].push(mesh)
    }
    eyeRig={}
    for(const [side,boneName] of [['l','l_eye'],['r','r_eye']]){
      const bone=model.getObjectByName(boneName)
      if(bone?.isBone)eyeRig[side]={bone,restLocal:bone.quaternion.clone(),restWorld:bone.getWorldQuaternion(new THREE.Quaternion())}
    }
    if(gltf.animations?.length){
      mixer=new THREE.AnimationMixer(model)
      clipActions=new Map();clipInfo={}
      for(const clip of gltf.animations){
        const action=mixer.clipAction(clip)
        action.loop=THREE.LoopRepeat;action.clampWhenFinished=false
        clipActions.set(clip.name,action)
        clipInfo[clip.name]={speed:CLIP_FALLBACK_SPEEDS[clip.name]||0,kind:clip.name==='Idle'?'idle':'locomotion',loop:true,inPlace:clip.name!=='Idle',duration:clip.duration}
      }
      for(const item of meta?.clips||[]){
        if(!clipInfo[item.name])continue
        clipInfo[item.name].speed=Number(item.speed_mps)||0
        clipInfo[item.name].kind=item.kind
        clipInfo[item.name].loop=item.loop!==false
        clipInfo[item.name].inPlace=item.in_place!==false
      }
    }
    collectGarmentGrades()
    clothSways=[]
    for(const material of garmentMaterials){
      const c=installClothSway(material)
      if(c)clothSways.push(c)
    }
    counts=countFacts(model)
    // initial look/visibility/hair/eye
    applyState(initial||{character:name,body:{},face:{identity:{},expression:{},tongue:{},expressionChip:'Neutral',gaze:{yaw:0,pitch:0}},eyes:cfg.defaultEye,hair:{style:cfg.defaultHair,on:true,color:'#2a160c'},clothing:{on:true,color:'White',accessories:Object.fromEntries(['Necklace','Earrings',...cfg.clothingExtras].map(n=>[n,true]))},motion:{clip:'Idle',speed:1,playing:false},look:{}},null,{initial:true})
    if(state?.character===name)applyState(state,lastLook)
    setEye(state?.eyes||cfg.defaultEye)
    setClothingColor(state?.clothing?.color||'White')
    if(hairMaterial||strandHairMeshes.length)setHairColor(state?.hair?.color||'#2a160c')
    updateBounds()
    return figure
  }

  function countFacts(root){
    const meshes=new Set(),materials=new Set(),textures=new Set()
    let triangles=0,bones=0
    root.traverse(node=>{
      if(!node.isMesh||node.userData?.isStrandHair)return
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

  function gnmTargetMeshes(){return [...headMeshes,...mouthMeshes,...eyeMeshes]}

  function genesisBodyValues(g){
    const raw=g?.body||{},fit=g?.bodyFit||{}
    const on=fit.apply!==false
    const blend=on?sat01(fit.blend??1):0
    const out={}
    for(const spec of BODY_MORPHS)out[spec.key]=clamp((Number(raw[spec.key])||0)*blend,-2,2)
    if(!hasAuthoredBodySculpt){
      // Legacy fallback for older packs without baked Body_Sculpt_* targets.
      const sc=id=>on?blend*(Number(fit.sculpt?.[id])||0):0
      const add=(key,value)=>{out[key]=clamp((out[key]||0)+value,-2,2)}
      add('Body_ShoulderWidth',0.8*sc('shoulders')+0.25*sc('waist'))
      add('Body_ChestWidth',0.7*sc('chest')-0.3*sc('waist'))
      add('Body_ChestDepth',0.4*sc('chest'))
      add('Body_Larger',0.9*sc('volume')-0.4*sc('waist'))
      add('Body_Smaller',-0.5*sc('volume'))
      add('Body_Feminine',0.6*sc('hips')-0.2*sc('waist'))
      add('Body_Masculine',-0.4*sc('hips'))
      add('Body_Height',0.7*sc('height'))
      add('Body_LegsLength',0.6*sc('limbs'))
      add('Body_ArmsLength',0.5*sc('limbs'))
      add('Body_NeckLength',0.6*sc('neck'))
    }
    return out
  }

  function faceShapeExtra(face){
    const extra={}
    if(face.apply===false)return extra
    const blend=sat01(face.blend??1)
    if(blend<=1e-5)return extra
    for(const [key,terms] of Object.entries(GNM_FACE_SHAPE_COEFF)){
      const value=blend*(Number(face.shape?.[key])||0)
      if(Math.abs(value)<1e-5)continue
      for(const [name,coef] of terms)extra[name]=(extra[name]||0)+value*coef
    }
    return extra
  }

  function applyMorphs(g){
    if(!model||!g)return {}
    const bodyValues=genesisBodyValues(g)
    const fit=g.bodyFit||{},on=fit.apply!==false,blend=on?sat01(fit.blend??1):0
    for(const mesh of bodyMorphMeshes){
      const dict=mesh.morphTargetDictionary||{},influences=mesh.morphTargetInfluences||[]
      for(const spec of BODY_MORPHS)if(spec.key in dict)influences[dict[spec.key]]=Number(bodyValues[spec.key])||0
      if(hasAuthoredBodySculpt)for(const spec of GENESIS_BODY_SCULPT_TARGETS){
        if(spec.name in dict)influences[dict[spec.name]]=on?blend*(Number(fit.sculpt?.[spec.id])||0):0
      }
    }
    const face=g.face||{}
    const identity=face.identity||{},expression=face.expression||{},tongue=face.tongue||{}
    const extra=faceShapeExtra(face)
    for(const mesh of gnmTargetMeshes()){
      const dict=mesh.morphTargetDictionary||{},influences=mesh.morphTargetInfluences||[]
      for(const key of Object.keys(dict)){
        if(key.startsWith('GNM_Identity_'))influences[dict[key]]=(Number(identity[key])||0)+(extra[key]||0)
        else if(key.startsWith('GNM_tongue_'))influences[dict[key]]=Number(tongue[key])||0
        else if(key.startsWith('GNM_')&&!key.startsWith('GNM_eyes_look_'))influences[dict[key]]=Number(expression[key])||0
      }
    }
    // G9 expression chip (authored head morphs: Smile, EyeBlinkL, ...).
    const chip=face.expressionChip||'Neutral'
    for(const mesh of headMeshes){
      const dict=mesh.morphTargetDictionary||{},influences=mesh.morphTargetInfluences||[]
      for(const key of ['Annoyed','Bored','Confident','Kiss','Laugh','Lips_Part','Smile','Surprised','EyeBlinkL','EyeBlinkR'])
        if(key in dict)influences[dict[key]]=0
      if(chip!=='Neutral'&&chip in dict)influences[dict[chip]]=1
      const browShape=face.browShape||{},faceOn=face.apply!==false,faceBlend=faceOn?sat01(face.blend??1):0
      for(const spec of GENESIS_BROW_SHAPE)if(spec.target in dict)influences[dict[spec.target]]=faceBlend*(Number(browShape[spec.id])||0)
    }
    return bodyValues
  }

  function applyExtras(g){
    if(!model||!g)return
    const face=g.face||{}
    const on=face.apply!==false
    const blend=on?sat01(face.blend??1):0
    const sc=id=>on?blend*(Number(face.sculpt?.[id])||0):0
    for(const entry of Object.values(faceRig)){
      entry.bone.quaternion.copy(entry.restQ)
      entry.bone.position.copy(entry.restP)
      entry.bone.scale.copy(entry.restS)
    }
    const shift=(entry,x,y,z)=>{
      if(!entry||(!x&&!y&&!z))return
      _v3.set(x,y,z)
      _qd.copy(entry.parentQ).invert()
      _v3.applyQuaternion(_qd)
      entry.bone.position.add(_v3)
    }
    const scale=(entry,x=1,y=1,z=1)=>{
      if(!entry)return
      entry.bone.scale.x*=x;entry.bone.scale.y*=y;entry.bone.scale.z*=z
    }
    const B=name=>faceRig[name]||null
    const js=sc('jawShift')
    if(js){shift(B('lowerjaw'),0.010*js,0,0);shift(B('chin'),0.010*js,0,0)}
    const jsc=1+0.10*sc('jawScale')
    scale(B('lowerjaw'),jsc,jsc,jsc)
    const cl=sc('cheekLift')
    if(cl){
      for(const name of ['l_cheek','r_cheek','l_cheeklower','r_cheeklower']){
        scale(B(name),1+0.06*cl,1+0.06*cl,1+0.06*cl)
        shift(B(name),0,0.010*cl,0)
      }
    }
    const bt=sc('browTilt')
    if(bt){
      shift(B('l_browouter'),0,0.012*bt,0)
      shift(B('r_browouter'),0,-0.012*bt,0)
    }
    if(!hasAuthoredBrowShapes){
      const bs=face.browShape||{},bsOn=on?blend:0
      const arch=bsOn*(Number(bs.arch)||0),len=bsOn*(Number(bs.length)||0),sp=bsOn*(Number(bs.spacing)||0),lift=bsOn*(Number(bs.lift)||0)
      shift(B('centerbrow'),0,0.012*arch+0.010*lift,0)
      shift(B('l_browinner'),0.008*sp,0.010*arch+0.010*lift,0)
      shift(B('r_browinner'),-0.008*sp,0.010*arch+0.010*lift,0)
      shift(B('l_browouter'),0.012*len,0.010*lift-0.005*arch,0)
      shift(B('r_browouter'),-0.012*len,0.010*lift-0.005*arch,0)
    }
    const eo=sc('eyelidOpen')
    if(eo){
      shift(B('l_eyelidupper'),0,0.008*eo,0)
      shift(B('r_eyelidupper'),0,0.008*eo,0)
    }
    const lw=sc('lipWidth')
    if(lw){
      shift(B('l_lipcorner'),0.008*lw,0,0)
      shift(B('r_lipcorner'),-0.008*lw,0,0)
    }
    const ears=sc('earScale')
    if(ears){scale(B('l_ear'),1+0.15*ears,1+0.15*ears,1+0.15*ears);scale(B('r_ear'),1+0.15*ears,1+0.15*ears,1+0.15*ears)}
    const t=face.transform||{}
    const head=model.getObjectByName('head')
    if(on&&head){
      const parentQ=restRig.parents.get('head')||new THREE.Quaternion()
      const yaw=Number(t.yaw)||0,pitch=Number(t.pitch)||0,roll=Number(t.roll)||0
      if(Math.abs(yaw)+Math.abs(pitch)+Math.abs(roll)>1e-5){
        _qy.setFromAxisAngle(GAZE_AXIS_Y,yaw*Math.PI/180)
        _qx.setFromAxisAngle(GAZE_AXIS_X,pitch*Math.PI/180)
        _qd.setFromAxisAngle(new THREE.Vector3(0,0,1),roll*Math.PI/180)
        _q.copy(_qy).multiply(_qx).multiply(_qd)
        _qd.copy(parentQ).invert().multiply(_q).multiply(parentQ)
        head.quaternion.premultiply(_qd)
      }
      const sx=Number(t.shiftX)||0,sy=Number(t.shiftY)||0
      if(sx||sy){
        _v3.set(sx,sy,0)
        _qd.copy(parentQ).invert()
        _v3.applyQuaternion(_qd)
        head.position.add(_v3)
      }
    }
    const hands=g.hands||{},feet=g.feet||{}
    const hs=clamp(finiteNum(hands.scale,1),0.5,1.5)
    const fs=clamp(finiteNum(feet.scale,1),0.5,1.5)
    for(const name of ['l_hand','r_hand']){
      const b=model.getObjectByName(name)
      if(b&&Math.abs(hs-1)>1e-5)b.scale.multiplyScalar(hs)
    }
    for(const name of ['l_foot','r_foot']){
      const b=model.getObjectByName(name)
      if(b&&Math.abs(fs-1)>1e-5)b.scale.multiplyScalar(fs)
    }
    const fp=clamp(finiteNum(hands.pose,0),0,1)
    if(fp>0.0005){
      _q.setFromAxisAngle(GAZE_AXIS_X,-1.1*fp)
      for(const name of boneNamesFinger){
        const b=model.getObjectByName(name),parentQ=restRig.parents.get(name)
        if(!b||!parentQ)continue
        _qd.copy(parentQ).invert().multiply(_q).multiply(parentQ)
        b.quaternion.premultiply(_qd)
      }
    }
    const tp=clamp(finiteNum(feet.pose,1),0,1)
    if(tp>0.0005){
      _q.setFromAxisAngle(GAZE_AXIS_X,0.55*tp)
      for(const name of ['l_toes','r_toes','l_bigtoe1','l_bigtoe2','l_indextoe1','l_indextoe2','l_midtoe1','l_midtoe2','l_ringtoe1','l_ringtoe2','l_pinkytoe1','l_pinkytoe2','r_bigtoe1','r_bigtoe2','r_indextoe1','r_indextoe2','r_midtoe1','r_midtoe2','r_ringtoe1','r_ringtoe2','r_pinkytoe1','r_pinkytoe2']){
        const b=model.getObjectByName(name),parentQ=restRig.parents.get(name)
        if(!b||!parentQ)continue
        _qd.copy(parentQ).invert().multiply(_q).multiply(parentQ)
        b.quaternion.premultiply(_qd)
      }
    }
  }
  function finiteNum(value,fallback){const n=Number(value);return Number.isFinite(n)?n:fallback}
  function clamp(value,min,max){return Math.min(max,Math.max(min,Number.isFinite(Number(value))?Number(value):min))}

  function ellipseCircGen(w,d){
    const a=Math.max(w,1e-5)/2,b=Math.max(d,1e-5)/2
    const h=Math.pow((a-b)/(a+b),2)
    return Math.PI*(a+b)*(1+3*h/(10+Math.sqrt(Math.max(0,4-3*h))))
  }
  function captureGenesisMeasure(root){
    root.updateMatrixWorld(true)
    const points=[],torso=[],legs=[]
    root.traverse(node=>{
      if(!node.isMesh||node.userData?.isStrandHair||!node.geometry?.attributes?.position)return
      const names=[node.material].flat().filter(Boolean).map(m=>m.name||'')
      const isTorso=names.some(n=>/^(Body|Torso)($|-)/.test(n))
      const isLegs=names.some(n=>/^Legs($|-)/.test(n))
      const isHead=names.some(n=>/^Head($|-)/.test(n))
      if(!isTorso&&!isLegs&&!isHead)return
      const pos=node.geometry.attributes.position
      const step=Math.max(1,Math.floor(pos.count/1200))
      const v=new THREE.Vector3()
      for(let i=0;i<pos.count;i+=step){
        if(typeof node.getVertexPosition==='function'){
          try{node.getVertexPosition(i,v)}catch{v.fromBufferAttribute(pos,i)}
        }else v.fromBufferAttribute(pos,i)
        v.applyMatrix4(node.matrixWorld)
        points.push(v.y)
        if(isTorso)torso.push([v.x,v.y,v.z])
        else if(isLegs)legs.push([v.x,v.y,v.z])
      }
    })
    const height=points.length?Math.max(...points)-Math.min(...points):1.73
    const bandCirc=(list,y0,y1)=>{let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,n=0;for(const [x,y,z] of list){if(y<y0||y>y1)continue;if(x<minX)minX=x;if(x>maxX)maxX=x;if(z<minZ)minZ=z;if(z>maxZ)maxZ=z;n++}return n<8?0:ellipseCircGen(maxX-minX,maxZ-minZ)}
    const circ=(list,a,b,split)=>{
      const y0=a*height,y1=b*height
      if(split){const left=list.filter(p=>p[0]>=0),right=list.filter(p=>p[0]<0);const l=bandCirc(left,y0,y1),r=bandCirc(right,y0,y1);return (l&&r)?(l+r)/2:l||r||0}
      return bandCirc(list,y0,y1)
    }
    const wp=name=>{const b=root.getObjectByName(name);return b?b.getWorldPosition(new THREE.Vector3()):null}
    const dist=(a,b)=>{const p=wp(a),q=wp(b);return p&&q?p.distanceTo(q):0}
    const headW=wp('head'),footW=wp('l_foot')
    return {
      height,
      headRestY:headW?headW.y:height*0.89,
      crownOffset:Math.max(0.05,height-(headW?headW.y:height*0.89)),
      footRestY:footW?footW.y:0.07,
      chest:circ(torso,0.68,0.76,false)||height*0.5,
      waist:circ(torso,0.59,0.65,false)||height*0.42,
      hips:circ(torso,0.50,0.57,false)||height*0.56,
      thigh:circ(legs,0.33,0.42,true)||height*0.32,
      calf:circ(legs,0.16,0.25,true)||height*0.21,
      shoulders:dist('l_upperarm','r_upperarm')*1.25||height*0.21,
      armLength:dist('l_upperarm','l_forearm')+dist('l_forearm','l_hand'),
      legLength:dist('l_thigh','l_shin')+dist('l_shin','l_foot'),
      neckLength:dist('neck1','head'),
    }
  }
  function bodyMeasurements(){
    if(!model||!bodyRig||!baseMeasure)return []
    bodyRig.update(genesisBodyValues(current||{}))
    model.updateMatrixWorld(true)
    const b=genesisBodyValues(current||{})
    const f=k=>Number(b[k])||0
    const rootRatio=baseRootScale?((bodyRig.rootScale?.()||baseRootScale)/baseRootScale):1
    const cm=v=>Math.round(Math.max(0,v)*1000)/10
    return [
      {id:'height',label:'Height',value:cm(baseMeasure.height*rootRatio),unit:'cm'},
      {id:'shoulders',label:'Shoulder width',value:cm(baseMeasure.shoulders*(1+0.12*f('Body_ShoulderWidth')+0.05*f('Body_ChestWidth'))),unit:'cm'},
      {id:'chest',label:'Chest',value:cm(baseMeasure.chest*(1+0.10*f('Body_ChestWidth')+0.06*f('Body_ChestDepth')+0.08*f('Body_Larger')-0.08*f('Body_Smaller')+0.05*f('Body_Feminine')-0.04*f('Body_Masculine'))),unit:'cm'},
      {id:'waist',label:'Waist',value:cm(baseMeasure.waist*(1+0.10*f('Body_Larger')-0.14*f('Body_Smaller')-0.12*f('Body_SmallerBO')-0.06*f('Body_Feminine')+0.04*f('Body_Masculine'))),unit:'cm'},
      {id:'hips',label:'Hips',value:cm(baseMeasure.hips*(1+0.12*f('Body_Feminine')-0.08*f('Body_Masculine')+0.06*f('Body_Larger')+0.10*f('Body_SmallerBO'))),unit:'cm'},
      {id:'thigh',label:'Thigh',value:cm(baseMeasure.thigh*(1+0.08*f('Body_Larger')-0.08*f('Body_Smaller')+0.05*f('Body_Feminine'))),unit:'cm'},
      {id:'calf',label:'Calf',value:cm(baseMeasure.calf*(1+0.06*f('Body_Larger')-0.06*f('Body_Smaller'))),unit:'cm'},
      {id:'arm',label:'Arm length',value:cm(baseMeasure.armLength*(1+0.10*f('Body_ArmsLength'))),unit:'cm'},
      {id:'leg',label:'Leg length',value:cm(baseMeasure.legLength*(1+0.10*f('Body_LegsLength'))),unit:'cm'},
      {id:'neck',label:'Neck length',value:cm(baseMeasure.neckLength*(1+0.10*f('Body_NeckLength'))),unit:'cm'},
    ]
  }
  function faceMeasurements(){
    if(!model||!baseMeasure)return []
    model.updateMatrixWorld(true)
    const wp=bone=>bone?bone.getWorldPosition(new THREE.Vector3()):null
    const dist=(a,b)=>{const p=wp(a),q=wp(b);return p&&q?p.distanceTo(q)*1000:0}
    const lEye=eyeRig?.l?.bone,rEye=eyeRig?.r?.bone
    const brow=faceRig.centerbrow?.bone||model.getObjectByName('head')||null,chin=faceRig.chin?.bone||faceRig.lowerjaw?.bone||null
    const midEye=(()=>{const a=wp(lEye),b=wp(rEye);return a&&b?a.add(b).multiplyScalar(0.5):null})()
    const eyeToChin=midEye&&wp(chin)?midEye.distanceTo(wp(chin))*1000:0
    const head=model.getObjectByName('head');let height=baseMeasure.height
    if(head){_v.setFromMatrixPosition(head.matrixWorld);height=_v.y+baseMeasure.crownOffset}
    const mm=v=>Math.round(Math.max(0,v)*10)/10
    return [
      {id:'ipd',label:'Interpupillary',value:mm(dist(lEye,rEye)),unit:'mm'},
      {id:'browChin',label:'Brow to chin',value:mm(dist(brow,chin)),unit:'mm'},
      {id:'eyeChin',label:'Eye line to chin',value:mm(eyeToChin),unit:'mm'},
      {id:'midface',label:'Midface width',value:mm(dist(faceRig.l_cheek?.bone,faceRig.r_cheek?.bone)),unit:'mm'},
      {id:'earSpan',label:'Ear span',value:mm(dist(faceRig.l_ear?.bone,faceRig.r_ear?.bone)),unit:'mm'},
      {id:'headHeight',label:'Head height',value:Math.round(Math.max(0,height)*100)/10,unit:'cm'},
    ]
  }
  function limbMeasurements(kind){
    if(!model)return []
    model.updateMatrixWorld(true)
    const wp=name=>{const b=model.getObjectByName(name);return b?b.getWorldPosition(new THREE.Vector3()):null}
    const dist=(a,b)=>{const p=wp(a),q=wp(b);return p&&q?p.distanceTo(q):0}
    const cm=v=>Math.round(Math.max(0,v)*1000)/10
    if(kind==='hands'){
      const scale=Number(current?.hands?.scale)||1
      const length=((dist('l_hand','l_mid2')+dist('l_mid2','l_mid3')*1.4)+(dist('r_hand','r_mid2')+dist('r_mid2','r_mid3')*1.4))/2
      const span=(dist('l_thumb3','l_pinky3')+dist('r_thumb3','r_pinky3'))/2
      return [
        {id:'handLength',label:'Hand length',value:cm(length),unit:'cm'},
        {id:'fingerSpan',label:'Finger span',value:cm(span),unit:'cm'},
        {id:'handScale',label:'Hand scale',value:Math.round(scale*100)/100,unit:'x'},
      ]
    }
    const f=Number(current?.feet?.scale)||1
    const foot=(dist('l_foot','l_toes')+dist('r_foot','r_toes'))/2
    const toes=(dist('l_bigtoe2','l_pinkytoe2')+dist('r_bigtoe2','r_pinkytoe2'))/2
    return [
      {id:'footLength',label:'Foot length',value:cm(foot*1.6),unit:'cm'},
      {id:'toeSpan',label:'Toe span',value:cm(toes),unit:'cm'},
      {id:'footScale',label:'Foot scale',value:Math.round(f*100)/100,unit:'x'},
    ]
  }
  function analyzeContacts(name){
    if(!mixer||!model)return null
    const action=clipActions.get(name)
    if(!action)return null
    const savedAction=currentAction,savedClip=currentClip,savedTime=action.time,savedPaused=action.paused,savedLoop=action.loop,savedClamp=action.clampWhenFinished,savedScale=action.getEffectiveTimeScale(),savedWasPlaying=!!(currentAction&&!currentAction.paused&&currentAction.isRunning())
    if(savedAction&&savedAction!==action){try{savedAction.stop()}catch{}}
    action.reset();action.setEffectiveTimeScale(1);action.setEffectiveWeight(1);action.loop=THREE.LoopRepeat;action.clampWhenFinished=false;action.paused=true;action.play()
    const duration=action.getClip().duration||0
    const steps=Math.max(8,Math.min(48,Math.round(duration*24)||24))
    const lf=model.getObjectByName('l_foot'),rf=model.getObjectByName('r_foot')
    const restY=baseMeasure?.footRestY??0
    let leftContact=0,rightContact=0,minClear=Infinity,maxLowest=0
    const samples=[]
    for(let i=0;i<steps;i++){
      const t=duration*i/steps
      action.time=t;mixer.update(0)
      if(bodyRig){applyExtras(current);bodyRig.applyPose();model.updateMatrixWorld(true)}
      const ly=lf?(lf.getWorldPosition(new THREE.Vector3()).y-restY)*1000:0
      const ry=rf?(rf.getWorldPosition(new THREE.Vector3()).y-restY)*1000:0
      if(ly<=12)leftContact++
      if(ry<=12)rightContact++
      minClear=Math.min(minClear,ly,ry)
      maxLowest=Math.max(maxLowest,Math.min(ly,ry))
      samples.push({t:Math.round(t*1000)/1000,left:Math.round(ly*10)/10,right:Math.round(ry*10)/10})
    }
    action.stop();action.time=savedTime;action.paused=savedPaused;action.loop=savedLoop;action.clampWhenFinished=savedClamp;action.setEffectiveTimeScale(savedScale)
    currentAction=savedAction;currentClip=savedClip
    if(savedAction){savedAction.reset();savedAction.paused=savedPaused;savedAction.time=savedTime;if(savedWasPlaying)savedAction.play()}
    try{mixer.update(0)}catch{}
    if(current)applyState(current,lastLook)
    return {
      clip:name,duration:Math.round(duration*1000)/1000,steps,
      leftContact:leftContact/steps,rightContact:rightContact/steps,
      minClearanceMm:Math.round(minClear*10)/10,maxLowestClearanceMm:Math.round(maxLowest*10)/10,samples,
    }
  }

  function applyGaze(g){
    const face=g.face||{},expression=face.expression||{},gaze=face.gaze||{}
    const head=headMeshes[0]
    const yawBase=Number(gaze.yaw)||0,pitchBase=Number(gaze.pitch)||0
    for(const side of ['l','r']){
      const read=name=>sat01(expression['GNM_eyes_look_'+name+'_'+side])
      const limits=GNM_EYE_AIM[side]
      const aimYaw=read('left')*limits.left-read('right')*limits.right
      const aimPitch=read('down')*GNM_EYE_DOWN-read('up')*GNM_EYE_UP
      const yaw=Math.max(-limits.right,Math.min(limits.left,aimYaw+yawBase))
      const pitch=Math.max(-GNM_EYE_UP,Math.min(GNM_EYE_DOWN,aimPitch+pitchBase))
      const entry=eyeRig?.[side]
      if(entry){
        _qy.setFromAxisAngle(GAZE_AXIS_Y,yaw*Math.PI/180)
        _qx.setFromAxisAngle(GAZE_AXIS_X,pitch*Math.PI/180)
        _q.copy(_qy).multiply(_qx)
        _qd.copy(entry.restWorld).invert().multiply(_q).multiply(entry.restWorld)
        entry.bone.quaternion.copy(entry.restLocal).multiply(_qd)
      }
      if(!head)continue
      const dict=head.morphTargetDictionary||{},influences=head.morphTargetInfluences||[]
      const closedBase=sat01(expression['GNM_eyes_closed_'+side]||0)
      const blinkName=side==='l'?'EyeBlinkL':'EyeBlinkR'
      const blink=blinkName in dict?sat01(influences[dict[blinkName]]):0
      const closure=1-(1-closedBase)*(1-blink)
      const open=sat01(2*(1-closure))
      const setLive=(name,value)=>{const key='GNM_eyes_look_'+name+'_'+side;if(key in dict)influences[dict[key]]=value}
      setLive('down',sat01(pitch/GNM_EYE_DOWN)*open)
      setLive('up',sat01(-pitch/GNM_EYE_UP)*open)
      setLive('left',sat01(yaw/limits.left)*open)
      setLive('right',sat01(-yaw/limits.right)*open)
    }
  }

  function installBrowGrade(material){
    const image=material.map?.image
    if(!image||typeof document==='undefined')return null
    const size=512,canvas=document.createElement('canvas');canvas.width=canvas.height=size
    const g=canvas.getContext('2d',{willReadFrequently:true})
    try{g.drawImage(image,0,0,size,size)}catch{return null}
    const img=g.getImageData(0,0,size,size),data=img.data
    const lum=new Float32Array(size*size)
    for(let i=0;i<size*size;i++){const o=i*4;lum[i]=(0.299*data[o]+0.587*data[o+1]+0.114*data[o+2])/255}
    const x0=Math.floor(size*0.32),x1=Math.ceil(size*0.68),y0=Math.floor(size*0.34),y1=Math.ceil(size*0.422)
    const samples=[]
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)samples.push(lum[y*size+x])
    samples.sort((a,b)=>a-b)
    const ref=samples[Math.floor(samples.length*0.82)]||0.7
    const hi=ref*0.95,lo=ref*0.50
    for(let i=0;i<size*size;i++){data[i*4]=data[i*4+1]=data[i*4+2]=0;data[i*4+3]=255}
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
      const i=y*size+x
      let t=Math.max(0,Math.min(1,(hi-lum[i])/(hi-lo)))
      t=t*t*(3-2*t)
      const v=Math.round(255*t)
      data[i*4]=data[i*4+1]=data[i*4+2]=v
    }
    g.putImageData(img,0,0)
    const mask=new THREE.CanvasTexture(canvas)
    mask.flipY=material.map.flipY;mask.colorSpace=THREE.NoColorSpace;mask.wrapS=mask.wrapT=THREE.ClampToEdgeWrapping;mask.needsUpdate=true
    const entry={material,mask,dark:new THREE.Color('#180d07'),light:new THREE.Color('#d8bda3'),
      uniforms:{uBrowMask:{value:mask},uBrowColor:{value:new THREE.Color('#180d07')},uBrowAmount:{value:0}}}
    const previousCompile=material.onBeforeCompile
    material.onBeforeCompile=(shader,renderer)=>{
      if(previousCompile&&previousCompile!==THREE.Material.prototype.onBeforeCompile)previousCompile(shader,renderer)
      Object.assign(shader.uniforms,entry.uniforms)
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>','#include <common>\nuniform sampler2D uBrowMask;\nuniform vec3 uBrowColor;\nuniform float uBrowAmount;')
        .replace('#include <map_fragment>','#include <map_fragment>\n#ifdef USE_MAP\n  float browMaskV=texture2D(uBrowMask,vMapUv).r;\n  diffuseColor.rgb=mix(diffuseColor.rgb,uBrowColor,browMaskV*uBrowAmount);\n#endif')
    }
    const prevKey=material.customProgramCacheKey?.bind(material)
    material.customProgramCacheKey=()=>(prevKey?prevKey():'')+'|genesis-brow-grade'
    material.needsUpdate=true
    return entry
  }

  function applyLook(g,look){
    const l=g?.look||{}
    const skin=l.skin||{}
    for(const c of skinGrades){
      c.uniforms.uGrade.value.set(Number(skin.tone)||0,Number(skin.warmth)||0,Number(skin.saturation)||1,0)
      c.material.roughness=Math.max(0.06,Math.min(1,SKIN_BASE_ROUGH/Math.max(0.2,Number(skin.gloss)||1)))
    }
    const eye=l.eye||{}
    const wet=Math.max(0,Math.min(1,Number(eye.wetness)||0))
    for(const c of eyeGrades){
      c.uniforms.uEye.value.set((Number(eye.hue)||0)/360,1,0,0)
      c.uniforms.uEyePupil.value.y=Number(eye.pupil)||1
      c.material.roughness=Math.max(0.03,Math.min(1,0.91-0.86*wet))
      c.material.envMapIntensity=0.6+0.8*wet
    }
    for(const m of wetMaterials)m.envMapIntensity=0.5+1.0*wet
    const lash=LASH_HEX[eye.lash]??LASH_HEX.Black
    for(const m of lashMaterials)m.color.setHex(lash)
    const browTone=Math.max(-1,Math.min(1,Number(g?.hair?.browTone)||0))
    for(const b of browGrades){
      const dark=browTone>=0
      b.uniforms.uBrowColor.value.copy(dark?b.dark:b.light)
      b.uniforms.uBrowAmount.value=Math.abs(browTone)*(dark?0.88:0.72)
    }
    const dye=l.dye||{}
    const rgb=new THREE.Color(dye.color||'#ffffff')
    for(const c of dyeControls){
      const on=dye.target==='all'||dyeTargets.get(c.material)?.has(dye.target)
      c.uniforms.uDye.value.set(rgb.r,rgb.g,rgb.b,on?(Number(dye.strength)||0):0)
    }
    for(const m of garmentMaterials){
      if(m.userData.__baseRoughness==null)m.userData.__baseRoughness=m.roughness
      m.roughness=Math.max(0.05,Math.min(1,m.userData.__baseRoughness*(Number(dye.roughness)||1)))
    }
    const hairLook=l.hair||{}
    for(const mesh of strandHairMeshes){
      mesh.setSway?.(Number(hairLook.sway)||0)
      mesh.setTrim?.(Number(hairLook.length)||1,Number(hairLook.thickness)||1)
    }
    const whiten=clamp(Number(g.face?.features?.teethWhiten)||0,0,1)
    for(const c of teethGrades)c.uniforms.uFeature.value.set(whiten,0,0,0)
    const clothAmp=clamp(Number(g.dynamics?.clothSway)||0,0,1)*0.02
    for(const c of clothSways){
      c.uniforms.uSwayAmp.value=clothAmp
      c.uniforms.uSwayTime.value=swayTime
    }
    // viewport modes follow s.look.shade: wireframe and clay override
    const mode=look?.shade
    if(!clayMaterial)clayMaterial=new THREE.MeshStandardMaterial({name:'Genesis clay',color:new THREE.Color(0.48,0.477,0.485),roughness:0.72})
    const clayLook=look?.clayShading??look?.pipelineSettings?.clay
    if(clayLook?.tint&&clayLook.tint!=='#b8b8b9')clayMaterial.color.set(clayLook.tint)
    else clayMaterial.color.setRGB(0.48,0.477,0.485)
    clayMaterial.roughness=(clayLook?.roughness??72)*0.01
    if(model)model.traverse(node=>{
      if(!node.isMesh||node.userData?.isStrandHair)return
      if(mode==='clay'){
        node.userData.__genesisMaterial??=node.material
        node.material=clayMaterial
      }else if(node.userData.__genesisMaterial){
        node.material=node.userData.__genesisMaterial
        delete node.userData.__genesisMaterial
      }
      for(const material of [node.material].flat())if(material&&'wireframe' in material)material.wireframe=mode==='wire'
    })
  }

  function applyVisibility(g){
    const hairOn=!!g.hair?.on,style=HAIR_STYLES.includes(g.hair?.style)?g.hair.style:cfg?.defaultHair||'Ponytail'
    const lashesOn=g.hair?.lashes!==false
    for(const mesh of lashMeshes)mesh.visible=lashesOn
    for(const s of HAIR_STYLES){
      const list=hairStyleMeshes[s]||[]
      const fallback=list.some(m=>!m.userData?.isStrandHair)
      for(const mesh of list){
        if(mesh.userData?.isStrandHair)mesh.visible=hairOn&&s===style
      }
      for(const mesh of proxyHairStyleMeshes[s]||[]){
        const visible=fallback&&hairOn&&s===style
        mesh.visible=visible
      }
    }
    const clothingOn=!!g.clothing?.on
    const accessories=g.clothing?.accessories||{}
    for(const mesh of clothingMeshes){
      const name0=baseName(mesh)
      const accessory=name0 in accessoryMeshes
      mesh.visible=clothingOn&&(!accessory||accessories[name0]!==false)
    }
    for(const [name,list] of Object.entries(accessoryMeshes)){
      const present=name in accessories||list.length>0
      for(const mesh of list){
        // Stockings/Shoes/Boots are both clothing and accessories; the
        // accessory toggle decides them, `clothing.on` hides the outfit.
        if(clothingMeshes.includes(mesh))mesh.visible=clothingOn&&accessories[name]!==false
        else mesh.visible=clothingOn&&present&&accessories[name]!==false
      }
    }
  }

  function setHairColor(value){
    const css=hexCss(value),int=parseInt(css.slice(1),16)
    for(const mat of proxyHairMaterialByName.values())mat.color.set(css)
    if(hairMaterial)hairMaterial.color.set(css)
    for(const mesh of strandHairMeshes)mesh.setTint(int)
  }

  function configureTexture(tex,{flipY=false,colorSpace=THREE.SRGBColorSpace}={}){
    tex.flipY=flipY
    if(colorSpace)tex.colorSpace=colorSpace
    tex.wrapS=THREE.ClampToEdgeWrapping;tex.wrapT=THREE.ClampToEdgeWrapping
    if(renderer)tex.anisotropy=renderer.capabilities.getMaxAnisotropy()
    tex.needsUpdate=true
    return tex
  }

  function loadEyeMap(file){
    if(eyeCache.has(file))return eyeCache.get(file)
    const promise=textureLoader.loadAsync(genesisFileUrl(file)).then(tex=>configureTexture(tex))
    eyeCache.set(file,promise)
    promise.catch(()=>{if(eyeCache.get(file)===promise)eyeCache.delete(file)})
    return promise
  }

  async function setEye(label){
    if(!cfg)return
    const item=cfg.eyes.find(item=>item.label===label)||cfg.eyes[0]
    if(!item)return
    if(currentEyeLabel===item.label&&currentEyeTexture)return
    const seq=++eyeToken,charName=character
    try{
      const tex=await loadEyeMap(item.file)
      if(seq!==eyeToken||character!==charName||!model)return
      const measure=measureEyeMap(tex.image)
      for(const c of eyeGrades){
        c.uniforms.uEyeMap.value.set(measure.centers[0],measure.centers[1],measure.centers[2],measure.centers[3])
        c.uniforms.uEyePupil.value.set(measure.radius,Number(current?.look?.eye?.pupil)||1)
      }
      for(const material of eyeMaterials){
        material.map=tex
        material.needsUpdate=true
      }
      if(currentEyeTexture&&currentEyeTexture!==tex)currentEyeTexture.dispose()
      currentEyeTexture=tex;currentEyeLabel=item.label
    }catch(error){console.warn('Genesis iris map failed',error)}
  }

  function loadGarmentMap(part,slug){
    const key=part+':'+slug
    if(garmentCache.has(key))return garmentCache.get(key)
    const promise=textureLoader.loadAsync(genesisFileUrl(`textures/garments/${part}_${slug}.jpg`)).then(tex=>{
      const original=clothingSlots[part==='short'?'shorts':'top']?.originalMap
      return configureTexture(tex,{flipY:original?original.flipY:false})
    })
    garmentCache.set(key,promise)
    promise.catch(()=>{if(garmentCache.get(key)===promise)garmentCache.delete(key)})
    return promise
  }

  async function setClothingColor(label){
    if(!cfg)return
    if(cfg.hasClothingColors===false){currentClothLabel=label;return}
    const parts=[{key:'top',file:'top'},{key:'shorts',file:'short'}].map(item=>({...item,slot:clothingSlots[item.key]})).filter(item=>item.slot)
    if(!parts.length)return
    const seq=++clothToken,charName=character
    const slug=String(label||'White').toLowerCase().replaceAll(' ','-')
    try{
      const loaded=await Promise.all(parts.map(async item=>({item,tex:await loadGarmentMap(item.file,slug)})))
      if(seq!==clothToken||character!==charName)return
      for(const {item,tex} of loaded){
        const slot=clothingSlots[item.key]
        if(!slot||slot!==item.slot)return
      }
      for(const {item,tex} of loaded){
        const slot=item.slot
        const prev=slot.customMap
        slot.material.map=tex
        slot.material.needsUpdate=true
        slot.customMap=tex
        if(prev&&prev!==tex)prev.dispose()
        currentClothToken=seq
      }
      currentClothLabel=label
    }catch(error){console.warn('Genesis garment map failed',error)}
  }

  function collectGarmentGrades(){
    dyeTargets.clear();garmentMaterials.length=0;dyeControls.length=0
    const seen=new Set()
    const register=(groupName,meshes)=>{
      for(const mesh of meshes){
        for(const material of [mesh.material].flat()){
          if(!material)continue
          if(!seen.has(material)){seen.add(material);garmentMaterials.push(material)}
          if(!dyeTargets.has(material))dyeTargets.set(material,new Set())
          dyeTargets.get(material).add(groupName)
          if(!material.userData.__genesisGrade&&material.map){
            const c=installGrade(material,'dye')
            if(c){c.groups=dyeTargets.get(material);dyeControls.push(c)}
          }
        }
      }
    }
    for(const mesh of clothingMeshes)register(baseName(mesh),[mesh])
    for(const name of ['Shoes','Boots','Stockings'])if(accessoryMeshes[name]?.length)register(name,accessoryMeshes[name])
  }

  const GENESIS_ROLE_BONES={
    head:'head',neckLower:'neck1',spineLower:'spine1',chestUpper:'spine4',hips:'hip',
    lUpper:'l_upperarm',rUpper:'r_upperarm',lForearm:'l_forearm',rForearm:'r_forearm',
    lThigh:'l_thigh',rThigh:'r_thigh',lShin:'l_shin',rShin:'r_shin',
  }
  const GENESIS_TEMPLATES={
    wave:{
      lUpper:p=>[0,0,0.05*Math.sin(2*Math.PI*p)],
      rUpper:p=>[0,0,-1.15-0.12*Math.sin(2*Math.PI*p*2)],
      rForearm:p=>[0,0,-0.35*Math.sin(2*Math.PI*p*2)],
      head:p=>[0,0.08*Math.sin(2*Math.PI*p),0],
    },
    nod:{neckLower:p=>[0.16*Math.sin(2*Math.PI*p),0,0],head:p=>[0.20*Math.sin(2*Math.PI*p),0,0]},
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
      lThigh:p=>[-0.42*Math.sin(2*Math.PI*p),0,0],rThigh:p=>[0.42*Math.sin(2*Math.PI*p),0,0],
      lShin:p=>[0.30*Math.max(0,-Math.sin(2*Math.PI*p)),0,0],rShin:p=>[0.30*Math.max(0,Math.sin(2*Math.PI*p)),0,0],
      lUpper:p=>[0.22*Math.sin(2*Math.PI*p),0,0],rUpper:p=>[-0.22*Math.sin(2*Math.PI*p),0,0],
    },
    stretch:{
      lUpper:p=>[0,0,1.0+0.08*Math.sin(2*Math.PI*p)],rUpper:p=>[0,0,-1.0-0.08*Math.sin(2*Math.PI*p)],
      lForearm:p=>[0,0,0.15],rForearm:p=>[0,0,-0.15],
      chestUpper:p=>[-0.08,0,0],head:p=>[-0.10,0,0],
    },
    idle:{
      spineLower:p=>[0.022*Math.sin(2*Math.PI*p),0,0],chestUpper:p=>[0.028*Math.sin(2*Math.PI*p),0,0],
      head:p=>[-0.016*Math.sin(2*Math.PI*p),0,0],
      lUpper:p=>[0,0,0.018*Math.sin(2*Math.PI*p)],rUpper:p=>[0,0,-0.018*Math.sin(2*Math.PI*p)],
    },
  }
  function buildCustomClip(item){
    const template=GENESIS_TEMPLATES[item.template]
    if(!template)return null
    const duration=Math.min(12,Math.max(1,Number(item.duration)||2))
    const amplitude=Math.min(1,Math.max(0.05,Number(item.amplitude)||0.5))
    const phases=[0,0.125,0.25,0.375,0.5,0.625,0.75,0.875,1]
    const times=phases.map(p=>p*duration)
    const tracks=[]
    const e=new THREE.Euler(),dq=new THREE.Quaternion(),inv=new THREE.Quaternion()
    for(const [role,fn] of Object.entries(template)){
      const boneName=GENESIS_ROLE_BONES[role]
      const restLocal=restRig.rotations.get(boneName)
      if(!restLocal)continue
      const parentRest=restRig.parents.get(boneName)||new THREE.Quaternion()
      inv.copy(parentRest).invert()
      const values=[]
      for(const phase of phases){
        const a=fn(phase)
        e.set(a[0]*amplitude,a[1]*amplitude,a[2]*amplitude,'XYZ')
        dq.setFromEuler(e)
        const local=inv.clone().multiply(dq).multiply(parentRest).multiply(restLocal)
        values.push(local.x,local.y,local.z,local.w)
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(boneName+'.quaternion',times,values))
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
    for(const [name,action] of Array.from(clipActions.entries())){
      if(!customClipMeta.has(name))continue
      if(currentAction===action){try{currentAction.stop()}catch{};currentAction=null;currentClip='Idle'}
      try{mixer.uncacheClip(action.getClip())}catch{}
      clipActions.delete(name);delete clipInfo[name]
    }
    customClipMeta.clear()
    for(const item of list){
      if(!item||clipActions.has(item.name))continue
      const clip=buildCustomClip(item)
      if(!clip)continue
      const action=mixer.clipAction(clip)
      action.loop=item.loop!==false?THREE.LoopRepeat:THREE.LoopOnce
      action.clampWhenFinished=item.loop===false
      action.paused=true
      clipActions.set(item.name,action)
      clipInfo[item.name]={speed:0,kind:'custom',loop:item.loop!==false,inPlace:true,duration:item.duration,template:item.template,amplitude:item.amplitude}
      customClipMeta.set(item.name,{...clipInfo[item.name],name:item.name})
    }
  }
  async function exportRiggedGlb(){
    if(!model)throw Error('No Genesis 9 character is loaded.')
    const exporter=new GLTFExporter()
    const clips=Array.from(clipActions.values()).map(action=>action.getClip())
    const hidden=[]
    for(const mesh of strandHairMeshes){
      if(mesh.visible){mesh.visible=false;hidden.push(mesh)}
    }
    try{
      return await exporter.parseAsync(model,{binary:true,animations:clips,onlyVisible:false})
    }finally{
      for(const mesh of hidden)mesh.visible=true
    }
  }

  function syncClip(g){
    if(!mixer||!g.motion)return
    syncCustomClips(g)
    const motion=g.motion
    const name=clipActions.has(motion.clip)?motion.clip:'Idle'
    const action=clipActions.get(name)
    if(!action)return
    const info=clipInfo[name]||{}
    const loop=info.loop!==false
    action.loop=loop?THREE.LoopRepeat:THREE.LoopOnce
    action.clampWhenFinished=!loop
    if(action!==currentAction){
      if(currentAction)currentAction.stop()
      action.reset().setEffectiveWeight(1).play()
      currentAction=action;currentClip=name
    }
    const timeScale=(info.kind==='locomotion'||info.kind==='custom')?(Number(motion.speed)||1):1
    action.setEffectiveTimeScale(timeScale)
    if(motion.playing){
      if(!loop){
        const duration=action.getClip().duration||0
        if(action.time>=duration-1e-4)action.reset()
      }
      action.paused=false
      if(!action.isRunning())action.play()
    }else action.paused=true
    if(mixer)mixer.update(0)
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

  function updateBounds(){
    if(!model)return
    const box=geometry.boundingBox
    box.makeEmpty()
    if(model.position)box.expandByPoint(_p.set(model.position.x,model.position.y,model.position.z))
    let headY=0
    model.traverse(node=>{
      if(!node.isBone)return
      _v.setFromMatrixPosition(node.matrixWorld)
      box.expandByPoint(_v)
      if(node.name==='head')headY=Math.max(headY,_v.y)
    })
    const scale=bodyRig?.rootScale?.()||1
    if(headY)box.max.y=Math.max(box.max.y,headY+0.115*scale)
    box.expandByScalar(0.02)
    box.min.y=Math.max(0,Math.min(box.min.y,0))
    if(!Number.isFinite(box.min.x)||box.isEmpty()){box.set(new THREE.Vector3(-0.5,0,-0.3),new THREE.Vector3(0.5,1.7,0.3))}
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

  function applyState(g,look,{initial=false}={}){
    if(!model||!bodyRig||!g)return
    current=g;lastLook=look
    const effectiveBody=applyMorphs(g)
    bodyRig.update(effectiveBody)
    syncClip(g)
    applyVisibility(g)
    applyGaze(g)
    applyExtras(g)
    applyLook(g,look)
    applyVoice(g)
    applySculpt(g)
    bodyRig.applyPose()
    model.updateMatrixWorld(true)
    updateBounds()
    if(!initial){
      setEye(g.eyes)
      setClothingColor(g.clothing?.color||'White')
      setHairColor(g.hair?.color||'#2a160c')
    }
  }

  function setHairDetail(){
    if(!model||!strandHairMeshes.length||!renderer)return
    const head=model.getObjectByName('head')
    if(head)_v.setFromMatrixPosition(head.matrixWorld);else _v.set(0,1.6,0)
    const camera=figure._camera
    if(!camera)return
    const copies=camera.position.distanceTo(_v)>1.6?2:3
    if(copies!==hairDetail){hairDetail=copies;for(const mesh of strandHairMeshes)mesh.setDetail?.(copies)}
  }

  function update(frame,look){
    if(!frame?.genesis)return
    const g=frame.genesis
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

  function step(dt){
    if(!mixer||!currentAction||currentAction.paused)return false
    mixer.update(dt)
    swayTime+=dt
    if(current){
      const clothAmp=clamp(Number(current.dynamics?.clothSway)||0,0,1)*0.02
      for(const c of clothSways){c.uniforms.uSwayAmp.value=clothAmp;c.uniforms.uSwayTime.value=swayTime}
    }
    if(bodyRig){applyExtras(current);bodyRig.applyPose();model.updateMatrixWorld(true)}
    applyVoice(current)
    for(const mesh of strandHairMeshes)mesh.setTime?.(performance.now()*0.001)
    setHairDetail()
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
    group.removeFromParent()
    group.clear()
  }

  figure.step=step
  figure.sculptAt=(camera,x,y,options)=>sculptTool?.sculptAt(camera,x,y,options)||null
  figure.sculptPoints=()=>sculptTool?.points()||[]
  figure.jointPositions=()=>{if(model)model.updateMatrixWorld(true);return jointPositions()}
  figure.setEyeColor=setEye
  figure.setClothingColor=setClothingColor
  figure.setHairColor=setHairColor
  figure.applyState=applyState
  figure.loadCharacter=loadCharacter
  figure._setCamera=c=>{figure._camera=c}
  return figure
}