// GNM v4 Head + Body morph dictionary and semantic crosswalks.
// Pure data and functions: no DOM, no three.js, no engine ids. GNM v4
// (Apache-2.0) on the Liminara base (CC-BY-4.0) exposes two morph layouts:
// - gnm-body (783 targets): 48 Body_* + 352 GNM_Identity_* + a 383-dim PCA
//   expression space (left/right eye, lower face, tongue, pupils).
// - gnm-head (369 targets): 48 Body_* + 253 GNM_Identity_head/eyes/teeth +
//   63 FACS-style expression morphs + 5 tongue morphs.
import {GNM_BODY_EXPRESSION_PRESETS} from './gnm-body-presets.js'
import {GNM_BODY_FACE_SHAPE_COEFF} from './gnm-body-face-shape.js'
import {GNM_FACE_SHAPE_COEFF} from './gnm-face-shape.js'
import {ARKIT_52} from './arkit.js'
import {OCULUS_VISEMES, VRM_VISEMES} from './visemes.js'
import {VRM_EXPRESSION_PRESETS} from './vrm.js'

// Body proportion dials (Body_* morph targets). Mirrors the GLB editor's
// Body Params groups; ids are the durable keys stored in document.body.proportions.
export const GNM_BODY_DIAL_SPECS = Object.freeze([
  {id: 'height', label: 'Height', group: 'Proportions', min: -1, max: 1, step: 0.01},
  {id: 'legs', label: 'Legs length', group: 'Proportions', min: -1, max: 1, step: 0.01},
  {id: 'arms', label: 'Arms length', group: 'Proportions', min: -1, max: 1, step: 0.01},
  {id: 'torso', label: 'Torso length', group: 'Proportions', min: -1, max: 1, step: 0.01},
  {id: 'neck', label: 'Neck length', group: 'Proportions', min: -1, max: 1, step: 0.01},
  {id: 'shoulders', label: 'Shoulder width', group: 'Proportions', min: -1, max: 1, step: 0.01},
  {id: 'chestWidth', label: 'Chest width', group: 'Proportions', min: -1, max: 1, step: 0.01},
  {id: 'chestDepth', label: 'Chest depth', group: 'Proportions', min: -1, max: 1, step: 0.01},
  {id: 'waistWidth', label: 'Waist width', group: 'Proportions', min: -1, max: 1, step: 0.01},
  {id: 'waistDepth', label: 'Waist depth', group: 'Proportions', min: -1, max: 1, step: 0.01},
  {id: 'hipsWidth', label: 'Hip width', group: 'Proportions', min: -1, max: 1, step: 0.01},
  {id: 'hipsDepth', label: 'Hip depth', group: 'Proportions', min: -1, max: 1, step: 0.01},
  {id: 'headSize', label: 'Head size', group: 'Proportions', min: -1, max: 1, step: 0.01},
])
export const GNM_BODY_VOLUME_SPECS = Object.freeze([
  {id: 'bust', label: 'Bust volume', group: 'Volumes', min: 0, max: 1, step: 0.01},
  {id: 'glutes', label: 'Glute volume', group: 'Volumes', min: 0, max: 1, step: 0.01},
  {id: 'thighs', label: 'Thigh volume', group: 'Volumes', min: 0, max: 1, step: 0.01},
  {id: 'calves', label: 'Calf volume', group: 'Volumes', min: 0, max: 1, step: 0.01},
  {id: 'armVolume', label: 'Arm volume', group: 'Volumes', min: 0, max: 1, step: 0.01},
])
export const GNM_BODY_SCULPT_SPECS = Object.freeze([
  {id: 'posture', label: 'Posture', group: 'Upper body', min: -1, max: 1, step: 0.01},
  {id: 'deltoid', label: 'Deltoid', group: 'Upper body', min: -1, max: 1, step: 0.01},
  {id: 'armProfile', label: 'Arm profile', group: 'Upper body', min: -1, max: 1, step: 0.01},
  {id: 'forearmProfile', label: 'Forearm profile', group: 'Upper body', min: -1, max: 1, step: 0.01},
  {id: 'hands', label: 'Hands', group: 'Upper body', min: -1, max: 1, step: 0.01},
  {id: 'abdomen', label: 'Abdomen', group: 'Torso', min: -1, max: 1, step: 0.01},
  {id: 'taper', label: 'Taper', group: 'Torso', min: -1, max: 1, step: 0.01},
  {id: 'shinDefinition', label: 'Shin definition', group: 'Lower body', min: -1, max: 1, step: 0.01},
  {id: 'ankles', label: 'Ankles', group: 'Lower body', min: -1, max: 1, step: 0.01},
  {id: 'feet', label: 'Feet', group: 'Lower body', min: -1, max: 1, step: 0.01},
])
export const GNM_BODY_DIAL_IDS = Object.freeze(GNM_BODY_DIAL_SPECS.map(spec => spec.id))
export const GNM_BODY_VOLUME_IDS = Object.freeze(GNM_BODY_VOLUME_SPECS.map(spec => spec.id))
export const GNM_BODY_SCULPT_IDS = Object.freeze(GNM_BODY_SCULPT_SPECS.map(spec => spec.id))
export const GNM_BODY_ALL_IDS = Object.freeze([...GNM_BODY_DIAL_IDS, ...GNM_BODY_VOLUME_IDS, ...GNM_BODY_SCULPT_IDS])

