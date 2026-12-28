#!/usr/bin/env node
// Mesh-first study plates (U3): an untextured clay mesh being shaped, with no
// materials, clothes or accessories, plus the complete rig (x-ray skeleton +
// joint markers) and a head-to-toe rig/weight report.
//
// Usage:
//   node scripts/qa/mesh-study.mjs --preset base_female_1k_gnmbody \
//     --tag mesh-study-liminara --plan full --sizes 1k
//   node scripts/qa/mesh-study.mjs --preset base_female_2k_gnmbody \
//     --tag mesh-study-liminara-hero --plan hero --sizes 2k
// Options: --out <dir> --url <origin> --curate <dir> --curate-files a,b,c
// Default output: ~/Humanoit/PrivateAssets/Proof/<tag>/<date>/
import {mkdir,writeFile,readFile,copyFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {homedir} from 'node:os'
import {join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright-core'
import {GNM_BODY_EXPRESSION_PRESETS} from '../../src/glb/expression-presets-body.js'

const args=process.argv.slice(2)
const opt=(name,fallback)=>{const i=args.indexOf('--'+name);return i>=0?(args[i+1]??true):fallback}
const flag=name=>args.includes('--'+name)
const base=(opt('url','http://127.0.0.1:5848/')).replace(/\/?$/,'/')
const preset=opt('preset','base_female_1k_gnmbody')
const tag=opt('tag','mesh-study-liminara')
const plan=opt('plan','full')
const sizes=String(opt('sizes',plan==='hero'?'2k':'1k')).split(',').filter(Boolean)
const proofRoot=resolve(opt('out',process.env.HUMANOIT_PROOF_ROOT||join(homedir(),'Humanoit','PrivateAssets','Proof')))
const curateDir=opt('curate',null)
const curateList=String(opt('curate-files',[
  'neutral-full','neutral-threeQuarter','neutral-head','neutral-handPair','neutral-feet',
  'shape-a-full','shape-a-threeQuarter','shape-a-head','shape-a-handPair','shape-a-feet',
  'shape-b-full','shape-b-threeQuarter','shape-b-head','shape-b-handPair','shape-b-feet',
  'face-a-head','face-a-eyes','face-b-head','face-b-eyes','smile-head','rig-neutral-full','rig-neutral-threeQuarter','rig-neutral-head','rig-neutral-handPair','rig-neutral-feet','rig-shape-a-full','rig-shape-a-head','rig-face-a-head',
].join(','))).split(',').filter(Boolean)
const date=new Date().toISOString().slice(0,10)
const out=join(proofRoot,tag,date)
await mkdir(out,{recursive:true})

const FRAMES={
  full:[1536,1024],threeQuarter:[1536,1024],back:[1536,1024],
  head:[1024,1024],eyes:[1024,768],handPair:[1024,768],feet:[1024,768],
}
const ANGLES={threeQuarter:'threeQuarter',back:'back'}
const SCALE={'1k':1,'2k':2}
const git=dir=>{try{return execFileSync('git',['rev-parse','HEAD'],{cwd:dir,encoding:'utf8'}).trim()}catch{return null}}
const sha256=buf=>createHash('sha256').update(buf).digest('hex')

// Shaping studies: the same mesh, same camera, different morph weights.
// Only Body_* morphs (present on every mesh, including nails and clothing) are
// used for body shapes; GNM identity/expression morphs live on the GNM_Body
// mesh primitives and are used for face/expression studies (brows, lashes and
// hair are hidden in the mesh study).
const SHAPES={
  neutral:{morphs:{},expressionChip:'Neutral'},
  'shape-a':{morphs:{
    Body_height:0.45,Body_shoulders:0.5,Body_chestWidth:0.45,Body_arms:0.35,Body_armVolume:0.3,
    Body_waistWidth:-0.4,Body_taper:0.45,Body_thighs:0.4,Body_calves:0.3,Body_glutes:0.25,
    Body_bust:0.3,Body_neck:0.2,Body_posture:0.25,Body_deltoid:0.3,Body_abdomen:-0.2,
  },expressionChip:'Neutral'},
  'shape-b':{morphs:{
    Body_height:-0.35,Body_shoulders:-0.3,Body_chestWidth:-0.2,Body_waistWidth:0.4,Body_waistDepth:0.35,
    Body_hipsWidth:0.55,Body_glutes:0.5,Body_thighs:0.45,Body_calves:0.2,Body_arms:-0.25,Body_neck:0.15,
    Body_feet:0.15,Body_abdomen:0.3,Body_taper:-0.2,
  },expressionChip:'Neutral'},
  'face-a':{morphs:{
    GNM_Identity_face_000:1.8,GNM_Identity_face_001:-1.4,GNM_Identity_face_002:1.2,GNM_Identity_face_003:-1.0,
    GNM_Identity_eyes_000:0.8,GNM_Identity_eyes_001:-0.6,
  },expressionChip:'Neutral'},
  'face-b':{morphs:{
    GNM_Identity_face_000:-1.8,GNM_Identity_face_001:1.4,GNM_Identity_face_002:-1.2,GNM_Identity_face_004:1.4,
    GNM_Identity_eyes_000:-0.8,GNM_Identity_eyes_001:0.6,
  },expressionChip:'Neutral'},
  smile:{morphs:{...GNM_BODY_EXPRESSION_PRESETS.Smile},expressionChip:'Smile'},
}

const PLANS={
  full:{
    shapes:{
      neutral:['full','threeQuarter','back','head','handPair','feet'],
      'shape-a':['full','threeQuarter','back','head','handPair','feet'],
      'shape-b':['full','threeQuarter','head','handPair','feet'],
      'face-a':['head','eyes'],
      'face-b':['head','eyes'],
      smile:['head','full'],
    },
    rig:{neutral:['full','threeQuarter','back','head','handPair','feet'],'shape-a':['full','head'],'face-a':['head']},
  },
  hero:{
    shapes:{
      neutral:['full','threeQuarter','head','handPair','feet'],
      'shape-a':['full','threeQuarter','head'],
      'shape-b':['full','threeQuarter','head'],
      'face-a':['head'],
      'face-b':['head'],
      smile:['head'],
    },
    rig:{neutral:['full','threeQuarter','head','handPair','feet'],'shape-a':['full']},
  },
}
const planSpec=PLANS[plan]
if(!planSpec)throw Error('unknown plan '+plan)

const status=await fetch(base+'api/humanoit/glb/status',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null)
if(!status?.characters?.some(item=>item.id===preset))throw Error('Local GLB library does not contain '+preset+' (start npm run dev:backend)')

const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce',deviceScaleFactor:1})
page.setDefaultTimeout(120000)
const errors=[]
page.on('pageerror',e=>errors.push('pageerror: '+e.message))
page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text().slice(0,240))})

