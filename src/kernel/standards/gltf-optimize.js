// GLB delivery optimizer (U6): prune all-zero morph targets per mesh, convert
// localized morph-target accessors to glTF sparse accessors, dedupe identical
// image bufferViews, and optionally strip animations or bake morph weights
// into the base geometry. Pure JS on GLB bytes (no three.js, no DOM); the
// browser export path and headless QA run the same module. Every option
// reports its savings and loss notes for delivery budgets.
const MAGIC = 0x46546c67
const CHUNK_JSON = 0x4e4f534a
const CHUNK_BIN = 0x004e4942

const COMPONENT = new Map([
  [5120, {bytes: 1, read: (v, o) => v.getInt8(o), decode: x => x / 127, write: (v, o, x) => v.setInt8(o, x)}],
  [5121, {bytes: 1, read: (v, o) => v.getUint8(o), decode: x => x / 255, write: (v, o, x) => v.setUint8(o, x)}],
  [5122, {bytes: 2, read: (v, o) => v.getInt16(o, true), decode: x => x / 32767, write: (v, o, x) => v.setInt16(o, x, true)}],
  [5123, {bytes: 2, read: (v, o) => v.getUint16(o, true), decode: x => x, write: (v, o, x) => v.setUint16(o, x, true)}],
  [5125, {bytes: 4, read: (v, o) => v.getUint32(o, true), decode: x => x, write: (v, o, x) => v.setUint32(o, x >>> 0, true)}],
  [5126, {bytes: 4, read: (v, o) => v.getFloat32(o, true), decode: x => x, write: (v, o, x) => v.setFloat32(o, x, true)}],
])
const COMPONENTS = {SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16}
const dv = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
const pad4 = (buffer, fill) => buffer.length % 4 ? (() => { const out = new Uint8Array(buffer.length + (4 - buffer.length % 4)); out.set(buffer); out.fill(fill, buffer.length); return out })() : buffer

function readGlb(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  if (bytes.length < 12 || dv(bytes).getUint32(0, true) !== MAGIC) throw new Error('Not a GLB container')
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

function rawValues(json, bin, accessor) {
  const spec = COMPONENT.get(accessor.componentType)
  if (!spec) throw new Error('Unsupported accessor componentType ' + accessor.componentType)
  const view = json.bufferViews[accessor.bufferView]
  if (!view) throw new Error('Accessor has no bufferView')
  const per = COMPONENTS[accessor.type] ?? 1
  const stride = view.byteStride ?? spec.bytes * per
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0)
  const view32 = dv(bin)
  // Float64Array keeps fractional FLOAT morph deltas; Int32Array truncated every |x| < 1 to zero.
  const values = new Float64Array(accessor.count * per)
  for (let i = 0; i < accessor.count; i++) {
    for (let c = 0; c < per; c++) values[i * per + c] = spec.read(view32, start + i * stride + c * spec.bytes)
  }
  return {spec, per, values}
}

function floatValues(json, bin, accessor) {
  const {spec, values} = rawValues(json, bin, accessor)
  return values.map(x => spec.decode(x))
}

