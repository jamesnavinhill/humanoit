import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MHR_JOINT_NAMES, MHR_JOINT_PARENTS, MHR_REST_LOCAL_TRANSLATION, MHR_REST_LOCAL_QUATERNION, MHR_FACE_EXPRESSIONS,
} from '../../src/rig/canon-mhr-data.js';
import {
  qMul, qConj, qFromRotvec, qRotate, qNormalize, restWorldQuats, jawDelta, applyJawDelta, gazeDelta, applyGazeDelta,
  createMhrDonorRuntime, MHR_DONOR_SCHEMA, MHR_FACE_DONOR_LAYER,
} from '../../src/rig/canon-mhr-donors.js';

const CAL = MHR_FACE_DONOR_LAYER.calibration;
const WORLD = restWorldQuats(MHR_REST_LOCAL_QUATERNION);
const JIDX = Object.fromEntries(MHR_JOINT_NAMES.map((n, i) => [n, i]));
const wq = (name) => WORLD[JIDX[name]];
const parentWorldOf = (name) => {
  const p = MHR_JOINT_PARENTS[JIDX[name]];
  return p < 0 ? [0, 0, 0, 1] : WORLD[p];
};
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, a + ' vs ' + b);
const arrNear = (a, b, eps = 1e-5) => {
  assert.equal(a.length, b.length);
  for (let i = 0; i < a.length; i++) near(a[i], b[i], eps);
};
const sameQuatUpToSign = (a, b, eps = 1e-5) => {
  const same = Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]);
  near(same, 1, eps);
};
const restPos = (name) => MHR_REST_LOCAL_TRANSLATION[JIDX[name]];
const restQuat = (name) => MHR_REST_LOCAL_QUATERNION[JIDX[name]];

test('donor layer data: 16 skinned parts, calibration, targets, licences', () => {
  const layer = MHR_FACE_DONOR_LAYER;
  assert.equal(layer.schema, MHR_DONOR_SCHEMA);
  assert.equal(Object.keys(layer.parts).length, 16);
  assert.deepEqual(layer.calibration.jawOrder, ['jawDrop', 'jawSidewaysLeft', 'jawSidewaysRight', 'jawThrust']);
  for (const side of ['l_eye', 'r_eye']) {
    assert.deepEqual(Object.keys(layer.calibration.gaze[side]).sort(),
      ['eyesLookDown_' + side[0].toUpperCase(), 'eyesLookLeft_' + side[0].toUpperCase(), 'eyesLookRight_' + side[0].toUpperCase(), 'eyesLookUp_' + side[0].toUpperCase()].sort());
  }
  const faceSet = new Set(MHR_FACE_EXPRESSIONS);
  for (const [name, part] of Object.entries(layer.parts)) {
    assert.ok(part.verts > 0 && part.faces > 0, name);
    assert.ok(part.joints.every((j) => MHR_JOINT_NAMES.includes(j)), name + ' joints');
    assert.ok(part.targets.every((t) => faceSet.has(t) || t === 'tongueOut'), name + ' targets');
  }
  assert.deepEqual(layer.parts.eye_l_sclera.joints, ['l_eye']);
  assert.deepEqual(layer.parts.teeth_lower_teeth.joints, ['c_jaw']);
  assert.deepEqual(layer.parts.teeth_upper_teeth.joints, ['c_head']);
  assert.deepEqual(layer.parts.tongue.joints, ['c_tongue0', 'c_tongue1', 'c_tongue2', 'c_tongue3', 'c_tongue4']);
  assert.deepEqual(layer.parts.tongue.targets, ['tongueOut']);
  assert.ok(layer.parts.lash_l.targets.includes('eyesClosed_L'));
  assert.ok(layer.parts.brow_l.targets.includes('innerBrowRaiser_L'));
  assert.equal(layer.tongue.tongueOut.target, 'tongueOut');
  assert.equal(layer.tongue.tongueOut.jawDrop, 0.8);
  assert.equal(layer.glbChecks.pass, layer.glbChecks.total);
  assert.ok(layer.licences.MHR.includes('Apache-2.0') && layer.licences['GNM v4'].includes('Apache-2.0'));
});

