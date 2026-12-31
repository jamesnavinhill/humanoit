// Canon v2 over the native Meta Momentum Human Rig (MHR v1.2.2, Apache-2.0).
//
// Canon v2 is an alias / role / adapter layer, not a replacement skeleton.
// The render skeleton stays the native 127-joint MHR skeleton (native names in
// the GLB export); this module adds:
//   - canonical game-facing names following VRM 1.0 humanoid naming
//     (lowerCamel: leftUpperArm, leftIndexProximal, ...), keeping native MHR
//     names for non-humanoid helpers (twist joints, null tips, tongue, ...);
//   - roles and disjoint groups over the 127 native joints;
//   - declared extensions (jiggle, 5-toe donor bones) that are NOT native;
//   - face expression controls mapped to the 72 native MHR blendshapes
//     (expression controls are semantic controls, not skin joints).
//
// Rest pose, axes and units come from MHR: A-pose, metres, +Y up,
// +X = character left, +Z front. See canon-mhr-data.js (generated).

import * as T from 'three';
import {
  MHR_JOINT_NAMES as JOINT_NAMES,
  MHR_JOINT_PARENTS as JOINT_PARENTS,
  MHR_ACTIVE_JOINTS as ACTIVE_JOINTS,
  MHR_REST_LOCAL_TRANSLATION as REST_T,
  MHR_REST_LOCAL_QUATERNION as REST_Q,
  MHR_REST_WORLD_POSITION as REST_WORLD,
  MHR_FACE_EXPRESSIONS as FACE_EXPRESSIONS,
  MHR_POSE_PARAMETER_NAMES as POSE_PARAMETERS,
} from './canon-mhr-data.js';
import {VRM1_HUMANOID_BONES} from '../kernel/standards/vrm.js';

export const CANON_MHR_SCHEMA = 'canon-mhr/2';
export const MHR_JOINT_COUNT = JOINT_NAMES.length;
export const MHR_FACE_COUNT = FACE_EXPRESSIONS.length;
export const MHR_IDENTITY_COUNT = 45;

export {JOINT_NAMES as MHR_JOINT_NAMES, JOINT_PARENTS as MHR_JOINT_PARENTS, FACE_EXPRESSIONS as MHR_FACE_EXPRESSIONS, POSE_PARAMETERS as MHR_POSE_PARAMETER_NAMES};

const SIDES = ['left', 'right'];
const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Little'];

// Native MHR joint -> external VRM 1.0 humanoid bone id.
// MHR index/middle/ring have 3 joints (no metacarpal); little finger has
// pinky0 (metacarpal helper) + 3; thumb has thumb0..3 where thumb3 is beyond
// the VRM distal and stays a non-humanoid helper (SOMA calls it ThumbEnd).
export const MHR_TO_VRM = Object.freeze({
  root: 'hips',
  c_spine0: 'spine',
  c_spine1: 'chest',
  c_spine3: 'upperChest',
  c_neck: 'neck',
  c_head: 'head',
  c_jaw: 'jaw',
  l_eye: 'leftEye',
  r_eye: 'rightEye',
  l_upleg: 'leftUpperLeg', l_lowleg: 'leftLowerLeg', l_foot: 'leftFoot', l_ball: 'leftToes',
  r_upleg: 'rightUpperLeg', r_lowleg: 'rightLowerLeg', r_foot: 'rightFoot', r_ball: 'rightToes',
  l_clavicle: 'leftShoulder', l_uparm: 'leftUpperArm', l_lowarm: 'leftLowerArm', l_wrist: 'leftHand',
  r_clavicle: 'rightShoulder', r_uparm: 'rightUpperArm', r_lowarm: 'rightLowerArm', r_wrist: 'rightHand',
  // Fingers, left
  l_thumb0: 'leftThumbMetacarpal', l_thumb1: 'leftThumbProximal', l_thumb2: 'leftThumbDistal',
  l_index1: 'leftIndexProximal', l_index2: 'leftIndexIntermediate', l_index3: 'leftIndexDistal',
  l_middle1: 'leftMiddleProximal', l_middle2: 'leftMiddleIntermediate', l_middle3: 'leftMiddleDistal',
  l_ring1: 'leftRingProximal', l_ring2: 'leftRingIntermediate', l_ring3: 'leftRingDistal',
  l_pinky1: 'leftLittleProximal', l_pinky2: 'leftLittleIntermediate', l_pinky3: 'leftLittleDistal',
  // Fingers, right
  r_thumb0: 'rightThumbMetacarpal', r_thumb1: 'rightThumbProximal', r_thumb2: 'rightThumbDistal',
  r_index1: 'rightIndexProximal', r_index2: 'rightIndexIntermediate', r_index3: 'rightIndexDistal',
  r_middle1: 'rightMiddleProximal', r_middle2: 'rightMiddleIntermediate', r_middle3: 'rightMiddleDistal',
  r_ring1: 'rightRingProximal', r_ring2: 'rightRingIntermediate', r_ring3: 'rightRingDistal',
  r_pinky1: 'rightLittleProximal', r_pinky2: 'rightLittleIntermediate', r_pinky3: 'rightLittleDistal',
});

