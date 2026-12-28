// VRM 1.0 exporter (U6): injects the VRMC_vrm extension into a glTF/GLB
// document - humanoid map from the character document, preset expressions
// from the GNM to VRM preset crosswalk, lookAt and firstPerson blocks.
// Pure JSON/GLB manipulation (no three.js); round-trips with vrmSummary().
import {VRM1_HUMANOID_BONES, VRM_EXPRESSION_PRESETS, validateVrmHumanoid} from './vrm.js'
import {VRM_PRESET_TO_GNM} from './gnm.js'

const MAGIC = 0x46546c67
const CHUNK_JSON = 0x4e4f534a
const CHUNK_BIN = 0x004e4942
const dv = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
const pad4 = (buffer, fill) => buffer.length % 4 ? (() => { const out = new Uint8Array(buffer.length + (4 - buffer.length % 4)); out.set(buffer); out.fill(fill, buffer.length); return out })() : buffer

export function encodeGlb(json, bin) {
  const jsonChunk = pad4(new TextEncoder().encode(JSON.stringify(json)), 0x20)
  const binChunk = bin?.length ? pad4(bin, 0) : null
  const total = 12 + 8 + jsonChunk.length + (binChunk ? 8 + binChunk.length : 0)
  const out = new Uint8Array(total)
  const v = dv(out)
  v.setUint32(0, MAGIC, true)
  v.setUint32(4, 2, true)
  v.setUint32(8, total, true)
  v.setUint32(12, jsonChunk.length, true)
  v.setUint32(16, CHUNK_JSON, true)
  out.set(jsonChunk, 20)
  if (binChunk) {
    const p = 20 + jsonChunk.length
    v.setUint32(p, binChunk.length, true)
    v.setUint32(p + 4, CHUNK_BIN, true)
    out.set(binChunk, p + 8)
  }
  return out
}

function readGlb(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  let offset = 12
  let json = null
  let bin = null
  const total = Math.min(dv(bytes).getUint32(8, true), bytes.length)
  while (offset + 8 <= total) {
    const length = dv(bytes).getUint32(offset, true)
    const type = dv(bytes).getUint32(offset + 4, true)
    const chunk = bytes.subarray(offset + 8, offset + 8 + length)
    if (type === CHUNK_JSON) json = JSON.parse(new TextDecoder().decode(chunk))
    else if (type === CHUNK_BIN) bin = chunk.slice()
    offset += 8 + length
  }
  if (!json) throw new Error('GLB has no JSON chunk')
  return {json, bin: bin ?? new Uint8Array(0)}
}

function nodeIndexByName(json, name) {
  const index = json.nodes?.findIndex(node => node.name === name)
  return index >= 0 ? index : null
}

// Build the VRMC_vrm extension. humanoid maps VRM bone names to node names
// (character document rig.humanoid). Expressions bind by morph target index
// on every mesh that carries the target, so duplicated head meshes deform
// together.
export function buildVrmExtension(json, {humanoid = {}, meta = {}, expressions = VRM_EXPRESSION_PRESETS, lookAt = true, presetWeights = VRM_PRESET_TO_GNM} = {}) {
  const humanBones = {}
  const missing = []
  for (const bone of VRM1_HUMANOID_BONES) {
    const nodeName = humanoid[bone]
    if (!nodeName) continue
    const node = nodeIndexByName(json, nodeName)
    if (node == null) { missing.push(bone); continue }
    humanBones[bone] = {node, useDefaultParent: false}
  }
  // Index every morph target by name: name -> [{node, index}]
  const meshNodes = new Map()
  for (const [nodeIndex, node] of (json.nodes ?? []).entries()) {
    if (Number.isInteger(node.mesh)) meshNodes.set(node.mesh, nodeIndex)
  }
  const targetLocations = new Map()
  for (const [meshIndex, mesh] of (json.meshes ?? []).entries()) {
    const nodeIndex = meshNodes.get(meshIndex)
    if (nodeIndex == null) continue
    const names = mesh.extras?.targetNames ?? []
    for (const [targetIndex, name] of names.entries()) {
      if (!targetLocations.has(name)) targetLocations.set(name, [])
      targetLocations.get(name).push({node: nodeIndex, index: targetIndex})
    }
  }
  const preset = {}
  const dropped = []
  for (const name of expressions) {
    const weights = presetWeights[name] ?? {}
    const binds = []
    for (const [morph, weight] of Object.entries(weights)) {
      for (const location of targetLocations.get(morph) ?? []) binds.push({index: location.index, node: location.node, weight})
    }
    if (!binds.length && Object.keys(weights).length) { dropped.push(name); continue }
    preset[name] = {
      isBinary: false,
      morphTargetBinds: binds,
      overrideBlink: 'none',
      overrideLookAt: 'none',
      overrideMouth: 'none',
    }
  }
  const extension = {
    specVersion: '1.0',
    meta: {
      name: meta.name ?? 'Human character',
      version: meta.version ?? '1.0.0',
      authors: meta.authors ?? ['Humanoit (GNM v4)'],
      contactInformation: {url: meta.url ?? ''},
      licenseUrl: meta.licenseUrl ?? 'https://creativecommons.org/licenses/by/4.0/',
      licenseVersion: '1.0',
      commercialUsage: 'Unspecified',
      creditNotation: 'Unspecified',
      allowRedistribution: 'Unspecified',
      modification: 'Unspecified',
      prohibitSecondaryModificationOfModel: false,
      prohibitConversion: false,
      prohibitRedistributionOf3DCADData: false,
      avatarPermission: 'Unspecified',
      allowExcessivelyViolentUsage: 'Unspecified',
      allowGoryUsage: 'Unspecified',
      allowSexualUsage: 'Unspecified',
      allowPoliticalOrReligiousUsage: 'Unspecified',
      allowRealisticDepictionOfPeople: 'Unspecified',
      minimumPlatformRequirements: '',
    },
    humanoid: {humanBones},
    firstPerson: {
      lookAtHeadFixedPoint: {offset: [0, 0, 0], usePlayArea: false},
      lookAtBoneChain: [],
      firstPersonBone: -1,
      firstPersonBoneUseDefaultParent: false,
      seeThrough: false,
    },
    lookAt: lookAt ? {horizontalRange: [0.8, 0.8], verticalRange: [-0.7, 0.7], atEnable: true, headBone: 'head'} : {},
    expressions: {preset, custom: {}},
  }
  return {extension, missing, dropped, validation: validateVrmHumanoid(Object.fromEntries(Object.entries(humanoid).filter(([k]) => k in humanBones)))}
}

export function injectVrmExtension(input, options = {}) {
  if (input instanceof Uint8Array || input instanceof ArrayBuffer) {
    const {json, bin} = readGlb(input)
    const {extension, ...rest} = buildVrmExtension(json, options)
    json.extensionsUsed = [...new Set([...(json.extensionsUsed ?? []), 'VRMC_vrm'])]
    json.extensions = {...(json.extensions ?? {}), VRMC_vrm: extension}
    return {bytes: encodeGlb(json, bin), report: rest}
  }
  const json = structuredClone(input)
  const {extension, ...rest} = buildVrmExtension(json, options)
  json.extensionsUsed = [...new Set([...(json.extensionsUsed ?? []), 'VRMC_vrm'])]
  json.extensions = {...(json.extensions ?? {}), VRMC_vrm: extension}
  return {json, report: rest}
}