test('quaternion helpers: rotvec, vector rotation, composition', () => {
  assert.deepEqual(qFromRotvec([0, 0, 0]), [0, 0, 0, 1]);
  const qy = qFromRotvec([0, Math.PI / 2, 0]);
  arrNear(qRotate(qy, [1, 0, 0]), [0, 0, -1], 1e-9);
  arrNear(qRotate(qFromRotvec([Math.PI / 2, 0, 0]), [0, 1, 0]), [0, 0, 1], 1e-9);
  const a = qFromRotvec([0.2, -0.1, 0.3]);
  const b = qFromRotvec([-0.05, 0.4, 0.1]);
  const v = [0.3, -0.7, 0.5];
  arrNear(qRotate(qMul(a, b), v), qRotate(a, qRotate(b, v)), 1e-9);
  arrNear(qMul(qNormalize(a), qConj(qNormalize(a))), [0, 0, 0, 1], 1e-9);
});

test('restWorldQuats reproduces the MHR rest frames (c_jaw parent c_head = 180deg about (1,1,1))', () => {
  for (const q of WORLD) near(Math.hypot(q[0], q[1], q[2], q[3]), 1, 1e-6);
  arrNear(wq('c_head'), [0.5, 0.5, 0.5, 0.5], 1e-6);
  sameQuatUpToSign(wq('c_jaw'), [0, 0, 0, 1], 1e-5);
  sameQuatUpToSign(parentWorldOf('l_eye'), [0.5, 0.5, 0.5, 0.5], 1e-6);
});

test('jaw calibration matches the Python fit (jawDrop, half weight, combined with sideways)', () => {
  const d1 = jawDelta(CAL, {jawDrop: 1});
  near(d1.q[3], Math.cos(0.276536 / 2), 1e-4);
  near(2 * Math.acos(Math.abs(d1.q[3])) * 180 / Math.PI, 15.8444, 2e-3);
  arrNear(d1.t, [0.000217, -0.002141, -0.007209], 2e-6);
  const dHalf = jawDelta(CAL, {jawDrop: 0.5});
  near(2 * Math.acos(Math.abs(dHalf.q[3])) * 180 / Math.PI, 7.9222, 2e-3);
  arrNear(dHalf.t, [0.0001085, -0.0010705, -0.0036045], 2e-6);
  const dCombo = jawDelta(CAL, {jawDrop: 1, jawSidewaysLeft: 0.4});
  near(2 * Math.acos(Math.abs(dCombo.q[3])) * 180 / Math.PI, 15.860398, 2e-3);
  arrNear(dCombo.q, [0.13776574, 0.00571225, 0.00477023, 0.99043688], 1e-4);
  arrNear(dCombo.t, [0.00147701, -0.00217104, -0.00660758], 2e-6);
  assert.deepEqual(jawDelta(CAL, {}).q, [0, 0, 0, 1]);
  assert.deepEqual(jawDelta(CAL, {}).t, [0, 0, 0]);
});

test('applyJawDelta reproduces the world rigid transform in the c_head frame', () => {
  const face = {jawDrop: 1, jawSidewaysLeft: 0.4};
  const qp = parentWorldOf('c_jaw');
  const out = applyJawDelta({calibration: CAL, face, parentWorldQuat: qp, restLocalPosition: restPos('c_jaw'), restLocalQuaternion: restQuat('c_jaw')});
  const {q, t} = jawDelta(CAL, face);
  // parent-frame position delta rotates back to the world translation
  arrNear(qRotate(qp, [out.position[0] - restPos('c_jaw')[0], out.position[1] - restPos('c_jaw')[1], out.position[2] - restPos('c_jaw')[2]]), t, 1e-7);
  // world rotation delta: (qp qLocal') * conj(qp qRestLocal) == q_world (up to sign)
  const restWorld = qMul(qp, restQuat('c_jaw'));
  const newWorld = qMul(qp, out.quaternion);
  sameQuatUpToSign(qMul(newWorld, qConj(restWorld)), q, 1e-5);
  near(out.rotationDeg, 2 * Math.acos(Math.abs(q[3])) * 180 / Math.PI, 1e-6);
});

test('gaze calibration matches the Python fit (eyesLook* per eye, summed vectors)', () => {
  const deg = (side, face) => gazeDelta(CAL, face, side).deg;
  near(deg('l_eye', {eyesLookLeft_L: 1}), 8.2983, 2e-3);
  near(deg('l_eye', {eyesLookRight_L: 1}), 5.0870, 2e-3);
  near(deg('l_eye', {eyesLookUp_L: 1}), 21.2966, 2e-3);
  near(deg('l_eye', {eyesLookDown_L: 1}), 28.2397, 2e-3);
  near(deg('r_eye', {eyesLookLeft_R: 1}), 5.0869, 2e-3);
  near(deg('r_eye', {eyesLookRight_R: 1}), 8.2980, 2e-3);
  near(deg('r_eye', {eyesLookUp_R: 1}), 21.0041, 2e-3);
  near(deg('r_eye', {eyesLookDown_R: 1}), 28.9310, 2e-3);
  near(deg('l_eye', {eyesLookLeft_L: 0.5, eyesLookUp_L: 0.5}), 12.184786, 2e-3);
  near(deg('r_eye', {eyesLookRight_R: 0.7, eyesLookDown_R: 0.3}), 9.759534, 2e-3);
  near(deg('l_eye', {}), 0);
  // left and right eye are independent blendshape families
  near(deg('l_eye', {eyesLookLeft_R: 1}), 0);
  near(deg('r_eye', {eyesLookLeft_L: 1}), 0);
});

