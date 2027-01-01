// Canon v2 face-donor runtime for the native MHR GLB + GNM donor layer (Phase 3).
//
// The donor GLB (body/mhr/mhr_face_lod1.glb) carries:
//   - native MHR body (127 joints, 117 morphs, opened eye sockets, mucosa mouth pocket);
//   - donor meshes skinned to native joints: eyes -> l_eye/r_eye, upper teeth -> c_head,
//     lower teeth -> c_jaw, mouth_sock -> c_head/c_jaw, tongue -> c_tongue0..4,
//     lashes/brows -> c_head + face-blend morph targets;
//   - asset.extras.mhrDonors: calibration (jaw rigid transforms per jaw blendshape,
//     gaze rotvecs per eyesLook* blendshape), tongueOut preset, part table.
//
// MHR's c_jaw / l_eye / r_eye joints have no pose channel in the native model (jaw and gaze
// are blendshape-driven). This runtime closes the loop for the skinned donor layer:
//   - c_jaw gets the calibrated rigid transform summed from the jaw blendshape weights
//     (the donor GLB body skin carries no c_jaw weights, so the body is not moved twice);
//   - l_eye / r_eye get the fitted eyesLook* rotations about the eye centre;
//   - the tongue mesh gets its "tongueOut" morph target (authored for jawDrop 0.8).
// Lashes/brows morph targets are driven by rig.face.set() because their target names are
// native MHR face blendshape names.
//
// Pure math (no three import): quaternions are [x, y, z, w] arrays; apply() writes into
// three-like bones (position.set / quaternion.set).

import {MHR_JOINT_NAMES, MHR_JOINT_PARENTS} from './canon-mhr-data.js';
import {MHR_FACE_DONOR_LAYER} from '../kernel/standards/mhr-donors-data.js';

export const MHR_DONOR_SCHEMA = 'mhr-face-donors/1';
export {MHR_FACE_DONOR_LAYER};

const JOINT_INDEX = Object.freeze(Object.fromEntries(MHR_JOINT_NAMES.map((name, i) => [name, i])));

// ------------------------------------------------------------------ quaternions [x,y,z,w]
export function qMul(a, b) {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}
export function qConj(q) { return [-q[0], -q[1], -q[2], q[3]]; }
export function qNormalize(q) {
  const n = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
}
// Rotation vector (axis * angle, radians) -> quaternion, same convention as the Python fit.
export function qFromRotvec(w) {
  const th = Math.hypot(w[0], w[1], w[2]);
  if (th < 1e-12) return [0, 0, 0, 1];
  const s = Math.sin(th / 2) / th;
  return [w[0] * s, w[1] * s, w[2] * s, Math.cos(th / 2)];
}
export function qRotate(q, v) {
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]);
  const ty = 2 * (z * v[0] - x * v[2]);
  const tz = 2 * (x * v[1] - y * v[0]);
  return [
    v[0] + w * tx + (y * tz - z * ty),
    v[1] + w * ty + (z * tx - x * tz),
    v[2] + w * tz + (x * ty - y * tx),
  ];
}

// Rest-pose world quaternions of all 127 native joints from their local rest quaternions
// (the GLB node rotations), in MHR rest world axes (+Y up, +Z front, +X character left).
export function restWorldQuats(restLocalQuats) {
  const n = MHR_JOINT_NAMES.length;
  const out = new Array(n);
  const world = (i) => {
    if (out[i]) return out[i];
    const p = MHR_JOINT_PARENTS[i];
    const l = restLocalQuats[i] || [0, 0, 0, 1];
    out[i] = p < 0 ? qNormalize(l) : qMul(world(p), l);
    return out[i];
  };
  for (let i = 0; i < n; i++) world(i);
  return out;
}

// Sum the calibrated jaw rigid transform for the given blendshape weights.
// Same order as the Python builder: R_total = R(w_n) * R_total over jawOrder, t_total = sum t*w.
export function jawDelta(calibration, face = {}) {
  let q = [0, 0, 0, 1];
  const t = [0, 0, 0];
  const order = calibration?.jawOrder || [];
  for (const name of order) {
    const w = Number(face?.[name]) || 0;
    if (Math.abs(w) < 1e-9) continue;
    const c = calibration?.jaw?.[name];
    if (!c) continue;
    q = qMul(qFromRotvec([c.rotvec[0] * w, c.rotvec[1] * w, c.rotvec[2] * w]), q);
    t[0] += c.t[0] * w;
    t[1] += c.t[1] * w;
    t[2] += c.t[2] * w;
  }
  return {q, t};
}

