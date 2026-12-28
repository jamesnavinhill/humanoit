import assert from 'node:assert/strict'
import test from 'node:test'
import {
  optimizeGlbBytes, buildVrmExtension, injectVrmExtension, vrmSummary, inspectGltfBytes, parseGltfContainer,
  buildOtioTimeline, validateOtioTimeline, writeBvh, validateBvh,
  parseOpenFaceFxTrack, buildUtteranceAsset, validateUtteranceAsset, sampleUtterance,
  buildSparkManifest, aliveFrame, createCharacterDocument, createDefaultOperationRegistry,
} from '../../src/kernel/index.js'
import {packGlb} from './fixtures.mjs'

// Minimal GLB with a morph-bearing mesh: target 0 dense, target 1 all-zero,
// target 2 sparse (2 of 8 vertices).
function morphGlb() {
  const bin = new DataView(new ArrayBuffer(1024))
  const putFloat3 = (offset, values) => values.forEach((v, i) => bin.setFloat32(offset + i * 4, v, true))
  const putInt16 = (offset, values) => values.forEach((v, i) => bin.setInt16(offset + i * 2, v, true))
  // base positions (8 verts) at 0
  for (let i = 0; i < 8; i++) putFloat3(i * 12, [i, 0, 0])
  // dense target POSITION (int16, normalized) at 96: every vertex moves
  for (let i = 0; i < 8; i++) putInt16(96 + i * 6, [1000, 0, 0])
  // zero target at 96 + 8*6 = 144
  for (let i = 0; i < 8; i++) putInt16(144 + i * 6, [0, 0, 0])
  // sparse target at 144 + 48 = 192: verts 0 and 3 only
  for (let i = 0; i < 8; i++) putInt16(192 + i * 6, i === 0 || i === 3 ? [2000, 0, 0] : [0, 0, 0])
  const json = {
    asset: {version: '2.0', generator: 'kernel-test'},
    scene: 0, scenes: [{nodes: [0]}],
    nodes: [{name: 'Head', mesh: 0}],
    meshes: [{
      name: 'Head',
      primitives: [{attributes: {POSITION: 0}, indices: 1, targets: [{POSITION: 2}, {POSITION: 3}, {POSITION: 4}]}],
      extras: {targetNames: ['GNM_dense', 'GNM_zero', 'GNM_sparse']},
      weights: [0, 0, 0],
    }],
    accessors: [
      {bufferView: 0, componentType: 5126, count: 8, type: 'VEC3', min: [0, 0, 0], max: [7, 0, 0]},
      {bufferView: 1, componentType: 5123, count: 9, type: 'SCALAR'},
      {bufferView: 2, componentType: 5122, count: 8, type: 'VEC3', normalized: true},
      {bufferView: 3, componentType: 5122, count: 8, type: 'VEC3', normalized: true},
      {bufferView: 4, componentType: 5122, count: 8, type: 'VEC3', normalized: true},
    ],
    bufferViews: [
      {buffer: 0, byteOffset: 0, byteLength: 96},
      {buffer: 0, byteOffset: 96, byteLength: 18},
      {buffer: 0, byteOffset: 96, byteLength: 48},
      {buffer: 0, byteOffset: 144, byteLength: 48},
      {buffer: 0, byteOffset: 192, byteLength: 48},
    ],
    buffers: [{byteLength: 240}],
  }
  const buffer = new Uint8Array(bin.buffer)
  return packGlb(json, buffer)
}

test('optimizer prunes all-zero morph targets and sparse-converts localized ones', () => {
  const original = morphGlb()
  const {bytes, report} = optimizeGlbBytes(original, {})
  assert.equal(report.prunedTargets, 1)
  assert.ok(report.sparseConverted >= 1, 'sparse target converted')
  const {json} = parseGltfContainer(bytes)
  const names = json.meshes[0].extras.targetNames
  assert.deepEqual(names, ['GNM_dense', 'GNM_sparse'])
  assert.equal(json.meshes[0].primitives[0].targets.length, 2)
  assert.equal(json.meshes[0].weights.length, 2)
  const sparse = json.accessors[json.meshes[0].primitives[0].targets[1].POSITION]
  assert.ok(sparse.sparse, 'sparse accessor written')
  assert.equal(sparse.sparse.count, 2)
  const insp = inspectGltfBytes(bytes).gltf
  assert.equal(insp.counts.meshes, 1)
})

