#!/usr/bin/env node
// Character Lab arena proof (U3): drives the arena through every control layer
// (shape -> expression -> speech -> alive -> hands -> motion), verifies the
// kernel operations and captures fixed-rig clay plates + UI screenshots.
//
// Usage:
//   node scripts/qa/arena.mjs --preset base_female_1k_gnmbody --tag arena-u3-liminara
// Options:
//   --out <dir>            proof root (default ~/Humanoit/PrivateAssets/Proof)
//   --url <origin>         dev server origin (default http://127.0.0.1:5848/)
//   --head-preset <id>     GNM head-variant character (default base_female_1k_gnm)
//   --scale <n>            plate resolution multiplier (2 for 2k hero plates)
//   --curate <dir>         copy the curated subset + manifest to <dir>
//   --curate-files a,b,c   capture views to curate (default: the 1k set)
//   --no-export            skip the GLB export inspection (used for 2k runs)
//   --export-budget <mb>   delivery budget compared against the export size
// Default output: ~/Humanoit/PrivateAssets/Proof/<tag>/<date>/
import {mkdir, writeFile, readFile, copyFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {homedir} from 'node:os'
import {join, resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright-core'
import {inspectGltf} from '../../src/kernel/standards/gltf.js'

const args = process.argv.slice(2)
const opt = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 ? (args[i + 1] ?? true) : fallback }
const base = (opt('url', 'http://127.0.0.1:5848/')).replace(/\/?$/, '/')
const preset = opt('preset', 'base_female_1k_gnm')
const altPreset = opt('alt-preset', opt('head-preset', 'base_female_1k_gnmbody'))
const utteranceDir = opt('utterance', null) // speech proof dir with <voice>.utterance.json
const tag = opt('tag', 'arena-u3-liminara')
const scale = Math.max(0.5, Number(opt('scale', 1)) || 1)
const skipExport = args.includes('--no-export')
const exportBudgetMb = Number(opt('export-budget', 32)) || 32
const proofRoot = resolve(opt('out', process.env.HUMANOIT_PROOF_ROOT || join(homedir(), 'Humanoit', 'PrivateAssets', 'Proof')))
const curateDir = opt('curate', null)
const curateList = String(opt('curate-files', [
  'neutral-full', 'athletic-full', 'curvy-full', 'face-shape-head', 'smile-head', 'talk-head', 'blink-head',
  'hands-rest', 'hands-curl', 'motion-idle-full', 'motion-walk-full', 'motion-jog-full', 'motion-wave-full', 'rig-full',
  'head-arkit', 'head-vrm-happy', 'gnmbody-full', 'studio-hair-full', 'studio-head', 'talk-utterance-head', 'ui-shape', 'ui-motion',
].join(','))).split(',').filter(Boolean)
const date = new Date().toISOString().slice(0, 10)
const out = join(proofRoot, tag, date)
await mkdir(out, {recursive: true})
const sha256 = buf => createHash('sha256').update(buf).digest('hex')
const git = dir => { try { return execFileSync('git', ['rev-parse', 'HEAD'], {cwd: dir, encoding: 'utf8'}).trim() } catch { return null } }

const status = await fetch(base + 'api/humanoit/glb/status', {cache: 'no-store'}).then(r => r.ok ? r.json() : null).catch(() => null)
if (!status?.characters?.some(item => item.id === preset)) throw new Error('Local GLB library does not contain ' + preset + ' (start npm run dev:backend)')

const browser = await chromium.launch({channel: 'chrome', headless: true})
const page = await browser.newPage({viewport: {width: 1440, height: 900}, reducedMotion: 'reduce', deviceScaleFactor: 1})
page.setDefaultTimeout(120000)
const errors = []
page.on('pageerror', e => errors.push('pageerror: ' + e.message))
page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push('console: ' + m.text().slice(0, 240)) })

const checks = []
const check = (id, ok, detail) => { checks.push({id, ok: !!ok, detail}); if (!ok) console.log('CHECK FAILED', id, JSON.stringify(detail)) }
const waitReady = () => page.waitForFunction(() => document.documentElement.dataset.ready === 'true' && window.arena && window.arena.ready, null, {timeout: 180000})

await page.goto(base + 'arena.html?qa=1&preset=' + encodeURIComponent(preset))
await page.evaluate(() => localStorage.clear())
await page.reload()
await waitReady()
await page.waitForTimeout(600)

const manifest = {
  schema: 'humanoit.arena-proof/1', tag, date, createdAt: new Date().toISOString(), base, proofRoot: out,
  tool: {
    node: process.version, humanoit: git(process.cwd()),
    playwright: JSON.parse(await readFile(new URL('../../node_modules/playwright-core/package.json', import.meta.url), 'utf8')).version,
  },
  study: {
    character: preset, altVariantCharacter: altPreset,
    material: 'clay (untextured studio clay material, look.shade=clay)',
    wardrobe: {hair: false, clothing: false, details: false},
    layers: ['shape', 'expression', 'speech', 'alive', 'hands', 'motion'],
    scale,
    cameras: {full: [1536, 1024].map(v => Math.round(v * scale)), head: [1024, 1024].map(v => Math.round(v * scale)), hands: [1024, 768].map(v => Math.round(v * scale))},
  },
  checks, findings: [], captures: [], errors,
}

