#!/usr/bin/env node
// Recorded agent run (M10): a fresh character built end-to-end using only
// documented kernel operations (the same surface MCP/automation exposes),
// with inspect -> act -> capture -> verify at every step. Writes a proof
// manifest and plates to the proof root.
//
// Usage:
//   node scripts/qa/agent-run.mjs [--preset base_female_1k_gnm] [--tag agent-run]
import {mkdir, writeFile, readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {homedir} from 'node:os'
import {join, resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright-core'

const args = process.argv.slice(2)
const opt = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 ? (args[i + 1] ?? true) : fallback }
const preset = opt('preset', 'base_female_1k_gnm')
const tag = opt('tag', 'agent-run')
const date = new Date().toISOString().slice(0, 10)
const out = resolve(opt('out', join(homedir(), 'Humanoit', 'PrivateAssets', 'Proof', tag, date)))
await mkdir(out, {recursive: true})
const sha256 = buf => createHash('sha256').update(buf).digest('hex')
const git = dir => { try { return execFileSync('git', ['rev-parse', 'HEAD'], {cwd: dir, encoding: 'utf8'}).trim() } catch { return null } }

const browser = await chromium.launch({channel: 'chrome', headless: true})
const page = await browser.newPage({viewport: {width: 1440, height: 900}, deviceScaleFactor: 1})
page.setDefaultTimeout(180000)
const errors = []
page.on('pageerror', e => errors.push('pageerror: ' + e.message))
page.on('console', m => { if (m.type() === 'error' && !/favicon|Couldn't load texture/.test(m.text())) errors.push('console: ' + m.text().slice(0, 200)) })

const steps = []
const step = (name, ok, detail) => { steps.push({name, ok: !!ok, detail}); console.log(ok ? 'OK  ' : 'FAIL', name, JSON.stringify(detail ?? '')) }

await page.goto('http://127.0.0.1:5848/arena.html?qa=1&preset=' + encodeURIComponent(preset))
await page.evaluate(() => localStorage.clear())
await page.reload()
await page.waitForFunction(() => document.documentElement.dataset.ready === 'true' && window.arena && window.arena.ready, null, {timeout: 180000})
await page.waitForTimeout(500)

// 1. Inspect: document hash + providers + capabilities (read-only operations).
const inspected = await page.evaluate(async () => {
  const a = window.arena
  const hash = await a.operations.call('document.hash', {document: a.document}, {providers: a.providers})
  const providers = await a.operations.call('providers.list', {}, {providers: a.providers})
  return {hash: hash.hash, providers: providers.providers?.length ?? 0, character: a.snapshot().character, variant: a.variant}
})
step('inspect.document', /^[0-9a-f]{64}$/.test(inspected.hash) && inspected.character === preset, inspected)

// 2. Act: rig map + shape + expression + pose + alive through operations only.
await page.evaluate(async () => {
  const a = window.arena
  a.freeze(0)
  await a.edit('rig.humanoid.apply', {bones: a.stage().figure.jointNames}, {rerender: true})
  await a.edit('character.shape.set', {proportions: {height: 0.25, shoulders: 0.3, hipsWidth: 0.35, bust: 0.4, thighs: 0.3}, morphs: {GNM_Identity_head_000: 1.2}}, {rerender: true})
  await a.edit('character.expression.set', {preset: 'Smile', intensity: 1.1, gaze: {yaw: 8, pitch: -3}}, {rerender: true})
  await a.edit('character.pose.set', {fingers: 0.35, toes: 0.1}, {rerender: true})
  await a.edit('character.alive.set', {seed: 1234, layers: {saccade: {enabled: true}, speech: {enabled: true}}}, {rerender: true})
})
const shaped = await page.evaluate(() => window.arena.snapshot())
step('act.shape', shaped.proportions.height === 0.25 && shaped.expression.active === 'Smile' && shaped.pose.fingers === 0.35, {proportions: shaped.proportions.height, active: shaped.expression.active, fingers: shaped.pose.fingers})

// 3. Capture: full-body and head plates of the shaped character.
await page.evaluate(() => { const a = window.arena; a.freeze(0); a.focus('full', 'front'); a.refresh() })
const plate = async name => {
  const dataUrl = await page.evaluate(() => window.arena.capture())
  const buf = Buffer.from(dataUrl.split(',')[1], 'base64')
  const file = tag + '-' + name + '.png'
  await writeFile(join(out, file), buf)
  return {file, bytes: buf.length, sha256: sha256(buf)}
}
const fullPlate = await plate('shaped-full')
await page.evaluate(() => { const a = window.arena; a.focus('head', 'front'); a.refresh() })
const headPlate = await plate('shaped-head')
step('capture.plates', fullPlate.bytes > 10000 && headPlate.bytes > 10000, {full: fullPlate.file, head: headPlate.file})

// 4. Verify: morph resolution + alive frame determinism.
const resolved = await page.evaluate(async () => {
  const a = window.arena
  const r = await a.operations.call('character.morphs.resolve', {document: a.document, aliveTime: 1.5}, {providers: a.providers})
  const alive1 = await a.operations.call('character.alive.frame', {document: a.document, time: 1.5})
  const alive2 = await a.operations.call('character.alive.frame', {document: a.document, time: 1.5})
  return {count: r.count, identity: r.weights.GNM_Identity_head_000, aliveDeterministic: JSON.stringify(alive1) === JSON.stringify(alive2), gaze: alive1.gaze}
})
step('verify.morphs', resolved.count > 10 && Math.abs(resolved.identity - 1.2) < 1e-6, resolved)
step('verify.alive-deterministic', resolved.aliveDeterministic && Number.isFinite(resolved.gaze.yaw), {gaze: resolved.gaze})

// 5. Deliver: optimized GLB, VRM, OTIO, Spark - sizes + round-trip.
const delivered = await page.evaluate(async () => {
  const a = window.arena
  const {optimizeGlbBytes} = await import('/src/kernel/standards/gltf-optimize.js')
  const raw = await a.stage().figure.exportRiggedGlb()
  const opt = optimizeGlbBytes(raw, {})
  const view = new DataView(raw)
  const jsonLength = view.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 20, jsonLength)))
  const vrm = await a.operations.call('character.delivery.vrm', {document: a.document, gltf: json})
  const otio = await a.operations.call('character.delivery.otio', {document: a.document})
  const spark = await a.operations.call('character.delivery.spark', {document: a.document})
  return {rawBytes: raw.byteLength, optimizedBytes: opt.bytes.byteLength, vrmValid: vrm.valid, humanoid: vrm.humanoidCount, otioValid: otio.valid, sparkValid: spark.valid, sparkClips: spark.manifest.clips.length, hash: await (async () => { const r = await a.operations.call('document.hash', {document: a.document}, {providers: a.providers}); return r.hash })()}
})
step('deliver.glb', delivered.optimizedBytes < delivered.rawBytes * 0.6, delivered)
step('deliver.vrm', delivered.vrmValid && delivered.humanoid === 55, delivered)
step('deliver.otio-spark', delivered.otioValid && delivered.sparkValid && delivered.sparkClips >= 26, delivered)
step('deliver.hash-changed', delivered.hash !== inspected.hash, {before: inspected.hash.slice(0, 12), after: delivered.hash.slice(0, 12)})

const manifest = {
  schema: 'humanoit.agent-run/1', tag, date, createdAt: new Date().toISOString(),
  preset, tool: {node: process.version, humanoit: git(process.cwd())},
  steps, plates: [fullPlate, headPlate], delivery: delivered, errors,
  summary: {steps: steps.length, passed: steps.filter(s => s.ok).length, failed: steps.filter(s => !s.ok).length, errors: errors.length},
}
await writeFile(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2))
console.log('SUMMARY', JSON.stringify(manifest.summary))
console.log('manifest', join(out, 'manifest.json'))
await browser.close()
if (manifest.summary.failed || errors.length) process.exitCode = 1
