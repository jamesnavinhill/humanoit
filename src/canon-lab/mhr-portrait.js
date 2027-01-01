// MHR face look layer: official Humanoit portrait parts on the native MHR head.
//
// The donor GLB carries portable stand-ins for the face parts (flat eye discs,
// ribbon lash/brow cards).  This module dresses the same native MHR bones and
// skin with the official Humanoit portrait builders from src/portrait:
//   - eyes:   procedural cornea + iris (irisEditor atlas, globeUV, cornea shader)
//             on the donor eyeball radius; gaze follows l_eye / r_eye rotations;
//   - lashes: official strand builder (108 upper + 68 lower per eye) rooted on
//             the MHR lid-margin rims and moving with the native lid blends;
//   - brows:  official fitted fibre groom (208 guides x 3 lock hairs x 2 sides)
//             projected onto the MHR brow ridge, following the native blends.
//
// Positions live in MHR rest world space (metres, +X character left, +Y up,
// +Z front); the portrait's reference face frame maps onto it by the measured
// eye offset (eye centres differ only by y/z, x spacing is the same).

import * as T from 'three';
import {irisEditor, globeUV, irisCentre} from '../portrait/iris.js';
import {cornea, lids as CORNEA_LIDS, lidRims as CORNEA_RIMS} from '../portrait/cornea.js';
import {Surface, path, smooth, random, PI, sin} from '../portrait/surface.js';
import {createBrows, browWarp, browStyle, browSection} from '../portrait/brows.js';
import {MHR_FACE_ANCHORS} from './mhr-face-anchors.js';

const EYE_LOOK = {
  // muted gray-green / hazel iris sized to an anatomical ~12 mm diameter (eyeIris 50 = 6.04 mm
  // radius): soft grey-olive rim, warm amber centre, pale sclera, small pupil (reference iris
  // mid #6e6f64, dark ring #3a352c, amber centre #8a6a48).  The old eyeIris 96 drew a 14.6 mm
  // iris that filled the whole opening and hid the sclera.
  eyeColor: '#666a5c', eyeInnerColor: '#876745', eyeInnerMix: 28, eyeIris: 50, eyePupil: 22,
  eyeRing: 58, eyeVeins: 5, eyeVesselReach: 40, eyeFibres: 34, eyeFractal: 44, eyeCrypts: 26,
  eyeFurrows: 46, eyeRelief: 48, eyeWetness: 72, eyeIrisDepth: 58, faceFidelity: false,
};
const BROW_LOOK = {browLength: 8, browSoftness: 20, browDensity: 100};
// official browStyle anatomy (each value in -100..100): thick, low, softly arched groom with
// full inner heads, a gentle rise peaking around t~0.57 and a tapered tail
const BROW_ANATOMY_SIDE = {
  hairGauge: 66, hairSpread: 50, hairInnerWidth: 68, hairMidWidth: 50, hairOuterWidth: 18,
  hairHead: -30, hairPeak: 14, hairApex: 0, hairBend: 0, hairFan: 6, hairTuft: 0, hairDip: 0,
  hairStart: -55, hairEnd: -12, hairTail: 18, hairBodyY: 0, hairBrush: 8,
};
const BROW_ANATOMY = {left: BROW_ANATOMY_SIDE, right: BROW_ANATOMY_SIDE};
// vertical offset from the official reference face frame onto the MHR look rest: puts the brow
// body centre ~17 mm above the pupil (~10 mm above the upper lid margin, target ~0.28 IPD).
// Was +0.0252 (25 mm), which floated the brows high on the forehead above the orbital shadow.
const BROW_SHIFT = [0, 0.0126, 0];
const SKIP_MORPHS = new Set(['tongueOut']);

// ------------------------------------------------------------------ lid curves for the cornea shader
function sampleByAbsX(curve, xAbs) {
  let best = null;
  for (let i = 0; i < curve.length - 1; i++) {
    const a = curve[i], b = curve[i + 1];
    const xa = Math.abs(a[0]), xb = Math.abs(b[0]);
    const lo = Math.min(xa, xb), hi = Math.max(xa, xb);
    if (xAbs >= lo - 1e-9 && xAbs <= hi + 1e-9) {
      const t = hi - lo < 1e-9 ? 0 : (xAbs - xa) / (xb - xa);
      return a[1] + (b[1] - a[1]) * t;
    }
    if (!best || Math.abs(xAbs - xa) < best.d) best = {d: Math.abs(xAbs - xa), y: a[1]};
  }
  return best ? best.y : curve[curve.length - 1][1];
}
function fillLidRow(anchor, row, pts) {
  const seen = new Set(), ids = [];
  for (const id of row) { if (!seen.has(id)) { seen.add(id); ids.push(id); } }
  const xs = pts.map((p) => Math.abs(p[0]));
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  for (let k = 0; k < ids.length; k++) {
    const xa = x0 + (x1 - x0) * (k / Math.max(1, ids.length - 1));
    const i = ids[k] * 3;
    anchor[i] = xa;
    anchor[i + 1] = sampleByAbsX(pts, xa);
    anchor[i + 2] = pts[0][2];
  }
}
function buildLidAnchor() {
  let maxIndex = 0;
  for (const side of [0, 1]) for (const row of [CORNEA_LIDS[side][0], CORNEA_RIMS[side]]) for (const i of row) maxIndex = Math.max(maxIndex, i);
  const anchor = new Float32Array((maxIndex + 1) * 3);
  for (const [slot, side] of [[0, 'r_eye'], [1, 'l_eye']]) {
    const e = MHR_FACE_ANCHORS.eyes[side];
    fillLidRow(anchor, CORNEA_LIDS[slot][0], e.upper);
    fillLidRow(anchor, CORNEA_RIMS[slot], e.lower);
  }
  return anchor;
}

