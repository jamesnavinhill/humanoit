import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createDefaultOperationRegistry, createDefaultProviderRegistry, createCharacterDocument,
  gnmBodyMorphWeights, gnmFaceShapeWeights, gnmVariantFromMorphNames, gnmDictionary, gnmPresetWeights,
  resolveGnmExpression, GNM_BODY_ALL_IDS, GNM_FACE_SHAPE_IDS, GNM_TONGUE_5, GNM_FACS_63,
  GNM_HEAD_PCA, GNM_BODY_BASELINE_MORPHS, GNM_HEAD_DEFAULTS_MORPHS,
  LIMINARA_VRM_HUMANOID, LIMINARA_VRM_BONE_NAMES, liminaraHumanoidFor,
  aliveFrame, textToVisemeTrack, sampleVisemeTrack, ARKIT_52,
} from '../../src/kernel/index.js'

const ops = () => createDefaultOperationRegistry()
const ctx = {providers: createDefaultProviderRegistry()}

test('GNM body proportions resolve to Body_* morph weights with cross terms and posture split', () => {
  assert.equal(GNM_BODY_ALL_IDS.length, 28)
  assert.equal(GNM_FACE_SHAPE_IDS.length, 10)
  const neutral = gnmBodyMorphWeights({})
  assert.deepEqual(neutral.weights, {})
  assert.equal(neutral.posture, 0)
  const tall = gnmBodyMorphWeights({height: 0.5, legs: 0.4})
  assert.equal(tall.weights.Body_height, 0.5)
  assert.ok(Math.abs(tall.weights.Body_legs - 0.4 * (1 + 0.07 * 0.5)) < 1e-9)
  const cross = gnmBodyMorphWeights({bust: 0.5, torso: 0.4, arms: 0.3, armVolume: 0.5, deltoid: 0.2})
  assert.ok(Math.abs(cross.weights['BodyX_bust__torso'] - 0.2) < 1e-9)
  assert.ok(Math.abs(cross.weights['Body_arms'] - (0.3 + 0.14 * 0.3 * 0.5)) < 1e-9)
  assert.ok(Object.keys(cross.weights).some(name => name.startsWith('BodyH_')))
  const posture = gnmBodyMorphWeights({posture: 0.6, shoulders: 0.2})
  assert.equal(posture.posture, 0.6)
  assert.equal(posture.weights.Body_posture, undefined)
  assert.equal(posture.weights.Body_shoulders, 0.2)
})

test('GNM face shape resolves semantic dials to identity morphs on both variants', () => {
  const body = gnmFaceShapeWeights('gnm-body', {jawWidth: 1, noseWidth: -0.5})
  assert.ok(Object.keys(body).length > 10)
  assert.ok(Object.keys(body).every(name => name.startsWith('GNM_Identity_face_')))
  const head = gnmFaceShapeWeights('gnm-head', {jawWidth: 1})
  assert.ok(Object.keys(head).length > 10)
  assert.ok(Object.keys(head).every(name => name.startsWith('GNM_Identity_head_')))
})

