// GMR (Google Generative Model for Real-time heads) photo-fit records (U5/U2).
// A fit produces identity (253) + expression (383) parameter vectors, four
// rotation matrices (head, jaw, left/right eye) and a camera translation,
// plus a static fitted head mesh. The kernel's GNM Head fixture exposes only
// 170 of the 253 identity dimensions as morphs, so the fitted mesh is the
// authoritative output; this module records the fit with provenance and
// reports what is representable as morph weights.
export const FIT_SCHEMA = 'human.fit/1'
export const GMR_IDENTITY_DIM = 253
export const GMR_EXPRESSION_DIM = 383
export const GMR_HEAD_IDENTITY_MORPHS = 170

export function parseGmrParams(input) {
  const params = typeof input === 'string' ? JSON.parse(input) : input
  if (!params || typeof params !== 'object') throw new Error('GMR params must be an object')
  if (!Array.isArray(params.identity) || params.identity.length !== GMR_IDENTITY_DIM) throw new Error('GMR identity vector must have ' + GMR_IDENTITY_DIM + ' values (got ' + (params.identity?.length ?? 0) + ')')
  if (!Array.isArray(params.expression) || params.expression.length !== GMR_EXPRESSION_DIM) throw new Error('GMR expression vector must have ' + GMR_EXPRESSION_DIM + ' values (got ' + (params.expression?.length ?? 0) + ')')
  if (!Array.isArray(params.rotations_rotmats) || params.rotations_rotmats.length !== 4) throw new Error('GMR fit needs 4 rotation matrices (head, jaw, left eye, right eye)')
  if (!Array.isArray(params.translation_camera_m) || params.translation_camera_m.length !== 3) throw new Error('GMR camera translation must have 3 values')
  const finite = values => values.every(Number.isFinite)
  if (!finite(params.identity) || !finite(params.expression)) throw new Error('GMR parameters must be finite numbers')
  return params
}

// Identity dimensions 0..169 map onto the kernel GNM Head morphs; the rest
// are baked into the fitted mesh only.
export function identityToMorphWeights(identity, {cap = GMR_HEAD_IDENTITY_MORPHS} = {}) {
  const weights = {}
  for (let i = 0; i < Math.min(cap, identity.length); i++) {
    if (Math.abs(identity[i]) > 1e-6) weights['GNM_Identity_head_' + String(i).padStart(3, '0')] = identity[i]
  }
  return weights
}

export function buildFitRecord({params, mesh = null, source = null, id = 'fit'}) {
  const parsed = parseGmrParams(params)
  const morphWeights = identityToMorphWeights(parsed.identity)
  return {
    schema: FIT_SCHEMA,
    id: String(id),
    model: parsed.model ?? 'google/gmr-v4 (gmr_head_v4_0)',
    source: source ?? null,
    identity: parsed.identity,
    expression: parsed.expression,
    rotations: parsed.rotations_rotmats,
    camera: {translationMeters: parsed.translation_camera_m},
    mesh: mesh ?? null,
    morphWeights,
    representable: {
      identityMorphs: Object.keys(morphWeights).length,
      identityBakedOnly: parsed.identity.length - GMR_HEAD_IDENTITY_MORPHS,
      expressionRepresentableAsMorphs: false,
      note: 'The GMR expression space (383-dim PCA) has no per-morph target set on the GNM Head fixture; the fitted mesh carries the expression. Identity dimensions beyond ' + GMR_HEAD_IDENTITY_MORPHS + ' are baked into the mesh only.',
    },
  }
}

export function validateFitRecord(record) {
  const issues = []
  if (!record || typeof record !== 'object') return ['Fit record is not an object']
  if (record.schema !== FIT_SCHEMA) issues.push('schema must be ' + FIT_SCHEMA)
  if (!Array.isArray(record.identity) || record.identity.length !== GMR_IDENTITY_DIM) issues.push('identity must have ' + GMR_IDENTITY_DIM + ' values')
  if (!Array.isArray(record.expression) || record.expression.length !== GMR_EXPRESSION_DIM) issues.push('expression must have ' + GMR_EXPRESSION_DIM + ' values')
  if (!Array.isArray(record.rotations) || record.rotations.length !== 4) issues.push('rotations must have 4 matrices')
  if (!record.representable || typeof record.representable !== 'object') issues.push('representable report is required')
  return issues
}
