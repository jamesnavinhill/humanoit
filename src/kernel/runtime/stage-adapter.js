// Runtime port: the only place allowed to touch a renderer lives outside
// the kernel (src/studio in Humanoit, the WebGPU adapter in Cosmalia). The
// kernel turns a document into a deterministic part tree and validates that
// a runtime implements the StageAdapter contract.
import {z} from 'zod'

export const PART_KINDS = Object.freeze(['body', 'head', 'mouth', 'eyes', 'lashes', 'brows', 'tear', 'groom', 'garment', 'accessory', 'nails'])

export const CharacterPartSchema = z.strictObject({
  id: z.string().min(1).max(120),
  kind: z.enum(PART_KINDS),
  provider: z.string().max(80).nullable(),
  asset: z.string().regex(/^sha256:[0-9a-f]{64}$/).nullable(),
  visible: z.boolean(),
  morphTargets: z.array(z.string().max(120)).max(4096).default([]),
  material: z.string().max(80).nullable(),
  metadata: z.record(z.string().max(80), z.unknown()).default({}),
})

// Deterministic document -> scene part tree. The renderer adapter loads the
// assets and binds morph targets; the kernel decides which parts exist.
export function characterParts(document) {
  const parts = []
  const bodyMorphs = document.body?.mesh?.morphTargets ?? Object.keys(document.body?.morphs ?? {})
  parts.push({
    id: 'body', kind: 'body', provider: document.body?.provider ?? null,
    asset: document.body?.mesh?.asset ?? null, visible: true, morphTargets: [...bodyMorphs],
    material: 'skin', metadata: {base: document.body?.base ?? null},
  })
  if (document.expressions?.active !== undefined) {
    parts.push({
      id: 'head', kind: 'head', provider: document.expressions?.provider ?? null, asset: null, visible: true,
      morphTargets: Object.keys(document.expressions?.weights ?? {}), material: 'skin',
      metadata: {expression: document.expressions.active, preset: document.expressions.preset ?? null},
    })
  }
  for (const groom of [...(document.grooms ?? [])].sort((a, b) => a.id.localeCompare(b.id))) {
    parts.push({
      id: 'groom:' + groom.id, kind: 'groom', provider: groom.provider ?? null, asset: groom.asset ?? null,
      visible: true, morphTargets: [], material: 'hair',
      metadata: {name: groom.name ?? null, style: groom.style ?? null},
    })
  }
  for (const garment of [...(document.garments ?? [])].sort((a, b) => a.id.localeCompare(b.id))) {
    parts.push({
      id: 'garment:' + garment.id, kind: 'garment', provider: garment.provider ?? null, asset: garment.asset ?? null,
      visible: true, morphTargets: [], material: garment.kind ?? 'other', metadata: {name: garment.name ?? null},
    })
  }
  return CharacterPartSchema.array().parse(parts)
}

export const STAGE_ADAPTER_METHODS = Object.freeze(['loadDocument', 'applyDocument', 'setMorph', 'renderFrame', 'capture', 'dispose'])

export function assertStageAdapter(candidate) {
  for (const method of STAGE_ADAPTER_METHODS) {
    if (typeof candidate?.[method] !== 'function') throw new Error('StageAdapter is missing method: ' + method)
  }
  return candidate
}