test('GNM expression hub: presets, ARKit 52, tongue, visemes and variant detection', () => {
  assert.equal(gnmVariantFromMorphNames(['Body_height', 'GNM_left_eye_region_000', 'GNM_lower_face_region_001']), 'gnm-body')
  assert.equal(gnmVariantFromMorphNames(['Body_height', 'GNM_Identity_head_000', 'GNM_eyes_closed_l']), 'gnm-head')
  assert.equal(gnmVariantFromMorphNames(['Body_height']), null)
  assert.equal(GNM_FACS_63.length, 63)
  assert.equal(GNM_TONGUE_5.length, 5)
  const bodySmile = gnmPresetWeights('gnm-body', 'smile')
  assert.ok(Object.keys(bodySmile).length > 100)
  const headSmile = gnmPresetWeights('gnm-head', 'Smile')
  assert.equal(headSmile.GNM_lip_corner_puller_l, 0.8)
  assert.deepEqual(gnmPresetWeights('gnm-head', 'happy'), headSmile)
  assert.equal(gnmPresetWeights('gnm-head', 'nope'), null)

  const arkit = resolveGnmExpression('gnm-head', {active: 'neutral', features: {'arkit.mouthSmileLeft': 0.5, 'arkit.jawOpen': 0.25}})
  assert.equal(arkit.weights.GNM_lip_corner_puller_l, 0.5)
  assert.equal(arkit.weights.GNM_jaw_drop, 0.25)
  const arkitBody = resolveGnmExpression('gnm-body', {active: 'neutral', features: {'arkit.jawOpen': 1}})
  assert.deepEqual(arkitBody.weights, {})
  assert.ok(arkitBody.loss.includes('arkit-not-supported-on-gnm-body'))

  const tongue = resolveGnmExpression('gnm-head', {active: 'neutral', features: {'tongue.out': 0.7, 'tongue.left': 0.2}})
  assert.equal(tongue.weights.GNM_tongue_out, 0.7)
  assert.equal(tongue.weights.GNM_tongue_left, 0.2)

  const visemesHead = resolveGnmExpression('gnm-head', {active: 'neutral'}, {visemes: {aa: 1}})
  assert.ok(visemesHead.weights.GNM_jaw_drop >= 0.69)
  const visemesBody = resolveGnmExpression('gnm-body', {active: 'neutral'}, {visemes: {U: 1}})
  assert.ok(Object.keys(visemesBody.weights).length > 50)
  const presetAndIntensity = resolveGnmExpression('gnm-head', {active: 'Smile', features: {intensity: 0.5}})
  assert.equal(presetAndIntensity.weights.GNM_lip_corner_puller_l, 0.4)
  assert.equal(Object.keys(gnmDictionary('gnm-body')).length > 10, true)
  assert.equal(gnmDictionary('gnm-head').arkit.length, 52)
  assert.equal(gnmDictionary('gnm-body').arkit.length, 0)
  assert.equal(ARKIT_52.length, 52)
})

test('GNM variant detection prefers head identity; head fixtures expose 21 PCA targets', () => {
  // A GNM Head fixture carries region_* PCA targets alongside the 170
  // GNM_Identity_head morphs: the head identity group must win.
  assert.equal(gnmVariantFromMorphNames(['Body_height', 'GNM_left_eye_region_000', 'GNM_Identity_head_000']), 'gnm-head')
  assert.equal(gnmVariantFromMorphNames(['Body_height', 'GNM_lower_face_region_002', 'GNM_Identity_head_042']), 'gnm-head')
  assert.equal(gnmVariantFromMorphNames(['GNM_eyes_closed_l', 'GNM_tongue_000']), 'gnm-head')
  assert.equal(gnmVariantFromMorphNames(['Body_height', 'GNM_Identity_skel_spine_1', 'GNM_Identity_body_000']), 'gnm-body')
  assert.equal(gnmVariantFromMorphNames(['Body_height', 'GNM_Identity_hand_003']), 'gnm-body')
  assert.equal(gnmVariantFromMorphNames(['Body_height', 'GNM_left_eye_region_000']), 'gnm-body')
  assert.equal(gnmVariantFromMorphNames(['Body_height', 'GNM_lower_face_region_000']), 'gnm-body')
  assert.equal(gnmVariantFromMorphNames([]), null)
  assert.equal(GNM_HEAD_PCA.length, 21)
  assert.ok(GNM_HEAD_PCA.includes('GNM_pupils_000') && GNM_HEAD_PCA.includes('GNM_tongue_mean'))
  const head = gnmDictionary('gnm-head')
  assert.deepEqual(head.pcaExpression, [...GNM_HEAD_PCA])
  assert.equal(head.baselineMorphs, null)
  const body = gnmDictionary('gnm-body')
  assert.deepEqual(body.pcaExpression, [])
  assert.equal(Object.keys(body.baselineMorphs).length, 99)
  assert.equal(Object.keys(GNM_BODY_BASELINE_MORPHS).length, 99)
  assert.equal(GNM_BODY_BASELINE_MORPHS['GNM_Identity_hand_000'], 1.6)
  assert.equal(Object.keys(GNM_HEAD_DEFAULTS_MORPHS).length, 20)
})

