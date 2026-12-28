// CharacterDocument v1 - the neutral, versioned description of a character.
// Pure data schema (zod 4): no React, no three.js, no DOM, no engine ids.
// The same document shape is what Cosmalia receives at Stage C as
// cosmalia.character/1; during the buildout the schema id is human.character/1.
import {z} from 'zod'

export const SCHEMA_ID = 'human.character/1'
export const DOCUMENT_VERSION = 1
export const DOCUMENT_SCHEMA_URL = 'https://humanoit.local/schema/human.character.v1.json'

export const HashSchema = z.string().regex(/^sha256:[0-9a-f]{64}$/)
export const ProviderIdSchema = z.string().regex(/^[a-z0-9][a-z0-9._-]{0,63}$/)
export const AccessSchema = z.enum(['public', 'local-only', 'restricted'])
export const AccessLevel = AccessSchema

export const LicenceSchema = z.strictObject({
  id: z.string().min(1).max(80).describe('SPDX identifier where one exists, for example CC-BY-4.0 or Apache-2.0'),
  name: z.string().max(160).optional(),
  url: z.string().max(400).optional(),
  notes: z.string().max(600).optional(),
})

export const CreditSchema = z.strictObject({
  id: z.string().min(1).max(120),
  name: z.string().max(200).optional(),
  url: z.string().max(400).optional(),
  licence: z.string().max(120).optional(),
  notes: z.string().max(600).optional(),
})

export const AssetRefSchema = z.strictObject({
  hash: HashSchema,
  mediaType: z.string().min(1).max(120),
  bytes: z.number().int().nonnegative(),
  role: z.string().max(80).optional(),
  source: z.strictObject({
    uri: z.string().max(600).optional(),
    label: z.string().max(200).optional(),
    provider: z.string().max(80).optional(),
  }).optional(),
  licence: LicenceSchema.optional(),
  access: AccessSchema.default('public'),
  provenance: z.record(z.string().max(120), z.unknown()).optional(),
})

export const UnitsSchema = z.strictObject({
  system: z.literal('metric').default('metric'),
  length: z.literal('m').default('m'),
  angle: z.enum(['deg', 'rad']).default('deg'),
  up: z.literal('+Y').default('+Y'),
  handedness: z.literal('right').default('right'),
})

export const ProvenanceSchema = z.strictObject({
  generators: z.array(z.strictObject({
    provider: ProviderIdSchema,
    operation: z.string().max(120).optional(),
    version: z.string().max(40).optional(),
  })).max(128).default([]),
  source: z.string().max(200).optional(),
  note: z.string().max(600).optional(),
})

export const IdentitySchema = z.strictObject({
  provider: ProviderIdSchema.default('gltf'),
  base: z.string().max(120).optional(),
  preset: z.string().max(120).optional(),
  family: z.enum(['realistic', 'stylized', 'anime', 'unknown']).default('realistic'),
  tags: z.array(z.string().max(60)).max(64).default([]),
  credits: z.array(CreditSchema).max(64).default([]),
})

export const PoseSchema = z.strictObject({
  preset: z.string().max(60).default('relaxed'),
  angles: z.record(z.string().max(60), z.number().finite()).default({}),
  translations: z.record(z.string().max(60), z.array(z.number().finite()).length(3)).default({}),
})

export const BodyMeshSchema = z.strictObject({
  asset: HashSchema.optional(),
  vertexCount: z.number().int().nonnegative().optional(),
  triangleCount: z.number().int().nonnegative().optional(),
  morphTargets: z.array(z.string().max(120)).max(4096).default([]),
})

export const BodySchema = z.strictObject({
  provider: ProviderIdSchema.default('gltf'),
  base: z.string().max(120).optional(),
  morphs: z.record(z.string().max(120), z.number().finite()).default({}),
  proportions: z.record(z.string().max(120), z.number().finite()).default({}),
  measurements: z.record(z.string().max(120), z.number().finite()).default({}),
  heightMeters: z.number().positive().max(3).optional(),
  morphDictionary: z.string().max(120).optional(),
  pose: PoseSchema.prefault({}),
  gaze: z.strictObject({yaw: z.number().finite(), pitch: z.number().finite()}).optional(),
  mesh: BodyMeshSchema.optional(),
})

export const ExpressionValueSchema = z.union([z.number().finite(), z.string().max(120), z.boolean()])

export const ExpressionsSchema = z.strictObject({
  provider: ProviderIdSchema.default('gltf'),
  active: z.string().max(80).default('neutral'),
  preset: z.string().max(80).optional(),
  weights: z.record(z.string().max(120), z.number().finite()).default({}),
  gaze: z.strictObject({yaw: z.number().finite(), pitch: z.number().finite()}).optional(),
  features: z.record(z.string().max(120), ExpressionValueSchema).default({}),
  morphDictionary: z.string().max(120).optional(),
})

export const ClipSchema = z.strictObject({
  id: z.string().min(1).max(120),
  name: z.string().max(120).optional(),
  source: z.string().max(80).optional(),
  duration: z.number().finite().nonnegative().optional(),
  fps: z.number().finite().positive().max(480).optional(),
  loop: z.boolean().optional(),
  inPlace: z.boolean().optional(),
  grounded: z.boolean().optional(),
  asset: HashSchema.optional(),
})

