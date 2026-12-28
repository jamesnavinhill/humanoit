// Versioned document migrations. Each migration maps one known document
// shape to the next; unknown shapes are rejected with a structured error and
// callers that hold legacy project files use the dual-run legacy adapter.
import {CharacterDocumentSchema, DOCUMENT_VERSION, SCHEMA_ID} from './schema.js'

export class MigrationError extends Error {
  constructor(code, message, details) {
    super(message)
    this.name = 'MigrationError'
    this.code = code
    if (details !== undefined) this.details = details
  }
}

const migrations = new Map()
const PREFIX = 'human.character/'

export function registerMigration({from, to, migrate}) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || to <= from) throw new Error('Migration must move to a newer document version')
  if (typeof migrate !== 'function') throw new Error('Migration needs a migrate function')
  if (migrations.has(from)) throw new Error('A migration from version ' + from + ' is already registered')
  migrations.set(from, {from, to, migrate})
  return () => migrations.delete(from)
}

export function documentMigrations() {
  return [...migrations.values()].map(({from, to}) => ({from, to})).sort((a, b) => a.from - b.from)
}

export function isCharacterDocumentLike(input) {
  return !!input && typeof input === 'object' && typeof input.schema === 'string' && input.schema.startsWith(PREFIX)
}

export function documentVersionOf(input) {
  const match = isCharacterDocumentLike(input) ? input.schema.slice(PREFIX.length) : null
  const version = match && /^\d+$/.test(match) ? Number(match) : input?.version
  return Number.isInteger(version) && version >= 0 ? version : null
}

// Migrate a human.character/N document to the current version and validate it.
// Returns {document, changed, steps}.
export function migrateDocument(input) {
  if (!isCharacterDocumentLike(input)) {
    throw new MigrationError('unsupported_source', 'Input is not a human.character document.')
  }
  const version = documentVersionOf(input)
  if (version === null) throw new MigrationError('unsupported_version', 'Document version is missing or invalid.')
  if (version > DOCUMENT_VERSION) throw new MigrationError('unsupported_version', 'Document version ' + version + ' is newer than this kernel (' + DOCUMENT_VERSION + ').')
  let document = input
  let current = version
  const steps = []
  while (current < DOCUMENT_VERSION) {
    const step = migrations.get(current)
    if (!step) throw new MigrationError('missing_migration', 'No migration registered from version ' + current + '.')
    document = step.migrate(document)
    steps.push(current + '->' + step.to)
    current = step.to
    document = {...document, schema: PREFIX + current, version: current}
  }
  if (document.schema !== SCHEMA_ID || document.version !== DOCUMENT_VERSION) {
    throw new MigrationError('unsupported_version', 'Document does not match the current schema after migration.')
  }
  const parsed = CharacterDocumentSchema.safeParse(document)
  if (!parsed.success) throw new MigrationError('invalid_document', 'Document failed validation.', parsed.error.issues)
  return {document: parsed.data, changed: steps.length > 0 || document !== input, steps}
}
