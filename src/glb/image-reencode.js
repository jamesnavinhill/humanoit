// Browser-side GLB texture re-encode (U6 delivery): decode each embedded
// PNG image from the BIN chunk, draw it to a canvas and re-encode as JPEG at
// the requested quality. Pure delivery compression - the same bytes in, JPEG
// bytes out; alpha-bearing images keep their alpha channel in PNG form.
const MAGIC = 0x46546c67
const CHUNK_JSON = 0x4e4f534a
const CHUNK_BIN = 0x004e4942
const dv = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
const pad4 = (buffer, fill) => buffer.length % 4 ? (() => { const out = new Uint8Array(buffer.length + (4 - buffer.length % 4)); out.set(buffer); out.fill(fill, buffer.length); return out })() : buffer

function readGlb(bytes) {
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

async function canvasEncode(blob, quality) {
  const bitmap = await createImageBitmap(blob)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d')
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close?.()
  return new Promise((resolve, reject) => {
    canvas.toBlob(out => out ? resolve(out) : reject(new Error('canvas.toBlob failed')), 'image/jpeg', quality)
  })
}

export async function reencodeGlbImages(input, {quality = 0.85} = {}) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  const {json, bin} = readGlb(bytes)
  const report = {originalBytes: bytes.byteLength, converted: 0, skipped: 0, loss: []}
  const pieces = []
  const viewByIndex = new Map()
  for (const [index, view] of json.bufferViews.entries()) viewByIndex.set(index, view)
  // Replace each image's bufferView with a re-encoded piece; keep other views.
  const appended = []
  const resolveImage = async image => {
    const view = viewByIndex.get(image.bufferView)
    if (!view) return
    const data = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength)
    const blob = new Blob([data], {type: image.mimeType || 'image/png'})
    try {
      const encoded = await canvasEncode(blob, quality)
      const buffer = new Uint8Array(await encoded.arrayBuffer())
      appended.push({bytes: buffer, mimeType: 'image/jpeg'})
      image.mimeType = 'image/jpeg'
      image.bufferView = {__appended: appended.length - 1}
      report.converted++
    } catch (error) {
      report.skipped++
      if (!report.firstError) report.firstError = String(error?.message || error)
    }
  }
  for (const image of json.images ?? []) await resolveImage(image)
  const referenced = new Set()
  for (const accessor of json.accessors) {
    if (Number.isInteger(accessor.bufferView)) referenced.add(accessor.bufferView)
    if (accessor.sparse) {
      if (Number.isInteger(accessor.sparse.indices.bufferView)) referenced.add(accessor.sparse.indices.bufferView)
      if (Number.isInteger(accessor.sparse.values.bufferView)) referenced.add(accessor.sparse.values.bufferView)
    }
  }
  for (const image of json.images ?? []) if (Number.isInteger(image.bufferView)) referenced.add(image.bufferView)
  const finalViews = []
  const oldToNew = new Map()
  let cursor = 0
  for (const [index, view] of json.bufferViews.entries()) {
    if (!referenced.has(index)) continue
    oldToNew.set(index, finalViews.length)
    pieces.push(bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength).slice())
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
    finalViews.push({buffer: 0, byteOffset: cursor, byteLength: piece.bytes.length})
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
  const jsonChunk = pad4(new TextEncoder().encode(JSON.stringify(json)), 0x20)
  const binChunk = pad4(outBin, 0)
  const total = 12 + 8 + jsonChunk.length + 8 + binChunk.length
  const out = new Uint8Array(total)
  const v = dv(out)
  v.setUint32(0, MAGIC, true)
  v.setUint32(4, 2, true)
  v.setUint32(8, total, true)
  v.setUint32(12, jsonChunk.length, true)
  v.setUint32(16, CHUNK_JSON, true)
  out.set(jsonChunk, 20)
  const p = 20 + jsonChunk.length
  v.setUint32(p, binChunk.length, true)
  v.setUint32(p + 4, CHUNK_BIN, true)
  out.set(binChunk, p + 8)
  report.quality = quality
  report.optimizedBytes = out.byteLength
  report.savedBytes = report.originalBytes - out.byteLength
  if (report.converted) report.loss.push('Textures re-encoded from PNG to JPEG at quality ' + quality + '; alpha-bearing textures that failed re-encode were kept as PNG.')
  return {bytes: out, report}
}
