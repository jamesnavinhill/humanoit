// Deterministic alive layers (breathing, blinking, micro-sway) as pure
// functions of (document.alive, time). No timers, no DOM: the runtime samples
// the same frame at any time and tests replay identical values from a seed.
export const ALIVE_DEFAULT_LAYERS = Object.freeze({
  breath: {enabled: true, weight: 1, settings: {rateHz: 0.25, depth: 1}},
  blink: {enabled: true, weight: 1, settings: {ratePerMin: 15, durationSec: 0.16}},
  sway: {enabled: true, weight: 1, settings: {rateHz: 0.12, yawDeg: 1.5, pitchDeg: 0.8, rollDeg: 0.6}},
  saccade: {enabled: true, weight: 1, settings: {intervalSec: 2.2, maxYawDeg: 25, maxPitchDeg: 15, settleSec: 0.12}},
  microExpression: {enabled: true, weight: 0.6, settings: {intervalSec: 6, durationSec: 0.6}},
  lookAt: {enabled: true, weight: 1, settings: {yawDeg: 8, pitchDeg: 4, driftHz: 0.07}},
  idle: {enabled: true, weight: 1, settings: {rateHz: 0.09, yawDeg: 2.2, pitchDeg: 1.1, rollDeg: 0.8}},
  speech: {enabled: false, weight: 1, settings: {nodHz: 3.6, nodDeg: 1.2}},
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
    enabled: custom.enabled ?? base.enabled,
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

// Seeded event schedule: events at jittered intervals, used for saccades
// and micro-expressions. Returns the index of the event containing t and
// the local time inside it.
function eventAt(seed, salt, time, intervalSec) {
  let index = 0
  let start = aliveHash(seed, salt) * intervalSec
  while (index < 100000) {
    const next = start + intervalSec * (0.7 + 0.6 * aliveHash(seed, salt * 7919 + index + 1))
    if (next > time) break
    start = next
    index += 1
  }
  return {index, start, local: Math.max(0, time - start)}
}

const MICRO_NAMES = ['browRaise', 'browLower', 'cheekRaise', 'lipPress', 'jawSet']

function saccadeTarget(seed, settings, eventStart) {
  const key = Math.round(eventStart * 1000)
  return {
    yaw: (aliveHash(seed, 201 + key) * 2 - 1) * finite(settings.maxYawDeg, 25),
    pitch: (aliveHash(seed, 301 + key) * 2 - 1) * finite(settings.maxPitchDeg, 15),
  }
}

function saccadeGaze(seed, time, settings) {
  const interval = Math.max(0.4, finite(settings.intervalSec, 2.2))
  const settle = Math.max(0.04, finite(settings.settleSec, 0.12))
  const {start, local} = eventAt(seed, 101, time, interval)
  const current = saccadeTarget(seed, settings, start)
  const previous = saccadeTarget(seed, settings, start - interval)
  const alpha = Math.min(1, local / settle)
  const smooth = alpha * alpha * (3 - 2 * alpha)
  return {yaw: previous.yaw + (current.yaw - previous.yaw) * smooth, pitch: previous.pitch + (current.pitch - previous.pitch) * smooth}
}

export function aliveFrame(document, time) {
  const t = Number.isFinite(Number(time)) ? Math.max(0, Number(time)) : 0
  const seed = (Number(document?.alive?.seed) || 0) >>> 0
  const breathLayer = layer(document, 'breath')
  const blinkLayer = layer(document, 'blink')
  const swayLayer = layer(document, 'sway')
  const saccadeLayer = layer(document, 'saccade')
  const microLayer = layer(document, 'microExpression')
  const lookAtLayer = layer(document, 'lookAt')
  const idleLayer = layer(document, 'idle')
  const speechLayer = layer(document, 'speech')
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
  // Saccades: seeded gaze-target jumps with a smooth settle.
  let gaze = {yaw: 0, pitch: 0}
  if (saccadeLayer.enabled && saccadeLayer.weight > 0) {
    const raw = saccadeGaze(seed, t, saccadeLayer.settings)
    gaze = {yaw: raw.yaw * saccadeLayer.weight, pitch: raw.pitch * saccadeLayer.weight}
  }
  // Micro-expressions: brief seeded blends, held at low intensity.
  let microExpression = {name: 'none', intensity: 0}
  if (microLayer.enabled && microLayer.weight > 0) {
    const interval = Math.max(1, finite(microLayer.settings.intervalSec, 6))
    const duration = Math.max(0.1, finite(microLayer.settings.durationSec, 0.6))
    const {index, local} = eventAt(seed, 401, t, interval)
    if (local <= duration) {
      const name = MICRO_NAMES[Math.floor(aliveHash(seed, 501 + index) * MICRO_NAMES.length) % MICRO_NAMES.length]
      const intensity = (0.15 + 0.25 * aliveHash(seed, 601 + index)) * microLayer.weight * Math.sin(Math.PI * Math.min(1, local / duration))
      microExpression = {name, intensity: Math.max(0, intensity)}
    }
  }
  // Look-at: a slowly drifting viewer point relative to the head.
  let lookAt = {yaw: 0, pitch: 0}
  if (lookAtLayer.enabled && lookAtLayer.weight > 0) {
    const rate = Math.max(0.01, finite(lookAtLayer.settings.driftHz, 0.07))
    lookAt = {
      yaw: finite(lookAtLayer.settings.yawDeg, 8) * lookAtLayer.weight * Math.sin(TAU * rate * t + phase),
      pitch: finite(lookAtLayer.settings.pitchDeg, 4) * lookAtLayer.weight * Math.sin(TAU * rate * 1.7 * t + phase * 0.5),
    }
  }
  // Idle: slow postural drift, distinct from the faster sway.
  let idle = {yaw: 0, pitch: 0, roll: 0}
  if (idleLayer.enabled && idleLayer.weight > 0) {
    const rate = Math.max(0.01, finite(idleLayer.settings.rateHz, 0.09))
    idle = {
      yaw: finite(idleLayer.settings.yawDeg, 2.2) * idleLayer.weight * Math.sin(TAU * rate * t + phase * 0.25),
      pitch: finite(idleLayer.settings.pitchDeg, 1.1) * idleLayer.weight * (0.7 * Math.sin(TAU * rate * 1.3 * t + phase) + 0.3 * Math.sin(TAU * rate * 2.1 * t)),
      roll: finite(idleLayer.settings.rollDeg, 0.8) * idleLayer.weight * Math.sin(TAU * rate * 0.6 * t + phase * 0.75),
    }
  }
  // Speech: a nod beat while an utterance plays.
  let speech = {nod: 0}
  if (speechLayer.enabled && speechLayer.weight > 0) {
    const rate = Math.max(0.5, finite(speechLayer.settings.nodHz, 3.6))
    speech = {nod: finite(speechLayer.settings.nodDeg, 1.2) * speechLayer.weight * Math.max(0, Math.sin(TAU * rate * t + phase * 0.3))}
  }
  return {
    time: t,
    active: {
      breath: breathLayer.enabled && breathLayer.weight > 0,
      blink: blinkLayer.enabled && blinkLayer.weight > 0,
      sway: swayLayer.enabled && swayLayer.weight > 0,
      saccade: saccadeLayer.enabled && saccadeLayer.weight > 0,
      microExpression: microLayer.enabled && microLayer.weight > 0,
      lookAt: lookAtLayer.enabled && lookAtLayer.weight > 0,
      idle: idleLayer.enabled && idleLayer.weight > 0,
      speech: speechLayer.enabled && speechLayer.weight > 0,
    },
    breath,
    blinkL,
    blinkR,
    sway,
    gaze,
    microExpression,
    lookAt,
    idle,
    speech,
  }
}

export function normalizeAliveLayers(input = {}) {
  const out = {}
  for (const name of Object.keys(ALIVE_DEFAULT_LAYERS)) {
    const base = ALIVE_DEFAULT_LAYERS[name]
    const value = input?.[name] ?? {}
    out[name] = {
      enabled: value.enabled ?? base.enabled,
      weight: Math.min(1, Math.max(0, finite(value.weight, base.weight))),
      settings: {...base.settings, ...(value.settings && typeof value.settings === 'object' ? value.settings : {})},
    }
  }
  return out
}
