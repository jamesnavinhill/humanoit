// Access classification and the restricted-asset gate shared by exports,
// packages and publishes. Public outputs may only carry access 'public'
// assets whose source labels do not name restricted sources.
export const PUBLISHABLE_ACCESS = Object.freeze(['public'])

const RESTRICTED_PATTERNS = Object.freeze([
  /\bgenesis[ _-]?9\b/i,
  /\bg9\b/i,
  /\bdaz\b/i,
  /\bmetahuman\b/i,
  /\bmomentum\b/i,
  /\bmixamo\b/i,
  /\bcc[ _-]?by[ _-]?nc\b/i,
  /\bnon[ _-]?commercial\b/i,
  /\bai4animation/i,
  /\bnoassertion\b/i,
  /(^|[\\/])epic([\\/]|$)/i,
  /(^|[\\/])bridge[\\/]daz([\\/]|$)/i,
  /(^|[\\/])privateassets([\\/]|$)/i,
])

export class RestrictedAssetError extends Error {
  constructor(code, message, details) {
    super(message)
    this.name = 'RestrictedAssetError'
    this.code = code
    if (details !== undefined) this.details = details
  }
}

export function isRestrictedLabel(label) {
  return typeof label === 'string' && RESTRICTED_PATTERNS.some(pattern => pattern.test(label))
}

export function classifyLabel(label) {
  return isRestrictedLabel(label) ? 'restricted' : 'public'
}

export function assetLabel(asset) {
  return [asset?.source?.uri, asset?.source?.label, asset?.role].filter(Boolean).join(' ')
}

export function isPublicAsset(asset) {
  if (!asset || asset.access !== 'public') return false
  if (isRestrictedLabel(asset.source?.uri) || isRestrictedLabel(asset.source?.label)) return false
  return true
}

export function assertPublishable(assets) {
  const list = Array.isArray(assets) ? assets : [assets]
  const blocked = list.filter(asset => asset && !isPublicAsset(asset))
  if (blocked.length) {
    throw new RestrictedAssetError('restricted_asset', 'Restricted or non-public assets cannot enter public outputs', blocked.map(asset => ({hash: asset.hash ?? null, role: asset.role ?? null, access: asset.access ?? null, source: asset.source?.label ?? asset.source?.uri ?? null})))
  }
  return true
}

export function publishableAssets(assets) {
  return (Array.isArray(assets) ? assets : [assets]).filter(asset => asset && isPublicAsset(asset))
}
