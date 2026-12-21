// Versioned Local GLB character project state (s.glb): selected character,
// morph values, embedded clip playback and skin grade. Pure data shared by
// model defaults, storage.normalizeProject and the engine runtime.
const finite=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback
const clamp=(value,min,max)=>Math.min(max,Math.max(min,finite(value)))
const plain=value=>value!=null&&typeof value==='object'&&!Array.isArray(value)
export const GLB_CHARACTER_ID=/^[a-z0-9][a-z0-9._-]{0,63}$/
const MORPH_NAME=/^[A-Za-z0-9_]{1,90}$/
const CLIP_NAME=/^[A-Za-z0-9 ._-]{1,80}$/
const glbCharacterId=value=>typeof value==='string'&&GLB_CHARACTER_ID.test(value)?value:null

export function defaultGlbState(character=null){
  return {
    version:1,
    character:glbCharacterId(character),
    morphs:{},
    motion:{clip:'',playing:false},
    look:{skin:{tone:0,warmth:0,saturation:1,gloss:1}},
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
  const motion=plain(input.motion)?input.motion:{}
  if(typeof motion.clip==='string'&&CLIP_NAME.test(motion.clip))s.motion.clip=motion.clip
  if(typeof motion.playing==='boolean')s.motion.playing=motion.playing
  const skin=plain(input.look?.skin)?input.look.skin:{}
  s.look.skin={
    tone:Math.round(clamp(skin.tone,-0.4,0.5)*100)/100,
    warmth:Math.round(clamp(skin.warmth,-0.2,0.25)*100)/100,
    saturation:Math.round(clamp(finite(skin.saturation,1),0.5,1.5)*100)/100,
    gloss:Math.round(clamp(finite(skin.gloss,1),0.5,1.6)*100)/100,
  }
  return s
}

export function resetGlbPart(current,base,tab){
  const s=structuredClone(current),b=structuredClone(base)
  if(!s.glb||!b.glb)return s
  if(tab==='Body'||tab==='Face'){
    for(const name of Object.keys(s.glb.morphs)){
      if(name in (b.glb.morphs||{}))s.glb.morphs[name]=b.glb.morphs[name]
      else delete s.glb.morphs[name]
    }
  }else if(tab==='Pose'){
    s.glb.motion={...b.glb.motion,playing:false}
  }else if(tab==='Style'){
    s.glb.look.skin=b.glb.look.skin
  }
  return s
}