// Local delta for the jaw bone: world' = T(pivot + t) R T(-pivot) * worldRest, pivot = joint origin.
// In the parent's local frame: position' = restPosition + qp^-1 * t, quaternion' = (qp^-1 q qp) * restQ.
export function applyJawDelta({calibration, face, parentWorldQuat, restLocalPosition, restLocalQuaternion}) {
  const {q, t} = jawDelta(calibration, face);
  const qpInv = qConj(parentWorldQuat);
  const rLocal = qMul(qMul(qpInv, q), parentWorldQuat);
  const tLocal = qRotate(qpInv, t);
  return {
    position: [restLocalPosition[0] + tLocal[0], restLocalPosition[1] + tLocal[1], restLocalPosition[2] + tLocal[2]],
    quaternion: qNormalize(qMul(rLocal, restLocalQuaternion)),
    rotationDeg: 2 * Math.acos(Math.min(1, Math.abs(q[3]))) * 180 / Math.PI,
    translation: t,
  };
}

// Sum the fitted eyesLook* rotvecs for one eye (Python _gaze_matrix: one rotation of the summed vector).
export function gazeDelta(calibration, face = {}, side = 'l_eye') {
  const w = [0, 0, 0];
  const table = calibration?.gaze?.[side] || {};
  for (const [name, rv] of Object.entries(table)) {
    const v = Number(face?.[name]) || 0;
    if (Math.abs(v) < 1e-9) continue;
    w[0] += rv[0] * v;
    w[1] += rv[1] * v;
    w[2] += rv[2] * v;
  }
  return {w, q: qFromRotvec(w), deg: Math.hypot(w[0], w[1], w[2]) * 180 / Math.PI};
}

export function applyGazeDelta({calibration, face, side, parentWorldQuat, restLocalQuaternion}) {
  const {q, deg} = gazeDelta(calibration, face, side);
  const qpInv = qConj(parentWorldQuat);
  const rLocal = qMul(qMul(qpInv, q), parentWorldQuat);
  return {quaternion: qNormalize(qMul(rLocal, restLocalQuaternion)), deg};
}

