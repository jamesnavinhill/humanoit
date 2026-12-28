import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ContentStore, isRestrictedLabel, classifyLabel, isPublicAsset, assertPublishable, publishableAssets, RestrictedAssetError,
  assetHash, sha256Hex, lossReport, budgetReport, jobKey, createJobManifest, withJobStatus, JobManifestSchema,
  createJobCache, toCompanionJobRequest, parseCompanionJobReply, assertCompanionReplyMatches, verifyJobOutput,
  TELEMETRY_EVENTS,
} from '../../src/kernel/index.js'

test('content store dedupes by SHA-256 and validates asset records', async () => {
  const store = new ContentStore()
  const bytes = new TextEncoder().encode('character-bytes')
  const asset = await store.put(bytes, {mediaType: 'application/octet-stream', role: 'source', access: 'public', source: {label: 'synthetic'}})
  assert.equal(asset.hash, await assetHash(bytes))
  assert.match(asset.hash, /^sha256:[0-9a-f]{64}$/)
  assert.equal(asset.bytes, bytes.length)
  assert.equal(asset.mediaType, 'application/octet-stream')
  assert.equal(asset.access, 'public')
  const again = await store.put(bytes, {mediaType: 'application/octet-stream'})
  assert.equal(again.hash, asset.hash)
  assert.equal(store.size, 1)
  assert.equal(store.has(asset.hash), true)
  const got = store.get(asset.hash)
  assert.deepEqual(got.asset, asset)
  got.bytes[0] = 0
  assert.equal(store.get(asset.hash).bytes[0], 'c'.charCodeAt(0), 'stored bytes are isolated from callers')
  assert.equal((await store.verify(asset.hash, bytes)).ok, true)
  assert.equal((await store.verify(asset.hash, new Uint8Array([1]))).ok, false)
  assert.equal(store.list().length, 1)
  const text = await store.put('hello', {mediaType: 'text/plain', provision: 'x'})
  assert.equal(text.bytes, 5)
  assert.equal(store.size, 2)
  assert.equal(store.delete(text.hash), true)
  assert.equal(store.get(asset.hash).asset.access, 'public')
  await assert.rejects(() => store.put(new Uint8Array([1, 2, 3]), {mediaType: 'x', access: 'unknown'}), /Invalid|invalid/)
  assert.equal((await sha256Hex('character-bytes')).length, 64)
})

test('restricted-asset gate blocks private sources from public outputs', () => {
  for (const label of ['Genesis 9 base', 'local G9 reference', 'DAZ figure', 'MetaHuman DNA', 'Momentum body', 'Mixamo clip', 'CC-BY-NC weights', 'AI4AnimationPy', '~/Humanoit/PrivateAssets/Bridge/Daz/characters/kat', 'Provider/Epic/Addons']) {
    assert.equal(isRestrictedLabel(label), true, 'expected restricted: ' + label)
    assert.equal(classifyLabel(label), 'restricted')
  }
  for (const label of ['Liminara', 'gnm-head', 'model/gltf-binary', 'public/liminara.png']) {
    assert.equal(isRestrictedLabel(label), false, 'expected public: ' + label)
  }
  const publicAsset = {hash: 'sha256:' + 'a'.repeat(64), access: 'public', source: {label: 'gnm-head'}}
  const localOnly = {hash: 'sha256:' + 'b'.repeat(64), access: 'local-only', source: {label: 'internal'}}
  const disguised = {hash: 'sha256:' + 'c'.repeat(64), access: 'public', source: {label: 'Genesis 9 export'}}
  const restricted = {hash: 'sha256:' + 'd'.repeat(64), access: 'restricted', source: {label: 'figure'}}
  assert.equal(isPublicAsset(publicAsset), true)
  assert.equal(isPublicAsset(localOnly), false)
  assert.equal(isPublicAsset(disguised), false)
  assert.equal(isPublicAsset(restricted), false)
  assert.equal(assertPublishable(publicAsset), true)
  assert.throws(() => assertPublishable([publicAsset, localOnly, disguised]), error => {
    assert.ok(error instanceof RestrictedAssetError)
    assert.equal(error.code, 'restricted_asset')
    assert.equal(error.details.length, 2)
    assert.deepEqual(error.details.map(item => item.access), ['local-only', 'public'])
    return true
  })
  assert.deepEqual(publishableAssets([publicAsset, restricted]), [publicAsset])
})

