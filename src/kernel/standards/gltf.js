// Pure glTF 2.0 / GLB container reading and metadata inspection.
// Reads the JSON chunk only (no three.js, no DOM). Used by the generic glTF
// provider for import summaries, morph target lists and clip metadata.
import {vrmSummary} from './vrm.js'

export class GltfParseError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'GltfParseError'
    this.code = code
  }
}

const MAGIC = 0x46546c67
const CHUNK_JSON = 0x4e4f534a
const CHUNK_BIN = 0x004e4942
const MAX_JSON_BYTES = 64 * 1024 * 1024
const decoder = new TextDecoder('utf-8')

function toBytes(input) {
  if (input instanceof Uint8Array) return input
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
  if (input instanceof ArrayBuffer) return new Uint8Array(input)
  throw new GltfParseError('invalid_input', 'Expected GLB bytes, JSON text or a parsed glTF object')
}

function readUint32(bytes, offset) {
  return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0
}

function parseJsonChunk(bytes) {
  let text
  try {
    text = decoder.decode(bytes)
  } catch (error) {
    throw new GltfParseError('invalid_json', 'glTF JSON chunk is not valid UTF-8: ' + error.message)
  }
  try {
    return JSON.parse(text)
  } catch (error) {
    throw new GltfParseError('invalid_json', 'glTF JSON chunk is not valid JSON: ' + error.message)
  }
}

export function parseGltfContainer(input) {
  if (input && typeof input === 'object' && !ArrayBuffer.isView(input) && !(input instanceof ArrayBuffer)) {
    if (!input.asset || typeof input.asset !== 'object') throw new GltfParseError('not_gltf', 'Object has no glTF asset block')
    return {format: 'gltf', json: input, binLength: 0}
  }
  if (typeof input === 'string') {
    const json = parseJsonChunk(new TextEncoder().encode(input))
    if (!json?.asset) throw new GltfParseError('not_gltf', 'JSON has no glTF asset block')
    return {format: 'gltf', json, binLength: 0}
  }
  const bytes = toBytes(input)
  if (readUint32(bytes, 0) !== MAGIC) {
    // Maybe JSON text held in a Uint8Array.
    let start = 0
    while (start < bytes.length && (bytes[start] === 0x20 || bytes[start] === 0x0a || bytes[start] === 0x0d || bytes[start] === 0x09)) start++
    if (bytes[start] === 0x7b || bytes[start] === 0x5b) {
      const json = parseJsonChunk(bytes)
      if (!json?.asset) throw new GltfParseError('not_gltf', 'JSON has no glTF asset block')
      return {format: 'gltf', json, binLength: 0}
    }
    throw new GltfParseError('not_gltf', 'Data is neither a GLB container nor a glTF JSON document')
  }
  if (bytes.length < 12) throw new GltfParseError('truncated', 'GLB file is shorter than the 12-byte header')
  const version = readUint32(bytes, 4)
  if (version !== 2) throw new GltfParseError('unsupported_version', 'Only glTF 2.0 binary containers are supported (got version ' + version + ')')
  const length = readUint32(bytes, 8)
  if (length > bytes.length) throw new GltfParseError('truncated', 'GLB declared length ' + length + ' exceeds available bytes ' + bytes.length)
  let offset = 12
  let json = null
  let binLength = 0
  while (offset + 8 <= length) {
    const chunkLength = readUint32(bytes, offset)
    const chunkType = readUint32(bytes, offset + 4)
    offset += 8
    if (offset + chunkLength > length) throw new GltfParseError('truncated', 'GLB chunk overruns the declared file length')
    const chunk = bytes.subarray(offset, offset + chunkLength)
    if (chunkType === CHUNK_JSON) {
      if (chunkLength > MAX_JSON_BYTES) throw new GltfParseError('too_large', 'GLB JSON chunk exceeds ' + MAX_JSON_BYTES + ' bytes')
      if (json) throw new GltfParseError('invalid_container', 'GLB contains more than one JSON chunk')
      json = parseJsonChunk(chunk)
    } else if (chunkType === CHUNK_BIN) {
      binLength += chunkLength
    }
    offset += chunkLength
  }
  if (!json) throw new GltfParseError('missing_json', 'GLB container has no JSON chunk')
  if (!json.asset || typeof json.asset !== 'object') throw new GltfParseError('not_gltf', 'glTF JSON has no asset block')
  return {format: 'glb', json, binLength, version, length}
}

const array = value => Array.isArray(value) ? value : []
const finite = value => typeof value === 'number' && Number.isFinite(value)

function accessorCount(json, index) {
  const accessor = array(json.accessors)[index]
  return accessor && Number.isInteger(accessor.count) ? accessor.count : 0
}

