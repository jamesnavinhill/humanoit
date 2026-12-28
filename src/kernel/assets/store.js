// In-memory content-addressed store. Bytes are keyed by SHA-256 and
// described by AssetRef records; persistence (IndexedDB/Companion) wraps
// this store without changing the record shape.
import {AssetRefSchema} from '../document/schema.js'
import {assetHash, sha256Hex} from '../document/canonical.js'

function toBytes(input) {
  if (input instanceof Uint8Array) return input
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
  if (input instanceof ArrayBuffer) return new Uint8Array(input)
  if (typeof input === 'string') return new TextEncoder().encode(input)
  throw new TypeError('Expected bytes or text')
}

export class ContentStore {
  constructor(initial = []) {
    this.blobs = new Map()
    this.records = new Map()
    for (const item of initial) {
      this.blobs.set(item.asset.hash, item.bytes)
      this.records.set(item.asset.hash, item.asset)
    }
  }

  async put(input, meta = {}) {
    const bytes = toBytes(input)
    const hash = await assetHash(bytes)
    let asset = this.records.get(hash)
    if (!asset) {
      asset = AssetRefSchema.parse({
        hash,
        mediaType: meta.mediaType ?? 'application/octet-stream',
        bytes: bytes.length,
        role: meta.role,
        source: meta.source,
        licence: meta.licence,
        access: meta.access ?? 'public',
        provenance: meta.provenance,
      })
      this.records.set(hash, asset)
      this.blobs.set(hash, bytes.slice())
    }
    return asset
  }

  has(hash) {
    return this.blobs.has(hash)
  }

  get(hash) {
    const bytes = this.blobs.get(hash)
    const asset = this.records.get(hash)
    return bytes && asset ? {bytes: bytes.slice(), asset} : null
  }

  list() {
    return [...this.records.values()].sort((a, b) => a.hash.localeCompare(b.hash))
  }

  delete(hash) {
    this.records.delete(hash)
    return this.blobs.delete(hash)
  }

  async verify(hash, input) {
    const bytes = toBytes(input)
    const actual = await sha256Hex(bytes)
    return {ok: 'sha256:' + actual === hash, expected: hash, actual: 'sha256:' + actual}
  }

  get size() {
    return this.records.size
  }
}
