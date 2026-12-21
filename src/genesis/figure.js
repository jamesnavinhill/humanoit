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
  characterConfig,BODY_MORPHS,HAIR_STYLES,CLIP_FALLBACK_SPEEDS,GNM_EYE_AIM,GNM_EYE_DOWN,GNM_EYE_UP,
} from './controls.js'

const SKIN_MATERIAL=/^(Head|Body|Arms|Legs|Fingernails|Toenails|Mouth Cavity|Mouth)-/
const LASH_HEX={Black:0x000000,Brown:0x3a2214,Blonde:0x8a6a3a,Auburn:0x6b1f1f}
const SKIN_BASE_ROUGH=0.603960394859314
const HAIR_SLUG={Pixie:'pixie',Ponytail:'ponytail'}
const GAZE_AXIS_Y=new THREE.Vector3(0,1,0),GAZE_AXIS_X=new THREE.Vector3(1,0,0)
const _v=new THREE.Vector3(),_p=new THREE.Vector3(),_q=new THREE.Quaternion(),_qy=new THREE.Quaternion(),_qx=new THREE.Quaternion(),_qd=new THREE.Quaternion()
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
  let restRig={rotations:new Map(),parents:new Map()},customClipSignature='',customClipMeta=new Map()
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
    get eyeLabel(){return currentEyeLabel},get clothingColor(){return currentClothLabel},
    get strandHairMeshes(){return strandHairMeshes},get eyeMaterials(){return eyeMaterials},
    get clothingMeshes(){return clothingMeshes},get accessoryMeshes(){return accessoryMeshes},
    get animating(){return !!(currentAction&&!currentAction.paused&&currentAction.isRunning())},
    get actionTime(){return currentAction?currentAction.time:0},
    get mesh(){return bodyMorphMeshes.find(m=>/^Genesis9($|_)/.test(m.name||''))||headMeshes[0]||null},
    get surface(){return null},get studio(){return null},get wardrobe(){return null},
    exportRiggedGlb,
    attachRenderer(next){renderer=next},
    update,previewSurface(){},updatePolish(look){lastLook=look;applyLook(current,look)},animateEyes(){return false},
    setCharacter,dispose,get jointNames(){return body.jointNames||[]},
    onCharacterReady:null,onCharacterError:null,
  }

  function resetCharacter(){
    if(mixer){mixer.stopAllAction();if(model)mixer.uncacheRoot(model);mixer=null}
    clipActions=new Map();currentAction=null;currentClip='Idle';clipInfo={}
    restRig={rotations:new Map(),parents:new Map()};customClipSignature='';customClipMeta=new Map()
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
        if(/Eyelash/i.test(matName)&&!lashMaterials.includes(material))lashMaterials.push(material)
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
    group.add(model)
    model.updateMatrixWorld(true)
    restRig={rotations:new Map(),parents:new Map()}
    model.traverse(node=>{
      if(!node.isBone)return
      restRig.rotations.set(node.name,node.quaternion.clone())
      restRig.parents.set(node.name,node.parent?.isBone?node.parent.getWorldQuaternion(new THREE.Quaternion()):new THREE.Quaternion())
    })
    bodyRig=createBodyRig(model,rig,cfg.label)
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

  function applyMorphs(g){
    if(!model||!g)return
    const bodyValues=g.body||{}
    for(const mesh of bodyMorphMeshes){
      const dict=mesh.morphTargetDictionary||{},influences=mesh.morphTargetInfluences||[]
      for(const spec of BODY_MORPHS)if(spec.key in dict)influences[dict[spec.key]]=Number(bodyValues[spec.key])||0
    }
    const face=g.face||{}
    const identity=face.identity||{},expression=face.expression||{},tongue=face.tongue||{}
    for(const mesh of gnmTargetMeshes()){
      const dict=mesh.morphTargetDictionary||{},influences=mesh.morphTargetInfluences||[]
      for(const key of Object.keys(dict)){
        if(key.startsWith('GNM_Identity_'))influences[dict[key]]=Number(identity[key])||0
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
    if(action!==currentAction){
      if(currentAction)currentAction.stop()
      action.reset().setEffectiveWeight(1).play()
      currentAction=action;currentClip=name
    }
    const info=clipInfo[name]||{}
    const timeScale=(info.kind==='locomotion'||info.kind==='custom')?(Number(motion.speed)||1):1
    action.setEffectiveTimeScale(timeScale)
    if(motion.playing){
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

  function applyState(g,look,{initial=false}={}){
    if(!model||!bodyRig||!g)return
    current=g;lastLook=look
    applyMorphs(g)
    bodyRig.update(g.body||{})
    syncClip(g)
    applyVisibility(g)
    applyGaze(g)
    applyLook(g,look)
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
    if(bodyRig){bodyRig.applyPose();model.updateMatrixWorld(true)}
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
  figure.jointPositions=()=>{if(model)model.updateMatrixWorld(true);return jointPositions()}
  figure.setEyeColor=setEye
  figure.setClothingColor=setClothingColor
  figure.setHairColor=setHairColor
  figure.applyState=applyState
  figure.loadCharacter=loadCharacter
  figure._setCamera=c=>{figure._camera=c}
  return figure
}