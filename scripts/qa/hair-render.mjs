#!/usr/bin/env node
// Hair groom proof render: loads the fitted head GLB + the mesh-2-hair groom
// (hair.glb) in a headless WebGL scene and captures front / three-quarter /
// side plates. Serves three.js from the repo node_modules on a local port.
// Usage: node scripts/qa/hair-render.mjs --head <head.glb> --hair <hair.glb> --out <dir>
import {createServer} from 'node:http'
import {readFile, mkdir, writeFile} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {chromium} from 'playwright-core'

const args = process.argv.slice(2)
const opt = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 ? (args[i + 1] ?? true) : fallback }
const headPath = resolve(opt('head', ''))
const hairPath = resolve(opt('hair', ''))
const outDir = resolve(opt('out', ''))
if (!headPath || !hairPath || !outDir) { console.error('--head, --hair and --out are required'); process.exit(2) }
await mkdir(outDir, {recursive: true})
const root = resolve(import.meta.dirname, '../..')
const mime = {'.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.html': 'text/html'}
const server = createServer(async (req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0])
  let file = null
  if (url.startsWith('/three/')) file = join(root, 'node_modules/three', url.slice(7))
  else if (url === '/head.glb') file = headPath
  else if (url === '/hair.glb') file = hairPath
  else if (url === '/') file = join(import.meta.dirname, 'hair-view.html')
  if (!file) { res.writeHead(404); res.end(); return }
  try {
    let data = await readFile(file)
    if (url === '/') data = Buffer.from(data.toString().replaceAll('__BASE__', 'http://127.0.0.1:' + server.address().port))
    res.writeHead(200, {'Content-Type': url === '/' ? 'text/html' : (mime[url.match(/\.[a-z]+$/)?.[0]] ?? 'application/octet-stream')})
    res.end(data)
  } catch { res.writeHead(404); res.end() }
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const base = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({channel: 'chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox', '--in-process-gpu']})
const page = await browser.newPage({viewport: {width: 1024, height: 1024}, deviceScaleFactor: 1})
page.setDefaultTimeout(120000)
const errors = []
page.on('pageerror', e => errors.push(e.message))
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text().slice(0, 200)) })
await page.goto(base + '/')
await page.waitForFunction(() => window.__ready, null, {timeout: 120000})
const debug = await page.evaluate(() => window.__debug)
console.log('scene debug', JSON.stringify(debug))
for (const angle of ['front', 'threeQuarter', 'side']) {
  const dataUrl = await page.evaluate(a => window.__view(a), angle)
  const file = join(outDir, 'groom-' + angle + '.png')
  await writeFile(file, Buffer.from(dataUrl.split(',')[1], 'base64'))
  console.log('saved', file)
}
console.log('errors:', errors.length)
for (const e of errors) console.log('  ERR:', e)
await browser.close()
server.close()
if (errors.length) process.exitCode = 1
