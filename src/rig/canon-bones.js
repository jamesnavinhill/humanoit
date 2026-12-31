// Legacy Canon skeleton (GNM-flavoured prototype) — kept as a compatibility
// shim. Canon v2 over the native MHR skeleton lives in canon-mhr.js and is
// the source of truth for the MHR stack.
//
// Definition counts (must match runtime exactly):
//   body   25  - spine, neck, head, clavicles, scapula, arms, legs, feet
//   hands  40  - 5 digits x 4 bones x 2 hands (thumb_01..04 included)
//   face   15  - jaw, eyes, brows, cheeks, nose, mouth corners, lips, tongue
//   jiggle 11  - soft-tissue physics definitions (actual bones added Phase 4)
//   total  91
//
// No Three.js dependency: adapters, exporters and scripts can read it cheaply.

const defs = [];
const index = new Map();
function bone(name, parentName, position) {
  const parent = parentName == null ? -1 : index.get(parentName);
  if (parentName != null && parent === undefined) throw new Error('Unknown parent ' + parentName + ' for ' + name);
  index.set(name, defs.length);
  defs.push({name, parent, position});
}
// Body (25)
bone('hips', null, [0, 0.95, 0]);
bone('spine', 'hips', [0, 0.11, 0]);
bone('spine1', 'spine', [0, 0.11, 0]);
bone('spine2', 'spine1', [0, 0.11, 0]);
bone('spine3', 'spine2', [0, 0.12, 0]);
bone('neck', 'spine3', [0, 0.08, 0]);
bone('head', 'neck', [0, 0.10, 0]);
bone('clavicle_l', 'spine3', [-0.15, 0.03, 0]);
bone('clavicle_r', 'spine3', [0.15, 0.03, 0]);
bone('scapula_l', 'clavicle_l', [-0.03, -0.03, 0]);
bone('scapula_r', 'clavicle_r', [0.03, -0.03, 0]);
bone('upperarm_l', 'scapula_l', [-0.18, 0, 0]);
bone('upperarm_r', 'scapula_r', [0.18, 0, 0]);
bone('lowerarm_l', 'upperarm_l', [-0.25, 0, 0]);
bone('lowerarm_r', 'upperarm_r', [0.25, 0, 0]);
bone('hand_l', 'lowerarm_l', [-0.10, 0, 0]);
bone('hand_r', 'lowerarm_r', [0.10, 0, 0]);
bone('thigh_l', 'hips', [-0.09, -0.05, 0]);
bone('thigh_r', 'hips', [0.09, -0.05, 0]);
bone('calf_l', 'thigh_l', [0, -0.42, 0]);
bone('calf_r', 'thigh_r', [0, -0.42, 0]);
bone('foot_l', 'calf_l', [0, -0.42, 0.02]);
bone('foot_r', 'calf_r', [0, -0.42, 0.02]);
bone('toe_base_l', 'foot_l', [0, -0.03, 0.11]);
bone('toe_base_r', 'foot_r', [0, -0.03, 0.11]);

// Hands (40): 5 digits x 4 bones x 2 sides. Thumb: 01 metacarpal, 02 proximal,
// 03 intermediate, 04 distal. Others: 01 metacarpal, 02 proximal, 03
// intermediate, 04 distal.
const fingerOffsets = {
  thumb: [[-0.015, 0, 0.025], [-0.022, 0, 0.012], [-0.018, 0, 0.006], [-0.015, 0, 0.002]],
  index: [[-0.018, 0, 0.022], [-0.028, 0, 0], [-0.018, 0, 0], [-0.015, 0, 0]],
  middle: [[-0.018, 0, 0.006], [-0.032, 0, 0], [-0.020, 0, 0], [-0.017, 0, 0]],
  ring: [[-0.017, 0, -0.012], [-0.029, 0, -0.003], [-0.018, 0, -0.002], [-0.015, 0, 0]],
  pinky: [[-0.015, 0, -0.028], [-0.022, 0, -0.008], [-0.015, 0, -0.004], [-0.012, 0, 0]],
};
for (const side of ['l', 'r']) {
  const sign = side === 'l' ? 1 : -1;
  for (const digit of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
    for (let n = 1; n <= 4; n++) {
      const parent = n === 1 ? `hand_${side}` : `${digit}_0${n - 1}_${side}`;
      const o = fingerOffsets[digit][n - 1];
      bone(`${digit}_0${n}_${side}`, parent, [o[0] * sign, o[1], o[2]]);
    }
  }
}