const addStyle = () => page.addStyleTag({content: 'html.plate .arena-top,html.plate .arena-foot,html.plate .arena-rail{display:none!important}html.plate #arena{grid-template-columns:1fr!important;grid-template-rows:1fr!important}html.plate .arena-stage{width:100vw!important;height:100vh!important}'})
await addStyle()

async function snapshot() { return page.evaluate(() => window.arena.snapshot()) }
async function hashDoc() { return page.evaluate(async () => { const a = window.arena; const r = await a.operations.call('document.hash', {document: a.document}, {providers: a.providers}); return r.hash }) }

// --- 1. Library + rig humanoid map -----------------------------------------
const initial = await snapshot()
check('library.character', initial.character === preset && initial.figure.bones === 188 && initial.figure.morphs === 390 && initial.figure.clips === 27 && initial.variant === 'gnm-head', {...initial.figure, variant: initial.variant})
const joints = await page.evaluate(() => window.arena.stage().figure.jointNames)
const rigResult = await page.evaluate(async bones => {
  const a = window.arena
  return a.edit('rig.humanoid.apply', {bones}, {rerender: true})
}, joints)
check('rig.humanoid.map', rigResult?.validation?.ok === true && rigResult.validation.presentCount === 55 && rigResult.document?.rig?.humanoidSource === 'liminara' && Object.keys(rigResult.document.rig.humanoid).length === 55, {validation: rigResult?.validation, mapped: Object.keys(rigResult?.humanoid ?? {}).length})
check('rig.humanoid.bones', rigResult?.humanoid?.hips === 'hip_03' && rigResult?.humanoid?.leftLittleDistal === 'lPinky3_065' && rigResult?.humanoid?.jaw === 'lowerJaw_093', rigResult?.humanoid?.hips)

// --- 2. Shape ---------------------------------------------------------------
await page.evaluate(async () => {
  const a = window.arena
  a.freeze(0)
  await a.edit('character.shape.set', {proportions: {height: 0.3, shoulders: 0.45, chestWidth: 0.35, waistWidth: -0.2, hipsWidth: 0.1, bust: 0.15, glutes: 0.1, thighs: 0.2, calves: 0.2, armVolume: 0.25, deltoid: 0.35, abdomen: 0.25, shinDefinition: 0.25}, replaceProportions: true}, {rerender: true})
}, {})
const athletic = await snapshot()
check('shape.proportions', athletic.proportions.height === 0.3 && athletic.glbMorphCount > 10, {morphs: athletic.glbMorphCount, proportions: Object.keys(athletic.proportions).length})
const resolvedAthletic = await page.evaluate(async () => { const a = window.arena; return a.operations.call('character.morphs.resolve', {document: a.document}, {providers: a.providers}) })
check('shape.resolve', resolvedAthletic.weights.Body_height === 0.3 && resolvedAthletic.count > 10 && Object.keys(resolvedAthletic.weights).some(name => name.startsWith('BodyX_')), {count: resolvedAthletic.count})
await page.evaluate(async () => {
  const a = window.arena
  await a.edit('character.shape.set', {proportions: {height: -0.15, shoulders: -0.15, waistWidth: -0.2, hipsWidth: 0.5, hipsDepth: 0.35, bust: 0.55, glutes: 0.55, thighs: 0.45, calves: 0.1, armVolume: 0.05, abdomen: -0.1, taper: 0.2}, replaceProportions: true}, {rerender: true})
})
const curvy = await snapshot()
check('shape.preset-change', curvy.proportions.hipsWidth === 0.5 && curvy.proportions.shoulders === -0.15 && curvy.glbMorphCount > 10, {morphs: curvy.glbMorphCount})
await page.evaluate(async () => {
  const a = window.arena
  await a.edit('character.shape.set', {proportions: {jawWidth: 0.8, cheekVolume: 0.5, noseWidth: -0.4}}, {rerender: true})
})
const faceShape = await page.evaluate(async () => {
  const a = window.arena
  const r = await a.operations.call('character.morphs.resolve', {document: a.document}, {providers: a.providers})
  return {count: r.count, identity: Object.keys(r.weights).filter(name => name.startsWith('GNM_Identity_head_')).length, glb: a.snapshot().glbMorphCount}
})
check('shape.face', faceShape.identity > 10 && faceShape.glb > 10, faceShape)
// Identity morph raw control
await page.evaluate(async () => { const a = window.arena; await a.edit('character.shape.set', {morphs: {GNM_Identity_head_000: 1.5}}, {rerender: true}) })
check('shape.identity-morph', (await snapshot()).morphs.GNM_Identity_head_000 === 1.5, (await snapshot()).morphs)

