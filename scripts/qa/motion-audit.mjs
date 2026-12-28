#!/usr/bin/env node
// Foundation motion audit: plays every clip in the Character Lab arena on a
// fixed clay camera, captures N key poses per clip into contact sheets and
// measures grounding, bounds and bone sanity for the whole clip library.
//
// Usage: node scripts/qa/motion-audit.mjs [--preset base_female_1k_gnm] [--tag motion-audit-foundation]
//   --frames <n>  keyframes per clip (default 5)   --clips a,b (default all)
//   --width/--height plate size (default 420x280)   --curate <dir>
//   --out <dir>   proof root (default ~/Humanoit/PrivateAssets/Proof)
import {mkdir, writeFile, readFile, copyFile, readdir, rm} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {homedir} from 'node:os'
import {join, resolve, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright-core'

const requireSharp = createRequire(resolve(dirname(fileURLToPath(import.meta.url)), '../../package.json'))
let sharp = null
try { sharp = createRequire('C:/Users/james/projects/game-dev/projects/human/apps/gnm-web/package.json')('sharp') } catch { try { sharp = requireSharp('sharp') } catch {} }

const args = process.argv.slice(2)
const opt = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 ? (args[i + 1] ?? true) : fallback }
const base = (opt('url', 'http://127.0.0.1:5848/')).replace(/\/?$/, '/')
const preset = opt('preset', 'base_female_1k_gnm')
const tag = opt('tag', 'motion-audit-foundation')
const framesPerClip = Math.max(2, Number(opt('frames', 5)) || 5)
const width = Number(opt('width', 420)) || 420
const height = Number(opt('height', 280)) || 280
const clipFilter = opt('clips', null) ? String(opt('clips')).split(',').filter(Boolean) : null
const proofRoot = resolve(opt('out', process.env.HUMANOIT_PROOF_ROOT || join(homedir(), 'Humanoit', 'PrivateAssets', 'Proof')))
const curateDir = opt('curate', null)
const date = new Date().toISOString().slice(0, 10)
const out = join(proofRoot, tag, date)
const framesDir = join(out, 'frames')
await mkdir(framesDir, {recursive: true})
if (curateDir) await mkdir(curateDir, {recursive: true})
const sha256 = buf => createHash('sha256').update(buf).digest('hex')
const git = dir => { try { return execFileSync('git', ['rev-parse', 'HEAD'], {cwd: dir, encoding: 'utf8'}).trim() } catch { return null } }
const slug = name => String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const browser = await chromium.launch({channel: 'chrome', headless: true})
const page = await browser.newPage({viewport: {width, height}, reducedMotion: 'reduce', deviceScaleFactor: 1})
page.setDefaultTimeout(120000)
const errors = []
page.on('pageerror', e => errors.push('pageerror: ' + e.message))
page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push('console: ' + m.text().slice(0, 200)) })
await page.goto(base + 'arena.html?qa=1&preset=' + encodeURIComponent(preset))
await page.evaluate(() => localStorage.clear())
await page.reload()
await page.waitForFunction(() => document.documentElement.dataset.ready === 'true' && window.arena && window.arena.ready, null, {timeout: 180000})
await page.addStyleTag({content: 'html.plate .arena-top,html.plate .arena-foot,html.plate .arena-rail{display:none!important}html.plate #arena{grid-template-columns:1fr!important;grid-template-rows:1fr!important}html.plate .arena-stage{width:100vw!important;height:100vh!important}'})
await page.evaluate(() => {
  document.documentElement.classList.add('plate')
  const a = window.arena
  a.freeze(0)
  a.setView({shade: 'clay', hair: false, clothing: false, details: false, rigOverlay: false, motion: {clip: '', playing: false, time: 0, loop: true, speed: 1}})
})
await page.waitForTimeout(400)
await page.evaluate(() => { window.arena.focus('full', 'front'); window.arena.refresh() })
await page.waitForTimeout(300)

const clips = await page.evaluate(() => window.arena.record.clips.map(c => ({name: c.name, kind: c.kind || 'none', duration: c.duration, inPlace: c.in_place !== false})))
const selected = clipFilter ? clips.filter(c => clipFilter.includes(c.name)) : clips

