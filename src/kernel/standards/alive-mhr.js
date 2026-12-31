// Alive -> native MHR target (kernel standards module; no imports outside src/kernel). Consumes all 8 deterministic alive layers from
// src/kernel/standards/alive.js (breath, blink, sway, saccade, lookAt,
// microExpression, idle, speech) and maps them onto:
//   - native MHR face blendshapes (72 names, eyesClosed / eyesLook* / brow / cheek / lip / jaw)
//   - native MHR joint local rotations in degrees (spine chain, clavicles,
//     c_neck, c_head)
// Pure, seeded and timer-free: same document + time -> identical target.

import {aliveFrame} from './alive.js';

export const MHR_FACE_EXPRESSIONS = Object.freeze(["browLowerer_L","browLowerer_R","cheekPuff_L","cheekPuff_R","cheekRaiser_L","cheekRaiser_R","cheekSuck_L","cheekSuck_R","chinRaiser_B","chinRaiser_T","dimpler_L","dimpler_R","eyesClosed_L","eyesClosed_R","eyesLookDown_L","eyesLookDown_R","eyesLookLeft_L","eyesLookLeft_R","eyesLookRight_L","eyesLookRight_R","eyesLookUp_L","eyesLookUp_R","innerBrowRaiser_L","innerBrowRaiser_R","jawDrop","jawSidewaysLeft","jawSidewaysRight","jawThrust","lidTightener_L","lidTightener_R","lipCornerDepressor_L","lipCornerDepressor_R","lipCornerPuller_L","lipCornerPuller_R","lipFunneler_LB","lipFunneler_LT","lipFunneler_RB","lipFunneler_RT","lipPressor_L","lipPressor_R","lipPucker_L","lipPucker_R","lipStretcher_L","lipStretcher_R","lipSuck_LB","lipSuck_LT","lipSuck_RB","lipSuck_RT","lipTightener_L","lipTightener_R","lipsToward_LB","lipsToward_LT","lipsToward_RB","lipsToward_RT","lowerLipDepressor_L","lowerLipDepressor_R","mouthLeft","mouthRight","nasolabialFurrow_L","nasolabialFurrow_R","noseWrinkler_L","noseWrinkler_R","nostrilCompressor_L","nostrilCompressor_R","nostrilDilator_L","nostrilDilator_R","outerBrowRaiser_L","outerBrowRaiser_R","upperLidRaiser_L","upperLidRaiser_R","upperLipRaiser_L","upperLipRaiser_R"]);

const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));
const finite = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

function addFace(face, name, value) {
  if (!(name in face)) throw new Error('Unknown MHR face expression: ' + name);
  face[name] = clamp01(face[name] + value);
}
function setFaceMax(face, name, value) {
  if (!(name in face)) throw new Error('Unknown MHR face expression: ' + name);
  face[name] = Math.max(face[name], clamp01(value));
}

// Micro-expression name -> MHR blendshape weights at full intensity.
export const MICRO_EXPRESSION_MHR = Object.freeze({
  browRaise: {innerBrowRaiser_L: 0.7, innerBrowRaiser_R: 0.7, outerBrowRaiser_L: 0.7, outerBrowRaiser_R: 0.7},
  browLower: {browLowerer_L: 0.8, browLowerer_R: 0.8},
  cheekRaise: {cheekRaiser_L: 0.8, cheekRaiser_R: 0.8},
  lipPress: {lipPressor_L: 0.8, lipPressor_R: 0.8},
  jawSet: {chinRaiser_T: 0.8, upperLipRaiser_L: 0.35, upperLipRaiser_R: 0.35},
  none: {},
});

// Alive layer -> MHR channel mapping documentation (used by tests/docs).
export const ALIVE_MHR_CROSSWALK = Object.freeze({
  breath: {blendshapes: [], joints: ['c_spine0', 'c_spine1', 'c_spine3', 'l_clavicle', 'r_clavicle']},
  blink: {blendshapes: ['eyesClosed_L', 'eyesClosed_R'], joints: []},
  sway: {blendshapes: [], joints: ['c_spine0', 'c_spine2', 'c_neck', 'c_head']},
  saccade: {blendshapes: ['eyesLookLeft_L', 'eyesLookLeft_R', 'eyesLookRight_L', 'eyesLookRight_R', 'eyesLookUp_L', 'eyesLookUp_R', 'eyesLookDown_L', 'eyesLookDown_R'], joints: []},
  lookAt: {blendshapes: ['eyesLookLeft_L', 'eyesLookLeft_R', 'eyesLookRight_L', 'eyesLookRight_R', 'eyesLookUp_L', 'eyesLookUp_R', 'eyesLookDown_L', 'eyesLookDown_R'], joints: []},
  microExpression: {blendshapes: ['innerBrowRaiser_L', 'browLowerer_L', 'cheekRaiser_L', 'lipPressor_L', 'chinRaiser_T'], joints: []},
  idle: {blendshapes: [], joints: ['c_spine0', 'c_spine1', 'c_neck', 'c_head']},
  speech: {blendshapes: [], joints: ['c_neck', 'c_head']},
});

function addJoint(joints, name, rx, ry, rz) {
  const current = joints[name] || [0, 0, 0];
  joints[name] = [current[0] + rx, current[1] + ry, current[2] + rz];
}