// --- 3. Expression ----------------------------------------------------------
await page.evaluate(async () => { const a = window.arena; a.setTab('expression'); await a.edit('character.expression.set', {preset: 'Smile', intensity: 1}, {rerender: true}) })
const smile = await snapshot()
check('expression.preset', smile.expression.active === 'Smile' && smile.glbMorphCount >= 4, {active: smile.expression.active, morphs: smile.glbMorphCount})
await page.evaluate(async () => { const a = window.arena; await a.edit('character.expression.set', {intensity: 0.5}, {rerender: true}) })
const half = await page.evaluate(async () => { const a = window.arena; return a.operations.call('character.morphs.resolve', {document: a.document}, {providers: a.providers}) })
check('expression.intensity', half.weights.GNM_lip_corner_puller_l !== undefined && Math.abs(half.weights.GNM_lip_corner_puller_l - 0.8 * 0.5) < 1e-6 && Math.abs(half.weights.GNM_cheek_raiser_l - 0.45 * 0.5) < 1e-6, {sample: half.weights.GNM_lip_corner_puller_l, cheek: half.weights.GNM_cheek_raiser_l})
await page.evaluate(async () => { const a = window.arena; await a.edit('character.expression.set', {gaze: {yaw: 15, pitch: -8}}, {rerender: true}) })
const gaze = await snapshot()
check('expression.gaze', gaze.expression.gaze.yaw === 15 && gaze.expression.gaze.pitch === -8, gaze.expression.gaze)
await page.evaluate(async () => { const a = window.arena; await a.edit('character.expression.set', {preset: 'Surprised', intensity: 1, gaze: {yaw: 0, pitch: 0}}, {rerender: true}) })
check('expression.preset-switch', (await snapshot()).expression.active === 'Surprised', (await snapshot()).expression.active)

// --- 4. Speech (preview viseme track) --------------------------------------
await page.evaluate(() => { const a = window.arena; a.setTab('speech'); a.freeze(0); a.startTalk('Hello. I am Liminara.') })
const talkScan = await page.evaluate(async () => {
  const a = window.arena
  const track = await a.operations.call('character.speech.viseme.track', {text: 'Hello. I am Liminara.'}, {providers: a.providers})
  const frames = track.frames.filter(frame => frame.viseme !== 'sil')
  const vowel = frames.find(frame => ['aa', 'E', 'I', 'O', 'U'].includes(frame.viseme)) || frames[0]
  return {duration: track.duration, frames: track.frames.length, sampleT: vowel.t, viseme: vowel.viseme}
})
await page.evaluate(async () => { const a = window.arena; await a.edit('character.expression.set', {reset: true}, {rerender: true}) })
await page.evaluate(t => { const a = window.arena; a.freeze(t); a.refresh() }, talkScan.sampleT)
await page.waitForTimeout(150)
const talk = await snapshot()
check('speech.visemes', talk.talk.on === true && talk.talkState?.top === talkScan.viseme && talk.talkState.top !== 'sil' && talk.glbMorphCount > 0, {top: talk.talkState?.top, morphs: talk.glbMorphCount, duration: talk.talkState?.duration})
check('speech.duration', talk.talkState.duration > 1.5 && talkScan.frames > 20, {duration: talk.talkState.duration, frames: talkScan.frames})

// --- 5. Alive ---------------------------------------------------------------
await page.evaluate(() => { const a = window.arena; a.stopTalk(); a.setTab('alive'); a.freeze(0); a.refresh() })
const blinkScan = await page.evaluate(async () => {
  const a = window.arena
  let best = {t: 0, value: 0}
  for (let t = 0; t < 8; t += 0.02) {
    const frame = await a.operations.call('character.alive.frame', {document: a.document, time: t}, {providers: a.providers})
    if (frame.blinkL > best.value) best = {t, value: frame.blinkL, frame}
  }
  return best
})
await page.evaluate(t => { const a = window.arena; a.freeze(t); a.refresh() }, blinkScan.t)
const blinkSnap = await snapshot()
const blinkMorphs = await page.evaluate(async t => {
  const a = window.arena
  const at = await a.operations.call('character.morphs.resolve', {document: a.document, aliveTime: t}, {providers: a.providers})
  const docOff = structuredClone(a.document)
  docOff.alive.layers.blink.enabled = false
  const off = await a.operations.call('character.morphs.resolve', {document: docOff, aliveTime: t}, {providers: a.providers})
  return {withBlink: at.count, withoutBlink: off.count, breath: at.alive?.breath, sway: at.alive?.sway}
}, blinkScan.t)
check('alive.blink', blinkScan.value > 0.9 && blinkSnap.glbAlive != null && blinkMorphs.withBlink > blinkMorphs.withoutBlink, {peak: blinkScan.value, t: blinkScan.t, morphs: blinkMorphs})
check('alive.breath-sway', typeof blinkMorphs.breath === 'number' && Math.abs(blinkMorphs.breath) > 0.01 && Math.abs(blinkMorphs.sway.yaw) > 0.01, {breath: blinkMorphs.breath, sway: blinkMorphs.sway})
const aliveOff = await page.evaluate(async () => {
  const a = window.arena
  await a.edit('character.alive.set', {layers: {blink: {enabled: false}}}, {rerender: true})
  const frame = await a.operations.call('character.alive.frame', {document: a.document, time: 2.5}, {providers: a.providers})
  await a.edit('character.alive.set', {layers: {blink: {enabled: true}}}, {rerender: true})
  return frame
})
check('alive.toggle', aliveOff.blinkL === 0 && aliveOff.active.blink === false, aliveOff.active)

