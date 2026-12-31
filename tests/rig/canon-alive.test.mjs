import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALIVE_MHR_CROSSWALK, MICRO_EXPRESSION_MHR, aliveFrameToMhrTarget, aliveMhrTarget, applyAliveMhrTarget,
} from '../../src/rig/canon-alive-mhr.js';
import {MHR_FACE_EXPRESSIONS} from '../../src/rig/canon-mhr-data.js';
import {createCanonMhrRig} from '../../src/rig/canon-mhr.js';
import {aliveProvider} from '../../src/kernel/providers/alive-provider.js';
import {aliveFrame, ALIVE_DEFAULT_LAYERS, normalizeAliveLayers} from '../../src/kernel/standards/alive.js';

const allOnDoc = (seed = 7) => {
  const layers = normalizeAliveLayers({});
  for (const name of Object.keys(layers)) layers[name].enabled = true;
  return {alive: {seed, layers}};
};

test('alive -> MHR crosswalk covers all 8 layers', () => {
  const layers = Object.keys(ALIVE_DEFAULT_LAYERS);
  assert.deepEqual(Object.keys(ALIVE_MHR_CROSSWALK).sort(), [...layers].sort());
  assert.equal(layers.length, 8);
  const faceSet = new Set(MHR_FACE_EXPRESSIONS);
  for (const [name, entry] of Object.entries(ALIVE_MHR_CROSSWALK)) {
    assert.ok(entry.blendshapes.length + entry.joints.length > 0, name + ' has a target');
    for (const b of entry.blendshapes) assert.ok(faceSet.has(b), name + ' blendshape ' + b);
  }
  for (const [name, weights] of Object.entries(MICRO_EXPRESSION_MHR)) {
    for (const b of Object.keys(weights)) assert.ok(faceSet.has(b), name + ' ' + b);
  }
});

test('all 8 alive layers produce native MHR contributions over time', () => {
  const doc = allOnDoc(7);
  const seen = Object.fromEntries(Object.keys(ALIVE_DEFAULT_LAYERS).map((n) => [n, 0]));
  const faceSet = new Set(MHR_FACE_EXPRESSIONS);
  const samples = [];
  for (let t = 0; t <= 40; t += 0.02) {
    const target = aliveMhrTarget(doc, t);
    for (const [name, active] of Object.entries(target.layers)) if (active) seen[name] += 1;
    for (const name of Object.keys(target.face)) assert.ok(faceSet.has(name));
    for (const value of Object.values(target.face)) assert.ok(value >= 0 && value <= 1);
    samples.push(target);
  }
  for (const [name, count] of Object.entries(seen)) assert.ok(count > 0, 'layer ' + name + ' never contributed');
  // blink specifically drives eyesClosed_L/R
  const blink = samples.find((s) => s.layers.blink);
  assert.ok(blink, 'blink sample');
  assert.ok(blink.face.eyesClosed_L > 0 || blink.face.eyesClosed_R > 0);
  // micro-expression drives at least one face blendshape
  const micro = samples.find((s) => s.layers.microExpression);
  assert.ok(micro, 'micro-expression sample');
  assert.ok(Object.values(micro.face).some((v) => v > 0), 'micro-expression face weights');
  // saccade/lookAt drive eye-look blendshapes
  const gaze = samples.find((s) => s.layers.saccade || s.layers.lookAt);
  assert.ok(gaze, 'gaze sample');
  assert.ok(['eyesLookLeft_L', 'eyesLookRight_L', 'eyesLookUp_L', 'eyesLookDown_L'].some((n) => gaze.face[n] > 0));
  // sway/idle drive neck/head joints
  const sway = samples.find((s) => s.layers.sway || s.layers.idle);
  assert.ok(sway && sway.joints.c_neck && sway.joints.c_head);
  // breath drives spine + clavicles
  const breath = samples.find((s) => s.layers.breath && Math.abs(s.joints.c_spine3?.[0] || 0) > 0.01);
  assert.ok(breath && breath.joints.l_clavicle && breath.joints.r_clavicle);
});