export const VRM_TO_MHR = Object.freeze(Object.fromEntries(
  Object.entries(MHR_TO_VRM).map(([native, vrm]) => [vrm, native])
));

const NATIVE_SET = new Set(JOINT_NAMES);
const NATIVE_INDEX = Object.fromEntries(JOINT_NAMES.map((name, index) => [name, index]));

// Canonical v2 name per native MHR joint: VRM humanoid id when mapped,
// otherwise the native MHR name. Native names always remain valid aliases.
export const MHR_TO_CANON = Object.freeze(Object.fromEntries(
  JOINT_NAMES.map((native) => [native, MHR_TO_VRM[native] ?? native])
));
export const CANON_TO_MHR = Object.freeze(Object.fromEntries(
  Object.entries(MHR_TO_CANON).map(([native, canon]) => [canon, native])
));

// Legacy Canon snake_case / Handcraft track names -> canonical v2 names.
export const CANON_MHR_ALIASES = {
  // body (legacy canon-bones.js names)
  hips: 'hips',
  spine: 'spine', spine1: 'chest', spine2: 'c_spine2', spine3: 'upperChest',
  neck: 'neck', head: 'head', jaw: 'jaw',
  eye_l: 'leftEye', eye_r: 'rightEye',
  clavicle_l: 'leftShoulder', clavicle_r: 'rightShoulder',
  upperarm_l: 'leftUpperArm', upperarm_r: 'rightUpperArm',
  lowerarm_l: 'leftLowerArm', lowerarm_r: 'rightLowerArm',
  hand_l: 'leftHand', hand_r: 'rightHand',
  thigh_l: 'leftUpperLeg', thigh_r: 'rightUpperLeg',
  calf_l: 'leftLowerLeg', calf_r: 'rightLowerLeg',
  foot_l: 'leftFoot', foot_r: 'rightFoot',
  toe_base_l: 'leftToes', toe_base_r: 'rightToes',
  wrist_twist_l: 'l_wrist_twist', wrist_twist_r: 'r_wrist_twist',
  thumb_cmc_l: 'leftThumbMetacarpal', thumb_cmc_r: 'rightThumbMetacarpal',
  thumb_tip_l: 'l_thumb3', thumb_tip_r: 'r_thumb3',
  pinky_metacarpal_l: 'l_pinky0', pinky_metacarpal_r: 'r_pinky0',
  teeth: 'c_teeth', tongue0: 'c_tongue0', tongue1: 'c_tongue1', tongue2: 'c_tongue2', tongue3: 'c_tongue3', tongue4: 'c_tongue4',
};
for (const side of SIDES) {
  const vrm = side === 'left' ? 'left' : 'right';
  const mhr = side === 'left' ? 'l' : 'r';
  const c = side === 'left' ? 'l' : 'r';
  // Handcraft finger tracks: index/middle/ring/pinky_01..03 and thumb_01..03.
  // Thumb_01..03 -> MHR thumb1..3 (locked Phase 1 mapping; thumb0 = CMC).
  // Legacy Canon names share the same *_01..03 spelling and resolve the same way.
  for (const finger of ['index', 'middle', 'ring', 'pinky']) {
    for (let n = 1; n <= 3; n++) {
      const digit = finger === 'pinky' ? 'Little' : finger[0].toUpperCase() + finger.slice(1);
      CANON_MHR_ALIASES[`${finger}_0${n}_${c}`] = `${vrm}${digit}${['Proximal', 'Intermediate', 'Distal'][n - 1]}`;
    }
  }
  for (let n = 1; n <= 3; n++) {
    const target = n === 1 ? `${vrm}ThumbProximal` : n === 2 ? `${vrm}ThumbDistal` : `${mhr}_thumb3`;
    CANON_MHR_ALIASES[`thumb_0${n}_${c}`] = target;
  }
}
Object.freeze(CANON_MHR_ALIASES);