// --- 6. Hands ---------------------------------------------------------------
await page.evaluate(async () => { const a = window.arena; a.setTab('hands'); await a.edit('character.pose.set', {fingers: 0.7}, {rerender: true}) })
const hands = await snapshot()
check('hands.fingers', hands.pose.fingers === 0.7 && hands.glbMorphCount > 0, hands.pose)

// --- 7. Motion --------------------------------------------------------------
await page.evaluate(() => { const a = window.arena; a.freeze(null); a.setTab('motion') })
const clipCount = await page.evaluate(() => window.arena.record.clips.length)
check('motion.clip-library', clipCount === 27, clipCount)
await page.evaluate(() => { const a = window.arena; a.freeze(null); a.selectClip('Walk') })
await page.waitForTimeout(600)
const walking = await snapshot()
check('motion.play', walking.motion.clip === 'Walk' && walking.motion.playing === true && walking.clipTime > 0.25 && walking.glbClip === 'Walk', {time: walking.clipTime, playing: walking.motion.playing})
await page.evaluate(() => window.arena.playClip(false))
const pausedAt = (await snapshot()).clipTime
await page.waitForTimeout(350)
const pausedStill = (await snapshot()).clipTime
check('motion.pause', Math.abs(pausedStill - pausedAt) < 1e-6 && pausedAt > 0.2, {pausedAt, pausedStill})
await page.evaluate(() => window.arena.seekClip(0.5))
check('motion.seek', Math.abs((await snapshot()).clipTime - 0.5) < 0.02, (await snapshot()).clipTime)
await page.evaluate(() => { const a = window.arena; a.freeze(0); a.setView({motion: {loop: false}}); a.selectClip('Wave'); a.seekClip(2.7); a.playClip(true); a.freeze(0.4); a.refresh() })
await page.waitForTimeout(150)
const finished = await snapshot()
check('motion.nonloop-finish', finished.motion.playing === false && Math.abs(finished.clipTime - 2.958) < 0.05, {time: finished.clipTime, playing: finished.motion.playing})
await page.evaluate(() => { const a = window.arena; a.freeze(0); a.setView({motion: {loop: true, clip: '', playing: false, time: 0}}); a.refresh() })

// --- 8. Durable document: save -> reload -> same hash ----------------------
const hashBefore = await hashDoc()
await page.reload()
await waitReady()
await page.waitForTimeout(500)
const hashAfter = await hashDoc()
const reloaded = await snapshot()
check('document.persist', hashBefore === hashAfter && reloaded.character === preset && reloaded.proportions.height === -0.15 && reloaded.pose.fingers === 0.7, {hashBefore, hashAfter})
check('rig.persisted', await page.evaluate(() => Object.keys(window.arena.document.rig.humanoid).length === 55 && window.arena.document.rig.humanoidSource === 'liminara'), null)

