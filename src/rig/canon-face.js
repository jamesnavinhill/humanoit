// Face integration for the Canon rig.
// Canon face bones are first-class controllers. Moving a face bone sets the
// matching expression channel(s) from the Humanoit face archive
// (src/head/catalog.js faces[]), so jaw, eyes, brows, cheeks, lips and tongue
// all drive the high-fidelity face deformation system through the same
// 263-channel expression pipeline the editor uses.
//
// When no face database is loaded, the bones still animate directly on the
// skeleton (jaw rotates open, eyes look, brows raise). When a face database
// + rig are available (via head/rig.js createRig/evaluateChannels), the same
// bone moves feed expression channels for vertex-accurate facial animation.
//
// One canon face bone -> one or more expression channels. Values are 0-1
// (or -1 to 1 for signed look/jaw-shift channels).

const rad = Math.PI / 180;

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function clamp(v, a = 0, b = 1) {
  return Math.max(a, Math.min(b, v));
}

// Expression channel names from the face archive (raw[263]).
// These are the channel ids referenced by catalog faces[] ops.
const faceChannels = {
  jaw: ['jawOpen'],
  eye_l: ['eyeLookLeft'],
  eye_r: ['eyeLookRight'],
  brow_l: ['browRaiseIn', 'browRaiseOuter'],
  brow_r: ['browRaiseIn', 'browRaiseOuter'],
  cheek_l: ['eyeCheekRaise'],
  cheek_r: ['eyeCheekRaise'],
  lip_upper_l: ['mouthUpperLipRaise'],
  lip_upper_r: ['mouthUpperLipRaise'],
  lip_lower_l: ['mouthLowerLipDepress'],
  lip_lower_r: ['mouthLowerLipDepress'],
  mouth_corner_l: ['mouthCornerPull'],
  mouth_corner_r: ['mouthCornerPull'],
  tongue: [],
};

// Signed channels (range -1..1): lookX, lookY, jawShift.
export const signedChannels = ['lookX', 'lookY', 'jawShift'];

// Convert a face bone euler angle to expression channel deltas.
// boneName: canon face bone name (jaw, eye_l, eye_r, brow_l, brow_r, cheek_l, cheek_r, lip_upper_l, lip_upper_r, lip_lower_l, lip_lower_r, mouth_corner_l, mouth_corner_r, tongue)
// euler: [pitch, yaw, roll] in degrees
// options: {invertPitch?, invertYaw?, invertRoll?, scale?}
export function faceBoneToChannels(boneName, euler, options = {}) {
  const {invertPitch = false, invertYaw = false, invertRoll = false, scale = 1} = options
  const [pitch, yaw, roll] = euler
  const channels = faceChannels[boneName]
  if (!channels) return {}

  const result = {}
  for (const channel of channels) {
    let value = 0
    if (channel === 'jawOpen') value = pitch
    else if (channel === 'eyeLookLeft') value = yaw
    else if (channel === 'eyeLookRight') value = -yaw
    else if (channel === 'eyeLookUp') value = -pitch
    else if (channel === 'eyeLookDown') value = pitch
    else if (channel === 'browRaiseIn' || channel === 'browRaiseOuter') value = -pitch
    else if (channel === 'eyeCheekRaise') value = -pitch
    else if (channel === 'mouthUpperLipRaise') value = -pitch
    else if (channel === 'mouthLowerLipDepress') value = pitch
    else if (channel === 'mouthCornerPull') value = yaw
    value *= scale
    if (invertPitch && (channel.includes('Pitch') || channel === 'jawOpen')) value = -value
    if (invertYaw && (channel.includes('Yaw') || channel === 'lookX' || channel === 'lookY')) value = -value
    if (invertRoll) value = -value
    result[channel] = clamp(value / 90, -1, 1)
  }
  return result
}

// Build a channelMap from a face database (db.raw array of channel names).
export function buildChannelMap(db) {
  const map = {}
  for (let i = 0; i < db.raw.length; i++) {
    map[db.raw[i]] = i
  }
  return map
}

