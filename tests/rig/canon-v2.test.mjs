import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  CANON_MHR_SCHEMA, MHR_JOINT_NAMES, MHR_JOINT_PARENTS, MHR_FACE_EXPRESSIONS, MHR_POSE_PARAMETER_NAMES,
  MHR_TO_VRM, VRM_TO_MHR, MHR_TO_CANON, CANON_TO_MHR, CANON_MHR_ALIASES, CANON_MHR_EXTENSIONS, CANON_MHR_GROUPS,
  CANON_MHR_EXTENSION_GROUPS, CANON_FACE_CONTROLS, JOINT_ROLES, JOINT_GROUPS, canonMhrStats, vrmCoverage,
  createMhrRestSkeleton, createCanonMhrRig, resolveCanonMhrName,
} from '../../src/rig/canon-mhr.js';
import {MHR_REST_WORLD_POSITION} from '../../src/rig/canon-mhr-data.js';
import {CANON_MHR_ADAPTERS, CANON_MHR_ADAPTER_IDS, SOMA_PUBLIC_JOINTS, adapterCoverage, adapterCoverageReport, adapterExternalToNative, adapterNativeToExternal} from '../../src/rig/canon-mhr-adapters.js';
import {VRM1_HUMANOID_BONES} from '../../src/kernel/standards/vrm.js';
import {createCanonRig, canonGroups, canonBoneCount} from '../../src/rig/canon.js';
import {canonBones} from '../../src/rig/canon-bones.js';
import {adapterCoverage as legacyCoverage} from '../../src/rig/canon-adapters.js';

test('Canon v2 data: 127 native MHR joints, 113 active, 72 face blends, 204 pose params', () => {
  assert.equal(CANON_MHR_SCHEMA, 'canon-mhr/2');
  assert.equal(MHR_JOINT_NAMES.length, 127);
  assert.equal(MHR_JOINT_PARENTS.length, 127);
  assert.equal(MHR_FACE_EXPRESSIONS.length, 72);
  assert.equal(MHR_POSE_PARAMETER_NAMES.length, 204);
  const stats = canonMhrStats();
  assert.equal(stats.nativeJoints, 127);
  assert.equal(stats.activeJoints, 113);
  assert.equal(stats.faceBlendshapes, 72);
  assert.equal(stats.identityBlendshapes, 45);
  // parents are valid and acyclic
  for (let i = 0; i < 127; i++) {
    const p = MHR_JOINT_PARENTS[i];
    assert.ok(p === -1 || (p >= 0 && p < 127 && p !== i), 'parent of ' + MHR_JOINT_NAMES[i]);
    let cursor = p, hops = 0;
    while (cursor >= 0 && hops++ < 127) cursor = MHR_JOINT_PARENTS[cursor];
    assert.ok(hops < 127, 'cycle at ' + MHR_JOINT_NAMES[i]);
  }
});

test('Canon v2 rest skeleton matches the measured MHR rest (metres, A-pose, +X = character left)', () => {
  const bones = createMhrRestSkeleton();
  assert.equal(bones.length, 127);
  const byName = Object.fromEntries(bones.map((b) => [b.name, b]));
  const pos = new THREE.Vector3();
  let maxErr = 0;
  for (const b of bones) {
    b.getWorldPosition(pos);
    const expected = MHR_REST_WORLD_POSITION[b.userData.mhrJointIndex];
    for (let k = 0; k < 3; k++) maxErr = Math.max(maxErr, Math.abs(pos.getComponent(k) - expected[k]));
  }
  assert.ok(maxErr < 1e-5, 'rest world reconstruction error ' + maxErr);
  const lw = byName.l_wrist.getWorldPosition(new THREE.Vector3());
  const rw = byName.r_wrist.getWorldPosition(new THREE.Vector3());
  assert.ok(lw.x > 0.5 && rw.x < -0.5, '+X is character left (A-pose)');
  const shoulder = byName.l_uparm.getWorldPosition(new THREE.Vector3());
  assert.ok(lw.y < shoulder.y - 0.2 && lw.y > 0.9, 'left wrist below shoulder in A-pose (measured ~1.113 m vs shoulder ~1.419 m)');
  assert.ok(lw.z > 0.05, 'wrist sits forward of the shoulder in the A-pose');
  const head = byName.c_head.getWorldPosition(new THREE.Vector3());
  assert.ok(head.y > 1.45, 'head height');
});

