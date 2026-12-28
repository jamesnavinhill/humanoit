// Utterance assets (U5): real speech - TTS audio + OpenFaceFX alignment.
// The aligner writes openfacefx.track JSON (per-channel keyframes); this
// module converts it into the kernel viseme track shape the arena runtime
// samples, and packages an utterance as a human.utterance/1 asset with
// provenance (voice, aligner, hashes) for the character document.
import {OCULUS_VISEMES} from './visemes.js'
import {sampleVisemeTrack} from './viseme-track.js'

export const UTTERANCE_SCHEMA = 'human.utterance/1'

function channelValue(keys, time) {
  if (!keys?.length) return 0
  if (time <= keys[0][0]) return keys[0][1]
  if (time >= keys[keys.length - 1][0]) return keys[keys.length - 1][1]
  for (let i = 0; i < keys.length - 1; i++) {
    if (time >= keys[i][0] && time <= keys[i + 1][0]) {
      const span = keys[i + 1][0] - keys[i][0]
      const alpha = span > 0 ? (time - keys[i][0]) / span : 0
      return keys[i][1] + (keys[i + 1][1] - keys[i][1]) * alpha
    }
  }
  return 0
}

// Parse an openfacefx.track document into a kernel viseme track.
export function parseOpenFaceFxTrack(input) {
  const track = typeof input === 'string' ? JSON.parse(input) : input
  if (!track || track.format !== 'openfacefx.track') throw new Error('Not an openfacefx.track document')
  const fps = Math.max(15, Math.min(120, Number(track.fps) || 60))
  const duration = Number.isFinite(Number(track.duration)) ? Number(track.duration) : 0
  const channels = new Map()
  for (const channel of track.channels ?? []) {
    if (typeof channel?.name !== 'string' || !Array.isArray(channel.keys)) continue
    if (!OCULUS_VISEMES.includes(channel.name)) continue
    channels.set(channel.name, channel.keys.filter(key => Array.isArray(key) && key.length >= 2).sort((a, b) => a[0] - b[0]))
  }
  if (!channels.size) throw new Error('openfacefx.track has no Oculus 15 channels')
  const frames = []
  const steps = Math.max(1, Math.round(duration * fps))
  for (let i = 0; i <= steps; i++) {
    const t = i / fps
    let best = 'sil'
    let bestValue = 0
    for (const [name, keys] of channels) {
      const value = channelValue(keys, t)
      if (value >= bestValue) { bestValue = value; best = name }
    }
    frames.push({t: Math.round(t * 1000) / 1000, viseme: best, weight: Math.max(0, Math.min(1, bestValue))})
  }
  return {text: '', fps, duration: Math.round(duration * 1000) / 1000, visemeSet: 'oculus15', preview: false, aligner: 'openfacefx', frames}
}

export function buildUtteranceAsset({id, text, voice, language = 'en-us', audio, duration, fps = 60, track, tts = 'kokoro-onnx', aligner = 'openfacefx'}) {
  const parsed = track && track.frames ? track : parseOpenFaceFxTrack(track)
  return {
    schema: UTTERANCE_SCHEMA,
    id: String(id),
    text: String(text ?? ''),
    voice: String(voice ?? ''),
    language: String(language),
    tts,
    aligner,
    duration: Number(duration ?? parsed.duration),
    fps: parsed.fps ?? fps,
    visemeSet: 'oculus15',
    audio: audio ?? null,
    track: parsed,
    provenance: {source: 'local-tts', preview: false},
  }
}

export function validateUtteranceAsset(asset) {
  const issues = []
  if (!asset || typeof asset !== 'object') return ['Utterance asset is not an object']
  if (asset.schema !== UTTERANCE_SCHEMA) issues.push('schema must be ' + UTTERANCE_SCHEMA)
  if (typeof asset.id !== 'string' || !asset.id) issues.push('id is required')
  if (typeof asset.text !== 'string' || !asset.text.trim()) issues.push('text is required')
  if (!Number.isFinite(Number(asset.duration)) || Number(asset.duration) <= 0) issues.push('duration must be positive')
  if (!asset.track || !Array.isArray(asset.track.frames) || !asset.track.frames.length) issues.push('track.frames is required')
  return issues
}

// Sample an utterance asset at a time using the shared track sampler.
export function sampleUtterance(asset, time) {
  return sampleVisemeTrack(asset?.track, time)
}
