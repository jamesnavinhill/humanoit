// Canon Rig Lab — face+body+hands+jiggle in one rig, with frame recording
// and visual verification.
//
// Launched via start.js with data-entry="canon" (like lab.html / face-lab.html),
// or standalone via direct module import. Errors are shown on-screen so the
// lab never fails with a blank white page.
//
// Open http://localhost:5848/canon-lab.html

import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {createCanonRig} from '../../src/rig/canon.js';
import {canonBoneParents, canonGroups} from '../../src/rig/canon-bones.js';

// ------------------------------------------------------------
// Error overlay — any runtime error shows here instead of a blank page
// ------------------------------------------------------------
let errorPanel = null;
function showError(msg) {
  if (!errorPanel) {
    errorPanel = document.createElement('div');
    errorPanel.style.cssText =
      'position:fixed;top:0;left:0;right:0;bottom:0;background:#221;color:#fcc;' +
      'font-family:sans-serif;padding:20px;overflow:auto;z-index:9999';
    document.body.appendChild(errorPanel);
  }
  const pre = document.createElement('pre');
  pre.textContent = 'Canon Rig Lab error:\n' + msg;
  pre.style.cssText = 'white-space:pre-wrap;font-size:14px;line-height:1.5';
  errorPanel.appendChild(pre);
  console.error('[Canon lab]', msg);
}

// ------------------------------------------------------------
// Container: render inside #app when launched via start.js,
// otherwise fall back to document.body
// ------------------------------------------------------------
const app = document.querySelector('#app[data-entry="canon"]');
let container;
if (app) {
  app.innerHTML = '<div id="canon-view" style="width:100vw;height:100vh;overflow:hidden;background:#0e0e14"></div>';
  container = document.getElementById('canon-view');
} else {
  container = document.body;
}

const canvas = document.createElement('canvas');
container.appendChild(canvas);

// ------------------------------------------------------------
// Scene
// ------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({canvas, antialias:true});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0e0e14);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.05, 50);
camera.position.set(0, 1.35, 3.4);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.target.set(0, 1.15, 0);
orbit.enableDamping = true;

scene.add(new THREE.HemisphereLight(0x88aaff, 0x444466, 1));
const dir = new THREE.DirectionalLight(0xffffff, 1.6);
dir.position.set(4, 6, 4);
dir.castShadow = true;
scene.add(dir);
scene.add(new THREE.AmbientLight(0xffffff, 0.3));

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(12, 12),
  new THREE.MeshStandardMaterial({color:0x1a1a22, roughness:1, metalness:0})
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// ------------------------------------------------------------
// Canon rig
// ------------------------------------------------------------
let rig, canonControls, jiggleObj, faceObj;
try {
  rig = createCanonRig({profile:'humanoit', jiggle:true});
  ({controls:canonControls, jiggle:jiggleObj, face:faceObj} = rig);
  // The skeleton root must be in the scene graph for the bones (and the
  // joint spheres / bone lines parented to them) to render.
  scene.add(rig.root);
  // Debug/verification handle (safe: local lab only)
  window.__canon = {rig, scene, camera, renderer, THREE};
} catch (e) {
  showError(e.stack || e.message);
  throw e;
}

// ------------------------------------------------------------
// Visuals: bones as lines between parent-child joints,
// joints as spheres at each bone position.
// ------------------------------------------------------------
const sphereGeo = new THREE.SphereGeometry(0.022, 8, 8);
const jointMeshes = [];
const lineMeshes = [];

function matFor(bone) {
  if (canonGroups.jiggle.includes(bone.name)) return 0xff8844;
  if (canonGroups.face.includes(bone.name)) return 0xff44aa;
  return 0x00ff88;
}

function rebuildVisuals() {
  for (const m of jointMeshes) { if (m.parent) m.parent.remove(m); }
  for (const m of lineMeshes) { if (m.parent) m.parent.remove(m); }
  jointMeshes.length = 0;
  lineMeshes.length = 0;

  const bones = rig.bones;
  for (let i = 0; i < bones.length; i++) {
    const bone = bones[i];
    const pIdx = canonBoneParents[i];
    if (pIdx < 0) continue; // root
    const parentBone = bones[pIdx];

    // Joint sphere at this bone's joint (child of bone, at local origin)
    const sphere = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({color: matFor(bone)}));
    sphere.position.set(0,0,0);
    bone.add(sphere);
    jointMeshes.push(sphere);

    // Line from parent origin to this bone's position (in parent local space)
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0,0,0),
        new THREE.Vector3(bone.position.x, bone.position.y, bone.position.z)
      ]),
      new THREE.LineBasicMaterial({color:0x44aaff})
    );
    parentBone.add(line);
    lineMeshes.push(line);
  }
}
rebuildVisuals();

