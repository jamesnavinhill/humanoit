#!/usr/bin/env node
// GNM-Studio fit (M2): run the hosted cpuai/GNM-Studio fit for a portrait and
// record it as a human.fit/1 record on a character document via the kernel
// operation. The Python worker fetches the fit; this wrapper validates and
// records it (identity[0:170] -> GNM_Identity_head_* morph weights).
//
// Usage:
//   node scripts/workers/gnm-studio-fit.mjs --image portrait.png --out ./fit [--preset balanced] [--refine] [--record fit.json]
import {execFile} from 'node:child_process'
import {readFile, writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {promisify} from 'node:util'
import {createCharacterDocument, createDefaultOperationRegistry} from '../../src/kernel/index.js'

const execFileAsync = promisify(execFile)
const args = process.argv.slice(2)
const opt = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 ? (args[i + 1] ?? true) : fallback }
const image = resolve(opt('image', null) ?? '')
const outDir = resolve(opt('out', './fit'))
const preset = String(opt('preset', 'balanced'))
const refine = args.includes('--refine')
const recordPath = opt('record', null)
if (!image) { console.error('--image <portrait> is required'); process.exit(2) }

await execFileAsync('python', [
  resolve(import.meta.dirname, 'gnm-studio-fit.py'),
  '--image', image, '--out', outDir, '--preset', preset, ...(refine ? ['--refine'] : []),
], {env: {...process.env, PYTHONIOENCODING: 'utf-8'}, maxBuffer: 16 * 1024 * 1024})

const fitInput = JSON.parse(await readFile(resolve(outDir, 'fit-input.json'), 'utf8'))
const registry = createDefaultOperationRegistry()
const document = createCharacterDocument({id: 'fit-' + Date.now().toString(36), name: 'GNM-Studio fit'})
const out = await registry.call('character.fit.record', {
  document, params: fitInput.params, id: 'gnm-studio-' + preset, mesh: fitInput.mesh, source: fitInput.source,
})
if (recordPath) await writeFile(resolve(recordPath), JSON.stringify({document: out.document, fit: out.fit, representable: out.representable}, null, 2))
console.log('fit recorded', out.fit.id, 'morphs', out.representable.identityMorphs, 'baked-only', out.representable.identityBakedOnly, 'mesh', fitInput.mesh.sha256.slice(0, 12))
