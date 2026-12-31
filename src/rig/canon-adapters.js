// Thin bone-map adapters. Each adapter maps canon bone names -> external
// bone names for a known skeleton (Mixamo, Godot, UE5, Humanoit, etc.)
// and back again. Only bones that differ between skeletons need an entry.
// Use these for retargeting, import/export and Humanoit engine bridging.

import {canonBoneNames, canonBoneIndex} from './canon-bones.js';

// ------------------------------------------------------------
// Mixamo (mixamorig* naming, FBX-style)
// ------------------------------------------------------------
export const canonToMixamo = {
  // Body
  hips:'mixamorigHips',
  spine:'mixamorigSpine',
  spine1:'mixamorigSpine1',
  spine2:'mixamorigSpine2',
  spine3:'mixamorigUpperChest',
  neck:'mixamorigNeck',
  head:'mixamorigHead',
  clavicle_l:'mixamorigLeftShoulder',
  clavicle_r:'mixamorigRightShoulder',
  upperarm_l:'mixamorigLeftUpArm',
  upperarm_r:'mixamorigRightUpArm',
  lowerarm_l:'mixamorigLeftLowerArm',
  lowerarm_r:'mixamorigRightLowerArm',
  hand_l:'mixamorigLeftHand',
  hand_r:'mixamorigRightHand',
  thigh_l:'mixamorigLeftUpLeg',
  thigh_r:'mixamorigRightUpLeg',
  calf_l:'mixamorigLeftLeg',
  calf_r:'mixamorigRightLeg',
  foot_l:'mixamorigLeftFoot',
  foot_r:'mixamorigRightFoot',
  toe_base_l:'mixamorigLeftToeBase',
  toe_base_r:'mixamorigRightToeBase',
};

// Mixamo finger names (mixamorigLeftHandThumb1..4, Index1..4, etc.)
export const mixamoFingers = {
  l: {
    thumb_01:'mixamorigLeftHandThumb1',
    thumb_02:'mixamorigLeftHandThumb2',
    thumb_03:'mixamorigLeftHandThumb3',
    thumb_04:'mixamorigLeftHandThumb4',
    index_01:'mixamorigLeftHandIndex1',
    index_02:'mixamorigLeftHandIndex2',
    index_03:'mixamorigLeftHandIndex3',
    index_04:'mixamorigLeftHandIndex4',
    middle_01:'mixamorigLeftHandMiddle1',
    middle_02:'mixamorigLeftHandMiddle2',
    middle_03:'mixamorigLeftHandMiddle3',
    middle_04:'mixamorigLeftHandMiddle4',
    ring_01:'mixamorigLeftHandRing1',
    ring_02:'mixamorigLeftHandRing2',
    ring_03:'mixamorigLeftHandRing3',
    ring_04:'mixamorigLeftHandRing4',
    pinky_01:'mixamorigLeftHandPinky1',
    pinky_02:'mixamorigLeftHandPinky2',
    pinky_03:'mixamorigLeftHandPinky3',
    pinky_04:'mixamorigLeftHandPinky4',
  },
  r: {
    thumb_01:'mixamorigRightHandThumb1',
    thumb_02:'mixamorigRightHandThumb2',
    thumb_03:'mixamorigRightHandThumb3',
    thumb_04:'mixamorigRightHandThumb4',
    index_01:'mixamorigRightHandIndex1',
    index_02:'mixamorigRightHandIndex2',
    index_03:'mixamorigRightHandIndex3',
    index_04:'mixamorigRightHandIndex4',
    middle_01:'mixamorigRightHandMiddle1',
    middle_02:'mixamorigRightHandMiddle2',
    middle_03:'mixamorigRightHandMiddle3',
    middle_04:'mixamorigRightHandMiddle4',
    ring_01:'mixamorigRightHandRing1',
    ring_02:'mixamorigRightHandRing2',
    ring_03:'mixamorigRightHandRing3',
    ring_04:'mixamorigRightHandRing4',
    pinky_01:'mixamorigRightHandPinky1',
    pinky_02:'mixamorigRightHandPinky2',
    pinky_03:'mixamorigRightHandPinky3',
    pinky_04:'mixamorigRightHandPinky4',
  },
};