export function optimizeGlbBytes(input, options = {}) {
  const {
    sparseThreshold = 0.9, // convert when sparse data is below this fraction of the dense bufferView
    pruneZeroTargets = true,
    stripAnimations = false,
    bakeMorphs = null, // {weights: {name: value}} -> apply and drop all targets
    dedupeImages = true,
  } = options
  const original = readGlb(input)
  const json = structuredClone(original.json)
  const bin = original.bin
  const report = {originalBytes: input instanceof Uint8Array ? input.byteLength : new Uint8Array(input).byteLength, prunedTargets: 0, prunedBytes: 0, sparseConverted: 0, sparseSavedBytes: 0, dedupedImages: 0, strippedAnimations: 0, baked: !!bakeMorphs, bakedWeights: 0, loss: []}

  // Appended data: placeholders resolved at assembly time.
  const appended = [] // {bytes, target?}
  const appendPiece = (bytes, target) => { appended.push({bytes, target}); return appended.length - 1 }

  if (stripAnimations && Array.isArray(json.animations)) {
    report.strippedAnimations = json.animations.length
    delete json.animations
    report.loss.push('Animations stripped for the character delivery; clips ship separately (Spark/animation GLB).')
  }

  // Bake morph weights into base POSITION/NORMAL, then drop all targets.
  if (bakeMorphs?.weights) {
    const weights = bakeMorphs.weights
    for (const mesh of json.meshes ?? []) {
      const names = mesh.extras?.targetNames ?? []
      for (const primitive of mesh.primitives ?? []) {
        for (const [attr, key] of [['POSITION', 'position'], ['NORMAL', 'normal']]) {
          const baseIndex = primitive.attributes?.[attr]
          if (baseIndex == null) continue
          const base = json.accessors[baseIndex]
          const per = COMPONENTS[base.type] ?? 3
          const baseFloats = floatValues(json, bin, base)
          let changed = false
          for (let i = 0; i < (primitive.targets ?? []).length; i++) {
            const w = Number(weights[names[i]]) || 0
            if (Math.abs(w) <= 1e-6) continue
            const target = json.accessors[primitive.targets[i]?.[attr]]
            if (!target) continue
            const deltas = floatValues(json, bin, target)
            for (let v = 0; v < target.count; v++) for (let c = 0; c < per; c++) baseFloats[v * per + c] += w * deltas[v * per + c]
            changed = true
          }
          if (!changed) continue
          const bytes = new Uint8Array(baseFloats.length * 4)
          const v = dv(bytes)
          baseFloats.forEach((x, i) => v.setFloat32(i * 4, x, true))
          const piece = appendPiece(bytes, json.bufferViews[base.bufferView]?.target)
          const replacement = {...base, componentType: 5126, bufferView: {__appended: piece}, byteOffset: 0}
          delete replacement.normalized
          json.accessors[baseIndex] = replacement
        }
      }
      for (const primitive of mesh.primitives ?? []) delete primitive.targets
      delete mesh.weights
      if (mesh.extras) delete mesh.extras.targetNames
      report.bakedWeights += Object.values(weights).filter(w => Math.abs(Number(w)) > 1e-6).length
    }
    report.loss.push('Baked variant: morph targets are applied to the base geometry and removed; identity/expression edits are not editable in this file.')
  }

  // Prune all-zero morph targets per mesh (keeps mesh.weights + targetNames aligned).
  if (pruneZeroTargets && !bakeMorphs?.weights) {
    for (const mesh of json.meshes ?? []) {
      const primitives = mesh.primitives ?? []
      if (!primitives.length) continue
      const counts = primitives.map(p => (p.targets ?? []).length)
      if (!counts.every(c => c === counts[0]) || counts[0] === 0) continue
      const names = mesh.extras?.targetNames ?? null
      const kept = []
      for (let i = 0; i < counts[0]; i++) {
        let zero = true
        for (const primitive of primitives) {
          const target = primitive.targets[i]
          for (const attr of ['POSITION', 'NORMAL', 'TANGENT']) {
            if (target?.[attr] == null) continue
            const {values} = rawValues(json, bin, json.accessors[target[attr]])
            if (values.some(x => x !== 0)) { zero = false; break }
          }
          if (!zero) break
        }
        if (!zero) kept.push(i)
      }
      if (kept.length === counts[0]) continue
      report.prunedTargets += counts[0] - kept.length
      for (const primitive of primitives) primitive.targets = kept.map(i => primitive.targets[i]).filter(Boolean)
      if (Array.isArray(mesh.weights)) mesh.weights = kept.map(i => mesh.weights[i] ?? 0)
      if (names) {
        mesh.extras.targetNames = kept.map(i => names[i]).filter(name => name != null)
        if (!mesh.extras.targetNames.length) delete mesh.extras.targetNames
      }
    }
  }

  // Sparse-convert localized morph target accessors.
  const zeroPieces = new Map() // 'componentType|type' -> {piece, maxCount}
  const sparseReplacements = new Map() // accessor index -> new accessor (with __appended placeholders)
  for (const mesh of json.meshes ?? []) {
    for (const primitive of mesh.primitives ?? []) {
      for (const target of primitive.targets ?? []) {
        for (const attr of ['POSITION', 'NORMAL', 'TANGENT']) {
          const ai = target?.[attr]
          if (ai == null || sparseReplacements.has(ai)) continue
          const accessor = json.accessors[ai]
          const denseBytes = json.bufferViews[accessor.bufferView]?.byteLength ?? 0
          const {spec, per, values} = rawValues(json, bin, accessor)
          const nonzero = []
          for (let i = 0; i < accessor.count; i++) {
            for (let c = 0; c < per; c++) if (values[i * per + c] !== 0) { nonzero.push(i); break }
          }
          if (!nonzero.length) continue
          const indexType = nonzero[nonzero.length - 1] < 65535 ? 5123 : 5125
          const sparseBytes = nonzero.length * (indexType === 5123 ? 2 : 4) + nonzero.length * per * spec.bytes
          if (sparseBytes >= denseBytes * sparseThreshold) continue
          const indices = new Uint8Array(nonzero.length * (indexType === 5123 ? 2 : 4))
          const iv = dv(indices)
          nonzero.forEach((idx, k) => { if (indexType === 5123) iv.setUint16(k * 2, idx, true); else iv.setUint32(k * 4, idx, true) })
          const sparseValues = new Uint8Array(nonzero.length * per * spec.bytes)
          const sv = dv(sparseValues)
          nonzero.forEach((idx, k) => {
            for (let c = 0; c < per; c++) {
              const raw = values[idx * per + c]
              const o = (k * per + c) * spec.bytes
              if (accessor.componentType === 5126) sv.setFloat32(o, raw, true)
              else if (spec.bytes === 1) sv.setInt8(o, raw)
              else if (spec.bytes === 2) sv.setInt16(o, raw, true)
              else sv.setUint32(o, raw >>> 0, true)
            }
          })
          const key = accessor.componentType + '|' + accessor.type
          const zero = zeroPieces.get(key) ?? {piece: null, maxCount: 0}
          zero.maxCount = Math.max(zero.maxCount, accessor.count)
          zeroPieces.set(key, zero)
          const replacement = {...accessor, bufferView: null, sparse: {count: nonzero.length, indices: {bufferView: {__appended: appendPiece(indices)}, componentType: indexType}, values: {bufferView: {__appended: appendPiece(sparseValues)}}}}
          delete replacement.bufferView
          delete replacement.byteOffset
          // Base accessor reads zeros: a placeholder filled after assembly.
          replacement.__zeroKey = key
          sparseReplacements.set(ai, replacement)
          report.sparseConverted++
          report.sparseSavedBytes += denseBytes - sparseBytes
        }
      }
    }
  }
  // Create zero base buffers (max count seen per component/type) and point
  // each sparse replacement's bufferView at its shared base.
  for (const [key, zero] of zeroPieces) {
    const [componentType, type] = key.split('|')
    const spec = COMPONENT.get(Number(componentType))
    const piece = appendPiece(new Uint8Array(Math.max(1, zero.maxCount) * spec.bytes * (COMPONENTS[type] ?? 1)))
    zero.piece = piece
    for (const replacement of sparseReplacements.values()) {
      if (replacement.__zeroKey === key) {
        replacement.bufferView = {__appended: piece}
        delete replacement.__zeroKey
      }
    }
  }
  for (const [ai, replacement] of sparseReplacements) json.accessors[ai] = replacement

  // Dedupe identical image bufferViews by content hash.
  if (dedupeImages && Array.isArray(json.images)) {
    const seen = new Map()
    for (const image of json.images) {
      if (image.bufferView == null) continue
      const view = json.bufferViews[image.bufferView]
      const data = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength)
      let hash = 0x811c9dc5
      for (let i = 0; i < data.length; i++) hash = (hash ^ data[i]) * 0x01000193 >>> 0
      const key = hash + ':' + view.byteLength
      if (seen.has(key)) { image.bufferView = seen.get(key); report.dedupedImages++ }
      else seen.set(key, image.bufferView)
    }
  }

  // Garbage-collect accessors no longer referenced (pruned targets, stripped
  // animations, baked bases) and remap every accessor index in the document.
  const usedAccessors = new Set()
  for (const mesh of json.meshes ?? []) {
    for (const primitive of mesh.primitives ?? []) {
      if (Number.isInteger(primitive.indices)) usedAccessors.add(primitive.indices)
      for (const value of Object.values(primitive.attributes ?? {})) if (Number.isInteger(value)) usedAccessors.add(value)
      for (const target of primitive.targets ?? []) for (const value of Object.values(target ?? {})) if (Number.isInteger(value)) usedAccessors.add(value)
    }
  }
  for (const skin of json.skins ?? []) if (Number.isInteger(skin.inverseBindMatrices)) usedAccessors.add(skin.inverseBindMatrices)
  for (const animation of json.animations ?? []) {
    for (const sampler of animation.samplers ?? []) {
      if (Number.isInteger(sampler.input)) usedAccessors.add(sampler.input)
      if (Number.isInteger(sampler.output)) usedAccessors.add(sampler.output)
    }
  }
  const accessorRemap = new Map()
  const keptAccessors = []
  for (const [index, accessor] of json.accessors.entries()) {
    if (!usedAccessors.has(index)) continue
    accessorRemap.set(index, keptAccessors.length)
    keptAccessors.push(accessor)
  }
  json.accessors = keptAccessors
  const remapAccessor = value => (Number.isInteger(value) && accessorRemap.has(value) ? accessorRemap.get(value) : value)
  for (const mesh of json.meshes ?? []) {
    for (const primitive of mesh.primitives ?? []) {
      if (Number.isInteger(primitive.indices)) primitive.indices = remapAccessor(primitive.indices)
      for (const key of Object.keys(primitive.attributes ?? {})) primitive.attributes[key] = remapAccessor(primitive.attributes[key])
      for (const target of primitive.targets ?? []) for (const key of Object.keys(target ?? {})) target[key] = remapAccessor(target[key])
    }
  }
  for (const skin of json.skins ?? []) if (Number.isInteger(skin.inverseBindMatrices)) skin.inverseBindMatrices = remapAccessor(skin.inverseBindMatrices)
  for (const animation of json.animations ?? []) {
    for (const sampler of animation.samplers ?? []) {
      if (Number.isInteger(sampler.input)) sampler.input = remapAccessor(sampler.input)
      if (Number.isInteger(sampler.output)) sampler.output = remapAccessor(sampler.output)
    }
  }

  // Assemble: emit referenced original bufferViews, then appended pieces.
  const referenced = new Set()
  const collect = accessor => {
    if (!accessor) return
    if (Number.isInteger(accessor.bufferView)) referenced.add(accessor.bufferView)
    if (accessor.sparse) {
      if (Number.isInteger(accessor.sparse.indices.bufferView)) referenced.add(accessor.sparse.indices.bufferView)
      if (Number.isInteger(accessor.sparse.values.bufferView)) referenced.add(accessor.sparse.values.bufferView)
    }
  }
  for (const accessor of json.accessors) collect(accessor)
  for (const image of json.images ?? []) if (Number.isInteger(image.bufferView)) referenced.add(image.bufferView)
  const finalViews = []
  const oldToNew = new Map()
  const pieces = []
  let cursor = 0
  for (const [index, view] of json.bufferViews.entries()) {
    if (!referenced.has(index)) continue
    const data = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength).slice()
    oldToNew.set(index, finalViews.length)
    pieces.push(data)
    const next = {buffer: 0, byteOffset: cursor, byteLength: view.byteLength}
    if (view.target != null) next.target = view.target
    if (view.byteStride != null) next.byteStride = view.byteStride
    finalViews.push(next)
    cursor += view.byteLength
  }
  const appendedIndex = new Map()
  for (const [i, piece] of appended.entries()) {
    appendedIndex.set(i, finalViews.length)
    pieces.push(piece.bytes)
    finalViews.push({buffer: 0, byteOffset: cursor, byteLength: piece.bytes.length, ...(piece.target != null ? {target: piece.target} : {})})
    cursor += piece.bytes.length
  }
  const resolve = value => {
    if (Number.isInteger(value)) return oldToNew.get(value) ?? value
    if (value && Number.isInteger(value.__appended)) return appendedIndex.get(value.__appended)
    return value
  }
  for (const accessor of json.accessors) {
    if (accessor.bufferView != null) accessor.bufferView = resolve(accessor.bufferView)
    if (accessor.sparse) {
      accessor.sparse.indices.bufferView = resolve(accessor.sparse.indices.bufferView)
      accessor.sparse.values.bufferView = resolve(accessor.sparse.values.bufferView)
    }
  }
  for (const image of json.images ?? []) if (image.bufferView != null) image.bufferView = resolve(image.bufferView)
  json.bufferViews = finalViews
  const outBin = new Uint8Array(pieces.reduce((s, p) => s + p.length, 0))
  { let p = 0; for (const piece of pieces) { outBin.set(piece, p); p += piece.length } }
  json.buffers = [{byteLength: outBin.length}]
  const bytes = encodeGlb(json, outBin)
  return {bytes, report: {...report, optimizedBytes: bytes.byteLength, savedBytes: report.originalBytes - bytes.byteLength}}
}

function encodeGlb(json, bin) {
  const jsonChunk = pad4(new TextEncoder().encode(JSON.stringify(json)), 0x20)
  const binChunk = bin.length ? pad4(bin, 0) : null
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