test('Canon v2 VRM 1.0 humanoid map covers 55/55 bones with distinct native targets', () => {
  const cov = vrmCoverage();
  assert.equal(cov.total, VRM1_HUMANOID_BONES.length);
  assert.equal(cov.mapped, VRM1_HUMANOID_BONES.length);
  assert.deepEqual(cov.missing, []);
  assert.equal(cov.ok, true);
  assert.equal(Object.keys(MHR_TO_VRM).length, VRM1_HUMANOID_BONES.length);
  for (const [native, vrm] of Object.entries(MHR_TO_VRM)) {
    assert.ok(MHR_JOINT_NAMES.includes(native), native);
    assert.ok(VRM1_HUMANOID_BONES.includes(vrm), vrm);
    assert.equal(VRM_TO_MHR[vrm], native);
  }
  // distinct native targets (no two VRM bones alias one MHR joint)
  const targets = Object.values(VRM_TO_MHR);
  assert.equal(new Set(targets).size, targets.length);
  assert.equal(VRM_TO_MHR.leftUpperArm, 'l_uparm');
  assert.equal(VRM_TO_MHR.leftHand, 'l_wrist');
  assert.equal(VRM_TO_MHR.rightLittleDistal, 'r_pinky3');
  assert.equal(VRM_TO_MHR.leftToes, 'l_ball');
});

test('Canon v2 canonical names, aliases and groups', () => {
  assert.equal(Object.keys(MHR_TO_CANON).length, 127);
  assert.equal(Object.keys(CANON_TO_MHR).length, 127);
  assert.equal(new Set(Object.values(MHR_TO_CANON)).size, 127, 'canonical names unique');
  const counts = Object.fromEntries(Object.entries(CANON_MHR_GROUPS).map(([k, v]) => [k, v.length]));
  assert.deepEqual(counts, {body: 28, hands: 46, face: 13, twist: 40});
  assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), 127);
  // groups are disjoint and cover every native joint exactly once
  const all = Object.values(CANON_MHR_GROUPS).flat();
  assert.equal(new Set(all).size, 127);
  assert.deepEqual([...all].sort(), [...Object.values(MHR_TO_CANON)].sort());

  // aliases resolve to real canonical names
  for (const [alias, canon] of Object.entries(CANON_MHR_ALIASES)) {
    assert.ok(CANON_TO_MHR[canon], 'alias ' + alias + ' -> ' + canon + ' is canonical');
    assert.equal(resolveCanonMhrName(alias).canon, canon);
  }
  assert.equal(resolveCanonMhrName('leftHand').native, 'l_wrist');
  assert.equal(resolveCanonMhrName('l_wrist').canon, 'leftHand');
  assert.equal(resolveCanonMhrName('hand_l').native, 'l_wrist');
  assert.equal(resolveCanonMhrName('upperarm_l').native, 'l_uparm');
  assert.equal(resolveCanonMhrName('wrist_twist_l').native, 'l_wrist_twist');
  assert.equal(resolveCanonMhrName('thumb_01_l').native, 'l_thumb1');
  assert.equal(resolveCanonMhrName('thumb_02_l').native, 'l_thumb2');
  assert.equal(resolveCanonMhrName('thumb_03_l').native, 'l_thumb3');
  assert.equal(resolveCanonMhrName('index_02_r').native, 'r_index2');
  assert.equal(resolveCanonMhrName('pinky_03_r').native, 'r_pinky3');
  assert.equal(resolveCanonMhrName('tongue0').native, 'c_tongue0');
  assert.equal(resolveCanonMhrName('not_a_bone'), null);
  // roles cover all joints
  assert.equal(Object.keys(JOINT_ROLES).length, 127);
  assert.equal(Object.keys(JOINT_GROUPS).length, 127);
  assert.equal(JOINT_GROUPS.c_jaw, 'face');
  assert.equal(JOINT_GROUPS.l_wrist, 'hands');
  assert.equal(JOINT_GROUPS.l_wrist_twist, 'twist');
  assert.equal(JOINT_GROUPS.root, 'body');
});

