// Official Humanoit spectral skin on the native MHR body.
//
// The body mesh keeps its native MHR geometry, rig, identity and blendshapes.
// Every material input is provided in MHR rest space:
//   - optics (curvature / thickness) from the rest mesh graph,
//   - features (lip, inner occlusion, flush, nail) and lipBand from the MHR
//     seam curve + nail bed measurements in mhr-portrait.js,
//   - skin colour, epidermal/dermal scattering, dermis atlas, oil, pore relief
//     and vermilion film from the official Humanoit skin modules via
//     createSurface() (src/studio/fabric.js).
import * as T from 'three';
import {createSurface, studioLook} from '../studio/fabric.js';

// Per-vertex optics matching Addons/studio/<engine>.skin encoding:
//   x: local mean curvature (1/mm, 0..1), y: tissue thickness (mm, 0..32).
// Computed from the identity-baked rest mesh so it follows MHR rebuilds.
export function mhrOptics(anchor, index) {
  const n = anchor.length / 3;
  const tol = 1e-5;
  const cell = new Map();
  const weld = new Int32Array(n);
  const W = [];
  for (let i = 0; i < n; i++) {
    const x = anchor[3 * i], y = anchor[3 * i + 1], z = anchor[3 * i + 2];
    const key = Math.round(x / tol) + ',' + Math.round(y / tol) + ',' + Math.round(z / tol);
    let id = cell.get(key);
    if (id === undefined) {
      id = W.length / 3; cell.set(key, id);
      W.push(x, y, z);
    }
    weld[i] = id;
  }
  const nw = W.length / 3;
  const tris = [];
  const idx = index || [];
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const a = weld[idx[t]], b = weld[idx[t + 1]], c = weld[idx[t + 2]];
    if (a !== b && b !== c && a !== c) tris.push(a, b, c);
  }
  // Area-weighted vertex normals
  const N = new Float64Array(nw * 3);
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t], b = tris[t + 1], c = tris[t + 2];
    const ax = W[3 * a], ay = W[3 * a + 1], az = W[3 * a + 2];
    const e1x = W[3 * b] - ax, e1y = W[3 * b + 1] - ay, e1z = W[3 * b + 2] - az;
    const e2x = W[3 * c] - ax, e2y = W[3 * c + 1] - ay, e2z = W[3 * c + 2] - az;
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    for (const v of [a, b, c]) { N[3 * v] += nx; N[3 * v + 1] += ny; N[3 * v + 2] += nz; }
  }
  for (let i = 0; i < nw; i++) {
    const l = Math.hypot(N[3 * i], N[3 * i + 1], N[3 * i + 2]) || 1;
    N[3 * i] /= l; N[3 * i + 1] /= l; N[3 * i + 2] /= l;
  }
  // Unique edges
  const edges = new Map();
  for (let t = 0; t < tris.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = tris[t + e], b = tris[t + (e + 1) % 3];
      const lo = a < b ? a : b, hi = a < b ? b : a;
      const key = lo * 131072 + hi;
      if (!edges.has(key)) edges.set(key, [lo, hi]);
    }
  }
  const E = [...edges.values()];
  const deg = new Float64Array(nw), ksum = new Float64Array(nw);
  const kij = new Float64Array(E.length), kji = new Float64Array(E.length);
  for (let q = 0; q < E.length; q++) {
    const [i, j] = E[q];
    const dx = W[3 * j] - W[3 * i], dy = W[3 * j + 1] - W[3 * i + 1], dz = W[3 * j + 2] - W[3 * i + 2];
    const l2 = dx * dx + dy * dy + dz * dz;
    if (l2 < 1e-12) continue;
    const a = 2 * (N[3 * i] * dx + N[3 * i + 1] * dy + N[3 * i + 2] * dz) / l2;
    const b = 2 * (-N[3 * j] * dx - N[3 * j + 1] * dy - N[3 * j + 2] * dz) / l2;
    kij[q] = a; kji[q] = b;
    ksum[i] += a; ksum[j] += b; deg[i]++; deg[j]++;
  }
  let k = new Float64Array(nw);
  for (let i = 0; i < nw; i++) k[i] = deg[i] ? -(ksum[i] / deg[i]) : 0;
  for (let pass = 0; pass < 2; pass++) {
    const acc = new Float64Array(nw);
    for (let q = 0; q < E.length; q++) {
      const [i, j] = E[q];
      acc[i] += k[j]; acc[j] += k[i];
    }
    for (let i = 0; i < nw; i++) k[i] = 0.5 * k[i] + 0.5 * (deg[i] ? acc[i] / deg[i] : k[i]);
  }
  const out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const v = weld[i];
    // Vertices are in metres; the optics contract is curvature in 1/mm.
    const kk = Math.max(0.004, Math.abs(k[v]) * 0.001);
    out[2 * i] = Math.min(1.0, kk);
    // Tissue thickness: flat face/torso is thick (32 mm); only genuinely tight
    // radii (nose tip, ear rim, fingers, lips) thin out. Limiting the thin
    // response to high curvature avoids backlight blotches on broad cheeks.
    const blend = Math.min(1, Math.max(0, (kk - 0.045) / 0.035));
    const thin = Math.min(32, Math.max(1, 2 / kk));
    out[2 * i + 1] = 32 - blend * (32 - thin);
  }
  return out;
}

