// Versioned Local GLB character project state (s.glb): selected character,
// morph values, face gaze, hair/clothing visibility and colours, shape size
// multipliers, embedded clip playback and look grades. Pure data shared by
// model defaults, storage.normalizeProject and the engine runtime.
const finite=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback
const clamp=(value,min,max)=>Math.min(max,Math.max(min,finite(value)))
const plain=value=>value!=null&&typeof value==='object'&&!Array.isArray(value)
const hexColor=(value,fallback)=>{
  const text=typeof value==='string'?value.trim().toLowerCase():''
  const match=text.match(/^(?:#|0x)([0-9a-f]{6})$/)
  return match?'#'+match[1]:fallback
}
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
const glbCharacterId=value=>typeof value==='string'&&GLB_CHARACTER_ID.test(value)?value:null

export function defaultGlbState(character=null){
  return {
    version:2,
    character:glbCharacterId(character),
    morphs:{},
    face:{gaze:{yaw:0,pitch:0},expressionChip:'Neutral'},
    hair:{on:true,parts:{},lashes:true,brows:true,color:'#ffffff',browColor:'#000000',gloss:1},
    clothing:{on:true,garments:{},colors:{}},
    motion:{clip:'',playing:false,speed:1,loop:true,time:0},
    shape:{hands:1,feet:1},
    pose:{fingers:0,toes:0},
    dynamics:{hairSway:0,clothSway:0},
    look:{
      skin:{tone:0,warmth:0,saturation:1,gloss:1},
      eye:{hue:0,pupil:1,wetness:0.5,lash:'Black'},
      dye:{color:'#ffffff',strength:0,target:'all',roughness:1},
    },
  }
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
  const gaze=plain(input.face?.gaze)?input.face.gaze:{}
  s.face.gaze={
    yaw:Math.round(clamp(gaze.yaw,-35,35)*10)/10,
    pitch:Math.round(clamp(gaze.pitch,-30,30)*10)/10,
  }
  const chip=input.face?.expressionChip
  s.face.expressionChip=typeof chip==='string'&&/^[A-Za-z_]{1,24}$/.test(chip)?chip:'Neutral'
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
  s.hair.gloss=Math.round(clamp(finite(hair.gloss,1),0.3,2)*100)/100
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
  s.motion.speed=Math.round(clamp(finite(motion.speed,1),0.25,2.5)*100)/100
  if(typeof motion.loop==='boolean')s.motion.loop=motion.loop
  s.motion.time=Math.round(clamp(motion.time,0,600)*1000)/1000
  const shape=plain(input.shape)?input.shape:{}
  s.shape={
    hands:Math.round(clamp(finite(shape.hands,1),0.5,1.5)*100)/100,
    feet:Math.round(clamp(finite(shape.feet,1),0.5,1.5)*100)/100,
  }
  const pose=plain(input.pose)?input.pose:{}
  s.pose={
    fingers:Math.round(clamp(pose.fingers,0,1)*100)/100,
    toes:Math.round(clamp(pose.toes,0,1)*100)/100,
  }
  const dynamics=plain(input.dynamics)?input.dynamics:{}
  s.dynamics={
    hairSway:Math.round(clamp(dynamics.hairSway,0,1)*100)/100,
    clothSway:Math.round(clamp(dynamics.clothSway,0,1)*100)/100,
  }
  const look=plain(input.look)?input.look:{}
  const skin=plain(look.skin)?look.skin:{}
  s.look.skin={
    tone:Math.round(clamp(skin.tone,-0.4,0.5)*100)/100,
    warmth:Math.round(clamp(skin.warmth,-0.2,0.25)*100)/100,
    saturation:Math.round(clamp(finite(skin.saturation,1),0.5,1.5)*100)/100,
    gloss:Math.round(clamp(finite(skin.gloss,1),0.5,1.6)*100)/100,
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
    strength:Math.round(clamp(dye.strength,0,1)*100)/100,
    target:typeof dye.target==='string'&&dye.target.length<40&&/^[A-Za-z0-9 -]+$/.test(dye.target)?dye.target:'all',
    roughness:Math.round(clamp(finite(dye.roughness,1),0.45,1.4)*100)/100,
  }
  return s
}

export function resetGlbPart(current,base,tab,sub){
  const s=structuredClone(current),b=structuredClone(base)
  if(!s.glb||!b.glb)return s
  if(tab==='Body'||tab==='Face'){
    for(const name of Object.keys(s.glb.morphs)){
      if(name in (b.glb.morphs||{}))s.glb.morphs[name]=b.glb.morphs[name]
      else delete s.glb.morphs[name]
    }
    if(tab==='Face')s.glb.face.expressionChip=b.glb.face.expressionChip
  }else if(tab==='Eyes'){
    s.glb.face.gaze=b.glb.face.gaze
    s.glb.look.eye=b.glb.look.eye
  }else if(tab==='Hair'){
    s.glb.hair=b.glb.hair
  }else if(tab==='Hands'){
    s.glb.shape.hands=b.glb.shape.hands
    s.glb.pose.fingers=b.glb.pose.fingers
  }else if(tab==='Feet'){
    s.glb.shape.feet=b.glb.shape.feet
    s.glb.pose.toes=b.glb.pose.toes
  }else if(tab==='Dynamics'){
    s.glb.dynamics=b.glb.dynamics
  }else if(tab==='Clothing'){
    s.glb.clothing=b.glb.clothing
    s.glb.look.dye=b.glb.look.dye
  }else if(tab==='Style'){
    if(sub==='Scene'){
      for(const key of ['light','shade','floor'])if(key in b.look)s.look[key]=b.look[key]
    }else s.glb.look.skin=b.glb.look.skin
  }else if(tab==='Pose'||tab==='Animation'){
    s.glb.motion={...b.glb.motion,playing:false,time:0}
  }
  return s
}
