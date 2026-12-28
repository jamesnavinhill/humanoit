// Dual-run adapter between Humanoit's .humanoit project state (version 3)
// and the neutral CharacterDocument v1. This is the only kernel-adjacent
// module that knows legacy engine ids; it is a migration edge, not part of
// the portable kernel. Old projects open and round-trip losslessly: the
// verbatim legacy state lives under extensions.legacy.state and canonical
// edits are overlaid back onto it by toLegacyState().
import {
  CharacterDocumentSchema, createCharacterDocument, SCHEMA_ID, DOCUMENT_VERSION,
} from '../kernel/document/schema.js'
import {canonicalJson} from '../kernel/document/canonical.js'
import {lossReport} from '../kernel/jobs/manifest.js'

export const LEGACY_PROJECT_FORMAT = 'humanoit.project/3'

export const LEGACY_ENGINE_PROVIDERS = Object.freeze({
  epic: 'metahuman-local',
  momentum: 'momentum-local',
  genesis: 'genesis9-local',
  daz: 'daz-local',
  glb: 'gltf',
})

export const LEGACY_ENGINE_ACCESS = Object.freeze({
  epic: 'local-only',
  momentum: 'local-only',
  genesis: 'restricted',
  daz: 'restricted',
  glb: 'public',
})

const PROVIDER_ENGINES = Object.freeze(Object.fromEntries(
  Object.entries(LEGACY_ENGINE_PROVIDERS).map(([engine, provider]) => [provider, engine]),
))

const plain = value => value != null && typeof value === 'object' && !Array.isArray(value)
const clone = value => value === undefined ? undefined : structuredClone(value)
const validId = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/.test(value)
const finite = value => typeof value === 'number' && Number.isFinite(value)
const text = (value, max) => typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined

function compact(object) {
  return Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined))
}

function numericMap(input) {
  const out = {}
  if (!plain(input)) return out
  for (const [key, value] of Object.entries(input)) {
    if (typeof key === 'string' && key.length <= 120 && finite(value)) out[key] = value
  }
  return out
}

function numericBooleanTextMap(input) {
  const out = {}
  if (!plain(input)) return out
  for (const [key, value] of Object.entries(input)) {
    if (typeof key !== 'string' || key.length > 120) continue
    if (finite(value) || typeof value === 'boolean' || (typeof value === 'string' && value.length <= 120)) out[key] = value
  }
  return out
}

function translationsMap(input) {
  const out = {}
  if (!plain(input)) return out
  for (const [key, value] of Object.entries(input)) {
    if (typeof key !== 'string' || key.length > 60) continue
    if (Array.isArray(value) && value.length === 3 && value.every(finite)) out[key] = [...value]
  }
  return out
}

function gazeOf(state, engine) {
  const gaze = engine === 'glb' ? state.glb?.face?.gaze : state.gaze
  if (!plain(gaze) || !finite(gaze.yaw) || !finite(gaze.pitch)) return undefined
  return {yaw: gaze.yaw, pitch: gaze.pitch}
}

function clipsOf(state, engine) {
  if (engine !== 'glb') return []
  const clips = state.glb?.motion?.customClips
  if (!Array.isArray(clips)) return []
  const out = []
  for (const [index, clip] of clips.entries()) {
    if (!plain(clip)) continue
    const id = text(clip.id, 120) ?? text(clip.name, 120) ?? 'clip-' + (index + 1)
    out.push(compact({
      id, name: text(clip.name, 120), source: 'legacy',
      duration: finite(clip.duration) && clip.duration >= 0 ? clip.duration : undefined,
      fps: finite(clip.fps) && clip.fps > 0 ? clip.fps : undefined,
      loop: typeof clip.loop === 'boolean' ? clip.loop : undefined,
      inPlace: typeof clip.inPlace === 'boolean' ? clip.inPlace : undefined,
    }))
    if (out.length >= 4096) break
  }
  return out
}

function garmentsOf(state, engine) {
  if (engine !== 'epic' || !Array.isArray(state.wardrobe?.items)) return []
  const out = []
  for (const [index, item] of state.wardrobe.items.entries()) {
    if (!plain(item)) continue
    const id = (typeof item.id === 'string' && item.id ? item.id : 'garment-' + (index + 1)).slice(0, 80)
    const name = text(item.name, 120) ?? text(item.label, 120) ?? text(item.id, 120) ?? id
    out.push({id, provider: 'humanoit-clothing-atelier', name, kind: 'other', state: {}})
    if (out.length >= 128) break
  }
  return out
}

export function isLegacyProject(input) {
  if (!plain(input) || input.schema) return false
  if (Object.hasOwn(LEGACY_ENGINE_PROVIDERS, input.engine)) return true
  return typeof input.version === 'number' && ('targets' in input || 'glb' in input || 'genesis' in input || 'daz' in input || 'preset' in input)
}

export function legacyEngineOf(state) {
  return Object.hasOwn(LEGACY_ENGINE_PROVIDERS, state?.engine) ? state.engine : 'epic'
}

function legacyProvider(state) {
  const engine = legacyEngineOf(state)
  return LEGACY_ENGINE_PROVIDERS[engine]
}