// Resolve any accepted name (canonical, native MHR, legacy alias) to
// {canon, native, index, role, group} or null.
export function resolveCanonMhrName(name) {
  if (typeof name !== 'string' || !name) return null;
  let canon = CANON_TO_MHR[name] ? name : null;
  if (!canon) {
    const alias = CANON_MHR_ALIASES[name];
    if (alias && CANON_TO_MHR[alias]) canon = alias;
  }
  if (!canon) {
    // Native MHR name that was remapped to a VRM id (e.g. l_wrist, l_uparm).
    if (NATIVE_SET.has(name)) canon = MHR_TO_CANON[name];
  }
  if (!canon) return null;
  const native = CANON_TO_MHR[canon];
  const index = NATIVE_INDEX[native];
  return {canon, native, index, role: JOINT_ROLES[native], group: JOINT_GROUPS[native]};
}

function roleOf(native) {
  if (MHR_TO_VRM[native]) {
    const vrm = MHR_TO_VRM[native];
    if (/^(left|right)(Thumb|Index|Middle|Ring|Little)/.test(vrm)) return 'finger';
    if (vrm === 'jaw' || /Eye$/.test(vrm)) return 'face';
    return 'body';
  }
  if (native === 'body_world') return 'internal';
  if (native.endsWith('_null')) return 'tip';
  if (/twist/.test(native)) return 'twist';
  if (/^[lr]_(thumb3|pinky0)$/.test(native)) return 'hand_helper';
  if (/^c_(teeth|tongue\d)$/.test(native)) return 'face_helper';
  if (/^[lr]_(talocrural|subtalar|transversetarsal)$/.test(native)) return 'foot_helper';
  if (native === 'c_spine2') return 'spine_helper';
  return 'helper';
}

function groupOf(native) {
  if (/^(c_jaw|c_teeth|c_tongue\d|c_jaw_null|c_head_null|[lr]_eye(_null)?)$/.test(native)) return 'face';
  if (/twist/.test(native)) return 'twist';
  if (/^[lr]_(wrist|thumb\d|thumb_null|pinky\d|pinky_null|index\d|index_null|middle\d|middle_null|ring\d|ring_null)$/.test(native)) return 'hands';
  return 'body';
}

export const JOINT_ROLES = Object.freeze(Object.fromEntries(JOINT_NAMES.map((n) => [n, roleOf(n)])));
export const JOINT_GROUPS = Object.freeze(Object.fromEntries(JOINT_NAMES.map((n) => [n, groupOf(n)])));

// Declared Canon extensions. These are NOT native MHR joints: they are added
// later by their owning phase (jiggle Phase 4, 5-toe foot Phase 3 donor).
// Their parents are canonical v2 names.
const extensionDefs = [
  {name: 'jiggle_breast_l', parent: 'upperChest', role: 'jiggle', status: 'declared', phase: 4},
  {name: 'jiggle_breast_r', parent: 'upperChest', role: 'jiggle', status: 'declared', phase: 4},
  {name: 'jiggle_glute_l', parent: 'hips', role: 'jiggle', status: 'declared', phase: 4},
  {name: 'jiggle_glute_r', parent: 'hips', role: 'jiggle', status: 'declared', phase: 4},
  {name: 'jiggle_belly', parent: 'spine', role: 'jiggle', status: 'optional', phase: 4},
  {name: 'jiggle_thigh_l', parent: 'leftUpperLeg', role: 'jiggle', status: 'optional', phase: 4},
  {name: 'jiggle_thigh_r', parent: 'rightUpperLeg', role: 'jiggle', status: 'optional', phase: 4},
  {name: 'jiggle_calf_l', parent: 'leftLowerLeg', role: 'jiggle', status: 'optional', phase: 4},
  {name: 'jiggle_calf_r', parent: 'rightLowerLeg', role: 'jiggle', status: 'optional', phase: 4},
  {name: 'jiggle_arm_l', parent: 'leftLowerArm', role: 'jiggle', status: 'optional', phase: 4},
  {name: 'jiggle_arm_r', parent: 'rightLowerArm', role: 'jiggle', status: 'optional', phase: 4},
];
for (const side of SIDES) {
  const vrm = side === 'left' ? 'left' : 'right';
  for (let n = 1; n <= 5; n++) {
    extensionDefs.push({name: `toe_0${n}_${side === 'left' ? 'l' : 'r'}`, parent: vrm + 'Toes', role: 'toe', status: 'gated', phase: 3, donor: 'gnm-pr150-foot-asset'});
  }
}
export const CANON_MHR_EXTENSIONS = Object.freeze(extensionDefs);

