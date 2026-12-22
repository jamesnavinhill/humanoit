// Versioned DAZ Studio bridge project state (s.daz): selected bridged
// character, exported morph values, extended native-parity controls and skin grade.
import {dazMorphInfo,DAZ_FACE_SHAPE,DAZ_FACE_SCULPT,DAZ_FACE_TRANSFORM,DAZ_CLIP_TEMPLATES} from './controls.js'
import {cleanMeshSculpt} from '../glb/state.js'

const finite=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback
const clamp=(value,min,max)=>Math.min(max,Math.max(min,finite(value)))
const round=(value,places=2)=>Math.round(finite(value)*10**places)/10**places
const plain=value=>value!=null&&typeof value==='object'&&!Array.isArray(value)
export const DAZ_CHARACTER_ID=/^[a-z0-9][a-z0-9._-]{0,63}$/
const MORPH_NAME=/^(body_bs|head_bs|head_cbs|facs_bs|BaseFeminine_|BaseMasculine_)[A-Za-z0-9_-]*$/
const dazCharacterId=value=>typeof value==='string'&&DAZ_CHARACTER_ID.test(value)?value:null
const hex=(value,fallback)=>/^#[0-9a-f]{6}$/i.test(String(value||''))?String(value).toLowerCase():fallback
const zeroSpecs=specs=>Object.fromEntries(specs.map(spec=>[spec.id,0]))
const cleanSpecs=(input,specs)=>{
  const out=zeroSpecs(specs)
  if(!plain(input))return out
  for(const spec of specs){
    const v=Number(input[spec.id])
    if(Number.isFinite(v))out[spec.id]=round(clamp(v,spec.min,spec.max),2)
  }
  return out
}

export function defaultDazState(character=null){
  return {
    version:2,
    character:dazCharacterId(character),
    morphs:{},
    bodyBlend:1,
    face:{gaze:{yaw:0,pitch:0},transform:{yaw:0,pitch:0,roll:0,shiftX:0,shiftY:0},
      shape:zeroSpecs(DAZ_FACE_SHAPE),sculpt:zeroSpecs(DAZ_FACE_SCULPT),blend:1,apply:true,
      features:{teethWhiten:0,lipTint:0}},
    look:{skin:{tone:0,warmth:0,saturation:1,gloss:1},eye:{hue:0,pupil:1,wetness:0.5,lash:'#000000'}},
    hair:{brows:true,lashes:true,color:'#2a160c'},
    hands:{scale:1,pose:0,spread:0},feet:{scale:1,pose:0,spread:0},
    clothing:{on:true},
    dynamics:{hairSway:0,clothSway:0},
    motion:{clip:'',playing:false,speed:1,loop:true,time:0,customClips:[]},
    meshSculpt:{points:[]},
    voice:{on:true,volume:1,offset:0,loop:false},
  }
}

