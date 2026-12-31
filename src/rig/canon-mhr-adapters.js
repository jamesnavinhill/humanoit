// Canon v2 adapters: thin name / axis / rest-pose shims between external
// skeletons and the native MHR skeleton. Nothing here reskins or replaces the
// MHR render rig. External -> native MHR joint tables, with required sets and
// explicit unsupported entries so partial retargets are never silent.

import {MHR_JOINT_NAMES} from './canon-mhr-data.js';
import {VRM1_HUMANOID_BONES} from '../kernel/standards/vrm.js';
import {VRM_TO_MHR} from './canon-mhr.js';

const NATIVE_SET = new Set(MHR_JOINT_NAMES);
const SIDES = [
  {key: 'l', vrm: 'left', mixamo: 'Left', ue: '_l', godot: 'Left', soma: 'Left'},
  {key: 'r', vrm: 'right', mixamo: 'Right', ue: '_r', godot: 'Right', soma: 'Right'},
];

function defineAdapter({id, label, required, externalToNative, unsupported = [], notes = [], extras = {}}) {
  const map = {};
  for (const [external, native] of Object.entries(externalToNative)) {
    if (!NATIVE_SET.has(native)) throw new Error(`Adapter ${id}: ${external} -> unknown MHR joint ${native}`);
    map[external] = native;
  }
  const unsupportedSet = new Set(unsupported);
  for (const name of required) {
    if (!map[name] && !unsupportedSet.has(name)) throw new Error(`Adapter ${id}: required ${name} is neither mapped nor unsupported`);
  }
  const nativeToExternal = {};
  for (const [external, native] of Object.entries(map)) {
    if (!(native in nativeToExternal)) nativeToExternal[native] = external;
  }
  // many-to-one external names (SOMA finger segment 4/End, Neck1/Neck2, ToeEnd)
  const folded = {};
  for (const [external, native] of Object.entries(map)) {
    (folded[native] ||= []).push(external);
  }
  for (const native of Object.keys(folded)) if (folded[native].length < 2) delete folded[native];
  return Object.freeze({id, label, required: [...required], externalToNative: Object.freeze(map), nativeToExternal: Object.freeze(nativeToExternal), unsupported: [...unsupported], folded: Object.freeze(folded), notes: [...notes], ...extras});
}

// ---------------------------------------------------------------- VRM 1.0
const adaptersList = [];
adaptersList.push(defineAdapter({
  id: 'vrm',
  label: 'VRM 1.0 humanoid',
  required: VRM1_HUMANOID_BONES,
  externalToNative: VRM_TO_MHR,
  notes: [
    'Primary game-facing humanoid map (VRM 1.0).',
    'MHR thumb0..2 -> ThumbMetacarpal/Proximal/Distal; MHR thumb3 (beyond VRM distal) and pinky0 (metacarpal) stay helper joints.',
    'VRM Toes maps to MHR ball; the PR #150 5-toe donor adds toe extension bones in Phase 3.',
  ],
}));