test('Canon v2 declared extensions are not native joints', () => {
  const nativeSet = new Set(MHR_JOINT_NAMES);
  const names = CANON_MHR_EXTENSIONS.map((e) => e.name);
  assert.equal(new Set(names).size, names.length);
  for (const ext of CANON_MHR_EXTENSIONS) {
    assert.ok(!nativeSet.has(ext.name), ext.name + ' must not be a native MHR joint');
    assert.ok(resolveCanonMhrName(ext.parent), 'extension parent ' + ext.parent + ' resolves');
    assert.ok(ext.phase === 3 || ext.phase === 4);
  }
  assert.equal(CANON_MHR_EXTENSION_GROUPS.jiggle.length, 11);
  assert.equal(CANON_MHR_EXTENSION_GROUPS.toes.length, 10);
  const stats = canonMhrStats();
  assert.deepEqual(stats.extensions, {jiggle: 11, toes: 10});
});

test('Canon v2 face controls map to native MHR blendshape names', () => {
  const faceSet = new Set(MHR_FACE_EXPRESSIONS);
  for (const [control, targets] of Object.entries(CANON_FACE_CONTROLS)) {
    assert.ok(Object.keys(targets).length > 0 || control === 'neutral', control);
    for (const name of Object.keys(targets)) assert.ok(faceSet.has(name), control + ' -> ' + name);
  }
  assert.ok('jawDrop' in CANON_FACE_CONTROLS.jawOpen);
  assert.ok('eyesClosed_L' in CANON_FACE_CONTROLS.blinkL);
  assert.ok('lipCornerPuller_L' in CANON_FACE_CONTROLS.smile);
});

test('createCanonMhrRig attaches to a real bone map / rest skeleton and drives aliases + face morphs', () => {
  const rig = createCanonMhrRig();
  const cov = rig.coverage();
  assert.equal(cov.present, 127);
  assert.deepEqual(cov.missingNative, []);
  assert.equal(rig.stats.nativeJoints, 127);
  // alias control set/get
  rig.controls.set('hand_l', {euler: [0, 0, 15]});
  assert.ok(Math.abs(rig.controls.get('leftHand').euler[2] - 15) < 1e-6);
  assert.equal(rig.controls.get('hand_l').native, 'l_wrist');
  rig.controls.setLocalQuaternion('leftIndexProximal', [0, 0, 0, 1]);
  assert.deepEqual(rig.controls.get('l_index1').quaternion.map((v) => +v.toFixed(6)), [0, 0, 0, 1]);
  // face morph mesh mock
  const dict = Object.fromEntries(MHR_FACE_EXPRESSIONS.map((name, i) => [name, i]));
  const mesh = {isMesh: true, morphTargetDictionary: dict, morphTargetInfluences: new Array(MHR_FACE_EXPRESSIONS.length).fill(0)};
  const withMesh = createCanonMhrRig({morphMeshes: [mesh]});
  const weights = withMesh.face.controlWeights('smile', 1);
  withMesh.face.set(weights);
  assert.ok(weights.lipCornerPuller_L > 0);
  assert.equal(mesh.morphTargetInfluences[dict.lipCornerPuller_L], weights.lipCornerPuller_L);
  assert.equal(mesh.morphTargetInfluences[dict.jawDrop], 0);
  assert.throws(() => withMesh.face.set({notABlend: 1}), /Unknown MHR face expression/);
  assert.throws(() => withMesh.controls.set('nope', {euler: [0, 0, 0]}), /Unknown or unavailable/);
  withMesh.controls.reset();
  assert.equal(mesh.morphTargetInfluences[dict.lipCornerPuller_L], 0);
});