// --- 9. GLB export: morph edits + rig survive, inspected with kernel gltf --
if (!skipExport) {
  const exported = await page.evaluate(async () => {
    const a = window.arena
    const resolved = await a.operations.call('character.morphs.resolve', {document: a.document}, {providers: a.providers})
    const bytes = await a.stage().figure.exportRiggedGlb()
    const view = new DataView(bytes)
    const jsonLength = view.getUint32(12, true)
    const binHeader = 20 + jsonLength
    const binLength = binHeader + 8 <= bytes.byteLength ? view.getUint32(binHeader, true) : 0
    const jsonText = new TextDecoder().decode(new Uint8Array(bytes, 20, jsonLength))
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    return {
      byteLength: bytes.byteLength, declaredLength: view.getUint32(8, true), jsonLength, binLength,
      jsonText, sha256: Array.from(digest, b => b.toString(16).padStart(2, '0')).join(''),
      resolved: {weights: resolved.weights, count: resolved.count},
    }
  })
  const json = JSON.parse(exported.jsonText)
  const gltf = inspectGltf(json)
  const viewsFit = (json.bufferViews || []).every(bv => (bv.byteOffset ?? 0) + (bv.byteLength ?? 0) <= exported.binLength)
  check('export.glb', gltf.counts.meshes >= 23 && gltf.counts.skins >= 23 && gltf.skins.every(skin => skin.jointCount === 188) && gltf.counts.animations === 27 && gltf.counts.morphTargets === 390 && exported.declaredLength === exported.byteLength, {counts: gltf.counts, bytes: exported.byteLength})
  check('export.integrity', viewsFit && gltf.totals.triangles > 200000 && gltf.asset.version === '2.0', {views: json.bufferViews?.length, triangles: gltf.totals.triangles, binLength: exported.binLength})
  // Morph edits survive: the GNM Head mesh carries all 390 targets, the
  // attachment/hair/garment meshes carry the 48 Body_* targets; the identity
  // edit (1.5) is present at the mesh's own targetNames index.
  const identityValue = exported.resolved.weights.GNM_Identity_head_000
  const headMeshes = (json.meshes || []).filter(mesh => mesh.weights?.length === 390)
  const attachmentMeshes = (json.meshes || []).filter(mesh => mesh.weights?.length === 48)
  const headKept = headMeshes.length >= 1 && headMeshes.every(mesh => {
    const names = mesh.extras?.targetNames || []
    return names.length === 390 && mesh.weights[names.indexOf('GNM_Identity_head_000')] === identityValue
  })
  check('export.morph-edits', headKept && attachmentMeshes.length >= 1 && identityValue > 1.2, {head: headMeshes.length, attachments: attachmentMeshes.length, value: identityValue})
  const finding = {
    id: 'export.size', bytes: exported.byteLength, mb: +(exported.byteLength / 1048576).toFixed(1), budgetMb: exportBudgetMb,
    withinBudget: exported.byteLength <= exportBudgetMb * 1048576, jsonBytes: exported.jsonLength, sha256: exported.sha256,
    counts: gltf.counts, triangles: gltf.totals.triangles, maxJointCount: Math.max(...gltf.skins.map(s => s.jointCount)), extensionsUsed: gltf.extensionsUsed,
    morphLayout: {headMeshes: headMeshes.length, headTargets: 390, attachmentMeshes: attachmentMeshes.length, attachmentTargets: 48},
    cause: 'The GNM Head mesh carries all 390 morph targets and every other mesh carries 48 Body_* targets, every delta storing full vertex POSITION (and some NORMAL) arrays; plus embedded textures, 23 skins, 27 animations and 390 weights repeated per mesh.',
    action: 'U6 delivery: prune morph targets per mesh (only the targets each mesh needs), sparse accessors or bake option; add VRM 1.0 export (none in repo today).',
  }
  manifest.export = finding
  manifest.findings.push({id: 'export.size', severity: 'deferral', owner: 'U6 delivery', detail: finding.mb + ' MiB GLB exceeds ' + exportBudgetMb + ' MiB delivery budget (' + headMeshes.length + ' head mesh × 390 morph targets + ' + attachmentMeshes.length + ' × 48); hash ' + exported.sha256.slice(0, 16)})
  manifest.findings.push({id: 'export.vrm', severity: 'gap', owner: 'U6 delivery', detail: 'No VRM 1.0 exporter exists in the repo; three-vrm 3.6.1 is an importer only. Export is GLB-only at U3.'})
  console.log('export', finding.mb + ' MB', 'sha', finding.sha256.slice(0, 12), 'morphs', gltf.counts.morphTargets, 'withinBudget', finding.withinBudget)
}

// --- 10. Delivery (U6): optimize + VRM + OTIO + Spark + look + alive layers ---
const delivery = await page.evaluate(async () => {
  const a = window.arena
  const {optimizeGlbBytes} = await import('/src/kernel/standards/gltf-optimize.js')
  const raw = await a.stage().figure.exportRiggedGlb()
  const opt = optimizeGlbBytes(raw, {})
  const baked = optimizeGlbBytes(raw, {bakeMorphs: {weights: {GNM_Identity_head_000: 1.5}}})
  const view = new DataView(raw)
  const jsonLength = view.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 20, jsonLength)))
  const vrm = await a.operations.call('character.delivery.vrm', {document: a.document, gltf: json})
  const otio = await a.operations.call('character.delivery.otio', {document: a.document})
  const spark = await a.operations.call('character.delivery.spark', {document: a.document})
  const alive = await a.operations.call('character.alive.frame', {document: a.document, time: 1.5})
  return {
    rawBytes: raw.byteLength,
    optimizedBytes: opt.bytes.byteLength,
    bakedBytes: baked.bytes.byteLength,
    optReport: opt.report,
    vrm: {humanoidCount: vrm.humanoidCount, missing: vrm.missingBones, dropped: vrm.droppedExpressions, valid: vrm.valid},
    otioValid: otio.valid,
    sparkValid: spark.valid, sparkClips: spark.manifest.clips.length,
    alive: {active: alive.active, gaze: alive.gaze, micro: alive.microExpression, lookAt: alive.lookAt},
  }
})
check('delivery.optimize', delivery.optimizedBytes < delivery.rawBytes * 0.6 && delivery.optReport.prunedTargets > 1000, {raw: delivery.rawBytes, optimized: delivery.optimizedBytes, pruned: delivery.optReport.prunedTargets, sparse: delivery.optReport.sparseConverted})
check('delivery.baked', delivery.bakedBytes < delivery.optimizedBytes, {baked: delivery.bakedBytes, optimized: delivery.optimizedBytes})
check('delivery.vrm', delivery.vrm.valid && delivery.vrm.humanoidCount === 55 && delivery.vrm.dropped.length === 0, delivery.vrm)
check('delivery.otio', delivery.otioValid === true, null)
check('delivery.spark', delivery.sparkValid === true && delivery.sparkClips >= 26, {clips: delivery.sparkClips})
check('delivery.alive-layers', delivery.alive.active.saccade && delivery.alive.active.microExpression && delivery.alive.active.lookAt && delivery.alive.active.idle && Number.isFinite(delivery.alive.gaze.yaw), delivery.alive)
manifest.delivery = delivery