// ---------------------------------------------------------------- Mixamo
{
  const map = {
    mixamorigHips: 'root',
    mixamorigSpine: 'c_spine0', mixamorigSpine1: 'c_spine1', mixamorigSpine2: 'c_spine3',
    mixamorigNeck: 'c_neck', mixamorigHead: 'c_head',
  };
  const required = ['mixamorigHips', 'mixamorigSpine', 'mixamorigSpine1', 'mixamorigSpine2', 'mixamorigNeck', 'mixamorigHead'];
  const unsupported = ['mixamorigLeftToe_End', 'mixamorigRightToe_End'];
  for (const s of SIDES) {
    const m = s.mixamo;
    Object.assign(map, {
      [`mixamorig${m}Shoulder`]: `${s.key}_clavicle`,
      [`mixamorig${m}Arm`]: `${s.key}_uparm`,
      [`mixamorig${m}ForeArm`]: `${s.key}_lowarm`,
      [`mixamorig${m}Hand`]: `${s.key}_wrist`,
      [`mixamorig${m}UpLeg`]: `${s.key}_upleg`,
      [`mixamorig${m}Leg`]: `${s.key}_lowleg`,
      [`mixamorig${m}Foot`]: `${s.key}_foot`,
      [`mixamorig${m}ToeBase`]: `${s.key}_ball`,
      [`mixamorig${m}Toe_End`]: null,
    });
    required.push(
      `mixamorig${m}Shoulder`, `mixamorig${m}Arm`, `mixamorig${m}ForeArm`, `mixamorig${m}Hand`,
      `mixamorig${m}UpLeg`, `mixamorig${m}Leg`, `mixamorig${m}Foot`, `mixamorig${m}ToeBase`,
      `mixamorig${m}Toe_End`,
    );
    const thumb = [`${s.key}_thumb0`, `${s.key}_thumb1`, `${s.key}_thumb2`, `${s.key}_thumb3`];
    for (let n = 1; n <= 4; n++) { map[`mixamorig${m}HandThumb${n}`] = thumb[n - 1]; required.push(`mixamorig${m}HandThumb${n}`); }
    for (const digit of ['Index', 'Middle', 'Ring', 'Pinky']) {
      const d = digit.toLowerCase();
      const chain = digit === 'Pinky'
        ? [`${s.key}_pinky1`, `${s.key}_pinky2`, `${s.key}_pinky3`, `${s.key}_pinky_null`]
        : [`${s.key}_${d}1`, `${s.key}_${d}2`, `${s.key}_${d}3`, `${s.key}_${d}_null`];
      for (let n = 1; n <= 4; n++) { map[`mixamorig${m}Hand${digit}${n}`] = chain[n - 1]; required.push(`mixamorig${m}Hand${digit}${n}`); }
    }
  }
  delete map.mixamorigLeftToe_End; delete map.mixamorigRightToe_End;
  adaptersList.push(defineAdapter({
    id: 'mixamo',
    label: 'Mixamo (mixamorig*)',
    required,
    externalToNative: map,
    unsupported,
    notes: [
      'Mixamo 4-bone fingers map 1..3 to MHR *1..3 and bone 4 to the MHR *_null tip; MHR pinky0 (metacarpal) stays at rest.',
      'Mixamo Thumb1..4 map to MHR thumb0..3.',
      'Mixamo toe end bones have no MHR counterpart (MHR has no toe joints); explicitly unsupported until the 5-toe donor is grafted.',
    ],
  }));
}

// ---------------------------------------------------------------- UE5
{
  const map = {pelvis: 'root', spine_01: 'c_spine0', spine_02: 'c_spine1', spine_03: 'c_spine2', spine_04: 'c_spine3', neck_01: 'c_neck', head: 'c_head'};
  const required = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'spine_04', 'spine_05', 'neck_01', 'neck_02', 'head'];
  const unsupported = ['spine_05', 'neck_02'];
  for (const s of SIDES) {
    const u = s.ue;
    Object.assign(map, {
      [`clavicle${u}`]: `${s.key}_clavicle`,
      [`upperarm${u}`]: `${s.key}_uparm`,
      [`lowerarm${u}`]: `${s.key}_lowarm`,
      [`hand${u}`]: `${s.key}_wrist`,
      [`thigh${u}`]: `${s.key}_upleg`,
      [`calf${u}`]: `${s.key}_lowleg`,
      [`foot${u}`]: `${s.key}_foot`,
      [`ball${u}`]: `${s.key}_ball`,
    });
    required.push(`clavicle${u}`, `upperarm${u}`, `lowerarm${u}`, `hand${u}`, `thigh${u}`, `calf${u}`, `foot${u}`, `ball${u}`);
    for (const digit of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
      for (let n = 1; n <= 3; n++) {
        const ext = `${digit}_0${n}${u}`;
        map[ext] = digit === 'thumb' ? `${s.key}_thumb${n - 1}` : `${s.key}_${digit}${n}`;
        required.push(ext);
      }
    }
  }
  adaptersList.push(defineAdapter({
    id: 'ue5',
    label: 'Unreal Engine 5 mannequin',
    required,
    externalToNative: map,
    unsupported,
    notes: [
      'UE5 spine_01..04 map to MHR c_spine0..3; UE5 has no fifth MHR spine segment counterpart (spine_05 unsupported).',
      'UE5 neck_02 has no separate MHR joint (single c_neck -> c_head chain); unsupported.',
      'UE5 thumb_01..03 map to MHR thumb0..2; MHR thumb3 and pinky0 stay helper joints.',
    ],
  }));
}