export const GNM_BODY_CROSS_PAIRS = Object.freeze([
  ['bust', 'torso'], ['bust', 'shoulders'], ['bust', 'chestWidth'], ['bust', 'chestDepth'], ['bust', 'taper'],
  ['arms', 'deltoid'], ['arms', 'armProfile'], ['arms', 'forearmProfile'],
  ['armVolume', 'deltoid'], ['armVolume', 'armProfile'], ['armVolume', 'forearmProfile'],
  ['deltoid', 'armProfile'], ['feet', 'ankles'], ['calves', 'shinDefinition'],
])
export const GNM_BODY_HIGHER_GROUPS = Object.freeze([
  ['arms', 'armVolume', 'deltoid', 'armProfile'],
  ['arms', 'armVolume', 'forearmProfile'],
])
export const GNM_BODY_PRESETS = Object.freeze({
  Neutral: {label: 'Neutral', proportions: {}},
  Athletic: {label: 'Athletic', proportions: {height: 0.15, shoulders: 0.45, chestWidth: 0.35, waistWidth: -0.15, hipsWidth: 0.05, bust: 0.05, glutes: 0.1, thighs: 0.15, calves: 0.2, armVolume: 0.25, deltoid: 0.35, abdomen: 0.25, shinDefinition: 0.25}},
  Slim: {label: 'Slim', proportions: {height: 0.05, shoulders: -0.2, chestWidth: -0.25, chestDepth: -0.15, waistWidth: -0.3, waistDepth: -0.2, hipsWidth: -0.15, legs: 0.2, abdomen: -0.25, armProfile: -0.15}},
  Curvy: {label: 'Curvy', proportions: {height: -0.05, shoulders: -0.05, chestWidth: 0.1, waistWidth: -0.25, waistDepth: -0.15, hipsWidth: 0.5, hipsDepth: 0.35, legs: -0.1, bust: 0.6, glutes: 0.6, thighs: 0.45, calves: 0.1, armVolume: 0.05, abdomen: -0.1, taper: 0.2}},
  Tall: {label: 'Tall', proportions: {height: 0.55, legs: 0.55, torso: 0.2, arms: 0.25, neck: 0.15, shoulders: 0.1}},
  Petite: {label: 'Petite', proportions: {height: -0.45, legs: -0.35, torso: -0.15, arms: -0.12, neck: -0.08, shoulders: -0.12, headSize: 0.15, glutes: 0.05}},
})

// Semantic face-shape dials (identity face PCs, shared names across variants).
export const GNM_FACE_SHAPE_SPECS = Object.freeze([
  {id: 'jawWidth', label: 'Jaw width', group: 'Jaw & chin', min: -1, max: 1, step: 0.01},
  {id: 'jawForward', label: 'Jaw forward', group: 'Jaw & chin', min: -1, max: 1, step: 0.01},
  {id: 'chinLength', label: 'Chin length', group: 'Jaw & chin', min: -1, max: 1, step: 0.01},
  {id: 'cheekVolume', label: 'Cheek volume', group: 'Cheeks', min: -1, max: 1, step: 0.01},
  {id: 'faceWidth', label: 'Face width', group: 'Cheeks', min: -1, max: 1, step: 0.01},
  {id: 'browLift', label: 'Brow lift', group: 'Brow', min: -1, max: 1, step: 0.01},
  {id: 'noseWidth', label: 'Nose width', group: 'Nose', min: -1, max: 1, step: 0.01},
  {id: 'lipFullness', label: 'Lip fullness', group: 'Lips & eyes', min: -1, max: 1, step: 0.01},
  {id: 'eyeOpening', label: 'Eye opening', group: 'Lips & eyes', min: -1, max: 1, step: 0.01},
  {id: 'earScale', label: 'Ear size', group: 'Ears', min: -1, max: 1, step: 0.01},
])
export const GNM_FACE_SHAPE_IDS = Object.freeze(GNM_FACE_SHAPE_SPECS.map(spec => spec.id))

export function gnmBodyMorphWeights(proportions = {}, {blend = 1} = {}) {
  const b = Math.min(1, Math.max(0, Number.isFinite(Number(blend)) ? Number(blend) : 1))
  const raw = {}
  for (const id of GNM_BODY_ALL_IDS) {
    const value = Number(proportions?.[id])
    raw[id] = b * (Number.isFinite(value) ? value : 0)
  }
  const weights = {}
  const h = raw.height || 0
  const hv = 1 + 0.07 * h
  const a = raw.arms || 0
  const av = raw.armVolume || 0
  for (const id of GNM_BODY_ALL_IDS) {
    if (id === 'posture') continue
    let v = raw[id]
    if (id === 'height') {
      if (Math.abs(v) > 1e-5) weights['Body_' + id] = v
      continue
    }
    if (id === 'arms') v += 0.14 * a * av
    v *= hv
    if (Math.abs(v) > 1e-5) weights['Body_' + id] = v
  }
  for (const [a2, b2] of GNM_BODY_CROSS_PAIRS) {
    const v = (raw[a2] || 0) * (raw[b2] || 0) * hv
    if (Math.abs(v) > 1e-5) weights['BodyX_' + a2 + '__' + b2] = v
  }
  for (const group of GNM_BODY_HIGHER_GROUPS) {
    const subsets = []
    const walk = (start, cur) => {
      if (cur.length >= 3) subsets.push(cur.slice())
      for (let i = start; i < group.length; i++) { cur.push(group[i]); walk(i + 1, cur); cur.pop() }
    }
    walk(0, [])
    for (const sub of subsets) {
      let v = hv
      for (const id of sub) v *= raw[id] || 0
      if (Math.abs(v) > 1e-5) weights['BodyH_' + sub.join('__')] = v
    }
  }
  return {weights, posture: raw.posture}
}

export function gnmFaceShapeWeights(variant, shape = {}, {blend = 1} = {}) {
  const table = variant === 'gnm-body' ? GNM_BODY_FACE_SHAPE_COEFF : GNM_FACE_SHAPE_COEFF
  const b = Math.min(1, Math.max(0, Number.isFinite(Number(blend)) ? Number(blend) : 1))
  const weights = {}
  for (const [key, terms] of Object.entries(table)) {
    const value = b * (Number.isFinite(Number(shape?.[key])) ? Number(shape[key]) : 0)
    if (Math.abs(value) < 1e-5) continue
    for (const [name, coef] of terms) weights[name] = (weights[name] || 0) + value * coef
  }
  return weights
}

