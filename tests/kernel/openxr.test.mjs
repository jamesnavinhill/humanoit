import assert from 'node:assert/strict'
import test from 'node:test'
import {OPENXR_VRM_HUMANOID, OPENXR_DROPPED_JOINTS, looksLikeOpenxrRig, openxrHumanoidFor} from '../../src/kernel/standards/openxr.js'
import {VRM1_HUMANOID_BONES} from '../../src/kernel/standards/vrm.js'

// Joint names of the official GNM Body skeleton as written by the upstream
// openxr_avatar exporter (synthetic fixture: names only, no asset data).
export const GNM_BODY_JOINTS = [
  'hips', 'spine_1', 'spine_2', 'spine_3', 'neck', 'head', 'left_eye', 'right_eye',
  ...['right', 'left'].flatMap(side => [
    side + '_shoulder', side + '_arm', side + '_elbow', side + '_hand',
    ...['thumb', 'index', 'middle', 'ring', 'pinky'].flatMap(f => [1, 2, 3, 4].map(i => side + '_hand_' + f + '_' + i)),
  ]),
  'right_leg', 'right_knee', 'right_foot', 'right_toe_base', 'left_leg', 'left_knee', 'left_foot', 'left_toe_base', 'avatar_root',
]

test('OpenXR joint names map onto the VRM 1.0 humanoid with every required bone present', () => {
  assert.equal(looksLikeOpenxrRig(GNM_BODY_JOINTS), true)
  const {humanoid, validation, source} = openxrHumanoidFor(GNM_BODY_JOINTS)
  assert.equal(source, 'openxr')
  assert.equal(validation.ok, true)
  assert.equal(validation.presentCount, VRM1_HUMANOID_BONES.length - 1) // the GNM Body skeleton has no jaw joint
  assert.equal(humanoid.hips, 'hips')
  assert.equal(humanoid.leftLittleDistal, 'left_hand_pinky_3')
  assert.equal(humanoid.rightThumbMetacarpal, 'right_hand_thumb_1')
  assert.equal(humanoid.jaw, undefined)
  assert.equal(Object.values(humanoid).every(joint => GNM_BODY_JOINTS.includes(joint)), true)
})

test('OpenXR finger tips and the avatar root are recorded loss, never mapped', () => {
  assert.equal(OPENXR_DROPPED_JOINTS.includes('left_hand_index_4'), true)
  assert.equal(OPENXR_DROPPED_JOINTS.includes('avatar_root'), true)
  assert.equal(Object.values(OPENXR_VRM_HUMANOID).some(joint => /_4$|avatar_root/.test(joint)), false)
})

test('Skeletons that are not OpenXR joint names do not produce an OpenXR map', () => {
  assert.equal(openxrHumanoidFor(['hip_03', 'head_091']).source, 'none')
  assert.equal(openxrHumanoidFor([]).source, 'none')
})