export function normalizeDazState(input,forcedCharacter){
  const requested=forcedCharacter??input?.character
  const s=defaultDazState(typeof requested==='string'?requested:null)
  if(!plain(input))return s
  if(plain(input.morphs))for(const [name,value] of Object.entries(input.morphs)){
    if(typeof name!=='string'||name.length>90||!MORPH_NAME.test(name))continue
    const number=Number(value)
    if(!Number.isFinite(number))continue
    const rounded=Math.round(clamp(number,0,1)*1000)/1000
    if(rounded>0.0005)s.morphs[name]=rounded
  }
  s.bodyBlend=round(clamp(finite(input.bodyBlend,1),0,1),2)
  const face=plain(input.face)?input.face:{}
  const gaze=plain(face.gaze)?face.gaze:{}
  s.face.gaze={yaw:Math.round(clamp(gaze.yaw,-35,35)),pitch:Math.round(clamp(gaze.pitch,-30,30))}
  const tf=plain(face.transform)?face.transform:{}
  s.face.transform={
    yaw:round(clamp(tf.yaw,-60,60),1),pitch:round(clamp(tf.pitch,-35,35),1),roll:round(clamp(tf.roll,-35,35),1),
    shiftX:round(clamp(tf.shiftX,-0.08,0.08),3),shiftY:round(clamp(tf.shiftY,-0.08,0.08),3),
  }
  s.face.shape=cleanSpecs(face.shape,DAZ_FACE_SHAPE)
  s.face.sculpt=cleanSpecs(face.sculpt,DAZ_FACE_SCULPT)
  s.face.blend=round(clamp(finite(face.blend,1),0,1),2)
  s.face.apply=face.apply!==false
  const feat=plain(face.features)?face.features:{}
  s.face.features={teethWhiten:round(clamp(feat.teethWhiten,0,1),2),lipTint:round(clamp(feat.lipTint,0,1),2)}
  const skin=plain(input.look?.skin)?input.look.skin:{}
  s.look.skin={
    tone:Math.round(clamp(skin.tone,-0.4,0.5)*100)/100,
    warmth:Math.round(clamp(skin.warmth,-0.2,0.25)*100)/100,
    saturation:Math.round(clamp(finite(skin.saturation,1),0.5,1.5)*100)/100,
    gloss:Math.round(clamp(finite(skin.gloss,1),0.5,1.6)*100)/100,
  }
  const eye=plain(input.look?.eye)?input.look.eye:{}
  s.look.eye={
    hue:Math.round(clamp(eye.hue,-180,180)/5)*5,
    pupil:Math.round(clamp(finite(eye.pupil,1),1,2)*20)/20,
    wetness:Math.round(clamp(finite(eye.wetness,0.5),0,1)*20)/20,
    lash:hex(eye.lash,'#000000'),
  }
  const hair=plain(input.hair)?input.hair:{}
  s.hair={brows:hair.brows!==false,lashes:hair.lashes!==false,color:hex(hair.color,'#2a160c')}
  for(const part of ['hands','feet']){
    const f=plain(input[part])?input[part]:{}
    s[part]={scale:round(clamp(finite(f.scale,1),0.5,1.5),2),pose:round(clamp(finite(f.pose,0),0,1),2),spread:round(clamp(finite(f.spread,0),-0.5,1),2)}
  }
  s.clothing={on:plain(input.clothing)?input.clothing.on!==false:true}
  const dyn=plain(input.dynamics)?input.dynamics:{}
  s.dynamics={hairSway:round(clamp(dyn.hairSway,0,1),2),clothSway:round(clamp(dyn.clothSway,0,1),2)}
  const motion=plain(input.motion)?input.motion:{}
  const templates=new Set(DAZ_CLIP_TEMPLATES.map(item=>item[0]))
  if(Array.isArray(motion.customClips)){
    const seen=new Set()
    for(const item of motion.customClips){
      if(s.motion.customClips.length>=8||!plain(item))break
      const name=typeof item.name==='string'?item.name.trim().slice(0,60):''
      if(!name||!/^[A-Za-z0-9 ._-]{1,80}$/.test(name)||seen.has(name.toLowerCase())||!templates.has(item.template))continue
      seen.add(name.toLowerCase())
      s.motion.customClips.push({name,template:item.template,duration:Math.round(clamp(finite(item.duration,2),1,12)*10)/10,
        amplitude:Math.round(clamp(finite(item.amplitude,0.5),0.05,1)*100)/100,loop:item.loop!==false})
    }
  }
  const customNames=s.motion.customClips.map(item=>item.name)
  if(typeof motion.clip==='string'&&/^[A-Za-z0-9 ]+$/.test(motion.clip)){
    const canon=DAZ_CLIP_TEMPLATES.find(t=>t[0]===motion.clip.toLowerCase())?.[0]
    if(canon)s.motion.clip=canon
    else if(customNames.includes(motion.clip))s.motion.clip=motion.clip
  }
  s.motion.playing=motion.playing===true
  s.motion.speed=round(clamp(finite(motion.speed,1),0.5,1.5),2)
  s.motion.loop=motion.loop!==false
  s.motion.time=round(clamp(finite(motion.time,0),0,600),2)
  s.meshSculpt=cleanMeshSculpt(input.meshSculpt)
  const voice=plain(input.voice)?input.voice:{}
  s.voice={on:voice.on!==false,volume:round(clamp(finite(voice.volume,1),0,1),2),offset:round(clamp(finite(voice.offset,0),0,600),2),loop:voice.loop===true}
  return s
}

export function resetDazPart(current,base,tab){
  const s=structuredClone(current),b=structuredClone(base)
  if(!s.daz||!b.daz)return s
  const reset=(key)=>s.daz[key]=structuredClone(b.daz[key])
  if(tab==='Body'||tab==='Face'){
    const face=tab==='Face'
    for(const name of Object.keys(s.daz.morphs)){
      if((dazMorphInfo(name).group==='Expression')!==face)continue
      if(name in (b.daz.morphs||{}))s.daz.morphs[name]=b.daz.morphs[name]
      else delete s.daz.morphs[name]
    }
    s.daz.meshSculpt={points:[]}
    if(face){reset('face')}else{reset('bodyBlend')}
  }else if(tab==='Eyes'){reset('face');s.daz.face.shape=structuredClone(s.daz.face.shape);s.daz.look.eye=structuredClone(b.daz.look.eye)}
  else if(tab==='Hair')reset('hair')
  else if(tab==='Hands')reset('hands')
  else if(tab==='Feet')reset('feet')
  else if(tab==='Style')reset('look')
  else if(tab==='Clothing')reset('clothing')
  else if(tab==='Dynamics')reset('dynamics')
  else if(tab==='Pose'||tab==='Animation'){
    s.daz.motion.clip=b.daz.motion.clip;s.daz.motion.playing=false;s.daz.motion.speed=1;s.daz.motion.loop=true;s.daz.motion.time=0
    if(tab==='Animation')s.daz.motion.customClips=[]
  }
  return s
}