// ------------------------------------------------------------------ official eye globe on the MHR eyeball
function buildEyeGlobe(side, radius, bulge) {
  const sign = side === 'l_eye' ? 1 : -1;
  const [cx, cy] = irisCentre(sign);
  const geo = new T.SphereGeometry(radius, 72, 46);
  const pos = geo.attributes.position, uv = geo.attributes.uv, nrm = geo.attributes.normal;
  const n = new T.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i) * 1000, b = pos.getY(i) * 1000;
    if (pos.getZ(i) > 0) {
      const c = pos.getZ(i) * 1000;
      const shape = Math.max(0, 1 - ((a - cx) ** 2 + (b - cy) ** 2) / 42);
      const gradient = 4 * (bulge * 1000) * shape / 42;
      n.set(a / c + (a - cx) * gradient, b / c + (b - cy) * gradient, 1).normalize();
      nrm.setXYZ(i, n.x, n.y, n.z);
      pos.setZ(i, pos.getZ(i) + bulge * shape * shape);
    }
  }
  const local = Float32Array.from(pos.array);
  const curved = globeUV(local, new T.Vector3(0, 0, 0), true);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, curved[2 * i], curved[2 * i + 1]);
  uv.needsUpdate = true; pos.needsUpdate = true; nrm.needsUpdate = true;
  geo.computeBoundingSphere();
  return geo;
}
// ------------------------------------------------------------------ socket lining + caruncle
// The native MHR almond aperture is wider than the anatomical eyeball, so the canthus corners
// sit off the globe.  A small funnel of lid-margin / conjunctiva tissue bridges from the rim
// loop to the globe surface: dark warm lid line at the rim, wet rose inside, a lighter pink
// caruncle at the inner corner.  (Cutting the zipper only inside a circle used to leave a
// closed-eye shelf in front of the globe with deep dark pockets at both corners.)
function socketMaterial() {
  const mat = new T.MeshStandardMaterial({vertexColors: true, roughness: 0.42, metalness: 0, side: T.DoubleSide});
  mat.name = 'MHR_Portrait_Socket';
  return mat;
}
function convexHullFront(pts) {
  // 2D (x,y) convex hull of the rim points: a clean convex almond outline for the funnel rim
  // (the raw rim loop zig-zags along the lid margins and made bow-tie quads at the corners)
  const P = pts.map((p) => [p[0], p[1], p[2]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const p of P) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
  lower.pop(); upper.pop();
  return lower.concat(upper);
}
function buildSocketLining(side, e, material, skin) {
  const sign = side === 'l_eye' ? 1 : -1;
  const c = new T.Vector3(e.centre[0], e.centre[1], e.centre[2]);
  const R = e.radius * 1.002;
  const loop = convexHullFront(e.upper.concat(e.lower));
  const n = loop.length, ROWS = 5;
  const pos = new Float32Array(n * ROWS * 3), col = new Float32Array(n * ROWS * 3), idx = [];
  const bindings = new Float32Array(n * ROWS * 6);
  let innerI = 0, bestX = Infinity;
  const dist = [0];
  for (let i = 0; i < n; i++) {
    const p = loop[i];
    if (Math.abs(p[0]) < bestX) { bestX = Math.abs(p[0]); innerI = i; }
    if (i > 0) { const q = loop[i - 1]; dist.push(dist[i - 1] + Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); }
  }
  const totalLen = dist[n - 1] + Math.hypot(loop[0][0] - loop[n - 1][0], loop[0][1] - loop[n - 1][1], loop[0][2] - loop[n - 1][2]);
  const rowCol = [[0.26, 0.135, 0.105], [0.33, 0.142, 0.118], [0.36, 0.148, 0.126], [0.27, 0.098, 0.088], [0.16, 0.052, 0.050]];
  const carCol = [[0.40, 0.19, 0.165], [0.50, 0.235, 0.205], [0.55, 0.27, 0.235], [0.46, 0.20, 0.18], [0.29, 0.105, 0.095]];
  for (let i = 0; i < n; i++) {
    const p = loop[i];
    const sid = skin ? nearestSkinVertex(skin, p[0], p[1], p[2], 0.006) : -1;
    const vx = p[0] - c.x, vy = p[1] - c.y, vz = p[2] - c.z;
    const rp = Math.hypot(vx, vy, vz), dxy = Math.hypot(vx, vy);
    // Target on the globe: along the lids, a wall straight back (-Z) to the globe surface at
    // the same x,y (edge-on from the front, no pink shelf over the iris); at the canthus
    // corners (outside the globe silhouette) a radial funnel into the corner pocket.
    let tx, ty, tz;
    if (dxy < e.radius * 0.955) {
      tx = vx; ty = vy; tz = Math.sqrt(Math.max(0, R * R - vx * vx - vy * vy));
    } else {
      const k = R / Math.max(rp, 1e-9); tx = vx * k; ty = vy * k; tz = vz * k;
    }
    const k0 = 1 - 0.0002 / Math.max(rp, 1e-9);
    const ax = vx * k0, ay = vy * k0, az = vz * k0;
    const dIn = Math.min(Math.abs(dist[i] - dist[innerI]), totalLen - Math.abs(dist[i] - dist[innerI]));
    const rc = i === innerI ? 1 : Math.exp(-((dIn / 0.0045) ** 2));
    for (let r = 0; r < ROWS; r++) {
      const u = r / (ROWS - 1), tt = u * u * (3 - 2 * u);
      const o = 3 * (i * ROWS + r);
      pos[o] = c.x + ax + (tx - ax) * tt;
      pos[o + 1] = c.y + ay + (ty - ay) * tt;
      pos[o + 2] = c.z + az + (tz - az) * tt;
      const a = rowCol[r], b = carCol[r];
      col[o] = a[0] + (b[0] - a[0]) * rc; col[o + 1] = a[1] + (b[1] - a[1]) * rc; col[o + 2] = a[2] + (b[2] - a[2]) * rc;
      const bi = 6 * (i * ROWS + r);
      if (sid >= 0) { bindings[bi] = sid; bindings[bi + 1] = sid; bindings[bi + 2] = sid; bindings[bi + 3] = 1; }
      else { bindings[bi] = bindings[bi + 1] = bindings[bi + 2] = -1; }
    }
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    for (let r = 0; r < ROWS - 1; r++) {
      const a = i * ROWS + r, b = j * ROWS + r, c2 = i * ROWS + r + 1, d = j * ROWS + r + 1;
      if (sign > 0) idx.push(a, c2, b, b, c2, d); else idx.push(a, b, c2, b, d, c2);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new T.Mesh(geo, material);
  mesh.name = 'MHR_Portrait_Socket_' + side;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return {mesh, base: Float32Array.from(pos), bindings};
}
function createMhrEyes({headBone, restQuats, bones, headRestInverse, headMatrixInverse, skin}) {
  const data = {anchor: buildLidAnchor()};
  const eyes = {};
  const sockMat = socketMaterial();
  for (const side of ['l_eye', 'r_eye']) {
    const e = MHR_FACE_ANCHORS.eyes[side];
    const sign = side === 'l_eye' ? 1 : -1;
    const centre = new T.Vector3(e.centre[0], e.centre[1], e.centre[2]);
    const geo = buildEyeGlobe(side, e.radius, e.bulge);
    const {material, update} = cornea(data, sign, centre);
    const compile = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => { compile(shader, renderer); material.userData.uniforms = shader.uniforms; };
    const mesh = new T.Mesh(geo, material);
    mesh.name = 'MHR_Portrait_Eye_' + side;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    const pivot = new T.Group();
    pivot.name = 'MHR_Portrait_EyePivot_' + side;
    pivot.position.copy(headBone.worldToLocal(centre.clone()));
    pivot.add(mesh);
    headBone.add(pivot);
    // socket funnel is fixed to the head (does not rotate with gaze) but follows the lid morphs
    const lining = buildSocketLining(side, e, sockMat, skin);
    headBone.add(lining.mesh);
    headMatrixInverse.decompose(lining.mesh.position, lining.mesh.quaternion, lining.mesh.scale);
    eyes[side] = {pivot, mesh, material, update, lining, bone: bones[side], restQuatInverse: restQuats[side].clone().invert(), headRestInverse};
  }
  return eyes;
}

// ------------------------------------------------------------------ body skin helpers (rest positions + morph deltas)
function createSkinSource(gltf) {
  let body = null;
  gltf.scene.traverse((o) => { if (o.isSkinnedMesh && /^MHR_Body_LOD1/.test(o.name || '')) body = o; });
  if (!body) return null;
  const geo = body.geometry;
  const pos = geo.attributes.position;
  body.updateMatrixWorld(true);
  const index = geo.index ? geo.index.array : null;
  const dict = body.morphTargetDictionary || {};
  const influences = body.morphTargetInfluences || [];
  const morphAttrs = geo.morphAttributes?.position || [];
  // rest world positions of the skin at the GLB's default identity (mesh.weights -> morphTargetInfluences);
  // geometry.attributes.position itself stays at identity 0 because three.js applies morphs in the shader.
  const world = new Float32Array(pos.count * 3);
  const v = new T.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(body.matrixWorld);
    world[3 * i] = v.x; world[3 * i + 1] = v.y; world[3 * i + 2] = v.z;
  }
  for (const [name, idx] of Object.entries(dict)) {
    const w = Number(influences[idx]) || 0;
    if (!name.startsWith('identity_') || Math.abs(w) < 1e-6) continue;
    const attr = morphAttrs[idx];
    if (!attr) continue;
    for (let i = 0; i < pos.count; i++) {
      world[3 * i] += w * attr.getX(i);
      world[3 * i + 1] += w * attr.getY(i);
      world[3 * i + 2] += w * attr.getZ(i);
    }
  }
  // expression morphs for the strand layer: identity targets are already baked into the rest bindings
  const morph = {};
  for (const [name, idx] of Object.entries(dict)) {
    if (SKIP_MORPHS.has(name) || name.startsWith('identity_')) continue;
    const attr = morphAttrs[idx];
    if (attr) morph[name] = attr.array;
  }
  return { body, world, index, morph, count: pos.count };
}

function applyMorphs(src, base, bindings, target, face) {
  // bindings: for each vertex, [v0, v1, v2, w0, w1, w2] into skin vertices (null for rigid)
  target.set(base);
  for (const [name, delta] of Object.entries(src.morph)) {
    const w = Number(face?.[name]) || 0;
    if (Math.abs(w) < 1e-4) continue;
    for (let i = 0, n = bindings.length / 6; i < n; i++) {
      const b = 6 * i, v0 = bindings[b], v1 = bindings[b + 1], v2 = bindings[b + 2];
      if (v0 < 0) continue;
      const w0 = bindings[b + 3], w1 = bindings[b + 4], w2 = bindings[b + 5];
      const j = 3 * i;
      target[j] += w * (w0 * delta[3 * v0] + w1 * delta[3 * v1] + w2 * delta[3 * v2]);
      target[j + 1] += w * (w0 * delta[3 * v0 + 1] + w1 * delta[3 * v1 + 1] + w2 * delta[3 * v2 + 1]);
      target[j + 2] += w * (w0 * delta[3 * v0 + 2] + w1 * delta[3 * v1 + 2] + w2 * delta[3 * v2 + 2]);
    }
  }
}

function nearestSkinVertex(src, x, y, z, maxD = 0.006) {
  let best = -1, bd = maxD * maxD;
  const w = src.world;
  for (let i = 0; i < src.count; i++) {
    const dx = w[3 * i] - x, dy = w[3 * i + 1] - y, dz = w[3 * i + 2] - z;
    if (Math.abs(dy) > maxD || Math.abs(dx) > maxD) continue;
    const d = dx * dx + dy * dy + dz * dz;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

// ------------------------------------------------------------------ official lashes
function lashMaterial() {
  const mat = new T.MeshStandardMaterial({color: 0x2f1b16, roughness: 0.77, vertexColors: true, side: T.DoubleSide, transparent: true, depthWrite: false});
  mat.name = 'Lashes';
  mat.opacity = 0.74;
  mat.forceSinglePass = true;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec2 vStrand;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvStrand=uv;');
    shader.fragmentShader = 'varying vec2 vStrand;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      diffuseColor.a*=1.-.59*smoothstep(.52,1.,vStrand.y);
      diffuseColor.a*=1.-.46*smoothstep(.26,.5,abs(vStrand.x-.5));
      #include <opaque_fragment>`);
  };
  return mat;
}

function buildOfficialLashes(side, src) {
  // side: 'l_eye' | 'r_eye'.  Arc points are MHR rim vertices, nasal -> temporal.
  const e = MHR_FACE_ANCHORS.eyes[side];
  const sign = side === 'l_eye' ? 1 : -1;
  const out = {verts: [], tris: [], uv: [], rgb: [], bind: []};
  const rand = random(sign > 0 ? 73622 : 22713);
  const q = new T.Vector3();
  const tmp = new T.Vector3();
  const m = 0.0; // reference mid body frame (official lashes() m)
  for (const isTop of [true, false]) {
    const pts = isTop ? e.upper : e.lower;
    // arc in local reference millimetres: positive x (mirrored by side later), y relative to 1.6 m
    const anchor = new Float32Array(pts.length * 3);
    const row = [];
    for (let i = 0; i < pts.length; i++) {
      anchor[3 * i] = Math.abs(pts[i][0]);
      anchor[3 * i + 1] = pts[i][1];
      anchor[3 * i + 2] = pts[i][2];
      row.push(i);
    }
    const arc = path(anchor, row);
    // chord lengths of the arc points in local mm for root binding
    const localPts = [];
    for (let i = 0; i < pts.length; i++) localPts.push(new T.Vector3(Math.abs(pts[i][0]) * 1000, pts[i][1] * 1000 - 1600, pts[i][2] * 1000));
    const skinIds = pts.map((p) => nearestSkinVertex(src, p[0], p[1], p[2]));
    let total = 0;
    for (let i = 1; i < localPts.length; i++) total += localPts[i].distanceTo(localPts[i - 1]);
    const count = isTop ? 108 : 68;
    for (let i = 0; i < count; i++) {
      const t = (i + rand() * 0.9) / count;
      arc.getPointAt(t, q);
      const grow = smooth(0, 0.25, t) * (1 - 0.53 * smooth(0.823, 1, t));
      const curl = (0.27 + grow * 0.73) * (0.53 + 0.42 * rand()) * (1 - m * 0.237);
      const dx = (t - 0.25) * (isTop ? 6.83 : 3.57) * (1 - m * 0.281) + (rand() - 0.5) * 1.33;
      const dy = isTop ? (0.57 + 1.45 * t) * curl : -(0.53 + 1.25 * rand()) * curl;
      const dz = (isTop ? 5.1 : 2.37) * curl;
      const w = (isTop ? 0.136 : 0.071) * (0.49 + 0.56 * rand()) * (0.68 + 0.48 * grow);
      const shade = (isTop ? 0.152 : 0.66) * (0.72 + 0.59 * rand());
      // root binding along the rim polyline
      let target = t * total, acc = 0, seg = 0;
      while (seg < localPts.length - 2 && acc + localPts[seg + 1].distanceTo(localPts[seg]) < target) {
        acc += localPts[seg + 1].distanceTo(localPts[seg]); seg++;
      }
      const sl = localPts[seg + 1].distanceTo(localPts[seg]) || 1;
      const f = Math.min(1, Math.max(0, (target - acc) / sl));
      const v0 = skinIds[seg], v1 = skinIds[seg + 1];
      const first = out.verts.length / 3;
      for (let j = 0; j <= 6; j++) {
        const u = j / 6, wide = w * (1 - u * u * 0.99);
        const x = q.x + dx * u * 0.82;
        const y = q.y + (isTop ? 0 : 0.09) + dy * u + (isTop ? 1.17 : -0.31) * curl * u * u - (isTop ? 0.32 : -0.042) * sin(u * PI);
        const z = q.z - (isTop ? 0.19 : 0.094) + dz * (0.62 * u + 0.38 * Math.sin(PI * 0.5 * u));
        for (const s of [-1, 1]) {
          // Surface.vertex convention: x,y,z in reference local mm (y relative to 1.6)
          out.verts.push((x + s * wide) * sign * 0.001, 1.6 + (y - s * wide * (t - 0.25)) * 0.001, (z - s * wide * 0.31) * 0.001);
          out.uv.push(0.5 + s * 0.5, u);
          out.rgb.push(shade, shade, shade);
          if (v0 >= 0 && v1 >= 0) out.bind.push(v0, v1, v1, 1 - f, f, 0);
          else if (v0 >= 0) out.bind.push(v0, v0, v0, 1, 0, 0);
          else if (v1 >= 0) out.bind.push(v1, v1, v1, 1, 0, 0);
          else out.bind.push(-1, -1, -1, 0, 0, 0);
        }
        if (j) {
          const a = first + 2 * (j - 1);
          if (sign < 0) out.tris.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
          else out.tris.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(out.verts, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(out.uv, 2));
  geo.setAttribute('color', new T.Float32BufferAttribute(out.rgb, 3));
  geo.setIndex(out.tris);
  geo.computeVertexNormals();
  const mesh = new T.Mesh(geo, lashMaterial());
  mesh.name = 'MHR_Portrait_Lashes_' + side;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return {mesh, base: Float32Array.from(out.verts), bindings: out.bind};
}

// ------------------------------------------------------------------ official brows
function createMhrBinder(src, shift) {
  // Grid over the forehead region of the MHR skin (frontmost surface at x,y).
  const cell = 0.0012;
  const x0 = -0.085, x1 = 0.085, y0 = 1.58, y1 = 1.74;
  const gw = Math.ceil((x1 - x0) / cell), gh = Math.ceil((y1 - y0) / cell);
  const grid = Array.from({length: gw * gh}, () => []);
  const W = src.world, idx = src.index;
  const triCount = idx ? idx.length / 3 : 0;
  const inRegion = (i) => {
    const y = W[3 * i + 1], z = W[3 * i + 2], x = W[3 * i];
    return y > y0 && y < y1 && z > 0.02 && Math.abs(x) < 0.085;
  };
  for (let t = 0; t < triCount; t++) {
    const a = idx[3 * t], b = idx[3 * t + 1], c = idx[3 * t + 2];
    if (!inRegion(a) || !inRegion(b) || !inRegion(c)) continue;
    const ax = W[3 * a], ay = W[3 * a + 1], az = W[3 * a + 2];
    const bx = W[3 * b], by = W[3 * b + 1], bz = W[3 * b + 2];
    const cx = W[3 * c], cy = W[3 * c + 1], cz = W[3 * c + 2];
    const det = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(det) < 1e-12) continue;
    const minx = Math.max(x0, Math.min(ax, bx, cx)), maxx = Math.min(x1, Math.max(ax, bx, cx));
    const miny = Math.max(y0, Math.min(ay, by, cy)), maxy = Math.min(y1, Math.max(ay, by, cy));
    const gx0 = Math.max(0, Math.floor((minx - x0) / cell)), gx1 = Math.min(gw - 1, Math.floor((maxx - x0) / cell));
    const gy0 = Math.max(0, Math.floor((miny - y0) / cell)), gy1 = Math.min(gh - 1, Math.floor((maxy - y0) / cell));
    const tri = {a, b, c, det, ax, ay, az, bx, by, bz, cx, cy, cz};
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) grid[gy * gw + gx].push(tri);
  }
  const hit = {z: 0, a: -1, b: -1, c: -1, wa: 0, wb: 0, wc: 0};
  function locate(x, y) {
    const gx = Math.floor((x - x0) / cell), gy = Math.floor((y - y0) / cell);
    for (let ring = 0; ring <= 2; ring++) {
      let best = -Infinity, found = null;
      for (let dy = -ring; dy <= ring; dy++) for (let dx = -ring; dx <= ring; dx++) {
        if (ring && Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const ix = gx + dx, iy = gy + dy;
        if (ix < 0 || iy < 0 || ix >= gw || iy >= gh) continue;
        for (const t of grid[iy * gw + ix]) {
          const v0x = t.bx - t.ax, v0y = t.by - t.ay, v1x = t.cx - t.ax, v1y = t.cy - t.ay, v2x = x - t.ax, v2y = y - t.ay;
          const wb = (v2x * v1y - v1x * v2y) / t.det;
          const wc = (v0x * v2y - v2x * v0y) / t.det;
          const wa = 1 - wb - wc;
          if (wa < -1e-4 || wb < -1e-4 || wc < -1e-4) continue;
          const z = wa * t.az + wb * t.bz + wc * t.cz;
          if (z > best) { best = z; found = {z, a: t.a, b: t.b, c: t.c, wa, wb, wc}; }
        }
      }
      if (found) { Object.assign(hit, found); return true; }
    }
    return false;
  }
  // bind(src) projects reference-frame brow positions onto the MHR skin and records the
  // skin triangle / barycentric weights for morph following.
  return function bind(src) {
    const n = src.length / 3;
    const bindings = new Float32Array(n * 6);
    const projected = new Float32Array(n * 3);
    let missed = 0;
    for (let i = 0; i < n; i++) {
      const x = src[3 * i] + shift[0], y = src[3 * i + 1] + shift[1];
      if (locate(x, y)) {
        bindings[6 * i] = hit.a; bindings[6 * i + 1] = hit.b; bindings[6 * i + 2] = hit.c;
        bindings[6 * i + 3] = hit.wa; bindings[6 * i + 4] = hit.wb; bindings[6 * i + 5] = hit.wc;
        projected[3 * i] = x; projected[3 * i + 1] = y; projected[3 * i + 2] = hit.z;
      } else {
        bindings[6 * i] = bindings[6 * i + 1] = bindings[6 * i + 2] = -1;
        projected[3 * i] = x; projected[3 * i + 1] = y; projected[3 * i + 2] = 0.10;
        missed++;
      }
    }
    bind.missed = missed;
    const project = (dst) => { dst.set(projected); };
    project.bindings = bindings;
    return project;
  };
}

function buildOfficialBrows(src) {
  const group = new T.Group();
  group.name = 'MHR_Portrait_BrowGroup';
  const mat = createBrows(group);
  const obj = group.getObjectByName('Individual brow hairs');
  const style = browStyle(BROW_LOOK, 0.5, BROW_ANATOMY);
  const bind = createMhrBinder(src, BROW_SHIFT);
  const warp = browWarp(obj.geometry, style, bind);
  const pos = obj.geometry.attributes.position;
  warp(pos.array, null);
  pos.needsUpdate = true;
  obj.geometry.computeBoundingSphere();
  mat.color.setRGB(0.050, 0.030, 0.019);   // warm dark brown (reference lit brow ~ #4b3729)
  obj.castShadow = false;
  // the last bind() call inside browWarp is our projector; re-bind the same dst to read its bindings
  // (browWarp calls bind(dst) once; recreate the projection from the final base positions instead)
  const base = Float32Array.from(pos.array);
  const bindings = bindingsFromPositions(src, base, BROW_SHIFT);
  return {group, obj, mat, bindings, base};
}

// Recompute the skin triangle bindings for the final projected brow vertices (x,y = skin x,y).
function bindingsFromPositions(src, base, shift) {
  const n = base.length / 3;
  const bindings = new Float32Array(n * 6);
  // simple nearest-triangle search via the same binder machinery
  const probe = createMhrBinder(src, shift);
  // hijack: project returns the recorded bindings for the input positions
  const fake = new Float32Array(base.length);
  for (let i = 0; i < n; i++) { fake[3 * i] = base[3 * i] - shift[0]; fake[3 * i + 1] = base[3 * i + 1] - shift[1]; fake[3 * i + 2] = 0; }
  const proj = probe(fake);
  bindings.set(proj.bindings);
  return bindings;
}

// ------------------------------------------------------------------ lip vermilion + nails + skin look
// Official Humanoit face-field contours (src/portrait/complexion.js / places.js reference face, mm).
const LIP_UPPER = [[0, -56], [6.2, -55], [12, -56.6], [14.3, -57.4], [18.4, -59.4], [21.4, -61.2], [26, -64.3]];
const LIP_LOWER = [[0, -74], [6.6, -73.8], [12, -73], [16.2, -71.6], [19.6, -70.2], [22.4, -68.6], [26, -64.3]];
function contourY(row, x) {
  if (x >= row[row.length - 1][0]) return row[row.length - 1][1];
  for (let i = 0; i < row.length - 1; i++) {
    const a = row[i], b = row[i + 1];
    if (x >= a[0] && x <= b[0]) return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
  }
  return row[0][1];
}
function bell(x) { return Math.exp(-x * x); }

// Nail beds measured on the canonical welded body last phalanx (src/extremities/nails.js) and the
// fingertip reference sizes used by the GNM nail fit (src/gnm/nails.js).
const NAIL_BEDS = {
  thumb: [13.7, 29.2, 0.95, 6.6, 4.4, 3.4], index: [10.2, 23.8, -0.32, 5.4, 4.9, 3.2],
  middle: [9.8, 23.3, -0.34, 5.5, 6.3, 5.1], ring: [9.2, 21.5, 0.32, 5.1, 6.3, 5.9],
  pinky: [11.4, 22.6, -0.94, 4.5, 5.7, 4.0],
};
const NAIL_REF = {thumb: [31, 9.5], index: [26, 7.8], middle: [26, 7.8], ring: [24, 7.4], pinky: [25, 6.6]};

function buildBrowTintSamples() {
  const style = browStyle(BROW_LOOK, 0.5, BROW_ANATOMY);
  const out = [];
  for (const sgn of [-1, 1]) {
    for (let k = 0; k <= 64; k++) {
      const t = k / 64, sec = browSection(t, sgn, style);
      out.push([sgn * sec.x, sec.y + BROW_SHIFT[1] * 1000, sec.radius]);
    }
  }
  return out;
}
const browTintSamples = buildBrowTintSamples();

function decorateSkin(gltf, rig, skin, anchors) {
  const body = skin.body, geo = body.geometry, pos = geo.attributes.position;
  const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const skel = body.skeleton;
  const names = skel ? skel.bones.map((b) => b.name) : [];
  const W = skin.world;
  const n = pos.count;
  const col = new Float32Array(n * 3).fill(1);
  // Official spectral-skin masks: features = (lip, inner occlusion, vascular flush, nail),
  // lipBand = (mm inside the outer lip rim, signed across-lip coordinate, exterior access).
  const features = new Float32Array(n * 4);
  const lipBand = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) lipBand[3 * i] = -24;
  // ---- lip vermilion mask: follows the exported MHR lip seam curve (anchors.mouth.curve:
  // [|x|mm, ymm, zmm]); the seam curves ~12 mm back from centre to corner, so a fixed z
  // anchor would miss the outer lip.  Vermilion heights/taper are fitted to the MHR lip
  // silhouette (upper ~9.6 mm, lower ~12.6 mm at centre, tapering to the seam corners).
  const m = anchors.mouth;
  const lipCurve = (m.curve && m.curve.length > 1) ? m.curve : [[0, m.seamYmm, m.seamZmm], [25, m.seamYmm, m.seamZmm - 12]];
  function seamAt(xAbs) {
    if (xAbs <= lipCurve[0][0]) return lipCurve[0];
    const last = lipCurve[lipCurve.length - 1];
    if (xAbs >= last[0]) return last;
    for (let k = 0; k < lipCurve.length - 1; k++) {
      const p0 = lipCurve[k], p1 = lipCurve[k + 1];
      if (xAbs >= p0[0] && xAbs <= p1[0]) {
        const f = (xAbs - p0[0]) / Math.max(p1[0] - p0[0], 1e-6);
        return [xAbs, p0[1] + (p1[1] - p0[1]) * f, p0[2] + (p1[2] - p0[2]) * f];
      }
    }
    return last;
  }
  const LIP_HALF = m.width / 2;            // mm: half seam width
  const LIP_HUP = 9.6, LIP_HLO = 12.6;     // centre vermilion heights above / below the seam (mm)
  const LIP_PUP = 1.70, LIP_PLO = 1.85;    // taper exponents toward the corners
  let lipVerts = 0;
  for (let i = 0; i < n; i++) {
    const x = Math.abs(W[3 * i]) * 1000, Y = W[3 * i + 1] * 1000, Z = W[3 * i + 2] * 1000;
    // Generous continuous neighbourhood: LOD1 triangles are 3-5 mm wide, so the
    // lip contract fields must stay continuous across every rim triangle. A -24
    // cliff on boundary vertices would interpolate into rectangular colour steps.
    if (x > LIP_HALF + 9 || Z < 105) continue;
    const seam = seamAt(Math.min(x, LIP_HALF + 4));
    const yRel = Y - seam[1], zRel = Z - seam[2];
    const u = Math.min(1, x / LIP_HALF);
    const hUp = LIP_HUP * (1 - Math.pow(u, LIP_PUP));
    const hLo = LIP_HLO * (1 - Math.pow(u, LIP_PLO));
    const edge = Math.min(hUp - yRel, yRel + hLo);
    if (x > LIP_HALF + 8 || yRel > hUp + 10 || yRel < -hLo - 10 || zRel < -11 || zRel > 13) continue;
    const corner = smooth(LIP_HALF + 3.2, LIP_HALF - 2.2, x);
    const access = smooth(seam[2] - 6.5, seam[2] + 3.5, Z) * corner;
    const span = yRel > 0 ? hUp : hLo;
    lipBand[3 * i] = Math.max(edge, -14);
    lipBand[3 * i + 1] = Math.max(-2, Math.min(2, yRel / Math.max(1.3, span)));
    lipBand[3 * i + 2] = access;
    const lip = smooth(-1.12, 0.78, edge) * smooth(LIP_HALF + 2.4, LIP_HALF - 1.6, x);
    const inner = lip * Math.max(smooth(seam[2] + 0.5, seam[2] - 5.5, Z), bell(yRel / 1.4));
    features[4 * i] = lip;
    features[4 * i + 1] = inner;
    if (lip > 0.002) {
      // Legacy clay fallback tint (the official spectral material uses lipBand/features).
      const upper = smooth(-0.6, 1.6, yRel);
      const seal = bell(yRel / 1.35);
      const R = 0.94 + 0.02 * (1 - upper);
      const G = 0.64 + 0.04 * (1 - upper);
      const B = 0.90 + 0.08 * (1 - upper);
      col[3 * i]     *= 1 + (R - 1) * lip - 0.10 * seal * lip;
      col[3 * i + 1] *= 1 + (G - 1) * lip - 0.24 * seal * lip;
      col[3 * i + 2] *= 1 + (B - 1) * lip - 0.14 * seal * lip;
      lipVerts++;
    }
  }
  // ---- vascular flush zones remapped to the MHR midface: cheekbones, nose, tear trough.
  // (Official template y = 1600 sits between the MHR nose tip ~1584 and cheek ~1602.)
  const flushSpot = (x, y, cx, cy, w, h) => Math.exp(-(((x - cx) / w) ** 2) - (((y - cy) / h) ** 2));
  for (let i = 0; i < n; i++) {
    const X = Math.abs(W[3 * i]) * 1000, Y = W[3 * i + 1] * 1000, Z = W[3 * i + 2] * 1000;
    if (Z < 45) continue;
    const yy = Y - 1600;
    const cheek = flushSpot(X, yy, 38, 2, 24, 19);
    const nose = flushSpot(X, yy, 5, -17, 16, 13);
    const tear = flushSpot(X, yy, 18, 18, 3.2, 3.2);
    features[4 * i + 2] = Math.min(1, 0.84 * cheek + 0.61 * nose + 0.40 * tear);
  }
  // ---- soft brow shading (powder fill) under the fibre groom, from the same official brow spine
  let browTintVerts = 0;
  if (browTintSamples) {
    for (let i = 0; i < n; i++) {
      const X = W[3 * i] * 1000, Y = W[3 * i + 1] * 1000 - 1600, Z = W[3 * i + 2] * 1000;
      if (Math.abs(X) > 62 || Y < 24 || Y > 52 || Z < 70) continue;
      const sgn = X >= 0 ? 1 : -1;
      let best = 1e9, br = 3;
      for (let k = 0; k < browTintSamples.length; k++) {
        const s = browTintSamples[k];
        if (s[0] * sgn < -4) continue;
        const dx = X - s[0], dy = Y - s[1], d2 = dx * dx + dy * dy;
        if (d2 < best) { best = d2; br = s[2]; }
      }
      const d = Math.sqrt(best) / Math.max(br, 0.6);
      const shade = Math.exp(-d * d * 1.25);
      if (shade < 0.02) continue;
      col[3 * i] *= 1 - 0.30 * shade;
      col[3 * i + 1] *= 1 - 0.43 * shade;
      col[3 * i + 2] *= 1 - 0.50 * shade;
      browTintVerts++;
    }
  }
  // ---- nails (official createNailMask formula on the MHR distal phalanx frames; dorsal = -local y)
  let nailVerts = 0;
  const bone = (name) => rig?.controls?.boneByNative?.[name] || null;
  const v = new T.Vector3();
  for (const [finger, raw] of Object.entries(NAIL_BEDS)) {
    const [length, half] = NAIL_REF[finger];
    for (const side of ['l', 'r']) {
      const jointName = side + '_' + finger + '3';
      const ji = names.indexOf(jointName);
      const b = bone(jointName);
      if (ji < 0 || !b) continue;
      b.updateMatrixWorld(true);
      const inv = new T.Matrix4().copy(b.matrixWorld).invert();
      // dominant joint per vertex; the MHR distal-phalanx frame matches the reference
      // topology's convention (local +X axial toward the tip, -Y dorsal, Z lateral) but its
      // origin is not centred on the digit, so lateral/dorsal offsets are measured from the
      // mesh's own extents (official bed proportions carried over via along/across).
      const ids = [], loc = new Map();
      let minX = Infinity, maxX = -Infinity, lo = Infinity, hi = -Infinity, loN = Infinity, hiN = -Infinity;
      for (let i = 0; i < n; i++) {
        let bj = 0, bw = -1;
        for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; bj = si.getComponent(i, k); } }
        if (bj !== ji || bw < 0.5) continue;
        v.set(W[3 * i], W[3 * i + 1], W[3 * i + 2]).applyMatrix4(inv).multiplyScalar(1000);
        loc.set(i, [v.x, v.y, v.z]);
        ids.push(i);
        minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
        lo = Math.min(lo, v.z); hi = Math.max(hi, v.z);
        loN = Math.min(loN, -v.y); hiN = Math.max(hiN, -v.y);
      }
      if (!ids.length) continue;
      const along = maxX / length, across = (hi - lo) / 2 / half;
      const zMid = (hi + lo) / 2;
      const [start, end, center, radius, z0, z1] = raw;
      const [s0, s1, c0, r0, h0, h1] = [start * along, end * along, center * across, radius * across, z0 * across, z1 * across];
      for (const i of ids) {
        const [lx, ly, lz] = loc.get(i);
        const t = (lx - s0) / (s1 - s0);
        if (t < -0.12 || t > 1.12) continue;
        const normal = -ly, crest = h0 + t * (h1 - h0);
        const depth = hiN - normal; // millimetres below the dorsal surface
        const sideC = (lz - zMid - c0) / r0;
        const shape = Math.pow(Math.abs(2 * t - 1), t < 0.5 ? 2.45 : 4.6) + Math.pow(Math.abs(sideC), 3.25);
        const dorsal = smooth(0.76 * r0, 0.28 * r0, depth);
        const mask = smooth(1.65, 0.48, shape) * dorsal;
        if (mask <= 0.01) continue;
        const free = smooth(0.62, 0.95, t); // whiter free edge
        col[3 * i] = col[3 * i] * (1 - 0.05 * mask) + 0.07 * free * mask;
        col[3 * i + 1] = col[3 * i + 1] * (1 - 0.16 * mask) + 0.14 * free * mask;
        col[3 * i + 2] = col[3 * i + 2] * (1 - 0.15 * mask) + 0.14 * free * mask;
        features[4 * i + 3] = Math.max(features[4 * i + 3], mask);
        nailVerts++;
      }
    }
  }
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
  // ---- materials: warm skin base, enamel / wet mucosa / tongue readable inside the mouth
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of mats) {
      if (!mat || !mat.isMeshStandardMaterial) continue;
      switch (mat.name) {
        case 'MHR_Clay_Proof':
          // warm golden-tan skin (reference cheek ~ #b9805c in studio light; the old
          // 0.58/0.40/0.285 linear rendered pale pink-beige)
          mat.color.setRGB(0.50, 0.265, 0.135); mat.roughness = 0.50; mat.vertexColors = true; mat.needsUpdate = true; break;
        // NoToneMapping (official editor pipeline): keep intra-oral materials below clipping.
        case 'DonorTeeth':
          mat.color.setRGB(0.66, 0.61, 0.52); mat.roughness = 0.30; mat.emissive.setRGB(0.010, 0.009, 0.007); mat.needsUpdate = true; break;
        case 'DonorGum':
          mat.color.setRGB(0.30, 0.09, 0.10); mat.roughness = 0.55; mat.emissive.setRGB(0.006, 0.002, 0.002); mat.needsUpdate = true; break;
        case 'DonorTongue':
          mat.color.setRGB(0.42, 0.155, 0.15); mat.roughness = 0.48; mat.emissive.setRGB(0.009, 0.0035, 0.0035); mat.needsUpdate = true; break;
        case 'DonorMucosa':
          mat.color.setRGB(0.10, 0.028, 0.03); mat.roughness = 0.75; mat.emissive.setRGB(0.004, 0.0012, 0.0012); mat.needsUpdate = true; break;
        default: break;
      }
    }
  });
  return {lipVerts, nailVerts, browTintVerts, nailMask: null, features, lipBand, world: W, count: n};
}