// 63 FACS-style expression morphs + 5 tongue morphs (GNM Head variant).
export const GNM_TONGUE_5 = Object.freeze(['GNM_tongue_out', 'GNM_tongue_left', 'GNM_tongue_right', 'GNM_tongue_up', 'GNM_tongue_down'])
export const GNM_FACS_63 = Object.freeze([
  'GNM_brow_lowerer_l', 'GNM_brow_lowerer_r', 'GNM_cheek_puff_l', 'GNM_cheek_puff_r',
  'GNM_cheek_raiser_l', 'GNM_cheek_raiser_r', 'GNM_cheek_suck_l', 'GNM_cheek_suck_r',
  'GNM_chin_raiser_b', 'GNM_chin_raiser_t', 'GNM_dimpler_l', 'GNM_dimpler_r',
  'GNM_eyes_closed_l', 'GNM_eyes_closed_r', 'GNM_eyes_look_down_l', 'GNM_eyes_look_down_r',
  'GNM_eyes_look_left_l', 'GNM_eyes_look_left_r', 'GNM_eyes_look_right_l', 'GNM_eyes_look_right_r',
  'GNM_eyes_look_up_l', 'GNM_eyes_look_up_r', 'GNM_inner_brow_raiser_l', 'GNM_inner_brow_raiser_r',
  'GNM_jaw_drop', 'GNM_jaw_sideways_left', 'GNM_jaw_sideways_right', 'GNM_jaw_thrust',
  'GNM_lid_tightener_l', 'GNM_lid_tightener_r', 'GNM_lip_corner_depressor_l', 'GNM_lip_corner_depressor_r',
  'GNM_lip_corner_puller_l', 'GNM_lip_corner_puller_r', 'GNM_lip_funneler_lb', 'GNM_lip_funneler_lt',
  'GNM_lip_funneler_rb', 'GNM_lip_funneler_rt', 'GNM_lip_pressor_l', 'GNM_lip_pressor_r',
  'GNM_lip_pucker_l', 'GNM_lip_pucker_r', 'GNM_lip_stretcher_l', 'GNM_lip_stretcher_r',
  'GNM_lip_suck_lb', 'GNM_lip_suck_lt', 'GNM_lip_suck_rb', 'GNM_lip_suck_rt',
  'GNM_lip_tightener_l', 'GNM_lip_tightener_r', 'GNM_lips_toward', 'GNM_lower_lip_depressor_l',
  'GNM_lower_lip_depressor_r', 'GNM_mouth_left', 'GNM_mouth_right', 'GNM_nose_wrinkler_l',
  'GNM_nose_wrinkler_r', 'GNM_outer_brow_raiser_l', 'GNM_outer_brow_raiser_r', 'GNM_upper_lid_raiser_l',
  'GNM_upper_lid_raiser_r', 'GNM_upper_lip_raiser_l', 'GNM_upper_lip_raiser_r',
])
export const GNM_FACS_ALL = Object.freeze([...GNM_FACS_63, ...GNM_TONGUE_5])
export const GNM_FACS_SET = new Set(GNM_FACS_ALL)

// FACS-style presets for the GNM Head variant, keyed like the GNM Body PCA
// presets so one preset vocabulary drives both layouts.
export const GNM_HEAD_EXPRESSION_PRESETS = Object.freeze({
  Neutral: {},
  Smile: {GNM_lip_corner_puller_l: 0.8, GNM_lip_corner_puller_r: 0.8, GNM_cheek_raiser_l: 0.45, GNM_cheek_raiser_r: 0.45, GNM_lid_tightener_l: 0.2, GNM_lid_tightener_r: 0.2},
  Laugh: {GNM_lip_corner_puller_l: 1.1, GNM_lip_corner_puller_r: 1.1, GNM_cheek_raiser_l: 0.7, GNM_cheek_raiser_r: 0.7, GNM_jaw_drop: 0.55, GNM_lid_tightener_l: 0.45, GNM_lid_tightener_r: 0.45},
  Surprised: {GNM_jaw_drop: 0.9, GNM_inner_brow_raiser_l: 0.8, GNM_inner_brow_raiser_r: 0.8, GNM_outer_brow_raiser_l: 0.7, GNM_outer_brow_raiser_r: 0.7, GNM_upper_lid_raiser_l: 0.7, GNM_upper_lid_raiser_r: 0.7},
  Annoyed: {GNM_brow_lowerer_l: 0.9, GNM_brow_lowerer_r: 0.9, GNM_nose_wrinkler_l: 0.55, GNM_nose_wrinkler_r: 0.55, GNM_lip_pressor_l: 0.35, GNM_lip_pressor_r: 0.35},
  Bored: {GNM_lid_tightener_l: 0.35, GNM_lid_tightener_r: 0.35, GNM_eyes_closed_l: 0.35, GNM_eyes_closed_r: 0.35, GNM_lip_corner_depressor_l: 0.3, GNM_lip_corner_depressor_r: 0.3},
  Confident: {GNM_lip_corner_puller_l: 0.65, GNM_lip_corner_puller_r: 0.25, GNM_brow_lowerer_l: 0.2, GNM_brow_lowerer_r: 0.2, GNM_lid_tightener_l: 0.2, GNM_lid_tightener_r: 0.2},
  Kiss: {GNM_lip_pucker_l: 0.95, GNM_lip_pucker_r: 0.95, GNM_lip_funneler_lb: 0.55, GNM_lip_funneler_rb: 0.55, GNM_lip_funneler_lt: 0.45, GNM_lip_funneler_rt: 0.45},
  Lips_Part: {GNM_jaw_drop: 0.22, GNM_lower_lip_depressor_l: 0.28, GNM_lower_lip_depressor_r: 0.28},
  EyeBlinkL: {GNM_eyes_closed_l: 1.2},
  EyeBlinkR: {GNM_eyes_closed_r: 1.2},
})
export const GNM_PRESET_NAMES = Object.freeze([...Object.keys(GNM_BODY_EXPRESSION_PRESETS), 'neutral', ...VRM_EXPRESSION_PRESETS.filter(name => !(name in GNM_HEAD_EXPRESSION_PRESETS))])
const PRESET_LOOKUP = new Map()
for (const name of Object.keys(GNM_BODY_EXPRESSION_PRESETS)) PRESET_LOOKUP.set(name.toLowerCase(), name)
for (const name of VRM_EXPRESSION_PRESETS) if (!PRESET_LOOKUP.has(name.toLowerCase())) PRESET_LOOKUP.set(name.toLowerCase(), name)
export function canonicalPresetName(name) {
  if (typeof name !== 'string' || !name.trim()) return 'neutral'
  return PRESET_LOOKUP.get(name.trim().toLowerCase()) ?? null
}