// ------------------------------------------------------------------ runtime over a loaded GLB
export function createMhrDonorRuntime({gltf, rig, fallback = MHR_FACE_DONOR_LAYER} = {}) {
  const extras = gltf?.asset?.extras?.mhrDonors || gltf?.parser?.json?.asset?.extras?.mhrDonors || null;
  if (!extras || !extras.calibration || !extras.parts) return null;
  const cal = extras.calibration;
  const rest = rig?.controls?.restLocal || {};
  const restQuatArr = MHR_JOINT_NAMES.map((name) => {
    const q = rest[name]?.quaternion;
    return q ? [q.x, q.y, q.z, q.w] : [0, 0, 0, 1];
  });
  const world = restWorldQuats(restQuatArr);
  const parentWorld = (name) => {
    const i = JOINT_INDEX[name];
    if (i === undefined) return [0, 0, 0, 1];
    const p = MHR_JOINT_PARENTS[i];
    return p < 0 ? [0, 0, 0, 1] : world[p];
  };
  const bone = (name) => rig?.controls?.boneByNative?.[name] || null;
  const jawBone = bone('c_jaw');
  const eyeBones = {l_eye: bone('l_eye'), r_eye: bone('r_eye')};

  // tongue mesh + its "tongueOut" target (driven by this runtime, not by the 72-face setFace path)
  let tongueMesh = null;
  let tongueOutIndex = -1;
  if (gltf?.scene?.traverse) {
    gltf.scene.traverse((o) => {
      if (o.isMesh && o.morphTargetDictionary && o.morphTargetDictionary.tongueOut !== undefined) {
        tongueMesh = o;
        tongueOutIndex = o.morphTargetDictionary.tongueOut;
      }
    });
  }
  const tongueOutInfo = extras.tongue?.tongueOut || {target: 'tongueOut', jawDrop: 0.8};
  // Tongue drop when the jaw opens without tongue-out: MHR has no tongue blendshape, so the
  // tongue joints pitch down / sink with jawDrop (calibrated like the GNM tongue controls).
  const tongueBones = ['c_tongue0', 'c_tongue1', 'c_tongue2', 'c_tongue3', 'c_tongue4'].map(bone);
  const tongueDrop = {rotZ: [-4, -3, -2, -1, 0], shift: [0, -0.0015, 0]};

  function apply(face = {}, {tongueOut = 0} = {}) {
    const report = {jawDeg: 0, gazeDeg: {l_eye: 0, r_eye: 0}, tongueOut: Math.max(0, Math.min(1, Number(tongueOut) || 0))};
    if (jawBone && rest.c_jaw) {
      const rp = rest.c_jaw.position;
      const rq = rest.c_jaw.quaternion;
      const d = applyJawDelta({
        calibration: cal, face, parentWorldQuat: parentWorld('c_jaw'),
        restLocalPosition: [rp.x, rp.y, rp.z], restLocalQuaternion: [rq.x, rq.y, rq.z, rq.w],
      });
      jawBone.position.set(d.position[0], d.position[1], d.position[2]);
      jawBone.quaternion.set(d.quaternion[0], d.quaternion[1], d.quaternion[2], d.quaternion[3]);
      report.jawDeg = d.rotationDeg;
    }
    for (const side of ['l_eye', 'r_eye']) {
      const b = eyeBones[side];
      if (!b || !rest[side]) continue;
      const rq = rest[side].quaternion;
      const d = applyGazeDelta({
        calibration: cal, face, side, parentWorldQuat: parentWorld(side),
        restLocalQuaternion: [rq.x, rq.y, rq.z, rq.w],
      });
      b.quaternion.set(d.quaternion[0], d.quaternion[1], d.quaternion[2], d.quaternion[3]);
      report.gazeDeg[side] = d.deg;
    }
    if (tongueMesh && tongueOutIndex >= 0) tongueMesh.morphTargetInfluences[tongueOutIndex] = report.tongueOut;
    const open = Math.max(0, Math.min(1.2, Number(face.jawDrop) || 0)) * (1 - Math.min(1, report.tongueOut));
    if (open > 1e-4) {
      for (let i = 0; i < tongueBones.length; i++) {
        const tb = tongueBones[i];
        const restQ = rest['c_tongue' + i]?.quaternion;
        if (!tb || !restQ) continue;
        const angle = (tongueDrop.rotZ[i] || 0) * open * Math.PI / 180;
        if (angle) {
          const qd = qFromRotvec([0, 0, angle]);
          const out = qMul([restQ.x, restQ.y, restQ.z, restQ.w], qd);
          tb.quaternion.set(out[0], out[1], out[2], out[3]);
        }
        if (i === 0) {
          const restP = rest['c_tongue0'].position;
          tb.position.set(restP.x + tongueDrop.shift[0] * open, restP.y + tongueDrop.shift[1] * open, restP.z + tongueDrop.shift[2] * open);
        }
      }
    }
    return report;
  }

  return {
    schema: extras.schema || fallback?.schema || MHR_DONOR_SCHEMA,
    calibration: cal,
    tongue: extras.tongue || null,
    parts: extras.parts,
    tongueOutPreset: tongueOutInfo,
    tongueDrop,
    source: extras.source || fallback?.source || null,
    has: {jaw: !!jawBone, eyes: !!(eyeBones.l_eye && eyeBones.r_eye), tongueOut: !!tongueMesh},
    apply,
    summary() {
      return {
        schema: extras.schema || null,
        parts: Object.keys(extras.parts || {}).length,
        jawBone: !!jawBone,
        eyeBones: !!(eyeBones.l_eye && eyeBones.r_eye),
        tongueOut: !!tongueMesh,
        tongueOutJawDrop: tongueOutInfo.jawDrop ?? 0.8,
        source: extras.source || null,
      };
    },
  };
}

export default createMhrDonorRuntime;