// ============================================================================
// Captures
// ============================================================================
async function canvasCapture(name, {crop, angle = 'front', width: rawWidth, height: rawHeight}) {
  const width = Math.round(rawWidth * scale), height = Math.round(rawHeight * scale)
  await page.evaluate(() => document.documentElement.classList.add('plate'))
  await page.setViewportSize({width, height})
  await page.waitForTimeout(180)
  await page.evaluate(([crop, angle]) => { const a = window.arena; a.focus(crop, angle); a.refresh() }, [crop, angle])
  await page.waitForTimeout(180)
  const dataUrl = await page.evaluate(() => window.arena.capture())
  const buf = Buffer.from(dataUrl.split(',')[1], 'base64')
  const file = tag + '-' + name + '.png'
  await writeFile(join(out, file), buf)
  const snap = await snapshot()
  manifest.captures.push({file, kind: 'plate', view: name, crop, angle, size: [width, height], bytes: buf.length, sha256: sha256(buf), snapshot: snap})
  console.log('captured', file, width + 'x' + height, buf.length + 'b', sha256(buf).slice(0, 12))
}
async function uiCapture(name, {tab, prepare}) {
  await page.evaluate(() => document.documentElement.classList.remove('plate'))
  await page.setViewportSize({width: 1440, height: 900})
  await page.waitForTimeout(150)
  if (prepare) await page.evaluate(prepare)
  await page.waitForTimeout(350)
  const buf = await page.screenshot()
  const file = tag + '-' + name + '.png'
  await writeFile(join(out, file), buf)
  manifest.captures.push({file, kind: 'ui', view: name, tab, size: [1440, 900], bytes: buf.length, sha256: sha256(buf), snapshot: await snapshot()})
  console.log('captured', file, 'ui', buf.length + 'b', sha256(buf).slice(0, 12))
}

// UI plates (clean arena chrome).
await uiCapture('ui-shape', {tab: 'shape', prepare: async () => {
  const a = window.arena
  a.freeze(0)
  a.setTab('shape')
  await a.edit('character.shape.set', {proportions: {height: 0.3, shoulders: 0.45, chestWidth: 0.35, waistWidth: -0.2, hipsWidth: 0.1, bust: 0.15, glutes: 0.1, thighs: 0.2, calves: 0.2, armVolume: 0.25, deltoid: 0.35, abdomen: 0.25, shinDefinition: 0.25}, replaceProportions: true, morphs: {}, replaceMorphs: true}, {rerender: true})
  await a.edit('character.expression.set', {reset: true}, {rerender: true})
  a.focus('full', 'front')
}})
await uiCapture('ui-motion', {tab: 'motion', prepare: async () => {
  const a = window.arena
  a.freeze(0)
  a.setTab('motion')
  a.selectClip('Walk')
  a.freeze(0.3)
  a.refresh()
  a.focus('full', 'threeQuarter')
}})