// Face (15)
bone('jaw', 'head', [0, -0.04, 0]);
bone('eye_l', 'head', [-0.035, 0.02, 0.055]);
bone('eye_r', 'head', [0.035, 0.02, 0.055]);
bone('brow_l', 'head', [-0.035, 0.05, 0.045]);
bone('brow_r', 'head', [0.035, 0.05, 0.045]);
bone('cheek_l', 'head', [-0.045, -0.005, 0.05]);
bone('cheek_r', 'head', [0.045, -0.005, 0.05]);
bone('nose', 'head', [0, 0, 0.075]);
bone('mouth_corner_l', 'jaw', [-0.025, -0.02, 0.06]);
bone('mouth_corner_r', 'jaw', [0.025, -0.02, 0.06]);
bone('lip_upper_l', 'jaw', [-0.015, -0.005, 0.07]);
bone('lip_upper_r', 'jaw', [0.015, -0.005, 0.07]);
bone('lip_lower_l', 'jaw', [-0.015, -0.03, 0.07]);
bone('lip_lower_r', 'jaw', [0.015, -0.03, 0.07]);
bone('tongue', 'jaw', [0, -0.035, 0.065]);

// Jiggle / soft-tissue definitions (11)
bone('jiggle_breast_l', 'clavicle_l', [-0.10, -0.08, 0.03]);
bone('jiggle_breast_r', 'clavicle_r', [0.10, -0.08, 0.03]);
bone('jiggle_belly', 'spine', [0, 0.06, 0.08]);
bone('jiggle_butt_l', 'hips', [-0.08, -0.08, -0.07]);
bone('jiggle_butt_r', 'hips', [0.08, -0.08, -0.07]);
bone('jiggle_thigh_l', 'thigh_l', [0, -0.20, 0.02]);
bone('jiggle_thigh_r', 'thigh_r', [0, -0.20, 0.02]);
bone('jiggle_calf_l', 'calf_l', [0, -0.22, -0.01]);
bone('jiggle_calf_r', 'calf_r', [0, -0.22, -0.01]);
bone('jiggle_arm_l', 'lowerarm_l', [0, -0.08, 0]);
bone('jiggle_arm_r', 'lowerarm_r', [0, -0.08, 0]);

export const canonBones = defs;
export const canonBoneCount = canonBones.length;
export const canonBoneNames = canonBones.map((b) => b.name);
export const canonBoneParents = canonBones.map((b) => b.parent);
export const canonBoneIndex = Object.fromEntries(canonBones.map((b, i) => [b.name, i]));
export const CANON_ROOT = 'hips';

export const CANON_GROUP_COUNTS = Object.freeze({body: 25, hands: 40, face: 15, jiggle: 11});
const isFinger = (name) => /^(thumb|index|middle|ring|pinky)_0[1-4]_[lr]$/.test(name);
export const canonGroups = Object.freeze({
  body: Object.freeze(canonBoneNames.slice(0, CANON_GROUP_COUNTS.body)),
  hands: Object.freeze(canonBoneNames.filter(isFinger)),
  face: Object.freeze(canonBoneNames.filter((n) => /^(jaw|eye_[lr]|brow_[lr]|cheek_[lr]|nose|mouth_corner_[lr]|lip_(upper|lower)_[lr]|tongue)$/.test(n))),
  jiggle: Object.freeze(canonBoneNames.filter((n) => n.startsWith('jiggle_'))),
});
