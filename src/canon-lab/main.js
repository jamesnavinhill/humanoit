// Canon v2 Rig Lab — native MHR GLB + Canon v2 aliases/adapters + deterministic
// alive layers (all 8) + Handcraft native hand take.
//
// Open http://127.0.0.1:5848/canon-lab.html (dev server). The native MHR GLB
// exports are served from _ops/proof/mhr-v1/phase1/glb and _ops/proof/mhr-v1/phase3/glb
// by the Vite humanoit-mhr-proof-assets middleware; a public/body/mhr copy also works.
// Default GLB: mhr_face_lod1.glb = native MHR body + GNM face donor layer (Phase 3).
//
// Controls:
//   - Skeleton overlay: native 127 MHR joints coloured by Canon v2 group
//   - Body clip: probe_action from mhr_body_lod1_probe.glb (native LBS, no correctives)
//   - Handcraft take: public/body/mhr/handcraft_sample.json (Line, both hands, 16 tracks/side)
//   - Alive: all 8 layers mapped onto MHR blendshapes + spine/neck/head joints
//   - Face presets: MHR 72 native blendshapes via Canon face controls
//   - Donor layer (mhr_face_lod1.glb): eyes/teeth/tongue/mouth lining + lashes/brows skinned
//     to native joints; the donor runtime drives c_jaw (calibrated jaw blendshape transform),
//     l_eye/r_eye (fitted eyesLook* gaze) and the tongue "tongueOut" target

import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createCanonMhrRig, CANON_MHR_GROUPS, CANON_FACE_CONTROLS, canonMhrStats, vrmCoverage} from '../../src/rig/canon-mhr.js';
import {adapterCoverageReport} from '../../src/rig/canon-mhr-adapters.js';
import {aliveMhrTarget} from '../../src/rig/canon-alive-mhr.js';
import {createMhrDonorRuntime} from '../../src/rig/canon-mhr-donors.js';
import {createMhrPortrait} from './mhr-portrait.js';
import {ALIVE_DEFAULT_LAYERS, normalizeAliveLayers} from '../../src/kernel/standards/alive.js';

const params = new URLSearchParams(location.search);
const GLB_URL = params.get('glb') || './body/mhr/mhr_face_lod1.glb';
const SAMPLE_URL = params.get('handcraft') || './body/mhr/handcraft_sample.json';

// ------------------------------------------------------------------ DOM shell
const app = document.querySelector('#app[data-entry="canon"]');
let container;
if (app) {
  app.innerHTML = '<div id="canon-view" style="position:fixed;inset:0;overflow:hidden;background:#0e0e14"></div>';
  container = document.getElementById('canon-view');
} else {
  document.body.style.margin = '0';
  container = document.body;
}

function showError(msg) {
  window.__canonError = String(msg);
  let panel = document.getElementById('canon-error');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'canon-error';
    panel.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#1b1416;color:#fecaca;font:13px/1.55 ui-monospace,Consolas,monospace;padding:24px;overflow:auto';
    container.appendChild(panel);
  }
  const pre = document.createElement('pre');
  pre.style.whiteSpace = 'pre-wrap';
  pre.textContent = 'Canon v2 Rig Lab error:\n' + msg;
  panel.appendChild(pre);
  console.error('[Canon lab]', msg);
}

// ------------------------------------------------------------------ renderer
let renderer;
try {
  renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
} catch (e) {
  showError('WebGL is unavailable: ' + (e?.message || e));
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0e0e14);
scene.fog = new THREE.Fog(0x0e0e14, 7, 16);

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.05, 60);
camera.position.set(1.55, 1.35, 3.35);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.target.set(0, 0.94, 0);
orbit.enableDamping = true;
orbit.minDistance = 0.5;
orbit.maxDistance = 9;

