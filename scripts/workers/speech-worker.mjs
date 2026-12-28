#!/usr/bin/env node
// Speech worker (U5): local Kokoro-ONNX TTS + OpenFaceFX alignment into
// human.utterance/1 assets. Model weights and the Python venv live outside
// the repo (PrivateAssets/Speech); this script only orchestrates them and
// packages kernel assets. Fails closed when the local stack is missing.
//
// Usage:
//   node scripts/workers/speech-worker.mjs --text "Hello, I am Liminara." --voices af_sarah,am_adam
// Options:
//   --out <dir>      asset output (default ~/Humanoit/PrivateAssets/Proof/speech/<date>/)
//   --speech-root    private speech stack (default ~/Humanoit/PrivateAssets/Speech)
import {execFile} from 'node:child_process'
import {mkdir, writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {homedir} from 'node:os'
import {join, resolve} from 'node:path'
import {promisify} from 'node:util'
import {parseOpenFaceFxTrack, buildUtteranceAsset, validateUtteranceAsset} from '../../src/kernel/standards/utterance.js'

const execFileAsync = promisify(execFile)
const args = process.argv.slice(2)
const opt = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 ? (args[i + 1] ?? true) : fallback }
const text = String(opt('text', 'Hello. I am Liminara, and this is the Human lab.'))
const voices = String(opt('voices', 'af_sarah,am_adam')).split(',').map(v => v.trim()).filter(Boolean)
const speechRoot = resolve(opt('speech-root', join(homedir(), 'Humanoit', 'PrivateAssets', 'Speech')))
const python = join(speechRoot, 'venv', 'Scripts', 'python.exe')
const model = join(speechRoot, 'kokoro', 'kokoro-v1.0.int8.onnx')
const voicesFile = join(speechRoot, 'kokoro', 'voices-v1.0.bin')
const outDir = resolve(opt('out', join(homedir(), 'Humanoit', 'PrivateAssets', 'Proof', 'speech', new Date().toISOString().slice(0, 10))))
await mkdir(outDir, {recursive: true})

const sha256 = async file => createHash('sha256').update(await import('node:fs').then(fs => fs.readFileSync(file))).digest('hex')

const assets = []
for (const voice of voices) {
  const wav = join(outDir, voice + '.wav')
  const trackPath = join(outDir, voice + '.track.json')
  const {stdout} = await execFileAsync(python, [
    resolve(import.meta.dirname, 'kokoro-synth.py'),
    '--model', model, '--voices', voicesFile, '--text', text, '--voice', voice, '--out', wav,
  ], {env: {...process.env, PYTHONIOENCODING: 'utf-8'}, maxBuffer: 8 * 1024 * 1024})
  const synth = JSON.parse(stdout.trim().split('\n').pop())
  await execFileAsync(python, [
    '-m', 'openfacefx', 'naive', '--text', text, '--wav', wav, '--fps', '60', '-o', trackPath,
  ], {env: {...process.env, PYTHONIOENCODING: 'utf-8'}, maxBuffer: 8 * 1024 * 1024})
  const trackJson = JSON.parse(await import('node:fs').then(fs => fs.readFileSync(trackPath, 'utf8')))
  const track = parseOpenFaceFxTrack(trackJson)
  const asset = buildUtteranceAsset({
    id: 'liminara-' + voice, text, voice, language: 'en-us',
    duration: synth.duration, fps: 60, track,
    audio: {sha256: await sha256(wav), bytes: (await import('node:fs').then(fs => fs.statSync(wav))).size},
  })
  const issues = validateUtteranceAsset(asset)
  if (issues.length) throw new Error('Invalid utterance asset for ' + voice + ': ' + issues.join('; '))
  await writeFile(join(outDir, voice + '.utterance.json'), JSON.stringify(asset, null, 2))
  assets.push({voice, wav, track: trackPath, asset: voice + '.utterance.json', duration: synth.duration, frames: track.frames.length})
  console.log('utterance', voice, synth.duration + 's', track.frames.length, 'frames')
}
const manifest = {
  schema: 'humanoit.speech-proof/1', date: new Date().toISOString(), text, voices,
  model: 'kokoro-v1.0.int8.onnx (Apache-2.0)', tts: 'kokoro-onnx (MIT wrapper)', aligner: 'OpenFaceFX 0.24.0 (MIT)',
  assets,
}
await writeFile(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2))
console.log('wrote', join(outDir, 'manifest.json'))
