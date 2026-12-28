// Local GLB character frame computation for Humanoit's editor contract.
import {defaultGlbState,normalizeGlbState} from './state.js'

export function cloneGlbState(state){
  return JSON.parse(JSON.stringify(state??defaultGlbState(null)))
}

export function glbFrame(engineRoot,state,figure){
  const g=state?.glb&&state.glb.version?state.glb:defaultGlbState(state?.preset||null)
  const snapshot=cloneGlbState(g)
  const jointCount=(engineRoot?.jointNames||[]).length
  const joints=figure?.ready?figure.jointPositions():new Float32Array(jointCount*3)
  return {
    engine:'glb',
    glb:snapshot,
    positions:new Float32Array(0),
    normals:new Float32Array(0),
    joints,
    values:{},
    stature:1,
  }
}

export function validateGlbState(input,preset){
  return normalizeGlbState(input,preset)
}