// ARKit 52 -> GNM FACS crosswalk (GNM Head variant).
export const ARKIT_TO_GNM = Object.freeze({
  browDownLeft: {GNM_brow_lowerer_l: 1}, browDownRight: {GNM_brow_lowerer_r: 1},
  browInnerUp: {GNM_inner_brow_raiser_l: 1, GNM_inner_brow_raiser_r: 1},
  browOuterUpLeft: {GNM_outer_brow_raiser_l: 1}, browOuterUpRight: {GNM_outer_brow_raiser_r: 1},
  cheekPuff: {GNM_cheek_puff_l: 1, GNM_cheek_puff_r: 1},
  cheekSquintLeft: {GNM_cheek_raiser_l: 1}, cheekSquintRight: {GNM_cheek_raiser_r: 1},
  eyeBlinkLeft: {GNM_eyes_closed_l: 1}, eyeBlinkRight: {GNM_eyes_closed_r: 1},
  eyeLookDownLeft: {GNM_eyes_look_down_l: 1}, eyeLookDownRight: {GNM_eyes_look_down_r: 1},
  eyeLookInLeft: {GNM_eyes_look_right_l: 1}, eyeLookInRight: {GNM_eyes_look_left_r: 1},
  eyeLookOutLeft: {GNM_eyes_look_left_l: 1}, eyeLookOutRight: {GNM_eyes_look_right_r: 1},
  eyeLookUpLeft: {GNM_eyes_look_up_l: 1}, eyeLookUpRight: {GNM_eyes_look_up_r: 1},
  eyeSquintLeft: {GNM_lid_tightener_l: 1}, eyeSquintRight: {GNM_lid_tightener_r: 1},
  eyeWideLeft: {GNM_upper_lid_raiser_l: 1}, eyeWideRight: {GNM_upper_lid_raiser_r: 1},
  jawForward: {GNM_jaw_thrust: 1}, jawLeft: {GNM_jaw_sideways_left: 1}, jawOpen: {GNM_jaw_drop: 1}, jawRight: {GNM_jaw_sideways_right: 1},
  mouthClose: {GNM_lips_toward: 1}, mouthDimpleLeft: {GNM_dimpler_l: 1}, mouthDimpleRight: {GNM_dimpler_r: 1},
  mouthFrownLeft: {GNM_lip_corner_depressor_l: 1}, mouthFrownRight: {GNM_lip_corner_depressor_r: 1},
  mouthFunnel: {GNM_lip_funneler_lb: 0.7, GNM_lip_funneler_lt: 0.7, GNM_lip_funneler_rb: 0.7, GNM_lip_funneler_rt: 0.7},
  mouthLeft: {GNM_mouth_left: 1}, mouthLowerDownLeft: {GNM_lower_lip_depressor_l: 1}, mouthLowerDownRight: {GNM_lower_lip_depressor_r: 1},
  mouthPressLeft: {GNM_lip_pressor_l: 1}, mouthPressRight: {GNM_lip_pressor_r: 1},
  mouthPucker: {GNM_lip_pucker_l: 1, GNM_lip_pucker_r: 1}, mouthRight: {GNM_mouth_right: 1},
  mouthRollLower: {GNM_lip_suck_lb: 0.6, GNM_lip_suck_rb: 0.6}, mouthRollUpper: {GNM_lip_suck_lt: 0.6, GNM_lip_suck_rt: 0.6},
  mouthShrugLower: {GNM_chin_raiser_b: 1}, mouthShrugUpper: {GNM_upper_lip_raiser_l: 0.5, GNM_upper_lip_raiser_r: 0.5},
  mouthSmileLeft: {GNM_lip_corner_puller_l: 1}, mouthSmileRight: {GNM_lip_corner_puller_r: 1},
  mouthStretchLeft: {GNM_lip_stretcher_l: 1}, mouthStretchRight: {GNM_lip_stretcher_r: 1},
  mouthUpperUpLeft: {GNM_upper_lip_raiser_l: 1}, mouthUpperUpRight: {GNM_upper_lip_raiser_r: 1},
  noseSneerLeft: {GNM_nose_wrinkler_l: 1}, noseSneerRight: {GNM_nose_wrinkler_r: 1},
  tongueOut: {GNM_tongue_out: 1},
})

// VRM 1.0 expression presets -> GNM FACS weights (GNM Head variant).
export const VRM_PRESET_TO_GNM = Object.freeze({
  neutral: {},
  happy: GNM_HEAD_EXPRESSION_PRESETS.Smile,
  angry: GNM_HEAD_EXPRESSION_PRESETS.Annoyed,
  sad: {GNM_inner_brow_raiser_l: 0.75, GNM_inner_brow_raiser_r: 0.75, GNM_lip_corner_depressor_l: 0.55, GNM_lip_corner_depressor_r: 0.55},
  relaxed: {GNM_lip_corner_puller_l: 0.35, GNM_lip_corner_puller_r: 0.35, GNM_cheek_raiser_l: 0.15, GNM_cheek_raiser_r: 0.15, GNM_eyes_closed_l: 0.12, GNM_eyes_closed_r: 0.12},
  surprised: GNM_HEAD_EXPRESSION_PRESETS.Surprised,
  aa: {GNM_jaw_drop: 0.7, GNM_lip_stretcher_l: 0.1, GNM_lip_stretcher_r: 0.1},
  ih: {GNM_jaw_drop: 0.22, GNM_lip_stretcher_l: 0.35, GNM_lip_stretcher_r: 0.35, GNM_lip_tightener_l: 0.2, GNM_lip_tightener_r: 0.2},
  ou: {GNM_lip_pucker_l: 0.8, GNM_lip_pucker_r: 0.8, GNM_jaw_drop: 0.22},
  ee: {GNM_jaw_drop: 0.28, GNM_lip_stretcher_l: 0.5, GNM_lip_stretcher_r: 0.5, GNM_lip_tightener_l: 0.2, GNM_lip_tightener_r: 0.2},
  oh: {GNM_jaw_drop: 0.55, GNM_lip_funneler_lb: 0.45, GNM_lip_funneler_lt: 0.45, GNM_lip_funneler_rb: 0.45, GNM_lip_funneler_rt: 0.45, GNM_lip_pucker_l: 0.3, GNM_lip_pucker_r: 0.3},
  blink: {GNM_eyes_closed_l: 1, GNM_eyes_closed_r: 1},
  blinkLeft: {GNM_eyes_closed_l: 1}, blinkRight: {GNM_eyes_closed_r: 1},
  lookUp: {GNM_eyes_look_up_l: 1, GNM_eyes_look_up_r: 1}, lookDown: {GNM_eyes_look_down_l: 1, GNM_eyes_look_down_r: 1},
  lookLeft: {GNM_eyes_look_left_l: 1, GNM_eyes_look_left_r: 1}, lookRight: {GNM_eyes_look_right_l: 1, GNM_eyes_look_right_r: 1},
})