const manifest={schema:'humanoit.mesh-study/1',tag,plan,preset,date,sizeKeys:sizes,
  createdAt:new Date().toISOString(),base,proofRoot:out,
  tool:{node:process.version,humanoit:git(process.cwd()),playwright:JSON.parse(await readFile(new URL('../../node_modules/playwright-core/package.json',import.meta.url),'utf8')).version},
  study:{material:'clay (untextured studio clay material, all textures removed by look.shade=clay)',wardrobe:{hair:false,lashes:false,brows:false,clothing:false,accessories:false,nails:false,eyeMoisture:false},
    expression:'Neutral unless shape specifies a preset',shapes:SHAPES,frames:FRAMES,cameras:{}},
  rig:null,captures:[],errors}

await page.goto(base+'editor.html?qa=1&engine=glb&preset='+encodeURIComponent(preset))
await page.waitForFunction(()=>document.documentElement.dataset.ready==='true'&&window.humanoit&&!window.humanoit.loading&&window.humanoit.stage?.figure?.ready,null,{timeout:180000})
await page.evaluate(()=>document.fonts.ready)
// Plate mode: the studio canvas fills the viewport so renderer/camera aspect
// equals the frame and no UI chrome is composited.
await page.evaluate(()=>{
  const host=document.querySelector('.canvas-host')
  if(host){document.body.appendChild(host);host.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;z-index:99999'}
})
await page.waitForTimeout(600)

// Mesh-study state: clay shading, no hair/lashes/brows/clothing, neutral pose.
await page.evaluate(()=>{
  const h=window.humanoit
  h.edit(s=>{
    s.name='Liminara mesh study'
    s.pose='relaxed'
    s.angles={}
    s.translations={}
    s.look.shade='clay'
    s.look.hair='none'
    s.look.showHair=false
    s.look.hairColor='#302328'
    s.glb.hair.on=false
    s.glb.hair.lashes=false
    s.glb.hair.brows=false
    s.glb.hair.parts={}
    s.glb.clothing.on=false
    s.glb.clothing.garments={}
    s.glb.motion.playing=false
    s.glb.motion.clip=''
    s.glb.dynamics.hairSway=0
    s.glb.dynamics.clothSway=0
    s.glb.face.gaze={yaw:0,pitch:0}
    s.glb.face.expressionChip='Neutral'
    s.glb.face.features={}
    s.glb.morphs={}
    s.glb.meshSculpt={points:[]}
    s.glb.voice.on=false
  },'commit',{panel:true})
  const f=h.stage.figure
  // Detail attachment meshes (nails, eye moisture) are not part of the body
  // mesh study; hide them so only the body mesh is shown.
  f.model.traverse(n=>{
    if(n.isMesh&&/Fingernails|Toenails|EyeMoisture/i.test(n.name||''))n.visible=false
  })
  f.applyState(h.s.glb,h.s.look)
  h.stage.render()
})
await page.waitForTimeout(500)

const availableMorphs=await page.evaluate(()=>window.humanoit.stage.figure.morphNames)
const morphSet=new Set(availableMorphs)
for(const [name,shape] of Object.entries(SHAPES)){
  const missing=Object.keys(shape.morphs).filter(key=>!morphSet.has(key))
  if(missing.length)console.warn('shape '+name+' skips missing morphs:',missing.join(', '))
  shape.morphs=Object.fromEntries(Object.entries(shape.morphs).filter(([key])=>morphSet.has(key)))
}

// Rig / skinning report computed from the live three.js scene.
const rigReport=await page.evaluate(()=>{
  const h=window.humanoit,f=h.stage.figure,model=f.model
  model.updateMatrixWorld(true)
  const boneMap=new Map()
  model.traverse(node=>{if(node.isBone&&!boneMap.has(node.uuid))boneMap.set(node.uuid,node)})
  const bones=[...boneMap.values()]
  const nameOf=bone=>bone.name||'(unnamed)'
  const region=name=>{
    if(/^(l|r)(Eyelid|Brow|Lip|Nostril|Nasolabial|Squint|Cheek|Jaw|Ear)|^(lEye_|rEye_|head_|neck|lowerJaw|lowerFaceRig|upperFaceRig|BelowJaw|Chin|CenterBrow|MidNoseBridge|Nose_|upperTeeth|lowerTeeth|tongue|Lip|Nose)/.test(name))return 'head_face'
    if(/^(l|r)(Thumb|Index|Mid|Ring|Pinky|Carpal)/.test(name))return 'hand_fingers'
    if(/^(l|r)(Collar|Shldr|Forearm|Hand|Pectoral)/.test(name))return 'arm_hand'
    if(/^(l|r)(BigToe|SmallToe|Toe|Foot|Metatarsals)/.test(name))return 'foot_toes'
    if(/^(l|r)(Thigh|Shin)/.test(name))return 'leg'
    if(/^_?root/i.test(name))return 'root'
    if(/hip|pelvis|abdomen|chest|spine/i.test(name))return 'spine'
    return 'other'
  }
  const regions={}
  for(const bone of bones){const key=region(nameOf(bone));regions[key]=(regions[key]||0)+1}
  const meshes=[],boneUse=new Map()
  let visibleMeshes=0,hiddenMeshes=0,skinnedMeshes=0,totalVerts=0,skinnedVerts=0,unweighted=0,maxInfluences=0,badWeightSum=0,totalTriangles=0
  model.traverse(node=>{
    if(!node.isMesh)return
    if(node.visible)visibleMeshes++;else hiddenMeshes++
    const geo=node.geometry,pos=geo.attributes.position,count=pos?.count||0
    totalVerts+=count
    const index=geo.index,tris=index?index.count/3:count/3
    totalTriangles+=Math.round(tris)
    if(!node.isSkinnedMesh){meshes.push({name:node.name||'(mesh)',skinned:false,visible:node.visible,vertices:count,material:node.material?.name||null});return}
    skinnedMeshes++;skinnedVerts+=count
    const si=geo.attributes.skinIndex,sw=geo.attributes.skinWeight,skel=node.skeleton,sb=skel?.bones||[]
    let meshUnweighted=0,meshMax=0,meshBad=0
    if(si&&sw){
      for(let i=0;i<count;i++){
        let sum=0,inf=0
        for(let k=0;k<4;k++){
          const w=sw.getComponent(i,k)
          if(w>0){
            inf++;sum+=w
            const bi=si.getComponent(i,k),b=sb[bi]
            if(b){const key=nameOf(b);boneUse.set(key,(boneUse.get(key)||0)+w)}
          }
        }
        if(inf===0)meshUnweighted++
        if(inf>meshMax)meshMax=inf
        if(inf>0&&Math.abs(sum-1)>0.02)meshBad++
      }
    }else meshUnweighted=count
    unweighted+=meshUnweighted;if(meshMax>maxInfluences)maxInfluences=meshMax;badWeightSum+=meshBad
    meshes.push({name:node.name||'(mesh)',skinned:true,visible:node.visible,vertices:count,bones:sb.length,unweighted:meshUnweighted,maxInfluences:meshMax,badWeightSum:meshBad,material:node.material?.name||null})
  })
  const weightedBones=bones.filter(bone=>(boneUse.get(nameOf(bone))||0)>0.0001).map(nameOf)
  const unweightedBones=bones.map(nameOf).filter(name=>!(boneUse.has(name)&&boneUse.get(name)>0.0001))
  // Head-to-toe extents of the skinned surface and bone positions.
  const boneBox={minY:Infinity,maxY:-Infinity}
  const virtualOrigin=[]
  const w=new f.group.position.constructor()
  for(const bone of bones){
    bone.getWorldPosition(w)
    boneBox.minY=Math.min(boneBox.minY,w.y);boneBox.maxY=Math.max(boneBox.maxY,w.y)
    if(w.y<=0.02)virtualOrigin.push(nameOf(bone))
  }
  return {
    character:f.character,
    counts:f.counts,
    meshCount:meshes.length,skinnedMeshes,visibleMeshes,hiddenMeshes,totalVertices:totalVerts,skinnedVertices:skinnedVerts,totalTriangles,
    fullSkeletonBones:bones.length,
    regions:Object.fromEntries(Object.entries(regions).sort(([a],[b])=>a.localeCompare(b))),
    weightedBones:weightedBones.length,unweightedBones,virtualOriginBones:virtualOrigin,
    unweightedVertices:unweighted,maxInfluences,badWeightSum,
    fullyRigged:unweighted===0&&badWeightSum===0&&regions.head_face>0&&regions.hand_fingers>0&&regions.foot_toes>0&&regions.leg>0&&regions.arm_hand>0&&regions.spine>0,
    hairParts:f.hairPartNames,garments:f.garments.map(g=>g.name||g.id),
    boneHeightRange:{minY:boneBox.minY,maxY:boneBox.maxY},
    meshes:meshes.sort((a,b)=>a.name.localeCompare(b.name)),
  }
})
manifest.rig=rigReport
console.log('rig:',rigReport.fullSkeletonBones,'bones |',JSON.stringify(rigReport.regions),'| skinned',rigReport.skinnedMeshes+'/'+rigReport.meshCount,'| unweighted verts',rigReport.unweightedVertices,'| weighted bones',rigReport.weightedBones,'| fullyRigged',rigReport.fullyRigged)

async function applyShape(name){
  await page.evaluate(([morphs,chip])=>{
    const h=window.humanoit
    h.edit(s=>{
      s.glb.morphs={...morphs}
      s.glb.face.expressionChip=chip
    },'commit',{panel:true})
  },[SHAPES[name].morphs,SHAPES[name].expressionChip])
  await page.waitForTimeout(200)
}
async function setOverlay(enabled){
  await page.evaluate(on=>{window.humanoit.stage.setRigOverlay(on)},enabled)
  await page.waitForTimeout(120)
}
async function readCamera(){
  return page.evaluate(()=>{
    const s=window.humanoit.stage,c=s.camera
    return {position:c.position.toArray(),target:s.orbit.target.toArray(),fov:c.fov,zoom:c.zoom}
  })
}
async function restoreCamera(cam){
  await page.evaluate(cam=>{
    const h=window.humanoit,s=h.stage,c=s.camera
    s.orbit.target.fromArray(cam.target)
    c.position.fromArray(cam.position)
    s.orbit.update()
    h.stage.render()
  },cam)
  await page.waitForTimeout(90)
}

// Pass 1: neutral shape, compute the fixed camera for every view (so every
// shape is captured from the identical camera) and record the framing.
const usedViews=[...new Set([...Object.values(planSpec.shapes).flat(),...Object.values(planSpec.rig).flat()])]
await applyShape('neutral')
await setOverlay(false)
for(const view of usedViews){
  await page.setViewportSize({width:FRAMES[view][0],height:FRAMES[view][1]})
  await page.waitForTimeout(160)
  await page.evaluate(([crop,ang])=>{window.humanoit.view.focus(crop,ang,false,'both')},[view,ANGLES[view]??'front'])
  await page.waitForTimeout(160)
  manifest.study.cameras[view]=await readCamera()
  await page.waitForTimeout(60)
}

async function capture(view,size,shape,overlay){
  const scale=SCALE[size]
  const width=FRAMES[view][0]*scale,height=FRAMES[view][1]*scale
  await page.setViewportSize({width,height})
  await page.waitForTimeout(140)
  await restoreCamera(manifest.study.cameras[view])
  const file=tag+'-'+(overlay?'rig-':'')+shape+'-'+view+'-'+size+'.png'
  const dataUrl=await page.evaluate(()=>document.querySelector('.canvas-host canvas').toDataURL('image/png'))
  const buf=Buffer.from(dataUrl.slice(dataUrl.indexOf(',')+1),'base64')
  await writeFile(join(out,file),buf)
  const cam=await readCamera()
  manifest.captures.push({file,shape,overlay:!!overlay,view,size,width,height,bytes:buf.length,sha256:sha256(buf),camera:cam})
  console.log('captured',file,width+'x'+height,buf.length+'b',sha256(buf).slice(0,12))
}

for(const size of sizes){
  if(!SCALE[size])throw Error('unknown size '+size)
  for(const [shape,views] of Object.entries(planSpec.shapes)){
    await setOverlay(false)
    await applyShape(shape)
    for(const view of views)await capture(view,size,shape,false)
  }
  for(const [shape,views] of Object.entries(planSpec.rig)){
    await applyShape(shape)
    await setOverlay(true)
    for(const view of views)await capture(view,size,shape,true)
  }
  await setOverlay(false)
}
await applyShape('neutral')
manifest.errors=errors
await writeFile(join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n')
if(curateDir){
  await mkdir(curateDir,{recursive:true})
  const size=sizes[0]
  const chosen=[]
  for(const key of curateList){
    const overlay=key.startsWith('rig-')
    const rest=overlay?key.slice(4):key
    const index=rest.lastIndexOf('-')
    const shape=rest.slice(0,index),view=rest.slice(index+1)
    const file=tag+'-'+(overlay?'rig-':'')+shape+'-'+view+'-'+size+'.png'
    try{await copyFile(join(out,file),join(curateDir,file));chosen.push(file)}catch{console.warn('curate skip',file)}
  }
  const curatedManifest={...manifest,captures:manifest.captures.filter(entry=>chosen.includes(entry.file)),proofRoot:curateDir,curatedFrom:out}
  await writeFile(join(curateDir,'manifest.json'),JSON.stringify(curatedManifest,null,2)+'\n')
  console.log('curated',chosen.length,'plates to',curateDir)
}
await browser.close()
console.log('manifest',join(out,'manifest.json'))
if(errors.length){console.error('page errors:',errors.slice(0,5));process.exitCode=2}