// ---------------------------------------------------------------- Godot
// Godot 4 SkeletonProfileHumanoid uses the VRM-style humanoid names in
// PascalCase plus Jaw. Mapping is the same VRM_TO_MHR table.
{
  const cap = (name) => name[0].toUpperCase() + name.slice(1);
  const map = {};
  const required = [];
  for (const bone of VRM1_HUMANOID_BONES) {
    const ext = cap(bone);
    map[ext] = VRM_TO_MHR[bone];
    required.push(ext);
  }
  map.Jaw = 'c_jaw';
  required.push('Jaw');
  adaptersList.push(defineAdapter({
    id: 'godot',
    label: 'Godot 4 humanoid profile',
    required,
    externalToNative: map,
    notes: ['Godot SkeletonProfileHumanoid bone names; same humanoid semantics as VRM 1.0.'],
  }));
}

// ---------------------------------------------------------------- Handcraft
// External names are Handcraft finger track names (hand_<side>, <digit>_0N_<side>).
// Locked Phase 1 thumb map: thumb_01..03 -> MHR thumb1..3; thumb0 stays at rest.
{
  const map = {};
  const required = [];
  for (const s of SIDES) {
    const ext = `hand_${s.key}`;
    map[ext] = `${s.key}_wrist`;
    required.push(ext);
    for (const digit of ['index', 'middle', 'ring', 'pinky']) {
      for (let n = 1; n <= 3; n++) {
        const name = `${digit}_0${n}_${s.key}`;
        map[name] = `${s.key}_${digit}${n}`;
        required.push(name);
      }
    }
    for (let n = 1; n <= 3; n++) {
      const name = `thumb_0${n}_${s.key}`;
      map[name] = `${s.key}_thumb${n}`;
      required.push(name);
    }
  }
  adaptersList.push(defineAdapter({
    id: 'handcraft',
    label: 'Handcraft (64 interaction takes)',
    required,
    externalToNative: map,
    notes: [
      'Direct native MHR hand target: 15 finger tracks + optional wrist per hand (32 tracks both hands).',
      'Locked thumb map: thumb_01..03 -> thumb1..3 (geometric match, Phase 1); thumb0 stays at rest as an extra CMC/opposition control.',
      'pinky0 stays at rest; wrist_twist stays native; null tips are untouched.',
      'Handcraft skeleton tracks do not carry pad flattening / contact deformation; MHR LBS + pose correctives supply hand deformation.',
    ],
    extras: {tracksPerHand: 16},
  }));
}