scene.add(new THREE.HemisphereLight(0xa9c7ff, 0x2b2a33, 1.35));
const key = new THREE.DirectionalLight(0xfff4e6, 2.2);
key.position.set(3.2, 4.6, 3.4);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.025;
key.shadow.camera.near = 0.5; key.shadow.camera.far = 12;
key.shadow.camera.left = -2.2; key.shadow.camera.right = 2.2; key.shadow.camera.top = 2.4; key.shadow.camera.bottom = -0.4;
scene.add(key);
const fill = new THREE.DirectionalLight(0x9fc4ff, 0.7);
fill.position.set(-3.5, 2.2, 1.6);
scene.add(fill);
const rim = new THREE.DirectionalLight(0xffd7b0, 0.8);
rim.position.set(-1.2, 2.8, -3.2);
scene.add(rim);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(14, 14),
  new THREE.MeshStandardMaterial({color: 0x171720, roughness: 0.92, metalness: 0}),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const grid = new THREE.GridHelper(6, 24, 0x2f3550, 0x1c2033);
grid.position.y = 0.002;
scene.add(grid);

// ------------------------------------------------------------------ state
const state = {
  ready: false,
  playing: true,
  speed: 0.75,
  time: 0,
  seed: 7,
  bodyClip: true,
  handTake: 'Line',
  aliveEnabled: true,
  aliveTimeScale: 1,
  aliveLayers: normalizeAliveLayers({}),
  facePreset: 'neutral',
  jaw: 0,
  tongueOut: false,
  skeleton: true,
};
const SAMPLE = {data: null, error: null};
let rig = null, gltf = null, overlay = null;
let donorRuntime = null, donorReport = null, portraitRuntime = null;
let bodyTracks = [], bodyDuration = 1, bodyClipName = null;
const tmpEuler = new THREE.Euler();
const tmpQuat = new THREE.Quaternion();

// ------------------------------------------------------------------ load
async function loadAll() {
  const loader = new GLTFLoader();
  const loaded = await loader.loadAsync(GLB_URL);
  gltf = loaded;
  const root = gltf.scene;
  scene.add(root);
  root.traverse((o) => {
    if (o.isMesh) {
      // internal mouth/eye donor parts do not cast shadows: a protruding tongue or close
      // lower incisors otherwise shadow-map acnes onto the chin/lip in the studio light
      o.castShadow = !/^MHR_Donor_(eye_|lash_|brow_|teeth_|mouth_sock|tongue)/.test(o.name || '');
      o.receiveShadow = true;
      o.frustumCulled = false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.isMeshStandardMaterial) {
          // donor materials (eyes, teeth, tongue, mucosa, lashes, brows) keep their authored gloss
          if (!(m.name || '').startsWith('Donor')) m.roughness = Math.max(0.55, m.roughness ?? 0.7);
          m.metalness = 0;
        }
      }
    }
  });
  rig = createCanonMhrRig({root});
  const coverage = rig.coverage();
  if (coverage.missingNative.length) throw new Error('GLB is missing native MHR joints: ' + coverage.missingNative.join(', '));
  donorRuntime = createMhrDonorRuntime({gltf, rig});
  portraitRuntime = createMhrPortrait({gltf, rig});

  // Body clip from the probe GLB (probe_action) or any embedded clip. Tracks
  // are sampled directly each frame (rest -> clip -> Handcraft -> alive), which
  // keeps scrubbing, pause and toggles deterministic with no mixer state.
  const clips = gltf.animations || [];
  const clip = clips.find((c) => c.name === 'probe_action') || clips[0] || null;
  if (clip) {
    bodyClipName = clip.name;
    bodyDuration = Math.max(0.001, clip.duration || 1);
    bodyTracks = clip.tracks.filter((t) => t.name.endsWith('.quaternion')).map((t) => ({
      native: t.name.replace(/\.quaternion$/, ''),
      times: t.times,
      values: t.values,
    }));
  }

  // optional Handcraft sample
  try {
    const res = await fetch(SAMPLE_URL);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    SAMPLE.data = await res.json();
  } catch (e) {
    SAMPLE.error = String(e?.message || e);
  }

  buildOverlay();
  buildUI();
  window.__canon = {
    rig, gltf, scene, camera, renderer, overlay, orbit, state, sample: SAMPLE, clip: clip ? {name: clip.name, duration: clip.duration, tracks: clip.tracks.length, bodyTracks: bodyTracks.length} : null, bodyTracks, bodyDuration,
    setTake(id) { state.handTake = id; refreshControls(); },
    setAliveAll(enabled) { for (const name of Object.keys(state.aliveLayers)) state.aliveLayers[name].enabled = enabled; refreshControls(); },
    setPlaying(v) { state.playing = !!v; refreshControls(); },
    setTime(t) { state.time = Number(t) || 0; },
    resetPose() {
      state.time = 0;
      rig.controls.reset();
    },
    setFacePreset(name) { state.facePreset = name; refreshControls(); },
    donorRuntime, portrait: portraitRuntime,
    setTongueOut(v) {
      state.tongueOut = !!v;
      // the tongueOut target is authored for the jawDrop 0.8 preset: snap the jaw so they stay paired
      if (state.tongueOut) state.jaw = donorRuntime?.tongueOutPreset?.jawDrop ?? 0.8;
      refreshControls();
    },
    setJaw(v) { state.jaw = Math.max(0, Math.min(1, Number(v) || 0)); refreshControls(); },
    donorState() { return {report: donorReport, summary: donorRuntime ? donorRuntime.summary() : null, tongueOut: state.tongueOut, jaw: state.jaw}; },
    stats() {
      return {coverage, groups: Object.fromEntries(Object.entries(CANON_MHR_GROUPS).map(([k, v]) => [k, v.length])), canon: canonMhrStats(), vrm: vrmCoverage(), adapters: adapterCoverageReport(), sample: SAMPLE.data ? {take: SAMPLE.data.take, frames: SAMPLE.data.frames, duration: SAMPLE.data.duration} : null, donors: donorRuntime ? donorRuntime.summary() : null};
    },
  };
  state.ready = true;
  window.__canonReady = true;
}

