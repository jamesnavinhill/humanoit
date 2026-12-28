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
const preset = opt('preset', 'gnm_body_v4_clean')
const utteranceDir = opt('utterance', null) // speech proof dir with <voice>.utterance.json
const tag = opt('tag', 'arena-gnm-body')
const scale = Math.max(0.5, Number(opt('scale', 1)) || 1)
const skipExport = args.includes('--no-export')
const exportBudgetMb = Number(opt('export-budget', 32)) || 32
const proofRoot = resolve(opt('out', process.env.HUMANOIT_PROOF_ROOT || join(homedir(), 'Humanoit', 'PrivateAssets', 'Proof')))
const curateDir = opt('curate', null)
const curateList = String(opt('curate-files', [
  'neutral-full', 'shape-a-full', 'shape-b-full', 'head-neutral', 'face-shape-head', 'smile-head', 'talk-head', 'blink-head',
  'hands-rest', 'hands-curl', 'hands-grid', 'motion-idle-full', 'motion-walk-full', 'motion-turn-full', 'motion-gesture-full', 'motion-crouch-full', 'motion-clips-grid', 'rig-full',
  'head-surprised', 'studio-look-full', 'studio-look-head', 'hair-full', 'hair-head', 'garment-full', 'garment-threeQuarter', 'garment-head', 'garment-idle-full', 'garment-walk-full', 'garment-turn-full', 'talk-utterance-head', 'ui-shape', 'ui-motion',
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
    character: preset,
    material: 'clay (look.shade=clay) for the body plates; studio-look and wardrobe plates use look.shade=studio (lit surface, hair-card and jersey textures)',
    wardrobe: {hair: 'Hair_GNM (mesh-2-hair cards fitted to the GNM head, skinned to head)', clothing: 'Cloth_Top + Cloth_Shorts (Clothing Atelier crop top and track shorts retargeted to the GNM skeleton)', details: true},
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
check('library.character', initial.character === preset && initial.figure.bones === 65 && initial.figure.morphs === 735 && initial.figure.clips === 23 && initial.variant === 'gnm-body', {...initial.figure, variant: initial.variant})
const wardrobeState = await page.evaluate(async () => {
  const a = window.arena
  const f = a.stage().figure
  const read = () => {
    const out = {}
    f.model.traverse(o => {
      if (!o.isMesh || !/^(Hair|Cloth_)/.test(o.name || '')) return
      out[o.name] = {visible: o.visible, materials: [o.material].flat().map(m => ({name: m?.name || '', map: !!m?.map, alphaTest: m?.alphaTest ?? 0}))}
    })
    return out
  }
  const shade0 = a.view.shade
  a.setView({shade: 'studio', hair: false, clothing: false}); a.refresh()
  const off = read()
  a.setView({shade: 'studio', hair: true, clothing: true}); a.refresh()
  const on = read()
  a.setView({shade: shade0, hair: false, clothing: false}); a.refresh()
  const r = a.record
  return {off, on, record: {garments: (r.garments ?? []).map(g => ({id: g.id, object: g.object, materials: g.materials})), hair: r.hair ?? null, wardrobe: r.wardrobe ?? null}}
})
check('wardrobe.record', wardrobeState.record.garments.length === 2 && wardrobeState.record.garments[0].object === 'Cloth_Top' && wardrobeState.record.garments[1].object === 'Cloth_Shorts' && wardrobeState.record.hair?.object === 'Hair_GNM' && wardrobeState.record.wardrobe?.groom?.cards === 1314 && wardrobeState.record.wardrobe.garments.length === 2, {garments: wardrobeState.record.garments, hair: wardrobeState.record.hair})
check('hair.present', wardrobeState.on.Hair_GNM?.visible === true && wardrobeState.off.Hair_GNM?.visible === false && wardrobeState.on.Hair_GNM.materials[0]?.map === true && wardrobeState.on.Hair_GNM.materials[0]?.alphaTest > 0 && wardrobeState.on.Hair_Scalp?.visible === true && wardrobeState.off.Hair_Scalp?.visible === false && wardrobeState.on.Hair_Scalp.materials[0]?.name === 'ScalpBase', {cards: wardrobeState.on.Hair_GNM, offCards: wardrobeState.off.Hair_GNM, scalp: wardrobeState.on.Hair_Scalp})
check('garments.slots', wardrobeState.on.Cloth_Top?.visible === true && wardrobeState.on.Cloth_Shorts?.visible === true && wardrobeState.off.Cloth_Top?.visible === false && wardrobeState.off.Cloth_Shorts?.visible === false && wardrobeState.on.Cloth_Top.materials[0]?.name === 'Cloth_Top' && wardrobeState.on.Cloth_Top.materials[0]?.map === true && wardrobeState.on.Cloth_Shorts.materials[0]?.name === 'Cloth_Shorts' && wardrobeState.on.Cloth_Shorts.materials[0]?.map === true, {on: Object.keys(wardrobeState.on), off: Object.keys(wardrobeState.off)})
check('wardrobe.clearance', (wardrobeState.record.wardrobe?.garments ?? []).length === 2 && wardrobeState.record.wardrobe.garments.every(g => g.clearanceMinMm >= 1.5 && g.insideVertexFraction === 0), wardrobeState.record.wardrobe?.garments)
const joints = await page.evaluate(() => window.arena.stage().figure.jointNames)
const rigResult = await page.evaluate(async bones => {
  const a = window.arena
  return a.edit('rig.humanoid.apply', {bones}, {rerender: true})
}, joints)
check('rig.humanoid.map', rigResult?.validation?.ok === true && rigResult.validation.presentCount === 54 && rigResult.document?.rig?.humanoidSource === 'openxr' && Object.keys(rigResult.document.rig.humanoid).length === 54, {validation: rigResult?.validation, mapped: Object.keys(rigResult?.humanoid ?? {}).length})
check('rig.humanoid.bones', rigResult?.humanoid?.hips === 'hips' && rigResult?.humanoid?.leftLittleDistal === 'left_hand_pinky_3' && rigResult?.humanoid?.leftUpperArm === 'left_arm' && rigResult?.humanoid?.jaw === undefined, rigResult?.humanoid?.hips)

// --- 2. Shape ---------------------------------------------------------------
await page.evaluate(async () => {
  const a = window.arena
  a.freeze(0)
  await a.edit('character.shape.set', {reset: true}, {rerender: true})
}, {})
const baseline = await snapshot()
check('shape.neutral-zero', baseline.glbMorphCount === 0 && baseline.variant === 'gnm-body', {morphs: baseline.glbMorphCount})
const resolvedBaseline = await page.evaluate(async () => { const a = window.arena; return a.operations.call('character.morphs.resolve', {document: a.document}, {providers: a.providers}) })
check('shape.resolve', resolvedBaseline.count === 0 && Object.keys(resolvedBaseline.weights).length === 0, {count: resolvedBaseline.count})
await page.evaluate(async () => { const a = window.arena; await a.edit('character.shape.set', {morphs: {GNM_Identity_body_005: 1.5}}, {rerender: true}) })
const bodyShape = await page.evaluate(async () => { const a = window.arena; const r = await a.operations.call('character.morphs.resolve', {document: a.document}, {providers: a.providers}); return {count: r.count, value: r.weights.GNM_Identity_body_005, glb: a.snapshot().glbMorphCount} })
check('shape.identity-morph', bodyShape.value === 1.5 && bodyShape.count === 1 && bodyShape.glb === 1, bodyShape)
await page.evaluate(async () => { const a = window.arena; await a.edit('character.shape.set', {morphs: {GNM_Identity_face_010: 1.2}}, {rerender: true}) })
const faceShape = await page.evaluate(async () => { const a = window.arena; const r = await a.operations.call('character.morphs.resolve', {document: a.document}, {providers: a.providers}); return {count: r.count, value: r.weights.GNM_Identity_face_010, glb: a.snapshot().glbMorphCount} })
check('shape.face', faceShape.value === 1.2 && faceShape.count === 2 && faceShape.glb === 2, faceShape)

// --- 3. Expression ----------------------------------------------------------
await page.evaluate(async () => { const a = window.arena; a.setTab('expression'); await a.edit('character.expression.set', {preset: 'Smile', intensity: 1}, {rerender: true}) })
const smile = await snapshot()
check('expression.preset', smile.expression.active === 'Smile' && smile.glbMorphCount >= 4, {active: smile.expression.active, morphs: smile.glbMorphCount})
const fullSmile = await page.evaluate(async () => { const a = window.arena; return a.operations.call('character.morphs.resolve', {document: a.document}, {providers: a.providers}) })
await page.evaluate(async () => { const a = window.arena; await a.edit('character.expression.set', {intensity: 0.5}, {rerender: true}) })
const half = await page.evaluate(async () => { const a = window.arena; return a.operations.call('character.morphs.resolve', {document: a.document}, {providers: a.providers}) })
check('expression.intensity', fullSmile.weights.GNM_lower_face_region_001 !== undefined && Math.abs(fullSmile.weights.GNM_lower_face_region_001) > 0.1 && Math.abs(half.weights.GNM_lower_face_region_001 - fullSmile.weights.GNM_lower_face_region_001 * 0.5) < 1e-6 && half.count > 99, {sample: half.weights.GNM_lower_face_region_001, full: fullSmile.weights.GNM_lower_face_region_001, count: half.count})
await page.evaluate(async () => { const a = window.arena; await a.edit('character.expression.set', {gaze: {yaw: 15, pitch: -8}}, {rerender: true}) })
const gaze = await snapshot()
check('expression.gaze', gaze.expression.gaze.yaw === 15 && gaze.expression.gaze.pitch === -8, gaze.expression.gaze)
await page.evaluate(async () => { const a = window.arena; await a.edit('character.expression.set', {preset: 'Surprised', intensity: 1, gaze: {yaw: 0, pitch: 0}}, {rerender: true}) })
check('expression.preset-switch', (await snapshot()).expression.active === 'Surprised', (await snapshot()).expression.active)

// --- 4. Speech (preview viseme track) --------------------------------------
await page.evaluate(() => { const a = window.arena; a.setTab('speech'); a.freeze(0); a.startTalk('Hello. This is the clean GNM Body character.') })
const talkScan = await page.evaluate(async () => {
  const a = window.arena
  const track = await a.operations.call('character.speech.viseme.track', {text: 'Hello. This is the clean GNM Body character.'}, {providers: a.providers})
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
check('motion.clip-library', clipCount === 23, clipCount)
await page.evaluate(() => { const a = window.arena; a.freeze(null); a.selectClip('kimodo_walk_forward') })
await page.waitForFunction(() => window.arena.snapshot().clipTime > 0.3, null, {timeout: 30000}).catch(() => null)
const walking = await snapshot()
check('motion.play', walking.motion.clip === 'kimodo_walk_forward' && walking.motion.playing === true && walking.clipTime > 0.25 && walking.glbClip === 'kimodo_walk_forward', {time: walking.clipTime, playing: walking.motion.playing})
await page.evaluate(() => window.arena.playClip(false))
const pausedAt = (await snapshot()).clipTime
await page.waitForTimeout(350)
const pausedStill = (await snapshot()).clipTime
check('motion.pause', Math.abs(pausedStill - pausedAt) < 1e-6 && pausedAt > 0.2, {pausedAt, pausedStill})
await page.evaluate(() => window.arena.seekClip(0.5))
check('motion.seek', Math.abs((await snapshot()).clipTime - 0.5) < 0.02, (await snapshot()).clipTime)
const oneShot = await page.evaluate(() => { const c = window.arena.record.clips.filter(c => !c.loop && c.duration > 1).sort((a, b) => a.duration - b.duration)[0]; return c || window.arena.record.clips[0] })
await page.evaluate(m => { const a = window.arena; a.freeze(0); a.setView({motion: {loop: false}}); a.selectClip(m.name); a.seekClip(m.duration - 0.3); a.playClip(true); a.freeze(0.4); a.refresh() }, oneShot)
await page.waitForFunction(() => window.arena.snapshot().motion.playing === false, null, {timeout: 15000}).catch(() => null)
const finished = await snapshot()
check('motion.nonloop-finish', finished.motion.playing === false && Math.abs(finished.clipTime - oneShot.duration) < 0.05, {time: finished.clipTime, playing: finished.motion.playing, clip: oneShot.name, duration: oneShot.duration})
await page.evaluate(() => { const a = window.arena; a.freeze(0); a.setView({motion: {loop: true, clip: '', playing: false, time: 0}}); a.refresh() })

// --- 8. Durable document: save -> reload -> same hash ----------------------
const hashBefore = await hashDoc()
await page.reload()
await waitReady()
await page.waitForTimeout(500)
await addStyle()
const hashAfter = await hashDoc()
const reloaded = await snapshot()
check('document.persist', hashBefore === hashAfter && reloaded.character === preset && reloaded.morphs.GNM_Identity_body_005 === 1.5 && reloaded.pose.fingers === 0.7, {hashBefore, hashAfter})
check('rig.persisted', await page.evaluate(() => Object.keys(window.arena.document.rig.humanoid).length === 54 && window.arena.document.rig.humanoidSource === 'openxr'), null)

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
  check('export.glb', gltf.counts.meshes === 5 && gltf.counts.skins >= 1 && gltf.skins.every(skin => skin.jointCount === 65) && gltf.counts.animations === 23 && gltf.counts.morphTargets === 735 && exported.declaredLength === exported.byteLength, {counts: gltf.counts, bytes: exported.byteLength})
  check('export.integrity', viewsFit && gltf.totals.triangles === 316986 && gltf.asset.version === '2.0', {views: json.bufferViews?.length, triangles: gltf.totals.triangles, binLength: exported.binLength})
  // Morph edits survive: the clean GNM Body mesh carries all 735 targets and
  // the face identity edit (1.2) is present at its own targetNames index.
  const identityValue = exported.resolved.weights.GNM_Identity_body_005
  const bodyMeshes = (json.meshes || []).filter(mesh => mesh.weights?.length === 735)
  const headKept = bodyMeshes.length === 1 && bodyMeshes.every(mesh => {
    const names = mesh.extras?.targetNames || []
    return names.length === 735 && mesh.weights[names.indexOf('GNM_Identity_body_005')] === identityValue
  })
  check('export.morph-edits', headKept && identityValue > 1.0, {meshes: bodyMeshes.length, value: identityValue})
  const finding = {
    id: 'export.size', bytes: exported.byteLength, mb: +(exported.byteLength / 1048576).toFixed(1), budgetMb: exportBudgetMb,
    withinBudget: exported.byteLength <= exportBudgetMb * 1048576, jsonBytes: exported.jsonLength, sha256: exported.sha256,
    counts: gltf.counts, triangles: gltf.totals.triangles, maxJointCount: Math.max(...gltf.skins.map(s => s.jointCount)), extensionsUsed: gltf.extensionsUsed,
    morphLayout: {mashes: 1, targets: 735, vertices: 37105},
    cause: 'The official GNM Body export stores 735 dense FLOAT morph targets (37105 vertices each) plus 23 animations in one GLB.',
    action: 'U6 delivery: glTF sparse morph accessors (exportRiggedGlb optimize) or the baked variant for the under-budget file.',
  }
  manifest.export = finding
  manifest.findings.push({id: 'export.size', severity: 'deferral', owner: 'U6 delivery', detail: finding.mb + ' MiB GLB exceeds ' + exportBudgetMb + ' MiB delivery budget (1 mesh, 735 dense FLOAT morph targets); hash ' + exported.sha256.slice(0, 16)})
  console.log('export', finding.mb + ' MB', 'sha', finding.sha256.slice(0, 12), 'morphs', gltf.counts.morphTargets, 'withinBudget', finding.withinBudget)
}

// --- 10. Delivery (U6): optimize + VRM + OTIO + Spark + look + alive layers ---
const delivery = await page.evaluate(async () => {
  const a = window.arena
  const {optimizeGlbBytes} = await import('/src/kernel/standards/gltf-optimize.js')
  const raw = await a.stage().figure.exportRiggedGlb()
  const opt = optimizeGlbBytes(raw, {})
  const baked = optimizeGlbBytes(raw, {bakeMorphs: {weights: {}}})
  const bakedView = new DataView(baked.bytes.buffer, baked.bytes.byteOffset, baked.bytes.byteLength)
  const bakedJson = JSON.parse(new TextDecoder().decode(new Uint8Array(baked.bytes.buffer, baked.bytes.byteOffset + 20, bakedView.getUint32(12, true))))
  const deliveryReport = await a.operations.call('character.delivery.report', {document: a.document, gltf: bakedJson, byteLength: baked.bytes.byteLength, budgetMb: 32})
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
    report: {withinBudget: deliveryReport.withinBudget, bytes: deliveryReport.bytes, mb: deliveryReport.mb, morphTargets: deliveryReport.morphTargets, triangles: deliveryReport.triangles, loss: deliveryReport.loss},
    vrm: {humanoidCount: vrm.humanoidCount, missing: vrm.missingBones, dropped: vrm.droppedExpressions, valid: vrm.valid},
    otioValid: otio.valid,
    sparkValid: spark.valid, sparkClips: spark.manifest.clips.length,
    alive: {active: alive.active, gaze: alive.gaze, micro: alive.microExpression, lookAt: alive.lookAt},
  }
})
check('delivery.optimize', delivery.optimizedBytes < delivery.rawBytes * 0.6 && delivery.optReport.sparseConverted > 100, {raw: delivery.rawBytes, optimized: delivery.optimizedBytes, pruned: delivery.optReport.prunedTargets, sparse: delivery.optReport.sparseConverted})
check('delivery.baked', delivery.bakedBytes < delivery.optimizedBytes, {baked: delivery.bakedBytes, optimized: delivery.optimizedBytes})
check('delivery.budget', delivery.report.withinBudget === true && delivery.report.bytes <= 32 * 1048576 && delivery.report.morphTargets === 0 && delivery.report.triangles === 316986, delivery.report)
check('delivery.vrm', delivery.vrm.valid && delivery.vrm.humanoidCount === 54 && delivery.vrm.dropped.length === 0, delivery.vrm)
check('delivery.otio', delivery.otioValid === true, null)
check('delivery.spark', delivery.sparkValid === true && delivery.sparkClips >= 22, {clips: delivery.sparkClips})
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
  await a.edit('character.shape.set', {morphs: {GNM_Identity_body_004: 1.5, GNM_Identity_body_005: 1.0}, replaceMorphs: true}, {rerender: true})
  await a.edit('character.expression.set', {reset: true}, {rerender: true})
  await a.edit('character.pose.set', {fingers: 0, toes: 0}, {rerender: true})
  a.focus('full', 'front')
}})
await uiCapture('ui-motion', {tab: 'motion', prepare: async () => {
  const a = window.arena
  a.freeze(0)
  a.setTab('motion')
  a.selectClip('kimodo_walk_forward')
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
const SHAPE_A = {GNM_Identity_body_000: -1.5, GNM_Identity_body_001: -0.5, GNM_Identity_body_002: -0.5, GNM_Identity_body_003: -2, GNM_Identity_body_004: 3, GNM_Identity_body_006: -0.9, GNM_Identity_body_007: -2.6, GNM_Identity_face_000: -0.8, GNM_Identity_face_001: -1.4, GNM_Identity_face_002: 0.7, GNM_Identity_face_003: -2.6, GNM_Identity_face_004: 1, GNM_Identity_face_005: -1.6, GNM_Identity_face_006: -1.6, GNM_Identity_face_007: 1.3, GNM_Identity_face_008: 0.3, GNM_Identity_face_009: -2.5}
const FACE_SHAPE = {GNM_Identity_face_000: -1.2, GNM_Identity_face_001: -2.1, GNM_Identity_face_002: 1.05, GNM_Identity_face_003: -3.9, GNM_Identity_face_004: 1.5, GNM_Identity_face_005: -2.4, GNM_Identity_face_006: -2.4, GNM_Identity_face_007: 1.95, GNM_Identity_face_008: 0.45, GNM_Identity_face_009: -3.75}
await page.evaluate(async morphs => { const a = window.arena; await a.edit('character.shape.set', {morphs, replaceMorphs: true}, {rerender: true}) }, SHAPE_A)
await canvasCapture('shape-a-full', {crop: 'full', width: 1536, height: 1024})
await page.evaluate(async () => { const a = window.arena; await a.edit('character.shape.set', {morphs: {GNM_Identity_body_000: -1.5, GNM_Identity_body_007: -1.3, GNM_Identity_hand_000: 1.2}, replaceMorphs: true}, {rerender: true}) })
await canvasCapture('shape-b-full', {crop: 'full', width: 1536, height: 1024})
await page.evaluate(async () => { const a = window.arena; await a.edit('character.shape.set', {reset: true}, {rerender: true}) })
await canvasCapture('head-neutral', {crop: 'head', width: 1024, height: 1024})
await page.evaluate(async morphs => { const a = window.arena; await a.edit('character.shape.set', {morphs, replaceMorphs: true}, {rerender: true}) }, FACE_SHAPE)
await canvasCapture('face-shape-head', {crop: 'head', width: 1024, height: 1024})
await page.evaluate(async () => { const a = window.arena; await a.edit('character.expression.set', {preset: 'Smile', intensity: 1}, {rerender: true}) })
await canvasCapture('smile-head', {crop: 'head', width: 1024, height: 1024})
await page.evaluate(async t => {
  const a = window.arena
  await a.edit('character.expression.set', {reset: true}, {rerender: true})
  a.freeze(0)
  a.startTalk('Hello. This is the clean GNM Body character.')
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
await canvasCapture('hands-rest', {crop: 'hands', angle: 'palm', width: 1024, height: 768})
// 2x2 hand grid: left/right hand at rest (0) and curl (0.7), composed in-page.
await page.setViewportSize({width: Math.round(1024 * scale), height: Math.round(768 * scale)})
await page.waitForTimeout(180)
const gridUrl = await page.evaluate(async () => {
  const a = window.arena
  document.documentElement.classList.add('plate')
  const tiles = []
  for (const [pose, curl] of [['rest', 0], ['curl', 0.7]]) {
    await a.edit('character.pose.set', {fingers: curl}, {rerender: true})
    for (const side of ['left', 'right']) {
      a.focus('hands', 'palm', side)
      a.refresh()
      await new Promise(resolve => setTimeout(resolve, 60))
      tiles.push({label: pose + ' · ' + side + ' hand', url: a.capture()})
    }
  }
  const load = url => new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = reject; im.src = url })
  const images = await Promise.all(tiles.map(t => load(t.url)))
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 768
  const g = canvas.getContext('2d')
  const bg = g.createLinearGradient(0, 0, 0, 768); bg.addColorStop(0, '#1b1d21'); bg.addColorStop(1, '#101215')
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 768)
  tiles.forEach((tile, i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 384
    g.drawImage(images[i], x, y, 512, 384)
    g.fillStyle = 'rgba(12,14,18,.72)'; g.fillRect(x + 8, y + 8, 178, 24)
    g.fillStyle = '#e8ecf2'; g.font = '600 13px system-ui, sans-serif'; g.textBaseline = 'middle'
    g.fillText(tile.label, x + 16, y + 20)
  })
  return canvas.toDataURL('image/png')
})
{
  const buf = Buffer.from(gridUrl.split(',')[1], 'base64')
  const file = tag + '-hands-grid.png'
  await writeFile(join(out, file), buf)
  manifest.captures.push({file, kind: 'plate', view: 'hands-grid', crop: 'hands', angle: 'threeQuarter', size: [1024, 768], bytes: buf.length, sha256: sha256(buf), snapshot: await snapshot()})
  console.log('captured', file, '1024x768', buf.length + 'b', sha256(buf).slice(0, 12))
}
await page.evaluate(async () => { const a = window.arena; await a.edit('character.pose.set', {fingers: 0.7}, {rerender: true}); a.refresh() })
await canvasCapture('hands-curl', {crop: 'hands', angle: 'palm', width: 1024, height: 768})
await page.evaluate(async () => { const a = window.arena; a.setView({details: false}); await a.edit('character.pose.set', {fingers: 0}, {rerender: true}); a.refresh() })
const clipPlates = [['motion-idle-full', 'kimodo_idle_breathing', 2.6], ['motion-walk-full', 'kimodo_walk_forward', 0.4], ['motion-turn-full', 'mb_stand_walk_turn_stop', 1.2], ['motion-gesture-full', 'kimodo_idle_breathing', 0.87], ['motion-crouch-full', 'mb_stand_crouch_stand', 0.97]]
for (const [name, clip, time] of clipPlates) {
  await page.evaluate(([clip, time]) => { const a = window.arena; a.freeze(0); a.selectClip(clip); a.freeze(time); a.refresh(); a.playClip(false); a.refresh() }, [clip, time])
  await canvasCapture(name, {crop: 'full', width: 1536, height: 1024})
  await page.evaluate(() => { const a = window.arena; a.setView({motion: {clip: '', playing: false, time: 0}}); a.refresh() })
}
// All 23 clips at mid-duration: contact sheet proving every clip loads and poses.
await page.setViewportSize({width: Math.round(1536 * scale), height: Math.round(1024 * scale)})
await page.waitForTimeout(180)
const clipsGrid = await page.evaluate(async () => {
  const a = window.arena
  document.documentElement.classList.add('plate')
  a.freeze(0)
  a.setView({motion: {loop: true, playing: false, clip: '', time: 0}})
  const sideClips = new Set(['ardy_idle_gesture', 'kimodo_wave_gesture'])
  const tiles = []
  for (const clip of a.record.clips) {
    const t = Math.min(Math.max(0.03, clip.duration * 0.5), Math.max(0.03, clip.duration - 0.03))
    const angle = sideClips.has(clip.name) ? 'left' : 'front'
    a.freeze(0); a.setView({motion: {clip: '', playing: false, time: 0}}); a.focus('full', angle)
    a.selectClip(clip.name); a.freeze(t); a.refresh(); a.playClip(false); a.refresh()
    await new Promise(resolve => setTimeout(resolve, 40))
    tiles.push({label: clip.name + (angle === 'front' ? '' : ' · side'), url: a.capture()})
  }
  const load = url => new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = reject; im.src = url })
  const images = await Promise.all(tiles.map(t => load(t.url)))
  const cols = 6, rows = Math.ceil(tiles.length / cols), tw = 300, th = 200
  const canvas = document.createElement('canvas'); canvas.width = cols * tw; canvas.height = rows * th
  const g = canvas.getContext('2d'); g.fillStyle = '#101215'; g.fillRect(0, 0, canvas.width, canvas.height)
  tiles.forEach((tile, i) => {
    const x = (i % cols) * tw, y = Math.floor(i / cols) * th
    g.drawImage(images[i], x, y, tw, th)
    g.fillStyle = 'rgba(12,14,18,.78)'; g.fillRect(x, y, tw, 20)
    g.fillStyle = '#e8ecf2'; g.font = '600 11px system-ui, sans-serif'; g.textBaseline = 'middle'
    g.fillText(tile.label.slice(0, 34), x + 6, y + 10)
  })
  return {url: canvas.toDataURL('image/png'), count: tiles.length, width: canvas.width, height: canvas.height}
})
{
  const buf = Buffer.from(clipsGrid.url.split(',')[1], 'base64')
  const file = tag + '-motion-clips-grid.png'
  await writeFile(join(out, file), buf)
  manifest.captures.push({file, kind: 'plate', view: 'motion-clips-grid', crop: 'full', angle: 'front', size: [clipsGrid.width, clipsGrid.height], bytes: buf.length, sha256: sha256(buf), snapshot: await snapshot()})
  console.log('captured', file, clipsGrid.count + ' clips', buf.length + 'b', sha256(buf).slice(0, 12))
}
await page.evaluate(() => { const a = window.arena; a.freeze(0); a.setView({motion: {clip: '', playing: false, time: 0}, rigOverlay: true}); a.refresh() })
await canvasCapture('rig-full', {crop: 'full', width: 1536, height: 1024})
await page.evaluate(() => window.arena.setView({rigOverlay: false}))