export const MHR_SKIN_LOOK = {
  skin: '#b37f63',
  skinMelanin: 4, skinBlood: 36, skinOxygen: 73, skinFlush: 76, skinMottle: 40,
  skinFreckles: 8, skinFreckleSize: 80, skinFreckleDark: 36, skinSpots: 4, skinBodySpots: 3,
  skinWarmth: 0, skinSaturation: 95,
  skinTexture: 105, skinNormal: 185, skinPoreScale: 82, skinRoughness: 50, skinLines: 14, skinDry: 12,
  skinCrevice: 68, skinGrain: 8, skinSpecular: 50, skinOil: 26, skinZone: 36, skinCheekOil: 22, skinOilBreak: 22,
  skinPatchTone: 16, skinPatchFlush: 18, skinPatchSize: 12,
  lipColor: '#784143', lipLowerColor: '#814947', lipLowerMix: 42, lipTint: 28, lipGloss: 24,
  lipWetness: 38, lipFeather: 12, lipCorners: 60, lipFine: 36, lipDefinition: 15, lipBounce: 0,
  nailColor: '#e6c1b2', nailTint: 16,
};

// Remap the official reference-face zones onto MHR landmark rows. The official
// template has eye y=1.598, nose 1.584, mouth 1.535; MHR has eye 1.6236,
// nose 1.584, mouth 1.565 and sits ~19 mm further forward in z.
export const MHR_FACE_MAP = {
  src: [1.5650, 1.5840, 1.6236, 1.6600],
  dst: [1.5350, 1.5840, 1.5980, 1.6410],
  dz: -0.019,
};

export async function createMhrSkin({portrait, look: overrides = {}}) {
  const skin = portrait?.skin, masks = portrait?.skinLook;
  if (!skin || !masks) throw new Error('MHR skin source is unavailable');
  const mesh = skin.body, geo = mesh.geometry;
  const n = skin.count;
  const anchor = skin.world;
  const regions = {arms: new Float32Array(n), shirt: new Float32Array(n).fill(1)};
  const optics = new T.BufferAttribute(mhrOptics(anchor, skin.index), 2);
  const body = {engine: 'momentum', anchor, regions, optics};
  const surface = await createSurface(body, {studio: true});
  // Replace the momentum-engine zero masks with MHR-authoritative masks.
  if (masks.features?.length === n * 4) surface.attributes.features.array.set(masks.features);
  if (masks.lipBand?.length === n * 3) surface.attributes.lipBand.array.set(masks.lipBand);
  surface.attributes.features.needsUpdate = true;
  surface.attributes.lipBand.needsUpdate = true;
  surface.material.defines.MHR_SKIN = 1;
  for (const [key, attr] of Object.entries(surface.attributes)) {
    if (key === 'footRelief' || key === 'footField' || key === 'footVein' || key === 'footStyle') continue;
    geo.setAttribute(key, attr);
  }
  // The MHR GLB already carries full skinning, 117 morphs and UVs. Keeping the
  // optional studio-preview/anime guide attributes off the program leaves
  // room for the spectral skin attributes within the 16-attribute limit.
  geo.deleteAttribute('color');
  mesh.material = surface.material;
  const look = {...studioLook, ...MHR_SKIN_LOOK, ...overrides,
    shade: 'studio', clothing: false, hair: 'none', showHair: false, stockings: 0,
    light: 'nocturne', details: 74, faceFidelity: false, mhrFaceMap: MHR_FACE_MAP,
    realisticShading: {portrait: true}};
  function apply(next = {}) {
    Object.assign(look, next);
    surface.update(look, null, false, undefined, undefined);
    // Studio one-piece is hidden: this is the bare MHR body under the skin.
    surface.uniforms.studioOpacity.value = 0;
    surface.uniforms.meshTop.value = true;
    surface.uniforms.meshShorts.value = true;
  }
  apply();
  return {surface, look, apply, mesh, optics};
}