// Canon face expression controls (semantic, not skin joints). Each control is
// a set of MHR native blendshape weights. MHR has 72 blendshapes per side or
// shared; no tongue blendshape exists (tongue is a joint chain, Phase 3 donor).
export const CANON_FACE_CONTROLS = Object.freeze({
  neutral: {},
  jawOpen: {jawDrop: 1},
  blinkL: {eyesClosed_L: 1},
  blinkR: {eyesClosed_R: 1},
  lookLeft: {eyesLookLeft_L: 1, eyesLookLeft_R: 1},
  lookRight: {eyesLookRight_L: 1, eyesLookRight_R: 1},
  lookUp: {eyesLookUp_L: 1, eyesLookUp_R: 1},
  lookDown: {eyesLookDown_L: 1, eyesLookDown_R: 1},
  browRaise: {innerBrowRaiser_L: 0.7, innerBrowRaiser_R: 0.7, outerBrowRaiser_L: 0.7, outerBrowRaiser_R: 0.7},
  browLower: {browLowerer_L: 1, browLowerer_R: 1},
  cheekRaise: {cheekRaiser_L: 1, cheekRaiser_R: 1},
  lipPress: {lipPressor_L: 1, lipPressor_R: 1},
  jawSet: {chinRaiser_T: 0.8, upperLipRaiser_L: 0.3, upperLipRaiser_R: 0.3},
  smile: {lipCornerPuller_L: 1, lipCornerPuller_R: 1, cheekRaiser_L: 0.35, cheekRaiser_R: 0.35},
  frown: {lipCornerDepressor_L: 1, lipCornerDepressor_R: 1},
  surprise: {jawDrop: 0.55, innerBrowRaiser_L: 0.8, innerBrowRaiser_R: 0.8, outerBrowRaiser_L: 0.8, outerBrowRaiser_R: 0.8, upperLidRaiser_L: 0.5, upperLidRaiser_R: 0.5},
});

// Disjoint native groups (sum = 127) for overlays, stats and tests.
function buildGroups() {
  const groups = {body: [], hands: [], face: [], twist: []};
  for (const native of JOINT_NAMES) groups[JOINT_GROUPS[native]].push(MHR_TO_CANON[native]);
  return Object.freeze(Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, Object.freeze(v)])));
}
export const CANON_MHR_GROUPS = buildGroups();

export const CANON_MHR_EXTENSION_GROUPS = Object.freeze({
  jiggle: Object.freeze(CANON_MHR_EXTENSIONS.filter((e) => e.role === 'jiggle').map((e) => e.name)),
  toes: Object.freeze(CANON_MHR_EXTENSIONS.filter((e) => e.role === 'toe').map((e) => e.name)),
});

export function canonMhrStats() {
  return {
    schema: CANON_MHR_SCHEMA,
    nativeJoints: JOINT_NAMES.length,
    activeJoints: ACTIVE_JOINTS.filter(Boolean).length,
    vrmHumanoidMapped: Object.keys(VRM_TO_MHR).length,
    vrmHumanoidTotal: VRM1_HUMANOID_BONES.length,
    groups: Object.fromEntries(Object.entries(CANON_MHR_GROUPS).map(([k, v]) => [k, v.length])),
    roles: Object.fromEntries([...new Set(Object.values(JOINT_ROLES))].map((r) => [r, Object.values(JOINT_ROLES).filter((x) => x === r).length])),
    extensions: {jiggle: CANON_MHR_EXTENSION_GROUPS.jiggle.length, toes: CANON_MHR_EXTENSION_GROUPS.toes.length},
    faceBlendshapes: FACE_EXPRESSIONS.length,
    identityBlendshapes: MHR_IDENTITY_COUNT,
    poseParameters: POSE_PARAMETERS.length,
  };
}