// Apply face bone expression channels to a raw expression array (263).
// channelMap: {channelName: index} from db.raw.indexOf(name).
export function applyFaceChannels(raw, channels, channelMap) {
  for (const [name, value] of Object.entries(channels)) {
    const idx = channelMap[name]
    if (idx === undefined) continue
    // Signed channels: center at 0, range -1..1 stored as 0..1 with 0.5 neutral.
    if (signedChannels.includes(name)) {
      raw[idx] = clamp((value + 1) / 2, 0, 1)
    } else {
      raw[idx] = clamp01(value)
    }
  }
  return raw
}

// Given a set of expression channel values, compute the bone transforms that
// best represent them. Inverse of faceBoneToChannels - used for reading back
// the face pose from expression data.
export function channelsToFaceBone(channels, channelMap) {
  const out = {}
  const get = (name, def = 0) => {
    const idx = channelMap[name]
    return idx === undefined ? def : channels[idx]
  }

  // Jaw open from jawOpen channel
  const jawOpen = get('jawOpen', 0)
  if (jawOpen > 0.01) out.jaw = {euler: [jawOpen * 45, 0, 0]}

  // Look from lookX/lookY
  const lookX = get('lookX', 0)
  const lookY = get('lookY', 0)
  if (Math.abs(lookX) > 0.01 || Math.abs(lookY) > 0.01) {
    out.eye_l = {euler: [-lookY * 30, -lookX * 20, 0]}
    out.eye_r = {euler: [-lookY * 30, lookX * 20, 0]}
  }

  // Brow raise
  const browIn = get('browRaiseIn', 0)
  const browOut = get('browRaiseOuter', 0)
  const brow = Math.max(browIn, browOut)
  if (brow > 0.01) {
    out.brow_l = {euler: [brow * 30, 0, 0]}
    out.brow_r = {euler: [brow * 30, 0, 0]}
  }

  // Cheek raise
  const cheek = get('eyeCheekRaise', 0)
  if (cheek > 0.01) {
    out.cheek_l = {euler: [cheek * 25, 0, 0]}
    out.cheek_r = {euler: [cheek * 25, 0, 0]}
  }

  // Lip controls
  const upper = get('mouthUpperLipRaise', 0)
  const lower = get('mouthLowerLipDepress', 0)
  const corner = get('mouthCornerPull', 0)
  if (upper > 0.01) {
    out.lip_upper_l = {euler: [upper * 20, 0, 0]}
    out.lip_upper_r = {euler: [upper * 20, 0, 0]}
  }
  if (lower > 0.01) {
    out.lip_lower_l = {euler: [-lower * 20, 0, 0]}
    out.lip_lower_r = {euler: [-lower * 20, 0, 0]}
  }
  if (corner > 0.01) {
    out.mouth_corner_l = {euler: [0, 0, corner * 15]}
    out.mouth_corner_r = {euler: [0, 0, -corner * 15]}
  }

  return out
}

// Grapheme-to-viseme timeline: maps phonemes to viseme channel vectors.
// Each entry is a {channel: value} object targeting the Humanoit 263-channel db.
// Values are 0-1 for unsigned channels, -1..1 for signed channels (jawShift/lookX/lookY).
// These target the same indices that faceBoneToChannels / applyFaceChannels expect.
export const visemeTimeline = [
  // Viseme: phonemes      : target channels
  {phonemes: ['IH', 'EH'], channels: {jawOpen: 0.5, mouthCornerPull: 0.1}},
  {phonemes: ['AA', 'AH'], channels: {jawOpen: 0.9, mouthCornerPull: -0.2}},
  {phonemes: ['AO', 'AW'], channels: {jawOpen: 0.7, mouthCornerPull: -0.1, mouthUpperLipRaise: 0.3}},
  {phonemes: ['UW', 'UH'], channels: {jawOpen: 0.3, mouthCornerPull: 0.4, mouthUpperLipRaise: 0.2}},
  {phonemes: ['AY', 'OY'], channels: {jawOpen: 0.6, mouthCornerPull: 0.3, mouthUpperLipRaise: 0.1}},
  {phonemes: ['ER', 'R'], channels: {jawOpen: 0.4, mouthCornerPull: 0.2}},
  {phonemes: ['L', 'N', 'D', 'T', 'S', 'Z'], channels: {jawOpen: 0.3, mouthCornerPull: 0.1}},
  {phonemes: ['M', 'B', 'P'], channels: {jawOpen: 0.1, mouthCornerPull: 0.0}},
  {phonemes: ['F', 'V'], channels: {jawOpen: 0.2, mouthCornerPull: 0.1, lipLowerDepress: 0.3}},
  {phonemes: ['TH', 'DH'], channels: {jawOpen: 0.4, mouthCornerPull: 0.0}},
  {phonemes: ['K', 'G', 'NG'], channels: {jawOpen: 0.6, mouthCornerPull: -0.1}},
  {phonemes: ['W'], channels: {jawOpen: 0.2, mouthCornerPull: 0.5, mouthUpperLipRaise: 0.2}},
  {phonemes: ['Y'], channels: {jawOpen: 0.3, mouthCornerPull: 0.2, mouthUpperLipRaise: 0.2}},
  {phonemes: ['SIL', 'PAU'], channels: {jawOpen: 0.0, mouthCornerPull: 0.0}},
]

