import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {
  SCHEMA_ID, DOCUMENT_VERSION, CharacterDocumentSchema, createCharacterDocument, parseDocument, safeParseDocument,
  documentIssues, canonicalJson, sha256Hex, documentHash, characterJsonSchema, schemaJsonText, migrateDocument,
  registerMigration, documentMigrations, MigrationError, documentCapabilities, summarizeDocument,
} from '../../src/kernel/index.js'

const schemaFile = new URL('../../docs/schema/human.character.v1.schema.json', import.meta.url)

test('createCharacterDocument fills canonical defaults and validates', () => {
  const doc = createCharacterDocument({id: 'liminara', name: 'Liminara'})
  assert.equal(doc.schema, SCHEMA_ID)
  assert.equal(doc.version, DOCUMENT_VERSION)
  assert.equal(doc.access, 'public')
  assert.deepEqual(doc.units, {system: 'metric', length: 'm', angle: 'deg', up: '+Y', handedness: 'right'})
  assert.deepEqual(doc.body.pose, {preset: 'relaxed', angles: {}, translations: {}})
  assert.equal(doc.look.provider, 'humanoit-studio')
  assert.equal(doc.look.preset, 'studio')
  assert.deepEqual(parseDocument(doc), doc)
  assert.equal(safeParseDocument({schema: SCHEMA_ID}).success, false)
})

test('schema rejects unknown keys, bad hashes and non-finite numbers with issue paths', () => {
  const doc = createCharacterDocument({id: 'test', name: 'Test'})
  const extra = safeParseDocument({...doc, surprise: true})
  assert.equal(extra.success, false)
  assert.ok(documentIssues(extra.error).length >= 1)
  const badUnits = safeParseDocument({...doc, units: {...doc.units, length: 'cm'}})
  assert.equal(badUnits.success, false)
  assert.ok(documentIssues(badUnits.error).some(issue => issue.path === 'units.length'))
  const badAsset = safeParseDocument({...doc, assets: [{hash: 'md5:abc', mediaType: 'model/gltf-binary', bytes: 1}]})
  assert.equal(badAsset.success, false)
  const nan = safeParseDocument({...doc, body: {...doc.body, morphs: {Smile: Number.NaN}}})
  assert.equal(nan.success, false)
})

test('committed JSON Schema snapshot matches the zod schema', async () => {
  const committed = (await readFile(schemaFile, 'utf8')).replace(/\r\n/g, '\n')
  assert.equal(committed, schemaJsonText({target: 'draft-2020-12', io: 'input'}))
  const schema = characterJsonSchema({target: 'draft-7'})
  assert.equal(schema.$id, 'https://humanoit.local/schema/human.character.v1.json')
  for (const key of ['schema', 'id', 'name', 'body', 'expressions', 'rig', 'grooms', 'garments', 'look', 'speech', 'alive', 'assets', 'extensions']) {
    assert.ok(key in schema.properties, 'schema exposes ' + key)
  }
})

test('canonical JSON is key-order independent, drops undefined and rejects non-finite numbers', () => {
  assert.equal(canonicalJson({b: 1, a: [2, {d: 4, c: 3}]}), '{"a":[2,{"c":3,"d":4}],"b":1}')
  assert.equal(canonicalJson({a: undefined, b: 1}), '{"b":1}')
  assert.equal(canonicalJson(-0), '0')
  assert.equal(canonicalJson([undefined, 1]), '[null,1]')
  assert.throws(() => canonicalJson({a: Number.NaN}), /non-finite/)
  assert.throws(() => canonicalJson({a: Infinity}), /non-finite/)
})

test('canonical document hash is stable, order independent and content sensitive', async () => {
  const doc = createCharacterDocument({id: 'hash-test', name: 'Hash Test'})
  assert.equal(await documentHash(doc), 'ec4697dc3dad2c362852f5b7fe176d00c2f9c462394c038e1893d26ecd254687')
  const reordered = JSON.parse(JSON.stringify({...doc, extensions: {b: 2, a: {y: 1, x: 2}}}))
  const other = JSON.parse(JSON.stringify({...doc, extensions: {a: {x: 2, y: 1}, b: 2}}))
  assert.equal(canonicalJson(reordered), canonicalJson(other))
  assert.equal(await documentHash(reordered), await documentHash(other))
  const changed = createCharacterDocument({id: 'hash-test', name: 'Hash Test 2'})
  assert.notEqual(await documentHash(changed), await documentHash(doc))
  assert.equal((await sha256Hex('abc')).slice(0, 12), 'ba7816bf8f01')
})

test('document migration chain runs registered steps and rejects unknown or newer versions', () => {
  const dispose = registerMigration({
    from: 0, to: 1,
    migrate: document => ({
      ...document,
      schema: 'human.character/1',
      version: 1,
      name: String(document.name ?? 'migrated'),
    }),
  })
  try {
    assert.ok(documentMigrations().some(step => step.from === 0 && step.to === 1))
    const result = migrateDocument({schema: 'human.character/0', version: 0, id: 'm', name: 'Old'})
    assert.equal(result.changed, true)
    assert.deepEqual(result.steps, ['0->1'])
    assert.equal(result.document.name, 'Old')
    assert.equal(result.document.schema, SCHEMA_ID)
    const same = migrateDocument(result.document)
    assert.equal(same.changed, false)
    assert.deepEqual(same.steps, [])
  } finally {
    dispose()
  }
  assert.throws(() => migrateDocument({schema: 'human.character/1', version: 1}), error => error instanceof MigrationError && error.code === 'invalid_document')
  assert.throws(() => migrateDocument({schema: 'human.character/9', version: 9}), error => error.code === 'unsupported_version')
  assert.throws(() => migrateDocument({schema: 'human.character/0', version: 0}), error => error.code === 'missing_migration')
  assert.throws(() => migrateDocument({engine: 'glb'}), error => error.code === 'unsupported_source')
})

test('capabilities and summary reflect document contents', () => {
  const doc = createCharacterDocument({
    id: 'caps', name: 'Caps',
    body: {provider: 'gnm-v4', morphs: {Body_height: 0.3}},
    expressions: {provider: 'gnm-v4', active: 'happy', weights: {jawOpen: 0.4}, gaze: {yaw: 2, pitch: 1}},
    rig: {provider: 'vrm', humanoid: {hips: 'Hips', head: 'Head'}, clips: [{id: 'idle', name: 'Idle', duration: 2}]},
    grooms: [{id: 'hair', provider: 'humanoit-hair-studio', name: 'Hair'}],
    garments: [{id: 'jacket', provider: 'humanoit-clothing-atelier', name: 'Jacket', kind: 'outerwear'}],
    speech: {provider: 'kokoro-onnx', aligner: 'openfacefx', utterances: [{id: 'u1', text: 'Hello'}]},
    alive: {provider: 'humanoit-alive', layers: {breath: {enabled: true, weight: 1}}},
  })
  const capabilities = documentCapabilities(doc)
  for (const capability of ['body.morphs', 'face.expressions', 'face.gaze', 'rig.humanoid', 'anim.clips', 'hair.groom', 'cloth.garment', 'speech.provider', 'speech.align', 'speech.utterances', 'alive.layers', 'look.studio']) {
    assert.ok(capabilities.includes(capability), 'missing capability ' + capability)
  }
  const summary = summarizeDocument(doc)
  assert.equal(summary.counts.humanoidBones, 2)
  assert.equal(summary.counts.morphs, 1)
  assert.equal(summary.providers.aligner, 'openfacefx')
  assert.equal(CharacterDocumentSchema.parse(doc).schema, SCHEMA_ID)
})