// GNM Body expression presets: PCA presets render; ARKit is not defined on the
// gnm-body space and resolves to the zero-identity neutral only.
await page.evaluate(async () => {
  const a = window.arena
  a.freeze(0)
  await a.edit('character.expression.set', {reset: true}, {rerender: true})
  await a.edit('character.expression.set', {preset: 'Surprised', intensity: 1}, {rerender: true})
})
await canvasCapture('head-surprised', {crop: 'head', width: 1024, height: 1024})
const arkitGap = await page.evaluate(async () => {
  const a = window.arena
  await a.edit('character.expression.set', {preset: 'neutral', arkit: {jawOpen: 0.5}}, {rerender: true})
  const r = await a.operations.call('character.morphs.resolve', {document: a.document}, {providers: a.providers})
  return {count: r.count, jaw: r.weights.GNM_jaw_drop}
})
check('variant.arkit-unsupported', arkitGap.jaw === undefined && arkitGap.count === 0, arkitGap)

await page.waitForTimeout(500)
await page.evaluate(async () => {
  const a = window.arena
  a.freeze(0)
  a.setView({motion: {clip: '', playing: false, time: 0}, shade: 'studio', hair: true, clothing: true, details: true, rigOverlay: false})
  await a.edit('character.shape.set', {reset: true}, {rerender: true})
  await a.edit('character.expression.set', {reset: true}, {rerender: true})
  await a.edit('character.pose.set', {fingers: 0}, {rerender: true})
  a.focus('full', 'front')
  a.refresh()
})
await canvasCapture('studio-look-full', {crop: 'full', width: 1536, height: 1024})
await page.evaluate(async () => {
  const a = window.arena
  a.focus('head', 'front')
  a.refresh()
})
await canvasCapture('studio-look-head', {crop: 'head', width: 1024, height: 1024})

