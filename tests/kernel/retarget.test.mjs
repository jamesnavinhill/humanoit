import assert from 'node:assert/strict'
import test from 'node:test'
import {createDefaultOperationRegistry, retargetClip, retargetCoverage} from '../../src/kernel/index.js'
import {LIMINARA_VRM_HUMANOID} from '../../src/kernel/standards/liminara-rig.js'

// Mixamo-family humanoid map (mixamorig:* nodes) - the second family.
const MIXAMO_HUMANOID = {
  hips: 'mixamorig:Hips', spine: 'mixamorig:Spine', chest: 'mixamorig:Spine1', upperChest: 'mixamorig:Spine2',
  neck: 'mixamorig:Neck', head: 'mixamorig:Head', jaw: 'mixamorig:Jaw',
  leftUpperLeg: 'mixamorig:LeftUpLeg', leftLowerLeg: 'mixamorig:LeftLeg', leftFoot: 'mixamorig:LeftFoot', leftToes: 'mixamorig:LeftToeBase',
  rightUpperLeg: 'mixamorig:RightUpLeg', rightLowerLeg: 'mixamorig:RightLeg', rightFoot: 'mixamorig:RightFoot', rightToes: 'mixamorig:RightToeBase',
  leftShoulder: 'mixamorig:LeftShoulder', leftUpperArm: 'mixamorig:LeftArm', leftLowerArm: 'mixamorig:LeftForeArm', leftHand: 'mixamorig:LeftHand',
  rightShoulder: 'mixamorig:RightShoulder', rightUpperArm: 'mixamorig:RightArm', rightLowerArm: 'mixamorig:RightForeArm', rightHand: 'mixamorig:RightHand',
  leftThumbDistal: 'mixamorig:LeftHandThumb3', leftIndexDistal: 'mixamorig:LeftHandIndex3', leftMiddleDistal: 'mixamorig:LeftHandMiddle3',
  leftRingDistal: 'mixamorig:LeftHandRing3', leftLittleDistal: 'mixamorig:LeftHandPinky3',
  rightThumbDistal: 'mixamorig:RightHandThumb3', rightIndexDistal: 'mixamorig:RightHandIndex3', rightMiddleDistal: 'mixamorig:RightHandMiddle3',
  rightRingDistal: 'mixamorig:RightHandRing3', rightLittleDistal: 'mixamorig:RightHandPinky3',
}

const liminaraClip = {
  name: 'Wave', duration: 2.0, fps: 30, loop: false, inPlace: true,
  tracks: [
    {node: 'hip_03', path: 'rotation', times: [0, 0.5, 1], values: [0, 0, 0, 1, 0.1, 0, 0, 1, 0.2, 0, 0, 1]},
    {node: 'head_091', path: 'rotation', times: [0, 1], values: [0, 0, 0, 1, 0, 0.2, 0, 1]},
    {node: 'lThumb1_047', path: 'rotation', times: [0, 1], values: [0, 0, 0, 1, 0.3, 0, 0, 1]},
    {node: 'custom_bone_999', path: 'rotation', times: [0], values: [0, 0, 0, 1]},
  ],
}

test('retarget remaps tracks through the humanoid hub and drops unmapped bones', () => {
  const out = retargetClip(liminaraClip, {sourceHumanoid: LIMINARA_VRM_HUMANOID, targetHumanoid: MIXAMO_HUMANOID})
  assert.equal(out.stats.sourceTracks, 4)
  assert.equal(out.stats.retargeted, 2)
  assert.equal(out.stats.dropped, 2) // custom bone + leftThumbProximal (no target counterpart)
  assert.equal(out.clip.tracks[0].node, 'mixamorig:Hips')
  assert.equal(out.clip.tracks[0].humanoidBone, 'hips')
  assert.equal(out.clip.tracks[1].node, 'mixamorig:Head')
  assert.deepEqual(out.dropped.map(item => item.node).sort(), ['custom_bone_999', 'lThumb1_047'])
  assert.ok(out.loss.length)
  assert.equal(out.stats.bonesMapped, 2)
})

test('retargetCoverage reports shared, source-only and target-only bones', () => {
  const coverage = retargetCoverage(LIMINARA_VRM_HUMANOID, MIXAMO_HUMANOID)
  assert.ok(coverage.shared.includes('hips') && coverage.shared.includes('head'))
  assert.equal(coverage.coverage, 1) // every Mixamo bone exists on the Liminara map
  assert.ok(coverage.targetOnly.length === 0)
  assert.ok(coverage.sourceOnly.length > 0) // Liminara has finger intermediates the Mixamo map omits
})

test('anim.retarget operation validates and returns a loss report', async () => {
  const registry = createDefaultOperationRegistry()
  const out = await registry.call('anim.retarget', {clip: liminaraClip, sourceHumanoid: LIMINARA_VRM_HUMANOID, targetHumanoid: MIXAMO_HUMANOID})
  assert.equal(out.stats.retargeted, 2)
  assert.equal(out.coverage.shared.length > 0, true)
  await assert.rejects(
    () => registry.call('anim.retarget', {clip: liminaraClip, sourceHumanoid: {}, targetHumanoid: MIXAMO_HUMANOID}),
    error => error.code === 'invalid_input',
  )
})