function inspectMesh(json, mesh, index) {
  const primitives = array(mesh.primitives)
  let vertexCount = 0
  let triangleCount = 0
  let targetCount = 0
  let targetNames = null
  for (const primitive of primitives) {
    const position = primitive?.attributes?.POSITION
    const vertices = Number.isInteger(position) ? accessorCount(json, position) : 0
    vertexCount += vertices
    const indices = primitive?.indices
    if (Number.isInteger(indices)) triangleCount += Math.floor(accessorCount(json, indices) / 3)
    else triangleCount += Math.floor(vertices / 3)
    const count = array(primitive?.targets).length
    if (count > targetCount) targetCount = count
    const names = primitive?.extras?.targetNames
    if (!targetNames && Array.isArray(names) && names.every(name => typeof name === 'string')) targetNames = names
  }
  const meshNames = mesh?.extras?.targetNames
  if (Array.isArray(meshNames) && meshNames.every(name => typeof name === 'string') && meshNames.length >= targetCount) targetNames = meshNames
  if (targetCount > 0) {
    if (!targetNames || targetNames.length < targetCount) {
      const base = typeof mesh.name === 'string' && mesh.name ? mesh.name : 'mesh_' + index
      targetNames = Array.from({length: targetCount}, (_, i) => (targetNames?.[i] ?? base + '_target_' + i))
    }
    targetNames = targetNames.slice(0, targetCount)
  } else {
    targetNames = []
  }
  return {
    index,
    name: typeof mesh.name === 'string' ? mesh.name : 'mesh_' + index,
    primitives: primitives.length,
    vertexCount,
    triangleCount,
    morphTargetCount: targetCount,
    morphTargets: targetNames,
  }
}

function inspectAnimation(json, animation, index) {
  let duration = 0
  let hasDuration = false
  const interpolations = new Set()
  for (const sampler of array(animation.samplers)) {
    const accessor = array(json.accessors)[sampler?.input]
    const max = accessor?.max
    if (Array.isArray(max) && finite(max[0]) && max[0] > duration) { duration = max[0]; hasDuration = true }
    if (typeof sampler?.interpolation === 'string') interpolations.add(sampler.interpolation)
  }
  return {
    index,
    name: typeof animation.name === 'string' && animation.name ? animation.name : 'animation_' + index,
    channels: array(animation.channels).length,
    samplers: array(animation.samplers).length,
    duration: hasDuration ? duration : null,
    interpolation: [...interpolations].sort(),
  }
}

export function inspectGltf(json, {includeVrm = true} = {}) {
  if (!json || typeof json !== 'object' || !json.asset) throw new GltfParseError('not_gltf', 'Missing glTF asset block')
  const version = json.asset.version
  if (typeof version !== 'string' || !version.startsWith('2.')) {
    throw new GltfParseError('unsupported_version', 'Only glTF 2.x is supported (got ' + version + ')')
  }
  const meshes = array(json.meshes).map((mesh, index) => inspectMesh(json, mesh ?? {}, index))
  const animations = array(json.animations).map((animation, index) => inspectAnimation(json, animation ?? {}, index))
  const skins = array(json.skins).map((skin, index) => {
    const joints = array(skin?.joints)
    const skeleton = Number.isInteger(skin?.skeleton) ? (json.nodes?.[skin.skeleton]?.name ?? skin.skeleton) : null
    return {index, name: typeof skin?.name === 'string' ? skin.name : 'skin_' + index, jointCount: joints.length, skeleton}
  })
  const morphTargets = []
  const seen = new Set()
  for (const mesh of meshes) for (const name of mesh.morphTargets) if (!seen.has(name)) { seen.add(name); morphTargets.push(name) }
  const vrm = includeVrm ? vrmSummary(json) : null
  return {
    asset: {version, generator: typeof json.asset.generator === 'string' ? json.asset.generator : null, copyright: typeof json.asset.copyright === 'string' ? json.asset.copyright : null},
    counts: {
      scenes: array(json.scenes).length,
      nodes: array(json.nodes).length,
      meshes: meshes.length,
      materials: array(json.materials).length,
      textures: array(json.textures).length,
      images: array(json.images).length,
      skins: skins.length,
      animations: animations.length,
      morphTargets: morphTargets.length,
    },
    totals: {
      vertices: meshes.reduce((sum, mesh) => sum + mesh.vertexCount, 0),
      triangles: meshes.reduce((sum, mesh) => sum + mesh.triangleCount, 0),
    },
    meshes,
    skins,
    animations,
    morphTargets,
    extensionsUsed: array(json.extensionsUsed).filter(name => typeof name === 'string'),
    extensionsRequired: array(json.extensionsRequired).filter(name => typeof name === 'string'),
    vrm,
  }
}

export function inspectGltfBytes(input, options) {
  const container = parseGltfContainer(input)
  return {...containerSummary(container), gltf: inspectGltf(container.json, options)}
}

function containerSummary(container) {
  return {format: container.format, binLength: container.binLength}
}

// Recognise a VRM Animation (.vrma) glTF by its extension declaration.
export function isVrmaDocument(json) {
  return array(json?.extensionsUsed).includes('VRMC_vrm_animation') || !!json?.extensions?.VRMC_vrm_animation
}