test('optimizer stripAnimations drops animations and bake applies weights', () => {
  const stripped = optimizeGlbBytes(morphGlb(), {stripAnimations: true})
  const {json} = parseGltfContainer(stripped.bytes)
  assert.equal(json.animations, undefined)
  const baked = optimizeGlbBytes(morphGlb(), {bakeMorphs: {weights: {GNM_dense: 1}}})
  const bakedJson = parseGltfContainer(baked.bytes).json
  assert.equal(bakedJson.meshes[0].primitives[0].targets, undefined)
  assert.equal(baked.report.baked, true)
})

// Same mesh with FLOAT morph deltas (the clean GNM Body export layout):
// fractional deltas under 1 m must not be truncated to zero.
function morphGlbFloat() {
  const bin = new DataView(new ArrayBuffer(384))
  const putV3 = (offset, v) => v.forEach((x, i) => bin.setFloat32(offset + i * 4, x, true))
  for (let i = 0; i < 8; i++) putV3(i * 12, [i, 0, 0])
  for (let i = 0; i < 8; i++) putV3(96 + i * 12, [0.003, 0, 0])
  for (let i = 0; i < 8; i++) putV3(192 + i * 12, [0, 0, 0])
  for (let i = 0; i < 8; i++) putV3(288 + i * 12, i === 0 || i === 3 ? [0.004, -0.001, 0] : [0, 0, 0])
  const json = {
    asset: {version: '2.0', generator: 'kernel-test'},
    scene: 0, scenes: [{nodes: [0]}],
    nodes: [{name: 'Head', mesh: 0}],
    meshes: [{
      name: 'Head',
      primitives: [{attributes: {POSITION: 0}, indices: 1, targets: [{POSITION: 2}, {POSITION: 3}, {POSITION: 4}]}],
      extras: {targetNames: ['GNM_dense', 'GNM_zero', 'GNM_sparse']},
      weights: [0, 0, 0],
    }],
    accessors: [
      {bufferView: 0, componentType: 5126, count: 8, type: 'VEC3', min: [0, 0, 0], max: [7, 0, 0]},
      {bufferView: 1, componentType: 5123, count: 9, type: 'SCALAR'},
      {bufferView: 2, componentType: 5126, count: 8, type: 'VEC3'},
      {bufferView: 3, componentType: 5126, count: 8, type: 'VEC3'},
      {bufferView: 4, componentType: 5126, count: 8, type: 'VEC3'},
    ],
    bufferViews: [
      {buffer: 0, byteOffset: 0, byteLength: 96},
      {buffer: 0, byteOffset: 96, byteLength: 18},
      {buffer: 0, byteOffset: 96, byteLength: 96},
      {buffer: 0, byteOffset: 192, byteLength: 96},
      {buffer: 0, byteOffset: 288, byteLength: 96},
    ],
    buffers: [{byteLength: 384}],
  }
  return packGlb(json, new Uint8Array(bin.buffer))
}

function binFloat(bytes, json, viewIndex, byteOffset = 0) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const binStart = 20 + dv.getUint32(12, true) + 8
  return dv.getFloat32(binStart + (json.bufferViews[viewIndex].byteOffset ?? 0) + byteOffset, true)
}

