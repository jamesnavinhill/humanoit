// Job manifests, loss/budget reports and telemetry names. One shape is
// shared by Companion workers, the operation registry and Stage C pipelines.
import {z} from 'zod'
import {AssetRefSchema, AccessSchema, HashSchema, ProviderIdSchema} from '../document/schema.js'
import {canonicalJson, sha256Hex} from '../document/canonical.js'

export const TELEMETRY_EVENTS = Object.freeze({
  operation: 'character.operation',
  jobQueued: 'character.job.queued',
  jobDone: 'character.job.done',
  jobFailed: 'character.job.failed',
  jobCached: 'character.job.cached',
})

export const LossReportSchema = z.strictObject({
  schema: z.literal('human.loss/1'),
  operation: z.string().max(120).optional(),
  provider: z.string().max(80).optional(),
  dropped: z.array(z.strictObject({
    feature: z.string().max(160),
    reason: z.string().max(400),
    severity: z.enum(['info', 'warning', 'significant']).default('warning'),
  })).max(256).default([]),
  notes: z.array(z.string().max(400)).max(64).default([]),
  preservedIn: z.string().max(160).optional(),
})

export function lossReport({operation, provider, dropped = [], notes = [], preservedIn} = {}) {
  return LossReportSchema.parse({
    schema: 'human.loss/1', operation, provider,
    dropped: dropped.map(item => ({severity: 'warning', ...item})),
    notes, preservedIn,
  })
}

export const BudgetReportSchema = z.strictObject({
  schema: z.literal('human.budget/1'),
  metrics: z.record(z.string().max(60), z.number().finite().nonnegative()).default({}),
  limits: z.record(z.string().max(60), z.number().finite().nonnegative()).default({}),
  exceeded: z.array(z.string().max(60)).default([]),
})

export function budgetReport(metrics = {}, limits = {}) {
  const exceeded = Object.keys(limits).filter(key => Number.isFinite(metrics[key]) && metrics[key] > limits[key]).sort()
  return BudgetReportSchema.parse({schema: 'human.budget/1', metrics, limits, exceeded})
}

export const JobInputSchema = z.strictObject({
  hash: HashSchema,
  role: z.string().max(80).default('input'),
})

export const JobManifestSchema = z.strictObject({
  schema: z.literal('human.job/1'),
  id: z.string().min(1).max(120),
  key: z.string().regex(/^[0-9a-f]{64}$/),
  provider: ProviderIdSchema,
  operation: z.string().min(1).max(120),
  params: z.record(z.string().max(120), z.unknown()).default({}),
  inputs: z.array(JobInputSchema).max(128).default([]),
  outputs: z.array(AssetRefSchema).max(128).default([]),
  status: z.enum(['queued', 'running', 'done', 'failed', 'cancelled']).default('queued'),
  access: AccessSchema.default('public'),
  loss: LossReportSchema.optional(),
  budget: BudgetReportSchema.optional(),
  error: z.string().max(600).optional(),
})

// Cache key: provider + operation + params + input hashes (order independent).
export async function jobKey({provider, operation, params = {}, inputs = []}) {
  const normalized = {
    provider, operation, params,
    inputs: inputs.map(input => ({hash: input.hash, role: input.role ?? 'input'}))
      .sort((a, b) => a.hash.localeCompare(b.hash) || a.role.localeCompare(b.role)),
  }
  return sha256Hex(canonicalJson(normalized))
}

export async function createJobManifest({id, provider, operation, params = {}, inputs = [], access = 'public'}) {
  const key = await jobKey({provider, operation, params, inputs})
  return JobManifestSchema.parse({
    schema: 'human.job/1',
    id: id ?? 'job-' + key.slice(0, 12),
    key, provider, operation, params, inputs, access,
  })
}

export function withJobStatus(manifest, status, extra = {}) {
  return JobManifestSchema.parse({...manifest, status, ...extra})
}