test('gnm-body resolveMorphs adds the 99-weight GNM widget baseline; gnm-head rests at zero', async () => {
  const registry = ops()
  const bodyDoc = createCharacterDocument({
    id: 'body-baseline', name: 'Body',
    body: {mesh: {morphTargets: ['Body_height', 'GNM_Identity_skel_spine_1', 'GNM_Identity_body_000', 'GNM_left_eye_region_000']}},
  })
  const neutralBody = await registry.call('character.morphs.resolve', {document: bodyDoc}, ctx)
  assert.equal(neutralBody.variant, 'gnm-body')
  assert.equal(Object.keys(neutralBody.weights).length, 99)
  assert.equal(neutralBody.weights['GNM_Identity_hand_000'], 1.6)
  assert.equal(neutralBody.weights['GNM_Identity_body_000'], -1.5)
  const editedBody = createCharacterDocument({
    ...bodyDoc,
    body: {...bodyDoc.body, morphs: {'GNM_Identity_body_000': 1, Body_height: 0.4}},
  })
  const edited = await registry.call('character.morphs.resolve', {document: editedBody}, ctx)
  assert.ok(Math.abs(edited.weights['GNM_Identity_body_000'] - (-0.5)) < 1e-9)
  assert.equal(edited.weights.Body_height, 0.4)
  assert.equal(Object.keys(edited.weights).length, 100)

  // GNM Head fixtures rest at zero: no baseline is injected.
  const headDoc = createCharacterDocument({
    id: 'head-baseline', name: 'Head',
    body: {mesh: {morphTargets: ['Body_height', 'GNM_Identity_head_000', 'GNM_eyes_closed_l', 'GNM_left_eye_region_000', 'GNM_lip_corner_puller_l']}},
    expressions: {active: 'neutral'},
  })
  const neutralHead = await registry.call('character.morphs.resolve', {document: headDoc}, ctx)
  assert.equal(neutralHead.variant, 'gnm-head')
  assert.deepEqual(neutralHead.weights, {})
  const smileHead = createCharacterDocument({...headDoc, expressions: {active: 'Smile', features: {intensity: 1}}})
  const happyHead = await registry.call('character.morphs.resolve', {document: smileHead}, ctx)
  assert.equal(happyHead.weights.GNM_lip_corner_puller_l, 0.8)
  assert.equal(happyHead.weights['GNM_Identity_head_000'], undefined)
  assert.equal(happyHead.weights['GNM_Identity_hand_000'], undefined)
  assert.ok(Object.keys(happyHead.weights).length >= 2)
})

test('character.morphs.resolve combines body, face shape, expressions and alive blink', async () => {
  const registry = ops()
  const document = createCharacterDocument({
    id: 'resolve', name: 'Resolve',
    body: {
      proportions: {height: 0.4, jawWidth: 0.5, shoulders: 0.2},
      morphs: {Body_neck: 0.1},
      mesh: {morphTargets: ['Body_height', 'GNM_left_eye_region_000']},
    },
    expressions: {active: 'Smile', features: {intensity: 0.5}},
    alive: {provider: 'humanoit-alive', seed: 7, layers: {blink: {enabled: true, weight: 1, settings: {ratePerMin: 30}}}},
  })
  const resolved = await registry.call('character.morphs.resolve', {document}, ctx)
  assert.equal(resolved.variant, 'gnm-body')
  assert.equal(resolved.weights.Body_height, 0.4)
  assert.equal(resolved.weights.Body_neck, 0.1)
  assert.ok(Object.keys(resolved.weights).some(name => name.startsWith('GNM_Identity_face_')))
  assert.ok(Object.keys(resolved.weights).length > 150)
  assert.equal(resolved.alive, null)
  let blinked = null
  for (let t = 0; t < 3; t += 0.01) {
    const frame = await registry.call('character.alive.frame', {document, time: t}, ctx)
    if (frame.blinkL > 0.5) { blinked = {t, frame}; break }
  }
  assert.ok(blinked, 'seeded blink occurs within 3 seconds')
  const withBlink = await registry.call('character.morphs.resolve', {document, aliveTime: blinked.t}, ctx)
  assert.ok(Object.keys(withBlink.weights).length > Object.keys(resolved.weights).length)
  assert.equal(withBlink.alive.time, blinked.t)
  const visemes = await registry.call('character.morphs.resolve', {document, visemes: {aa: 1}}, ctx)
  assert.notDeepEqual(visemes.weights, resolved.weights)
})