test('optimizer keeps FLOAT morph deltas instead of truncating them to zero', () => {
  const {bytes, report} = optimizeGlbBytes(morphGlbFloat(), {})
  assert.equal(report.prunedTargets, 1)
  assert.ok(report.sparseConverted >= 1, 'localized float target converted to sparse')
  const {json} = parseGltfContainer(bytes)
  assert.deepEqual(json.meshes[0].extras.targetNames, ['GNM_dense', 'GNM_sparse'])
  const sparse = json.accessors[json.meshes[0].primitives[0].targets[1].POSITION]
  assert.ok(sparse.sparse, 'sparse accessor written')
  assert.equal(sparse.sparse.count, 2)
  assert.equal(binFloat(bytes, json, sparse.sparse.values.bufferView, 0), Math.fround(0.004))
  assert.equal(binFloat(bytes, json, sparse.sparse.values.bufferView, 4), Math.fround(-0.001))
  const baked = optimizeGlbBytes(morphGlbFloat(), {bakeMorphs: {weights: {GNM_dense: 1}}})
  const bakedJson = parseGltfContainer(baked.bytes).json
  assert.equal(bakedJson.meshes[0].primitives[0].targets, undefined)
  assert.equal(binFloat(baked.bytes, bakedJson, bakedJson.meshes[0].primitives[0].attributes.POSITION.bufferView !== undefined ? bakedJson.accessors[bakedJson.meshes[0].primitives[0].attributes.POSITION].bufferView : 0, 0), Math.fround(0.003))
})

test('VRM exporter binds GNM Body PCA presets for the gnm-body variant', async () => {
  const gnm = await import('../../src/kernel/standards/gnm.js')
  const {GNM_BODY_EXPRESSION_PRESETS: BODY} = await import('../../src/kernel/standards/gnm-body-presets.js')
  const weights = gnm.gnmBodyVrmPresetWeights()
  const smile = BODY.Smile
  assert.deepEqual(Object.keys(weights.happy).sort(), Object.keys(smile).sort())
  assert.equal(weights.happy.GNM_lower_face_region_001, smile.GNM_lower_face_region_001)
  assert.ok(Object.keys(weights.blink).length >= Object.keys(BODY.EyeBlinkL).length)
  assert.ok(Object.keys(weights.aa).length > 10)
  const json = {
    asset: {version: '2.0'}, scene: 0, scenes: [{nodes: [0]}],
    nodes: [{name: 'hips'}, {name: 'head', mesh: 0}],
    meshes: [{name: 'GNM_Body', primitives: [{attributes: {POSITION: 0}, targets: [{POSITION: 1}]}], extras: {targetNames: ['GNM_lower_face_region_001']}, weights: [0]}],
    accessors: [{componentType: 5126, count: 4, type: 'VEC3'}, {componentType: 5126, count: 4, type: 'VEC3'}],
    bufferViews: [{buffer: 0, byteLength: 48}, {buffer: 0, byteOffset: 48, byteLength: 48}], buffers: [{byteLength: 96}],
  }
  const {extension, dropped} = buildVrmExtension(json, {humanoid: {hips: 'hips', head: 'head'}, presetWeights: weights})
  const bind = extension.expressions.preset.happy.morphTargetBinds[0]
  assert.equal(bind.index, 0)
  assert.equal(bind.weight, smile.GNM_lower_face_region_001)
  assert.deepEqual(dropped.sort(), ['blink', 'blinkLeft', 'blinkRight'])
})

test('delivery report returns budget, counts and loss notes', async () => {
  const {createDefaultOperationRegistry} = await import('../../src/kernel/index.js')
  const registry = createDefaultOperationRegistry()
  const document = createCharacterDocument({id: 'delivery-test', name: 'Delivery Test'})
  const gltf = {asset: {version: '2.0'}, nodes: [{name: 'hips'}, {name: 'head', mesh: 0}], meshes: [{name: 'Body', primitives: [{attributes: {POSITION: 0}}]}], accessors: [{componentType: 5126, count: 4, type: 'VEC3'}], bufferViews: [{buffer: 0, byteLength: 48}], buffers: [{byteLength: 48}]}
  const within = await registry.call('character.delivery.report', {document, gltf, byteLength: 12 * 1048576, budgetMb: 32}, {})
  assert.equal(within.withinBudget, true)
  assert.equal(within.profile, 'glb')
  assert.equal(within.provenance.character, 'delivery-test')
  assert.ok(within.loss.some(note => /No VRM extension/.test(note)))
  const over = await registry.call('character.delivery.report', {document, gltf, byteLength: 40 * 1048576, budgetMb: 32}, {})
  assert.equal(over.withinBudget, false)
  assert.ok(over.loss.some(note => /Over budget/.test(note)))
})

