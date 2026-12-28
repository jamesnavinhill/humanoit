import assert from 'node:assert/strict'
import test from 'node:test'
import {
  fromLegacyProject, toLegacyState, migrateLegacyProject, isLegacyProject, legacyEngineOf,
  LEGACY_ENGINE_PROVIDERS, LEGACY_ENGINE_ACCESS,
} from '../../src/legacy/index.js'
import {legacyStates} from './fixtures.mjs'
import {documentHash, safeParseDocument, parseDocument, createCharacterDocument} from '../../src/kernel/index.js'

test('legacy detection accepts project states and rejects documents', () => {
  for (const [engine, make] of Object.entries(legacyStates)) {
    const state = make()
    assert.equal(isLegacyProject(state), true)
    assert.equal(legacyEngineOf(state), engine)
    assert.equal(Object.hasOwn(LEGACY_ENGINE_PROVIDERS, engine), true)
  }
  assert.equal(isLegacyProject({version: 3, preset: 'neutral'}), true)
  assert.equal(isLegacyProject(createCharacterDocument({id: 'doc', name: 'Doc'})), false)
  assert.equal(isLegacyProject(null), false)
  assert.equal(isLegacyProject('text'), false)
  assert.equal(legacyEngineOf({engine: 'unknown'}), 'epic')
})

test('every legacy engine projects to a valid CharacterDocument and round-trips exactly', async () => {
  for (const [engine, make] of Object.entries(legacyStates)) {
    const state = make()
    const doc = fromLegacyProject(state)
    assert.equal(safeParseDocument(doc).success, true, engine + ' document validates')
    assert.equal(doc.schema, 'human.character/1')
    assert.equal(doc.id, 'legacy-character')
    assert.equal(doc.name, state.name)
    assert.equal(doc.access, LEGACY_ENGINE_ACCESS[engine])
    assert.equal(doc.identity.provider, LEGACY_ENGINE_PROVIDERS[engine])
    assert.equal(doc.body.provider, LEGACY_ENGINE_PROVIDERS[engine])
    assert.deepEqual(doc.extensions.legacy.state, state)
    assert.equal(doc.extensions.legacy.format, 'humanoit.project/3')
    assert.equal(doc.extensions.legacy.provider, LEGACY_ENGINE_PROVIDERS[engine])
    const restored = toLegacyState(doc)
    assert.deepEqual(restored, state, engine + ' round-trip is lossless')
    const again = fromLegacyProject(restored)
    assert.equal(await documentHash(again), await documentHash(doc), engine + ' canonical hash is stable')
  }
})

test('legacy projections mirror their portable subsets', () => {
  const glbState = legacyStates.glb()
  const glb = fromLegacyProject(glbState, {id: 'liminara'})
  assert.equal(glb.id, 'liminara')
  assert.deepEqual(glb.body.morphs, {Body_height: 0.2, Face_smile: 1})
  assert.equal(glb.expressions.active, 'Happy')
  assert.deepEqual(glb.expressions.gaze, {yaw: 4, pitch: -2})
  assert.deepEqual(glb.expressions.features, {teethWhiten: 0.2, lipTint: 0.5, lipColor: '#b64f5b'})
  assert.equal(glb.rig.provider, 'gltf')
  assert.deepEqual(glb.rig.clips.map(clip => clip.name), ['Wave'])
  assert.equal(glb.rig.clips[0].duration, 2.4)
  assert.equal(glb.look.preset, 'studio')
  assert.equal(glb.look.settings.skin, '#e4b7a6')
  assert.equal(glb.physics.provider, 'three-springbone')
  assert.equal(glb.speech.settings.on, true)

  const epicState = legacyStates.epic()
  const epic = fromLegacyProject(epicState, {id: 'epic-local'})
  assert.equal(epic.access, 'local-only')
  assert.deepEqual(epic.body.morphs, {0: 0.2, 1: -0.1, 7: 0.5})
  assert.deepEqual(epic.body.proportions, {height: 1.74, shoulder: 0.12})
  assert.equal(epic.body.pose.preset, 'study')
  assert.deepEqual(epic.body.pose.angles, {head: 5, neck_01: -2})
  assert.equal(epic.garments.length, 1)
  assert.equal(epic.garments[0].id, 'jacket-1')
  assert.equal(epic.garments[0].provider, 'humanoit-clothing-atelier')

  assert.equal(fromLegacyProject(legacyStates.genesis()).access, 'restricted')
  assert.equal(fromLegacyProject(legacyStates.daz()).access, 'restricted')
  assert.equal(fromLegacyProject(legacyStates.daz()).look.preset, 'clay')
  assert.equal(fromLegacyProject(legacyStates.momentum()).access, 'local-only')
  assert.equal(fromLegacyProject(legacyStates.momentum()).physics.provider, 'none')
})

