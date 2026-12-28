// SOMA (Kimodo / NVlabs SOMA-X) 77-joint skeleton -> VRM 1.0 humanoid hub (M6).
// Joint names and hierarchy mirror kimodo/skeleton/definitions.py (Apache-2.0);
// the Kimodo model itself is NVIDIA Open Model License (weights stay private).
// SOMA fingers carry 4 segments + End; VRM 1.0 carries 3, so the 4th segment
// and End joints are dropped on retarget (recorded loss, not silent).
import {VRM1_HUMANOID_BONES} from './vrm.js'

const finger = (side, soma) => ({
  [`${side}ThumbMetacarpal`]: `${soma}Thumb1`,
  [`${side}ThumbProximal`]: `${soma}Thumb2`,
  [`${side}ThumbDistal`]: `${soma}Thumb3`,
  [`${side}IndexProximal`]: `${soma}Index1`,
  [`${side}IndexIntermediate`]: `${soma}Index2`,
  [`${side}IndexDistal`]: `${soma}Index3`,
  [`${side}MiddleProximal`]: `${soma}Middle1`,
  [`${side}MiddleIntermediate`]: `${soma}Middle2`,
  [`${side}MiddleDistal`]: `${soma}Middle3`,
  [`${side}RingProximal`]: `${soma}Ring1`,
  [`${side}RingIntermediate`]: `${soma}Ring2`,
  [`${side}RingDistal`]: `${soma}Ring3`,
  [`${side}LittleProximal`]: `${soma}Pinky1`,
  [`${side}LittleIntermediate`]: `${soma}Pinky2`,
  [`${side}LittleDistal`]: `${soma}Pinky3`,
})

export const SOMA_VRM_HUMANOID = Object.freeze({
  hips: 'Hips',
  spine: 'Spine1',
  chest: 'Spine2',
  upperChest: 'Chest',
  neck: 'Neck2',
  head: 'Head',
  leftEye: 'LeftEye',
  rightEye: 'RightEye',
  jaw: 'Jaw',
  leftUpperLeg: 'LeftLeg',
  leftLowerLeg: 'LeftShin',
  leftFoot: 'LeftFoot',
  leftToes: 'LeftToeBase',
  rightUpperLeg: 'RightLeg',
  rightLowerLeg: 'RightShin',
  rightFoot: 'RightFoot',
  rightToes: 'RightToeBase',
  leftShoulder: 'LeftShoulder',
  leftUpperArm: 'LeftArm',
  leftLowerArm: 'LeftForeArm',
  leftHand: 'LeftHand',
  rightShoulder: 'RightShoulder',
  rightUpperArm: 'RightArm',
  rightLowerArm: 'RightForeArm',
  rightHand: 'RightHand',
  ...finger('left', 'LeftHand'),
  ...finger('right', 'RightHand'),
})

export const SOMA_DROPPED_JOINTS = Object.freeze([
  'Neck1', 'HeadEnd', 'LeftToeEnd', 'RightToeEnd',
  'LeftHandThumbEnd', 'RightHandThumbEnd',
  'LeftHandIndex4', 'LeftHandIndexEnd', 'LeftHandMiddle4', 'LeftHandMiddleEnd',
  'LeftHandRing4', 'LeftHandRingEnd', 'LeftHandPinky4', 'LeftHandPinkyEnd',
  'RightHandIndex4', 'RightHandIndexEnd', 'RightHandMiddle4', 'RightHandMiddleEnd',
  'RightHandRing4', 'RightHandRingEnd', 'RightHandPinky4', 'RightHandPinkyEnd',
])

export const SOMA_LOSS_NOTES = Object.freeze([
  'SOMA finger segment 4 and End joints have no VRM 1.0 counterpart and are dropped on retarget.',
  'SOMA Neck1 folds into the single VRM neck bone (Neck2).',
])

// --- BVH parsing -----------------------------------------------------------

