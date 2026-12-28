// Liminara 188-bone rig -> VRM 1.0 humanoid bone map (55 bones).
// Liminara is CC-BY-4.0 (BlackProject); VRM 1.0 humanoid vocabulary mirrors
// three-vrm 3.6.1. Every bone exists in the installed Liminara GLB skeleton
// and sits in the natural parent chain (middle finger bones included: they
// carry no direct vertex weights but drive the weighted distal bones).
import {VRM1_HUMANOID_BONES, VRM_REQUIRED_BONES, validateVrmHumanoid} from './vrm.js'

export const LIMINARA_VRM_HUMANOID = Object.freeze({
  hips: 'hip_03',
  spine: 'abdomenLower_037',
  chest: 'abdomenUpper_038',
  upperChest: 'chestUpper_040',
  neck: 'neckLower_089',
  head: 'head_091',
  leftEye: 'lEye_0165',
  rightEye: 'rEye_0166',
  jaw: 'lowerJaw_093',
  leftUpperLeg: 'lThighBend_05',
  leftLowerLeg: 'lShin_07',
  leftFoot: 'lFoot_08',
  leftToes: 'lToe_010',
  rightUpperLeg: 'rThighBend_021',
  rightLowerLeg: 'rShin_023',
  rightFoot: 'rFoot_024',
  rightToes: 'rToe_026',
  leftShoulder: 'lCollar_041',
  leftUpperArm: 'lShldrBend_042',
  leftLowerArm: 'lForearmBend_044',
  leftHand: 'lHand_046',
  rightShoulder: 'rCollar_066',
  rightUpperArm: 'rShldrBend_067',
  rightLowerArm: 'rForearmBend_069',
  rightHand: 'rHand_071',
  leftThumbMetacarpal: 'lThumb1_047',
  leftThumbProximal: 'lThumb2_048',
  leftThumbDistal: 'lThumb3_049',
  leftIndexProximal: 'lIndex1_051',
  leftIndexIntermediate: 'lIndex2_052',
  leftIndexDistal: 'lIndex3_053',
  leftMiddleProximal: 'lMid1_055',
  leftMiddleIntermediate: 'lMid2_056',
  leftMiddleDistal: 'lMid3_057',
  leftRingProximal: 'lRing1_059',
  leftRingIntermediate: 'lRing2_060',
  leftRingDistal: 'lRing3_061',
  leftLittleProximal: 'lPinky1_063',
  leftLittleIntermediate: 'lPinky2_064',
  leftLittleDistal: 'lPinky3_065',
  rightThumbMetacarpal: 'rThumb1_072',
  rightThumbProximal: 'rThumb2_073',
  rightThumbDistal: 'rThumb3_074',
  rightIndexProximal: 'rIndex1_076',
  rightIndexIntermediate: 'rIndex2_077',
  rightIndexDistal: 'rIndex3_078',
  rightMiddleProximal: 'rMid1_080',
  rightMiddleIntermediate: 'rMid2_081',
  rightMiddleDistal: 'rMid3_082',
  rightRingProximal: 'rRing1_084',
  rightRingIntermediate: 'rRing2_00',
  rightRingDistal: 'rRing3_01',
  rightLittleProximal: 'rPinky1_086',
  rightLittleIntermediate: 'rPinky2_087',
  rightLittleDistal: 'rPinky3_088',
})

export const LIMINARA_VRM_BONE_NAMES = Object.freeze(Object.values(LIMINARA_VRM_HUMANOID))
export const LIMINARA_EXTRA_STRUCTURAL_BONES = Object.freeze([
  'chestLower_039', 'neckUpper_090', 'lShldrTwist_043', 'lForearmTwist_045', 'rShldrTwist_068', 'rForearmTwist_070',
  'lThighTwist_06', 'rThighTwist_022', 'lMetatarsals_09', 'rMetatarsals_025',
])

export function looksLikeLiminaraRig(bones = []) {
  const set = new Set(bones)
  return set.has('hip_03') && set.has('lThumb1_047') && set.has('rPinky3_088') && set.has('head_091')
}

export function liminaraHumanoidFor(bones = []) {
  const set = new Set(bones)
  if (!looksLikeLiminaraRig(bones)) {
    return {humanoid: {}, validation: {ok: false, presentCount: 0, missingRequired: [...VRM_REQUIRED_BONES], unknown: []}, missingFromRig: [...VRM1_HUMANOID_BONES], source: 'none'}
  }
  const humanoid = {}
  const missingFromRig = []
  for (const bone of VRM1_HUMANOID_BONES) {
    const joint = LIMINARA_VRM_HUMANOID[bone]
    if (set.has(joint)) humanoid[bone] = joint
    else missingFromRig.push(bone)
  }
  return {humanoid, validation: validateVrmHumanoid(humanoid), missingFromRig, source: 'liminara'}
}
