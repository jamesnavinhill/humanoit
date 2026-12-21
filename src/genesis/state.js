// Versioned Genesis 9 project state (s.genesis): defaults per character,
// normalization and validation. Pure data, shared by the model defaults,
// storage.normalizeProject and the engine runtime.
import {
  GENESIS_ORDER, GENESIS_CLIPS, GAZE_LIMITS, G9_EXPRESSIONS, HAIR_STYLES,
  CLOTHING_COLORS, BODY_MORPHS, BODY_KEYS, GENESIS_CLIP_TEMPLATES, characterConfig,
} from './controls.js'

const finite=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback
const clamp=(value,min,max)=>Math.min(max,Math.max(min,finite(value)))
const plain=value=>value!=null&&typeof value==='object'&&!Array.isArray(value)
const hexColor=(value,fallback)=>{
  const text=typeof value==='string'?value.trim().toLowerCase():''
  const match=text.match(/^(?:#|0x)([0-9a-f]{6})$/)
  return match?'#'+match[1]:fallback
}
export const genesisCharacterId=value=>GENESIS_ORDER.includes(value)?value:
  (typeof value==='string'&&GENESIS_ORDER.includes(value.toLowerCase())?value.toLowerCase():null)
export const LASH_TINTS=['Black','Brown','Blonde','Auburn']

export function defaultGenesisState(character='river'){
  const cfg=characterConfig(genesisCharacterId(character)||'river')
  return {
    version:1,
    character:cfg.key,
    body:Object.fromEntries(BODY_MORPHS.map(item=>[item.key,0])),
    face:{identity:{},expression:{},tongue:{},expressionChip:'Neutral',gaze:{yaw:0,pitch:0}},
    eyes:cfg.defaultEye,
    hair:{style:cfg.defaultHair,on:true,color:'#2a160c'},
    clothing:{
      on:true,color:'White',
      accessories:Object.fromEntries(['Necklace','Earrings',...cfg.clothingExtras].map(name=>[name,true])),
    },
    motion:{clip:'Idle',speed:1,playing:false,customClips:[]},
    look:{
      skin:{tone:0,warmth:0,saturation:1,gloss:1},
      eye:{hue:0,pupil:1,wetness:0.5,lash:'Black'},
      dye:{color:'#ffffff',strength:0,target:'all',roughness:1},
      hair:{sway:0,length:1,thickness:1},
    },
  }
}

function cleanMorphMap(input,prefix,ranges,reject=null){
  const out={}
  if(!plain(input))return out
  for(const [name,value] of Object.entries(input)){
    if(typeof name!=='string'||!name.startsWith(prefix)||name.length>80||(reject&&name.startsWith(reject)))continue
    const number=Number(value)
    if(Number.isFinite(number)&&Math.abs(number)<100&&Math.abs(number)>1e-6)out[name]=Math.round(clamp(number,ranges[0],ranges[1])*1000)/1000
  }
  return out
}

export function normalizeGenesisState(input,forcedCharacter){
  const requested=genesisCharacterId(forcedCharacter)||genesisCharacterId(input?.character)||'river'
  const cfg=characterConfig(requested)
  const s=defaultGenesisState(requested)
  if(!plain(input))return s
  if(plain(input.body))for(const key of BODY_KEYS){
    const spec=BODY_MORPHS.find(item=>item.key===key)
    const value=Number(input.body[key])
    if(Number.isFinite(value)&&Math.abs(value)>1e-6)s.body[key]=Number((Math.round(clamp(value,spec.min,spec.max)/spec.step)*spec.step).toFixed(4))
  }
  const face=plain(input.face)?input.face:{}
  s.face.identity=cleanMorphMap(face.identity,'GNM_Identity_',[-3,3])
  s.face.expression=cleanMorphMap(face.expression,'GNM_',[-3,3])
  for(const name of Object.keys(s.face.expression))if(name.startsWith('GNM_Identity_')||name.startsWith('GNM_tongue_'))delete s.face.expression[name]
  s.face.tongue={}
  if(plain(face.tongue))for(const [name,value] of Object.entries(face.tongue)){
    if(typeof name!=='string'||!name.startsWith('GNM_tongue_')||name.length>80)continue
    const number=Number(value)
    if(Number.isFinite(number)&&Math.abs(number)<100&&Math.abs(number)>1e-6)s.face.tongue[name]=Math.round(clamp(number,0,1.5)*1000)/1000
  }
  s.face.expressionChip=G9_EXPRESSIONS.includes(face.expressionChip)?face.expressionChip:'Neutral'
  if(plain(face.gaze))s.face.gaze={yaw:clamp(face.gaze.yaw,-GAZE_LIMITS.yaw,GAZE_LIMITS.yaw),pitch:clamp(face.gaze.pitch,-GAZE_LIMITS.pitch,GAZE_LIMITS.pitch)}
  if(cfg.eyes.some(item=>item.label===input.eyes))s.eyes=input.eyes
  const hair=plain(input.hair)?input.hair:{}
  if(HAIR_STYLES.includes(hair.style))s.hair.style=hair.style
  if(typeof hair.on==='boolean')s.hair.on=hair.on
  s.hair.color=hexColor(hair.color,s.hair.color)
  const clothing=plain(input.clothing)?input.clothing:{}
  if(typeof clothing.on==='boolean')s.clothing.on=clothing.on
  if(CLOTHING_COLORS.includes(clothing.color))s.clothing.color=clothing.color
  if(plain(clothing.accessories))for(const name of Object.keys(s.clothing.accessories)){
    if(typeof clothing.accessories[name]==='boolean')s.clothing.accessories[name]=clothing.accessories[name]
  }
  const motion=plain(input.motion)?input.motion:{}
  if(Array.isArray(motion.customClips)){
    const seen=new Set(),templates=new Set(GENESIS_CLIP_TEMPLATES.map(item=>item.id))
    for(const item of motion.customClips){
      if(s.motion.customClips.length>=8||!plain(item))break
      const name=typeof item.name==='string'?item.name.trim().slice(0,60):''
      if(!name||!/^[A-Za-z0-9 ._-]{1,80}$/.test(name)||seen.has(name.toLowerCase())||!templates.has(item.template))continue
      seen.add(name.toLowerCase())
      s.motion.customClips.push({
        name,template:item.template,
        duration:Math.round(clamp(finite(item.duration,2),1,12)*10)/10,
        amplitude:Math.round(clamp(finite(item.amplitude,0.5),0.05,1)*100)/100,
        loop:item.loop!==false,
      })
    }
  }
  const named=GENESIS_CLIPS.includes(motion.clip)||s.motion.customClips.some(item=>item.name===motion.clip)
  if(named)s.motion.clip=motion.clip
  s.motion.speed=Math.round(clamp(finite(motion.speed,1),0.5,1.5)*100)/100
  if(typeof motion.playing==='boolean')s.motion.playing=motion.playing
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
  const hairLook=plain(look.hair)?look.hair:{}
  s.look.hair={
    sway:Math.round(clamp(hairLook.sway,0,0.08)*1000)/1000,
    length:Math.round(clamp(finite(hairLook.length,1),0.35,1)*100)/100,
    thickness:Math.round(clamp(finite(hairLook.thickness,1),0.5,1.6)*100)/100,
  }
  return s
}

export function resetGenesisPart(current,base,tab){
  const s=structuredClone(current),b=structuredClone(base)
  if(!s.genesis||!b.genesis)return s
  if(tab==='Body')s.genesis.body=b.genesis.body
  else if(tab==='Face'){
    s.genesis.face.identity=b.genesis.face.identity
    s.genesis.face.expression=b.genesis.face.expression
    s.genesis.face.tongue=b.genesis.face.tongue
    s.genesis.face.expressionChip=b.genesis.face.expressionChip
  }else if(tab==='Eyes'){
    s.genesis.eyes=b.genesis.eyes
    s.genesis.face.gaze=b.genesis.face.gaze
    s.genesis.look.eye=b.genesis.look.eye
  }else if(tab==='Hair'){s.genesis.hair=b.genesis.hair;s.genesis.look.hair=b.genesis.look.hair}
  else if(tab==='Clothing'){s.genesis.clothing=b.genesis.clothing;s.genesis.look.dye=b.genesis.look.dye}
  else if(tab==='Style')s.genesis.look.skin=b.genesis.look.skin
  else if(tab==='Pose')s.genesis.motion={...structuredClone(b.genesis.motion),customClips:structuredClone(s.genesis.motion.customClips||[]),playing:false}
  return s
}