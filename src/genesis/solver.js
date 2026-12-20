// Genesis 9 frame computation for Humanoit's editor contract. The figure
// applies morphs, the official DSF body rig and clips; this frame carries the
// state snapshot, joint positions, bounds and values the editor/stage read.
import {defaultGenesisState,normalizeGenesisState} from './state.js'

export function cloneGenesisState(state){
  return JSON.parse(JSON.stringify(state??defaultGenesisState('river')))
}

export function genesisFrame(engineRoot,state,figure){
  const g=state?.genesis&&state.genesis.version?state.genesis:defaultGenesisState(state?.preset||'river')
  const snapshot=cloneGenesisState(g)
  const jointCount=(engineRoot?.jointNames||[]).length
  const joints=figure?.ready?figure.jointPositions():new Float32Array(jointCount*3)
  return {
    engine:'genesis',
    genesis:snapshot,
    positions:new Float32Array(0),
    normals:new Float32Array(0),
    joints,
    values:{...snapshot.body},
    stature:1,
  }
}

export function validateGenesisState(input,preset){
  return normalizeGenesisState(input,preset)
}