// Fixed-rig clay plates.
await page.evaluate(async () => {
  const a = window.arena
  a.freeze(0)
  a.setView({motion: {clip: '', playing: false, time: 0}})
  await a.edit('character.shape.set', {reset: true}, {rerender: true})
  await a.edit('character.expression.set', {reset: true}, {rerender: true})
  await a.edit('character.pose.set', {fingers: 0, toes: 0}, {rerender: true})
  a.refresh()
})
await canvasCapture('neutral-full', {crop: 'full', width: 1536, height: 1024})
await page.evaluate(async () => { const a = window.arena; await a.edit('character.shape.set', {proportions: {height: 0.3, shoulders: 0.45, chestWidth: 0.35, waistWidth: -0.2, hipsWidth: 0.1, bust: 0.15, glutes: 0.1, thighs: 0.2, calves: 0.2, armVolume: 0.25, deltoid: 0.35, abdomen: 0.25, shinDefinition: 0.25}, replaceProportions: true}, {rerender: true}) })
await canvasCapture('athletic-full', {crop: 'full', width: 1536, height: 1024})
await page.evaluate(async () => { const a = window.arena; await a.edit('character.shape.set', {proportions: {height: -0.15, shoulders: -0.15, waistWidth: -0.2, hipsWidth: 0.5, hipsDepth: 0.35, bust: 0.55, glutes: 0.55, thighs: 0.45, calves: 0.1, armVolume: 0.05, abdomen: -0.1, taper: 0.2}, replaceProportions: true}, {rerender: true}) })
await canvasCapture('curvy-full', {crop: 'full', width: 1536, height: 1024})
await page.evaluate(async () => { const a = window.arena; await a.edit('character.shape.set', {proportions: {jawWidth: 0.8, cheekVolume: 0.5, noseWidth: -0.4}}, {rerender: true}) })
await canvasCapture('face-shape-head', {crop: 'head', width: 1024, height: 1024})
await page.evaluate(async () => { const a = window.arena; await a.edit('character.expression.set', {preset: 'Smile', intensity: 1}, {rerender: true}) })
await canvasCapture('smile-head', {crop: 'head', width: 1024, height: 1024})
await page.evaluate(async t => {
  const a = window.arena
  await a.edit('character.expression.set', {reset: true}, {rerender: true})
  a.freeze(0)
  a.startTalk('Hello. I am Liminara.')
  a.freeze(t)
  a.refresh()
}, talkScan.sampleT)
await canvasCapture('talk-head', {crop: 'head', width: 1024, height: 1024})
await page.evaluate(t => {
  const a = window.arena
  a.stopTalk()
  a.freeze(t)
  a.refresh()
}, blinkScan.t)
await canvasCapture('blink-head', {crop: 'head', width: 1024, height: 1024})
await page.evaluate(async () => {
  const a = window.arena
  a.freeze(0)
  a.setView({motion: {clip: '', playing: false, time: 0}, details: true})
  await a.edit('character.shape.set', {reset: true}, {rerender: true})
  await a.edit('character.expression.set', {reset: true}, {rerender: true})
  await a.edit('character.pose.set', {fingers: 0}, {rerender: true})
  a.refresh()
})
await canvasCapture('hands-rest', {crop: 'hands', angle: 'threeQuarter', width: 1024, height: 768})
await page.evaluate(async () => { const a = window.arena; await a.edit('character.pose.set', {fingers: 0.7}, {rerender: true}); a.refresh() })
await canvasCapture('hands-curl', {crop: 'hands', angle: 'threeQuarter', width: 1024, height: 768})
await page.evaluate(async () => { const a = window.arena; a.setView({details: false}); await a.edit('character.pose.set', {fingers: 0}, {rerender: true}); a.refresh() })
const clipPlates = [['motion-idle-full', 'Idle', 1.0], ['motion-walk-full', 'Walk', 0.3], ['motion-jog-full', 'Jog', 0.2], ['motion-wave-full', 'Wave', 1.2]]
for (const [name, clip, time] of clipPlates) {
  await page.evaluate(([clip, time]) => { const a = window.arena; a.freeze(0); a.selectClip(clip); a.freeze(time); a.refresh(); a.playClip(false); a.refresh() }, [clip, time])
  await canvasCapture(name, {crop: 'full', width: 1536, height: 1024})
  await page.evaluate(() => { const a = window.arena; a.setView({motion: {clip: '', playing: false, time: 0}}); a.refresh() })
}
await page.evaluate(() => { const a = window.arena; a.freeze(0); a.setView({rigOverlay: true}); a.refresh() })
await canvasCapture('rig-full', {crop: 'full', width: 1536, height: 1024})
await page.evaluate(() => window.arena.setView({rigOverlay: false}))

// GNM Head expression hub on the primary: ARKit 52, tongue and VRM presets.
await page.evaluate(async () => {
  const a = window.arena
  a.freeze(0)
  await a.edit('character.expression.set', {preset: 'neutral', arkit: {jawOpen: 0.5, mouthSmileLeft: 0.7, mouthSmileRight: 0.7, browInnerUp: 0.4}}, {rerender: true})
})
const arkitResolved = await page.evaluate(async () => { const a = window.arena; return a.operations.call('character.morphs.resolve', {document: a.document}, {providers: a.providers}) })
check('variant.arkit', arkitResolved.weights.GNM_jaw_drop === 0.5 && arkitResolved.weights.GNM_lip_corner_puller_l === 0.7 && arkitResolved.weights.GNM_inner_brow_raiser_l === 0.4 && arkitResolved.count === 5, {count: arkitResolved.count, weights: arkitResolved.weights})
await canvasCapture('head-arkit', {crop: 'head', width: 1024, height: 1024})
await page.evaluate(async () => { const a = window.arena; await a.edit('character.expression.set', {preset: 'neutral', arkit: null, tongue: {out: 0.35}}, {rerender: true}) })
const tongueResolved = await page.evaluate(async () => { const a = window.arena; return a.operations.call('character.morphs.resolve', {document: a.document}, {providers: a.providers}) })
check('variant.tongue', tongueResolved.weights.GNM_tongue_out === 0.35, tongueResolved.weights)
await page.evaluate(async () => { const a = window.arena; await a.edit('character.expression.set', {preset: 'happy', arkit: null, tongue: null}, {rerender: true}) })
const happyResolved = await page.evaluate(async () => { const a = window.arena; return a.operations.call('character.morphs.resolve', {document: a.document}, {providers: a.providers}) })
check('variant.vrm-preset', happyResolved.weights.GNM_lip_corner_puller_l === 0.8 && happyResolved.weights.GNM_cheek_raiser_l === 0.45, happyResolved.weights)
await canvasCapture('head-vrm-happy', {crop: 'head', width: 1024, height: 1024})

