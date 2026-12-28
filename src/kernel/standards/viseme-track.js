// Preview text -> Oculus 15 viseme track (grapheme heuristic).
// This is a deterministic preview track for the arena talking layer until U5
// wires real TTS (Kokoro-ONNX) + OpenFaceFX alignment. It is clearly labelled
// preview-only: each character maps to a viseme with a fixed duration, and
// sampleVisemeTrack cross-fades between adjacent keys.
import {OCULUS_VISEMES} from './visemes.js'

const LETTER_VISEME = {
  a: 'aa', e: 'E', i: 'I', o: 'O', u: 'U', y: 'I',
  p: 'PP', b: 'PP', m: 'PP',
  f: 'FF', v: 'FF',
  t: 'DD', d: 'DD', n: 'nn', l: 'nn', s: 'SS', z: 'SS', c: 'kk', k: 'kk', g: 'kk', j: 'CH', h: 'sil', q: 'kk', x: 'SS', w: 'U', r: 'RR',
}
const SILENT = /[\s.,!?;:'"()\-]/

export function textToVisemeTrack(text, {fps = 60, charSec = 0.075, pauseSec = 0.18, leadSec = 0.08, tailSec = 0.22} = {}) {
  const clean = String(text ?? '').trim().slice(0, 400)
  const frames = []
  let t = leadSec
  frames.push({t: 0, viseme: 'sil', weight: 1})
  frames.push({t, viseme: 'sil', weight: 1})
  for (const ch of clean) {
    const lower = ch.toLowerCase()
    if (SILENT.test(ch)) {
      t += pauseSec
      frames.push({t, viseme: 'sil', weight: 1})
      continue
    }
    const viseme = LETTER_VISEME[lower] ?? 'sil'
    frames.push({t, viseme, weight: 1})
    t += charSec
  }
  t += tailSec
  frames.push({t, viseme: 'sil', weight: 1})
  return {text: clean, fps, duration: Math.round(t * 1000) / 1000, visemeSet: 'oculus15', preview: true, frames}
}

export function sampleVisemeTrack(track, time) {
  const frames = track?.frames ?? []
  if (!frames.length) return {weights: {sil: 1}, top: 'sil'}
  const t = Math.max(0, Number(time) || 0)
  if (t >= frames[frames.length - 1].t) return {weights: {sil: 1}, top: 'sil'}
  let index = 0
  while (index < frames.length - 1 && frames[index + 1].t <= t) index += 1
  const current = frames[index]
  const next = frames[Math.min(frames.length - 1, index + 1)]
  const span = Math.max(1e-6, next.t - current.t)
  const alpha = Math.min(1, Math.max(0, (t - current.t) / span))
  // Hold the viseme for most of the slot, then cross-fade into the next.
  const blend = alpha < 0.7 ? 0 : (alpha - 0.7) / 0.3
  const weights = {}
  const add = (name, value) => { if (value > 1e-4) weights[name] = (weights[name] || 0) + value }
  add(current.viseme, 1 - blend)
  add(next.viseme, blend)
  let top = current.viseme
  let best = -1
  for (const [name, value] of Object.entries(weights)) if (value > best) { best = value; top = name }
  return {weights, top}
}

export function isOculusViseme(name) {
  return OCULUS_VISEMES.includes(name)
}