test('canonical edits made on the document are overlaid onto the legacy state', () => {
  const glbState = legacyStates.glb()
  const doc = fromLegacyProject(glbState, {id: 'liminara'})
  const edited = parseDocument(structuredClone(doc))
  edited.name = 'Liminara Edited'
  edited.body.morphs = {Body_height: 0.75, Face_smile: 0.25}
  edited.expressions.active = 'Surprised'
  edited.expressions.gaze = {yaw: 12, pitch: -4}
  edited.expressions.features = {teethWhiten: 0.8, lipColor: '#aa2233'}
  edited.body.pose = {preset: 'walk', angles: {head: 3}, translations: {root: [0, 0.02, 0]}}
  edited.look.settings = {...edited.look.settings, skin: '#112233'}
  const state = toLegacyState(edited)
  assert.equal(state.name, 'Liminara Edited')
  assert.deepEqual(state.glb.morphs, {Body_height: 0.75, Face_smile: 0.25})
  assert.equal(state.glb.face.expressionChip, 'Surprised')
  assert.deepEqual(state.glb.face.gaze, {yaw: 12, pitch: -4})
  assert.deepEqual(state.glb.face.features, {teethWhiten: 0.8, lipColor: '#aa2233'})
  assert.equal(state.pose, 'walk')
  assert.deepEqual(state.angles, {head: 3})
  assert.deepEqual(state.translations, {root: [0, 0.02, 0]})
  assert.equal(state.look.skin, '#112233')
  // Everything the edit did not touch stays byte-for-byte from the snapshot.
  assert.equal(state.look.top, glbState.look.top)
  assert.equal(state.glb.character, 'liminara')
  assert.deepEqual(state.glb.motion, glbState.glb.motion)
  assert.deepEqual(state.glb.face.transform, glbState.glb.face.transform)
  // Re-projecting the edited state carries the edits in the canonical document.
  const reprojected = fromLegacyProject(state, {id: 'liminara'})
  assert.equal(reprojected.name, 'Liminara Edited')
  assert.deepEqual(reprojected.body.morphs, {Body_height: 0.75, Face_smile: 0.25})
  assert.equal(reprojected.expressions.active, 'Surprised')

  const epicState = legacyStates.epic()
  const epic = parseDocument(fromLegacyProject(epicState))
  epic.name = 'Epic Edited'
  epic.body.morphs = {0: 0.9}
  epic.body.pose = {preset: 'relaxed', angles: {head: 8}, translations: {}}
  epic.look.settings = {...epic.look.settings, shade: 'clay'}
  const epicStateOut = toLegacyState(epic)
  assert.equal(epicStateOut.name, 'Epic Edited')
  assert.deepEqual(epicStateOut.targets, {0: 0.9})
  assert.equal(epicStateOut.pose, 'relaxed')
  assert.deepEqual(epicStateOut.angles, {head: 8})
  assert.equal(epicStateOut.look.shade, 'clay')
  assert.deepEqual(epicStateOut.wardrobe, epicState.wardrobe)
})

test('migrateLegacyProject returns the document plus a loss report and steps', () => {
  const state = legacyStates.glb()
  const result = migrateLegacyProject(state, {id: 'liminara'})
  assert.equal(result.document.id, 'liminara')
  assert.equal(result.loss.schema, 'human.loss/1')
  assert.equal(result.loss.operation, 'document.migrate')
  assert.equal(result.loss.preservedIn, 'extensions.legacy.state')
  assert.deepEqual(result.loss.dropped, [])
  assert.equal(result.loss.notes.length >= 2, true)
  assert.deepEqual(result.steps, ['humanoit.project/3 -> human.character/1'])
})

test('toLegacyState refuses documents that did not come from a legacy project', () => {
  const doc = createCharacterDocument({id: 'fresh', name: 'Fresh'})
  assert.throws(() => toLegacyState(doc), /legacy projection/)
})
