// One typed operation registry: UI, MCP tools, automation commands and
// headless batch runs call the same handlers with the same zod schemas.
import {z} from 'zod'
import {OperationError, OperationErrorCodes, operationIssues} from './errors.js'

const isSchema = value => !!value && typeof value.safeParse === 'function' && typeof value.parse === 'function'

const OperationDefinitionSchema = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9]*(\.[a-z0-9]+)+$/).max(80),
  title: z.string().max(120).optional(),
  description: z.string().min(1).max(600),
  capability: z.string().regex(/^[a-z][a-z0-9]*(\.[a-z0-9]+)*$/).max(80).optional(),
  kind: z.enum(['query', 'command']).optional(),
  readOnly: z.boolean().default(false),
  destructive: z.boolean().default(false),
  undo: z.enum(['none', 'editor', 'document', 'external']).default('none'),
  telemetry: z.string().max(80).optional(),
  input: z.custom(isSchema, 'Operation input must be a zod schema'),
  output: z.custom(isSchema, 'Operation output must be a zod schema'),
  handler: z.custom(value => typeof value === 'function', 'Operation needs a handler function'),
})

export function defineOperation(definition) {
  const result = OperationDefinitionSchema.safeParse(definition)
  if (!result.success) {
    const label = typeof definition?.id === 'string' ? ' (' + definition.id + ')' : ''
    throw new Error('Invalid operation definition' + label + ': ' + result.error.issues.map(issue => (issue.path.join('.') || 'definition') + ' ' + issue.message).join('; '))
  }
  const parsed = result.data
  const kind = parsed.kind ?? (parsed.readOnly ? 'query' : 'command')
  if (kind === 'query' && !parsed.readOnly) throw new Error('Query operation must be readOnly: ' + parsed.id)
  if (parsed.readOnly && parsed.destructive) throw new Error('A read-only operation cannot be destructive: ' + parsed.id)
  if (parsed.readOnly && parsed.undo !== 'none') throw new Error('A read-only operation cannot be undoable: ' + parsed.id)
  const annotations = Object.freeze({
    readOnlyHint: parsed.readOnly,
    destructiveHint: parsed.destructive,
    idempotentHint: parsed.readOnly || kind === 'query',
    openWorldHint: false,
  })
  return Object.freeze({...parsed, kind, annotations})
}

export function createOperationRegistry({telemetry} = {}) {
  const operations = new Map()

  const registry = {
    register(operation) {
      const op = operation?.annotations ? operation : defineOperation(operation)
      if (operations.has(op.id)) throw new Error('Operation already registered: ' + op.id)
      operations.set(op.id, op)
      return registry
    },
    registerAll(list) {
      for (const operation of list) registry.register(operation)
      return registry
    },
    has(id) {
      return operations.has(id)
    },
    get(id) {
      return operations.get(id) ?? null
    },
    require(id) {
      const op = operations.get(id)
      if (!op) throw new OperationError(OperationErrorCodes.NOT_FOUND, 'Unknown operation: ' + id)
      return op
    },
    list({kind, capability} = {}) {
      return [...operations.values()]
        .filter(op => (kind === undefined || op.kind === kind) && (capability === undefined || op.capability === capability))
        .map(op => ({id: op.id, title: op.title ?? null, description: op.description, capability: op.capability ?? null, kind: op.kind, readOnly: op.readOnly, destructive: op.destructive, undo: op.undo}))
        .sort((a, b) => a.id.localeCompare(b.id))
    },
    describe(id) {
      const op = registry.require(id)
      return {
        id: op.id, title: op.title ?? null, description: op.description, capability: op.capability ?? null,
        kind: op.kind, readOnly: op.readOnly, destructive: op.destructive, undo: op.undo,
        annotations: op.annotations,
        inputSchema: z.toJSONSchema(op.input, {target: 'draft-7', io: 'input'}),
        outputSchema: z.toJSONSchema(op.output, {target: 'draft-7', io: 'output'}),
      }
    },
    async call(id, input, ctx = {}) {
      const op = registry.require(id)
      const parsedInput = op.input.safeParse(input === undefined ? {} : input)
      if (!parsedInput.success) {
        throw new OperationError(OperationErrorCodes.INVALID_INPUT, 'Invalid input for operation ' + id, operationIssues(parsedInput.error))
      }
      let raw
      try {
        raw = await op.handler(parsedInput.data, ctx)
      } catch (error) {
        if (error instanceof OperationError) throw error
        throw new OperationError(OperationErrorCodes.INTERNAL, error?.message ? String(error.message) : 'Operation ' + id + ' failed', {operation: id})
      }
      const parsedOutput = op.output.safeParse(raw)
      if (!parsedOutput.success) {
        throw new OperationError(OperationErrorCodes.INVALID_OUTPUT, 'Operation ' + id + ' returned invalid output', operationIssues(parsedOutput.error))
      }
      const event = {type: op.telemetry ?? 'character.operation', operation: op.id, capability: op.capability ?? null, readOnly: op.readOnly, kind: op.kind}
      if (typeof telemetry === 'function') telemetry(event)
      if (typeof ctx.onTelemetry === 'function') ctx.onTelemetry(event)
      return parsedOutput.data
    },
    size() {
      return operations.size
    },
  }
  return registry
}