test('Canon v2 adapters: every required external bone is mapped or explicitly unsupported', () => {
  assert.deepEqual([...CANON_MHR_ADAPTER_IDS].sort(), ['godot', 'handcraft', 'mixamo', 'soma', 'ue5', 'vrm']);
  const report = adapterCoverageReport();
  for (const [id, entry] of Object.entries(report)) {
    assert.equal(entry.ok, true, id + ' missing ' + entry.missing.join(','));
    assert.deepEqual(entry.missing, [], id);
    assert.deepEqual(entry.badTargets, [], id);
    assert.equal(entry.mapped + entry.unsupported, entry.total, id);
  }
  // exact expected totals / explicit unsupported entries
  assert.equal(report.vrm.total, 55); assert.equal(report.vrm.mapped, 55); assert.equal(report.vrm.unsupported, 0);
  assert.equal(report.mixamo.total, 64); assert.equal(report.mixamo.mapped, 62); assert.equal(report.mixamo.unsupported, 2);
  assert.equal(report.ue5.total, 55); assert.equal(report.ue5.unsupported, 2);
  assert.deepEqual([...CANON_MHR_ADAPTERS.ue5.unsupported].sort(), ['neck_02', 'spine_05']);
  assert.equal(report.godot.total, 56); assert.equal(report.godot.mapped, 56);
  assert.equal(report.handcraft.total, 32); assert.equal(report.handcraft.mapped, 32);
  assert.equal(report.soma.total, 78); assert.equal(report.soma.mapped, 78);
  // Handcraft locked thumb map + wrist
  assert.equal(adapterExternalToNative('handcraft', 'thumb_01_l'), 'l_thumb1');
  assert.equal(adapterExternalToNative('handcraft', 'thumb_02_l'), 'l_thumb2');
  assert.equal(adapterExternalToNative('handcraft', 'thumb_03_l'), 'l_thumb3');
  assert.equal(adapterExternalToNative('handcraft', 'thumb_03_r'), 'r_thumb3');
  assert.equal(adapterExternalToNative('handcraft', 'hand_r'), 'r_wrist');
  assert.equal(adapterExternalToNative('handcraft', 'index_01_r'), 'r_index1');
  assert.equal(adapterNativeToExternal('handcraft', 'l_wrist'), 'hand_l');
  // Handcraft map is injective and covers 15 finger tracks + wrist per hand
  const hcTargets = Object.values(CANON_MHR_ADAPTERS.handcraft.externalToNative);
  assert.equal(new Set(hcTargets).size, 32);
  assert.ok(!hcTargets.includes('l_thumb0') && !hcTargets.includes('l_pinky0'), 'thumb0/pinky0 stay at rest');
  // SOMA 78 public contract maps with recorded many-to-one folding
  assert.equal(SOMA_PUBLIC_JOINTS.length, 78);
  assert.equal(Object.keys(CANON_MHR_ADAPTERS.soma.externalToNative).length, 78);
  assert.ok(CANON_MHR_ADAPTERS.soma.folded.c_neck.includes('Neck1'));
  assert.ok(CANON_MHR_ADAPTERS.soma.folded.l_ball.includes('LeftToeEnd'));
  assert.equal(adapterExternalToNative('soma', 'LeftHandThumb1'), 'l_thumb0');
  // unknown adapter throws
  assert.throws(() => adapterCoverage('nope'), /Unknown Canon v2 adapter/);
});

test('legacy Canon shim: null-face apply no longer crashes, counts 25/40/15/11 = 91, groups correct', () => {
  assert.equal(canonBoneCount, 91);
  assert.deepEqual({body: canonGroups.body.length, hands: canonGroups.hands.length, face: canonGroups.face.length, jiggle: canonGroups.jiggle.length}, {body: 25, hands: 40, face: 15, jiggle: 11});
  assert.ok(canonGroups.hands.includes('thumb_04_l') && canonGroups.hands.includes('thumb_04_r'));
  assert.ok(canonGroups.jiggle.includes('jiggle_breast_l') && canonGroups.jiggle.includes('jiggle_breast_r'));
  assert.ok(!canonGroups.hands.includes('jaw') && !canonGroups.face.includes('jiggle_breast_l'));
  assert.equal(canonBones.length, 91);
  const rig = createCanonRig({jiggle: true});
  assert.deepEqual(rig.stats, {joints: 91, mesh: 'legacy skeleton-only shim — Canon v2 over MHR is canon-mhr.js', body: 25, hands: 40, face: 15, jiggle: 11});
  assert.equal(rig.face.raw, null);
  assert.equal(rig.face.life, null);
  const out = rig.apply({dt: 1 / 60});
  assert.equal(out.bones.length, 91);
  rig.controls.set('jaw', {euler: [25, 0, 0]});
  assert.ok(Math.abs(rig.controls.get('jaw').euler[0] - 25) < 1e-6);
  rig.apply({dt: 1 / 60});
  for (const id of ['mixamo', 'godot', 'ue5', 'humanoit']) {
    const cov = legacyCoverage(id);
    assert.equal(cov.ok, true, id + ' missing ' + cov.missing.join(','));
    assert.deepEqual(cov.missing, []);
  }
});
