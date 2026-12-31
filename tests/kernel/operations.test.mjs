import assert from 'node:assert/strict'
import test from 'node:test'
import {z} from 'zod'
import {
  defineOperation, createOperationRegistry, OperationError, OperationErrorCodes,
  createCoreOperations, createCharacterDocument, documentHash, defaultProviderRegistry,
  createDefaultProviderRegistry, characterParts, assertStageAdapter, STAGE_ADAPTER_METHODS,
} from '../../src/kernel/index.js'
import {fromLegacyProject, migrateLegacyProject} from '../../src/legacy/index.js'
import {legacyGlbState} from './fixtures.mjs'

const core = () => {
  const registry = createOperationRegistry()
  registry.registerAll(createCoreOperations())
  return registry
}

test('defineOperation enforces metadata rules and derives MCP-style annotations', () => {
  const base = {id: 'sample.query', description: 'Sample', input: z.strictObject({}), output: z.strictObject({ok: z.boolean()}), handler: () => ({ok: true})}
  const query = defineOperation({...base, readOnly: true})
  assert.equal(query.kind, 'query')
  assert.equal(query.annotations.readOnlyHint, true)
  assert.equal(query.annotations.idempotentHint, true)
  assert.throws(() => defineOperation({...base, kind: 'query'}), /must be readOnly/)
  assert.throws(() => defineOperation({...base, readOnly: true, destructive: true}), /destructive/)
  assert.throws(() => defineOperation({...base, readOnly: true, undo: 'editor'}), /undoable/)
  assert.throws(() => defineOperation({...base, id: 'NoDots'}), /Invalid/)
  assert.throws(() => defineOperation({...base, input: {}, handler: 'nope'}), /Invalid/)
  const command = defineOperation({...base, id: 'sample.command', undo: 'editor', destructive: true})
  assert.equal(command.kind, 'command')
  assert.equal(command.annotations.destructiveHint, true)
  assert.equal(command.annotations.readOnlyHint, false)
})

test('operation registry validates input, output and wraps failures into structured errors', async () => {
  const events = []
  const registry = createOperationRegistry({telemetry: event => events.push(event)})
  registry.register(defineOperation({
    id: 'sample.echo', description: 'Echo', readOnly: true, input: z.strictObject({value: z.number()}), output: z.strictObject({doubled: z.number()}),
    handler: ({value}) => ({doubled: value * 2}),
  }))
  registry.register(defineOperation({
    id: 'sample.badoutput', description: 'Bad output', input: z.strictObject({}), output: z.strictObject({ok: z.boolean()}), handler: () => ({wrong: true}),
  }))
  registry.register(defineOperation({
    id: 'sample.throws', description: 'Throws', input: z.strictObject({}), output: z.strictObject({ok: z.boolean()}), handler: () => { throw new Error('boom') },
  }))
  registry.register(defineOperation({
    id: 'sample.refuses', description: 'Refuses', input: z.strictObject({}), output: z.strictObject({ok: z.boolean()}), handler: () => { throw new OperationError('forbidden', 'no') },
  }))
  assert.deepEqual(await registry.call('sample.echo', {value: 21}), {doubled: 42})
  await assert.rejects(() => registry.call('sample.echo', {value: 'x'}), error => error instanceof OperationError && error.code === OperationErrorCodes.INVALID_INPUT && error.details[0].path === 'value')
  await assert.rejects(() => registry.call('sample.echo', {value: 1, extra: true}), error => error.code === 'invalid_input')
  await assert.rejects(() => registry.call('sample.missing', {}), error => error.code === 'operation_not_found')
  await assert.rejects(() => registry.call('sample.badoutput', {}), error => error.code === 'invalid_output')
  await assert.rejects(() => registry.call('sample.throws', {}), error => error.code === 'internal' && /boom/.test(error.message))
  await assert.rejects(() => registry.call('sample.refuses', {}), error => error.code === 'forbidden' && error.message === 'no')
  assert.equal(events.length, 1)
  assert.equal(events[0].type, 'character.operation')
  assert.equal(events[0].operation, 'sample.echo')
  assert.throws(() => registry.register({...registry.get('sample.echo')}), /already registered/)
  const described = registry.describe('sample.echo')
  assert.equal(described.inputSchema.type, 'object')
  assert.equal(described.outputSchema.type, 'object')
  assert.deepEqual(registry.list().map(op => op.id), ['sample.badoutput', 'sample.echo', 'sample.refuses', 'sample.throws'])
  assert.equal(registry.list({kind: 'query'}).length, 1)
})