// ---------------------------------------------------------------- SOMA-X
// SOMA public 78-joint contract (77 user joints + virtual Root), matching
// body-lab/scripts/run_mhr_matrix.py and src/kernel/standards/soma.js.
export const SOMA_PUBLIC_JOINTS = Object.freeze([
  'Root', 'Hips', 'Spine1', 'Spine2', 'Chest', 'Neck1', 'Neck2', 'Head', 'HeadEnd', 'Jaw',
  'LeftEye', 'RightEye',
  'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
  'LeftHandThumb1', 'LeftHandThumb2', 'LeftHandThumb3', 'LeftHandThumbEnd',
  'LeftHandIndex1', 'LeftHandIndex2', 'LeftHandIndex3', 'LeftHandIndex4', 'LeftHandIndexEnd',
  'LeftHandMiddle1', 'LeftHandMiddle2', 'LeftHandMiddle3', 'LeftHandMiddle4', 'LeftHandMiddleEnd',
  'LeftHandRing1', 'LeftHandRing2', 'LeftHandRing3', 'LeftHandRing4', 'LeftHandRingEnd',
  'LeftHandPinky1', 'LeftHandPinky2', 'LeftHandPinky3', 'LeftHandPinky4', 'LeftHandPinkyEnd',
  'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  'RightHandThumb1', 'RightHandThumb2', 'RightHandThumb3', 'RightHandThumbEnd',
  'RightHandIndex1', 'RightHandIndex2', 'RightHandIndex3', 'RightHandIndex4', 'RightHandIndexEnd',
  'RightHandMiddle1', 'RightHandMiddle2', 'RightHandMiddle3', 'RightHandMiddle4', 'RightHandMiddleEnd',
  'RightHandRing1', 'RightHandRing2', 'RightHandRing3', 'RightHandRing4', 'RightHandRingEnd',
  'RightHandPinky1', 'RightHandPinky2', 'RightHandPinky3', 'RightHandPinky4', 'RightHandPinkyEnd',
  'LeftLeg', 'LeftShin', 'LeftFoot', 'LeftToeBase', 'LeftToeEnd',
  'RightLeg', 'RightShin', 'RightFoot', 'RightToeBase', 'RightToeEnd',
]);
{
  const map = {
    Root: 'body_world', Hips: 'root', Spine1: 'c_spine0', Spine2: 'c_spine1', Chest: 'c_spine3',
    Neck1: 'c_neck', Neck2: 'c_neck', Head: 'c_head', HeadEnd: 'c_head_null', Jaw: 'c_jaw',
    LeftEye: 'l_eye', RightEye: 'r_eye',
    LeftShoulder: 'l_clavicle', LeftArm: 'l_uparm', LeftForeArm: 'l_lowarm', LeftHand: 'l_wrist',
    LeftHandThumb1: 'l_thumb0', LeftHandThumb2: 'l_thumb1', LeftHandThumb3: 'l_thumb2', LeftHandThumbEnd: 'l_thumb3',
    LeftHandIndex1: 'l_index1', LeftHandIndex2: 'l_index2', LeftHandIndex3: 'l_index3', LeftHandIndex4: 'l_index3', LeftHandIndexEnd: 'l_index_null',
    LeftHandMiddle1: 'l_middle1', LeftHandMiddle2: 'l_middle2', LeftHandMiddle3: 'l_middle3', LeftHandMiddle4: 'l_middle3', LeftHandMiddleEnd: 'l_middle_null',
    LeftHandRing1: 'l_ring1', LeftHandRing2: 'l_ring2', LeftHandRing3: 'l_ring3', LeftHandRing4: 'l_ring3', LeftHandRingEnd: 'l_ring_null',
    LeftHandPinky1: 'l_pinky1', LeftHandPinky2: 'l_pinky2', LeftHandPinky3: 'l_pinky3', LeftHandPinky4: 'l_pinky3', LeftHandPinkyEnd: 'l_pinky_null',
    RightShoulder: 'r_clavicle', RightArm: 'r_uparm', RightForeArm: 'r_lowarm', RightHand: 'r_wrist',
    RightHandThumb1: 'r_thumb0', RightHandThumb2: 'r_thumb1', RightHandThumb3: 'r_thumb2', RightHandThumbEnd: 'r_thumb3',
    RightHandIndex1: 'r_index1', RightHandIndex2: 'r_index2', RightHandIndex3: 'r_index3', RightHandIndex4: 'r_index3', RightHandIndexEnd: 'r_index_null',
    RightHandMiddle1: 'r_middle1', RightHandMiddle2: 'r_middle2', RightHandMiddle3: 'r_middle3', RightHandMiddle4: 'r_middle3', RightHandMiddleEnd: 'r_middle_null',
    RightHandRing1: 'r_ring1', RightHandRing2: 'r_ring2', RightHandRing3: 'r_ring3', RightHandRing4: 'r_ring3', RightHandRingEnd: 'r_ring_null',
    RightHandPinky1: 'r_pinky1', RightHandPinky2: 'r_pinky2', RightHandPinky3: 'r_pinky3', RightHandPinky4: 'r_pinky3', RightHandPinkyEnd: 'r_pinky_null',
    LeftLeg: 'l_upleg', LeftShin: 'l_lowleg', LeftFoot: 'l_foot', LeftToeBase: 'l_ball', LeftToeEnd: 'l_ball',
    RightLeg: 'r_upleg', RightShin: 'r_lowleg', RightFoot: 'r_foot', RightToeBase: 'r_ball', RightToeEnd: 'r_ball',
  };
  adaptersList.push(defineAdapter({
    id: 'soma',
    label: 'SOMA-X 78-joint contract',
    required: SOMA_PUBLIC_JOINTS,
    externalToNative: map,
    notes: [
      'SOMA 4-segment fingers fold segment 4 onto MHR *3 and End onto the MHR *_null tip (recorded many-to-one loss).',
      'Neck1 and Neck2 both fold onto MHR c_neck; LeftToeBase/LeftToeEnd fold onto l_ball (MHR has no toe joints).',
      'SOMA Thumb1..3 map to MHR thumb0..2 and ThumbEnd to thumb3 (1:1 chain), unlike the Handcraft lock (thumb_01..03 -> thumb1..3).',
      'Pose inversion from world-space SOMA motion to MHR pose parameters still runs through SOMA-X pose_inversion_mhr.',
    ],
    extras: {foldedLoss: true},
  }));
}

