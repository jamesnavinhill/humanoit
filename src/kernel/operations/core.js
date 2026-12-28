// Core kernel operations: document lifecycle, provider discovery and
// capability inspection. Every handler is pure except providers.list and
// character.capabilities, which read the registry passed in ctx.providers.
import {z} from 'zod'
import {defineOperation} from './registry.js'
import {OperationError, OperationErrorCodes, operationIssues} from './errors.js'
import {
  CharacterDocumentSchema, SCHEMA_ID, DOCUMENT_VERSION, AccessSchema, createCharacterDocument, safeParseDocument, documentIssues,
} from '../document/schema.js'
import {documentHash} from '../document/canonical.js'
import {migrateDocument, isCharacterDocumentLike, MigrationError} from '../document/migrations.js'
import {documentCapabilities, summarizeDocument} from '../document/capabilities.js'
import {ProviderManifestSchema, PROVIDER_KINDS, PROVIDER_STATUSES} from '../providers/manifest.js'
import {createProviderRegistry} from '../providers/registry.js'
import {createDefaultProviderRegistry} from '../providers/index.js'
import {LossReportSchema, lossReport} from '../jobs/manifest.js'

const providersOf = ctx => ctx?.providers ?? createDefaultProviderRegistry()

const DocumentInput = z.strictObject({document: z.unknown()})

function requireDocument(input) {
  const parsed = safeParseDocument(input.document)
  if (!parsed.success) throw new OperationError(OperationErrorCodes.INVALID_INPUT, 'CharacterDocument failed validation', documentIssues(parsed.error))
  return parsed.data
}

const IssueSchema = z.strictObject({path: z.string(), message: z.string()})

const DocumentSummarySchema = z.strictObject({
  schema: z.literal(SCHEMA_ID),
  version: z.literal(DOCUMENT_VERSION),
  id: z.string(),
  name: z.string(),
  access: z.enum(['public', 'local-only', 'restricted']),
  providers: z.strictObject({
    identity: z.string().nullable(), body: z.string().nullable(), expressions: z.string().nullable(),
    rig: z.string().nullable(), look: z.string().nullable(), speech: z.string().nullable(),
    aligner: z.string().nullable(), physics: z.string().nullable(),
  }),
  counts: z.strictObject({
    grooms: z.number().int().nonnegative(), garments: z.number().int().nonnegative(), assets: z.number().int().nonnegative(),
    morphs: z.number().int().nonnegative(), expressionWeights: z.number().int().nonnegative(), clips: z.number().int().nonnegative(),
    humanoidBones: z.number().int().nonnegative(), utterances: z.number().int().nonnegative(), aliveLayers: z.number().int().nonnegative(),
  }),
  capabilities: z.array(z.string()),
})

const HashOutput = z.strictObject({
  algorithm: z.literal('sha256'),
  encoding: z.literal('hex'),
  canonical: z.literal('json'),
  hash: z.string().regex(/^[0-9a-f]{64}$/),
})