test('character.shape.set, expression.set, pose.set and alive.set edit documents through operations', async () => {
  const registry = ops()
  let document = createCharacterDocument({id: 'lab', name: 'Lab'})
  const shaped = await registry.call('character.shape.set', {
    document,
    proportions: {height: 0.3, shoulders: 0.4, bust: 0.5},
    morphs: {GNM_Identity_face_000: 1.2},
    heightMeters: 1.72,
  }, ctx)
  document = shaped.document
  assert.equal(document.body.proportions.height, 0.3)
  assert.equal(document.body.morphs.GNM_Identity_face_000, 1.2)
  assert.equal(document.body.heightMeters, 1.72)
  assert.ok(shaped.changed.includes('height'))
  await assert.rejects(() => registry.call('character.shape.set', {document, proportions: {nope: 1}}, ctx), error => error.code === 'invalid_input')
  await assert.rejects(() => registry.call('character.shape.set', {document, morphs: {NotAMorph: 1}}, ctx), error => error.code === 'invalid_input')

  const smile = await registry.call('character.expression.set', {document, preset: 'smile', intensity: 0.8, gaze: {yaw: 12, pitch: -6}}, ctx)
  document = smile.document
  assert.equal(document.expressions.active, 'Smile')
  assert.equal(document.expressions.preset, 'Smile')
  assert.equal(document.expressions.features.intensity, 0.8)
  assert.deepEqual(document.expressions.gaze, {yaw: 12, pitch: -6})
  await assert.rejects(() => registry.call('character.expression.set', {document, preset: 'not-a-preset'}, ctx), error => error.code === 'invalid_input')

  const arkit = await registry.call('character.expression.set', {
    document, preset: 'neutral', arkit: {eyeBlinkLeft: 0.6, mouthSmileRight: 0.4}, tongue: {out: 0.2}, visemes: {aa: 0.5},
  }, ctx)
  document = arkit.document
  assert.equal(document.expressions.features['arkit.eyeBlinkLeft'], 0.6)
  assert.equal(document.expressions.features['tongue.out'], 0.2)
  assert.equal(document.expressions.features['viseme.aa'], 0.5)
  await assert.rejects(() => registry.call('character.expression.set', {document, arkit: {notAnArkit: 1}}, ctx), error => error.code === 'invalid_input')

  const posed = await registry.call('character.pose.set', {document, fingers: 0.6, toes: 0.2, preset: 'study'}, ctx)
  document = posed.document
  assert.equal(document.body.pose.preset, 'study')
  assert.equal(document.body.pose.angles.fingers, 0.6)
  assert.equal(document.body.pose.angles.toes, 0.2)

  const alive = await registry.call('character.alive.set', {
    document, seed: 42, layers: {breath: {settings: {rateHz: 0.3}}, blink: {enabled: false}},
  }, ctx)
  document = alive.document
  assert.equal(document.alive.provider, 'humanoit-alive')
  assert.equal(document.alive.seed, 42)
  assert.equal(document.alive.layers.breath.settings.rateHz, 0.3)
  assert.equal(document.alive.layers.breath.settings.depth, 1)
  assert.equal(document.alive.layers.blink.enabled, false)
  const frame = await registry.call('character.alive.frame', {document, time: 2}, ctx)
  assert.equal(frame.blinkL, 0)
  assert.equal(frame.active.blink, false)
  const again = await registry.call('character.alive.frame', {document, time: 2}, ctx)
  assert.deepEqual(frame, again)

  const reset = await registry.call('character.expression.set', {document, reset: true}, ctx)
  assert.equal(reset.document.expressions.active, 'neutral')
  assert.deepEqual(reset.document.expressions.features, {})
})