// ------------------------------------------------------------------ skeleton overlay
function buildOverlay() {
  overlay = new THREE.Group();
  overlay.name = 'CanonMhrSkeletonOverlay';
  const sphereGeo = new THREE.SphereGeometry(0.0075, 8, 6);
  const mats = {};
  const groupColors = {body: 0x4ade80, hands: 0x38bdf8, face: 0xf472b6, twist: 0xfacc15, internal: 0x94a3b8};
  for (const [group, color] of Object.entries(groupColors)) {
    mats[group] = new THREE.MeshBasicMaterial({color, depthTest: false, transparent: true, opacity: 0.95});
  }
  mats.line = new THREE.LineBasicMaterial({color: 0x67e8f9, depthTest: false, transparent: true, opacity: 0.6});
  overlay.userData.spheres = [];
  overlay.userData.lines = [];
  for (const native of Object.keys(rig.controls.boneByNative)) {
    const bone = rig.controls.boneByNative[native];
    const hit = rig.controls.resolve(native);
    const group = hit?.group || 'body';
    const sphere = new THREE.Mesh(sphereGeo, mats[group] || mats.body);
    sphere.renderOrder = 1000 + (group === 'face' ? 5 : group === 'hands' ? 3 : 0);
    sphere.userData.native = native;
    bone.add(sphere);
    overlay.userData.spheres.push(sphere);
    const parentName = bone.parent?.name;
    if (parentName && rig.controls.boneByNative[parentName]) {
      const parent = rig.controls.boneByNative[parentName];
      const rest = rig.controls.restLocal[native];
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), rest.position.clone()]),
        mats.line,
      );
      line.renderOrder = 900;
      parent.add(line);
      overlay.userData.lines.push(line);
    }
  }
  scene.add(overlay);
}

function setSkeletonVisible(visible) {
  state.skeleton = !!visible;
  for (const s of overlay?.userData.spheres || []) s.visible = state.skeleton;
  for (const l of overlay?.userData.lines || []) l.visible = state.skeleton;
}

