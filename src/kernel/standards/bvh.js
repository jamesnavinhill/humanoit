// BVH (Biovision Hierarchy) motion export (U6): writes a skeleton hierarchy
// plus per-frame joint positions/rotations sampled from the live skeleton.
// Pure text - no engine dependency. Importers (Blender, Unity, three) read
// the same layout. Frames are relative to the hierarchy rest offsets.
export const BVH_HEADER_VERSION = '1.0'

function fmt(value) {
  const number = Number(value)
  return Number.isFinite(number) ? (Math.abs(number) < 1e-9 ? '0.000000' : number.toFixed(6)) : '0.000000'
}

// joints: [{name, parent, offset: [x,y,z], channels: ['Xposition','Yposition','Zposition','Xrotation','Yrotation','Zrotation']}]
// frames: [{position: [x,y,z] (root only), rotation: {jointName: [x,y,z] degrees}}]
// The root carries position channels; others carry rotation channels only.
// Channel order follows the BVH convention used by Blender/Unity imports.
export function writeBvh({joints, frames, frameTime = 1 / 30, rootPosition = true}) {
  if (!Array.isArray(joints) || !joints.length) throw new Error('BVH needs at least one joint')
  const byName = new Map(joints.map(joint => [joint.name, joint]))
  const root = joints.find(joint => joint.parent == null) ?? joints[0]
  const lines = ['HIERARCHY']
  const walk = (joint, depth) => {
    const prefix = joint === root ? 'ROOT ' : '  '.repeat(depth) + 'JOINT '
    const channels = joint === root
      ? (rootPosition ? ['Xposition', 'Yposition', 'Zposition', 'Xrotation', 'Yrotation', 'Zrotation'] : ['Xrotation', 'Yrotation', 'Zrotation'])
      : ['Xrotation', 'Yrotation', 'Zrotation']
    lines.push(prefix + joint.name + ' {')
    lines.push('  '.repeat(depth) + '  OFFSET ' + (joint.offset ?? [0, 0, 0]).map(fmt).join(' '))
    lines.push('  '.repeat(depth) + '  CHANNELS ' + channels.length + ' ' + channels.join(' '))
    const children = joints.filter(child => child.parent === joint.name)
    for (const child of children) walk(child, depth + 1)
    if (!children.length) lines.push('  '.repeat(depth) + '  End Site {')
    if (!children.length) lines.push('  '.repeat(depth) + '    OFFSET 0.000000 0.000000 0.000000')
    if (!children.length) lines.push('  '.repeat(depth) + '  }')
    lines.push('  '.repeat(depth) + '}')
  }
  walk(root, 0)
  lines.push('MOTION')
  lines.push('Frames: ' + frames.length)
  lines.push('Frame Time: ' + fmt(frameTime))
  for (const frame of frames) {
    const values = []
    if (rootPosition) values.push(...(frame.position ?? [0, 0, 0]).map(fmt))
    for (const joint of joints) {
      const rotation = frame.rotation?.[joint.name] ?? [0, 0, 0]
      values.push(...rotation.map(fmt))
    }
    lines.push(values.join(' '))
  }
  return lines.join(String.fromCharCode(10)) + String.fromCharCode(10)
}

export function validateBvh(text) {
  const issues = []
  if (typeof text !== 'string' || !text.trim()) return ['BVH text is empty']
  if (!text.startsWith('HIERARCHY')) issues.push('BVH must start with HIERARCHY')
  const motionAt = text.indexOf('MOTION')
  if (motionAt < 0) issues.push('BVH has no MOTION section')
  const framesMatch = /Frames:\s*(\d+)/.exec(text)
  const timeMatch = /Frame Time:\s*([0-9.eE+-]+)/.exec(text)
  if (!framesMatch) issues.push('BVH missing Frames: count')
  if (!timeMatch) issues.push('BVH missing Frame Time:')
  if (framesMatch && timeMatch) {
    const frameLines = text.slice(motionAt).split(String.fromCharCode(10)).slice(3).filter(line => line.trim())
    if (frameLines.length !== Number(framesMatch[1])) issues.push('BVH Frames: declares ' + framesMatch[1] + ' but has ' + frameLines.length + ' frame lines')
  }
  return issues
}