// Parse a BVH hierarchy + motion into joints (in file order) and raw frames.
// Each joint: {name, parent, offset:[x,y,z], channels:[...]}.
// Each frame: array of numbers in the same channel order as the hierarchy.
export function parseBvh(text) {
  if (typeof text !== 'string' || !text.startsWith('HIERARCHY')) throw new Error('BVH must start with HIERARCHY')
  const lines = text.split(/\r?\n/)
  const motionAt = lines.findIndex(line => line.trim() === 'MOTION')
  if (motionAt < 0) throw new Error('BVH has no MOTION section')
  const joints = []
  const stack = []
  let current = null
  for (let i = 0; i < motionAt; i++) {
    const line = lines[i].trim()
    if (!line || line === '{' || line === '}') {
      if (line === '}') stack.pop()
      continue
    }
    if (line.startsWith('ROOT ') || line.startsWith('JOINT ')) {
      const name = line.split(/\s+/)[1]
      current = {name, parent: stack.length ? stack[stack.length - 1].name : null, offset: [0, 0, 0], channels: []}
      joints.push(current)
      stack.push(current)
      continue
    }
    if (line.startsWith('OFFSET ') && current) current.offset = line.slice(7).trim().split(/\s+/).map(Number)
    if (line.startsWith('CHANNELS ') && current) current.channels = line.slice(9).trim().split(/\s+/).slice(1)
  }
  let frameCount = 0
  let frameTime = 1 / 30
  const frames = []
  for (let i = motionAt + 1; i < lines.length; i++) {
    const line = lines[i].trim()
    if (line.startsWith('Frames:')) frameCount = Number(line.slice(7).trim())
    else if (line.startsWith('Frame Time:')) frameTime = Number(line.slice(11).trim())
    else if (line && !line.startsWith('Frames:') && !line.startsWith('Frame Time:')) frames.push(line.split(/\s+/).map(Number))
  }
  if (frameCount && frames.length !== frameCount) throw new Error(`BVH declares ${frameCount} frames but has ${frames.length}`)
  const expected = joints.reduce((n, joint) => n + joint.channels.length, 0)
  for (const frame of frames) if (frame.length !== expected) throw new Error(`BVH frame has ${frame.length} values, expected ${expected}`)
  return {joints, frames, frameTime, fps: frameTime > 0 ? 1 / frameTime : 30}
}

// Euler angles in channel order (degrees) -> quaternion [x, y, z, w].
// order is the channel axis sequence, e.g. 'ZYX' for Kimodo/SOMA BVH exports
// (R = Rz * Ry * Rx). 'XYZ' gives R = Rx * Ry * Rz.
const quatMul = (a, b) => [ // [x, y, z, w] Hamilton product a * b
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]

export function eulerToQuaternion(angles, order = 'ZYX') {
  // Compose single-axis quaternions in channel order: q = q_first * q_second * q_third.
  let q = [0, 0, 0, 1]
  for (let i = 0; i < 3; i++) {
    const half = angles[i] * Math.PI / 360
    const axis = [0, 0, 0]
    axis['XYZ'.indexOf(order[i])] = Math.sin(half)
    q = quatMul(q, [...axis, Math.cos(half)])
  }
  return q
}

// Convert a BVH clip into the kernel clip format used by anim.retarget:
// rotation tracks carry quaternion [x,y,z,w] per key; the root position
// channels become a position track. Unmapped joints are kept (retarget
// drops them with a loss report).
export function bvhToClip(text, {name = 'Kimodo clip', loop = false} = {}) {
  const {joints, frames, frameTime, fps} = parseBvh(text)
  const tracks = []
  const times = frames.map((_, index) => index * frameTime)
  let cursor = 0
  for (const joint of joints) {
    const slice = joint.channels.map((_, k) => cursor + k)
    cursor += joint.channels.length
    const positionChannels = slice.filter((_, k) => /position$/.test(joint.channels[k]))
    const rotationChannels = slice.filter((_, k) => /rotation$/.test(joint.channels[k]))
    if (positionChannels.length === 3) {
      const values = []
      for (const frame of frames) values.push(...positionChannels.map(index => frame[index]))
      tracks.push({node: joint.name, path: 'position', times, values})
    }
    if (rotationChannels.length === 3) {
      const order = rotationChannels.map(index => joint.channels[index - slice[0]][0]).join('')
      const values = []
      for (const frame of frames) {
        values.push(...eulerToQuaternion(rotationChannels.map(index => frame[index]), order))
      }
      tracks.push({node: joint.name, path: 'rotation', times, values})
    }
  }
  return {name, duration: frames.length ? frames.length * frameTime : 0, fps, loop, inPlace: false, tracks}
}

export function somaCoverage() {
  return {
    humanoidBones: Object.keys(SOMA_VRM_HUMANOID).length,
    vrmTotal: VRM1_HUMANOID_BONES.length,
    droppedJoints: SOMA_DROPPED_JOINTS.length,
    lossNotes: SOMA_LOSS_NOTES,
  }
}