for (const [side, fingers] of Object.entries(mixamoFingers)) {
  for (const [canon, external] of Object.entries(fingers)) {
    canonToMixamo[canon + '_' + side] = external;
  }
}

// ------------------------------------------------------------
// Godot Humanoid
// ------------------------------------------------------------
export const canonToGodot = {
  // Body
  hips:'Hips',
  spine:'Spine',
  spine1:'Chest',
  spine2:'UpperChest',
  neck:'Neck',
  head:'Head',
  clavicle_l:'LeftShoulder',
  clavicle_r:'RightShoulder',
  upperarm_l:'LeftUpperArm',
  upperarm_r:'RightUpperArm',
  lowerarm_l:'LeftLowerArm',
  lowerarm_r:'RightLowerArm',
  hand_l:'LeftHand',
  hand_r:'RightHand',
  thigh_l:'LeftUpperLeg',
  thigh_r:'RightUpperLeg',
  calf_l:'LeftLowerLeg',
  calf_r:'RightLowerLeg',
  foot_l:'LeftFoot',
  foot_r:'RightFoot',
  toe_base_l:'LeftToes',
  toe_base_r:'RightToes',
};

// Godot finger names (canonical phalanx names: Metacarpal/Proximal/Distal)
export const godotPhalanx = {
  Thumb: ['Metacarpal','Proximal','Distal'],
  default: ['Proximal','Intermediate','Distal'],
};

export const godotFingerOrder = ['Thumb','Index','Middle','Ring','Pinky'];
export const godotSideMap = {l:'Left', r:'Right'};

for (const side of ['l','r']) {
  const godotSide = godotSideMap[side];
  // Thumb: thumb_01=metacarpal, thumb_02=proximal, thumb_03=distal
  canonToGodot[`thumb_01_${side}`] = godotSide + 'HandMetacarpal';
  canonToGodot[`thumb_02_${side}`] = godotSide + 'HandThumb2';
  canonToGodot[`thumb_03_${side}`] = godotSide + 'HandThumb3';
  for (const digit of ['Index','Middle','Ring','Pinky']) {
    const d = digit.toLowerCase();
    canonToGodot[`${d}_01_${side}`] = godotSide + 'HandMetacarpal';
    canonToGodot[`${d}_02_${side}`] = godotSide + 'Hand' + digit + '2';
    canonToGodot[`${d}_03_${side}`] = godotSide + 'Hand' + digit + '3';
    canonToGodot[`${d}_04_${side}`] = godotSide + 'Hand' + digit + '4';
  }
}

// ------------------------------------------------------------
// UE5 Mannequin
// ------------------------------------------------------------
export const canonToUe5 = {
  // Body
  hips:'pelvis',
  spine:'spine_01',
  spine1:'spine_02',
  spine2:'spine_03',
  spine3:'spine_04',
  neck:'neck_01',
  head:'head',
  clavicle_l:'clavicle_l',
  clavicle_r:'clavicle_r',
  upperarm_l:'upperarm_l',
  upperarm_r:'upperarm_r',
  lowerarm_l:'lowerarm_l',
  lowerarm_r:'lowerarm_r',
  hand_l:'hand_l',
  hand_r:'hand_r',
  thigh_l:'thigh_l',
  thigh_r:'thigh_r',
  calf_l:'calf_l',
  calf_r:'calf_r',
  foot_l:'foot_l',
  foot_r:'foot_r',
  toe_base_l:'ball_l',
  toe_base_r:'ball_r',
};