test('loss and budget reports carry schemas and compute exceeded budgets', () => {
  const loss = lossReport({operation: 'import.gltf', provider: 'gltf', dropped: [{feature: 'textures', reason: 'metadata only'}], notes: ['n']})
  assert.equal(loss.schema, 'human.loss/1')
  assert.equal(loss.dropped[0].severity, 'warning')
  const budget = budgetReport({triangles: 30000, bones: 120}, {triangles: 20000, bones: 200, textures: 16})
  assert.equal(budget.schema, 'human.budget/1')
  assert.deepEqual(budget.exceeded, ['triangles'])
  assert.deepEqual(budgetReport({triangles: 10}, {triangles: 20}).exceeded, [])
  assert.ok(Object.values(TELEMETRY_EVENTS).every(name => name.startsWith('character.')))
})

test('job manifests, content-addressed keys and LRU cache behave deterministically', async () => {
  const inputs = [{hash: 'sha256:' + 'b'.repeat(64), role: 'mesh'}, {hash: 'sha256:' + 'a'.repeat(64), role: 'mesh'}]
  const key1 = await jobKey({provider: 'gltf', operation: 'import.gltf', params: {a: 1, b: 2}, inputs})
  const key2 = await jobKey({provider: 'gltf', operation: 'import.gltf', params: {b: 2, a: 1}, inputs: [...inputs].reverse()})
  assert.equal(key1, key2)
  const key3 = await jobKey({provider: 'gltf', operation: 'import.gltf', params: {a: 1, b: 3}, inputs})
  assert.notEqual(key1, key3)
  const manifest = await createJobManifest({provider: 'gltf', operation: 'import.gltf', params: {a: 1}, inputs})
  assert.equal(manifest.schema, 'human.job/1')
  assert.equal(manifest.status, 'queued')
  assert.equal(manifest.id, 'job-' + manifest.key.slice(0, 12))
  assert.equal(manifest.access, 'public')
  assert.equal(JobManifestSchema.parse(manifest).key, manifest.key)
  const done = withJobStatus(manifest, 'done', {loss: lossReport({operation: 'import.gltf'})})
  assert.equal(done.status, 'done')
  assert.equal(done.loss.schema, 'human.loss/1')

  const cache = createJobCache({limit: 2})
  cache.set('k1', {n: 1})
  cache.set('k2', {n: 2})
  assert.deepEqual(cache.get('k1'), {n: 1})
  assert.equal(cache.hits, 1)
  cache.set('k3', {n: 3})
  assert.equal(cache.has('k2'), false, 'least recently used entry is evicted')
  assert.equal(cache.has('k1'), true)
  assert.equal(cache.size, 2)
  assert.equal(cache.invalidate('k1'), true)
  cache.clear()
  assert.equal(cache.size, 0)
})

test('companion job envelope validates requests, replies and output bytes', async () => {
  const bytes = new TextEncoder().encode('output-payload')
  const hash = await assetHash(bytes)
  const manifest = await createJobManifest({provider: 'openfacefx', operation: 'speech.align', params: {fps: 60}, inputs: [{hash, role: 'audio'}], access: 'local-only'})
  const request = toCompanionJobRequest(manifest)
  assert.equal(request.api, 1)
  assert.equal(request.id, manifest.id)
  assert.equal(request.key, manifest.key)
  assert.equal(request.access, 'local-only')
  const reply = {id: manifest.id, key: manifest.key, status: 'done', outputs: [{hash, mediaType: 'application/json', bytes: bytes.length, access: 'public'}], loss: lossReport({operation: 'speech.align'}), budget: budgetReport({bytes: bytes.length}, {bytes: 1024})}
  const parsed = parseCompanionJobReply(reply)
  assert.equal(parsed.status, 'done')
  assert.equal(assertCompanionReplyMatches(manifest, reply).key, manifest.key)
  assert.throws(() => assertCompanionReplyMatches(manifest, {...reply, key: 'f'.repeat(64)}), /does not match/)
  assert.equal((await verifyJobOutput(bytes, reply.outputs[0])).ok, true)
  assert.equal((await verifyJobOutput(new TextEncoder().encode('tampered'), reply.outputs[0])).ok, false)
  assert.equal(parseCompanionJobReply({id: manifest.id, key: manifest.key, status: 'queued'}).outputs.length, 0)
})