// ------------------------------------------------------------------ Handcraft sampling
const tmpA = new THREE.Quaternion(), tmpB = new THREE.Quaternion();
function sampleQuatValues(times, vals, t, duration, out) {
  const n = times.length;
  if (n === 0) return out.set(0, 0, 0, 1);
  const dur = duration || times[n - 1] || 1;
  const tt = ((t % dur) + dur) % dur;
  let lo = 0, hi = n - 1;
  if (n === 1) return out.set(vals[0], vals[1], vals[2], vals[3]);
  while (lo + 1 < hi) { const mid = (lo + hi) >> 1; if (times[mid] <= tt) lo = mid; else hi = mid; }
  const t0 = times[lo], t1 = times[hi];
  const a = t1 > t0 ? Math.min(1, Math.max(0, (tt - t0) / (t1 - t0))) : 0;
  const i0 = lo * 4, i1 = hi * 4;
  tmpA.set(vals[i0], vals[i0 + 1], vals[i0 + 2], vals[i0 + 3]);
  tmpB.set(vals[i1], vals[i1 + 1], vals[i1 + 2], vals[i1 + 3]);
  return out.slerpQuaternions(tmpA, tmpB, a);
}
function sampleTrackQuat(track, t, out) {
  return sampleQuatValues(track.times, track.values, t, 0, out);
}
function applyHandTake(t) {
  const hands = SAMPLE.data?.hands;
  if (!hands) return;
  for (const side of ['l', 'r']) {
    const h = hands[side];
    if (!h?.tracks) continue;
    for (const track of h.tracks) {
      const bone = rig.controls.resolve(track.native)?.bone;
      if (!bone) continue;
      sampleTrackQuat(track, t, tmpQuat);
      bone.quaternion.copy(tmpQuat);
    }
  }
}

// ------------------------------------------------------------------ per-frame evaluation
function faceBase() {
  const face = {};
  const preset = CANON_FACE_CONTROLS[state.facePreset];
  if (preset && state.facePreset !== 'jawOpen') for (const [n, v] of Object.entries(preset)) face[n] = Math.min(1, v * 0.85);
  if (state.jaw > 0.001) face.jawDrop = Math.max(face.jawDrop ?? 0, state.jaw);
  return face;
}
let aliveTarget = null;
function evaluateFrame(dt) {
  if (!state.ready) return;
  const step = state.playing ? dt * state.speed : 0;
  state.time += step;
  // Start from the native rest pose every frame, then layer clip -> Handcraft
  // take -> alive offsets. This keeps alive offsets from accumulating across
  // frames when playback is paused or the body clip is off.
  rig.controls.reset();
  if (state.bodyClip && bodyTracks.length) {
    const t = ((state.time % bodyDuration) + bodyDuration) % bodyDuration;
    for (const track of bodyTracks) {
      const bone = rig.controls.boneByNative[track.native];
      if (!bone) continue;
      sampleQuatValues(track.times, track.values, t, bodyDuration, tmpQuat);
      bone.quaternion.copy(tmpQuat);
    }
  }
  // Handcraft take overrides hand local rotations after the body clip.
  if (state.handTake && state.handTake !== 'off' && SAMPLE.data) applyHandTake(state.time);

  const face = faceBase();
  if (state.aliveEnabled) {
    aliveTarget = aliveMhrTarget({alive: {seed: state.seed, layers: state.aliveLayers}}, state.time * state.aliveTimeScale);
    // Joint offsets are additive in local space on top of clip/hand pose.
    for (const [joint, euler] of Object.entries(aliveTarget.joints)) {
      const bone = rig.controls.resolve(joint)?.bone;
      if (!bone) continue;
      tmpEuler.set(euler[0] * Math.PI / 180, euler[1] * Math.PI / 180, euler[2] * Math.PI / 180, 'ZYX');
      tmpQuat.setFromEuler(tmpEuler);
      bone.quaternion.multiply(tmpQuat).normalize();
    }
    for (const [n, v] of Object.entries(aliveTarget.face)) if (v > 0.001) face[n] = Math.max(face[n] ?? 0, v);
  } else {
    aliveTarget = null;
  }
  rig.face.set(face);
  // donor layer coupling: c_jaw (jaw blendshapes), l_eye/r_eye (gaze blendshapes), tongueOut target
  if (donorRuntime) donorReport = donorRuntime.apply(face, {tongueOut: state.tongueOut ? 1 : 0});
  if (portraitRuntime) portraitRuntime.update(face);
  gltf.scene.updateMatrixWorld(true);
}