// ------------------------------------------------------------------ runtime
export function createMhrPortrait({gltf, rig, anchors = MHR_FACE_ANCHORS}) {
  const bone = (name) => rig?.controls?.boneByNative?.[name] || null;
  const headBone = bone('c_head');
  if (!headBone) return null;
  gltf.scene.updateMatrixWorld(true);
  const restQuats = {};
  for (const side of ['l_eye', 'r_eye']) {
    const q = rig?.controls?.restLocal?.[side]?.quaternion;
    restQuats[side] = q ? q.clone() : new T.Quaternion();
  }
  const bones = {l_eye: bone('l_eye'), r_eye: bone('r_eye')};
  const hidden = [];
  gltf.scene.traverse((o) => {
    if (o.isMesh && /^MHR_Donor_(eye_|lash_|brow_)/.test(o.name || '')) { o.visible = false; hidden.push(o.name); }
  });
  const headRestInverse = new T.Quaternion();
  headBone.getWorldQuaternion(headRestInverse);
  headRestInverse.invert();
  const headMatrixInverse = new T.Matrix4().copy(headBone.matrixWorld).invert();
  const skin = createSkinSource(gltf);
  const skinLook = skin ? decorateSkin(gltf, rig, skin, anchors) : null;
  const eyes = createMhrEyes({headBone, restQuats, bones, headRestInverse, headMatrixInverse, skin});

  function attachWorldGeometry(obj) {
    headBone.add(obj);
    headMatrixInverse.decompose(obj.position, obj.quaternion, obj.scale);
  }

  const lashes = {};
  if (skin) {
    for (const side of ['l_eye', 'r_eye']) {
      const l = buildOfficialLashes(side, skin);
      attachWorldGeometry(l.mesh);
      lashes[side] = l;
    }
  }
  let brows = null;
  if (skin) {
    brows = buildOfficialBrows(skin);
    attachWorldGeometry(brows.group);
  }

  const tmpQ = new T.Quaternion();
  const work = new Float32Array(Math.max(1, ...Object.values(lashes).map((l) => l.base.length), brows ? brows.base.length : 0));
  function update(face) {
    for (const side of ['l_eye', 'r_eye']) {
      const e = eyes[side];
      e.update(EYE_LOOK, undefined, 0);
      if (e.bone) {
        tmpQ.copy(e.bone.quaternion).multiply(e.restQuatInverse);
        e.pivot.quaternion.copy(tmpQ).multiply(e.headRestInverse);
      }
    }
    if (skin) {
      for (const side of ['l_eye', 'r_eye']) {
        const l = lashes[side];
        if (!l) continue;
        const arr = l.mesh.geometry.attributes.position.array;
        applyMorphs(skin, l.base, l.bindings, work.subarray(0, l.base.length), face);
        arr.set(work.subarray(0, l.base.length));
        l.mesh.geometry.attributes.position.needsUpdate = true;
      }
      if (brows) {
        const arr = brows.obj.geometry.attributes.position.array;
        applyMorphs(skin, brows.base, brows.bindings, work.subarray(0, brows.base.length), face);
        arr.set(work.subarray(0, brows.base.length));
        brows.obj.geometry.attributes.position.needsUpdate = true;
      }
      for (const side of ['l_eye', 'r_eye']) {
        const lin = eyes[side].lining;
        if (!lin) continue;
        const geoL = lin.mesh.geometry, arr = geoL.attributes.position.array;
        applyMorphs(skin, lin.base, lin.bindings, work.subarray(0, lin.base.length), face);
        arr.set(work.subarray(0, lin.base.length));
        geoL.attributes.position.needsUpdate = true;
        geoL.computeVertexNormals();
      }
    }
  }
  return {update, eyes, hidden, lashes, brows, skinLook, skin};
}