test('VRM exporter injects humanoid and preset expression binds', () => {
  const json = {
    asset: {version: '2.0'}, scene: 0, scenes: [{nodes: [0]}],
    nodes: [{name: 'hip_03'}, {name: 'head_091', mesh: 0}],
    meshes: [{name: 'Head', primitives: [{attributes: {POSITION: 0}, targets: [{POSITION: 1}]}], extras: {targetNames: ['GNM_jaw_drop']}, weights: [0]}],
    accessors: [{componentType: 5126, count: 4, type: 'VEC3'}, {componentType: 5122, count: 4, type: 'VEC3', normalized: true}],
    bufferViews: [{buffer: 0, byteLength: 48}], buffers: [{byteLength: 48}],
  }
  const {json: out, report} = injectVrmExtension(json, {humanoid: {hips: 'hip_03', head: 'head_091'}})
  assert.ok(out.extensionsUsed.includes('VRMC_vrm'))
  assert.equal(out.extensions.VRMC_vrm.humanoid.humanBones.hips.node, 0)
  const summary = vrmSummary(out)
  assert.equal(summary.version, '1.0')
  assert.equal(summary.humanoid.hips, 'hip_03')
  assert.ok(summary.expressions.preset.includes('aa'), 'aa binds through GNM_jaw_drop')
  assert.ok(report.dropped.includes('happy'), 'happy has no bindable morphs in this fixture')
  assert.equal(out.extensions.VRMC_vrm.expressions.preset.aa.morphTargetBinds[0].index, 0)
})

test('OTIO timeline builds clips and speech tracks', () => {
  const document = createCharacterDocument({
    id: 'otio-test', name: 'OTIO Test',
    rig: {clips: [{id: 'idle', name: 'Idle', duration: 2, fps: 30, loop: true, inPlace: true}]},
    speech: {utterances: [{id: 'u1', text: 'Hello', voice: 'af_sarah', duration: 1.5, fps: 60, visemeSet: 'oculus15'}]},
  })
  const timeline = buildOtioTimeline(document)
  assert.deepEqual(validateOtioTimeline(timeline), [])
  assert.equal(timeline.track_stack.children.length, 2)
  assert.equal(timeline.track_stack.children[0].children[0].name, 'Idle')
})

test('BVH writer produces a valid hierarchy and motion section', () => {
  const text = writeBvh({
    joints: [
      {name: 'Hips', parent: null, offset: [0, 1, 0]},
      {name: 'Spine', parent: 'Hips', offset: [0, 0.2, 0]},
      {name: 'Head', parent: 'Spine', offset: [0, 0.4, 0]},
    ],
    frames: [
      {position: [0, 0, 0], rotation: {Hips: [0, 0, 0], Spine: [0, 0, 0], Head: [0, 0, 0]}},
      {position: [0, 0.01, 0], rotation: {Hips: [1, 2, 3], Spine: [0, 1, 0], Head: [5, 0, 0]}},
    ],
  })
  assert.deepEqual(validateBvh(text), [])
  assert.match(text, /Frames: 2/)
  assert.match(text, /Frame Time: 0\.033333/)
})

test('OpenFaceFX track converts to a kernel viseme track', () => {
  const track = {
    format: 'openfacefx.track', version: 1, fps: 60, duration: 0.2,
    viseme_set: ['sil', 'PP', 'aa'],
    channels: [
      {name: 'sil', keys: [[0, 1], [0.2, 1]]},
      {name: 'aa', keys: [[0, 0], [0.1, 1], [0.2, 0]]},
      {name: 'bogus', keys: [[0, 1], [0.2, 1]]},
    ],
  }
  const parsed = parseOpenFaceFxTrack(track)
  assert.equal(parsed.visemeSet, 'oculus15')
  assert.equal(parsed.preview, false)
  assert.equal(parsed.frames.length, 13)
  assert.equal(parsed.frames[6].viseme, 'aa')
  const asset = buildUtteranceAsset({id: 'u1', text: 'Hello', voice: 'af_sarah', duration: 0.2, track: parsed})
  assert.deepEqual(validateUtteranceAsset(asset), [])
  assert.equal(sampleUtterance(asset, 0.1).top, 'aa')
})

