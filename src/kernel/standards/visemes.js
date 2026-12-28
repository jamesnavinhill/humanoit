// Published viseme vocabularies and their cross-walks.
// Oculus 15 visemes are the output set of OpenFaceFX and HeadAudio;
// VRM 1.0 defines five vowel viseme expressions.
export const OCULUS_VISEMES = Object.freeze(['sil', 'PP', 'FF', 'TH', 'DD', 'kk', 'CH', 'SS', 'nn', 'RR', 'aa', 'E', 'I', 'O', 'U'])
export const VRM_VISEMES = Object.freeze(['aa', 'ih', 'ou', 'ee', 'oh'])

export const VRM_TO_OCULUS = Object.freeze({aa: 'aa', ih: 'I', ou: 'O', ee: 'E', oh: 'O'})

// Spread each Oculus viseme onto the closest VRM vowel visemes.
export const OCULUS_TO_VRM = Object.freeze({
  sil: {}, PP: {ou: 0.5}, FF: {}, TH: {}, DD: {}, kk: {}, CH: {}, SS: {}, nn: {}, RR: {},
  aa: {aa: 1}, E: {ee: 1}, I: {ih: 1}, O: {oh: 1}, U: {ou: 1},
})

export const VISEME_SETS = Object.freeze({
  oculus15: OCULUS_VISEMES,
  vrm5: VRM_VISEMES,
})

export function visemeSetNames(set) {
  const names = VISEME_SETS[set]
  if (!names) throw new Error('Unknown viseme set: ' + set)
  return [...names]
}

export function isViseme(set, value) {
  const names = VISEME_SETS[set]
  return !!names && names.includes(value)
}

// Convert one sparse viseme weight map between sets. Loss is reported: an
// Oculus consonant without a VRM vowel target is dropped and listed.
export function convertVisemeWeights(weights, {from, to}) {
  if (from === to) return {weights: {...weights}, dropped: []}
  if (!VISEME_SETS[from] || !VISEME_SETS[to]) throw new Error('Unknown viseme set')
  const out = {}
  const dropped = []
  for (const [name, value] of Object.entries(weights)) {
    if (!Number.isFinite(value) || value === 0) continue
    if (from === 'vrm5' && to === 'oculus15') {
      out[VRM_TO_OCULUS[name]] = (out[VRM_TO_OCULUS[name]] ?? 0) + value
    } else if (from === 'oculus15' && to === 'vrm5') {
      const mapped = OCULUS_TO_VRM[name] ?? {}
      if (!Object.keys(mapped).length && value > 0) dropped.push(name)
      for (const [target, scale] of Object.entries(mapped)) out[target] = (out[target] ?? 0) + value * scale
    } else {
      throw new Error('Unsupported viseme conversion ' + from + ' -> ' + to)
    }
  }
  return {weights: out, dropped: dropped.sort()}
}
