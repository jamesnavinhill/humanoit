// OpenXR joint names (Khronos OpenXR hand/body tracking vocabulary) -> VRM 1.0
// humanoid hub. The official GNM Body skeleton is exported by the upstream
// openxr_avatar exporter with these joint names: hips, spine_1..3, neck, head,
// left_eye/right_eye, shoulder/arm/elbow/hand per side, thumb_1..3 and
// index/middle/ring/pinky_1..3 per hand (+ _4 fingertips), leg/knee/foot/toe_base
// per side. Standard name table only; no solver (kernel seam: rig.humanoid.*).
import {VRM1_HUMANOID_BONES, VRM_REQUIRED_BONES, validateVrmHumanoid} from './vrm.js'

const finger = (side, hand) => ({
  [side + 'ThumbMetacarpal']: hand + '_thumb_1',
  [side + 'ThumbProximal']: hand + '_thumb_2',
  [side + 'ThumbDistal']: hand + '_thumb_3',
  [side + 'IndexProximal']: hand + '_index_1',
  [side + 'IndexIntermediate']: hand + '_index_2',
  [side + 'IndexDistal']: hand + '_index_3',
  [side + 'MiddleProximal']: hand + '_middle_1',
  [side + 'MiddleIntermediate']: hand + '_middle_2',
  [side + 'MiddleDistal']: hand + '_middle_3',
  [side + 'RingProximal']: hand + '_ring_1',
  [side + 'RingIntermediate']: hand + '_ring_2',
  [side + 'RingDistal']: hand + '_ring_3',
  [side + 'LittleProximal']: hand + '_pinky_1',
  [side + 'LittleIntermediate']: hand + '_pinky_2',
  [side + 'LittleDistal']: hand + '_pinky_3',
})

export const OPENXR_VRM_HUMANOID = Object.freeze({
  hips: 'hips',
  spine: 'spine_1',
  chest: 'spine_2',
  upperChest: 'spine_3',
  neck: 'neck',
  head: 'head',
  leftEye: 'left_eye',
  rightEye: 'right_eye',
  leftUpperLeg: 'left_leg',
  leftLowerLeg: 'left_knee',
  leftFoot: 'left_foot',
  leftToes: 'left_toe_base',
  rightUpperLeg: 'right_leg',
  rightLowerLeg: 'right_knee',
  rightFoot: 'right_foot',
  rightToes: 'right_toe_base',
  leftShoulder: 'left_shoulder',
  leftUpperArm: 'left_arm',
  leftLowerArm: 'left_elbow',
  leftHand: 'left_hand',
  rightShoulder: 'right_shoulder',
  rightUpperArm: 'right_arm',
  rightLowerArm: 'right_elbow',
  rightHand: 'right_hand',
  ...finger('left', 'left_hand'),
  ...finger('right', 'right_hand'),
})

// Finger segment 4 joints are fingertips with no VRM 1.0 counterpart (zero
// weighted vertices in the official GNM Body skin); recorded loss, not silent.
export const OPENXR_DROPPED_JOINTS = Object.freeze([
  'avatar_root',
  ...['left', 'right'].flatMap(side => ['thumb', 'index', 'middle', 'ring', 'pinky'].map(f => side + '_hand_' + f + '_4')),
])

export const OPENXR_LOSS_NOTES = Object.freeze([
  'OpenXR finger segment 4 joints are fingertips with no VRM 1.0 counterpart and are dropped on retarget.',
  'The GNM Body skeleton has no jaw joint; the VRM 1.0 jaw bone is absent from its humanoid map.',
])

export function looksLikeOpenxrRig(bones = []) {
  const set = new Set(bones)
  return set.has('hips') && set.has('spine_1') && set.has('head') && set.has('left_hand_thumb_1') && set.has('right_toe_base')
}

export function openxrHumanoidFor(bones = []) {
  const set = new Set(bones)
  if (!looksLikeOpenxrRig(bones)) {
    return {humanoid: {}, validation: {ok: false, presentCount: 0, missingRequired: [...VRM_REQUIRED_BONES], unknown: []}, missingFromRig: [...VRM1_HUMANOID_BONES], source: 'none'}
  }
  const humanoid = {}
  const missingFromRig = []
  for (const bone of VRM1_HUMANOID_BONES) {
    const joint = OPENXR_VRM_HUMANOID[bone]
    if (set.has(joint)) humanoid[bone] = joint
    else missingFromRig.push(bone)
  }
  return {humanoid, validation: validateVrmHumanoid(humanoid), missingFromRig, source: 'openxr'}
}
