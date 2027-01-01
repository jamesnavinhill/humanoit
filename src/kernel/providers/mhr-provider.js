// Meta Momentum Human Rig (MHR v1.2.2) provider: native 127-joint A-pose body
// (+X = character left, metres, 72 native face blendshapes), Canon v2 adapter
// coverage, and the deterministic alive -> MHR target. Pose correctives are
// kept by the native Momentum/FMR runtime; the interchange GLB is LBS + morphs.
import {defineProvider} from './manifest.js'
import {aliveMhrTarget, MHR_FACE_EXPRESSIONS} from '../standards/alive-mhr.js'
import {MHR_FACE_DONOR_LAYER} from '../standards/mhr-donors-data.js'

// Canon v2 adapter coverage (src/rig/canon-mhr-adapters.js). Every required
// external bone is mapped or explicitly listed as unsupported.
export const MHR_ADAPTER_COVERAGE = Object.freeze({
  vrm: Object.freeze({required: 55, mapped: 55, unsupported: Object.freeze([])}),
  mixamo: Object.freeze({required: 64, mapped: 62, unsupported: Object.freeze(['mixamorigLeftToe_End', 'mixamorigRightToe_End'])}),
  ue5: Object.freeze({required: 55, mapped: 53, unsupported: Object.freeze(['spine_05', 'neck_02'])}),
  godot: Object.freeze({required: 56, mapped: 56, unsupported: Object.freeze([])}),
  handcraft: Object.freeze({required: 32, mapped: 32, unsupported: Object.freeze([])}),
  soma: Object.freeze({required: 78, mapped: 78, unsupported: Object.freeze([])}),
})

export const MHR_EXTENSIONS = Object.freeze({
  jiggle: Object.freeze(['jiggle_breast_l', 'jiggle_breast_r', 'jiggle_glute_l', 'jiggle_glute_r', 'jiggle_belly', 'jiggle_thigh_l', 'jiggle_thigh_r', 'jiggle_calf_l', 'jiggle_calf_r', 'jiggle_arm_l', 'jiggle_arm_r']),
  toes: Object.freeze(['toe_01_l', 'toe_02_l', 'toe_03_l', 'toe_04_l', 'toe_05_l', 'toe_01_r', 'toe_02_r', 'toe_03_r', 'toe_04_r', 'toe_05_r']),
})

const clamp01 = (value) => Math.min(1, Math.max(0, Number(value) || 0))

export const mhrProvider = defineProvider({
  id: 'mhr', name: 'Meta Momentum Human Rig (MHR v1.2.2)', kind: 'body', version: '1.2.2',
  status: 'active', source: {project: 'Meta Momentum Human Rig v1.2.2 (Apache-2.0)'},
  licence: 'Apache-2.0', access: 'public', runtime: 'browser',
  inputs: ['identity', 'pose', 'scale', 'expressions', 'alive-layers'],
  outputs: ['mesh', 'rig', 'morph-targets', 'morph-weights', 'pose-correctives'],
  capabilities: [
    'body.mhr', 'body.parametric', 'body.correctives', 'rig.mhr', 'rig.canon', 'rig.adapters',
    'face.expressions', 'face.gaze', 'face.donors', 'alive.mhr', 'motion.handcraft',
  ],
  lossNotes: [
    'Pose correctives live in the native Momentum/FMR runtime (127 joints, 45 identity + 72 face morphs, 3000 corrective blendshapes); interchange GLB keeps skeleton, skinning, weights and 117 morphs but drops pose correctives (measured delta mean 0.18-0.28 cm, max 3.3 cm).',
    'MHR has no eyeball/teeth/tongue geometry; the Phase 3 donor GLB (mhr_face_lod1.glb, 30.7 MB) attaches GNM v4 eyes/teeth+gums/tongue/mouth_sock and ribbon lashes/brows skinned to the native rig (eyes l/r_eye, teeth c_head/c_jaw, tongue c_tongue0..4) with face-blend morph targets on lashes/brows; calibration in asset.extras.mhrDonors.',
    'Donor GLB notes: the body skin c_jaw weights (1,693 verts) move to c_head so the donor jaw handle does not double-move the body; the tongue inherits the full c_jaw rotation (max 4.0 mm vs the builder blend at jawDrop 1.0); the tongueOut morph target is authored for the jawDrop 0.8 preset.',
    'No toes at any LOD: the 5-toe foot is a gated PR #150 donor (10 toe extension bones in MHR_EXTENSIONS.toes).',
    'Alive blink/gaze/micro-expression map to the 72 native blendshapes; breath/sway/idle/speech map to spine/clavicle/neck/head joints.',
  ],
}, {
  faceExpressions() {
    return [...MHR_FACE_EXPRESSIONS]
  },
  adapterCoverage() {
    return Object.fromEntries(Object.entries(MHR_ADAPTER_COVERAGE).map(([id, entry]) => [id, {
      required: entry.required, mapped: entry.mapped, unsupported: [...entry.unsupported],
      ok: entry.mapped + entry.unsupported.length === entry.required,
    }]))
  },
  aliveTarget(document, time) {
    return aliveMhrTarget(document, time)
  },
  // Phase 3 face donor layer (skinned donor GLB): part table, calibration, tongueOut preset, licences.
  donorLayer() {
    return {
      schema: MHR_FACE_DONOR_LAYER.schema, lod: MHR_FACE_DONOR_LAYER.lod, glb: MHR_FACE_DONOR_LAYER.glb,
      glbBytes: MHR_FACE_DONOR_LAYER.glbBytes, glbChecks: {...MHR_FACE_DONOR_LAYER.glbChecks},
      parts: Object.fromEntries(Object.entries(MHR_FACE_DONOR_LAYER.parts).map(([name, p]) => [name, {...p, joints: [...p.joints], targets: [...p.targets]}])),
      jawBlendshapes: [...MHR_FACE_DONOR_LAYER.calibration.jawOrder],
      gaze: Object.fromEntries(Object.entries(MHR_FACE_DONOR_LAYER.calibration.gaze).map(([side, t]) => [side, Object.keys(t)])),
      tongueOut: {...MHR_FACE_DONOR_LAYER.tongue.tongueOut},
      licences: {...MHR_FACE_DONOR_LAYER.licences},
    }
  },
  // Native 72-blendshape weights: document expression weights + optional alive overlay.
  resolveFace(document, {aliveTime = null} = {}) {
    const weights = {}
    const source = document?.expressions?.weights ?? {}
    for (const name of MHR_FACE_EXPRESSIONS) {
      const value = Number(source[name])
      if (Number.isFinite(value) && Math.abs(value) > 1e-6) weights[name] = clamp01(value)
    }
    let alive = null
    if (aliveTime != null) {
      alive = aliveMhrTarget(document, aliveTime)
      for (const [name, value] of Object.entries(alive.face ?? {})) {
        if (value > 1e-5) weights[name] = clamp01((weights[name] || 0) + value)
      }
    }
    const jointDeltas = alive ? Object.fromEntries(Object.entries(alive.joints ?? {}).map(([name, euler]) => [name, [...euler]])) : {}
    return {provider: 'mhr', blendshapes: MHR_FACE_EXPRESSIONS.length, weights, jointDeltas, alive: alive ? {layers: alive.layers} : null}
  },
})
