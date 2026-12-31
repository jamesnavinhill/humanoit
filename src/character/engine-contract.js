// Common CharacterEngine contract (docs/character-engines.md).
//
// One registry entry per editor engine. Metadata is lightweight: listing
// engines or asking about an operation never loads a model or weights.
// Shared UI asks the registry for a capability instead of scattering engine
// id checks. Each entry records, per operation, whether it is available,
// requires an optional package, is unsupported, or is incompatible; plus the
// package requirements where they are known.
//
// Momentum (native Meta Momentum Human Rig, MHR v1.2.2) is registered through
// the same entry point as every other engine: its entry advertises the native
// MHR stack that Phase 2 wired - Canon v2 alias/adapters over the native rig,
// the Handcraft adapter, the deterministic alive -> MHR target and the 72
// native face blendshapes - and marks the unresolved optional studio maps as
// 'requires-package' rather than silently hiding them.

export const CHARACTER_ENGINE_OPERATIONS = Object.freeze([
  'body.parametric',
  'body.pose',
  'body.correctives',
  'face.expressions',
  'rig.canon',
  'rig.handcraft',
  'alive.mhr',
  'studio.skin',
  'wardrobe',
  'hair',
])

export const CHARACTER_ENGINE_SUPPORT = Object.freeze(['available', 'requires-package', 'unsupported', 'incompatible'])

const entry = (support, reason = null, action = null) => Object.freeze({support, reason, action})
const ok = () => entry('available')
const no = (reason) => entry('unsupported', reason)
const needs = (reason, action) => entry('requires-package', reason, action)

const momentumOperations = {
  'body.parametric': ok(),
  'body.pose': ok(),
  'body.correctives': ok(),
  'face.expressions': ok(),
  'rig.canon': ok(),
  'rig.handcraft': ok(),
  'alive.mhr': ok(),
  'studio.skin': needs(
    'Optional momentum.skin / momentum.ao studio maps are not resolved; the Momentum body renders without them.',
    'Add Addons/studio/momentum.skin and Addons/studio/momentum.ao to the local packages.'
  ),
  'wardrobe': no('Momentum has no garment fit yet; the clothing workspace stays off for this engine.'),
  'hair': no('Momentum has no hair or face rig yet.'),
}

const epicOperations = {
  'body.parametric': ok(),
  'body.pose': ok(),
  'body.correctives': ok(),
  'face.expressions': ok(),
  'rig.canon': no('MetaHuman uses its own rig; Canon v2 sits on the native MHR skeleton.'),
  'rig.handcraft': no('Handcraft takes target the native MHR hands through the Canon handcraft adapter.'),
  'alive.mhr': no('Alive is wired to MetaHuman controls on this engine, not to the MHR crosswalk.'),
  'studio.skin': ok(),
  'wardrobe': ok(),
  'hair': ok(),
}

const nonParametric = (name) => ({
  'body.parametric': no(name + ' has no parametric body controls.'),
  'body.pose': no(name + ' has no body pose solver.'),
  'body.correctives': no(name + ' has no MHR pose correctives.'),
  'face.expressions': no(name + ' does not expose the native MHR 72 blendshapes on this path.'),
  'rig.canon': no('Canon v2 aliases and adapters apply to the native MHR skeleton.'),
  'rig.handcraft': no('Handcraft takes target the native MHR hands through the Canon handcraft adapter.'),
  'alive.mhr': no('Alive on MHR targets the native MHR rig and blendshapes.'),
  'studio.skin': no(name + ' uses its own materials.'),
  'wardrobe': no(name + ' has no clothing fit.'),
  'hair': no(name + ' has no hair workspace.'),
})

const DEFINITIONS = [
  {
    id: 'epic', label: 'MetaHuman', icon: 'UserRound',
    copy: 'MetaHuman body, face, rig and wardrobe',
    operations: epicOperations,
  },
  {
    id: 'momentum', label: 'Momentum', icon: 'PersonStanding',
    copy: 'Momentum (native MHR) parametric body, 72 face blendshapes, pose and correctives',
    operations: momentumOperations,
    requirements: {
      'body.parametric': Object.freeze([Object.freeze({package: 'Addons/body/momentum.fmr', label: 'Momentum Human Rig model (42.6 MB)', optional: false})]),
      'body.pose': Object.freeze([Object.freeze({package: 'Addons/body/momentum.fmr', label: 'Momentum Human Rig model (42.6 MB)', optional: false})]),
      'body.correctives': Object.freeze([Object.freeze({package: 'Addons/body/momentum.fmr', label: 'Momentum Human Rig model (42.6 MB)', optional: false})]),
      'face.expressions': Object.freeze([Object.freeze({package: 'Addons/body/momentum.fmr', label: 'Momentum Human Rig model (42.6 MB)', optional: false})]),
      'rig.canon': Object.freeze([Object.freeze({package: 'src/rig/canon-mhr.js', label: 'Canon v2 over native MHR (bundled)', optional: false})]),
      'rig.handcraft': Object.freeze([Object.freeze({package: 'public/body/mhr/handcraft_sample.json', label: 'Handcraft native MHR sample (bundled)', optional: false})]),
      'alive.mhr': Object.freeze([Object.freeze({package: 'src/kernel/standards/alive-mhr.js', label: 'Alive -> MHR crosswalk (bundled)', optional: false})]),
      'studio.skin': Object.freeze([
        Object.freeze({package: 'Addons/studio/momentum.skin', label: 'Momentum skin studio map', optional: true}),
        Object.freeze({package: 'Addons/studio/momentum.ao', label: 'Momentum AO studio map', optional: true}),
      ]),
    },
  },
  {
    id: 'genesis', label: 'Genesis 9', icon: 'PersonStanding',
    copy: 'DAZ Genesis 9 body, GNM face, strand hair and outfits',
    operations: {
      ...nonParametric('Genesis 9'),
      'body.parametric': ok(),
      'face.expressions': ok(),
      'hair': ok(),
      'wardrobe': ok(),
    },
  },
  {
    id: 'daz', label: 'DAZ Studio', icon: 'PersonStanding',
    copy: 'Daz Studio characters exported through the DAZ character bridge',
    operations: {
      ...nonParametric('Daz Studio'),
      'face.expressions': ok(),
      'hair': ok(),
      'wardrobe': ok(),
    },
  },
  {
    id: 'glb', label: 'Local GLB', icon: 'FileBox',
    copy: 'Local GLB characters with their own rig, materials, morphs and clips',
    operations: {
      ...nonParametric('Local GLB'),
      'face.expressions': ok(),
    },
  },
]