export const RigSchema = z.strictObject({
  provider: ProviderIdSchema.default('none'),
  skeleton: z.string().max(120).optional(),
  jointCount: z.number().int().nonnegative().optional(),
  humanoidSource: z.enum(['none', 'vrm-1.0', 'vrm-0.x', 'liminara', 'openxr', 'other']).default('none'),
  humanoid: z.record(z.string().max(60), z.string().max(120)).default({}),
  clips: z.array(ClipSchema).max(4096).default([]),
})

export const PhysicsSettingsSchema = z.strictObject({
  rateHz: z.number().finite().positive().max(480).optional(),
  gravity: z.number().finite().optional(),
  stiffness: z.number().finite().optional(),
  damping: z.number().finite().optional(),
})

export const GroomSchema = z.strictObject({
  id: z.string().min(1).max(80),
  provider: ProviderIdSchema.default('humanoit-hair-studio'),
  name: z.string().max(120).optional(),
  style: z.string().max(120).optional(),
  zones: z.record(z.string().max(60), z.unknown()).default({}),
  physics: PhysicsSettingsSchema.prefault({}),
  asset: HashSchema.optional(),
  state: z.record(z.string().max(120), z.unknown()).default({}),
})

export const GarmentSchema = z.strictObject({
  id: z.string().min(1).max(80),
  provider: ProviderIdSchema.default('humanoit-clothing-atelier'),
  name: z.string().max(120).optional(),
  kind: z.enum(['top', 'bottom', 'dress', 'outerwear', 'shoe', 'accessory', 'suit', 'other']).default('other'),
  asset: HashSchema.optional(),
  state: z.record(z.string().max(120), z.unknown()).default({}),
})

export const LookSchema = z.strictObject({
  provider: ProviderIdSchema.default('humanoit-studio'),
  preset: z.string().max(80).default('studio'),
  settings: z.record(z.string().max(120), z.unknown()).default({}),
})

export const PhysicsSchema = z.strictObject({
  provider: ProviderIdSchema.default('none'),
  settings: z.record(z.string().max(120), z.unknown()).default({}),
})

export const UtteranceSchema = z.strictObject({
  id: z.string().min(1).max(80),
  text: z.string().max(4000),
  voice: z.string().max(120).optional(),
  language: z.string().max(40).optional(),
  audio: HashSchema.optional(),
  duration: z.number().finite().nonnegative().optional(),
  fps: z.number().finite().positive().max(480).optional(),
  visemeSet: z.enum(['oculus15', 'vrm5']).optional(),
  track: HashSchema.optional(),
})

export const SpeechSchema = z.strictObject({
  provider: ProviderIdSchema.nullable().default(null),
  aligner: ProviderIdSchema.nullable().default(null),
  voice: z.string().max(120).optional(),
  language: z.string().max(40).optional(),
  utterances: z.array(UtteranceSchema).max(512).default([]),
  settings: z.record(z.string().max(120), z.unknown()).default({}),
})

export const AliveLayerSchema = z.strictObject({
  enabled: z.boolean().default(true),
  weight: z.number().finite().min(0).max(1).default(1),
  settings: z.record(z.string().max(120), z.unknown()).default({}),
})

export const AliveSchema = z.strictObject({
  provider: ProviderIdSchema.default('none'),
  seed: z.number().int().nonnegative().max(4294967295).default(0),
  layers: z.record(z.string().max(60), AliveLayerSchema).default({}),
})

export const BudgetsSchema = z.strictObject({
  triangles: z.number().int().nonnegative().optional(),
  vertices: z.number().int().nonnegative().optional(),
  bones: z.number().int().nonnegative().optional(),
  morphTargets: z.number().int().nonnegative().optional(),
  textures: z.number().int().nonnegative().optional(),
  textureBytes: z.number().int().nonnegative().optional(),
  drawCalls: z.number().int().nonnegative().optional(),
  fileBytes: z.number().int().nonnegative().optional(),
})

export const CharacterDocumentSchema = z.strictObject({
  schema: z.literal(SCHEMA_ID),
  version: z.literal(DOCUMENT_VERSION),
  id: z.string().min(1).max(120).regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/),
  name: z.string().min(1).max(120),
  access: AccessSchema.default('public'),
  licence: LicenceSchema.optional(),
  provenance: ProvenanceSchema.prefault({}),
  units: UnitsSchema.prefault({}),
  identity: IdentitySchema.prefault({}),
  body: BodySchema.prefault({}),
  expressions: ExpressionsSchema.prefault({}),
  rig: RigSchema.prefault({}),
  grooms: z.array(GroomSchema).max(128).default([]),
  garments: z.array(GarmentSchema).max(128).default([]),
  look: LookSchema.prefault({}),
  physics: PhysicsSchema.prefault({}),
  speech: SpeechSchema.prefault({}),
  alive: AliveSchema.prefault({}),
  budgets: BudgetsSchema.prefault({}),
  assets: z.array(AssetRefSchema).max(4096).default([]),
  extensions: z.record(z.string().max(120), z.unknown()).default({}),
})

export function createCharacterDocument({id, name, ...rest} = {}) {
  return CharacterDocumentSchema.parse({schema: SCHEMA_ID, version: DOCUMENT_VERSION, id: id ?? 'character', name: name ?? 'Untitled', ...rest})
}

export function parseDocument(input) {
  return CharacterDocumentSchema.parse(input)
}

export function safeParseDocument(input) {
  return CharacterDocumentSchema.safeParse(input)
}

export function documentIssues(error) {
  return (error?.issues ?? []).map(issue => ({path: issue.path.join('.'), message: issue.message}))
}