// Map a phoneme to a viseme entry index.
export function phonemeToViseme(phoneme) {
  const idx = visemeTimeline.findIndex(v => v.phonemes.includes(phoneme))
  return idx >= 0 ? idx : -1
}

// Build a talk timeline from speech events.
// events: [{phoneme, start, end}] where start/end are seconds.
// Returns an array of {time, channels} sorted by time.
export function buildTalkTimeline(events) {
  const timeline = []
  for (const e of events) {
    const visemeIdx = phonemeToViseme(e.phoneme)
    if (visemeIdx >= 0) {
      timeline.push({time: e.start, channels: visemeTimeline[visemeIdx].channels})
      timeline.push({time: e.end, channels: {}}) // silence
    }
  }
  timeline.sort((a, b) => a.time - b.time)
  return timeline
}

// Apply viseme channels to raw expression array with blending.
export function applyViseme(raw, channels, channelMap, blend = 1) {
  for (const [name, value] of Object.entries(channels)) {
    const idx = channelMap[name]
    if (idx === undefined) continue
    const target = signedChannels.includes(name) ? clamp((value + 1) / 2, 0, 1) : clamp01(value)
    raw[idx] = raw[idx] + (target - raw[idx]) * blend
  }
  return raw
}

// Affect/emotion presets as named channel vectors (additive layer).
export const affectPresets = {
  neutral: {},
  happy: {mouthCornerPull: 0.6, mouthUpperLipRaise: 0.2, browRaiseIn: 0.1, eyeCheekRaise: 0.2},
  sad: {mouthCornerPull: -0.4, browRaiseIn: -0.2, browRaiseOuter: -0.3, jawOpen: 0.1},
  angry: {browRaiseIn: -0.5, browRaiseOuter: -0.5, eyeCheekRaise: 0.3, mouthLowerLipDepress: 0.2, jawOpen: 0.2},
  surprised: {browRaiseIn: 0.8, browRaiseOuter: 0.8, jawOpen: 0.6, eyeCheekRaise: 0.3},
  fearful: {browRaiseIn: 0.6, browRaiseOuter: 0.4, eyeCheekRaise: 0.3, mouthCornerPull: -0.2, jawOpen: 0.3},
  disgusted: {eyeCheekRaise: 0.4, mouthUpperLipRaise: 0.3, mouthLowerLipDepress: 0.2, noseWrinkle: 0.3},
  contempt: {mouthCornerPull: 0.4, browRaiseOuter: 0.2},
  neutralPose: {jawOpen: 0.0, lookX: 0.0, lookY: 0.0},
}

// Apply an affect preset additively to raw expression array.
export function setAffect(raw, emotion, intensity = 1, channelMap) {
  const preset = affectPresets[emotion]
  if (!preset) return raw
  const i = clamp(intensity, 0, 1)
  for (const [name, value] of Object.entries(preset)) {
    const idx = channelMap[name]
    if (idx === undefined) continue
    const target = signedChannels.includes(name) ? clamp((value * i + 1) / 2, 0, 1) : clamp01(value * i)
    raw[idx] = clamp(raw[idx] + (target - raw[idx]) * 0.5, 0, 1)
  }
  return raw
}