// VRM 1.0 coverage over the native MHR skeleton.
export function vrmCoverage() {
  const missing = VRM1_HUMANOID_BONES.filter((bone) => !VRM_TO_MHR[bone]);
  const mapped = VRM1_HUMANOID_BONES.length - missing.length;
  return {id: 'vrm', required: [...VRM1_HUMANOID_BONES], mapped, total: VRM1_HUMANOID_BONES.length, missing, ok: missing.length === 0};
}

// Build a free-standing Three.js skeleton from the generated MHR rest data
// (native local TRS, metres, A-pose). Used for tests and as a fallback when
// no GLB is loaded. The native GLB remains the render asset.
export function createMhrRestSkeleton() {
  const bones = JOINT_NAMES.map((native) => {
    const bone = new T.Bone();
    bone.name = native;
    const t = REST_T[NATIVE_INDEX[native]];
    const q = REST_Q[NATIVE_INDEX[native]];
    bone.position.fromArray(t);
    bone.quaternion.fromArray(q);
    bone.userData.mhrJointIndex = NATIVE_INDEX[native];
    return bone;
  });
  for (let i = 0; i < bones.length; i++) {
    const p = JOINT_PARENTS[i];
    if (p < 0) continue;
    bones[p].add(bones[i]);
  }
  bones[0].updateMatrixWorld(true);
  return bones;
}

