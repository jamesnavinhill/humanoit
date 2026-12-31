// Deterministic alive layer provider: breathing, blinking, sway, saccade,
// lookAt, micro-expression, idle and speech nod as pure functions of the
// document seed and time. First-party composition (no third-party tech is
// wrapped here); the runtime samples the same frame at any time.
import {defineProvider} from './manifest.js'
import {aliveFrame, normalizeAliveLayers, ALIVE_DEFAULT_LAYERS} from '../standards/alive.js'
import {aliveMhrTarget} from '../standards/alive-mhr.js'

export const aliveProvider = defineProvider({
  id: 'humanoit-alive', name: 'Humanoit alive layers', kind: 'animation', version: '1.1',
  status: 'active', source: {project: 'Humanoit deterministic alive composition (first-party)'},
  licence: 'MIT', access: 'public', runtime: 'browser',
  inputs: ['alive-layers', 'seed', 'time'],
  outputs: ['breath', 'blink', 'sway', 'gaze', 'lookAt', 'microExpression', 'idle', 'speech'],
  capabilities: [
    'alive.layers', 'alive.breathing', 'alive.blink', 'alive.sway', 'alive.saccade',
    'alive.lookAt', 'alive.microExpression', 'alive.idle', 'alive.speech', 'alive.mhr',
  ],
  lossNotes: [
    'Deterministic layering only; third-party motion generation is scheduled in U5.',
    'MHR target maps blink/gaze/micro-expression to the 72 native blendshapes and breath/sway/idle/speech to spine/neck/head joints. MHR has no tongue blendshape (tongue is a donor joint chain in Phase 3).',
  ],
}, {
  defaults() {
    return normalizeAliveLayers({})
  },
  layerNames() {
    return Object.keys(ALIVE_DEFAULT_LAYERS)
  },
  frame(document, time) {
    return aliveFrame(document, time)
  },
  // Native MHR target: {face: {72 blendshapes}, joints: {c_neck: [rx,ry,rz] deg ...}, layers}
  mhrTarget(document, time) {
    return aliveMhrTarget(document, time)
  },
})
