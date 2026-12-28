// GNM v4 Head + Body provider (Google GNM v4 Apache-2.0 on BlackProject
// Liminara CC-BY-4.0): semantic body proportions, GNM identity face shape,
// expression hub (11 fitted presets + VRM presets + ARKit 52 crosswalk on the
// GNM Head variant + Oculus 15 viseme crosswalk), tongue and gaze.
import {defineProvider} from './manifest.js'
import {
  gnmVariantFromMorphNames, gnmDictionary, gnmBodyMorphWeights, gnmFaceShapeWeights,
  resolveGnmExpression, gnmBlinkWeights, gnmPresetWeights, canonicalPresetName,
  GNM_BODY_ALL_IDS, GNM_FACE_SHAPE_IDS, GNM_BODY_BASELINE_MORPHS, isKnownGnmMorphName,
} from '../standards/gnm.js'
import {aliveFrame} from '../standards/alive.js'

export const gnmProvider = defineProvider({
  id: 'gnm-v4', name: 'GNM v4 Head + Body (Liminara)', kind: 'body', version: '4.0',
  status: 'active', source: {project: 'Google GNM v4 (Apache-2.0) on BlackProject Liminara base (CC-BY-4.0)'},
  licence: 'Apache-2.0 + CC-BY-4.0', access: 'public', runtime: 'browser',
  inputs: ['identity', 'expression', 'body-morphs', 'proportions', 'gaze', 'visemes'],
  outputs: ['mesh', 'morph-targets', 'morph-weights', 'gaze'],
  capabilities: [
    'body.identity.gnm', 'body.morphs', 'body.proportions', 'face.expressions', 'face.gaze',
    'face.tongue', 'face.photofit', 'face.arkit', 'face.vrm', 'face.visemes',
  ],
  lossNotes: [
    'GNM Body (783 targets) exposes the 383-dim PCA expression space: presets are the 11 fitted PCA presets; ARKit and per-morph tongue maps require the GNM Head variant (390 targets: 170 head identity, 63 FACS + 5 tongue + 21 PCA expression targets).',
    'Body proportions and semantic face shape resolve to the shared 48 Body_* and GNM_Identity_* morph targets on both variants.',
    'gnm-body fixtures are baked relative to the GNM v4 widget defaults: the provider adds GNM_BODY_BASELINE_MORPHS (99 weights) as the neutral baseline. The GNM Body skin mesh has simplified hands; use the gnm-head variant (Liminara body + GNM head) when hands are in view.',
  ],
}, {
  variant(morphNames) {
    return gnmVariantFromMorphNames(morphNames)
  },
  dictionary(variant = 'gnm-body') {
    return gnmDictionary(variant)
  },
  presetWeights(variant, name) {
    return gnmPresetWeights(variant, name)
  },
  isKnownMorph(name, variant = 'gnm-body') {
    return isKnownGnmMorphName(name, variant)
  },
  resolveMorphs(document, {variant = 'gnm-body', aliveTime = null, visemes = null} = {}) {
    const body = document?.body ?? {}
    const proportions = body.proportions ?? {}
    const {weights: bodyWeights, posture} = gnmBodyMorphWeights(proportions, {blend: 1})
    const faceWeights = gnmFaceShapeWeights(variant, proportions, {blend: 1})
    const expression = resolveGnmExpression(variant, document?.expressions ?? {}, {visemes})
    const weights = {}
    const add = map => {
      for (const [key, value] of Object.entries(map ?? {})) {
        const number = Number(value)
        if (Number.isFinite(number)) weights[key] = (weights[key] || 0) + number
      }
    }
    if (variant === 'gnm-body') add(GNM_BODY_BASELINE_MORPHS)
    add(bodyWeights)
    add(faceWeights)
    add(body.morphs)
    add(expression.weights)
    const loss = [...expression.loss]
    let alive = null
    if (aliveTime != null) {
      alive = aliveFrame(document, aliveTime)
      if (alive.active.blink) add(gnmBlinkWeights(variant, alive.blinkL, alive.blinkR))
    }
    for (const key of Object.keys(weights)) if (Math.abs(weights[key]) < 1e-6) delete weights[key]
    return {variant, weights, posture, loss, alive}
  },
  unknownProportionKeys(proportions = {}) {
    const known = new Set([...GNM_BODY_ALL_IDS, ...GNM_FACE_SHAPE_IDS])
    return Object.keys(proportions ?? {}).filter(key => !known.has(key))
  },
  canonicalPreset(name) {
    return canonicalPresetName(name)
  },
})