function freezeRequirements(requirements) {
  if (!requirements) return Object.freeze({})
  const out = {}
  for (const [operation, list] of Object.entries(requirements)) out[operation] = Object.freeze(list.map((item) => Object.freeze({...item})))
  return Object.freeze(out)
}

function normalizeDefinition(definition) {
  if (!definition || typeof definition.id !== 'string' || !definition.id) throw new Error('Character engine needs an id')
  if (typeof definition.label !== 'string' || !definition.label) throw new Error('Character engine needs a label: ' + definition.id)
  const operations = {}
  for (const operation of CHARACTER_ENGINE_OPERATIONS) {
    const value = definition.operations?.[operation] ?? entry('unsupported', 'Not described for this engine yet.')
    if (!CHARACTER_ENGINE_SUPPORT.includes(value.support)) throw new Error('Invalid support for ' + definition.id + ' / ' + operation + ': ' + value.support)
    operations[operation] = Object.freeze({support: value.support, reason: value.reason ?? null, action: value.action ?? null})
  }
  for (const key of Object.keys(definition.operations ?? {})) {
    if (!CHARACTER_ENGINE_OPERATIONS.includes(key)) throw new Error('Unknown character engine operation: ' + key)
  }
  return Object.freeze({
    id: definition.id,
    label: definition.label,
    copy: definition.copy ?? '',
    icon: definition.icon ?? 'PersonStanding',
    operations: Object.freeze(operations),
    requirements: freezeRequirements(definition.requirements),
  })
}

export function createCharacterEngineRegistry(initial = DEFINITIONS) {
  const byId = new Map()
  const registry = {
    register(definition) {
      const normalized = normalizeDefinition(definition)
      if (byId.has(normalized.id)) throw new Error('Character engine already registered: ' + normalized.id)
      byId.set(normalized.id, normalized)
      return registry
    },
    get(id) {
      return byId.get(id) ?? null
    },
    has(id) {
      return byId.has(id)
    },
    ids() {
      return [...byId.keys()]
    },
    list() {
      return [...byId.values()]
    },
    // Support answer for a menu, keybinding, import, automation call or worker.
    support(id, operation) {
      const engine = byId.get(id)
      if (!engine) return entry('incompatible', 'Unknown character engine: ' + id)
      if (!CHARACTER_ENGINE_OPERATIONS.includes(operation)) return entry('incompatible', 'Unknown operation: ' + operation)
      return engine.operations[operation]
    },
    requirements(id, operation) {
      const engine = byId.get(id)
      if (!engine) return Object.freeze([])
      return engine.requirements[operation] ?? Object.freeze([])
    },
    copy(id) {
      const engine = byId.get(id)
      return engine ? [engine.copy, engine.icon] : ['', 'PersonStanding']
    },
    describe(id) {
      const engine = byId.get(id)
      if (!engine) return null
      const bySupport = Object.fromEntries(CHARACTER_ENGINE_SUPPORT.map((support) => [support, CHARACTER_ENGINE_OPERATIONS.filter((op) => engine.operations[op].support === support)]))
      return {id: engine.id, label: engine.label, copy: engine.copy, operations: engine.operations, requirements: engine.requirements, bySupport}
    },
  }
  for (const definition of initial) registry.register(definition)
  return registry
}

const defaults = createCharacterEngineRegistry(DEFINITIONS)

export function characterEngine(id) {
  return defaults.get(id)
}
export function characterEngineIds() {
  return defaults.ids()
}
export function characterEngineCopy(id) {
  return defaults.copy(id)
}
// Shared operation gate: {support, reason, action} for any engine/operation.
export function characterEngineSupport(id, operation) {
  return defaults.support(id, operation)
}
export function characterEngineRequirements(id, operation) {
  return defaults.requirements(id, operation)
}
export function describeCharacterEngines() {
  return defaults.ids().map((id) => defaults.describe(id))
}