test('applyGazeDelta reproduces the world rotation in the c_head frame', () => {
  const face = {eyesLookLeft_L: 0.5, eyesLookUp_L: 0.5};
  const side = 'l_eye';
  const qp = parentWorldOf(side);
  const out = applyGazeDelta({calibration: CAL, face, side, parentWorldQuat: qp, restLocalQuaternion: restQuat(side)});
  const {q, deg} = gazeDelta(CAL, face, side);
  const restWorld = qMul(qp, restQuat(side));
  const newWorld = qMul(qp, out.quaternion);
  sameQuatUpToSign(qMul(newWorld, qConj(restWorld)), q, 1e-5);
  near(out.deg, deg, 1e-9);
});

function mockBones() {
  const mk = () => ({
    position: {x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; }},
    quaternion: {x: 0, y: 0, z: 0, w: 1, set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; }},
  });
  const restLocal = Object.fromEntries(MHR_JOINT_NAMES.map((name, i) => {
    const t = MHR_REST_LOCAL_TRANSLATION[i];
    const q = MHR_REST_LOCAL_QUATERNION[i];
    return [name, {
      position: {x: t[0], y: t[1], z: t[2]},
      quaternion: {x: q[0], y: q[1], z: q[2], w: q[3]},
    }];
  }));
  const tongue = Object.fromEntries([0, 1, 2, 3, 4].map((i) => ['c_tongue' + i, mk()]));
  return {controls: {restLocal, boneByNative: {c_jaw: mk(), l_eye: mk(), r_eye: mk(), ...tongue}}};
}

test('createMhrDonorRuntime drives c_jaw, l_eye/r_eye and tongueOut on mock bones', () => {
  const rig = mockBones();
  const tongueMesh = {isMesh: true, morphTargetDictionary: {tongueOut: 2}, morphTargetInfluences: [0, 0, 0]};
  const extras = {schema: MHR_DONOR_SCHEMA, source: 'mock', calibration: CAL, tongue: MHR_FACE_DONOR_LAYER.tongue, parts: MHR_FACE_DONOR_LAYER.parts};
  const gltf = {asset: {extras: {mhrDonors: extras}}, scene: {traverse(fn) { fn(tongueMesh); }}};
  const rt = createMhrDonorRuntime({gltf, rig});
  assert.ok(rt);
  assert.deepEqual(rt.has, {jaw: true, eyes: true, tongueOut: true});
  assert.equal(rt.summary().parts, 16);
  assert.equal(rt.tongueOutPreset.target, 'tongueOut');

  const rep = rt.apply({jawDrop: 1, eyesLookLeft_L: 1, eyesLookLeft_R: 1}, {tongueOut: 1});
  near(rep.jawDeg, 15.8444, 2e-3);
  near(rep.gazeDeg.l_eye, 8.2983, 2e-3);
  near(rep.gazeDeg.r_eye, 5.0869, 2e-3);
  assert.equal(rep.tongueOut, 1);
  assert.equal(tongueMesh.morphTargetInfluences[2], 1);
  const jb = rig.controls.boneByNative.c_jaw;
  assert.notEqual(jb.quaternion.w, restQuat('c_jaw')[3]);
  const lb = rig.controls.boneByNative.l_eye;
  assert.notEqual(lb.quaternion.w, restQuat('l_eye')[3]);
  // c_jaw translation: world t rotated into c_head local frame
  const qp = parentWorldOf('c_jaw');
  const tLocal = qRotate(qConj(qp), CAL.jaw.jawDrop.t);
  near(jb.position.x, restPos('c_jaw')[0] + tLocal[0], 1e-7);
  near(jb.position.y, restPos('c_jaw')[1] + tLocal[1], 1e-7);
  near(jb.position.z, restPos('c_jaw')[2] + tLocal[2], 1e-7);

  // empty weights -> back to rest, tongueOut off
  const rep0 = rt.apply({}, {tongueOut: 0});
  assert.equal(rep0.jawDeg, 0);
  assert.equal(rep0.gazeDeg.l_eye, 0);
  assert.equal(tongueMesh.morphTargetInfluences[2], 0);
  arrNear([jb.quaternion.x, jb.quaternion.y, jb.quaternion.z, jb.quaternion.w], restQuat('c_jaw'), 1e-9);
  arrNear([jb.position.x, jb.position.y, jb.position.z], restPos('c_jaw'), 1e-9);
  arrNear([lb.quaternion.x, lb.quaternion.y, lb.quaternion.z, lb.quaternion.w], restQuat('l_eye'), 1e-9);
});

