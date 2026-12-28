// Canonical JSON and SHA-256 hashing. Uses the standard Web Crypto API
// (available in browsers and Node) so the kernel stays free of node: imports.
export function canonicalJson(value) {
  if (value === null) return 'null'
  const type = typeof value
  if (type === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Canonical JSON rejects non-finite numbers')
    return JSON.stringify(Object.is(value, -0) ? 0 : value)
  }
  if (type === 'boolean' || type === 'string') return JSON.stringify(value)
  if (type === 'undefined') return 'undefined'
  if (Array.isArray(value)) return '[' + value.map(item => item === undefined ? 'null' : canonicalJson(item)).join(',') + ']'
  if (type === 'object') {
    const keys = Object.keys(value).filter(key => value[key] !== undefined).sort()
    return '{' + keys.map(key => JSON.stringify(key) + ':' + canonicalJson(value[key])).join(',') + '}'
  }
  throw new TypeError('Canonical JSON cannot encode ' + type)
}

export function utf8Bytes(input) {
  if (typeof input === 'string') return new TextEncoder().encode(input)
  if (input instanceof Uint8Array) return input
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
  if (input instanceof ArrayBuffer) return new Uint8Array(input)
  if (typeof Blob !== 'undefined' && input instanceof Blob) return null
  throw new TypeError('Expected a string, ArrayBuffer or typed array')
}

async function digest(input) {
  const bytes = typeof Blob !== 'undefined' && input instanceof Blob ? new Uint8Array(await input.arrayBuffer()) : utf8Bytes(input)
  const subtle = globalThis.crypto?.subtle
  if (!subtle) throw new Error('Web Crypto is unavailable in this environment')
  return new Uint8Array(await subtle.digest('SHA-256', bytes))
}

export function toHex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function sha256Hex(input) {
  return toHex(await digest(input))
}

export async function assetHash(input) {
  return 'sha256:' + await sha256Hex(input)
}

export async function documentHash(document) {
  return sha256Hex(canonicalJson(document))
}

export function clonePlain(value) {
  return value === undefined ? undefined : structuredClone(value)
}