// ------------------------------------------------------------------ UI
let uiRefs = null;
function buildUI() {
  const style = document.createElement('style');
  style.textContent = [
    '.cl-panel{position:fixed;top:14px;left:14px;width:344px;max-height:calc(100vh - 28px);overflow:auto;z-index:10;background:rgba(14,17,26,.86);backdrop-filter:blur(10px);border:1px solid rgba(120,150,200,.22);border-radius:12px;padding:14px 14px 12px;color:#e5edf8;font:12px/1.45 Inter,Manrope,system-ui,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.45)}',
    '.cl-panel h1{font-size:14px;margin:0 0 2px;letter-spacing:.2px;font-weight:650}',
    '.cl-sub{color:#8ea3c2;font-size:11px;margin-bottom:10px}',
    '.cl-stats{display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;font-size:10.5px;color:#a9bcd9;margin-bottom:10px}',
    '.cl-stats b{color:#e5edf8;font-weight:600}',
    '.cl-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:5px 0}',
    '.cl-row label{color:#b9c8df}',
    '.cl-panel select,.cl-panel input[type=number]{background:#151b2a;color:#e5edf8;border:1px solid #2c3a55;border-radius:6px;padding:3px 6px;font:inherit}',
    '.cl-panel input[type=range]{accent-color:#38bdf8;width:132px}',
    '.cl-btn{background:#1e2c44;color:#dbeafe;border:1px solid #334a6d;border-radius:6px;padding:4px 8px;cursor:pointer;font:inherit}',
    '.cl-btn:hover{background:#26395a}',
    '.cl-btn.on{background:#0ea5e9;color:#04111d;border-color:#38bdf8;font-weight:600}',
    '.cl-layers{display:grid;grid-template-columns:1fr 1fr;gap:2px 10px;margin-top:6px}',
    '.cl-layers label{display:flex;align-items:center;gap:5px;color:#c7d6ec;font-size:11px}',
    '.cl-layers input{accent-color:#f472b6}',
    '.cl-sep{height:1px;background:rgba(120,150,200,.18);margin:9px 0}',
    '.cl-readout{position:fixed;left:14px;bottom:12px;right:14px;max-width:980px;z-index:10;background:rgba(10,13,20,.78);border:1px solid rgba(120,150,200,.16);border-radius:10px;padding:7px 11px;color:#9fb4d4;font:11px/1.5 ui-monospace,Consolas,monospace;pointer-events:none;white-space:pre-wrap}',
    '.cl-load{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:20;color:#9fb4d4;font:13px system-ui;background:rgba(14,14,20,.7);pointer-events:none}',
    '.cl-hint{color:#7c90ae;font-size:10.5px;margin-top:6px}',
  ].join('\n');
  document.head.appendChild(style);

  const stats = canonMhrStats();
  const cov = rig.coverage();
  const vrm = vrmCoverage();
  const faceOptions = Object.keys(CANON_FACE_CONTROLS).filter((n) => n !== 'jawOpen').map((n) => '<option value="' + n + '">' + n + '</option>').join('');
  const layerHtml = Object.keys(ALIVE_DEFAULT_LAYERS).map((name) => '<label><input type="checkbox" data-layer="' + name + '"' + (state.aliveLayers[name].enabled ? ' checked' : '') + '> ' + name + '</label>').join('');
  const panel = document.createElement('div');
  panel.className = 'cl-panel';
  panel.innerHTML =
    '<h1>Canon v2 · native MHR Rig Lab</h1>' +
    '<div class="cl-sub" id="cl-sub"></div>' +
    '<div class="cl-stats">' +
      '<div>Joints <b>' + cov.present + '/' + cov.native + '</b></div><div>VRM humanoid <b>' + vrm.mapped + '/' + vrm.total + '</b></div>' +
      '<div>Body <b>' + stats.groups.body + '</b> · Hands <b>' + stats.groups.hands + '</b></div><div>Face <b>' + stats.groups.face + '</b> · Twist <b>' + stats.groups.twist + '</b></div>' +
      '<div>Face blends <b>' + stats.faceBlendshapes + '</b></div><div>Identity <b>' + stats.identityBlendshapes + '</b></div>' +
      '<div>Jiggle ext <b>' + stats.extensions.jiggle + '</b> (declared)</div><div>Toes ext <b>' + stats.extensions.toes + '</b> (gated)</div>' +
    '</div>' +
    '<div class="cl-row"><label>Skeleton</label><input id="cl-skel" type="checkbox" checked></div>' +
    '<div class="cl-row"><label>Body clip (probe_action)</label><input id="cl-body" type="checkbox" checked></div>' +
    '<div class="cl-row"><label>Handcraft take</label><select id="cl-take"></select></div>' +
    '<div class="cl-row"><label>Playback</label><span><button class="cl-btn on" id="cl-play">Pause</button> <input id="cl-speed" type="range" min="0.05" max="2" step="0.05" value="0.75"></span></div>' +
    '<div class="cl-sep"></div>' +
    '<div class="cl-row"><label>Alive layers (8)</label><span><input id="cl-alive" type="checkbox" checked> <button class="cl-btn" id="cl-all">All 8 on</button></span></div>' +
    '<div class="cl-row"><label>Seed</label><input id="cl-seed" type="number" min="0" step="1" value="7" style="width:74px"></div>' +
    '<div class="cl-layers">' + layerHtml + '</div>' +
    '<div class="cl-sep"></div>' +
    '<div class="cl-row"><label>Face preset</label><select id="cl-face">' + faceOptions + '</select></div>' +
    '<div class="cl-row"><label>Jaw open</label><input id="cl-jaw" type="range" min="0" max="1" step="0.01" value="0"></div>' +
    (donorRuntime ? '<div class="cl-row"><label>Tongue out (jaw ' + (donorRuntime.tongueOutPreset?.jawDrop ?? 0.8) + ')</label><input id="cl-tongue" type="checkbox"></div>' : '') +
    '<div class="cl-hint" id="cl-hint"></div>';
  container.appendChild(panel);
  document.getElementById('cl-sub').textContent = 'MHR v1.2.2 · A-pose · +X left · metres · ' + GLB_URL.split('/').pop() + (donorRuntime ? ' · donors ' + Object.keys(donorRuntime.parts).length : ' · body only (no donor layer)');
  const takeSel = document.getElementById('cl-take');
  takeSel.innerHTML = SAMPLE.data ? '<option value="off">off</option><option value="Line">Line · both hands</option>' : '<option value="off">off (sample not loaded)</option>';
  takeSel.value = SAMPLE.data ? state.handTake : 'off';
  if (!SAMPLE.data) state.handTake = 'off';

  const refs = {
    skel: document.getElementById('cl-skel'), body: document.getElementById('cl-body'), take: takeSel,
    play: document.getElementById('cl-play'), speed: document.getElementById('cl-speed'), alive: document.getElementById('cl-alive'),
    all: document.getElementById('cl-all'), seed: document.getElementById('cl-seed'), layers: document.querySelector('.cl-layers'),
    face: document.getElementById('cl-face'), jaw: document.getElementById('cl-jaw'), readout: null, hint: document.getElementById('cl-hint'),
    tongue: document.getElementById('cl-tongue'),
  };
  uiRefs = refs;
  refs.hint.textContent = SAMPLE.error ? 'Handcraft sample: ' + SAMPLE.error : ('Handcraft ' + SAMPLE.data?.take + ' · ' + SAMPLE.data?.frames + ' frames · ' + SAMPLE.data?.fps + ' fps · 16 tracks/side');

  refs.skel.addEventListener('change', () => setSkeletonVisible(refs.skel.checked));
  refs.body.addEventListener('change', () => { state.bodyClip = refs.body.checked; });
  refs.take.addEventListener('change', () => { state.handTake = refs.take.value; });
  refs.play.addEventListener('click', () => { state.playing = !state.playing; refreshControls(); });
  refs.speed.addEventListener('input', () => { state.speed = Number(refs.speed.value); });
  refs.alive.addEventListener('change', () => { state.aliveEnabled = refs.alive.checked; });
  refs.all.addEventListener('click', () => { for (const l of Object.values(state.aliveLayers)) l.enabled = true; state.aliveEnabled = true; refreshControls(); });
  refs.seed.addEventListener('input', () => { state.seed = Number(refs.seed.value) || 0; });
  refs.layers.addEventListener('change', (e) => {
    const name = e.target?.dataset?.layer;
    if (name && state.aliveLayers[name]) state.aliveLayers[name].enabled = e.target.checked;
  });
  refs.face.addEventListener('change', () => { state.facePreset = refs.face.value; });
  refs.jaw.addEventListener('input', () => { state.jaw = Number(refs.jaw.value); });
  refs.tongue?.addEventListener('change', () => {
    state.tongueOut = refs.tongue.checked;
    if (state.tongueOut) {
      state.jaw = donorRuntime?.tongueOutPreset?.jawDrop ?? 0.8;
      refs.jaw.value = String(state.jaw);
    }
  });

  const readout = document.createElement('div');
  readout.className = 'cl-readout';
  container.appendChild(readout);
  refs.readout = readout;
  refreshControls();
  document.querySelector('.cl-load')?.remove();
}

