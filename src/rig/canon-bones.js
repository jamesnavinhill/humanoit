// The Canon rig: one skeleton combining face, body, hands, feet and jiggle
// into a single hierarchy.
//
// Bone count is whatever the anatomy requires (~91). The number was never a
// target - it's a consequence of including every standard joint group.
//
// Bone names are canonical, lowercase-with-underscores. Parents are the
// index into the bones array. -1 is the world root. Position is the bone's
// default local offset from its parent (meters), giving a visible T-pose.
//
// Hand naming follows the UE5 / Handcraft canonical:
//   thumb: thumb_01 (metacarpal), thumb_02 (proximal), thumb_03 (distal)
//   other fingers: finger_01 (metacarpal), finger_02 (proximal),
//   finger_03 (intermediate), finger_04 (distal)
// Metacarpals are animated joints, not rests.
//
// Groups:
//   body   - spine, neck, head, clavicles, scapula, arms, legs, feet (25)
//   hands  - 5 fingers x 4 bones x 2 hands (40)
//   face   - jaw, eyes, brows, cheeks, nose, mouth corners, lips, tongue (15)
//   jiggle - soft-tissue physics bones driven by parent body motion (11)
//
// This file has no Three.js dependency so adapters, exporters and scripts
// can read it cheaply.

export const canonBones = [
  // ------------------------------------------------------------
  // Body (25): indices 0-24
  // ------------------------------------------------------------
  {name:'hips',           parent:-1, position:[0, 0.95, 0]},        // 0
  {name:'spine',          parent:0,  position:[0, 0.11, 0]},        // 1
  {name:'spine1',         parent:1,  position:[0, 0.11, 0]},        // 2
  {name:'spine2',         parent:2,  position:[0, 0.11, 0]},        // 3
  {name:'spine3',         parent:3,  position:[0, 0.12, 0]},        // 4
  {name:'neck',           parent:4,  position:[0, 0.08, 0]},        // 5
  {name:'head',           parent:5,  position:[0, 0.10, 0]},        // 6
  {name:'clavicle_l',     parent:4,  position:[-0.15, 0.03, 0]},    // 7
  {name:'clavicle_r',     parent:4,  position:[ 0.15, 0.03, 0]},    // 8
  {name:'scapula_l',      parent:7,  position:[-0.03, -0.03, 0]},   // 9
  {name:'scapula_r',      parent:8,  position:[ 0.03, -0.03, 0]},   // 10
  {name:'upperarm_l',     parent:9,  position:[-0.18, 0, 0]},       // 11
  {name:'upperarm_r',     parent:10, position:[ 0.18, 0, 0]},       // 12
  {name:'lowerarm_l',     parent:11, position:[-0.25, 0, 0]},       // 13
  {name:'lowerarm_r',     parent:12, position:[ 0.25, 0, 0]},       // 14
  {name:'hand_l',         parent:13, position:[-0.10, 0, 0]},       // 15
  {name:'hand_r',         parent:14, position:[ 0.10, 0, 0]},       // 16
  {name:'thigh_l',        parent:0,  position:[-0.09, -0.05, 0]},   // 17
  {name:'thigh_r',        parent:0,  position:[ 0.09, -0.05, 0]},   // 18
  {name:'calf_l',         parent:17, position:[0, -0.42, 0]},       // 19
  {name:'calf_r',         parent:18, position:[0, -0.42, 0]},       // 20
  {name:'foot_l',         parent:19, position:[0, -0.42, 0.02]},    // 21
  {name:'foot_r',         parent:20, position:[0, -0.42, 0.02]},    // 22
  {name:'toe_base_l',     parent:21, position:[0, -0.03, 0.11]},    // 23
  {name:'toe_base_r',     parent:22, position:[0, -0.03, 0.11]},    // 24

  // ------------------------------------------------------------
  // Hands (40): indices 25-64
  // 5 fingers x 4 bones x 2 hands.
  // Thumb: thumb_01 (metacarpal), thumb_02 (proximal), thumb_03 (distal)
  // Others: finger_01 (metacarpal), finger_02 (proximal),
  //         finger_03 (intermediate), finger_04 (distal)
  // Fingers extend outward along the arm axis (-X left, +X right).
  // ------------------------------------------------------------
  // Left hand (parent = hand_l = index 15)
  {name:'thumb_01_l',     parent:15, position:[-0.015, 0, 0.025]},  // 25
  {name:'thumb_02_l',     parent:25, position:[-0.022, 0, 0.012]},  // 26
  {name:'thumb_03_l',     parent:26, position:[-0.018, 0, 0.006]},  // 27
  {name:'index_01_l',     parent:15, position:[-0.018, 0, 0.022]},  // 28
  {name:'index_02_l',     parent:28, position:[-0.028, 0, 0]},      // 29
  {name:'index_03_l',     parent:29, position:[-0.018, 0, 0]},      // 30
  {name:'index_04_l',     parent:30, position:[-0.015, 0, 0]},      // 31
  {name:'middle_01_l',    parent:15, position:[-0.018, 0, 0.006]},  // 32
  {name:'middle_02_l',    parent:32, position:[-0.032, 0, 0]},      // 33
  {name:'middle_03_l',    parent:33, position:[-0.020, 0, 0]},      // 34
  {name:'middle_04_l',    parent:34, position:[-0.017, 0, 0]},      // 35
  {name:'ring_01_l',      parent:15, position:[-0.017, 0, -0.012]}, // 36
  {name:'ring_02_l',      parent:36, position:[-0.029, 0, -0.003]}, // 37
  {name:'ring_03_l',      parent:37, position:[-0.018, 0, -0.002]}, // 38
  {name:'ring_04_l',      parent:38, position:[-0.015, 0, 0]},      // 39
  {name:'pinky_01_l',     parent:15, position:[-0.015, 0, -0.028]}, // 40
  {name:'pinky_02_l',     parent:40, position:[-0.022, 0, -0.008]}, // 41
  {name:'pinky_03_l',     parent:41, position:[-0.015, 0, -0.004]}, // 42
  {name:'pinky_04_l',     parent:42, position:[-0.012, 0, 0]},      // 43

  // Right hand (parent = hand_r = index 16)
  {name:'thumb_01_r',     parent:16, position:[ 0.015, 0, 0.025]},  // 44
  {name:'thumb_02_r',     parent:44, position:[ 0.022, 0, 0.012]},  // 45
  {name:'thumb_03_r',     parent:45, position:[ 0.018, 0, 0.006]},  // 46
  {name:'index_01_r',     parent:16, position:[ 0.018, 0, 0.022]},  // 47
  {name:'index_02_r',     parent:47, position:[ 0.028, 0, 0]},      // 48
  {name:'index_03_r',     parent:48, position:[ 0.018, 0, 0]},      // 49
  {name:'index_04_r',     parent:49, position:[ 0.015, 0, 0]},      // 50
  {name:'middle_01_r',    parent:16, position:[ 0.018, 0, 0.006]},  // 51
  {name:'middle_02_r',    parent:51, position:[ 0.032, 0, 0]},      // 52
  {name:'middle_03_r',    parent:52, position:[ 0.020, 0, 0]},      // 53
  {name:'middle_04_r',    parent:53, position:[ 0.017, 0, 0]},      // 54
  {name:'ring_01_r',      parent:16, position:[ 0.017, 0, -0.012]}, // 55
  {name:'ring_02_r',      parent:55, position:[ 0.029, 0, -0.003]}, // 56
  {name:'ring_03_r',      parent:56, position:[ 0.018, 0, -0.002]}, // 57
  {name:'ring_04_r',      parent:57, position:[ 0.015, 0, 0]},      // 58
  {name:'pinky_01_r',     parent:16, position:[ 0.015, 0, -0.028]}, // 59
  {name:'pinky_02_r',     parent:59, position:[ 0.022, 0, -0.008]}, // 60
  {name:'pinky_03_r',     parent:60, position:[ 0.015, 0, -0.004]}, // 61
  {name:'pinky_04_r',     parent:61, position:[ 0.012, 0, 0]},      // 62

  // ------------------------------------------------------------
  // Face (15): indices 63-77 (all parented to head = 6, jaw children = 63)
  // ------------------------------------------------------------
  {name:'jaw',            parent:6,  position:[0, -0.04, 0]},       // 63
  {name:'eye_l',          parent:6,  position:[-0.035, 0.02, 0.055]}, // 64
  {name:'eye_r',          parent:6,  position:[ 0.035, 0.02, 0.055]}, // 65
  {name:'brow_l',         parent:6,  position:[-0.035, 0.05, 0.045]}, // 66
  {name:'brow_r',         parent:6,  position:[ 0.035, 0.05, 0.045]}, // 67
  {name:'cheek_l',        parent:6,  position:[-0.045, -0.005, 0.05]}, // 68
  {name:'cheek_r',        parent:6,  position:[ 0.045, -0.005, 0.05]}, // 69
  {name:'nose',           parent:6,  position:[0, 0.0, 0.075]},     // 70
  {name:'mouth_corner_l', parent:63, position:[-0.025, -0.02, 0.06]}, // 71
  {name:'mouth_corner_r', parent:63, position:[ 0.025, -0.02, 0.06]}, // 72
  {name:'lip_upper_l',    parent:63, position:[-0.015, -0.005, 0.07]}, // 73
  {name:'lip_upper_r',    parent:63, position:[ 0.015, -0.005, 0.07]}, // 74
  {name:'lip_lower_l',    parent:63, position:[-0.015, -0.03, 0.07]}, // 75
  {name:'lip_lower_r',    parent:63, position:[ 0.015, -0.03, 0.07]}, // 76
  {name:'tongue',         parent:63, position:[0, -0.035, 0.065]},  // 77

  // ------------------------------------------------------------
  // Jiggle / soft-tissue physics (11): indices 78-88
  // ------------------------------------------------------------
  {name:'jiggle_breast_l', parent:7,  position:[-0.10, -0.08, 0.03]}, // 78
  {name:'jiggle_breast_r', parent:8,  position:[ 0.10, -0.08, 0.03]}, // 79
  {name:'jiggle_belly',    parent:1,  position:[0, 0.06, 0.08]},      // 80
  {name:'jiggle_butt_l',   parent:0,  position:[-0.08, -0.08, -0.07]}, // 81
  {name:'jiggle_butt_r',   parent:0,  position:[ 0.08, -0.08, -0.07]}, // 82
  {name:'jiggle_thigh_l',  parent:17, position:[0, -0.20, 0.02]},     // 83
  {name:'jiggle_thigh_r',  parent:18, position:[0, -0.20, 0.02]},     // 84
  {name:'jiggle_calf_l',   parent:19, position:[0, -0.22, -0.01]},    // 85
  {name:'jiggle_calf_r',   parent:20, position:[0, -0.22, -0.01]},    // 86
  {name:'jiggle_arm_l',    parent:13, position:[0, -0.08, 0]},        // 87
  {name:'jiggle_arm_r',    parent:14, position:[0, -0.08, 0]},        // 88
];

export const canonBoneCount = canonBones.length;
export const canonBoneNames = canonBones.map(b=>b.name);
export const canonBoneParents = canonBones.map(b=>b.parent);

// Name -> index lookup
export const canonBoneIndex = Object.fromEntries(canonBones.map((b,i)=>[b.name,i]));

// Canonical root
export const CANON_ROOT = 'hips';

// Groups for UI and adapter wiring
export const canonGroups = {
  body: canonBoneNames.slice(0, 25),
  hands: canonBoneNames.slice(25, 65),
  face: canonBoneNames.slice(65, 80),
  jiggle: canonBoneNames.slice(80),
};