// Oculus 15 visemes -> GNM FACS weights (GNM Head variant).
export const VISEME_TO_GNM = Object.freeze({
  sil: {},
  PP: {GNM_lip_pressor_l: 0.6, GNM_lip_pressor_r: 0.6, GNM_lips_toward: 0.3},
  FF: {GNM_lower_lip_depressor_l: 0.25, GNM_lower_lip_depressor_r: 0.25, GNM_jaw_drop: 0.08},
  TH: {GNM_jaw_drop: 0.15, GNM_tongue_out: 0.25},
  DD: {GNM_jaw_drop: 0.2, GNM_lip_stretcher_l: 0.15, GNM_lip_stretcher_r: 0.15},
  kk: {GNM_jaw_drop: 0.25},
  CH: {GNM_lip_pucker_l: 0.5, GNM_lip_pucker_r: 0.5, GNM_jaw_drop: 0.15},
  SS: {GNM_jaw_drop: 0.08, GNM_lip_stretcher_l: 0.2, GNM_lip_stretcher_r: 0.2},
  nn: {GNM_jaw_drop: 0.15, GNM_lips_toward: 0.2},
  RR: {GNM_lip_pucker_l: 0.3, GNM_lip_pucker_r: 0.3, GNM_jaw_drop: 0.15},
  aa: {GNM_jaw_drop: 0.7, GNM_lip_stretcher_l: 0.1, GNM_lip_stretcher_r: 0.1},
  E: {GNM_jaw_drop: 0.35, GNM_lip_stretcher_l: 0.4, GNM_lip_stretcher_r: 0.4},
  I: {GNM_jaw_drop: 0.2, GNM_lip_stretcher_l: 0.3, GNM_lip_stretcher_r: 0.3, GNM_lip_tightener_l: 0.15, GNM_lip_tightener_r: 0.15},
  O: {GNM_jaw_drop: 0.5, GNM_lip_funneler_lb: 0.4, GNM_lip_funneler_lt: 0.4, GNM_lip_funneler_rb: 0.4, GNM_lip_funneler_rt: 0.4, GNM_lip_pucker_l: 0.3, GNM_lip_pucker_r: 0.3},
  U: {GNM_lip_pucker_l: 0.8, GNM_lip_pucker_r: 0.8, GNM_jaw_drop: 0.2},
})

// Oculus 15 visemes -> GNM Body PCA preset scales (GNM Body variant). The
// 383-dim PCA space has no per-morph viseme targets, so talking previews
// blend the fitted expression presets; real audio/viseme timing arrives in U5.
export const VISEME_TO_BODY_PRESET = Object.freeze({
  sil: {},
  PP: {Kiss: 0.35},
  FF: {Lips_Part: 0.15},
  TH: {Lips_Part: 0.25, Surprised: 0.08},
  DD: {Lips_Part: 0.25},
  kk: {Lips_Part: 0.3},
  CH: {Kiss: 0.4, Lips_Part: 0.2},
  SS: {Smile: 0.12, Lips_Part: 0.15},
  nn: {Lips_Part: 0.2},
  RR: {Kiss: 0.3, Lips_Part: 0.15},
  aa: {Surprised: 0.22, Lips_Part: 1.0},
  E: {Lips_Part: 0.65, Smile: 0.15},
  I: {Lips_Part: 0.4, Smile: 0.2},
  O: {Kiss: 0.55, Lips_Part: 0.35},
  U: {Kiss: 0.9},
})

// VRM 1.0 preset expressions -> GNM Body PCA preset scales. Only presets that
// exist in the GNM Body space are defined (happy=Smile, angry=Annoyed,
// surprised=Surprised, blink=both eyelids, and the five vowel visemes); the
// gnm-body variant has no FACS morphs, so ARKit, tongue and the remaining VRM
// presets (sad, relaxed, look*) are not defined for it (loss notes in the
// provider). VRM morphTargetBinds carry per-bind weights, so a whole PCA preset
// binds directly.
export const VRM_PRESET_TO_BODY_PRESET = Object.freeze({
  neutral: {},
  happy: {Smile: 1},
  angry: {Annoyed: 1},
  surprised: {Surprised: 1},
  blink: {EyeBlinkL: 1, EyeBlinkR: 1},
  blinkLeft: {EyeBlinkL: 1},
  blinkRight: {EyeBlinkR: 1},
})

const VISEME_TO_BODY_VOWEL = [['aa', 'aa'], ['ee', 'E'], ['ih', 'I'], ['oh', 'O'], ['ou', 'U']]