// Shared per-frame probe: bone positions + sampled skin vertices (body only).
await page.evaluate(() => {
  window.__audit = {
    bodyMeshes: [],
    init() {
      const model = window.arena.stage().figure.model
      this.bodyMeshes = []
      model.traverse(n => { if (n.isMesh && /^(GNM_Head|GNM_Body|Liminara_(Arms|Legs|Torso|Face|Head|Ears))/.test(n.name) && n.geometry?.attributes?.position) this.bodyMeshes.push(n) })
      return this.bodyMeshes.map(m => m.name)
    },
    probe() {
      const stage = window.arena.stage()
      const model = stage.figure.model
      model.updateMatrixWorld(true)
      const bone = name => { const o = model.getObjectByName(name); if (!o) return null; const v = o.getWorldPosition(o.position.clone()); return [v.x, v.y, v.z] }
      const names = ['hip_03', 'lFoot_08', 'rFoot_024', 'lToe_010', 'rToe_026', 'head_091', 'lHand_046', 'rHand_071']
      const bones = {}
      let finite = true
      for (const name of names) { const p = bone(name); bones[name] = p; if (!p || !p.every(Number.isFinite) || p.some(v => Math.abs(v) > 10)) finite = false }
      let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, verts = 0
      const v = stage.figure.model.position.clone()
      for (const mesh of this.bodyMeshes) {
        const pos = mesh.geometry.attributes.position
        const step = Math.max(1, Math.floor(pos.count / 3500))
        for (let i = 0; i < pos.count; i += step) {
          mesh.getVertexPosition(i, v); v.applyMatrix4(mesh.matrixWorld)
          if (!Number.isFinite(v.x + v.y + v.z)) { finite = false; continue }
          if (v.y < minY) minY = v.y; if (v.y > maxY) maxY = v.y
          if (v.x < minX) minX = v.x; if (v.x > maxX) maxX = v.x
          if (v.z < minZ) minZ = v.z; if (v.z > maxZ) maxZ = v.z
          verts++
        }
      }
      return {bones, finite, verts, bounds: {minY, maxY, minX, maxX, minZ, maxZ}}
    },
  }
  return window.__audit.init()
})

// Rest pose reference.
const rest = await page.evaluate(() => window.__audit.probe())
const restFootY = Math.min(rest.bones['lFoot_08'][1], rest.bones['rFoot_024'][1])
const restHip = rest.bones['hip_03']
const restMinY = rest.bounds.minY, restMaxY = rest.bounds.maxY

const results = []
const frameFiles = []
for (const clip of selected) {
  const times = Array.from({length: framesPerClip}, (_, i) => {
    const u = framesPerClip === 1 ? 0.5 : 0.04 + (i / (framesPerClip - 1)) * 0.92
    return +(u * clip.duration).toFixed(3)
  })
  const frames = []
  for (let i = 0; i < times.length; i++) {
    const t = times[i]
    await page.evaluate(([name, time]) => {
      const a = window.arena
      a.freeze(0); a.selectClip(name); a.freeze(time); a.refresh(); a.playClip(false); a.refresh()
    }, [clip.name, t])
    await page.waitForTimeout(90)
    const probe = await page.evaluate(() => window.__audit.probe())
    const dataUrl = await page.evaluate(() => window.arena.capture())
    const buf = Buffer.from(dataUrl.split(',')[1], 'base64')
    const file = 'frames/' + tag + '-' + slug(clip.name) + '-f' + i + '.png'
    await writeFile(join(out, file), buf)
    frameFiles.push({file, clip: clip.name, index: i, t})
    const footMin = Math.min(probe.bones['lFoot_08'][1], probe.bones['rFoot_024'][1])
    const toeMin = Math.min(probe.bones['lToe_010'][1], probe.bones['rToe_026'][1])
    const hip = probe.bones['hip_03']
    frames.push({
      t, finite: probe.finite,
      groundY: +probe.bounds.minY.toFixed(4), topY: +probe.bounds.maxY.toFixed(4),
      footY: +footMin.toFixed(4), toeY: +toeMin.toFixed(4),
      hip: hip.map(v => +v.toFixed(4)), headY: +probe.bones['head_091'][1].toFixed(4),
      handY: [+probe.bones['lHand_046'][1].toFixed(3), +probe.bones['rHand_071'][1].toFixed(3)],
      spanX: +(probe.bounds.maxX - probe.bounds.minX).toFixed(3), spanZ: +(probe.bounds.maxZ - probe.bounds.minZ).toFixed(3),
    })
  }
  const finite = frames.every(f => f.finite)
  const groundMin = Math.min(...frames.map(f => f.groundY))
  const groundMax = Math.max(...frames.map(f => f.groundY))
  const hipDrift = Math.max(...frames.map(f => Math.hypot(f.hip[0] - restHip[0], f.hip[2] - restHip[2])))
  const hipMinY = Math.min(...frames.map(f => f.hip[1])), hipMaxY = Math.max(...frames.map(f => f.hip[1]))
  const topMax = Math.max(...frames.map(f => f.topY)), topMin = Math.min(...frames.map(f => f.topY))
  const flags = []
  if (!finite) flags.push('non-finite-or-exploded-bones')
  if (groundMin < restMinY - 0.035) flags.push('ground-penetration')
  if (groundMax > restMaxY + 0.06 && clip.kind !== 'action' && clip.kind !== 'clip' && clip.kind !== 'transition') flags.push('airborne-' + Math.round((groundMax - restMinY) * 100) + 'cm')
  if (topMax > restMaxY + 0.5) flags.push('stretch-' + (topMax - restMaxY).toFixed(2))
  if (topMin < restMaxY - 0.9) flags.push('crouch-' + (restMaxY - topMin).toFixed(2))
  if (hipDrift > 1.2) flags.push('root-travel-' + hipDrift.toFixed(2) + 'm')
  else if (clip.inPlace && hipDrift > 0.6) flags.push('in-place-drift-' + hipDrift.toFixed(2) + 'm')
  const result = {
    name: clip.name, kind: clip.kind, duration: clip.duration, inPlace: clip.inPlace, frames,
    summary: {
      finite, hipDrift: +hipDrift.toFixed(3), groundY: [groundMin, groundMax], restGroundY: +restMinY.toFixed(4),
      sinkMm: +((restMinY - groundMin) * 1000).toFixed(1), floatMm: +((groundMax - restMinY) * 1000).toFixed(1),
      hipY: [+hipMinY.toFixed(3), +hipMaxY.toFixed(3)], topY: [+topMin.toFixed(3), +topMax.toFixed(3)], flags,
    },
  }
  results.push(result)
  console.log(clip.name.padEnd(22), 'drift', result.summary.hipDrift.toFixed(2), 'sink', result.summary.sinkMm + 'mm', 'float', result.summary.floatMm + 'mm', flags.join(' ') || 'ok')
}