test('Spark manifest validates 30 fps LINEAR in-place clips', () => {
  const document = createCharacterDocument({
    id: 'spark-test', name: 'Spark Test',
    rig: {clips: [{id: 'walk', name: 'Walk', duration: 2, fps: 60, loop: true, inPlace: true}]},
  })
  const {manifest, validation, losses} = buildSparkManifest(document)
  assert.equal(validation.ok, true)
  assert.equal(manifest.clips[0].fps, 30)
  assert.ok(losses.some(loss => loss.includes('resampled')))
})

test('alive frame is deterministic and exposes the new layers', () => {
  const document = createCharacterDocument({id: 'alive-test', name: 'Alive', alive: {seed: 42}})
  const a = aliveFrame(document, 1.5)
  const b = aliveFrame(document, 1.5)
  assert.deepEqual(a, b)
  assert.equal(a.active.saccade, true)
  assert.equal(a.active.microExpression, true)
  assert.equal(a.active.lookAt, true)
  assert.equal(a.active.idle, true)
  assert.equal(a.active.speech, false)
  assert.ok(Number.isFinite(a.gaze.yaw) && Number.isFinite(a.lookAt.yaw) && Number.isFinite(a.idle.yaw))
  assert.ok(['browRaise', 'browLower', 'cheekRaise', 'lipPress', 'jawSet', 'none'].includes(a.microExpression.name))
})

test('GMR photo-fit records identity and reports representability', async () => {
  const params = {
    model: 'google/gmr-v4 (gmr_head_v4_0)',
    identity: Array.from({length: 253}, (_, i) => i === 0 ? 1.5 : 0),
    expression: Array.from({length: 383}, (_, i) => i === 0 ? 0.5 : 0),
    rotations_rotmats: [[[[1, 0, 0], [0, 1, 0], [0, 0, 1]]], [[[1, 0, 0], [0, 1, 0], [0, 0, 1]]], [[[1, 0, 0], [0, 1, 0], [0, 0, 1]]], [[[1, 0, 0], [0, 1, 0], [0, 0, 1]]]],
    translation_camera_m: [0, 0, 0.35],
  }
  const registry = createDefaultOperationRegistry()
  const document = createCharacterDocument({id: 'fit-test', name: 'Fit Test'})
  const out = await registry.call('character.fit.record', {document, params, id: 'synthetic-fit'})
  assert.equal(out.fit.schema, 'human.fit/1')
  assert.equal(out.representable.identityMorphs, 1)
  assert.equal(out.representable.identityBakedOnly, 83)
  assert.equal(out.document.body.morphs.GNM_Identity_head_000, 1.5)
  assert.equal(out.document.extensions['character.fit'].id, 'synthetic-fit')
})

test('delivery operations are registered and validate', async () => {
  const registry = createDefaultOperationRegistry()
  assert.equal(registry.has('character.delivery.report'), true)
  assert.equal(registry.has('character.delivery.spark'), true)
  assert.equal(registry.has('character.delivery.otio'), true)
  assert.equal(registry.has('character.delivery.vrm'), true)
  assert.equal(registry.has('character.speech.utterance.build'), true)
  assert.equal(registry.has('character.look.set'), true)
  const document = createCharacterDocument({id: 'op-test', name: 'Ops', rig: {clips: [{id: 'idle', name: 'Idle', duration: 2, fps: 30, loop: true, inPlace: true}]}})
  const spark = await registry.call('character.delivery.spark', {document})
  assert.equal(spark.valid, true)
  const otio = await registry.call('character.delivery.otio', {document})
  assert.equal(otio.valid, true)
  const look = await registry.call('character.look.set', {document, preset: 'studio'})
  assert.equal(look.document.look.preset, 'studio')
})
