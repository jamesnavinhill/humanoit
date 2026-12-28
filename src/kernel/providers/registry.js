// Capability registry: providers are discovered by id, kind or capability.
// Lists are sorted deterministically (status rank, then id) so AI tools and
// tests observe a stable order.
import {parseProviderManifest, PROVIDER_KINDS} from './manifest.js'

const STATUS_RANK = {active: 0, fallback: 1, planned: 2, deprecated: 3, excluded: 4}

function normalize(provider) {
  if (!provider || typeof provider !== 'object') throw new TypeError('Provider must be an object')
  if (provider.manifest !== undefined) {
    const {manifest, implemented, ...rest} = provider
    const parsed = parseProviderManifest(manifest)
    return Object.freeze({...rest, manifest: parsed, implemented: implemented ?? Object.keys(rest).length > 0})
  }
  return Object.freeze({manifest: parseProviderManifest(provider), implemented: false})
}

const byStatusThenId = (a, b) =>
  (STATUS_RANK[a.manifest.status] ?? 9) - (STATUS_RANK[b.manifest.status] ?? 9) ||
  a.manifest.id.localeCompare(b.manifest.id)

export function createProviderRegistry(initial = []) {
  const byId = new Map()
  const allProviders = () => [...byId.values()].sort(byStatusThenId)
  const registry = {
    register(provider) {
      const normalized = normalize(provider)
      const id = normalized.manifest.id
      if (byId.has(id)) throw new Error('Provider already registered: ' + id)
      byId.set(id, normalized)
      return registry
    },
    registerAll(providers) {
      for (const provider of providers) registry.register(provider)
      return registry
    },
    get(id) {
      return byId.get(id) ?? null
    },
    has(id) {
      return byId.has(id)
    },
    require(id) {
      const provider = byId.get(id)
      if (!provider) throw new Error('Unknown provider: ' + id)
      return provider
    },
    list({kind, status} = {}) {
      if (kind !== undefined && !PROVIDER_KINDS.includes(kind)) throw new Error('Unknown provider kind: ' + kind)
      return allProviders()
        .filter(provider => (kind === undefined || provider.manifest.kind === kind) && (status === undefined || provider.manifest.status === status))
        .map(provider => provider.manifest)
    },
    manifests() {
      return allProviders().map(provider => provider.manifest)
    },
    implementations() {
      return allProviders().filter(provider => provider.implemented)
    },
    byKind(kind) {
      return registry.implementations().filter(provider => provider.manifest.kind === kind)
    },
    byCapability(capability) {
      return registry.implementations().filter(provider => provider.manifest.capabilities.includes(capability))
    },
    capabilityIndex({implementedOnly = false} = {}) {
      const index = {}
      const providers = implementedOnly ? registry.implementations() : allProviders()
      for (const provider of providers) {
        for (const capability of provider.manifest.capabilities) {
          ;(index[capability] ??= []).push(provider.manifest.id)
        }
      }
      return Object.fromEntries(Object.keys(index).sort().map(capability => [capability, [...new Set(index[capability])].sort()]))
    },
    describe(id) {
      const provider = registry.require(id)
      return {manifest: provider.manifest, implemented: provider.implemented}
    },
    size() {
      return byId.size
    },
  }
  for (const provider of initial) registry.register(provider)
  return registry
}
