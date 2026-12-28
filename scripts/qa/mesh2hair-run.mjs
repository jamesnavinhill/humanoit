#!/usr/bin/env node
// Mesh-2-hair headless run (browser): bundles the plugin, serves it + the
// input GLB, runs convertMeshToHair in headless Chrome (native image
// decode for chroma-key segmentation), and downloads the groom exports.
// Usage: node scripts/qa/mesh2hair-run.mjs --input <glb> --out <dir>
import {createServer} from 'node:http'
import {readFile, mkdir, writeFile} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright-core'

const args = process.argv.slice(2)
const opt = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 ? (args[i + 1] ?? true) : fallback }
const input = resolve(opt('input', ''))
const outDir = resolve(opt('out', ''))
if (!input || !outDir) { console.error('--input and --out are required'); process.exit(2) }
await mkdir(outDir, {recursive: true})
const root = resolve(import.meta.dirname, '../..')
const harness = join(import.meta.dirname, 'hair-harness-browser.mjs')
// Bundle the in-page harness (three stays external via importmap).
const harnessSrc = resolve(import.meta.dirname, 'hair-browser.ts')
execFileSync(join(root, 'node_modules/@esbuild/win32-x64/esbuild.exe'), [
  harnessSrc, '--bundle', '--platform=browser', '--format=esm',
  '--outfile=' + harness, '--external:three', '--external:three/addons/*', '--log-level=warning',
], {cwd: root, stdio: 'inherit'})

const server = createServer(async (req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0])
  let file = null
  if (url.startsWith('/three/')) file = join(root, 'node_modules/three', url.slice(7))
  else if (url === '/input.glb') file = input
  else if (url === '/harness.mjs') file = harness
  else if (url === '/') file = join(import.meta.dirname, 'hair-page.html')
  if (!file) { res.writeHead(404); res.end(); return }
  try {
    let data = await readFile(file)
    if (url === '/') data = Buffer.from(data.toString().replaceAll('__BASE__', 'http://127.0.0.1:' + server.address().port))
    const mime = url === '/' ? 'text/html' : url.endsWith('.mjs') ? 'text/javascript' : url.endsWith('.glb') ? 'model/gltf-binary' : 'text/javascript'
    res.writeHead(200, {'Content-Type': mime})
    res.end(data)
  } catch { res.writeHead(404); res.end() }
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const base = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({channel: 'chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox']})
const page = await browser.newPage({viewport: {width: 800, height: 600}})
page.setDefaultTimeout(600000)
page.on('pageerror', e => console.log('pageerror:', e.message))
await page.goto(base + '/?input=/input.glb')
await page.waitForFunction(() => window.__hairResult, null, {timeout: 600000})
const result = await page.evaluate(() => window.__hairResult)
await browser.close()
server.close()
if (result.error) { console.error('hair run failed:', result.error); process.exit(1) }
console.log('ms', result.ms, 'timings', JSON.stringify(result.timings), 'strands', result.strandCount, 'pointsPerStrand', result.pointsPerStrand)
for (const [name, b64] of Object.entries(result.files)) {
  const buf = Buffer.from(b64, 'base64')
  await writeFile(join(outDir, name), buf)
  console.log('saved', name, buf.length)
}
