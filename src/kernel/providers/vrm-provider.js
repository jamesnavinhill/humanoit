// VRM 1.0 / VRM 0.x provider: humanoid map, expressions, look-at and spring
// bones metadata, parsed from the glTF JSON extensions by pure code.
import {defineProvider} from './manifest.js'
import {parseGltfContainer} from '../standards/gltf.js'
import {
  VRM1_HUMANOID_BONES, VRM0_HUMANOID_BONES, VRM0_TO_VRM1, VRM_REQUIRED_BONES, VRM_EXPRESSION_PRESETS,
  VRM_VISEME_PRESETS, parseVrmJson, mapHumanoidV0ToV1, validateVrmHumanoid, vrmVersionOf,
} from '../standards/vrm.js'
import {lossReport} from '../jobs/manifest.js'

export const vrmManifest = {
  id: 'vrm',
  name: 'VRM 1.0 humanoid / expressions',
  kind: 'rig',
  version: '1.0',
  status: 'active',
  source: {project: 'VRM Consortium VRM 1.0 (VRMC_vrm) + three-vrm 3.6.1 types', url: 'https://vrm.dev/en/1.0/'},
  licence: 'MIT',
  access: 'public',
  runtime: 'browser',
  inputs: ['vrm-json', 'vrm-bytes'],
  outputs: ['vrm-metadata', 'humanoid-map', 'expression-names'],
  capabilities: ['import.vrm', 'rig.humanoid.vrm', 'face.expressions.vrm', 'lookat.vrm', 'springbones.vrm', 'deliver.vrm'],
  lossNotes: [
    'Parsing is metadata-only; MToon material conversion and spring bone simulation run in the renderer adapter.',
    'VRM 0.x thumb bones are renamed to the VRM 1.0 metacarpal/proximal names during mapping.',
  ],
}

export function inspectVrm(input) {
  const json = input && typeof input === 'object' && !ArrayBuffer.isView(input) && !(input instanceof ArrayBuffer) && input.asset
    ? input
    : parseGltfContainer(input).json
  const parsed = parseVrmJson(json)
  if (!parsed) throw new Error('Document has no VRM 0.x or VRMC_vrm 1.0 extension')
  return {
    version: parsed.version,
    meta: parsed.meta,
    humanoid: parsed.humanoid,
    humanoidRaw: parsed.humanoidRaw,
    humanoidCheck: parsed.humanoidCheck,
    expressions: parsed.expressions,
    lookAt: parsed.lookAt,
    springBones: parsed.springBones,
    loss: lossReport({
      operation: 'inspect.vrm',
      provider: 'vrm',
      dropped: [{feature: 'MToon materials', reason: 'Material conversion is handled by the renderer adapter.', severity: 'info'}],
      notes: ['Humanoid map and expression names are exact for the parsed VRM extension.'],
    }),
  }
}

export const vrmProvider = defineProvider(vrmManifest, {
  inspect: inspectVrm,
  parse: (json) => {
    const parsed = parseVrmJson(json)
    if (!parsed) throw new Error('Document has no VRM extension')
    return parsed
  },
  mapHumanoidV0ToV1,
  validateHumanoid: validateVrmHumanoid,
  constants: {
    vrm1Bones: VRM1_HUMANOID_BONES,
    vrm0Bones: VRM0_HUMANOID_BONES,
    requiredBones: VRM_REQUIRED_BONES,
    expressionPresets: VRM_EXPRESSION_PRESETS,
    visemePresets: VRM_VISEME_PRESETS,
    v0ToV1: VRM0_TO_VRM1,
    versionOf: vrmVersionOf,
  },
})
