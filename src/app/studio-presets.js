import {builtInBodies} from '../content/body-presets.js'
import {GENESIS_ORDER,GENESIS_NAMES} from '../genesis/controls.js'
import {dazIds,dazName} from '../daz/library.js'
import {glbIds,glbName} from '../glb/library.js'
// Keep the saved ID stable. The launcher reads this without loading either rig.
export const names=Object.freeze({...Object.fromEntries(builtInBodies.map(({id,name})=>[id,name])),...GENESIS_NAMES})
export const order=Object.freeze(builtInBodies.map(({id})=>id))
export const bodyPreset=id=>builtInBodies.find(p=>p.id===id)
export const presetLabel=id=>names[id]||dazName(id)||glbName(id)||null
export const presetsFor=engine=>engine==='epic'?order:engine==='genesis'?GENESIS_ORDER:engine==='daz'?dazIds():engine==='glb'?glbIds():[]
// Blend sources use the base solver without post-fit contours or posing.
// Keep derived cards in the gallery and Compare, out of this donor list.
export const donorsFor=engine=>engine==='genesis'||engine==='daz'||engine==='glb'?[]:presetsFor(engine).filter(id=>!bodyPreset(id).base)
export const defaultPresetFor=engine=>presetsFor(engine)[0]
export const engines={epic:'MetaHuman',momentum:'Momentum',genesis:'Genesis 9',daz:'DAZ Studio',glb:'Local GLB'}
