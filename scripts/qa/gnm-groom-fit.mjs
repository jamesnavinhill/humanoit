#!/usr/bin/env node
// GNM Body groom fit (mesh-2-hair): bundles the upstream plugin pipeline, runs
// convertMeshToHair on the chroma-keyed source bust, fits the traced scalp groom
// onto the GNM head Target GLB and writes the fitted hair-card GLB.
// Usage: node scripts/qa/gnm-groom-fit.mjs --target <gnm_head_target.glb> --out <dir> [--input <chroma-source.glb>]
import {createServer} from 'node:http'
import {readFile, mkdir, writeFile} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright-core'

const args = process.argv.slice(2)
const opt = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 ? (args[i + 1] ?? true) : fallback }
const input = resolve(opt('input', resolve(import.meta.dirname, '../../../mesh-2-hair/example/Tripo-raw-head-hair-beard.glb')))
const target = resolve(opt('target', ''))
const outDir = resolve(opt('out', ''))
const group = opt('group', 'scalpOnly')
const strandCount = opt('strand-count', '0'); const segments = opt('segments', '0')
if (!outDir || !target) { console.error('--target and --out are required'); process.exit(2) }
await mkdir(outDir, {recursive: true})
const root = resolve(import.meta.dirname, '../..')
const harness = join(outDir, '.gnm-groom-fit.bundle.mjs')
execFileSync(join(root, 'node_modules/@esbuild/win32-x64/esbuild.exe'), [
  resolve(import.meta.dirname, 'gnm-groom-fit.browser.ts'), '--bundle', '--platform=browser', '--format=esm',
  '--outfile=' + harness, '--external:three', '--external:three/addons/*', '--log-level=warning',
], {cwd: root, stdio: 'inherit'})
const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>hair fit probe</title></head><body><script type="importmap">{"imports": {"three": "__BASE__/three/build/three.module.js", "three/addons/": "__BASE__/three/examples/jsm/"}}</script><script type="module" src="/harness.mjs"></script></body></html>'
const server = createServer(async (req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0])
  let file = null, type = 'text/javascript'
  if (url.startsWith('/three/')) file = join(root, 'node_modules/three', url.slice(7))
  else if (url === '/source.glb') file = input
  else if (url === '/target.glb') file = target
  else if (url === '/harness.mjs') file = harness
  if (url === '/') { res.writeHead(200, {'Content-Type': 'text/html'}); res.end(html.replaceAll('__BASE__', 'http://127.0.0.1:' + server.address().port)); return }
  if (!file) { res.writeHead(404); res.end(); return }
  try {
    const data = await readFile(file)
    if (url.endsWith('.glb')) type = 'model/gltf-binary'
    res.writeHead(200, {'Content-Type': type}); res.end(data)
  } catch { res.writeHead(404); res.end() }
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const base = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({channel: 'chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox']})
const page = await browser.newPage({viewport: {width: 800, height: 600}})
page.setDefaultTimeout(600000)
page.on('pageerror', e => console.log('pageerror:', e.message))
await page.goto(base + '/?source=/source.glb&target=/target.glb&group=' + encodeURIComponent(group) + '&strandCount=' + strandCount + '&segments=' + segments)
await page.waitForFunction(() => window.__hairResult, null, {timeout: 600000})
const result = await page.evaluate(() => window.__hairResult)
const cardsB64 = await page.evaluate(() => window.__hairCards || null)
await browser.close(); server.close()
if (cardsB64) { const cb = Buffer.from(cardsB64, 'base64'); await writeFile(join(outDir, 'hair_cards.glb'), cb); console.log('saved hair_cards.glb', cb.length) }
if (result.error) { console.error('hair fit failed:', result.error, result.stack || ''); process.exit(1) }
const {files, ...stats} = result
console.log(JSON.stringify(stats, null, 1).slice(0, 4000))
for (const [name, b64] of Object.entries(files)) {
  const buf = Buffer.from(b64, 'base64')
  await writeFile(join(outDir, name), buf)
  console.log('saved', name, buf.length)
}
await writeFile(join(outDir, 'fit_stats.json'), JSON.stringify(stats, null, 1))
