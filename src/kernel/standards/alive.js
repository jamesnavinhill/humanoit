// Deterministic alive layers (breathing, blinking, micro-sway) as pure
// functions of (document.alive, time). No timers, no DOM: the runtime samples
// the same frame at any time and tests replay identical values from a seed.
export const ALIVE_DEFAULT_LAYERS = Object.freeze({
  breath: {enabled: true, weight: 1, settings: {rateHz: 0.25, depth: 1}},
  blink: {enabled: true, weight: 1, settings: {ratePerMin: 15, durationSec: 0.16}},
  sway: {enabled: true, weight: 1, settings: {rateHz: 0.12, yawDeg: 1.5, pitchDeg: 0.8, rollDeg: 0.6}},
})

const TAU = Math.PI * 2
const clamp01 = value => Math.min(1, Math.max(0, Number(value) || 0))
const finite = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback

// Small deterministic hash in [0,1) for seeded blink jitter.
export function aliveHash(seed, index) {
  let x = (Math.imul((seed | 0) + 0x9e3779b9, 0x85ebca6b) ^ Math.imul((index | 0) + 0x7f4a7c15, 0xc2b2ae35)) >>> 0
  x ^= x >>> 16; x = Math.imul(x, 0x7feb352d) >>> 0
  x ^= x >>> 15; x = Math.imul(x, 0x846ca68b) >>> 0
  x ^= x >>> 16
  return (x >>> 0) / 4294967296
}

function layer(document, name) {
  const custom = document?.alive?.layers?.[name] ?? {}
  const base = ALIVE_DEFAULT_LAYERS[name]
  return {
    enabled: custom.enabled !== false,
    weight: clamp01(custom.weight ?? base.weight),
    settings: {...base.settings, ...(custom.settings ?? {})},
  }
}

function blinkPulse(seed, time, ratePerMin, durationSec) {
  const base = 60 / Math.max(1, ratePerMin)
  let index = 0
  let t = aliveHash(seed, 0) * base
  while (t + base * 0.3 < time && index < 100000) {
    index += 1
    t += base * (0.65 + 0.7 * aliveHash(seed, index))
  }
  // Check the event at index and the one before it (interval jitter can overlap).
  for (const k of [index, index - 1, index + 1]) {
    if (k < 0) continue
    let start = aliveHash(seed, 0) * base
    for (let i = 1; i <= k; i++) start += base * (0.65 + 0.7 * aliveHash(seed, i))
    const local = (time - start) / durationSec
    if (local >= 0 && local <= 1) {
      const pulse = Math.sin(Math.PI * local)
      return pulse * pulse
    }
  }
  return 0
}

export function aliveFrame(document, time) {
  const t = Number.isFinite(Number(time)) ? Math.max(0, Number(time)) : 0
  const seed = (Number(document?.alive?.seed) || 0) >>> 0
  const breathLayer = layer(document, 'breath')
  const blinkLayer = layer(document, 'blink')
  const swayLayer = layer(document, 'sway')
  const phase = aliveHash(seed, 7) * TAU
  let breath = 0
  if (breathLayer.enabled && breathLayer.weight > 0) {
    const rate = finite(breathLayer.settings.rateHz, 0.25)
    const depth = finite(breathLayer.settings.depth, 1)
    const raw = Math.sin(TAU * rate * t + phase) + 0.28 * Math.sin(2 * TAU * rate * t + phase * 0.5)
    breath = (raw / 1.28) * breathLayer.weight * depth
  }
  let blinkL = 0
  let blinkR = 0
  if (blinkLayer.enabled && blinkLayer.weight > 0) {
    const rate = finite(blinkLayer.settings.ratePerMin, 15)
    const duration = Math.max(0.04, finite(blinkLayer.settings.durationSec, 0.16))
    const pulse = blinkPulse(seed, t, rate, duration)
    // Occasional slight asymmetry (seeded): right eye trails a few ms behind.
    const lag = 0.012 * aliveHash(seed, 31)
    blinkL = clamp01(pulse * blinkLayer.weight)
    blinkR = clamp01(blinkPulse(seed, Math.max(0, t - lag), rate, duration) * blinkLayer.weight)
  }
  let sway = {yaw: 0, pitch: 0, roll: 0}
  if (swayLayer.enabled && swayLayer.weight > 0) {
    const rate = finite(swayLayer.settings.rateHz, 0.12)
    const p2 = aliveHash(seed, 11) * TAU
    const p3 = aliveHash(seed, 13) * TAU
    const yaw = finite(swayLayer.settings.yawDeg, 1.5) * swayLayer.weight * (0.65 * Math.sin(TAU * rate * t + phase) + 0.35 * Math.sin(TAU * rate * 2.3 * t + p2))
    const pitch = finite(swayLayer.settings.pitchDeg, 0.8) * swayLayer.weight * (0.6 * Math.sin(TAU * rate * 1.4 * t + p2) + 0.4 * Math.sin(TAU * rate * 2.9 * t + p3))
    const roll = finite(swayLayer.settings.rollDeg, 0.6) * swayLayer.weight * (0.7 * Math.sin(TAU * rate * 0.8 * t + p3) + 0.3 * Math.sin(TAU * rate * 2.1 * t + phase))
    sway = {yaw, pitch, roll}
  }
  return {
    time: t,
    active: {breath: breathLayer.enabled && breathLayer.weight > 0, blink: blinkLayer.enabled && blinkLayer.weight > 0, sway: swayLayer.enabled && swayLayer.weight > 0},
    breath,
    blinkL,
    blinkR,
    sway,
  }
}

export function normalizeAliveLayers(input = {}) {
  const out = {}
  for (const name of Object.keys(ALIVE_DEFAULT_LAYERS)) {
    const base = ALIVE_DEFAULT_LAYERS[name]
    const value = input?.[name] ?? {}
    out[name] = {
      enabled: value.enabled !== false,
      weight: Math.min(1, Math.max(0, finite(value.weight, base.weight))),
      settings: {...base.settings, ...(value.settings && typeof value.settings === 'object' ? value.settings : {})},
    }
  }
  return out
}
