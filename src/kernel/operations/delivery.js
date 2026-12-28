// Delivery and speech operations (U6): Spark manifests, OTIO timelines,
// VRM 1.0 injection, delivery reports and real-utterance packaging. All
// handlers are pure; the arena, MCP/automation and headless jobs call the
// same definitions.
import {z} from 'zod'
import {defineOperation} from './registry.js'
import {OperationError, OperationErrorCodes} from './errors.js'
import {CharacterDocumentSchema, safeParseDocument, documentIssues} from '../document/schema.js'
import {inspectGltf} from '../standards/gltf.js'
import {buildSparkManifest} from '../standards/spark-export.js'
import {buildOtioTimeline, validateOtioTimeline} from '../standards/otio.js'
import {injectVrmExtension} from '../standards/vrm-export.js'
import {gnmVariantFromMorphNames, gnmBodyVrmPresetWeights} from '../standards/gnm.js'
import {buildUtteranceAsset, parseOpenFaceFxTrack, sampleUtterance, validateUtteranceAsset} from '../standards/utterance.js'
import {buildFitRecord, parseGmrParams, validateFitRecord} from '../standards/gmr-fit.js'
import {lossReport} from '../jobs/manifest.js'

function requireDocument(input) {
  const parsed = safeParseDocument(input.document)
  if (!parsed.success) throw new OperationError(OperationErrorCodes.INVALID_INPUT, 'CharacterDocument failed validation', documentIssues(parsed.error))
  return parsed.data
}

const DeliveryLossSchema = z.array(z.string())