export const ue5Fingers = {
  l: {
    thumb_01:'thumb_01_l',
    thumb_02:'thumb_02_l',
    thumb_03:'thumb_03_l',
    index_01:'index_01_l',
    index_02:'index_02_l',
    index_03:'index_03_l',
    index_04:'index_04_l',
    middle_01:'middle_01_l',
    middle_02:'middle_02_l',
    middle_03:'middle_03_l',
    middle_04:'middle_04_l',
    ring_01:'ring_01_l',
    ring_02:'ring_02_l',
    ring_03:'ring_03_l',
    ring_04:'ring_04_l',
    pinky_01:'pinky_01_l',
    pinky_02:'pinky_02_l',
    pinky_03:'pinky_03_l',
    pinky_04:'pinky_04_l',
  },
  r: {
    thumb_01:'thumb_01_r',
    thumb_02:'thumb_02_r',
    thumb_03:'thumb_03_r',
    index_01:'index_01_r',
    index_02:'index_02_r',
    index_03:'index_03_r',
    index_04:'index_04_r',
    middle_01:'middle_01_r',
    middle_02:'middle_02_r',
    middle_03:'middle_03_r',
    middle_04:'middle_04_r',
    ring_01:'ring_01_r',
    ring_02:'ring_02_r',
    ring_03:'ring_03_r',
    ring_04:'ring_04_r',
    pinky_01:'pinky_01_r',
    pinky_02:'pinky_02_r',
    pinky_03:'pinky_03_r',
    pinky_04:'pinky_04_r',
  },
};

for (const [side, fingers] of Object.entries(ue5Fingers)) {
  for (const [canon, external] of Object.entries(fingers)) {
    canonToUe5[canon + '_' + side] = external;
  }
}

// ------------------------------------------------------------
// Humanoit / Momentum Human Rig (MHR) naming
// ------------------------------------------------------------
export const canonToHumanoit = {
  // Body
  hips:'hips',
  spine:'spine_01',
  spine1:'spine_02',
  spine2:'spine_03',
  spine3:'chest',
  neck:'neck',
  head:'head',
  clavicle_l:'clavicle_l',
  clavicle_r:'clavicle_r',
  upperarm_l:'upperarm_l',
  upperarm_r:'upperarm_r',
  lowerarm_l:'lowerarm_l',
  lowerarm_r:'lowerarm_r',
  hand_l:'hand_l',
  hand_r:'hand_r',
  thigh_l:'thigh_l',
  thigh_r:'thigh_r',
  calf_l:'calf_l',
  calf_r:'calf_r',
  foot_l:'foot_l',
  foot_r:'foot_r',
  toe_base_l:'toe_base_l',
  toe_base_r:'toe_base_r',
};

export const humanoitFingers = {
  l: {
    thumb_01:'thumb_metacarpal_l',
    thumb_02:'thumb_01_l',
    thumb_03:'thumb_02_l',
    index_01:'index_metacarpal_l',
    index_02:'index_01_l',
    index_03:'index_02_l',
    index_04:'index_03_l',
    middle_01:'middle_metacarpal_l',
    middle_02:'middle_01_l',
    middle_03:'middle_02_l',
    middle_04:'middle_03_l',
    ring_01:'ring_metacarpal_l',
    ring_02:'ring_01_l',
    ring_03:'ring_02_l',
    ring_04:'ring_03_l',
    pinky_01:'pinky_metacarpal_l',
    pinky_02:'pinky_01_l',
    pinky_03:'pinky_02_l',
    pinky_04:'pinky_03_l',
  },
  r: {
    thumb_01:'thumb_metacarpal_r',
    thumb_02:'thumb_01_r',
    thumb_03:'thumb_02_r',
    index_01:'index_metacarpal_r',
    index_02:'index_01_r',
    index_03:'index_02_r',
    index_04:'index_03_r',
    middle_01:'middle_metacarpal_r',
    middle_02:'middle_01_r',
    middle_03:'middle_02_r',
    middle_04:'middle_03_r',
    ring_01:'ring_metacarpal_r',
    ring_02:'ring_01_r',
    ring_03:'ring_02_r',
    ring_04:'ring_03_r',
    pinky_01:'pinky_metacarpal_r',
    pinky_02:'pinky_01_r',
    pinky_03:'pinky_02_r',
    pinky_04:'pinky_03_r',
  },
};