test('createMhrDonorRuntime returns null for a body-only GLB (no donor extras)', () => {
  assert.equal(createMhrDonorRuntime({gltf: {asset: {extras: {}}, scene: {traverse() {}}}, rig: mockBones()}), null);
  assert.equal(createMhrDonorRuntime({gltf: {asset: {}}, rig: mockBones()}), null);
});

test('donor layer data carries the look identity and refit (eyes + mouth)', () => {
  const layer = MHR_FACE_DONOR_LAYER;
  assert.ok(layer.identity && Object.keys(layer.identity).length > 20);
  assert.equal(layer.identity.identity_00, -0.85);
  assert.equal(layer.identity.identity_20, -1.5);
  assert.equal(layer.identity.identity_39, 1.4);
  assert.ok(layer.refit?.eyes?.l_eye?.centre?.length === 3);
  assert.ok(layer.refit.eyes.l_eye.scale > 0.75 && layer.refit.eyes.l_eye.scale <= 1.12);
  assert.ok(layer.refit?.mouth && layer.refit.mouth.ty > 0.004 && layer.refit.mouth.sx > 1.1 && layer.refit.mouth.width1 > 0.047);
});

test('createMhrDonorRuntime tongueDrop pitches c_tongue0..4 with jawDrop unless tongueOut is on', () => {
  const mkRt = () => {
    const rig = mockBones();
    const tongueMesh = {isMesh: true, morphTargetDictionary: {tongueOut: 0}, morphTargetInfluences: [0]};
    const extras = {schema: MHR_DONOR_SCHEMA, source: 'mock', calibration: CAL, tongue: MHR_FACE_DONOR_LAYER.tongue, parts: MHR_FACE_DONOR_LAYER.parts};
    const gltf = {asset: {extras: {mhrDonors: extras}}, scene: {traverse(fn) { fn(tongueMesh); }}};
    return {rt: createMhrDonorRuntime({gltf, rig}), rig, tongueMesh};
  };
  const a = mkRt();
  assert.deepEqual(a.rt.tongueDrop.rotZ, [-4, -3, -2, -1, 0]);
  assert.deepEqual(a.rt.tongueDrop.shift, [0, -0.0015, 0]);
  a.rt.apply({jawDrop: 1}, {tongueOut: 0});
  const t0 = a.rig.controls.boneByNative.c_tongue0;
  const rq0 = restQuat('c_tongue0');
  const dot0 = Math.abs(t0.quaternion.x * rq0[0] + t0.quaternion.y * rq0[1] + t0.quaternion.z * rq0[2] + t0.quaternion.w * rq0[3]);
  near(2 * Math.acos(Math.min(1, dot0)) * 180 / Math.PI, 4.0, 0.02);
  near(t0.position.y, restPos('c_tongue0')[1] - 0.0015, 1e-7);
  const t4 = a.rig.controls.boneByNative.c_tongue4;
  arrNear([t4.quaternion.x, t4.quaternion.y, t4.quaternion.z, t4.quaternion.w], restQuat('c_tongue4'), 1e-9);
  // tongueOut snaps the jaw and disables the jaw-driven tongue drop
  const b = mkRt();
  const bt0 = b.rig.controls.boneByNative.c_tongue0;
  const bq = restQuat('c_tongue0');
  bt0.quaternion.x = bq[0]; bt0.quaternion.y = bq[1]; bt0.quaternion.z = bq[2]; bt0.quaternion.w = bq[3];
  bt0.position.y = restPos('c_tongue0')[1];
  b.rt.apply({jawDrop: 1}, {tongueOut: 1});
  arrNear([bt0.quaternion.x, bt0.quaternion.y, bt0.quaternion.z, bt0.quaternion.w], restQuat('c_tongue0'), 1e-9);
  near(bt0.position.y, restPos('c_tongue0')[1], 1e-9);
});