export function createDeliveryOperations() {
  return [
    defineOperation({
      id: 'character.delivery.report',
      title: 'Build a delivery report',
      description: 'Summarise a glTF export (parsed JSON) against a budget and return a loss/budget/provenance report.',
      capability: 'delivery',
      kind: 'query',
      readOnly: true,
      input: z.strictObject({
        document: z.unknown(),
        gltf: z.unknown(),
        byteLength: z.number().int().nonnegative(),
        budgetMb: z.number().finite().positive().default(32),
      }),
      output: z.strictObject({
        profile: z.string(),
        bytes: z.number().int().nonnegative(),
        mb: z.number().finite(),
        withinBudget: z.boolean(),
        counts: z.record(z.string(), z.number().int().nonnegative()),
        triangles: z.number().int().nonnegative(),
        morphTargets: z.number().int().nonnegative(),
        loss: DeliveryLossSchema,
        provenance: z.strictObject({character: z.string(), access: z.string(), provider: z.string().nullable()}),
      }),
      handler(args) {
        const document = requireDocument(args)
        const gltf = inspectGltf(args.gltf)
        const mb = args.byteLength / 1048576
        const loss = []
        if (gltf.counts.morphTargets > 100) loss.push('Morph-heavy delivery: ' + gltf.counts.morphTargets + ' distinct morph targets across ' + gltf.counts.meshes + ' meshes; use the optimized/baked variants for size.')
        if (gltf.extensionsUsed.length === 0) loss.push('No VRM extension; use character.delivery.vrm for avatar delivery.')
        const overBudget = args.byteLength > args.budgetMb * 1048576
        const notes = [...loss]
        if (overBudget) notes.push('Over budget: ' + mb.toFixed(1) + ' MB > ' + args.budgetMb + ' MB.')
        lossReport({operation: 'character.delivery.report', provider: document.body.provider ?? 'gltf', notes})
        return {
          profile: 'glb',
          bytes: args.byteLength,
          mb: Math.round(mb * 10) / 10,
          withinBudget: !overBudget,
          counts: gltf.counts,
          triangles: gltf.totals.triangles,
          morphTargets: gltf.counts.morphTargets,
          loss: notes,
          provenance: {character: document.id, access: document.access, provider: document.body.provider ?? null},
        }
      },
    }),

    defineOperation({
      id: 'character.delivery.spark',
      title: 'Build a Spark clip manifest',
      description: 'Build the Spark contract manifest (30 fps LINEAR in-place) from the character document clip library.',
      capability: 'delivery',
      kind: 'query',
      readOnly: true,
      input: z.strictObject({document: z.unknown()}),
      output: z.strictObject({
        manifest: z.object({schema: z.string(), name: z.string(), fps: z.number(), interpolation: z.string(), inPlace: z.boolean(), clips: z.array(z.object({id: z.unknown(), name: z.string(), duration: z.number(), fps: z.number(), interpolation: z.string(), inPlace: z.boolean(), loop: z.boolean(), grounded: z.boolean(), sourceFps: z.number().nullable()}))}),
        valid: z.boolean(),
        issues: z.array(z.string()),
        losses: z.array(z.string()),
      }),
      handler(args) {
        const document = requireDocument(args)
        const {manifest, validation, losses} = buildSparkManifest(document)
        return {manifest, valid: validation.ok, issues: validation.issues, losses}
      },
    }),

    defineOperation({
      id: 'character.delivery.otio',
      title: 'Build an OTIO timeline',
      description: 'Build an OpenTimelineIO timeline from the character document clips and speech utterances.',
      capability: 'delivery',
      kind: 'query',
      readOnly: true,
      input: z.strictObject({document: z.unknown(), fps: z.number().int().min(1).max(240).optional()}),
      output: z.strictObject({timeline: z.unknown(), valid: z.boolean(), issues: z.array(z.string())}),
      handler(args) {
        const document = requireDocument(args)
        const timeline = buildOtioTimeline(document, {fps: args.fps ?? 30})
        return {timeline, valid: validateOtioTimeline(timeline).length === 0, issues: validateOtioTimeline(timeline)}
      },
    }),

    defineOperation({
      id: 'character.delivery.vrm',
      title: 'Inject a VRM 1.0 extension',
      description: 'Inject VRMC_vrm into a parsed glTF document: humanoid map from the character document and preset expressions from the GNM crosswalk.',
      capability: 'delivery',
      kind: 'query',
      readOnly: true,
      input: z.strictObject({document: z.unknown(), gltf: z.unknown(), name: z.string().max(120).optional()}),
      output: z.strictObject({
        json: z.unknown(),
        humanoidCount: z.number().int().nonnegative(),
        missingBones: z.array(z.string()),
        droppedExpressions: z.array(z.string()),
        valid: z.boolean(),
      }),
      handler(args) {
        const document = requireDocument(args)
        const morphNames = (args.gltf?.meshes ?? []).flatMap(mesh => mesh.extras?.targetNames ?? [])
        const variant = gnmVariantFromMorphNames(morphNames)
        const {json, report} = injectVrmExtension(args.gltf, {humanoid: document.rig?.humanoid ?? {}, meta: {name: args.name ?? document.name}, ...(variant === 'gnm-body' ? {presetWeights: gnmBodyVrmPresetWeights()} : {})})
        return {json, humanoidCount: Object.keys(json.extensions?.VRMC_vrm?.humanoid?.humanBones ?? {}).length, missingBones: report.missing, droppedExpressions: report.dropped, valid: report.validation.ok}
      },
    }),

    defineOperation({
      id: 'character.speech.utterance.build',
      title: 'Build an utterance asset',
      description: 'Package a TTS utterance (audio hash + OpenFaceFX alignment) as a human.utterance/1 asset with a kernel viseme track.',
      capability: 'speech',
      kind: 'query',
      readOnly: true,
      input: z.strictObject({
        id: z.string().min(1).max(80),
        text: z.string().max(4000),
        voice: z.string().max(120),
        language: z.string().max(40).default('en-us'),
        duration: z.number().finite().nonnegative(),
        track: z.unknown(),
        audio: z.strictObject({sha256: z.string().regex(/^[0-9a-f]{64}$/), bytes: z.number().int().nonnegative()}).nullable().optional(),
      }),
      output: z.strictObject({asset: z.unknown(), valid: z.boolean(), issues: z.array(z.string())}),
      handler(args) {
        const parsed = typeof args.track === 'string' ? JSON.parse(args.track) : args.track
        const asset = buildUtteranceAsset({id: args.id, text: args.text, voice: args.voice, language: args.language, duration: args.duration, track: parsed, audio: args.audio ?? null})
        const issues = validateUtteranceAsset(asset)
        return {asset, valid: issues.length === 0, issues}
      },
    }),

    defineOperation({
      id: 'character.speech.utterance.sample',
      title: 'Sample an utterance',
      description: 'Sample the viseme weights of a human.utterance/1 asset at a time.',
      capability: 'speech',
      kind: 'query',
      readOnly: true,
      input: z.strictObject({asset: z.unknown(), time: z.number().finite().nonnegative()}),
      output: z.strictObject({weights: z.record(z.string(), z.number().finite()), top: z.string()}),
      handler(args) {
        const issues = validateUtteranceAsset(args.asset)
        if (issues.length) throw new OperationError(OperationErrorCodes.INVALID_INPUT, 'Invalid utterance asset', issues.map(message => ({path: 'asset', message})))
        return sampleUtterance(args.asset, args.time)
      },
    }),

    defineOperation({
      id: 'character.fit.record',
      title: 'Record a photo-fit',
      description: 'Record a GMR photo-fit (identity/expression vectors, camera, fitted mesh) as a human.fit/1 record on a character document, with a representability report.',
      capability: 'character',
      kind: 'command',
      readOnly: false,
      undo: 'document',
      input: z.strictObject({
        document: z.unknown(),
        params: z.unknown(),
        id: z.string().min(1).max(80).default('fit'),
        mesh: z.strictObject({sha256: z.string().regex(/^[0-9a-f]{64}$/), bytes: z.number().int().nonnegative(), name: z.string().max(120)}).nullable().optional(),
        source: z.string().max(200).optional(),
      }),
      output: z.strictObject({document: CharacterDocumentSchema, fit: z.unknown(), representable: z.unknown()}),
      handler(args) {
        const document = requireDocument(args)
        const params = parseGmrParams(args.params)
        const record = buildFitRecord({params, mesh: args.mesh ?? null, source: args.source ?? null, id: args.id})
        const issues = validateFitRecord(record)
        if (issues.length) throw new OperationError(OperationErrorCodes.INVALID_INPUT, 'Invalid fit record', issues.map(message => ({path: 'fit', message})))
        const next = structuredClone(document)
        next.extensions = {...(next.extensions ?? {}), 'character.fit': record}
        // Apply the representable identity dimensions as morph weights.
        next.body.morphs = {...next.body.morphs, ...record.morphWeights}
        return {document: CharacterDocumentSchema.parse(next), fit: record, representable: record.representable}
      },
    }),

    defineOperation({
      id: 'character.look.set',
      title: 'Set character look',
      description: 'Set the studio look preset and look settings on a character document.',
      capability: 'character',
      kind: 'command',
      readOnly: false,
      undo: 'document',
      input: z.strictObject({
        document: z.unknown(),
        preset: z.string().max(80).optional(),
        settings: z.record(z.string().max(120), z.unknown()).optional(),
        replaceSettings: z.boolean().optional(),
      }),
      output: z.strictObject({document: CharacterDocumentSchema}),
      handler(args) {
        const document = requireDocument(args)
        const next = structuredClone(document)
        if (args.preset !== undefined) next.look.preset = args.preset
        if (args.settings) next.look.settings = args.replaceSettings ? {...args.settings} : {...next.look.settings, ...args.settings}
        return {document: CharacterDocumentSchema.parse(next)}
      },
    }),
  ]
}