export function gnmBodyVrmPresetWeights() {
  const expand = spec => {
    const weights = {}
    for (const [preset, scale] of Object.entries(spec)) {
      for (const [morph, value] of Object.entries(GNM_BODY_EXPRESSION_PRESETS[preset] ?? {})) {
        weights[morph] = (weights[morph] ?? 0) + value * scale
      }
    }
    return weights
  }
  const out = {}
  for (const [name, spec] of Object.entries(VRM_PRESET_TO_BODY_PRESET)) out[name] = expand(spec)
  for (const [vrm, oculus] of VISEME_TO_BODY_VOWEL) out[vrm] = expand(VISEME_TO_BODY_PRESET[oculus])
  return out
}

export function gnmVariantFromMorphNames(names = []) {
  const list = Array.isArray(names) ? names : Object.keys(names ?? {})
  const set = new Set(list)
  const has = prefix => list.some(name => String(name).startsWith(prefix))
  // The GNM Head variant carries 63 FACS + 5 tongue + 21 PCA expression targets
  // (fixture 390 targets); the GNM Body variant carries the 383-dim PCA space
  // (352 identity incl. skel/body/face/hand, fixture 783 targets). Check the
  // head-only identity group first so head targets with region_* names are
  // never misread as gnm-body.
  if (has('GNM_Identity_head_') || set.has('GNM_eyes_closed_l')) return 'gnm-head'
  if (has('GNM_left_eye_region_') || has('GNM_right_eye_region_') || has('GNM_lower_face_region_') || has('GNM_Identity_skel_') || has('GNM_Identity_body_') || has('GNM_Identity_hand_')) return 'gnm-body'
  return null
}

// 21 PCA expression targets present on the GNM Head fixtures (390 targets):
// 5 left-eye, 5 right-eye, 5 lower-face region PCs, tongue mean + 4 PCs, pupils.
export const GNM_HEAD_PCA = Object.freeze([
  'GNM_left_eye_region_000', 'GNM_left_eye_region_001', 'GNM_left_eye_region_002', 'GNM_left_eye_region_003', 'GNM_left_eye_region_004',
  'GNM_right_eye_region_000', 'GNM_right_eye_region_001', 'GNM_right_eye_region_002', 'GNM_right_eye_region_003', 'GNM_right_eye_region_004',
  'GNM_lower_face_region_000', 'GNM_lower_face_region_001', 'GNM_lower_face_region_002', 'GNM_lower_face_region_003', 'GNM_lower_face_region_004',
  'GNM_tongue_mean', 'GNM_tongue_000', 'GNM_tongue_001', 'GNM_tongue_002', 'GNM_tongue_003', 'GNM_pupils_000',
])

// GNM v4 "dialed in" widget defaults (gnm-web/site/src/gnm-defaults.js,
// 2026-12-26): 42 body identity PCs expanded to the 352-dim identity basis plus
// 16 expression PCs. The gnm-body fixture is baked relative to these weights
// (GLB extras.gnmBodyDefaultsBaked = 1), so they are the neutral baseline for
// every gnm-body character: zero user edits show the clean Liminara-fitted GNM
// Body, and shape/expression edits compose on top.
export const GNM_BODY_BASELINE_MORPHS = Object.freeze({
  GNM_Identity_skel_spine_1: 0.002494,
  GNM_Identity_skel_spine_2: -0.019463,
  GNM_Identity_skel_spine_3: -0.075268,
  GNM_Identity_skel_neck: 0.012184,
  GNM_Identity_skel_head: -0.02239,
  GNM_Identity_skel_right_shoulder: 0.020842,
  GNM_Identity_skel_right_arm: -0.116394,
  GNM_Identity_skel_right_elbow: -0.04653,
  GNM_Identity_skel_right_hand: -0.046408,
  GNM_Identity_skel_right_hand_thumb_1: -0.051824,
  GNM_Identity_skel_right_hand_thumb_2: -0.047145,
  GNM_Identity_skel_right_hand_thumb_3: -0.040011,
  GNM_Identity_skel_right_hand_thumb_4: -0.045011,
  GNM_Identity_skel_right_hand_index_1: -0.045113,
  GNM_Identity_skel_right_hand_index_2: -0.036094,
  GNM_Identity_skel_right_hand_index_3: -0.035267,
  GNM_Identity_skel_right_hand_index_4: -0.036384,
  GNM_Identity_skel_right_hand_middle_1: -0.044061,
  GNM_Identity_skel_right_hand_middle_2: -0.036927,
  GNM_Identity_skel_right_hand_middle_3: -0.032317,
  GNM_Identity_skel_right_hand_middle_4: -0.03095,
  GNM_Identity_skel_right_hand_ring_1: -0.043377,
  GNM_Identity_skel_right_hand_ring_2: -0.039982,
  GNM_Identity_skel_right_hand_ring_3: -0.035771,
  GNM_Identity_skel_right_hand_ring_4: -0.037902,
  GNM_Identity_skel_right_hand_pinky_1: -0.042781,
  GNM_Identity_skel_right_hand_pinky_2: -0.045858,
  GNM_Identity_skel_right_hand_pinky_3: -0.03598,
  GNM_Identity_skel_right_hand_pinky_4: -0.042127,
  GNM_Identity_skel_left_shoulder: 0.020353,
  GNM_Identity_skel_left_arm: -0.115551,
  GNM_Identity_skel_left_elbow: -0.041178,
  GNM_Identity_skel_left_hand: -0.058776,
  GNM_Identity_skel_left_hand_thumb_1: -0.051986,
  GNM_Identity_skel_left_hand_thumb_2: -0.045285,
  GNM_Identity_skel_left_hand_thumb_3: -0.035196,
  GNM_Identity_skel_left_hand_thumb_4: -0.044908,
  GNM_Identity_skel_left_hand_index_1: -0.043395,
  GNM_Identity_skel_left_hand_index_2: -0.035134,
  GNM_Identity_skel_left_hand_index_3: -0.035271,
  GNM_Identity_skel_left_hand_index_4: -0.034727,
  GNM_Identity_skel_left_hand_middle_1: -0.043959,
  GNM_Identity_skel_left_hand_middle_2: -0.036986,
  GNM_Identity_skel_left_hand_middle_3: -0.033673,
  GNM_Identity_skel_left_hand_middle_4: -0.031528,
  GNM_Identity_skel_left_hand_ring_1: -0.044765,
  GNM_Identity_skel_left_hand_ring_2: -0.040039,
  GNM_Identity_skel_left_hand_ring_3: -0.036624,
  GNM_Identity_skel_left_hand_ring_4: -0.039041,
  GNM_Identity_skel_left_hand_pinky_1: -0.046649,
  GNM_Identity_skel_left_hand_pinky_2: -0.049563,
  GNM_Identity_skel_left_hand_pinky_3: -0.034017,
  GNM_Identity_skel_left_hand_pinky_4: -0.036885,
  GNM_Identity_skel_right_leg: -0.083366,
  GNM_Identity_skel_right_knee: 0.125338,
  GNM_Identity_skel_right_foot: 0.072325,
  GNM_Identity_skel_right_toe_base: -0.010589,
  GNM_Identity_skel_left_leg: -0.086049,
  GNM_Identity_skel_left_knee: 0.125867,
  GNM_Identity_skel_left_foot: 0.070899,
  GNM_Identity_skel_left_toe_base: -0.013083,
  GNM_Identity_body_000: -1.5,
  GNM_Identity_body_001: -0.5,
  GNM_Identity_body_002: -0.5,
  GNM_Identity_body_003: -2,
  GNM_Identity_body_004: 3,
  GNM_Identity_body_006: -0.9,
  GNM_Identity_body_007: -2.6,
  GNM_Identity_face_000: -0.8,
  GNM_Identity_face_001: -1.4,
  GNM_Identity_face_002: 0.7,
  GNM_Identity_face_003: -2.6,
  GNM_Identity_face_004: 1,
  GNM_Identity_face_005: -1.6,
  GNM_Identity_face_006: -1.6,
  GNM_Identity_face_007: 1.3,
  GNM_Identity_face_008: 0.3,
  GNM_Identity_face_009: -2.5,
  GNM_Identity_hand_000: 1.6,
  GNM_Identity_hand_001: 1.1,
  GNM_Identity_hand_002: 0.1,
  GNM_Identity_hand_003: -2.4,
  GNM_Identity_hand_004: 2.4,
  GNM_Identity_hand_005: -2.5,
  GNM_Identity_hand_006: 1.6,
  GNM_Identity_hand_007: 1.4,
  GNM_left_eye_region_000: 0.8,
  GNM_left_eye_region_001: 0.1,
  GNM_left_eye_region_002: -1.4,
  GNM_left_eye_region_003: -1.2,
  GNM_right_eye_region_000: 0.8,
  GNM_right_eye_region_001: 0.1,
  GNM_right_eye_region_002: -1.4,
  GNM_right_eye_region_003: -1.2,
  GNM_lower_face_region_003: -0.1,
  GNM_lower_face_region_004: -0.9,
  GNM_pupils_000: -0.1,
  GNM_tongue_mean: 0.5,
  GNM_tongue_000: 0.9,
})