// Second variant: GNM Body (783 targets; widget-default baseline, PCA expression,
// Liminara nails hidden because the GNM Body skin has no nail beds).
await page.evaluate(async id => { await window.arena.switchCharacter(id) }, altPreset)
await page.waitForFunction(id => window.arena && window.arena.ready && window.arena.snapshot().character === id, altPreset, {timeout: 180000})
await page.waitForTimeout(500)
const altSnap = await snapshot()
check('variant.gnmbody', altSnap.variant === 'gnm-body' && altSnap.figure.morphs === 783, {variant: altSnap.variant, morphs: altSnap.figure.morphs, character: altSnap.character})
const gnmbodyResolved = await page.evaluate(async () => {
  const a = window.arena
  await a.edit('character.shape.set', {reset: true}, {rerender: true})
  await a.edit('character.expression.set', {reset: true}, {rerender: true})
  return a.operations.call('character.morphs.resolve', {document: a.document}, {providers: a.providers})
})
check('variant.baseline', Math.abs(gnmbodyResolved.weights.GNM_Identity_hand_000 - 1.6) < 1e-6 && Math.abs(gnmbodyResolved.weights.GNM_Identity_skel_spine_1 - 0.002494) < 1e-6 && gnmbodyResolved.count === 99, {count: gnmbodyResolved.count, hand: gnmbodyResolved.weights.GNM_Identity_hand_000})
await page.evaluate(async () => {
  const a = window.arena
  a.freeze(0)
  await a.edit('character.expression.set', {preset: 'Smile', intensity: 1}, {rerender: true})
})
const gnmbodySmile = await page.evaluate(async () => { const a = window.arena; return a.operations.call('character.morphs.resolve', {document: a.document}, {providers: a.providers}) })
check('variant.pca-expression', gnmbodySmile.weights.GNM_lower_face_region_001 !== undefined && Math.abs(gnmbodySmile.weights.GNM_lower_face_001 ?? 0) < 1e-6 && gnmbodySmile.count > 99, {sample: gnmbodySmile.weights.GNM_lower_face_region_001, count: gnmbodySmile.count})
await page.evaluate(async () => {
  const a = window.arena
  await a.edit('character.expression.set', {reset: true}, {rerender: true})
  a.setView({details: true})
  a.focus('full', 'front')
  a.refresh()
})
await canvasCapture('gnmbody-full', {crop: 'full', width: 1536, height: 1024})

// Back to the primary: studio look with hair + detail attachments, and a real
// TTS+OpenFaceFX utterance when --utterance points at a speech proof dir.
await page.evaluate(async id => { await window.arena.switchCharacter(id) }, preset)
await page.waitForFunction(id => window.arena && window.arena.ready && window.arena.snapshot().character === id, preset, {timeout: 180000})
await page.waitForTimeout(500)
await page.evaluate(async () => {
  const a = window.arena
  a.freeze(0)
  a.setView({motion: {clip: '', playing: false, time: 0}, shade: 'studio', hair: true, details: true, rigOverlay: false})
  await a.edit('character.shape.set', {reset: true}, {rerender: true})
  await a.edit('character.expression.set', {preset: 'Smile', intensity: 1}, {rerender: true})
  a.focus('full', 'front')
  a.refresh()
})
await canvasCapture('studio-hair-full', {crop: 'full', width: 1536, height: 1024})
await page.evaluate(async () => {
  const a = window.arena
  a.focus('head', 'front')
  a.refresh()
})
await canvasCapture('studio-head', {crop: 'head', width: 1024, height: 1024})
if (utteranceDir) {
  const {readFile} = await import('node:fs/promises')
  const asset = JSON.parse(await readFile(join(utteranceDir, 'af_sarah.utterance.json'), 'utf8'))
  const talkInfo = await page.evaluate(async asset => {
    const a = window.arena
    a.freeze(1.0)
    const info = a.talkUtterance(asset)
    a.freeze(1.0 + Math.min(1.0, info.duration * 0.4))
    a.setView({talk: {on: true, text: asset.text, source: 'utterance', voice: asset.voice}})
    a.refresh()
    return {duration: info.duration, frames: info.frames, top: a.snapshot().talkState?.top, on: a.snapshot().talk?.on}
  }, asset)
  check('speech.utterance', talkInfo.duration > 1 && talkInfo.frames > 60 && talkInfo.top !== undefined, talkInfo)
  await canvasCapture('talk-utterance-head', {crop: 'head', width: 1024, height: 1024})
  await page.evaluate(() => { const a = window.arena; a.stopTalk(); a.setView({shade: 'clay', hair: false, details: false}); a.refresh() })
}

manifest.errors = errors
manifest.summary = {
  checks: checks.length, passed: checks.filter(item => item.ok).length, failed: checks.filter(item => !item.ok).length,
  captures: manifest.captures.length, findings: manifest.findings.length, errors: errors.length,
}
await writeFile(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2))
console.log('SUMMARY', JSON.stringify(manifest.summary))

if (curateDir) {
  await mkdir(curateDir, {recursive: true})
  const wanted = new Set(curateList)
  const curated = manifest.captures.filter(item => wanted.has(item.view))
  for (const item of curated) await copyFile(join(out, item.file), join(curateDir, item.file))
  const curatedManifest = {...manifest, captures: curated, curatedFrom: out, curatedList: [...wanted]}
  await writeFile(join(curateDir, 'manifest.json'), JSON.stringify(curatedManifest, null, 2))
  console.log('curated', curated.length, 'plates to', curateDir)
}
console.log('manifest', join(out, 'manifest.json'))
await browser.close()
if (manifest.summary.failed > 0) process.exitCode = 1
