// Humanoit studio look provider (the incumbent look baseline chosen in U1).
// Pure presets mirror the studio defaults used by the legacy look state; the
// renderer adapter applies them in three.js.
import {z} from 'zod'
import {defineProvider} from './manifest.js'

export const STUDIO_LOOK_PRESETS = Object.freeze({
  studio: Object.freeze({
    shade: 'studio', light: 'nocturne', details: 74, skin: '#c89173', top: '#656477', shorts: '#393749',
    hairColor: '#4f392c', outer: 'none', bottom: 'none', head: 'none', outerFit: 0, bottomFit: 0,
    bottomLength: 0, scarfColor: '#98766e',
  }),
  clay: Object.freeze({
    shade: 'clay', light: 'nocturne', details: 74, skin: '#c89173', top: '#656477', shorts: '#393749',
    hairColor: '#4f392c', outer: 'none', bottom: 'none', head: 'none', outerFit: 0, bottomFit: 0,
    bottomLength: 0, scarfColor: '#98766e',
  }),
})

export const lookManifest = {
  id: 'humanoit-studio',
  name: 'Humanoit studio look',
  kind: 'look',
  version: '1.0.0',
  status: 'active',
  source: {project: 'Humanoit studio look and lighting (MIT)'},
  licence: 'MIT',
  access: 'public',
  runtime: 'browser',
  inputs: ['look-preset', 'document-look'],
  outputs: ['look-settings'],
  capabilities: ['look.studio', 'look.skin', 'look.eyes', 'look.lashes', 'look.brows', 'look.nails', 'look.lighting', 'look.camera'],
  lossNotes: ['Procedural skin, eye and nail shaders are applied by the renderer adapter; exported materials are baked or simplified.'],
}

const presetName = z.string().min(1).max(80)

export const lookProvider = defineProvider(lookManifest, {
  presetNames: () => Object.keys(STUDIO_LOOK_PRESETS),
  preset(name = 'studio') {
    const parsed = presetName.parse(name)
    const preset = STUDIO_LOOK_PRESETS[parsed]
    if (!preset) throw new Error('Unknown studio look preset: ' + parsed)
    return {name: parsed, settings: {...preset}}
  },
})