// GNM Head widget defaults (10 identity + 10 expression PCs) as used by the
// gnm-web GNM Head widget. Kept as a named preset, not an automatic baseline:
// Humanoit GNM Head fixtures rest at zero (clean fitted Liminara head).
export const GNM_HEAD_DEFAULTS_MORPHS = Object.freeze({
  GNM_Identity_head_000: 3,
  GNM_Identity_head_001: -0.95,
  GNM_Identity_head_002: 1.9,
  GNM_Identity_head_003: -2.2,
  GNM_Identity_head_004: -0.1,
  GNM_Identity_eyes_000: 0.9,
  GNM_Identity_eyes_001: 0.55,
  GNM_left_eye_region_000: 0.8,
  GNM_left_eye_region_001: 0.1,
  GNM_left_eye_region_002: -1.4,
  GNM_left_eye_region_003: -1.2,
  GNM_right_eye_region_000: 0.8,
  GNM_right_eye_region_001: 0.1,
  GNM_right_eye_region_002: -1.4,
  GNM_right_eye_region_003: -1.2,
  GNM_lower_face_region_003: -0.1,
  GNM_lower_face_region_004: -0.9,
  GNM_pupils_000: -0.1,
  GNM_tongue_mean: 0.5,
  GNM_tongue_000: 0.9,
})

export function gnmPresetWeights(variant, presetName) {
  const canonical = canonicalPresetName(presetName)
  if (!canonical) return null
  if (canonical === 'neutral' || canonical === 'Neutral') return {}
  if (variant === 'gnm-body') {
    if (canonical in GNM_BODY_EXPRESSION_PRESETS) return GNM_BODY_EXPRESSION_PRESETS[canonical]
    if (canonical in GNM_HEAD_EXPRESSION_PRESETS) return GNM_HEAD_EXPRESSION_PRESETS[canonical]
    return null
  }
  if (canonical in GNM_HEAD_EXPRESSION_PRESETS) return GNM_HEAD_EXPRESSION_PRESETS[canonical]
  if (canonical in VRM_PRESET_TO_GNM) return VRM_PRESET_TO_GNM[canonical]
  return null
}

function addScaled(out, table, value, multiplier = 1) {
  const scale = (Number.isFinite(Number(value)) ? Number(value) : 0) * multiplier
  if (Math.abs(scale) < 1e-9) return
  for (const [name, weight] of Object.entries(table ?? {})) out[name] = (out[name] || 0) + weight * scale
}