function refreshControls() {
  if (!uiRefs) return;
  const r = uiRefs;
  r.play.textContent = state.playing ? 'Pause' : 'Play';
  r.play.classList.toggle('on', state.playing);
  r.speed.value = String(state.speed);
  r.alive.checked = state.aliveEnabled;
  r.seed.value = String(state.seed);
  r.take.value = state.handTake;
  r.face.value = state.facePreset;
  r.jaw.value = String(state.jaw);
  if (r.tongue) r.tongue.checked = !!state.tongueOut;
  for (const input of r.layers.querySelectorAll('input[data-layer]')) {
    input.checked = !!state.aliveLayers[input.dataset.layer]?.enabled;
  }
  r.skel.checked = state.skeleton;
  r.body.checked = state.bodyClip;
}

let readoutTick = 0;
function updateReadout() {
  if (!uiRefs?.readout) return;
  const f = aliveTarget;
  const layers = f ? Object.entries(f.layers).filter(([, v]) => v).map(([k]) => k).join(', ') || '—' : 'off';
  const faceCount = f ? Object.values(f.face).filter((v) => v > 0.001).length : 0;
  const joints = f ? Object.keys(f.joints).length : 0;
  const donorTxt = donorReport ? (' · jaw ' + donorReport.jawDeg.toFixed(1) + '° · gaze ' + donorReport.gazeDeg.l_eye.toFixed(1) + '/' + donorReport.gazeDeg.r_eye.toFixed(1) + '°' + (donorReport.tongueOut > 0 ? ' · tongueOut ' + donorReport.tongueOut : '')) : '';
  uiRefs.readout.textContent = 't ' + state.time.toFixed(2) + 's · take ' + state.handTake + ' · body clip ' + (state.bodyClip ? 'on' : 'off') + ' · alive ' + (state.aliveEnabled ? 'on' : 'off') + ' · active layers: ' + layers + ' · blendshapes ' + faceCount + ' · alive joints ' + joints + donorTxt;
}

// ------------------------------------------------------------------ boot + loop
const loadEl = document.createElement('div');
loadEl.className = 'cl-load';
loadEl.textContent = 'Loading native MHR GLB…';
container.appendChild(loadEl);

loadAll().catch((e) => {
  loadEl.remove();
  showError((e?.stack || e?.message || String(e)) + '\n\nExpected native MHR GLB at ' + GLB_URL + '. Run the Phase 1 exporter or start the dev server so /body/mhr/mhr_body_lod1_probe.glb resolves from _ops/proof/mhr-v1/phase1/glb.');
});

let last = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  try {
    evaluateFrame(dt);
    orbit.update();
    renderer.render(scene, camera);
    if (++readoutTick % 6 === 0) updateReadout();
  } catch (e) {
    showError(e?.stack || e?.message || String(e));
  }
}
requestAnimationFrame(animate);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
window.addEventListener('error', (e) => showError(e.error?.stack || e.message));
window.addEventListener('unhandledrejection', (e) => showError(e.reason?.stack || String(e.reason)));
