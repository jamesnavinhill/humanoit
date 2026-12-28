// Provider manifest: one declaration per provider, the only thing the UI
// and AI tools read to learn what a provider offers, what it costs in loss
// and how its assets may be redistributed.
import {z} from 'zod'

export const PROVIDER_KINDS = Object.freeze(['body', 'face', 'rig', 'hair', 'cloth', 'animation', 'retarget', 'speech', 'look', 'deliver'])
export const PROVIDER_STATUSES = Object.freeze(['active', 'fallback', 'planned', 'deprecated', 'excluded'])
export const PROVIDER_ACCESS = Object.freeze(['public', 'local-only', 'restricted'])
export const PROVIDER_RUNTIMES = Object.freeze(['browser', 'worker', 'hybrid', 'offline'])

export const CapabilityName = z.string().regex(/^[a-z][a-z0-9]*(.[a-z0-9]+)+$/).max(80)
export const HashListSchema = z.array(z.string().regex(/^sha256:[0-9a-f]{64}$/)).max(64)

export const ProviderManifestSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9][a-z0-9._-]{0,63}$/),
  name: z.string().min(1).max(120),
  kind: z.enum(PROVIDER_KINDS),
  version: z.string().min(1).max(40),
  status: z.enum(PROVIDER_STATUSES).default('active'),
  source: z.strictObject({
    project: z.string().min(1).max(160),
    commit: z.string().max(64).optional(),
    url: z.string().max(400).optional(),
  }),
  licence: z.string().min(1).max(120),
  access: z.enum(PROVIDER_ACCESS).default('public'),
  weightsSha256: HashListSchema.default([]),
  runtime: z.enum(PROVIDER_RUNTIMES).default('browser'),
  inputs: z.array(z.string().max(80)).max(64).default([]),
  outputs: z.array(z.string().max(80)).max(64).default([]),
  capabilities: z.array(CapabilityName).max(128).default([]),
  lossNotes: z.array(z.string().max(400)).max(64).default([]),
})

export function parseProviderManifest(manifest) {
  return ProviderManifestSchema.parse(manifest)
}

// A provider is its manifest plus optional methods. Nothing else is shared:
// the registry never imports provider code until a capability is requested.
export function defineProvider(manifest, implementation = {}) {
  const parsed = parseProviderManifest(manifest)
  const methods = {}
  for (const [key, value] of Object.entries(implementation)) {
    if (value === undefined) continue
    if (key === 'manifest') throw new Error('Provider implementation cannot override manifest')
    methods[key] = value
  }
  return Object.freeze({manifest: parsed, implemented: Object.keys(methods).length > 0, ...methods})
}
