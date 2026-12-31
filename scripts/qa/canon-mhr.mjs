#!/usr/bin/env node
// Canon v2 Rig Lab browser QA: loads the real native MHR GLB, checks Canon v2
// stats/adapters, drives body clip + Handcraft take + all 8 alive layers, face
// presets and the skeleton overlay, and captures proof screenshots.
//
// Usage: node scripts/qa/canon-mhr.mjs [url]
//   default url http://127.0.0.1:5872/canon-lab.html (vite dev server)
import {chromium} from 'playwright-core';
import {mkdirSync, writeFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const humanRoot = resolve(root, '../..');
const proof = resolve(humanRoot, '_ops/proof/mhr-v1/phase2');
const plates = resolve(proof, 'plates');
const reports = resolve(proof, 'reports');
mkdirSync(plates, {recursive: true});
mkdirSync(reports, {recursive: true});
const url = process.argv[2] || process.env.CANON_LAB_URL || 'http://127.0.0.1:5872/canon-lab.html';

const browser = await chromium.launch({channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const page = await browser.newPage({viewport: {width: 1440, height: 960}, deviceScaleFactor: 1});
const errors = [], consoleErrors = [];
page.on('pageerror', (e) => errors.push(String(e?.stack || e)));
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('requestfailed', (r) => errors.push('request failed: ' + r.url() + ' ' + r.failure()?.errorText));

const report = {schema: 'canon-lab-qa/1', url, started: new Date().toISOString(), plates: [], checks: {}, errors: [], consoleErrors: []};

async function shot(name, note) {
  const file = resolve(plates, name + '.png');
  await page.screenshot({path: file});
  const readout = await page.locator('.cl-readout').textContent().catch(() => '');
  report.plates.push({name, file: file.replace(/\\/g, '/'), note, readout});
  console.log('shot', name, '—', readout);
}
async function waitTime(target, timeout = 30000) {
  await page.waitForFunction((t) => window.__canon && window.__canon.state.time >= t, target, {timeout});
}
async function snapshot(name) {
  const data = await page.evaluate(() => ({
    t: window.__canon.state.time,
    playing: window.__canon.state.playing,
    bodyClip: window.__canon.state.bodyClip,
    handTake: window.__canon.state.handTake,
    alive: window.__canon.state.aliveEnabled,
    facePreset: window.__canon.state.facePreset,
    jaw: window.__canon.state.jaw,
    readout: document.querySelector('.cl-readout').textContent,
    faceNonZero: Object.entries(window.__canon.rig.face.weights).filter(([, v]) => v > 0.001).map(([k, v]) => [k, +v.toFixed(3)]),
    neck: window.__canon.rig.controls.get('c_neck').euler.map((v) => +v.toFixed(3)),
    head: window.__canon.rig.controls.get('c_head').euler.map((v) => +v.toFixed(3)),
  }));
  report[name] = data;
  return data;
}
async function setCamera(kind) {
  await page.evaluate((k) => {
    const c = window.__canon, cam = c.camera, orbit = c.orbit;
    if (k === 'face') {
      orbit.target.set(0, 1.60, 0.055);
      cam.position.set(0.16, 1.64, 0.74);
    } else if (k === 'hand_l') {
      const rig = c.rig;
      const p = (n) => rig.controls.resolve(n).bone.getWorldPosition(rig.controls.resolve(n).bone.position.clone());
      const a = p('l_wrist'), b = p('l_index_null'), d = p('l_thumb_null');
      const tx = a.x * 0.45 + b.x * 0.35 + d.x * 0.20;
      const ty = a.y * 0.45 + b.y * 0.35 + d.y * 0.20;
      const tz = a.z * 0.45 + b.z * 0.35 + d.z * 0.20;
      orbit.target.set(tx, ty, tz);
      cam.position.set(tx + 0.24, ty + 0.16, tz + 0.42);
    } else {
      orbit.target.set(0, 0.93, 0);
      cam.position.set(1.35, 1.28, 3.05);
    }
    cam.updateProjectionMatrix();
    orbit.update();
  }, kind);
  await page.waitForTimeout(250);
}
async function resetRest() {
  await page.evaluate(() => { window.__canon.resetPose(); window.__canon.setPlaying(false); });
  await page.waitForTimeout(150);
}
async function setTimePaused(t) {
  await page.evaluate((tt) => { window.__canon.state.time = tt; window.__canon.setPlaying(false); }, t);
  await page.waitForTimeout(250);
}

try {
  await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 60000});
  await page.waitForFunction(() => window.__canonReady === true || window.__canonError, null, {timeout: 120000});
  const err = await page.evaluate(() => window.__canonError || null);
  if (err) throw new Error('Lab reported error: ' + err);
  const stats = await page.evaluate(() => window.__canon.stats());
  report.stats = stats;
  report.checks.loadedNativeGlb = stats.coverage.present === 127 && stats.coverage.missingNative.length === 0;
  report.checks.vrm55of55 = stats.vrm.mapped === 55 && stats.vrm.total === 55 && stats.vrm.ok === true;
  report.checks.adaptersAllOk = Object.values(stats.adapters).every((a) => a.ok === true);
  report.checks.handcraftSample = stats.sample?.take === 'Line' && stats.sample?.frames > 0;
  report.checks.titleNot91 = !/91 joints/i.test(await page.locator('.cl-panel h1').textContent());

  // 1) default: body clip + Line take + alive defaults + skeleton overlay
  await page.evaluate(() => window.__canon.setPlaying(true));
  await waitTime(0.55);
  await page.evaluate(() => window.__canon.setPlaying(false));
  await page.waitForTimeout(250);
  await shot('canon_lab_default', 'default: native MHR LOD1 GLB, probe_action body clip, Handcraft Line, alive defaults, skeleton overlay');
  report.checks.bodyClipMovesJoints = await page.evaluate(() => {
    const rig = window.__canon.rig;
    const rest = rig.controls.restLocal.l_uparm.quaternion;
    const now = rig.controls.boneByNative.l_uparm.quaternion;
    return Math.abs(rest.dot(now)) < 0.9999;
  });

  // 2) body clip only (no take, no alive, skeleton hidden) at t=0.50
  await page.uncheck('#cl-alive');
  await page.uncheck('#cl-skel');
  await page.selectOption('#cl-take', 'off');
  await resetRest();
  await page.evaluate(() => window.__canon.setPlaying(true));
  await waitTime(0.5);
  await page.evaluate(() => window.__canon.setPlaying(false));
  await page.waitForTimeout(250);
  report.bodyClip = await page.evaluate(() => ({
    clip: window.__canon.clip?.name || null, duration: window.__canon.clip?.duration ?? null,
    time: window.__canon.state.time,
    l_uparm: window.__canon.rig.controls.get('leftUpperArm').quaternion.map((v) => +v.toFixed(4)),
    l_lowleg: window.__canon.rig.controls.get('leftLowerLeg').quaternion.map((v) => +v.toFixed(4)),
  }));
  report.checks.bodyClipPresent = !!report.bodyClip.clip;
  await shot('canon_lab_body_clip', 'probe_action body clip only at t=0.50s (native MHR LBS, no pose correctives in GLB)');

  // 3) Handcraft Line take only (body clip off, no alive, skeleton hidden)
  await page.uncheck('#cl-body');
  await page.selectOption('#cl-take', 'Line');
  await resetRest();
  await setTimePaused(0.9);
  const handState = await page.evaluate(() => {
    const rig = window.__canon.rig;
    const names = ['l_wrist', 'l_index1', 'l_index2', 'l_thumb1', 'r_index1', 'r_thumb1'];
    return {take: window.__canon.state.handTake, time: window.__canon.state.time, quats: Object.fromEntries(names.map((n) => [n, rig.controls.get(n).quaternion.map((v) => +v.toFixed(4))]))};
  });
  report.handcraft = handState;
  report.checks.handcraftApplied = await page.evaluate(() => {
    const rig = window.__canon.rig;
    let moved = 0;
    for (const n of ['l_index1', 'l_index2', 'l_thumb1', 'l_thumb2', 'r_index1', 'r_thumb1']) {
      const rest = rig.controls.restLocal[n].quaternion;
      const now = rig.controls.boneByNative[n].quaternion;
      if (Math.abs(rest.dot(now)) < 0.99995) moved += 1;
    }
    return moved >= 3;
  });
  await setCamera('full');
  await shot('canon_lab_hand_line', 'Handcraft Line take on both hands only (16 tracks/side), 3.2 s clip at t=0.9s, alive off, skeleton hidden');
  await setCamera('hand_l');
  await shot('canon_lab_hand_line_closeup', 'left hand close-up: Handcraft Line take on native MHR fingers via Canon v2 handcraft adapter (thumb_01..03 -> thumb1..3)');
  await setCamera('full');
  await page.selectOption('#cl-take', 'off');
  await resetRest();

  // 4) alive all 8 on, rest pose (body clip off), blink t≈1.17 and micro t≈4.72
  await page.check('#cl-alive');
  await page.click('#cl-all');
  await resetRest();
  await setTimePaused(1.17);
  const blinkState = await snapshot('blink');
  report.checks.blinkMorphActive = blinkState.faceNonZero.some(([k, v]) => /^eyesClosed_[LR]$/.test(k) && v > 0);
  report.checks.aliveAll8On = Object.values(await page.evaluate(() => window.__canon.state.aliveLayers)).every((l) => l.enabled);
  await setCamera('face');
  await shot('canon_lab_alive_blink_face', 'face close-up at rest: alive blink pulse (eyesClosed_L/R) with all 8 layers enabled');
  await setCamera('full');
  await shot('canon_lab_alive_blink', 'full body at rest with all 8 alive layers enabled (blink + breath + sway + saccade + lookAt + idle + speech)');
  await setTimePaused(4.72);
  const microState = await snapshot('micro');
  report.checks.aliveBlendshapeMorphs = microState.faceNonZero.length > 0;
  await setCamera('face');
  await shot('canon_lab_alive_micro_face', 'face close-up at rest: alive micro-expression + saccade/lookAt gaze blendshapes (all 8 layers on)');
  await setCamera('full');

  // 5) face preset smile + jawDrop 0.45 (alive off, rest pose)
  await page.uncheck('#cl-alive');
  await page.selectOption('#cl-face', 'smile');
  await page.locator('#cl-jaw').evaluate((el) => { el.value = '0.45'; el.dispatchEvent(new Event('input', {bubbles: true})); });
  await setTimePaused(0);
  const faceState = await snapshot('facePreset');
  report.checks.facePresetMorphs = faceState.faceNonZero.some(([k, v]) => k === 'lipCornerPuller_L' && v > 0) && faceState.faceNonZero.some(([k, v]) => k === 'jawDrop' && v > 0.4);
  await setCamera('face');
  await shot('canon_lab_face_smile', 'face close-up at rest: MHR native blendshapes via Canon face controls — smile + jawDrop 0.45');
  await setCamera('full');

  // 6) everything on: skeleton + alive all 8 + Line take + body clip at t≈0.55
  await page.selectOption('#cl-face', 'neutral');
  await page.locator('#cl-jaw').evaluate((el) => { el.value = '0'; el.dispatchEvent(new Event('input', {bubbles: true})); });
  await page.check('#cl-body');
  await page.check('#cl-skel');
  await page.check('#cl-alive');
  await page.click('#cl-all');
  await page.selectOption('#cl-take', 'Line');
  await resetRest();
  await page.evaluate(() => window.__canon.setPlaying(true));
  await waitTime(0.55);
  await page.evaluate(() => window.__canon.setPlaying(false));
  await page.waitForTimeout(250);
  await setCamera('full');
  await shot('canon_lab_skeleton_alive', 'skeleton overlay coloured by Canon v2 group + all 8 alive layers + Handcraft Line + body clip');
} catch (e) {
  errors.push('QA: ' + String(e?.stack || e));
  try { await page.screenshot({path: resolve(plates, '_canon_lab_error.png')}); } catch {}
}

report.errors = errors;
report.consoleErrors = consoleErrors;
report.ok = errors.length === 0 && consoleErrors.length === 0 && Object.values(report.checks).every(Boolean);
report.finished = new Date().toISOString();
writeFileSync(resolve(reports, 'canon_lab_qa.json'), JSON.stringify(report, null, 2));
console.log('CHECKS', JSON.stringify(report.checks, null, 1));
console.log('ERRORS', errors.length, 'CONSOLE', consoleErrors.length, 'OK', report.ok);
await browser.close();
if (!report.ok) process.exitCode = 1;
