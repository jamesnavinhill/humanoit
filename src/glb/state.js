// Versioned Local GLB character project state (s.glb): selected character,
// morph values, body proportions/sculpt/blend, face shape/sculpt/transform/blend,
// gaze, hair/clothing visibility and colours, limb shape/pose, embedded and
// authored clip playback, secondary sway and look grades. Pure data shared by
// model defaults, storage.normalizeProject, reset and the engine runtime.
import {
  GLB_BODY_DIALS,GLB_BODY_VOLUME,GLB_BODY_SCULPT,GLB_FACE_SHAPE,GLB_FACE_SCULPT,GLB_FACE_TRANSFORM,GLB_CLIP_TEMPLATES,
} from './controls.js'

const finite=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback
const clamp=(value,min,max)=>Math.min(max,Math.max(min,finite(value)))
const round=(value,places=2)=>Math.round(value*10**places)/10**places
const plain=value=>value!=null&&typeof value==='object'&&!Array.isArray(value)
const hexColor=(value,fallback)=>{
  const text=typeof value==='string'?value.trim().toLowerCase():''
  const match=text.match(/^(?:#|0x)([0-9a-f]{6})$/)
  return match?'#'+match[1]:fallback
}
const zeroMap=list=>Object.fromEntries(list.map(item=>[item.id,0]))
export const GLB_CHARACTER_ID=/^[a-z0-9][a-z0-9._-]{0,63}$/
const MORPH_NAME=/^[A-Za-z0-9_]{1,90}$/
const CLIP_NAME=/^[A-Za-z0-9 ._-]{1,80}$/
const KEY_NAME=/^[A-Za-z0-9_-]{1,60}$/
const MATERIAL_NAME=/^[A-Za-z0-9_ -]{1,60}$/
export const LASH_TINTS=['Black','Brown','Blonde','Auburn']
export const GLB_HAIR_COLORS=[
  {label:'Original',hex:'#ffffff'},
  {label:'Dark brown',hex:'#6b4a3a'},
  {label:'Black',hex:'#2b2b33'},
  {label:'Auburn',hex:'#9c5a48'},
  {label:'Blonde',hex:'#e8cfa8'},
  {label:'Silver',hex:'#d6dbe6'},
  {label:'Pink',hex:'#e59cc8'},
  {label:'Blue',hex:'#86a8e0'},
  {label:'Green',hex:'#8fc9a4'},
]
export const GLB_BROW_COLORS=[
  {label:'Black',hex:'#000000'},
  {label:'Dark brown',hex:'#3a2214'},
  {label:'Auburn',hex:'#6b2f1c'},
  {label:'Blonde',hex:'#8a6a3a'},
]
const clipTemplateIds=new Set(GLB_CLIP_TEMPLATES.map(item=>item.id))
const glbCharacterId=value=>typeof value==='string'&&GLB_CHARACTER_ID.test(value)?value:null

export function defaultGlbState(character=null){
  return {
    version:3,
    character:glbCharacterId(character),
    morphs:{},
    body:{
      dials:zeroMap(GLB_BODY_DIALS),
      volume:zeroMap(GLB_BODY_VOLUME),
      sculpt:zeroMap(GLB_BODY_SCULPT),
      blend:1,
      apply:true,
    },
    face:{
      gaze:{yaw:0,pitch:0},
      expressionChip:'Neutral',
      shape:zeroMap(GLB_FACE_SHAPE),
      sculpt:zeroMap(GLB_FACE_SCULPT),
      transform:zeroMap(GLB_FACE_TRANSFORM),
      features:{teethWhiten:0,lipTint:0,lipColor:'#b64f5b'},
      blend:1,
      apply:true,
    },
    hair:{on:true,parts:{},lashes:true,brows:true,color:'#ffffff',browColor:'#000000',gloss:1},
    clothing:{on:true,garments:{},colors:{}},
    motion:{clip:'',playing:false,speed:1,loop:true,time:0,customClips:[]},
    shape:{hands:1,feet:1},
    pose:{fingers:0,toes:0},
    dynamics:{hairSway:0,clothSway:0},
    meshSculpt:{points:[]},
    voice:{on:true,volume:1,offset:0,loop:false},
    look:{
      skin:{tone:0,warmth:0,saturation:1,gloss:1},
      eye:{hue:0,pupil:1,wetness:0.5,lash:'Black'},
      dye:{color:'#ffffff',strength:0,target:'all',roughness:1},
    },
  }
}

export function cleanMeshSculpt(input){
  const out=[],seen=new Set()
  if(!plain(input)||!Array.isArray(input.points))return {points:out}
  for(const row of input.points){
    if(out.length>=8000||!Array.isArray(row)||row.length!==4)continue
    const index=Math.trunc(Number(row[0]))
    const x=Number(row[1]),y=Number(row[2]),z=Number(row[3])
    if(!Number.isFinite(index)||index<0||index>400000||seen.has(index))continue
    if(![x,y,z].every(Number.isFinite))continue
    const cx=clamp(x,-0.05,0.05),cy=clamp(y,-0.05,0.05),cz=clamp(z,-0.05,0.05)
    if(Math.abs(cx)+Math.abs(cy)+Math.abs(cz)<1e-5)continue
    seen.add(index)
    out.push([index,round(cx,5),round(cy,5),round(cz,5)])
  }
  return {points:out}
}

function cleanSpecMap(input,specs){
  const out={}
  const source=plain(input)?input:{}
  for(const spec of specs)out[spec.id]=round(clamp(source[spec.id],spec.min,spec.max),2)
  return out
}

export function normalizeGlbState(input,forcedCharacter){
  const requested=forcedCharacter??input?.character
  const s=defaultGlbState(typeof requested==='string'?requested:null)
  if(!plain(input))return s
  if(plain(input.morphs)){
    let count=0
    for(const [name,value] of Object.entries(input.morphs)){
      if(typeof name!=='string'||!MORPH_NAME.test(name))continue
      const number=Number(value)
      if(!Number.isFinite(number))continue
      const rounded=Math.round(clamp(number,-3,3)*1000)/1000
      if(Math.abs(rounded)>0.0005){s.morphs[name]=rounded;if(++count>=512)break}
    }
  }
  const body=plain(input.body)?input.body:{}
  s.body={
    dials:cleanSpecMap(body.dials,GLB_BODY_DIALS),
    volume:cleanSpecMap(body.volume,GLB_BODY_VOLUME),
    sculpt:cleanSpecMap(body.sculpt,GLB_BODY_SCULPT),
    blend:round(clamp(finite(body.blend,1),0,1),2),
    apply:body.apply!==false,
  }
  const face=plain(input.face)?input.face:{}
  const gaze=plain(face.gaze)?face.gaze:{}
  const chip=face.expressionChip
  s.face={
    gaze:{
      yaw:Math.round(clamp(gaze.yaw,-35,35)*10)/10,
      pitch:Math.round(clamp(gaze.pitch,-30,30)*10)/10,
    },
    expressionChip:typeof chip==='string'&&/^[A-Za-z_]{1,24}$/.test(chip)?chip:'Neutral',
    shape:cleanSpecMap(face.shape,GLB_FACE_SHAPE),
    sculpt:cleanSpecMap(face.sculpt,GLB_FACE_SCULPT),
    transform:{
      yaw:round(clamp(face.transform?.yaw,-60,60),0),
      pitch:round(clamp(face.transform?.pitch,-35,35),0),
      roll:round(clamp(face.transform?.roll,-35,35),0),
      shiftX:round(clamp(face.transform?.shiftX,-0.08,0.08),3),
      shiftY:round(clamp(face.transform?.shiftY,-0.08,0.08),3),
    },
    features:{
      teethWhiten:round(clamp(face.features?.teethWhiten,0,1),2),
      lipTint:round(clamp(face.features?.lipTint,0,1),2),
      lipColor:hexColor(face.features?.lipColor,'#b64f5b'),
    },
    blend:round(clamp(finite(face.blend,1),0,1),2),
    apply:face.apply!==false,
  }
  const hair=plain(input.hair)?input.hair:{}
  if(typeof hair.on==='boolean')s.hair.on=hair.on
  if(plain(hair.parts)){
    let count=0
    for(const [name,value] of Object.entries(hair.parts)){
      if(typeof name!=='string'||!KEY_NAME.test(name)||typeof value!=='boolean')continue
      s.hair.parts[name]=value
      if(++count>=24)break
    }
  }
  if(typeof hair.lashes==='boolean')s.hair.lashes=hair.lashes
  if(typeof hair.brows==='boolean')s.hair.brows=hair.brows
  s.hair.color=hexColor(hair.color,'#ffffff')
  s.hair.browColor=hexColor(hair.browColor,'#000000')
  s.hair.gloss=round(clamp(finite(hair.gloss,1),0.3,2),2)
  const clothing=plain(input.clothing)?input.clothing:{}
  if(typeof clothing.on==='boolean')s.clothing.on=clothing.on
  if(plain(clothing.garments)){
    let count=0
    for(const [name,value] of Object.entries(clothing.garments)){
      if(typeof name!=='string'||!KEY_NAME.test(name)||typeof value!=='boolean')continue
      s.clothing.garments[name]=value
      if(++count>=32)break
    }
  }
  if(plain(clothing.colors)){
    let count=0
    for(const [name,value] of Object.entries(clothing.colors)){
      if(typeof name!=='string'||!MATERIAL_NAME.test(name))continue
      const color=hexColor(value,null)
      if(!color)continue
      s.clothing.colors[name]=color
      if(++count>=32)break
    }
  }
  const motion=plain(input.motion)?input.motion:{}
  if(typeof motion.clip==='string'&&CLIP_NAME.test(motion.clip))s.motion.clip=motion.clip
  if(typeof motion.playing==='boolean')s.motion.playing=motion.playing
  s.motion.speed=round(clamp(finite(motion.speed,1),0.25,2.5),2)
  if(typeof motion.loop==='boolean')s.motion.loop=motion.loop
  s.motion.time=round(clamp(motion.time,0,600),3)
  if(Array.isArray(motion.customClips)){
    const seen=new Set()
    for(const item of motion.customClips){
      if(s.motion.customClips.length>=8)break
      if(!plain(item))continue
      const name=typeof item.name==='string'?item.name.trim().slice(0,60):''
      if(!name||!CLIP_NAME.test(name)||seen.has(name.toLowerCase()))continue
      if(!clipTemplateIds.has(item.template))continue
      seen.add(name.toLowerCase())
      s.motion.customClips.push({
        name,
        template:item.template,
        duration:round(clamp(finite(item.duration,2),1,12),1),
        amplitude:round(clamp(finite(item.amplitude,0.5),0.05,1),2),
        loop:item.loop!==false,
      })
    }
  }
  const shape=plain(input.shape)?input.shape:{}
  s.shape={
    hands:round(clamp(finite(shape.hands,1),0.5,1.5),2),
    feet:round(clamp(finite(shape.feet,1),0.5,1.5),2),
  }
  const pose=plain(input.pose)?input.pose:{}
  s.pose={
    fingers:round(clamp(pose.fingers,0,1),2),
    toes:round(clamp(pose.toes,0,1),2),
  }
  const dynamics=plain(input.dynamics)?input.dynamics:{}
  s.dynamics={
    hairSway:round(clamp(dynamics.hairSway,0,1),2),
    clothSway:round(clamp(dynamics.clothSway,0,1),2),
  }
  s.meshSculpt=cleanMeshSculpt(input.meshSculpt)
  const voice=plain(input.voice)?input.voice:{}
  s.voice={
    on:voice.on!==false,
    volume:round(clamp(finite(voice.volume,1),0,1),2),
    offset:round(clamp(voice.offset,0,600),2),
    loop:voice.loop===true,
  }
  const look=plain(input.look)?input.look:{}
  const skin=plain(look.skin)?look.skin:{}
  s.look.skin={
    tone:round(clamp(skin.tone,-0.4,0.5),2),
    warmth:round(clamp(skin.warmth,-0.2,0.25),2),
    saturation:round(clamp(finite(skin.saturation,1),0.5,1.5),2),
    gloss:round(clamp(finite(skin.gloss,1),0.5,1.6),2),
  }
  const eye=plain(look.eye)?look.eye:{}
  s.look.eye={
    hue:Math.round(clamp(eye.hue,-180,180)/5)*5,
    pupil:Math.round(clamp(finite(eye.pupil,1),1,2)*20)/20,
    wetness:Math.round(clamp(finite(eye.wetness,0.5),0,1)*20)/20,
    lash:LASH_TINTS.includes(eye.lash)?eye.lash:'Black',
  }
  const dye=plain(look.dye)?look.dye:{}
  s.look.dye={
    color:hexColor(dye.color,'#ffffff'),
    strength:round(clamp(dye.strength,0,1),2),
    target:typeof dye.target==='string'&&dye.target.length<40&&/^[A-Za-z0-9 -]+$/.test(dye.target)?dye.target:'all',
    roughness:round(clamp(finite(dye.roughness,1),0.45,1.4),2),
  }
  return s
}

export function resetGlbPart(current,base,tab,sub){
  const s=structuredClone(current),b=structuredClone(base)
  if(!s.glb||!b.glb)return s
  if(tab==='Body'){
    s.glb.body=structuredClone(b.glb.body)
  }else if(tab==='Face'){
    for(const name of Object.keys(s.glb.morphs)){
      if(name in (b.glb.morphs||{}))s.glb.morphs[name]=b.glb.morphs[name]
      else delete s.glb.morphs[name]
    }
    s.glb.face=structuredClone(b.glb.face)
    s.glb.meshSculpt={points:[]}
  }else if(tab==='Eyes'){
    s.glb.face.gaze=structuredClone(b.glb.face.gaze)
    s.glb.look.eye=structuredClone(b.glb.look.eye)
  }else if(tab==='Hair'){
    s.glb.hair=structuredClone(b.glb.hair)
  }else if(tab==='Hands'){
    s.glb.shape.hands=b.glb.shape.hands
    s.glb.pose.fingers=b.glb.pose.fingers
  }else if(tab==='Feet'){
    s.glb.shape.feet=b.glb.shape.feet
    s.glb.pose.toes=b.glb.pose.toes
  }else if(tab==='Dynamics'){
    s.glb.dynamics=structuredClone(b.glb.dynamics)
  }else if(tab==='Clothing'){
    s.glb.clothing=structuredClone(b.glb.clothing)
    s.glb.look.dye=structuredClone(b.glb.look.dye)
  }else if(tab==='Style'){
    if(sub==='Scene'){
      for(const key of ['light','shade','floor'])if(key in b.look)s.look[key]=b.look[key]
    }else s.glb.look.skin=structuredClone(b.glb.look.skin)
  }else if(tab==='Pose'||tab==='Animation'){
    s.glb.motion={...structuredClone(b.glb.motion),playing:false,time:0}
    s.glb.voice={...structuredClone(b.glb.voice),on:s.glb.voice?.on!==false}
  }
  return s
}
