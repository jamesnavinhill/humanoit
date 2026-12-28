// Companion job envelope helpers. Companion executes local/offline jobs; the
// kernel owns the manifest, key and reply verification so a headless run and
// an in-browser run share one contract.
import {z} from 'zod'
import {JobManifestSchema, JobInputSchema, LossReportSchema, BudgetReportSchema} from './manifest.js'
import {AssetRefSchema, HashSchema, ProviderIdSchema, AccessSchema} from '../document/schema.js'
import {assetHash} from '../document/canonical.js'

export const COMPANION_JOB_API = 1

export const CompanionJobRequestSchema = z.strictObject({
  api: z.literal(COMPANION_JOB_API),
  id: z.string().min(1).max(120),
  key: z.string().regex(/^[0-9a-f]{64}$/),
  provider: ProviderIdSchema,
  operation: z.string().min(1).max(120),
  params: z.record(z.string().max(120), z.unknown()).default({}),
  inputs: z.array(JobInputSchema).max(128).default([]),
  access: AccessSchema.default('public'),
})

export const CompanionJobReplySchema = z.strictObject({
  id: z.string().min(1).max(120),
  key: z.string().regex(/^[0-9a-f]{64}$/),
  status: z.enum(['queued', 'running', 'done', 'failed', 'cancelled']),
  outputs: z.array(AssetRefSchema).max(128).default([]),
  loss: LossReportSchema.optional(),
  budget: BudgetReportSchema.optional(),
  error: z.string().max(600).optional(),
})

export function toCompanionJobRequest(manifest) {
  const parsed = JobManifestSchema.parse(manifest)
  return CompanionJobRequestSchema.parse({
    api: COMPANION_JOB_API, id: parsed.id, key: parsed.key, provider: parsed.provider,
    operation: parsed.operation, params: parsed.params, inputs: parsed.inputs, access: parsed.access,
  })
}

export function parseCompanionJobReply(reply) {
  return CompanionJobReplySchema.parse(reply)
}

export function assertCompanionReplyMatches(manifest, reply) {
  const job = JobManifestSchema.parse(manifest)
  const parsed = parseCompanionJobReply(reply)
  if (parsed.id !== job.id || parsed.key !== job.key) throw new Error('Companion reply does not match the job manifest')
  return parsed
}

// Verify returned bytes against an output asset descriptor.
export async function verifyJobOutput(bytes, asset) {
  const parsed = AssetRefSchema.parse(asset)
  const actual = await assetHash(bytes)
  return {ok: actual === parsed.hash && bytes.length === parsed.bytes, expected: parsed.hash, actual, bytes: bytes.length}
}

export const companionJobHash = HashSchema
