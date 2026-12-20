// DAZ Studio bridge frame computation for Humanoit's editor contract.
import {defaultDazState,normalizeDazState} from './state.js'

export function cloneDazState(state){
  return JSON.parse(JSON.stringify(state??defaultDazState(null)))
}

export function dazFrame(engineRoot,state,figure){
  const d=state?.daz&&state.daz.version?state.daz:defaultDazState(state?.preset||null)
  const snapshot=cloneDazState(d)
  const jointCount=(engineRoot?.jointNames||[]).length
  const joints=figure?.ready?figure.jointPositions():new Float32Array(jointCount*3)
  return {
    engine:'daz',
    daz:snapshot,
    positions:new Float32Array(0),
    normals:new Float32Array(0),
    joints,
    values:{},
    stature:1,
  }
}

export function validateDazState(input,preset){
  return normalizeDazState(input,preset)
}
