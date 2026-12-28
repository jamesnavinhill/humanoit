import assert from 'node:assert/strict'
import test from 'node:test'
import {SOMA_VRM_HUMANOID, SOMA_DROPPED_JOINTS, bvhToClip, eulerToQuaternion, parseBvh, somaCoverage} from '../../src/kernel/standards/soma.js'
import {LIMINARA_VRM_HUMANOID} from '../../src/kernel/standards/liminara-rig.js'
import {retargetClip, retargetCoverage} from '../../src/kernel/standards/retarget.js'

const BVH = `HIERARCHY
ROOT Hips
{
  OFFSET 0.0 100.0 0.0
  CHANNELS 6 Xposition Yposition Zposition Zrotation Yrotation Xrotation
  JOINT LeftLeg
  {
    OFFSET 0.0 -50.0 0.0
    CHANNELS 3 Zrotation Yrotation Xrotation
    End Site
    {
      OFFSET 0.0 -10.0 0.0
    }
  }
  JOINT Head
  {
    OFFSET 0.0 80.0 0.0
    CHANNELS 3 Zrotation Yrotation Xrotation
    End Site
    {
      OFFSET 0.0 10.0 0.0
    }
  }
}
MOTION
Frames: 2
Frame Time: 0.033333
0.0 100.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0
1.0 101.0 0.0 10.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0 0.0
`

test('SOMA humanoid map covers every VRM bone exactly once', () => {
  const joints = Object.values(SOMA_VRM_HUMANOID)
  assert.equal(new Set(joints).size, joints.length)
  assert.ok(joints.includes('Hips') && joints.includes('LeftHandPinky3') && joints.includes('Neck2'))
  assert.equal(somaCoverage().humanoidBones, Object.keys(SOMA_VRM_HUMANOID).length)
  assert.ok(SOMA_DROPPED_JOINTS.includes('LeftHandIndex4') && SOMA_DROPPED_JOINTS.includes('Neck1'))
})

test('parseBvh reads hierarchy, channels and frames', () => {
  const parsed = parseBvh(BVH)
  assert.deepEqual(parsed.joints.map(joint => joint.name), ['Hips', 'LeftLeg', 'Head'])
  assert.equal(parsed.joints[1].parent, 'Hips')
  assert.equal(parsed.frames.length, 2)
  assert.ok(Math.abs(parsed.fps - 30) < 0.01)
})

test('eulerToQuaternion is identity for zeros and unit-norm for 90 degrees', () => {
  assert.deepEqual(eulerToQuaternion([0, 0, 0], 'ZYX'), [0, 0, 0, 1])
  const q = eulerToQuaternion([90, 0, 0], 'ZYX')
  assert.ok(Math.abs(Math.hypot(...q) - 1) < 1e-9)
  assert.ok(Math.abs(Math.abs(q[2]) - Math.SQRT1_2) < 1e-9)
})

test('bvhToClip produces kernel tracks and retargets SOMA -> Liminara', () => {
  const clip = bvhToClip(BVH, {name: 'fixture walk'})
  assert.equal(clip.tracks.find(track => track.node === 'Hips' && track.path === 'position').values.length, 6)
  assert.equal(clip.tracks.find(track => track.node === 'Head' && track.path === 'rotation').values.length, 8)
  const out = retargetClip(clip, {sourceHumanoid: SOMA_VRM_HUMANOID, targetHumanoid: LIMINARA_VRM_HUMANOID})
  assert.equal(out.stats.retargeted, 4) // Hips position+rotation, LeftLeg rotation, Head rotation
  assert.equal(out.clip.tracks.find(track => track.humanoidBone === 'head').node, 'head_091')
  assert.equal(out.clip.tracks.find(track => track.humanoidBone === 'leftUpperLeg').node, 'lThighBend_05')
  const coverage = retargetCoverage(SOMA_VRM_HUMANOID, LIMINARA_VRM_HUMANOID)
  assert.ok(coverage.coverage > 0.8, 'expected > 80% shared bones')
})