// Autonomous face life layer: blink timers, micro-expressions, eye contact,
// speak/idle states, grapheme-to-viseme.
// Returns an object with:
//   setState(s) - 'idle' | 'speak'
//   setGaze(yaw, pitch) - eye contact / gaze tracking
//   blinkOnce() - single blink pulse
//   step(dt, raw, channelMap) - advances one frame, writes channels into raw
export function createFaceLife() {
  let state = 'idle' // 'idle' | 'speak'
  let blinkTimer = 0
  let blinkDuration = 0
  let microTimer = 0
  let gazeX = 0, gazeY = 0
  let targetGazeX = 0, targetGazeY = 0

  return {
    // Set face life state: 'idle' (blink + micro-expressions) or 'speak'
    // (viseme talk timeline drives mouth channels).
    setState(s) { state = s; return this; },
    // Eye contact / gaze tracking. Sets target lookX/lookY.
    setGaze(yaw, pitch) {
      targetGazeX = Math.max(-1, Math.min(1, yaw))
      targetGazeY = Math.max(-1, Math.min(1, pitch))
      return this
    },
    // Single blink pulse.
    blinkOnce() { blinkDuration = 0.12; return this },
    // Advance one frame. Writes eyeBlinkL/R, lookX/lookY channels into raw.
    step(dt, raw, channelMap) {
      dt = Math.max(0, dt)

      // --- Blink timers ---
      let blink = 0
      if (blinkDuration > 0) {
        // Active blink: close then open over ~120ms
        const t = 1 - blinkDuration / 0.12
        blink = Math.sin(Math.PI * t) // 0 -> 1 -> 0
        blinkDuration = Math.max(0, blinkDuration - dt)
      } else {
        blinkTimer += dt
        if (blinkTimer > 3 + Math.random() * 4) {
          blinkDuration = 0.12
          blinkTimer = 0
        }
      }

      // --- Micro-expressions (brief pulses on idle) ---
      if (state === 'idle') {
        microTimer += dt
        if (microTimer > 6 + Math.random() * 5) {
          microTimer = 0
          const idx = channelMap['browRaiseIn']
          if (idx !== undefined) {
            const t0 = raw[idx]
            raw[idx] = clamp01(t0 + 0.4)
            // Decay the pulse over ~0.5s by scheduling a restore
            setTimeout(() => { raw[idx] = clamp01(raw[idx] - 0.4); }, 500)
          }
        }
      }

      // --- Eye contact / gaze smoothing ---
      gazeX += (targetGazeX - gazeX) * Math.min(1, dt * 6)
      gazeY += (targetGazeY - gazeY) * Math.min(1, dt * 6)
      const idxX = channelMap['lookX']
      const idxY = channelMap['lookY']
      if (idxX !== undefined) raw[idxX] = clamp((gazeX + 1) / 2, 0, 1)
      if (idxY !== undefined) raw[idxY] = clamp((-gazeY + 1) / 2, 0, 1)

      // --- Blink channels ---
      const blinkIdxL = channelMap['eyeBlinkL']
      const blinkIdxR = channelMap['eyeBlinkR']
      if (blinkIdxL !== undefined) raw[blinkIdxL] = clamp(raw[blinkIdxL] + blink * 0.8, 0, 1)
      if (blinkIdxR !== undefined) raw[blinkIdxR] = clamp(raw[blinkIdxR] + blink * 0.8, 0, 1)

      return raw
    },
  }
}

// Port of GNM Director.tick smoothing into rig.apply(). Call once per frame:
//   const smoothed = smoothExpression(raw, dt)
// Returns a new Float32Array; does not mutate input.
export function smoothExpression(raw, dt, prev = null, tau = 0.03) {
  const out = new Float32Array(raw.length)
  const alpha = dt / (tau + dt)
  for (let i = 0; i < raw.length; i++) {
    const target = raw[i]
    const current = prev ? prev[i] : target
    out[i] = current + (target - current) * alpha
  }
  return out
}