// ------------------------------------------------------------
// UI
// ------------------------------------------------------------
const ui = document.createElement('div');
ui.style.cssText = 'position:absolute;top:10px;left:10px;width:360px;max-width:calc(100vw - 20px);background:rgba(0,0,0,.65);padding:14px;border-radius:8px;color:#eee;font-family:sans-serif;pointer-events:auto';
document.body.appendChild(ui);

const title = document.createElement('div');
title.textContent = 'Canon Rig Lab — Face+Body+Hands+Jiggle · 91 joints';
title.style.cssText = 'font-size:13px;font-weight:600;margin-bottom:10px;letter-spacing:.3px';
ui.appendChild(title);

const recStatus = document.createElement('span');
recStatus.textContent = '● RECORDING OFF';
recStatus.style.cssText = 'color:#666;font-size:11px';
ui.appendChild(recStatus);

const recBtn = document.createElement('button');
recBtn.textContent = 'Start Recording';
recBtn.style.cssText = 'background:#a33;color:#fff;border:none;padding:6px 12px;border-radius:4px;cursor:pointer;font-size:12px;margin-left:10px';
ui.appendChild(recBtn);

const frameCount = document.createElement('div');
frameCount.textContent = 'Frames: 0 / 300';
frameCount.style.cssText = 'color:#0f0;margin-top:6px;font-size:12px';
ui.appendChild(frameCount);

const poseControls = document.createElement('div');
poseControls.style.cssText = 'margin-top:10px;padding:8px;background:rgba(255,255,255,.05);border-radius:4px;font-size:11px;line-height:1.8';
poseControls.innerHTML = `
  <strong>Pose controls:</strong><br>
  Jaw pitch: <input type="range" id="jawPitch" min="-60" max="60" step="1" value="0"> (°)<br>
  Brow raise: <input type="range" id="browRaise" min="0" max="45" step="1" value="0"> (°)<br>
  Eye L yaw: <input type="range" id="eyeLYaw" min="-30" max="30" step="1" value="0"> (°)<br>
  Eye R yaw: <input type="range" id="eyeRYaw" min="-30" max="30" step="1" value="0"> (°)<br>
  Cheek raise: <input type="range" id="cheekRaise" min="0" max="35" step="1" value="0"> (°)<br>
  <strong>Hands:</strong><br>
  Thumb curl L: <input type="range" id="handThumbL" min="0" max="90" step="1" value="0"> (°)<br>
  Index curl L: <input type="range" id="handIndexL" min="0" max="90" step="1" value="0"> (°)<br>
  Middle curl L: <input type="range" id="handMiddleL" min="0" max="90" step="1" value="0"> (°)<br>
  Ring curl L: <input type="range" id="handRingL" min="0" max="90" step="1" value="0"> (°)<br>
  Pinky curl L: <input type="range" id="handPinkyL" min="0" max="90" step="1" value="0"> (°)<br>
  Thumb curl R: <input type="range" id="handThumbR" min="0" max="90" step="1" value="0"> (°)<br>
  Index curl R: <input type="range" id="handIndexR" min="0" max="90" step="1" value="0"> (°)<br>
  Middle curl R: <input type="range" id="handMiddleR" min="0" max="90" step="1" value="0"> (°)<br>
  Ring curl R: <input type="range" id="handRingR" min="0" max="90" step="1" value="0"> (°)<br>
  Pinky curl R: <input type="range" id="handPinkyR" min="0" max="90" step="1" value="0"> (°)<br>
  Jiggle intensity: <input type="range" id="jiggleIntensity" min="0" max="1" step="0.1" value="1"><br>
  <button id="resetPose">Reset Pose</button>
`;
ui.appendChild(poseControls);

const infoDiv = document.createElement('div');
infoDiv.style.cssText = 'position:absolute;bottom:10px;left:10px;right:10px;background:rgba(0,0,0,.6);padding:10px;border-radius:6px;font-size:12px;color:#888';
document.body.appendChild(infoDiv);

const framesList = document.createElement('div');
framesList.style.cssText = 'position:absolute;top:170px;left:10px;right:10px;max-height:180px;overflow-y:auto;background:rgba(0,0,0,.55);padding:8px;border-radius:6px;color:#aaa;font-size:11px;display:none';
framesList.id = 'framesList';
document.body.appendChild(framesList);

// ------------------------------------------------------------
// Recording
// ------------------------------------------------------------
let recording = false;
let frameIndex = 0;
const frames = [];
const MAX_FRAMES = 300;
let lastTime = 0;

