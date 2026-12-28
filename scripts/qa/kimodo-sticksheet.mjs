// Forward-kinematics stick-figure contact sheet for a BVH (M6 generated-motion
// visual evidence). Pure math: BVH offsets + Euler channel rotations -> world
// joint positions per frame -> projected SVG poses. No renderer needed.
import {readFileSync, mkdirSync, writeFileSync} from 'node:fs'
import {dirname} from 'node:path'
import {parseBvh} from '../../src/kernel/standards/soma.js'

const bvhPath = process.argv[2] ?? 'C:/Users/james/Humanoit/PrivateAssets/Kimodo/clips/walk-wave.bvh'
const outPath = process.argv[3] ?? 'C:/Users/james/projects/game-dev/_ops/proof/u6/motion/stick-sheet.svg'
const {joints, frames} = parseBvh(readFileSync(bvhPath, 'utf8'))

// Rotation matrix for a single axis (degrees) -> 3x3 row-major.
const axisRot = (axis, deg) => {
  const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r)
  if (axis === 'X') return [1, 0, 0, 0, c, -s, 0, s, c]
  if (axis === 'Y') return [c, 0, s, 0, 1, 0, -s, 0, c]
  return [c, -s, 0, s, c, 0, 0, 0, 1]
}
const mul = (a, b) => { const o = new Array(9).fill(0); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) o[r * 3 + c] += a[r * 3 + k] * b[k * 3 + c]; return o }
const apply = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]]
const add = (a, b) => a.map((v, i) => v + b[i])

function poseAt(frameIndex) {
  const frame = frames[frameIndex]
  let cursor = 0
  const world = {}
  const byName = new Map(joints.map(joint => [joint.name, joint]))
  for (const joint of joints) {
    const channels = joint.channels.slice()
    const values = frame.slice(cursor, cursor + channels.length); cursor += channels.length
    let rotation = [1, 0, 0, 0, 1, 0, 0, 0, 1]
    let position = [0, 0, 0]
    channels.forEach((channel, i) => {
      if (channel.endsWith('position')) position['XYZ'.indexOf(channel[0])] = values[i]
      else if (channel.endsWith('rotation')) rotation = mul(rotation, axisRot(channel[0], values[i]))
    })
    const parent = joint.parent ? byName.get(joint.parent) : null
    const parentWorld = parent ? world[parent.name] : null
    const local = add(position, joint.offset)
    const origin = parentWorld ? add(parentWorld.origin, apply(parentWorld.rotation, local)) : local
    const worldRotation = parentWorld ? mul(parentWorld.rotation, rotation) : rotation
    world[joint.name] = {origin, rotation: worldRotation}
  }
  return world
}

const pick = [0, Math.floor(frames.length / 2), frames.length - 1]
const W = 420, H = 520, COLS = 3
const tiles = pick.map(index => {
  const pose = poseAt(index)
  const points = Object.entries(pose).map(([name, p]) => [name, p.origin])
  const xs = points.map(([, p]) => p[0]), ys = points.map(([, p]) => p[1])
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
  const scale = Math.min((W - 40) / Math.max(1, maxX - minX), (H - 80) / Math.max(1, maxY - minY))
  const sx = v => 20 + (v - minX) * scale, sy = v => H - 40 - (v - minY) * scale
  const edges = joints.filter(joint => joint.parent).map(joint => `<line x1="${sx(pose[joint.parent].origin[0])}" y1="${sy(pose[joint.parent].origin[1])}" x2="${sx(pose[joint.name].origin[0])}" y2="${sy(pose[joint.name].origin[1])}" stroke="#111" stroke-width="3"/>`).join('')
  const dots = points.map(([name, p]) => `<circle cx="${sx(p[0])}" cy="${sy(p[1])}" r="4" fill="#c0392b"><title>${name}</title></circle>`).join('')
  return `<g transform="translate(${pick.indexOf(index) * W},0)">${edges}${dots}<text x="12" y="24" font-family="monospace" font-size="16">frame ${index} / ${frames.length - 1}</text></g>`
})
mkdirSync(dirname(outPath), {recursive: true})
writeFileSync(outPath, `<svg xmlns="http://www.w3.org/2000/svg" width="${W * COLS}" height="${H}" viewBox="0 0 ${W * COLS} ${H}">${tiles.join('')}</svg>\n`)
console.log(`stick sheet: ${frames.length} frames, joints=${joints.length}, poses=${pick.join(',')} -> ${outPath}`)