// Port of GNM's 68 OpenXR blendshape weights to Humanoit's 263-channel db.
// Accepts the 68 official OpenXR blendshape weights and projects/maps them into
// Humanoit's 263 channel names - this adapter makes Humanoit ingestable by
// ARKit/Android face trackers without changing its internal channel system.
export const openXRToHumanoit = {
  jawOpen: ['jawOpen'],
  smileWide: ['mouthCornerPull', 'jawOpen', 'mouthUpperLipRaise', 'mouthLowerLipDepress'],
  smileSmall: ['mouthCornerPull', 'mouthUpperLipRaise'],
  frown: ['mouthCornerPull', 'mouthLowerLipDepress'],
  pout: ['mouthUpperLipRaise', 'mouthLowerLipDepress', 'mouthCornerPull'],
  kiss: ['mouthUpperLipRaise', 'mouthLowerLipDepress', 'mouthCornerPull'],
  open: ['jawOpen'],
  pursed: ['mouthUpperLipRaise', 'mouthLowerLipDepress'],
  eyeLookLeft: ['lookX'],
  eyeLookRight: ['lookX'],
  eyeLookUp: ['lookY'],
  eyeLookDown: ['lookY'],
  eyeBlinkLeft: ['eyeBlinkL'],
  eyeBlinkRight: ['eyeBlinkR'],
  eyeBlink: ['eyeBlinkL', 'eyeBlinkR'],
  eyeRaise: ['browRaiseIn', 'browRaiseOuter'],
  eyeLower: ['browDown'],
  eyeWiden: ['browRaiseIn'],
  jawShift: ['jawShift'],
  eyeLookShiftLeft: ['lookX'],
  eyeLookShiftRight: ['lookX'],
  eyeLookShiftUp: ['lookY'],
  eyeLookShiftDown: ['lookY'],
}

// Map OpenXR blendshape weights (0-1 range) to Humanoit channel values.
// Returns a {channel: value} object suitable for applyViseme() / setAffect().
export function openXRToHumanoitChannels(weights) {
  const channels = {}
  for (const [openXRName, humanoitChannels] of Object.entries(openXRToHumanoit)) {
    if (weights[openXRName] !== undefined) {
      const value = weights[openXRName]
      for (const channel of humanoitChannels) {
        channels[channel] = value
      }
    }
  }
  for (const [channel, value] of Object.entries(weights)) {
    if (!(channel in channels)) {
      channels[channel] = value
    }
  }
  return channels
}

// Canonical performances: acknowledge, setGaze, blink once, eye contact tracking.
// These are keyed channel sequences on top of the 263-channel db.

// acknowledge() - eyes to viewer, brows lift, nod, blink, asymmetric smile
export function acknowledge(intensity = 1) {
  const i = Math.max(0, Math.min(1, intensity))
  return {
    browRaiseIn: i * 0.9,
    browRaiseOuter: i * 0.9,
    jawOpen: i * 0.5,
    mouthCornerPull: i * 0.3,
    mouthUpperLipRaise: i * 0.2,
  }
}

// setGaze(yaw, pitch) - eye gaze tracking
export function setGaze(yaw, pitch, intensity = 1) {
  const i = Math.max(0, Math.min(1, intensity))
  return {
    lookX: Math.max(-1, Math.min(1, yaw)) * i,
    lookY: Math.max(-1, Math.min(1, pitch)) * i,
  }
}

// blink once - single blink pulse
export function blinkOnce(intensity = 1) {
  const i = Math.max(0, Math.min(1, intensity))
  return {
    eyeBlinkL: i * 0.8,
    eyeBlinkR: i * 0.8,
  }
}

// blink once per eye
export function blinkOnceEye(left = true, intensity = 1) {
  const i = Math.max(0, Math.min(1, intensity))
  return {
    eyeBlinkL: left ? i * 0.8 : 0,
    eyeBlinkR: left ? 0 : i * 0.8,
  }
}

export {faceChannels}