// Resolve a document's expression state to flat GNM morph weights.
export function resolveGnmExpression(variant, expressions = {}, {visemes = null} = {}) {
  const weights = {}
  const loss = []
  const features = expressions.features ?? {}
  const intensity = Number.isFinite(Number(features.intensity)) ? Math.max(0, Number(features.intensity)) : 1
  const active = expressions.active ?? 'neutral'
  const presetWeights = gnmPresetWeights(variant, active)
  if (presetWeights) addScaled(weights, presetWeights, 1, intensity)
  else if (active && active !== 'neutral' && active !== 'Neutral') loss.push('unknown-preset:' + active)

  const arkit = {}
  const tongue = {}
  const visemeWeights = {}
  for (const [key, value] of Object.entries(features)) {
    if (!Number.isFinite(Number(value))) continue
    if (key.startsWith('arkit.')) arkit[key.slice(6)] = Number(value)
    else if (key.startsWith('tongue.')) tongue[key.slice(7)] = Number(value)
    else if (key.startsWith('viseme.')) visemeWeights[key.slice(7)] = Number(value)
  }
  if (Object.keys(arkit).length) {
    if (variant === 'gnm-head') {
      for (const [name, value] of Object.entries(arkit)) {
        if (!(name in ARKIT_TO_GNM)) { loss.push('unknown-arkit:' + name); continue }
        addScaled(weights, ARKIT_TO_GNM[name], value)
      }
    } else {
      loss.push('arkit-not-supported-on-gnm-body')
    }
  }
  if (Object.keys(tongue).length) {
    if (variant === 'gnm-head') {
      for (const [name, value] of Object.entries(tongue)) {
        const key = name.startsWith('GNM_') ? name : 'GNM_tongue_' + name
        if (!GNM_TONGUE_5.includes(key)) { loss.push('unknown-tongue:' + name); continue }
        weights[key] = (weights[key] || 0) + Number(value)
      }
    } else {
      loss.push('tongue-not-supported-on-gnm-body')
    }
  }
  const applyVisemes = map => {
    for (const [name, value] of Object.entries(map)) {
      if (!Number.isFinite(Number(value)) || Number(value) <= 0) continue
      if (!OCULUS_VISEMES.includes(name)) { loss.push('unknown-viseme:' + name); continue }
      if (variant === 'gnm-head') {
        addScaled(weights, VISEME_TO_GNM[name], value)
      } else {
        for (const [preset, scale] of Object.entries(VISEME_TO_BODY_PRESET[name] ?? {})) {
          addScaled(weights, GNM_BODY_EXPRESSION_PRESETS[preset], value * scale)
        }
      }
    }
  }
  if (Object.keys(visemeWeights).length) applyVisemes(visemeWeights)
  if (visemes) applyVisemes(visemes)
  for (const [name, value] of Object.entries(expressions.weights ?? {})) {
    if (!Number.isFinite(Number(value))) continue
    weights[name] = (weights[name] || 0) + Number(value)
  }
  return {weights, loss}
}

export function gnmBlinkWeights(variant, blinkL, blinkR) {
  const weights = {}
  const l = Math.max(0, Math.min(1, Number(blinkL) || 0))
  const r = Math.max(0, Math.min(1, Number(blinkR) || 0))
  if (l > 1e-4) addScaled(weights, variant === 'gnm-body' ? GNM_BODY_EXPRESSION_PRESETS.EyeBlinkL : GNM_HEAD_EXPRESSION_PRESETS.EyeBlinkL, l)
  if (r > 1e-4) addScaled(weights, variant === 'gnm-body' ? GNM_BODY_EXPRESSION_PRESETS.EyeBlinkR : GNM_HEAD_EXPRESSION_PRESETS.EyeBlinkR, r)
  return weights
}

export function gnmDictionary(variant = 'gnm-body') {
  const isBody = variant !== 'gnm-head'
  return {
    variant: isBody ? 'gnm-body' : 'gnm-head',
    bodyDials: GNM_BODY_DIAL_SPECS,
    bodyVolumes: GNM_BODY_VOLUME_SPECS,
    bodySculpt: GNM_BODY_SCULPT_SPECS,
    bodyPresets: Object.fromEntries(Object.entries(GNM_BODY_PRESETS).map(([id, preset]) => [id, {label: preset.label, proportions: preset.proportions}])),
    faceShape: GNM_FACE_SHAPE_SPECS,
    identityGroups: isBody
      ? ['GNM_Identity_skel_', 'GNM_Identity_body_', 'GNM_Identity_face_', 'GNM_Identity_teeth_', 'GNM_Identity_hand_', 'GNM_Identity_eyes_']
      : ['GNM_Identity_head_', 'GNM_Identity_eyes_', 'GNM_Identity_teeth_'],
    presets: isBody ? Object.keys(GNM_BODY_EXPRESSION_PRESETS) : Object.keys(GNM_HEAD_EXPRESSION_PRESETS),
    vrmPresets: [...VRM_EXPRESSION_PRESETS],
    arkit: isBody ? [] : [...ARKIT_52],
    tongue: isBody ? [] : [...GNM_TONGUE_5],
    visemes: [...OCULUS_VISEMES],
    vrmVisemes: [...VRM_VISEMES],
    facs: isBody ? [] : [...GNM_FACS_63],
    pcaExpression: isBody ? [] : [...GNM_HEAD_PCA],
    baselineMorphs: isBody ? GNM_BODY_BASELINE_MORPHS : null,
    lossNotes: isBody
      ? ['GNM Body exposes the 383-dim PCA expression space: presets are the 11 fitted PCA presets; ARKit and per-morph tongue maps require the GNM Head variant; talking previews blend PCA presets per viseme.']
      : ['GNM Head exposes 63 FACS-style morphs + 5 tongue morphs + 21 PCA expression targets and 170 GNM_Identity_head morphs: ARKit 52, VRM presets and Oculus 15 visemes map directly; body shaping uses the shared 48 Body_* morphs; hands/feet/attachments are the Liminara base.'],
  }
}

const GNM_MORPH_PATTERN = /^(?:Body_[A-Za-z0-9]+|BodyX_[A-Za-z0-9]+__[A-Za-z0-9]+|BodyH_[A-Za-z0-9_]+|GNM_Identity_(?:skel|body|face|head|teeth|hand|eyes)_[A-Za-z0-9_]+|GNM_(?:left|right)_eye_region_\d+|GNM_lower_face_region_\d+|GNM_tongue_(?:mean|\d+)|GNM_pupils_\d+)$/
export function isKnownGnmMorphName(name, variant = 'gnm-body') {
  if (typeof name !== 'string') return false
  if (variant === 'gnm-head' && GNM_FACS_SET.has(name)) return true
  return GNM_MORPH_PATTERN.test(name)
}