// Map an aliveFrame() output to MHR face blendshape weights (0..1) and joint
// euler offsets (degrees, applied in Three.js 'ZYX' order on local rotation).
export function aliveFrameToMhrTarget(frame) {
  const face = Object.fromEntries(MHR_FACE_EXPRESSIONS.map((name) => [name, 0]));
  const joints = {};
  const active = frame?.active || {};

  // breath: ribcage opens + clavicles rise slightly
  const breath = Math.max(-1.5, Math.min(1.5, finite(frame?.breath, 0)));
  if (Math.abs(breath) > 1e-6) {
    addJoint(joints, 'c_spine0', -breath * 0.17, 0, 0);
    addJoint(joints, 'c_spine1', -breath * 0.4, 0, 0);
    addJoint(joints, 'c_spine3', -breath * 0.8, 0, 0);
    addJoint(joints, 'l_clavicle', 0, 0, -breath * 0.6);
    addJoint(joints, 'r_clavicle', 0, 0, breath * 0.6);
  }

  // blink (L/R seeded lag)
  const blinkL = clamp01(frame?.blinkL);
  const blinkR = clamp01(frame?.blinkR);
  if (blinkL > 1e-5) setFaceMax(face, 'eyesClosed_L', blinkL);
  if (blinkR > 1e-5) setFaceMax(face, 'eyesClosed_R', blinkR);

  // gaze = saccade + lookAt drift; positive yaw = look left, positive pitch = look up
  const gazeYaw = finite(frame?.gaze?.yaw) + finite(frame?.lookAt?.yaw);
  const gazePitch = finite(frame?.gaze?.pitch) + finite(frame?.lookAt?.pitch);
  const yawW = clamp01(Math.abs(gazeYaw) / 25);
  const pitchW = clamp01(Math.abs(gazePitch) / 15);
  if (gazeYaw > 0.05) {
    addFace(face, 'eyesLookLeft_L', yawW);
    addFace(face, 'eyesLookLeft_R', yawW);
  } else if (gazeYaw < -0.05) {
    addFace(face, 'eyesLookRight_L', yawW);
    addFace(face, 'eyesLookRight_R', yawW);
  }
  if (gazePitch > 0.05) {
    addFace(face, 'eyesLookUp_L', pitchW);
    addFace(face, 'eyesLookUp_R', pitchW);
  } else if (gazePitch < -0.05) {
    addFace(face, 'eyesLookDown_L', pitchW);
    addFace(face, 'eyesLookDown_R', pitchW);
  }

  // micro-expression pulse (alive intensity is 0.15..0.4 * weight; scale to visible)
  const micro = frame?.microExpression || {name: 'none', intensity: 0};
  const microGain = clamp01(finite(micro.intensity) * 2.4);
  const microWeights = MICRO_EXPRESSION_MHR[micro.name] || {};
  for (const [name, weight] of Object.entries(microWeights)) addFace(face, name, weight * microGain);

  // sway + idle + speech nod -> spine / neck / head
  const sway = frame?.sway || {};
  const idle = frame?.idle || {};
  const speech = frame?.speech || {};
  const yaw = finite(sway.yaw) + finite(idle.yaw);
  const pitch = finite(sway.pitch) + finite(idle.pitch);
  const roll = finite(sway.roll) + finite(idle.roll);
  const nod = finite(speech.nod);
  if (Math.abs(yaw) + Math.abs(pitch) + Math.abs(roll) + Math.abs(nod) > 1e-6) {
    addJoint(joints, 'c_spine0', pitch * 0.08, yaw * 0.12, roll * 0.14);
    addJoint(joints, 'c_spine2', pitch * 0.1, yaw * 0.12, roll * 0.12);
    addJoint(joints, 'c_neck', pitch * 0.35 + nod * 0.5, yaw * 0.35, roll * 0.35);
    addJoint(joints, 'c_head', pitch * 0.45 + nod * 0.5, yaw * 0.45, roll * 0.45);
  }

  // per-layer contribution summary (for tests/UI: every enabled layer must show up)
  const layers = {
    breath: Math.abs(breath) > 1e-6,
    blink: blinkL > 1e-5 || blinkR > 1e-5,
    sway: Math.abs(finite(sway.yaw)) + Math.abs(finite(sway.pitch)) + Math.abs(finite(sway.roll)) > 1e-6,
    saccade: Math.abs(finite(frame?.gaze?.yaw)) + Math.abs(finite(frame?.gaze?.pitch)) > 1e-6,
    lookAt: Math.abs(finite(frame?.lookAt?.yaw)) + Math.abs(finite(frame?.lookAt?.pitch)) > 1e-6,
    microExpression: microGain > 1e-6 && micro.name !== 'none',
    idle: Math.abs(finite(idle.yaw)) + Math.abs(finite(idle.pitch)) + Math.abs(finite(idle.roll)) > 1e-6,
    speech: Math.abs(nod) > 1e-6,
  };
  return {time: frame?.time ?? 0, active, face, joints, layers, frame};
}

export function aliveMhrTarget(document, time) {
  return aliveFrameToMhrTarget(aliveFrame(document, time));
}

// Apply an alive target to a Canon v2 MHR rig (created by createCanonMhrRig).
// Joint eulers use the same 'ZYX' local convention as rig.controls.set.
export function applyAliveMhrTarget(rig, target) {
  if (!rig) throw new Error('applyAliveMhrTarget needs a Canon v2 rig');
  rig.face.set(target.face || {});
  for (const [joint, euler] of Object.entries(target.joints || {})) {
    rig.controls.set(joint, {euler});
  }
  return target;
}