test('alive layers are deterministic from seed and time', () => {
  const doc = seed => ({alive: {seed, layers: {}}})
  const a = aliveFrame(doc(5), 3.2)
  const b = aliveFrame(doc(5), 3.2)
  assert.deepEqual(a, b)
  const c = aliveFrame(doc(6), 3.2)
  assert.notDeepEqual(a, c)
  const early = aliveFrame(doc(5), 0)
  const late = aliveFrame(doc(5), 1)
  assert.notEqual(early.breath, late.breath)
  const off = aliveFrame({alive: {seed: 5, layers: {breath: {enabled: false}, sway: {enabled: false}}}}, 1.5)
  assert.equal(off.breath, 0)
  assert.deepEqual(off.sway, {yaw: 0, pitch: 0, roll: 0})
})

test('preview viseme track maps text to Oculus 15 visemes and samples', async () => {
  const registry = ops()
  const track = await registry.call('character.speech.viseme.track', {text: 'Hello, Liminara.'}, ctx)
  assert.equal(track.visemeSet, 'oculus15')
  assert.equal(track.preview, true)
  assert.ok(track.duration > 0.5)
  assert.ok(track.frames.some(frame => frame.viseme === 'aa'))
  assert.equal(track.frames[0].viseme, 'sil')
  assert.equal(track.frames[track.frames.length - 1].viseme, 'sil')
  const sample = await registry.call('character.speech.viseme.sample', {text: 'Hello, Liminara.', time: track.duration - 0.01}, ctx)
  assert.equal(sample.top, 'sil')
  const mid = await registry.call('character.speech.viseme.sample', {text: 'aa', time: 0.08 + 0.03}, ctx)
  assert.ok(mid.weights.aa > 0.5)
  const track2 = textToVisemeTrack('aa')
  assert.deepEqual(sampleVisemeTrack(track2, 0.1).top, 'aa')
})

test('Liminara VRM humanoid map covers all 55 VRM bones and validates', async () => {
  const registry = ops()
  assert.equal(Object.keys(LIMINARA_VRM_HUMANOID).length, 55)
  assert.equal(new Set(LIMINARA_VRM_BONE_NAMES).size, 55)
  const bones = [...LIMINARA_VRM_BONE_NAMES, 'chestLower_039', 'upperTeeth_092', 'head_091_0']
  const mapped = liminaraHumanoidFor(bones)
  assert.equal(mapped.source, 'liminara')
  assert.equal(mapped.validation.ok, true)
  assert.equal(mapped.validation.presentCount, 55)
  assert.deepEqual(mapped.validation.missingRequired, [])
  assert.equal(mapped.humanoid.hips, 'hip_03')
  assert.equal(mapped.humanoid.leftLittleDistal, 'lPinky3_065')
  assert.equal(mapped.humanoid.rightRingIntermediate, 'rRing2_00')
  assert.equal(mapped.humanoid.jaw, 'lowerJaw_093')
  const doc = createCharacterDocument({id: 'rig', name: 'Rig'})
  const query = await registry.call('rig.humanoid.map', {document: doc, bones}, ctx)
  assert.equal(query.source, 'liminara')
  assert.equal(query.mappedCount, 55)
  const applied = await registry.call('rig.humanoid.apply', {document: doc, bones}, ctx)
  assert.equal(applied.document.rig.humanoidSource, 'liminara')
  assert.equal(applied.document.rig.jointCount, bones.length)
  assert.equal(applied.document.rig.humanoid.leftThumbProximal, 'lThumb2_048')
  const fromDoc = await registry.call('rig.humanoid.map', {document: applied.document}, ctx)
  assert.equal(fromDoc.source, 'document')
  assert.equal(fromDoc.validation.ok, true)
  const other = liminaraHumanoidFor(['Root', 'Hips', 'Spine'])
  assert.equal(other.source, 'none')
  assert.equal(other.validation.ok, false)
  await assert.rejects(() => registry.call('rig.humanoid.apply', {document: doc, bones: ['Root', 'Hips']}, ctx), error => error.code === 'invalid_input')
})