for (const [side, fingers] of Object.entries(humanoitFingers)) {
  for (const [canon, external] of Object.entries(fingers)) {
    canonToHumanoit[canon + '_' + side] = external;
  }
}

// ------------------------------------------------------------
// Face and jiggle bones are canon-specific (no external standard).
// Adapters leave them unmapped - they're handled by the canon rig itself.
// ------------------------------------------------------------

// ------------------------------------------------------------
// Adapter registry
// ------------------------------------------------------------
export const adapters = {
  mixamo: canonToMixamo,
  godot: canonToGodot,
  ue5: canonToUe5,
  humanoit: canonToHumanoit,
};

// Adapter ids
export const adapterIds = Object.keys(adapters);

// Map a single canon bone name to an external name for a given adapter.
// Returns null when no mapping exists (adapter edge case).
export function canonToExternal(canonName, adapterId) {
  const adapter = adapters[adapterId];
  if (!adapter) return null;
  return adapter[canonName] ?? null;
}

// Map external -> canon for a given adapter (inverse lookup).
export function externalToCanon(externalName, adapterId) {
  const adapter = adapters[adapterId];
  if (!adapter) return null;
  for (const [canon, external] of Object.entries(adapter)) {
    if (external === externalName) return canon;
  }
  return null;
}

// List canon bones that have no mapping for a given adapter (edge cases).
export function unmappedBones(adapterId) {
  const adapter = adapters[adapterId];
  if (!adapter) return canonBoneNames.slice();
  return canonBoneNames.filter(n => !(n in adapter));
}

// Game-engine adapter required sets. Face and jiggle bones are Canon-specific
// controllers, not game-engine humanoid bones, so they are not required by
// these adapters. Scapula has no counterpart on the legacy target skeletons;
// thumb_04 exists only where the external skeleton has four thumb bones.
const LEGACY_BODY_REQUIRED = ['hips', 'spine', 'spine1', 'spine2', 'spine3', 'neck', 'head',
  'clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r',
  'hand_l', 'hand_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'toe_base_l', 'toe_base_r'];
const LEGACY_HAND_REQUIRED = canonBoneNames.filter(n => /^(thumb|index|middle|ring|pinky)_0[1-4]_[lr]$/.test(n));
const LEGACY_SPECS = {
  mixamo: {
    required: [...LEGACY_BODY_REQUIRED, ...LEGACY_HAND_REQUIRED],
    unsupported: ['scapula_l', 'scapula_r'],
  },
  godot: {
    required: [...LEGACY_BODY_REQUIRED, ...LEGACY_HAND_REQUIRED],
    // legacy Canon has 4 spine segments after hips; Godot's profile has 3
    unsupported: ['scapula_l', 'scapula_r', 'spine3', 'thumb_04_l', 'thumb_04_r'],
  },
  ue5: {
    required: [...LEGACY_BODY_REQUIRED, ...LEGACY_HAND_REQUIRED],
    unsupported: ['scapula_l', 'scapula_r', 'thumb_04_l', 'thumb_04_r'],
  },
  humanoit: {
    required: [...LEGACY_BODY_REQUIRED, ...LEGACY_HAND_REQUIRED],
    unsupported: ['scapula_l', 'scapula_r', 'thumb_04_l', 'thumb_04_r'],
  },
};
export const adapterSpecs = LEGACY_SPECS;

// Check coverage of every required bone for a legacy adapter. Every required
// bone must be either mapped or explicitly listed as unsupported.
export function adapterCoverage(adapterId) {
  const adapter = adapters[adapterId];
  const spec = LEGACY_SPECS[adapterId];
  if (!adapter || !spec) throw new Error('Unknown legacy Canon adapter: ' + adapterId);
  const unsupported = spec.required.filter((name) => spec.unsupported.includes(name));
  const missing = spec.required.filter((name) => !(name in adapter) && !spec.unsupported.includes(name));
  const mapped = spec.required.length - unsupported.length - missing.length;
  return {
    total: spec.required.length,
    mapped,
    unsupported: unsupported.length,
    unsupportedNames: unsupported,
    missing,
    ok: missing.length === 0,
  };
}