// Contact sheets: one per kind, rows = clips, columns = key poses.
const byKind = new Map()
for (const r of results) { if (!byKind.has(r.kind)) byKind.set(r.kind, []); byKind.get(r.kind).push(r) }
const sheets = []
if (sharp) {
  const labelH = 26
  for (const [kind, rows] of byKind) {
    const rowH = height + labelH
    const sheetW = width * framesPerClip
    const composites = []
    const svgParts = []
    let idx = 0
    for (const r of rows) {
      const y = idx * rowH
      framesPerClip && r.frames.forEach((f, i) => {
        const file = frameFiles.find(item => item.clip === r.name && item.index === i)
        if (file) composites.push({input: join(out, file.file), left: i * width, top: y + labelH})
      })
      const flags = r.summary.flags.length ? '  [' + r.summary.flags.join(', ') + ']' : ''
      const label = r.name + ' · ' + r.kind + ' · ' + r.duration.toFixed(2) + 's' + flags
      svgParts.push('<text x="8" y="' + (y + 18) + '" font-family="Segoe UI, Arial" font-size="15" font-weight="600" fill="#1f2328">' + label.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</text>')
      idx++
    }
    const sheetH = rows.length * rowH
    const labelSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="' + sheetW + '" height="' + sheetH + '">' + svgParts.join('') + '</svg>')
    const baseImg = sharp({create: {width: sheetW, height: sheetH, channels: 3, background: {r: 255, g: 255, b: 255}}})
    const sheetBuf = await baseImg.composite([...composites, {input: labelSvg, left: 0, top: 0}]).png({compressionLevel: 9}).toBuffer()
    const sheetFile = tag + '-sheet-' + slug(kind) + '.png'
    await writeFile(join(out, sheetFile), sheetBuf)
    sheets.push({file: sheetFile, kind, clips: rows.map(r => r.name), size: [sheetW, sheetH], bytes: sheetBuf.length, sha256: sha256(sheetBuf)})
    console.log('sheet', sheetFile, sheetW + 'x' + sheetH, (sheetBuf.length / 1024).toFixed(0) + 'KB')
  }
}

const flagged = results.filter(r => r.summary.flags.length)
const manifest = {
  schema: 'humanoit.motion-audit/1', tag, date, createdAt: new Date().toISOString(), preset,
  tool: {node: process.version, humanoit: git(process.cwd())},
  camera: {crop: 'full', angle: 'front', width, height, fixed: true},
  look: {shade: 'clay', hair: false, clothing: false, details: false},
  rest: {groundY: +restMinY.toFixed(4), topY: +restMaxY.toFixed(4), hip: restHip.map(v => +v.toFixed(4)), footY: +restFootY.toFixed(4)},
  clips: results, sheets, flagged: flagged.map(r => ({name: r.name, flags: r.summary.flags})), errors,
  summary: {clips: results.length, frames: results.length * framesPerClip, flagged: flagged.length, sheets: sheets.length, errors: errors.length},
}
await writeFile(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2))
console.log('SUMMARY', JSON.stringify(manifest.summary))
console.log('flagged', JSON.stringify(manifest.flagged))
if (curateDir) {
  for (const sheet of sheets) await copyFile(join(out, sheet.file), join(curateDir, sheet.file))
  const curated = {...manifest, frames: undefined, curatedFrom: out, sheets}
  await writeFile(join(curateDir, 'manifest.json'), JSON.stringify(curated, null, 2))
  console.log('curated', sheets.length, 'sheets to', curateDir)
}
console.log('manifest', join(out, 'manifest.json'))
await browser.close()