export function createCoreOperations() {
  return [
    defineOperation({
      id: 'document.validate',
      title: 'Validate a character document',
      description: 'Validate a human.character/1 document and list schema issues without throwing.',
      capability: 'document',
      kind: 'query',
      readOnly: true,
      input: DocumentInput,
      output: z.strictObject({
        valid: z.boolean(),
        schema: z.literal(SCHEMA_ID),
        version: z.literal(DOCUMENT_VERSION),
        issues: z.array(IssueSchema),
      }),
      handler(args) {
        const parsed = safeParseDocument(args.document)
        if (parsed.success) return {valid: true, schema: SCHEMA_ID, version: DOCUMENT_VERSION, issues: []}
        return {valid: false, schema: SCHEMA_ID, version: DOCUMENT_VERSION, issues: documentIssues(parsed.error)}
      },
    }),

    defineOperation({
      id: 'document.inspect',
      title: 'Inspect a character document',
      description: 'Validate a character document, summarise its providers, counts, capabilities and return its canonical SHA-256 hash.',
      capability: 'document',
      kind: 'query',
      readOnly: true,
      input: DocumentInput,
      output: DocumentSummarySchema.extend({hash: z.string().regex(/^[0-9a-f]{64}$/)}),
      async handler(args) {
        const document = requireDocument(args)
        return {...summarizeDocument(document), hash: await documentHash(document)}
      },
    }),

    defineOperation({
      id: 'document.hash',
      title: 'Hash a character document',
      description: 'Return the canonical JSON SHA-256 hash of a valid character document.',
      capability: 'document',
      kind: 'query',
      readOnly: true,
      input: DocumentInput,
      output: HashOutput,
      async handler(args) {
        const document = requireDocument(args)
        return {algorithm: 'sha256', encoding: 'hex', canonical: 'json', hash: await documentHash(document)}
      },
    }),

    defineOperation({
      id: 'document.create',
      title: 'Create a character document',
      description: 'Create a new human.character/1 document with canonical defaults.',
      capability: 'document',
      kind: 'command',
      readOnly: false,
      undo: 'none',
      input: z.strictObject({
        id: z.string().min(1).max(120).regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/),
        name: z.string().min(1).max(120),
        access: AccessSchema.optional(),
      }),
      output: z.strictObject({document: CharacterDocumentSchema}),
      handler(args) {
        return {document: createCharacterDocument({id: args.id, name: args.name, ...(args.access ? {access: args.access} : {})})}
      },
    }),

    defineOperation({
      id: 'document.migrate',
      title: 'Migrate to a character document',
      description: 'Migrate a versioned human.character document or a legacy .humanoit project (through ctx.legacy) to the current CharacterDocument.',
      capability: 'document',
      kind: 'command',
      readOnly: false,
      undo: 'none',
      input: z.strictObject({input: z.unknown()}),
      output: z.strictObject({
        document: CharacterDocumentSchema,
        source: z.enum(['document', 'legacy']),
        changed: z.boolean(),
        steps: z.array(z.string()),
        loss: LossReportSchema.nullable(),
      }),
      handler(args, ctx) {
        if (isCharacterDocumentLike(args.input)) {
          try {
            const result = migrateDocument(args.input)
            return {document: result.document, source: 'document', changed: result.changed, steps: result.steps, loss: null}
          } catch (error) {
            if (error instanceof MigrationError) throw new OperationError(OperationErrorCodes.INVALID_INPUT, error.message, error.issues ?? error.details)
            throw error
          }
        }
        const legacy = ctx?.legacy
        if (legacy?.migrateLegacyProject) {
          const result = legacy.migrateLegacyProject(args.input)
          return {
            document: result.document, source: 'legacy', changed: true,
            steps: result.steps ?? ['legacy-project->human.character/1'],
            loss: result.loss ?? null,
          }
        }
        if (legacy?.fromLegacyProject) {
          const document = legacy.fromLegacyProject(args.input)
          return {
            document, source: 'legacy', changed: true, steps: ['legacy-project->human.character/1'],
            loss: lossReport({operation: 'document.migrate', provider: 'legacy', notes: ['Imported through the injected legacy adapter.']}),
          }
        }
        throw new OperationError(OperationErrorCodes.ADAPTER_MISSING, 'No legacy adapter is configured for this input; pass ctx.legacy.fromLegacyProject.')
      },
    }),

    defineOperation({
      id: 'providers.list',
      title: 'List providers',
      description: 'List registered providers (manifest only), optionally filtered by kind, capability or status.',
      capability: 'providers',
      kind: 'query',
      readOnly: true,
      input: z.strictObject({
        kind: z.enum(PROVIDER_KINDS).optional(),
        capability: z.string().max(80).optional(),
        status: z.enum(PROVIDER_STATUSES).optional(),
      }),
      output: z.strictObject({providers: z.array(ProviderManifestSchema), total: z.number().int().nonnegative()}),
      handler(args, ctx) {
        const registry = providersOf(ctx)
        const providers = registry.list({kind: args.kind, status: args.status})
          .filter(manifest => args.capability === undefined || manifest.capabilities.includes(args.capability))
        return {providers, total: providers.length}
      },
    }),

    defineOperation({
      id: 'providers.describe',
      title: 'Describe a provider',
      description: 'Return one provider manifest and whether an implementation is registered.',
      capability: 'providers',
      kind: 'query',
      readOnly: true,
      input: z.strictObject({id: z.string().min(1).max(80)}),
      output: z.strictObject({manifest: ProviderManifestSchema, implemented: z.boolean()}),
      handler(args, ctx) {
        const registry = providersOf(ctx)
        if (!registry.has(args.id)) throw new OperationError(OperationErrorCodes.NOT_FOUND, 'Unknown provider: ' + args.id)
        return registry.describe(args.id)
      },
    }),

    defineOperation({
      id: 'character.capabilities',
      title: 'Character capabilities',
      description: 'Combine the capabilities a document exhibits with the capabilities providers offer and implement.',
      capability: 'capabilities',
      kind: 'query',
      readOnly: true,
      input: DocumentInput,
      output: z.strictObject({
        capabilities: z.array(z.string()),
        offered: z.record(z.string(), z.array(z.string())),
        available: z.record(z.string(), z.array(z.string())),
      }),
      handler(args, ctx) {
        const document = requireDocument(args)
        const registry = providersOf(ctx)
        return {
          capabilities: documentCapabilities(document),
          offered: registry.capabilityIndex(),
          available: registry.capabilityIndex({implementedOnly: true}),
        }
      },
    }),
  ]
}
