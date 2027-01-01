#!/usr/bin/env node
// Canon v2 face-donor browser QA: loads the skinned donor GLB (native MHR body + GNM
// donors, mhr_face_lod1.glb) in Canon Lab, checks the donor layer + donor runtime
// (c_jaw calibrated jaw transform, eyesLook* gaze on l_eye/r_eye, tongueOut target,
// lash/brow face-blend morphs) and captures face/mouth proof screenshots.
//
// Usage: node scripts/qa/canon-mhr-face.mjs [url]
//   default url http://127.0.0.1:5848/canon-lab.html (vite dev server; donor GLB default)
import {chromium} from 'playwright-core';
import {mkdirSync, writeFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const humanRoot = resolve(root, '../..');
const proof = resolve(humanRoot, '_ops/proof/mhr-v1/phase3');
const plates = resolve(proof, 'plates');
const reports = resolve(proof, 'reports');
mkdirSync(plates, {recursive: true});
mkdirSync(reports, {recursive: true});
const url = process.argv[2] || process.env.CANON_FACE_URL || 'http://127.0.0.1:5848/canon-lab.html';

const browser = await chromium.launch({channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const page = await browser.newPage({viewport: {width: 1280, height: 960}, deviceScaleFactor: 1});
const errors = [], consoleErrors = [];
page.on('pageerror', (e) => errors.push(String(e?.stack || e)));
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('requestfailed', (r) => errors.push('request failed: ' + r.url() + ' ' + r.failure()?.errorText));

const report = {schema: 'canon-face-donor-qa/1', url, started: new Date().toISOString(), plates: [], checks: {}, errors: [], consoleErrors: []};

async function shot(name, note) {
  const file = resolve(plates, name + '.png');
  await page.screenshot({path: file});
  const donor = await page.evaluate(() => window.__canon.donorState?.() || null);
  report.plates.push({name, file: file.replace(/\\/g, '/'), note, donor});
  console.log('shot', name, '—', JSON.stringify(donor?.report || null));
}
async function setCamera(kind) {
  await page.evaluate((k) => {
    const c = window.__canon, cam = c.camera, orbit = c.orbit;
    orbit.minDistance = 0.05;
    if (k === 'face') { orbit.target.set(0, 1.60, 0.06); cam.position.set(0.08, 1.615, 0.62); }
    else if (k === 'face34') { orbit.target.set(0, 1.60, 0.055); cam.position.set(0.34, 0.02 + 1.60, 0.47); }
    else if (k === 'mouth') { orbit.target.set(0, 1.560, 0.125); cam.position.set(0.01, 1.558, 0.36); }
    else if (k === 'mouth34') { orbit.target.set(0, 1.560, 0.12); cam.position.set(0.16, 1.565, 0.29); }
    else if (k === 'eye') { orbit.target.set(0.031, 1.623, 0.112); cam.position.set(0.035, 1.628, 0.26); }
    else if (k === 'brow') { orbit.target.set(0.028, 1.652, 0.112); cam.position.set(0.03, 1.656, 0.36); }
    else { orbit.target.set(0, 0.93, 0); cam.position.set(1.35, 1.28, 3.05); }
    cam.updateProjectionMatrix();
    orbit.update();
  }, kind);
  await page.waitForTimeout(220);
}
const near = (a, b, eps) => Math.abs(a - b) <= eps;

try {
  await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 60000});
  await page.waitForFunction(() => window.__canonReady === true || window.__canonError, null, {timeout: 120000});
  const err = await page.evaluate(() => window.__canonError || null);
  if (err) throw new Error('Lab reported error: ' + err);
  const stats = await page.evaluate(() => window.__canon.stats());
  report.stats = stats;
  report.checks.loadedDonorGlb = stats.coverage.present === 127 && stats.coverage.missingNative.length === 0;
  report.checks.donorLayerActive = !!stats.donors && stats.donors.parts === 16 && stats.donors.jawBone === true && stats.donors.eyeBones === true && stats.donors.tongueOut === true;
  report.checks.tongueOutPreset = stats.donors?.tongueOutJawDrop === 0.8;

  const meshes = await page.evaluate(() => {
    const out = {donor: [], materials: new Set(), lashTargets: null, browTargets: null, bodyTargets: 0, tongueTargets: null};
    window.__canon.scene.traverse((o) => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) if (m?.name) out.materials.add(m.name);
      if ((o.name || '').startsWith('MHR_Donor_')) out.donor.push(o.name);
      if (o.name === 'MHR_Donor_lash_l' && o.morphTargetDictionary) out.lashTargets = Object.keys(o.morphTargetDictionary);
      if (o.name === 'MHR_Donor_brow_l' && o.morphTargetDictionary) out.browTargets = Object.keys(o.morphTargetDictionary);
      if (o.name === 'MHR_Donor_tongue' && o.morphTargetDictionary) out.tongueTargets = Object.keys(o.morphTargetDictionary);
      if ((o.name || '').startsWith('MHR_Body_LOD1') && o.morphTargetDictionary) out.bodyTargets = Math.max(out.bodyTargets, Object.keys(o.morphTargetDictionary).length);
    });
    return {...out, materials: [...out.materials].sort()};
  });
  report.meshes = meshes;
  report.checks.donorMeshes16 = meshes.donor.length === 16;
  report.checks.donorMaterials = ['DonorBrow', 'DonorGum', 'DonorIris', 'DonorLash', 'DonorMucosa', 'DonorPupil', 'DonorSclera', 'DonorTeeth', 'DonorTongue'].every((m) => meshes.materials.includes(m));
  report.checks.bodyMorphs117 = meshes.bodyTargets === 117;
  report.checks.lashMorphs = !!meshes.lashTargets && meshes.lashTargets.includes('eyesClosed_L') && meshes.lashTargets.includes('eyesLookLeft_L');
  report.checks.browMorphs = !!meshes.browTargets && meshes.browTargets.includes('innerBrowRaiser_L') && meshes.browTargets.includes('browLowerer_L');
  report.checks.tongueMorph = !!meshes.tongueTargets && meshes.tongueTargets.length === 1 && meshes.tongueTargets[0] === 'tongueOut';

  const look = await page.evaluate(() => {
    const c = window.__canon, p = c.portrait; const names = [];
    c.scene.traverse((o) => { if (/^MHR_Portrait_/.test(o.name || '')) names.push(o.name); });
    const body = c.scene.getObjectByName('MHR_Body_LOD1');
    const dict = body?.morphTargetDictionary || {}, inf = body?.morphTargetInfluences || [];
    const identity = {};
    for (let i = 0; i < 45; i++) { const w = inf[dict['identity_' + String(i).padStart(2, '0')]] || 0; if (Math.abs(w) > 1e-6) identity['identity_' + String(i).padStart(2, '0')] = +w.toFixed(3); }
    return {portrait: !!p, skinLook: p?.skinLook || null, hidden: p?.hidden || [], portraitMeshes: names.sort(), identity,
      bodyColor: !!body?.geometry?.attributes?.color, bodyMaterial: body?.material?.name || null, bodyVertexColors: !!body?.material?.vertexColors,
      spectral: !!c.skin, mhrSkinDefine: !!body?.material?.defines?.MHR_SKIN,
      shade: c.skin?.look?.shade || null, portraitShading: !!c.skin?.look?.realisticShading?.portrait,
      hasFaceMap: !!c.skin?.look?.mhrFaceMap};
  });
  report.look = look;
  report.checks.lookLayerActive = look.portrait && !!look.skinLook && look.skinLook.lipVerts > 100 && look.skinLook.nailVerts > 30;
  report.checks.lookDonorsHidden = look.hidden.length === 10 && look.portraitMeshes.includes('MHR_Portrait_Eye_l_eye') && look.portraitMeshes.includes('MHR_Portrait_Eye_r_eye') && look.portraitMeshes.some((n) => n.startsWith('MHR_Portrait_Lashes_')) && look.portraitMeshes.includes('MHR_Portrait_BrowGroup');
  report.checks.lookIdentityDefault = look.identity.identity_00 === -0.85 && look.identity.identity_20 === -1.5 && look.identity.identity_39 === 1.4;
  report.checks.lookSpectralSkin = look.spectral && look.mhrSkinDefine && look.bodyMaterial !== 'MHR_Clay_Proof' && !look.bodyColor && look.shade === 'studio' && look.portraitShading && look.hasFaceMap;

  // isolate the face: no clip, no hand take, no alive, no skeleton overlay
  await page.uncheck('#cl-alive');
  await page.uncheck('#cl-skel');
  await page.uncheck('#cl-body');
  await page.selectOption('#cl-take', 'off');
  await page.evaluate(() => { window.__canon.setPlaying(false); window.__canon.state.time = 0; window.__canon.setTongueOut(false); window.__canon.setJaw(0); window.__canon.setFacePreset('neutral'); });
  await page.waitForTimeout(300);

  // 1) neutral
  const dRest = await page.evaluate(() => window.__canon.donorState());
  report.checks.restJawZero = dRest.report.jawDeg === 0 && near(dRest.report.gazeDeg.l_eye, 0, 1e-9);
  await setCamera('face'); await shot('face_neutral_web', 'first-look identity + official portrait layer (cornea/iris eyes, strand lashes, groom brows, lip/nail vertex tint)');
  await setCamera('face34'); await shot('face_neutral_34_web', 'donor GLB rest 3/4');
  await setCamera('eye'); await shot('eye_neutral_web', 'donor GLB rest eye close-up: sclera/iris/pupil + lashes, brow above');

  // 2) jaw open 1.0
  await page.evaluate(() => window.__canon.setJaw(1));
  await page.waitForTimeout(260);
  const dJaw = await page.evaluate(() => window.__canon.donorState());
  report.jaw = dJaw.report;
  report.checks.jawOpenRotatesCjaw = near(dJaw.report.jawDeg, 15.8444, 0.05);
  await setCamera('mouth'); await shot('mouth_jaw_open_web', 'jaw 1.0: c_jaw driven by the calibrated jawsDrop transform; lower teeth + mouth_sock follow; mucosa pocket + tongue');
  await setCamera('mouth34'); await shot('mouth_jaw_open_34_web', 'jaw 1.0 3/4');

  // 3) tongue out (sets jaw to 0.8 preset + tongueOut target)
  await page.evaluate(() => window.__canon.setTongueOut(true));
  await page.waitForTimeout(260);
  const dTongue = await page.evaluate(() => {
    const c = window.__canon; let infl = null;
    c.scene.traverse((o) => { if (o.isMesh && o.name === 'MHR_Donor_tongue' && o.morphTargetDictionary) infl = o.morphTargetInfluences[o.morphTargetDictionary.tongueOut]; });
    return {state: c.donorState(), tongueInfluence: infl};
  });
  report.tongueOut = dTongue;
  report.checks.tongueOutPresetApplied = near(dTongue.state.report.jawDeg, 0.8 * 15.8444, 0.05) && dTongue.tongueInfluence === 1 && dTongue.state.tongueOut === true && near(dTongue.state.jaw, 0.8, 1e-9);
  await setCamera('mouth'); await shot('mouth_tongue_out_web', 'tongue out: jawDrop 0.8 + tongue tongueOut morph target (authored for 0.8)');
  await setCamera('mouth34'); await shot('mouth_tongue_out_34_web', 'tongue out 3/4');
  await page.evaluate(() => { window.__canon.setTongueOut(false); window.__canon.setJaw(0); });
  await page.waitForTimeout(200);

  // 4) gaze
  await page.selectOption('#cl-face', 'lookLeft');
  await page.waitForTimeout(260);
  const dLook = await page.evaluate(() => window.__canon.donorState());
  report.lookLeft = dLook.report;
  report.checks.lookLeftRotatesEyes = near(dLook.report.gazeDeg.l_eye, 0.85 * 8.2983, 0.05) && near(dLook.report.gazeDeg.r_eye, 0.85 * 5.0869, 0.05);
  await setCamera('eye'); await shot('eye_look_left_web', 'lookLeft preset (x0.85): l_eye 7.05 deg / r_eye 4.32 deg fitted eyesLook* rotations');
  await page.selectOption('#cl-face', 'lookUp');
  await page.waitForTimeout(260);
  const dUp = await page.evaluate(() => window.__canon.donorState());
  report.lookUp = dUp.report;
  report.checks.lookUpRotatesEyes = near(dUp.report.gazeDeg.l_eye, 0.85 * 21.2966, 0.1) && near(dUp.report.gazeDeg.r_eye, 0.85 * 21.0041, 0.1);
  await shot('eye_look_up_web', 'lookUp preset (x0.85): l_eye 18.1 deg / r_eye 17.85 deg');

  // 5) blink (left) -> lash + brow morphs + lids
  await page.selectOption('#cl-face', 'blinkL');
  await page.waitForTimeout(260);
  const dBlink = await page.evaluate(() => {
    const c = window.__canon; let lash = null, brow = null;
    c.scene.traverse((o) => {
      if (o.isMesh && o.name === 'MHR_Donor_lash_l' && o.morphTargetDictionary) lash = o.morphTargetInfluences[o.morphTargetDictionary.eyesClosed_L];
      if (o.isMesh && o.name === 'MHR_Donor_brow_l' && o.morphTargetDictionary) brow = o.morphTargetInfluences[o.morphTargetDictionary.eyesClosed_L];
    });
    return {lash, brow, weights: c.rig.face.weights.eyesClosed_L};
  });
  report.blink = dBlink;
  report.checks.blinkDrivesLashMorph = near(dBlink.weights, 0.85, 1e-6) && near(dBlink.lash, 0.85, 1e-6) && dBlink.brow !== null;
  await setCamera('eye'); await shot('eye_blink_left_web', 'blinkL preset: native eyesClosed_L lids + lash_l morph target follows (0.85)');

  // 6) brow raise
  await page.selectOption('#cl-face', 'browRaise');
  await page.waitForTimeout(260);
  const dBrow = await page.evaluate(() => {
    const c = window.__canon; let brow = null;
    c.scene.traverse((o) => { if (o.isMesh && o.name === 'MHR_Donor_brow_l' && o.morphTargetDictionary) brow = o.morphTargetInfluences[o.morphTargetDictionary.innerBrowRaiser_L]; });
    return {browInfluence: brow, weight: c.rig.face.weights.innerBrowRaiser_L};
  });
  report.brow = dBrow;
  report.checks.browRaiseDrivesBrowMorph = near(dBrow.weight, 0.85 * 0.7, 1e-6) && near(dBrow.browInfluence, 0.85 * 0.7, 1e-6);
  await setCamera('brow'); await shot('brow_raise_web', 'browRaise preset: brows lift with forehead skin (copied root deltas, 0.595)');

  // 7) smile full face
  await page.selectOption('#cl-face', 'smile');
  await page.waitForTimeout(260);
  await setCamera('face'); await shot('face_smile_web', 'smile preset on the donor GLB: native lips/cheeks, eyes, lashes, brows');

  // 8) surprise (jaw + brows + lids)
  await page.selectOption('#cl-face', 'surprise');
  await page.waitForTimeout(260);
  const dSurp = await page.evaluate(() => window.__canon.donorState());
  report.surprise = dSurp.report;
  report.checks.surpriseJawCoupled = near(dSurp.report.jawDeg, 0.85 * 0.55 * 15.8444, 0.05);
  await setCamera('face'); await shot('face_surprise_web', 'surprise preset: jawDrop 0.55*0.85 = 0.4675 -> c_jaw 7.40 deg, brows raised, upper lids raised');
} catch (e) {
  errors.push('QA: ' + String(e?.stack || e));
  try { await page.screenshot({path: resolve(plates, '_canon_face_error.png')}); } catch {}
}

report.errors = errors;
report.consoleErrors = consoleErrors;
report.ok = errors.length === 0 && consoleErrors.length === 0 && Object.values(report.checks).every(Boolean);
report.finished = new Date().toISOString();
writeFileSync(resolve(reports, 'canon_face_qa.json'), JSON.stringify(report, null, 2));
console.log('CHECKS', JSON.stringify(report.checks, null, 1));
console.log('ERRORS', errors.length, 'CONSOLE', consoleErrors.length, 'OK', report.ok);
await browser.close();
if (!report.ok) process.exitCode = 1;