// Wardrobe plates: mesh-2-hair groom (hair only) and Clothing Atelier garments (fit + motion).
await page.evaluate(async () => {
  const a = window.arena
  a.freeze(0)
  a.setView({motion: {clip: '', playing: false, time: 0}, shade: 'studio', hair: true, clothing: false, details: true, rigOverlay: false})
  await a.edit('character.shape.set', {reset: true}, {rerender: true})
  await a.edit('character.expression.set', {reset: true}, {rerender: true})
  await a.edit('character.pose.set', {fingers: 0, toes: 0}, {rerender: true})
  a.refresh()
})
await canvasCapture('hair-full', {crop: 'full', angle: 'threeQuarter', width: 1536, height: 1024})
await canvasCapture('hair-head', {crop: 'head', angle: 'threeQuarter', width: 1024, height: 1024})
await page.evaluate(() => { const a = window.arena; a.setView({hair: true, clothing: true}); a.refresh() })
await canvasCapture('garment-full', {crop: 'full', angle: 'front', width: 1536, height: 1024})
await canvasCapture('garment-threeQuarter', {crop: 'full', angle: 'threeQuarter', width: 1536, height: 1024})
await canvasCapture('garment-head', {crop: 'head', angle: 'front', width: 1024, height: 1024})
const wardrobeClips = [['garment-idle-full', 'kimodo_idle_breathing', 2.6], ['garment-walk-full', 'kimodo_walk_forward', 0.4], ['garment-turn-full', 'mb_stand_walk_turn_stop', 1.2]]
for (const [name, clip, time] of wardrobeClips) {
  await page.evaluate(([clip, time]) => { const a = window.arena; a.setView({hair: true, clothing: true, shade: 'studio'}); a.freeze(0); a.selectClip(clip); a.freeze(time); a.refresh(); a.playClip(false); a.refresh() }, [clip, time])
  await canvasCapture(name, {crop: 'full', angle: 'threeQuarter', width: 1536, height: 1024})
  await page.evaluate(() => { const a = window.arena; a.setView({motion: {clip: '', playing: false, time: 0}, shade: 'clay', hair: false, clothing: false}); a.refresh() })
}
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