test('core document operations validate, inspect, hash, create and migrate', async () => {
  const registry = core()
  const doc = createCharacterDocument({
    id: 'hero-1', name: 'Hero One',
    body: {provider: 'gnm-v4', morphs: {Body_height: 0.2}},
    expressions: {provider: 'gnm-v4', active: 'happy'},
  })
  const valid = await registry.call('document.validate', {document: doc})
  assert.deepEqual(valid, {valid: true, schema: 'human.character/1', version: 1, issues: []})
  const invalid = await registry.call('document.validate', {document: {schema: 'human.character/1', version: 1}})
  assert.equal(invalid.valid, false)
  assert.ok(invalid.issues.length >= 1)
  const info = await registry.call('document.inspect', {document: doc})
  assert.equal(info.id, 'hero-1')
  assert.equal(info.hash, await documentHash(doc))
  assert.equal(info.providers.body, 'gnm-v4')
  assert.equal(info.counts.morphs, 1)
  assert.ok(info.capabilities.includes('face.expressions'))
  await assert.rejects(() => registry.call('document.inspect', {document: {schema: 'human.character/1'}}), error => error.code === 'invalid_input' && Array.isArray(error.details))
  const hashed = await registry.call('document.hash', {document: doc})
  assert.equal(hashed.algorithm, 'sha256')
  assert.equal(hashed.hash, await documentHash(doc))
  const created = await registry.call('document.create', {id: 'fresh', name: 'Fresh', access: 'local-only'})
  assert.equal(created.document.id, 'fresh')
  assert.equal(created.document.access, 'local-only')
  const migrated = await registry.call('document.migrate', {input: created.document})
  assert.equal(migrated.source, 'document')
  assert.equal(migrated.changed, false)
  assert.equal(migrated.loss, null)
  await assert.rejects(() => registry.call('document.migrate', {input: legacyGlbState()}), error => error.code === 'adapter_missing')
  const fromLegacy = await registry.call('document.migrate', {input: legacyGlbState()}, {legacy: {fromLegacyProject, migrateLegacyProject}})
  assert.equal(fromLegacy.source, 'legacy')
  assert.equal(fromLegacy.document.name, 'Liminara 01')
  assert.equal(fromLegacy.loss.schema, 'human.loss/1')
  assert.deepEqual(fromLegacy.steps, ['humanoit.project/3 -> human.character/1'])
})

test('core provider and capability operations read the registry', async () => {
  const registry = core()
  const ctx = {providers: createDefaultProviderRegistry()}
  const all = await registry.call('providers.list', {}, ctx)
  assert.equal(all.total, 22)
  const hair = await registry.call('providers.list', {kind: 'hair'}, ctx)
  assert.deepEqual(hair.providers.map(provider => provider.id), ['mesh-2-hair', 'humanoit-hair-studio']) // active providers sort first
  const fallback = await registry.call('providers.list', {status: 'fallback'}, ctx)
  assert.ok(fallback.providers.every(provider => provider.status === 'fallback'))
  const speechAlign = await registry.call('providers.list', {capability: 'speech.align'}, ctx)
  assert.deepEqual(speechAlign.providers.map(provider => provider.id), ['sherpa-onnx', 'openfacefx'])
  assert.deepEqual(await registry.call('providers.list', {kind: 'none'}, ctx).catch(error => error.code), 'invalid_input')
  const described = await registry.call('providers.describe', {id: 'gltf'}, ctx)
  assert.equal(described.implemented, true)
  assert.equal(described.manifest.kind, 'body')
  await assert.rejects(() => registry.call('providers.describe', {id: 'nope'}, ctx), error => error.code === 'operation_not_found')
  const doc = createCharacterDocument({id: 'caps', name: 'Caps', body: {morphs: {Smile: 0.5}}})
  const caps = await registry.call('character.capabilities', {document: doc}, ctx)
  assert.ok(caps.capabilities.includes('body.morphs'))
  assert.deepEqual(caps.available['body.morphs'], ['gltf', 'gnm-v4'])
  assert.deepEqual(caps.offered['body.morphs'].includes('gnm-v4'), true)
  const fallbackRegistry = await registry.call('providers.list', {}, {providers: createDefaultProviderRegistry()})
  assert.equal(fallbackRegistry.total, 22)
  const viaDefault = await registry.call('providers.list', {kind: 'look'})
  assert.equal(viaDefault.providers[0].id, 'humanoit-studio')
  assert.ok(defaultProviderRegistry().size() === 22)
})

test('characterParts derives a deterministic part tree and validates StageAdapter contract', () => {
  const doc = createCharacterDocument({
    id: 'parts', name: 'Parts',
    rig: {humanoid: {hips: 'Hips'}},
    grooms: [{id: 'b', name: 'B'}, {id: 'a', name: 'A'}],
    garments: [{id: 'jacket', name: 'Jacket', kind: 'outerwear', asset: 'sha256:' + 'a'.repeat(64)}],
  })
  const parts = characterParts(doc)
  assert.deepEqual(parts.map(part => part.id), ['body', 'head', 'groom:a', 'groom:b', 'garment:jacket'])
  assert.equal(parts[4].kind, 'garment')
  assert.equal(parts[4].asset, 'sha256:' + 'a'.repeat(64))
  assert.deepEqual(characterParts(doc), parts)
  assert.deepEqual([...STAGE_ADAPTER_METHODS], ['loadDocument', 'applyDocument', 'setMorph', 'renderFrame', 'capture', 'dispose'])
  const adapter = Object.fromEntries(STAGE_ADAPTER_METHODS.map(method => [method, () => {}]))
  assert.equal(assertStageAdapter(adapter), adapter)
  assert.throws(() => assertStageAdapter({loadDocument: () => {}}), /missing method: applyDocument/)
})

