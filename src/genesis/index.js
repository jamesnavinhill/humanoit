// Genesis 9 engine entry for Humanoit. loadGenesis() verifies the local pack,
// reads the official DSF rig formulas and returns the engine object consumed
// by getEngine('genesis') / createStage().
import {genesisStatus,genesisJSON} from './assets.js'
import {GENESIS_ORDER,GENESIS_NAMES,BODY_MORPHS,GENESIS_POSE_CONTROLS,characterConfig} from './controls.js'
import {defaultGenesisState,normalizeGenesisState} from './state.js'
import {genesisFrame} from './solver.js'

export {GENESIS_ENGINE} from './controls.js'

export async function loadGenesis({onProgress}={}){
  onProgress?.(0.15)
  const status=await genesisStatus()
  const rig=await genesisJSON('rig/g9_body_rig.json')
  onProgress?.(0.8)
  const characters=GENESIS_ORDER.filter(id=>status.characters?.includes(id))
  if(!characters.length)throw Error('Genesis 9 pack has no characters.')
  onProgress?.(1)
  const root={
    engine:'genesis',
    status,
    characters,
    names:GENESIS_NAMES,
    controls:BODY_MORPHS,
    defaults:defaultGenesisState('river').body,
    presets:GENESIS_ORDER.slice(),
    poses:{},
    jointNames:[],
    parents:[],
    character:null,
    rigVersion:rig.version,
    rigMorphs:rig.morphOrder?.slice()||[],
    defaultState:defaultGenesisState,
    normalizeState:normalizeGenesisState,
    characterConfig,
    evaluate(state){return genesisFrame(root,state,null)},
  }
  return root
}