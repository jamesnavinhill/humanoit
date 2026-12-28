// Deterministic alive layer provider: breathing, blinking and micro-sway as
// pure functions of the document seed and time. First-party composition (no
// third-party tech is wrapped here); the runtime samples the same frame.
import {defineProvider} from './manifest.js'
import {aliveFrame, normalizeAliveLayers, ALIVE_DEFAULT_LAYERS} from '../standards/alive.js'

export const aliveProvider = defineProvider({
  id: 'humanoit-alive', name: 'Humanoit alive layers', kind: 'animation', version: '1.0',
  status: 'active', source: {project: 'Humanoit deterministic alive composition (first-party)'},
  licence: 'MIT', access: 'public', runtime: 'browser',
  inputs: ['alive-layers', 'seed', 'time'], outputs: ['breath', 'blink', 'sway'],
  capabilities: ['alive.layers', 'alive.breathing', 'alive.blink', 'alive.sway'],
  lossNotes: ['Deterministic layering only; third-party motion generation is scheduled in U5.'],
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
})
