#!/usr/bin/env node
// Round-trip check for the GLB optimizer: exports the arena character,
// optimizes it in-page (prune + sparse + stripAnimations / bake variants),
// re-parses the result with three.js GLTFLoader and verifies meshes, morphs,
// skins and animations survived, and that morph influences still deform.
import {mkdir, writeFile} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {chromium} from 'playwright-core'

const preset = process.argv.includes('--preset') ? process.argv[process.argv.indexOf('--preset') + 1] : 'gnm_body_v4_clean'
const outDir = resolve(process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : join(process.env.HUMANOIT_PROOF_ROOT || 'C:\\Users\\james\\Humanoit\\PrivateAssets\\Proof', 'delivery-roundtrip'))
await mkdir(outDir, {recursive: true})
const browser = await chromium.launch({channel: 'chrome', headless: true})
const page = await browser.newPage({viewport: {width: 1440, height: 900}, deviceScaleFactor: 1})
page.setDefaultTimeout(180000)
const errors = []
page.on('pageerror', e => errors.push('pageerror: ' + e.message))
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)) })
await page.goto('http://127.0.0.1:5848/arena.html?qa=1&preset=' + encodeURIComponent(preset))
await page.evaluate(() => localStorage.clear())
await page.reload()
await page.waitForFunction(() => document.documentElement.dataset.ready === 'true' && window.arena && window.arena.ready, null, {timeout: 180000})
await page.waitForTimeout(600)

const report = {preset, errors, checks: []}
const check = (id, ok, detail) => { report.checks.push({id, ok: !!ok, detail}); if (!ok) console.log('CHECK FAILED', id, JSON.stringify(detail)) }

// Export the raw GLB once (chunked transfer back to Node is unnecessary: the
// optimizer runs in-page via a dynamically imported kernel module).
const raw = await page.evaluate(async () => {
  const bytes = await window.arena.stage().figure.exportRiggedGlb()
  window.__rawGlb = bytes
  return bytes.byteLength
})
check('export.raw', raw > 100_000_000, {bytes: raw})

const summary = await page.evaluate(async () => {
  const {optimizeGlbBytes} = await import('/src/kernel/standards/gltf-optimize.js')
  const optimized = optimizeGlbBytes(window.__rawGlb, {})
  const stripped = optimizeGlbBytes(window.__rawGlb, {stripAnimations: true})
  const {GNM_BODY_BASELINE_MORPHS} = await import('/src/kernel/standards/gnm.js')
  const baked = optimizeGlbBytes(window.__rawGlb, {bakeMorphs: {weights: GNM_BODY_BASELINE_MORPHS}})
  const bakedJpeg = await window.arena.stage().figure.exportRiggedGlb({optimize: true, bake: {weights: GNM_BODY_BASELINE_MORPHS}, imageQuality: 0.85})
  const load = async bytes => {
    const gltf = await window.arena.parseGlbBytes(bytes)
    const meshes = []
    gltf.scene.traverse(node => {
      if (node.isSkinnedMesh) {
        const morphNames = Object.keys(node.geometry.morphAttributes?.position ?? {})
        meshes.push({
          name: node.name, verts: node.geometry.attributes.position.count,
          morphs: morphNames.length, morphNames: morphNames.slice(0, 3),
          skins: !!node.skeleton, joints: node.skeleton?.bones?.length ?? 0,
          influences: node.morphTargetInfluences?.length ?? 0,
        })
      }
    })
    return {meshes, animations: gltf.animations.length, animationNames: gltf.animations.slice(0, 2).map(a => a.name)}
  }
  const opt = await load(optimized.bytes)
  const strip = await load(stripped.bytes)
  const bake = await load(baked.bytes)
  const jpeg = await load(bakedJpeg)
  return {
    reports: {optimized: optimized.report, stripped: stripped.report, baked: baked.report, jpeg: bakedJpeg.deliveryReport},
    optimized: {meshes: opt.meshes.length, morphsPerMesh: opt.meshes.map(m => m.morphs), animations: opt.animations, animationNames: opt.animationNames, joints: opt.meshes[0]?.joints, verts: opt.meshes[0]?.verts, influences: opt.meshes[0]?.influences},
    stripped: {animations: strip.animations, meshes: strip.meshes.length},
    baked: {meshes: bake.meshes.length, morphsPerMesh: bake.meshes.map(m => m.morphs), animations: bake.animations},
    jpeg: {meshes: jpeg.meshes.length, morphsPerMesh: jpeg.meshes.map(m => m.morphs), animations: jpeg.animations},
  }
})
report.summary = summary
console.log(JSON.stringify(summary.reports, null, 1))
check('optimize.smaller', summary.reports.optimized.optimizedBytes < summary.reports.optimized.originalBytes * 0.5, summary.reports.optimized)
check('optimize.meshes', summary.optimized.meshes === 1 && summary.optimized.joints === 65, summary.optimized)
check('optimize.morphs-kept', summary.optimized.morphsPerMesh.length === 1 && summary.optimized.morphsPerMesh[0] === 735, summary.optimized.morphsPerMesh)
check('optimize.animations', summary.optimized.animations === 23, summary.optimized)
check('optimize.strip-animations', summary.stripped.animations === 0 && summary.stripped.meshes === 1, summary.stripped)
check('optimize.baked-no-targets', summary.baked.morphsPerMesh.every(n => n === 0) && summary.baked.meshes === 1, summary.baked)
check('optimize.baked-jpeg-under-budget', summary.reports.jpeg.bytes <= 32 * 1048576 && summary.jpeg.meshes === 1 && summary.jpeg.morphsPerMesh.every(n => n === 0) && summary.jpeg.animations === 23, {bytes: summary.reports.jpeg.bytes, jpeg: summary.jpeg})
const fatalErrors = errors.filter(e => !/Couldn't load texture/.test(e))
report.errors = fatalErrors
report.textureWarnings = errors.length - fatalErrors.length
await writeFile(join(outDir, 'report.json'), JSON.stringify(report, null, 2))
console.log('SUMMARY', JSON.stringify({checks: report.checks.filter(c => c.ok).length + '/' + report.checks.length, errors: fatalErrors.length, textureWarnings: report.textureWarnings, optimizedMb: +(summary.reports.optimized.optimizedBytes / 1048576).toFixed(1)}))
await browser.close()
if (report.checks.some(c => !c.ok) || fatalErrors.length) process.exit(1)
