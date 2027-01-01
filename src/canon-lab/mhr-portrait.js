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
import {createBrows, browWarp, browStyle} from '../portrait/brows.js';
import {MHR_FACE_ANCHORS} from './mhr-face-anchors.js';

const EYE_LOOK = {
  // hazel-green iris with a warm amber centre and a defined limbal ring (first-look reference)
  eyeColor: '#6b735d', eyeInnerColor: '#9a7a4a', eyeInnerMix: 36, eyeIris: 96, eyePupil: 34,
  eyeRing: 86, eyeVeins: 10, eyeVesselReach: 22, eyeFibres: 56, eyeCrypts: 44,
  eyeWetness: 68, eyeIrisDepth: 58, faceFidelity: false,
};
const BROW_LOOK = {browLength: 8, browSoftness: 18, browDensity: 100};
// official browStyle anatomy (each value in -100..100): bolder, wider, softly arched groom
const BROW_ANATOMY_SIDE = {
  hairGauge: 52, hairSpread: 54, hairInnerWidth: 38, hairMidWidth: 44, hairOuterWidth: 26,
  hairHead: 26, hairPeak: 36, hairApex: 8, hairBend: 6, hairFan: 12, hairTuft: 0, hairDip: 0,
  hairStart: 0, hairEnd: 0, hairTail: 0, hairBodyY: 0, hairBrush: 0,
};
const BROW_ANATOMY = {left: BROW_ANATOMY_SIDE, right: BROW_ANATOMY_SIDE};
const BROW_SHIFT = [0, 0.0252, 0];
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
function createMhrEyes({headBone, restQuats, bones, headRestInverse}) {
  const data = {anchor: buildLidAnchor()};
  const eyes = {};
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
    const pivot = new T.Group();
    pivot.name = 'MHR_Portrait_EyePivot_' + side;
    pivot.position.copy(headBone.worldToLocal(centre.clone()));
    pivot.add(mesh);
    headBone.add(pivot);
    eyes[side] = {pivot, mesh, material, update, bone: bones[side], restQuatInverse: restQuats[side].clone().invert(), headRestInverse};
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
  mat.opacity = 0.83;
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
  mat.color.setRGB(0.030, 0.019, 0.013);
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

function decorateSkin(gltf, rig, skin, anchors) {
  const body = skin.body, geo = body.geometry, pos = geo.attributes.position;
  const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const skel = body.skeleton;
  const names = skel ? skel.bones.map((b) => b.name) : [];
  const W = skin.world;
  const n = pos.count;
  const col = new Float32Array(n * 3).fill(1);
  // ---- lip vermilion mask (official featureMasks lip formula, mapped to the MHR lip seam)
  const m = anchors.mouth;
  const shiftY = m.seamYmm - 1600 + 63.4;   // MHR mm (y rel 1.6) -> reference face mm
  const shiftZ = m.seamZmm - 124.1;
  let lipVerts = 0;
  for (let i = 0; i < n; i++) {
    const x = Math.abs(W[3 * i]) * 1000, y0 = W[3 * i + 1] * 1000 - 1600, z0 = W[3 * i + 2] * 1000;
    if (x > 30 || z0 < 95) continue;
    // hard gate around the actual lip seam (mm from the MHR seam): outer vermilion only
    const yRel = y0 - (m.seamYmm - 1600);
    const zRel = z0 - m.seamZmm;
    if (yRel < -8.5 || yRel > 9.8 || zRel < 0.2 || zRel > 12.5) continue;
    const y = y0 - shiftY, z = z0 - shiftZ;
    if (y >= -45 || y <= -84 || z <= 90) continue;
    const top = contourY(LIP_UPPER, x), bottom = contourY(LIP_LOWER, x);
    const edge = Math.min(top - y, y - bottom);
    const envelope = smooth(26.8, 23.8, x);
    const lip = smooth(-1.12, 0.78, edge) * envelope;
    if (lip <= 0.002) continue;
    const line = -63.39 - 0.037 * x + 0.22 * Math.sin(0.26 * x);
    const seal = bell((y - line) / 1.65);
    const deep = smooth(124.1 - 0.019 * x * x, 119 - 0.021 * x * x, z);
    const inner = lip * Math.max(deep, seal);
    // rosy vermilion; the wet inner lip darkens slightly
    col[3 * i] *= 1.0 - 0.04 * lip - 0.10 * inner;
    col[3 * i + 1] *= 1.0 - 0.30 * lip - 0.22 * inner;
    col[3 * i + 2] *= 1.0 - 0.27 * lip - 0.24 * inner;
    lipVerts++;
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
          mat.color.setRGB(0.58, 0.40, 0.285); mat.roughness = 0.50; mat.vertexColors = true; mat.needsUpdate = true; break;
        case 'DonorTeeth':
          mat.color.setRGB(0.90, 0.87, 0.80); mat.roughness = 0.26; mat.emissive.setRGB(0.035, 0.033, 0.028); mat.needsUpdate = true; break;
        case 'DonorGum':
          mat.color.setRGB(0.48, 0.17, 0.18); mat.roughness = 0.5; mat.emissive.setRGB(0.018, 0.005, 0.005); mat.needsUpdate = true; break;
        case 'DonorTongue':
          mat.color.setRGB(0.68, 0.32, 0.30); mat.roughness = 0.42; mat.emissive.setRGB(0.03, 0.011, 0.009); mat.needsUpdate = true; break;
        case 'DonorMucosa':
          mat.color.setRGB(0.20, 0.055, 0.055); mat.roughness = 0.72; mat.emissive.setRGB(0.018, 0.005, 0.005); mat.needsUpdate = true; break;
        default: break;
      }
    }
  });
  return {lipVerts, nailVerts, nailMask: null};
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
  const eyes = createMhrEyes({headBone, restQuats, bones, headRestInverse});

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
    }
  }
  return {update, eyes, hidden, lashes, brows, skinLook};
}
