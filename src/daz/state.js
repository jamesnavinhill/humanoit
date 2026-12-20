// Versioned DAZ Studio bridge project state (s.daz): selected bridged
// character, exported morph values and skin grade. Pure data shared by the
// model defaults, storage.normalizeProject and the engine runtime.
import {dazMorphInfo} from './controls.js'

const finite=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback
const clamp=(value,min,max)=>Math.min(max,Math.max(min,finite(value)))
const plain=value=>value!=null&&typeof value==='object'&&!Array.isArray(value)
export const DAZ_CHARACTER_ID=/^[a-z0-9][a-z0-9._-]{0,63}$/
const MORPH_NAME=/^(body_bs|head_bs|head_cbs|facs_bs|BaseFeminine_|BaseMasculine_)[A-Za-z0-9_-]*$/
const dazCharacterId=value=>typeof value==='string'&&DAZ_CHARACTER_ID.test(value)?value:null

export function defaultDazState(character=null){
  return {
    version:1,
    character:dazCharacterId(character),
    morphs:{},
    look:{skin:{tone:0,warmth:0,saturation:1,gloss:1}},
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
  const skin=plain(input.look?.skin)?input.look.skin:{}
  s.look.skin={
    tone:Math.round(clamp(skin.tone,-0.4,0.5)*100)/100,
    warmth:Math.round(clamp(skin.warmth,-0.2,0.25)*100)/100,
    saturation:Math.round(clamp(finite(skin.saturation,1),0.5,1.5)*100)/100,
    gloss:Math.round(clamp(finite(skin.gloss,1),0.5,1.6)*100)/100,
  }
  return s
}

export function resetDazPart(current,base,tab){
  const s=structuredClone(current),b=structuredClone(base)
  if(!s.daz||!b.daz)return s
  if(tab==='Body'||tab==='Face'){
    const face=tab==='Face'
    for(const name of Object.keys(s.daz.morphs)){
      if((dazMorphInfo(name).group==='Expression')!==face)continue
      if(name in (b.daz.morphs||{}))s.daz.morphs[name]=b.daz.morphs[name]
      else delete s.daz.morphs[name]
    }
  }else if(tab==='Style'){
    s.daz.look.skin=b.daz.look.skin
  }
  return s
}