// Attach Canon v2 to a loaded MHR skeleton (GLB scene root, or a map of
// native-named Three.js bones). Node names in the native GLB are MHR names.
export function createCanonMhrRig({root = null, bones = null, morphMeshes = []} = {}) {
  const nativeBones = {};
  let ownRoot = root;
  if (bones && typeof bones === 'object' && !Array.isArray(bones) && !bones.isObject3D) {
    for (const [name, bone] of Object.entries(bones)) if (bone) nativeBones[name] = bone;
  } else if (root && root.isObject3D) {
    root.traverse((obj) => {
      if (NATIVE_SET.has(obj.name) && (obj.isBone || obj.type === 'Bone' || obj.isObject3D)) {
        if (!nativeBones[obj.name]) nativeBones[obj.name] = obj;
      }
    });
  } else {
    const rest = createMhrRestSkeleton();
    ownRoot = new T.Group();
    ownRoot.name = 'CanonMhrRest';
    ownRoot.add(rest[0]);
    for (const b of rest) nativeBones[b.name] = b;
  }

  // Ensure every native joint exists as a Three.js bone. When attaching to a
  // real GLB this is all 127 native nodes; missing names stay null in the map
  // and are reported by coverage() rather than silently created.
  const boneByCanon = {};
  const boneByNative = {};
  const missingNative = [];
  for (const native of JOINT_NAMES) {
    const bone = nativeBones[native] || null;
    if (!bone) missingNative.push(native);
    boneByNative[native] = bone;
    boneByCanon[MHR_TO_CANON[native]] = bone;
  }

  const restLocal = {};
  for (const native of JOINT_NAMES) {
    const bone = boneByNative[native];
    restLocal[native] = bone
      ? {position: bone.position.clone(), quaternion: bone.quaternion.clone(), scale: bone.scale.clone()}
      : null;
  }

  // face weights: native MHR 72 blendshape names -> 0..1
  const faceWeights = Object.fromEntries(FACE_EXPRESSIONS.map((name) => [name, 0]));
  const faceTargets = new Map();
  const registerMorphMeshes = (objects) => {
    for (const mesh of objects || []) {
      if (!mesh?.morphTargetDictionary || !mesh?.morphTargetInfluences) continue;
      const map = {};
      for (const name of FACE_EXPRESSIONS) {
        const idx = mesh.morphTargetDictionary[name];
        if (idx !== undefined) map[name] = idx;
      }
      faceTargets.set(mesh, map);
    }
  };
  registerMorphMeshes(morphMeshes);
  if (root?.isObject3D) {
    const found = [];
    root.traverse((obj) => { if (obj.isMesh && obj.morphTargetDictionary) found.push(obj); });
    registerMorphMeshes(found);
  }

  function resolve(name) {
    const info = resolveCanonMhrName(name);
    if (!info) return null;
    return {...info, bone: boneByNative[info.native] || null};
  }

  function setFace(weights = {}, {mode = 'replace'} = {}) {
    if (mode === 'replace') for (const name of FACE_EXPRESSIONS) faceWeights[name] = 0;
    for (const [name, value] of Object.entries(weights)) {
      if (!(name in faceWeights)) throw new Error('Unknown MHR face expression: ' + name);
      faceWeights[name] = Math.max(0, Math.min(1, Number(value) || 0));
    }
    for (const [mesh, map] of faceTargets) {
      for (const [name, idx] of Object.entries(map)) mesh.morphTargetInfluences[idx] = faceWeights[name];
    }
    return {...faceWeights};
  }
  function setControl(control, value) {
    const targets = CANON_FACE_CONTROLS[control];
    if (!targets) throw new Error('Unknown Canon face control: ' + control);
    const weights = {};
    for (const [name, scale] of Object.entries(targets)) weights[name] = value * scale;
    return weights;
  }

  const controls = {
    resolve,
    has(name) { return !!resolve(name)?.bone; },
    set(name, {position, euler, quaternion} = {}) {
      const hit = resolve(name);
      if (!hit?.bone) throw new Error('Unknown or unavailable Canon v2 bone: ' + name);
      const bone = hit.bone;
      if (position) bone.position.fromArray(position);
      if (euler) bone.quaternion.setFromEuler(new T.Euler(euler[0] * Math.PI / 180, euler[1] * Math.PI / 180, euler[2] * Math.PI / 180, 'ZYX'));
      if (quaternion) bone.quaternion.fromArray(quaternion);
      bone.quaternion.normalize();
      return controls;
    },
    setMany(poseMap) {
      for (const [name, transform] of Object.entries(poseMap)) controls.set(name, transform);
      return controls;
    },
    setLocalQuaternion(name, q) {
      const hit = resolve(name);
      if (!hit?.bone) throw new Error('Unknown or unavailable Canon v2 bone: ' + name);
      hit.bone.quaternion.set(q[0], q[1], q[2], q[3]).normalize();
      return controls;
    },
    get(name) {
      const hit = resolve(name);
      if (!hit?.bone) return null;
      const bone = hit.bone;
      const e = new T.Euler().setFromQuaternion(bone.quaternion, 'ZYX');
      return {canon: hit.canon, native: hit.native, position: bone.position.toArray(), euler: [e.x * 180 / Math.PI, e.y * 180 / Math.PI, e.z * 180 / Math.PI], quaternion: bone.quaternion.toArray()};
    },
    reset() {
      for (const native of JOINT_NAMES) {
        const bone = boneByNative[native];
        const rest = restLocal[native];
        if (!bone || !rest) continue;
        bone.position.copy(rest.position);
        bone.quaternion.copy(rest.quaternion);
        bone.scale.copy(rest.scale);
      }
      setFace({});
      return controls;
    },
    snapshot() {
      const out = {face: {...faceWeights}, bones: {}};
      for (const native of JOINT_NAMES) {
        const bone = boneByNative[native];
        if (!bone) continue;
        out.bones[MHR_TO_CANON[native]] = {native, position: bone.position.toArray(), quaternion: bone.quaternion.toArray()};
      }
      return out;
    },
    nativeBones, boneByCanon, boneByNative, restLocal,
  };

  function apply() {
    if (ownRoot?.isObject3D) ownRoot.updateMatrixWorld(true);
    return {root: ownRoot, bones: boneByNative, face: {...faceWeights}};
  }

  return {
    schema: CANON_MHR_SCHEMA,
    root: ownRoot,
    controls,
    boneMap: boneByCanon,
    nativeBones: boneByNative,
    face: {weights: faceWeights, set: setFace, controlWeights: setControl, expressions: [...FACE_EXPRESSIONS], targets: faceTargets},
    apply,
    coverage() {
      return {native: JOINT_NAMES.length, present: JOINT_NAMES.length - missingNative.length, missingNative: [...missingNative]};
    },
    stats: canonMhrStats(),
  };
}