// .humanoit project state -> CharacterDocument (lossless snapshot kept).
export function fromLegacyProject(state, {id, access} = {}) {
  if (!isLegacyProject(state) && !plain(state)) throw new TypeError('Expected a legacy .humanoit project state object')
  const engine = legacyEngineOf(state)
  const provider = LEGACY_ENGINE_PROVIDERS[engine]
  const snapshot = clone(state)
  const docId = validId(id) ? id : validId(state.id) ? state.id : 'legacy-character'
  const name = text(state.name, 120) ?? 'Untitled'
  const morphs = engine === 'glb' ? numericMap(state.glb?.morphs) : numericMap(state.targets)
  const proportions = engine === 'epic' ? numericMap(state.detail?.proportions) : {}
  const gaze = gazeOf(state, engine)
  const active = engine === 'glb' && typeof state.glb?.face?.expressionChip === 'string' && state.glb.face.expressionChip
    ? state.glb.face.expressionChip.slice(0, 80) : 'neutral'
  const features = engine === 'glb' ? numericBooleanTextMap(state.glb?.face?.features) : {}
  const preset = text(state.preset, 120)
  const pose = {
    preset: text(state.pose, 60) ?? 'relaxed',
    angles: numericMap(state.angles),
    translations: translationsMap(state.translations),
  }
  const lookSettings = plain(state.look) ? clone(state.look) : {}
  const lookShade = plain(state.look) && state.look.shade === 'clay' ? 'clay' : 'studio'
  const dynamics = engine === 'glb'
    ? (plain(state.glb?.dynamics) ? clone(state.glb.dynamics) : (plain(state.dynamics) ? clone(state.dynamics) : {}))
    : (plain(state.dynamics) ? clone(state.dynamics) : {})
  const voice = engine === 'glb' && plain(state.glb?.voice) ? clone(state.glb.voice) : {}
  const document = createCharacterDocument({
    id: docId,
    name,
    access: access ?? LEGACY_ENGINE_ACCESS[engine],
    provenance: {generators: [{provider, operation: 'import.legacy-project', version: '3'}], source: LEGACY_PROJECT_FORMAT},
    identity: compact({provider, base: preset, preset, family: 'realistic'}),
    body: {
      provider,
      ...(preset ? {base: preset} : {}),
      morphs,
      proportions,
      pose,
    },
    expressions: compact({
      provider,
      active,
      ...(gaze ? {gaze} : {}),
      features,
    }),
    rig: {
      provider: engine === 'glb' ? 'gltf' : 'none',
      humanoidSource: 'none',
      humanoid: {},
      clips: clipsOf(state, engine),
    },
    grooms: [],
    garments: garmentsOf(state, engine),
    look: {provider: 'humanoit-studio', preset: lookShade, settings: lookSettings},
    physics: {provider: engine === 'glb' ? 'three-springbone' : 'none', settings: dynamics},
    speech: {provider: null, aligner: null, settings: voice},
    alive: {provider: 'none', seed: 0, layers: {}},
    budgets: {},
    assets: [],
    extensions: {
      legacy: {format: LEGACY_PROJECT_FORMAT, provider, state: snapshot},
    },
  })
  return document
}

function differs(a, b) {
  return canonicalJson(a) !== canonicalJson(b)
}

function baselineOf(snapshot) {
  const document = fromLegacyProject(snapshot)
  return document
}

// CharacterDocument -> .humanoit project state. The legacy snapshot is
// restored and canonical edits made to the document are applied on top.
export function toLegacyState(document) {
  const parsed = CharacterDocumentSchema.parse(document)
  const snapshot = parsed.extensions?.legacy?.state
  if (!plain(snapshot)) throw new Error('Document has no legacy projection (extensions.legacy.state)')
  const state = clone(snapshot)
  const engine = legacyEngineOf(snapshot)
  const baseline = baselineOf(snapshot)

  if (parsed.name !== baseline.name) state.name = parsed.name

  if (differs(parsed.body.morphs, baseline.body.morphs)) {
    if (engine === 'glb') {
      if (!plain(state.glb)) state.glb = {}
      state.glb.morphs = clone(parsed.body.morphs)
    } else {
      state.targets = clone(parsed.body.morphs)
    }
  }
  if (differs(parsed.body.pose, baseline.body.pose)) {
    state.pose = parsed.body.pose.preset
    state.angles = clone(parsed.body.pose.angles)
    state.translations = clone(parsed.body.pose.translations)
  }
  if (engine === 'glb' && plain(state.glb?.face)) {
    if (parsed.expressions.active !== baseline.expressions.active) {
      state.glb.face.expressionChip = parsed.expressions.active
    }
    if (differs(parsed.expressions.features, baseline.expressions.features)) {
      state.glb.face.features = clone(parsed.expressions.features)
    }
    const gaze = parsed.expressions.gaze ?? parsed.body.gaze
    const baseGaze = baseline.expressions.gaze ?? baseline.body.gaze
    if (differs(gaze, baseGaze)) {
      if (gaze) state.glb.face.gaze = {yaw: gaze.yaw, pitch: gaze.pitch}
      else delete state.glb.face.gaze
    }
  }
  if (differs(parsed.look.settings, baseline.look.settings)) {
    state.look = plain(state.look) ? {...clone(state.look), ...clone(parsed.look.settings)} : clone(parsed.look.settings)
  }
  return state
}

// One-call migration used by the document.migrate operation and tests.
export function migrateLegacyProject(state, options = {}) {
  const document = fromLegacyProject(state, options)
  const loss = lossReport({
    operation: 'document.migrate',
    provider: document.identity.provider,
    preservedIn: 'extensions.legacy.state',
    dropped: [],
    notes: [
      'Legacy .humanoit project state is preserved verbatim under extensions.legacy.state for a lossless dual-run round-trip.',
      'Canonical fields mirror the portable subset: name, access, identity, body morphs and pose, expression active/features/gaze, look settings, garment and clip summaries.',
      'Garment ids and clip summaries are read-only mirrors until the clothing and animation providers move onto the document in U4/U5.',
    ],
  })
  return {document, loss, steps: [LEGACY_PROJECT_FORMAT + ' -> ' + SCHEMA_ID]}
}

export const LEGACY_SCHEMA = Object.freeze({schema: SCHEMA_ID, version: DOCUMENT_VERSION})