recBtn.addEventListener('click', () => {
  recording = !recording;
  if (recording) {
    recBtn.textContent = 'Stop Recording';
    recBtn.style.background = '#3a3';
    recStatus.textContent = '● RECORDING';
    recStatus.style.color = '#f44';
    frameIndex = 0;
    frames.length = 0;
    frameCount.textContent = 'Frames: 0 / 300';
    framesList.style.display = 'block';
    framesList.innerHTML = '';
  } else {
    recBtn.textContent = 'Start Recording';
    recBtn.style.background = '#a33';
    recStatus.textContent = '● RECORDING OFF';
    recStatus.style.color = '#666';
    frameCount.textContent = `Frames: ${frames.length} / 300`;
  }
});

// ------------------------------------------------------------
// Pose controls
// ------------------------------------------------------------
const inputs = {
  jawPitch: document.getElementById('jawPitch'),
  browRaise: document.getElementById('browRaise'),
  eyeLYaw: document.getElementById('eyeLYaw'),
  eyeRYaw: document.getElementById('eyeRYaw'),
  cheekRaise: document.getElementById('cheekRaise'),
  jiggleIntensity: document.getElementById('jiggleIntensity'),
};
const resetBtn = document.getElementById('resetPose');

function applyPose() {
  const j = parseFloat(inputs.jawPitch.value);
  const b = parseFloat(inputs.browRaise.value);
  const el = parseFloat(inputs.eyeLYaw.value);
  const er = parseFloat(inputs.eyeRYaw.value);
  const c = parseFloat(inputs.cheekRaise.value);

  canonControls.reset();

  // controls.set expects Euler angles in DEGREES (it converts internally).
  canonControls.set('jaw', {euler: [j, 0, 0]});
  canonControls.set('brow_l', {euler: [b, 0, 0]});
  canonControls.set('brow_r', {euler: [b, 0, 0]});
  canonControls.set('eye_l', {euler: [0, el, 0]});
  canonControls.set('eye_r', {euler: [0, -er, 0]});
  canonControls.set('cheek_l', {euler: [c, 0, 0]});
  canonControls.set('cheek_r', {euler: [c, 0, 0]});
}

for (const [id, input] of Object.entries(inputs)) {
  input.addEventListener('input', applyPose);
}
resetBtn.addEventListener('click', () => {
  for (const input of Object.values(inputs)) {
    if (input.id === 'jiggleIntensity') { input.value = 1; continue; }
    input.value = 0;
  }
  applyPose();
});

// ------------------------------------------------------------
// Animation loop
// ------------------------------------------------------------
function animate(time) {
  requestAnimationFrame(animate);
  const dt = (time - lastTime) / 1000;
  lastTime = time;

  const intensity = parseFloat(inputs.jiggleIntensity.value);
  rig.apply({dt, jiggleIntensity: intensity});

  orbit.update();
  renderer.render(scene, camera);

  // Record frame
  if (recording && frameIndex < MAX_FRAMES) {
    renderer.render(scene, camera);
    const dataURL = renderer.domElement.toDataURL('image/jpeg', 0.9);
    const snapshot = rig.controls.snapshot();
    frames.push({
      index: frameIndex,
      time: rig.time || 0,
      imageDataUrl: dataURL,
      rigSnapshot: snapshot,
      timestamp: Date.now()
    });
    frameIndex++;
    frameCount.textContent = `Frames: ${frameIndex} / 300`;
    if (frameIndex % 30 === 0) {
      const entry = document.createElement('div');
      entry.textContent = `Frame ${frameIndex} @ ${(rig.time||0).toFixed(2)}s`;
      entry.style.cssText = 'padding:2px 0;border-bottom:1px solid #333';
      framesList.appendChild(entry);
      framesList.scrollTop = framesList.scrollHeight;
    }
    if (frameIndex >= MAX_FRAMES) {
      recording = false;
      recBtn.textContent = 'Start Recording';
      recBtn.style.background = '#a33';
      recStatus.textContent = '● Recording complete';
      recStatus.style.color = '#0f0';
      frameCount.textContent = `Frames: ${frames.length} / 300 (complete)`;
    }
  }
}

// Handle resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Initial pose
try {
  applyPose();
} catch (e) {
  showError(e.stack || e.message);
}
requestAnimationFrame(animate);

// Global error catch as a last resort
window.addEventListener('error', (e) => {
  showError(e.error ? (e.error.stack || e.error.message) : e.message);
});
window.addEventListener('unhandledrejection', (e) => {
  showError(e.reason ? (e.reason.stack || e.reason.message) : String(e.reason));
});
