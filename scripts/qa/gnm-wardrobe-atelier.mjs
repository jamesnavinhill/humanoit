// GNM Body wardrobe source (humanoit-clothing-atelier): opens the editor on its
// procedural Human body, wears the Sand crop top + Sand track shorts from the
// Clothing Library, lets the fit settle and exports the rigged GLB (body +
// garments skinned to the MetaHuman-style skeleton) for fit_gnm_wardrobe.py.
// Usage: node scripts/qa/gnm-wardrobe-atelier.mjs --out <epic_outfit.glb> [--url http://127.0.0.1:5848/] [--preset asian]
import {writeFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
const args = process.argv.slice(2)
const opt = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 ? (args[i + 1] ?? true) : fallback }
const base = String(opt('url', 'http://127.0.0.1:5848/')).replace(/\/?$/, '/')
const out = String(opt('out', ''))
if (!out) { console.error('--out is required'); process.exit(2) }
const preset = String(opt('preset', 'asian'))
const browser = await chromium.launch({channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader']})
const page = await browser.newPage({viewport: {width: 1280, height: 800}, reducedMotion: 'reduce'})
page.setDefaultTimeout(180000)
page.on('pageerror', e => console.log('PAGEERROR', e.message))
page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 200)) })
await page.goto(base + 'editor.html?qa=1&preset=' + encodeURIComponent(preset) + '&tab=Clothing&motion=off')
await page.waitForFunction(() => window.humanoit && !humanoit.loading, null, {timeout: 120000})
await page.waitForTimeout(2500)
const res = await page.evaluate(async () => {
  const {ENGINE_GLB} = await import('/src/legacy/engine-ids.js')
  const {exportAsset} = await import('/src/app/export.js')
  const {runEditorCommand} = await import('/src/automation/editor.js')
  const call = (name, args = {}) => runEditorCommand(humanoit, 'control', 'humanoit_' + name, args, {capture: false, files: false})
  // ensure the two atelier presets are worn and visible
  let outfit = await call('list_outfit')
  for (const id of ['sandTop', 'sandShorts']) {
    const worn = outfit.layers.find(l => l.type === id && l.visible !== false)
    if (!worn) { outfit = await call('wear_garment', {version: outfit.version, preset: id}) }
  }
  await new Promise(r => setTimeout(r, 1200))
  // auto-accept licence dialogs in QA
  const origShow = HTMLDialogElement.prototype.showModal
  HTMLDialogElement.prototype.showModal = function () { origShow.call(this); try { this.returnValue = 'agree'; this.close('agree') } catch (e) { console.log('dialog close failed', String(e)) } }
  const s = humanoit.s
  // hide the EPIC studio hair so only body + garments export
  try { s.look.groom = null; s.look.showHair = false; s.look.hair = 'none' } catch (e) {}
  let captured = null
  let error = null
  try {
    await exportAsset(humanoit, ENGINE_GLB, async (data, name, mime) => {
      const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
      let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      captured = {name, mime, bytes: bytes.length, b64: btoa(bin)}
      return true
    })
  } catch (e) { error = String(e?.stack || e).slice(0, 1500) }
  return {captured: captured && {name: captured.name, mime: captured.mime, bytes: captured.bytes}, b64: captured?.b64, error, look: {hair: s.look.hair, showHair: s.look.showHair, clothing: s.look.clothing}, wardrobe: s.wardrobe?.items?.map(i => ({type: i.type, visible: i.visible}))}
})
console.log(JSON.stringify({...res, b64: res.b64 ? 'len ' + res.b64.length : null}, null, 1).slice(0, 2500))
if (!res.b64) { await browser.close(); process.exit(1) }
const {mkdir} = await import('node:fs/promises')
const {dirname} = await import('node:path')
await mkdir(dirname(out), {recursive: true})
await writeFile(out, Buffer.from(res.b64, 'base64'))
const {createHash} = await import('node:crypto')
const buf = Buffer.from(res.b64, 'base64')
console.log('saved', out, buf.length, 'bytes sha256', createHash('sha256').update(buf).digest('hex').slice(0, 16))
await browser.close()