test('speech nod layer is consumed when enabled and off by default', () => {
  const offDoc = {alive: {seed: 7, layers: normalizeAliveLayers({})}};
  assert.equal(offDoc.alive.layers.speech.enabled, false);
  const onDoc = allOnDoc(7);
  let sawNod = false;
  for (let t = 0; t <= 10; t += 0.01) {
    const off = aliveMhrTarget(offDoc, t);
    const on = aliveMhrTarget(onDoc, t);
    assert.equal(off.layers.speech, false);
    if (on.layers.speech) {
      sawNod = true;
      assert.ok(Math.abs(on.joints.c_neck[0] - off.joints.c_neck[0] - (on.frame.speech.nod * 0.5)) < 1e-9, 'speech nod adds to c_neck pitch');
      assert.ok(Math.abs(on.joints.c_head[0] - off.joints.c_head[0] - (on.frame.speech.nod * 0.5)) < 1e-9, 'speech nod adds to c_head pitch');
      break;
    }
  }
  assert.ok(sawNod, 'speech nod became active');
});

test('alive MHR target is deterministic from seed + time, no timers/random', () => {
  const doc = allOnDoc(11);
  const a = aliveMhrTarget(doc, 3.2);
  const b = aliveMhrTarget({alive: {seed: 11, layers: structuredClone(doc.alive.layers)}}, 3.2);
  assert.deepEqual(a.face, b.face);
  assert.deepEqual(a.joints, b.joints);
  const c = aliveMhrTarget(allOnDoc(12), 3.2);
  assert.ok(JSON.stringify(a.face) !== JSON.stringify(c.face) || JSON.stringify(a.joints) !== JSON.stringify(c.joints), 'seed changes output');
  // frame-level replay through the provider method
  const p1 = aliveProvider.mhrTarget(doc, 3.2);
  const p2 = aliveProvider.mhrTarget(doc, 3.2);
  assert.deepEqual(p1.face, p2.face);
  assert.deepEqual(p1.joints, p2.joints);
});

test('applyAliveMhrTarget writes face morphs + joint rotations on a Canon v2 rig', () => {
  const dict = Object.fromEntries(MHR_FACE_EXPRESSIONS.map((name, i) => [name, i]));
  const mesh = {isMesh: true, morphTargetDictionary: dict, morphTargetInfluences: new Array(MHR_FACE_EXPRESSIONS.length).fill(0)};
  const rig = createCanonMhrRig({morphMeshes: [mesh]});
  const doc = allOnDoc(7);
  let applied = null;
  for (let t = 0; t <= 40 && !applied; t += 0.02) {
    const target = aliveMhrTarget(doc, t);
    if (target.layers.blink && target.layers.sway) applied = target;
  }
  assert.ok(applied, 'found a frame with blink + sway');
  applyAliveMhrTarget(rig, applied);
  assert.equal(mesh.morphTargetInfluences[dict.eyesClosed_L], applied.face.eyesClosed_L);
  assert.ok(applied.face.eyesClosed_L > 0);
  const neck = rig.controls.get('c_neck').euler;
  assert.ok(Math.abs(neck[1] - applied.joints.c_neck[1]) < 1e-5);
  // face morphs + joints genuinely move the mesh/bones
  assert.ok(rig.controls.get('c_head').euler.some((v) => Math.abs(v) > 1e-5));
});

test('alive provider advertises all 8 layers and MHR target', () => {
  assert.deepEqual(aliveProvider.layerNames(), Object.keys(ALIVE_DEFAULT_LAYERS));
  for (const cap of ['alive.breathing', 'alive.blink', 'alive.sway', 'alive.saccade', 'alive.lookAt', 'alive.microExpression', 'alive.idle', 'alive.speech', 'alive.mhr']) {
    assert.ok(aliveProvider.manifest.capabilities.includes(cap), cap);
  }
  const doc = allOnDoc(3);
  const frame = aliveFrame(doc, 2.5);
  const target = aliveProvider.mhrTarget(doc, 2.5);
  assert.deepEqual(target.frame.time, frame.time);
  assert.equal(Object.keys(target.face).length, 72);
});