export const CANON_MHR_ADAPTERS = Object.freeze(Object.fromEntries(adaptersList.map((a) => [a.id, a])));
export const CANON_MHR_ADAPTER_IDS = Object.freeze(adaptersList.map((a) => a.id));

export function adapterCoverage(id) {
  const adapter = CANON_MHR_ADAPTERS[id];
  if (!adapter) throw new Error('Unknown Canon v2 adapter: ' + id);
  const mapped = adapter.required.filter((name) => adapter.externalToNative[name]);
  const unsupported = adapter.required.filter((name) => adapter.unsupported.includes(name));
  const missing = adapter.required.filter((name) => !adapter.externalToNative[name] && !adapter.unsupported.includes(name));
  const badTargets = Object.entries(adapter.externalToNative).filter(([, native]) => !NATIVE_SET.has(native)).map(([ext]) => ext);
  return {
    id,
    label: adapter.label,
    total: adapter.required.length,
    mapped: mapped.length,
    unsupported: unsupported.length,
    missing,
    badTargets,
    covered: mapped.length + unsupported.length,
    ok: missing.length === 0 && badTargets.length === 0,
    notes: adapter.notes,
  };
}

export function adapterExternalToNative(id, externalName) {
  const adapter = CANON_MHR_ADAPTERS[id];
  if (!adapter) throw new Error('Unknown Canon v2 adapter: ' + id);
  return adapter.externalToNative[externalName] ?? null;
}
export function adapterNativeToExternal(id, nativeName) {
  const adapter = CANON_MHR_ADAPTERS[id];
  if (!adapter) throw new Error('Unknown Canon v2 adapter: ' + id);
  return adapter.nativeToExternal[nativeName] ?? null;
}
export function adapterCoverageReport() {
  return Object.fromEntries(CANON_MHR_ADAPTER_IDS.map((id) => [id, adapterCoverage(id)]));
}
