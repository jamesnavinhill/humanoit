// Character Lab operations: shaping, expressions, pose, alive, speech
// preview and rig humanoid mapping. Every handler is pure and typed; the UI,
// MCP/automation and headless jobs call the same definitions.
import {z} from 'zod'
import {defineOperation} from './registry.js'
import {OperationError, OperationErrorCodes, operationIssues} from './errors.js'
import {CharacterDocumentSchema, safeParseDocument, documentIssues} from '../document/schema.js'
import {createDefaultProviderRegistry} from '../providers/index.js'
import {aliveFrame, normalizeAliveLayers} from '../standards/alive.js'
import {textToVisemeTrack, sampleVisemeTrack} from '../standards/viseme-track.js'
import {liminaraHumanoidFor} from '../standards/liminara-rig.js'
import {openxrHumanoidFor} from '../standards/openxr.js'
import {validateVrmHumanoid, VRM_REQUIRED_BONES} from '../standards/vrm.js'
import {
  canonicalPresetName, gnmVariantFromMorphNames, isKnownGnmMorphName,
  GNM_BODY_ALL_IDS, GNM_FACE_SHAPE_IDS, GNM_TONGUE_5, GNM_PRESET_NAMES,
} from '../standards/gnm.js'
import {ARKIT_52} from '../standards/arkit.js'
import {OCULUS_VISEMES} from '../standards/visemes.js'

// VRM humanoid maps are standard name tables per skeleton vocabulary; dispatch
// on the skeleton's joint names (Liminara 188-bone rig, OpenXR joint names).
function humanoidForBones(bones) {
  const liminara = liminaraHumanoidFor(bones)
  return liminara.source === 'liminara' ? liminara : openxrHumanoidFor(bones)
}

const providersOf = ctx => ctx?.providers ?? createDefaultProviderRegistry()
const gnmOf = ctx => {
  const provider = providersOf(ctx).get('gnm-v4')
  return provider?.implemented ? provider : null
}
const DocumentInput = z.strictObject({document: z.unknown()})
const VariantSchema = z.enum(['gnm-body', 'gnm-head'])
const RecordOfNumbers = z.record(z.string().max(120), z.number().finite())

function requireDocument(input) {
  const parsed = safeParseDocument(input.document)
  if (!parsed.success) throw new OperationError(OperationErrorCodes.INVALID_INPUT, 'CharacterDocument failed validation', documentIssues(parsed.error))
  return parsed.data
}

function variantOf(document, explicit) {
  if (explicit) return explicit
  return gnmVariantFromMorphNames(document?.body?.mesh?.morphTargets ?? []) ?? 'gnm-body'
}

const cleanNumbers = (input, {min = -Infinity, max = Infinity, dropZero = true} = {}) => {
  const out = {}
  for (const [key, value] of Object.entries(input ?? {})) {
    const number = Number(value)
    if (!Number.isFinite(number)) throw new OperationError(OperationErrorCodes.INVALID_INPUT, 'Expected a finite number for ' + key)
    const clamped = Math.min(max, Math.max(min, number))
    if (dropZero && Math.abs(clamped) < 1e-6) continue
    out[key] = clamped
  }
  return out
}

const GazeSchema = z.strictObject({yaw: z.number().finite().min(-35).max(35), pitch: z.number().finite().min(-30).max(30)})
const AliveFrameSchema = z.strictObject({
  time: z.number().finite().nonnegative(),
  active: z.strictObject({breath: z.boolean(), blink: z.boolean(), sway: z.boolean(), saccade: z.boolean(), microExpression: z.boolean(), lookAt: z.boolean(), idle: z.boolean(), speech: z.boolean()}),
  breath: z.number().finite(),
  blinkL: z.number().finite(),
  blinkR: z.number().finite(),
  sway: z.strictObject({yaw: z.number().finite(), pitch: z.number().finite(), roll: z.number().finite()}),
  gaze: z.strictObject({yaw: z.number().finite(), pitch: z.number().finite()}),
  microExpression: z.strictObject({name: z.string(), intensity: z.number().finite()}),
  lookAt: z.strictObject({yaw: z.number().finite(), pitch: z.number().finite()}),
  idle: z.strictObject({yaw: z.number().finite(), pitch: z.number().finite(), roll: z.number().finite()}),
  speech: z.strictObject({nod: z.number().finite()}),
})

export function createCharacterOperations() {
  return [
    defineOperation({
      id: 'character.morphs.resolve',
      title: 'Resolve character morph weights',
      description: 'Resolve a human.character/1 document to flat morph-target weights (body proportions, semantic face shape, expression preset/weights/ARKit/tongue/visemes, and optional alive blink at a time).',
      capability: 'character',
      kind: 'query',
      readOnly: true,
      input: z.strictObject({
        document: z.unknown(),
        variant: VariantSchema.optional(),
        aliveTime: z.number().finite().nonnegative().optional(),
        visemes: z.record(z.string().max(40), z.number().finite().min(0).max(4)).optional(),
      }),
      output: z.strictObject({
        variant: VariantSchema.nullable(),
        weights: z.record(z.string().max(120), z.number().finite()),
        posture: z.number().finite(),
        count: z.number().int().nonnegative(),
        loss: z.array(z.string()),
        alive: AliveFrameSchema.nullable(),
      }),
      handler(args, ctx) {
        const document = requireDocument(args)
        const variant = variantOf(document, args.variant)
        const provider = gnmOf(ctx)
        if (provider) {
          const result = provider.resolveMorphs(document, {variant, aliveTime: args.aliveTime ?? null, visemes: args.visemes ?? null})
          return {
            variant: result.variant,
            weights: result.weights,
            posture: result.posture,
            count: Object.keys(result.weights).length,
            loss: result.loss,
            alive: result.alive,
          }
        }
        const weights = {...(document.body.morphs ?? {}), ...(document.expressions.weights ?? {})}
        for (const key of Object.keys(weights)) if (!Number.isFinite(weights[key]) || Math.abs(weights[key]) < 1e-6) delete weights[key]
        return {variant: null, weights, posture: 0, count: Object.keys(weights).length, loss: ['gnm-v4 provider not registered'], alive: null}
      },
    }),

    defineOperation({
      id: 'character.shape.set',
      title: 'Set character shape',
      description: 'Merge body proportions (GNM dials + semantic face shape) and raw morph weights into a character document.',
      capability: 'character',
      kind: 'command',
      readOnly: false,
      undo: 'document',
      input: z.strictObject({
        document: z.unknown(),
        proportions: RecordOfNumbers.optional(),
        morphs: RecordOfNumbers.optional(),
        replaceProportions: z.boolean().optional(),
        replaceMorphs: z.boolean().optional(),
        heightMeters: z.number().positive().max(3).optional(),
        reset: z.boolean().optional(),
      }),
      output: z.strictObject({document: CharacterDocumentSchema, changed: z.array(z.string())}),
      handler(args, ctx) {
        const document = requireDocument(args)
        const next = structuredClone(document)
        const changed = []
        if (args.reset) {
          next.body.proportions = {}
          next.body.morphs = {}
          if (next.body.heightMeters !== undefined) delete next.body.heightMeters
          changed.push('reset')
          return {document: CharacterDocumentSchema.parse(next), changed}
        }
        const provider = gnmOf(ctx)
        const variant = variantOf(document)
        if (args.proportions) {
          const clean = cleanNumbers(args.proportions)
          if (provider?.unknownProportionKeys) {
            const unknown = provider.unknownProportionKeys(clean)
            if (unknown.length) throw new OperationError(OperationErrorCodes.INVALID_INPUT, 'Unknown proportion controls', [{path: 'proportions', message: 'Unknown keys: ' + unknown.join(', ')}])
          }
          next.body.proportions = args.replaceProportions ? clean : {...next.body.proportions, ...clean}
          changed.push(...Object.keys(clean))
        }
        if (args.morphs) {
          const clean = cleanNumbers(args.morphs)
          const targets = new Set(next.body.mesh?.morphTargets ?? [])
          const unknown = Object.keys(clean).filter(name => targets.size ? !targets.has(name) : !isKnownGnmMorphName(name, variant))
          if (unknown.length) throw new OperationError(OperationErrorCodes.INVALID_INPUT, 'Unknown morph targets', [{path: 'morphs', message: unknown.join(', ')}])
          next.body.morphs = args.replaceMorphs ? clean : {...next.body.morphs, ...clean}
          changed.push(...Object.keys(clean))
        }
        if (args.heightMeters !== undefined) {
          next.body.heightMeters = args.heightMeters
          changed.push('heightMeters')
        }
        return {document: CharacterDocumentSchema.parse(next), changed}
      },
    }),

    defineOperation({
      id: 'character.expression.set',
      title: 'Set character expression',
      description: 'Set the expression preset, intensity, raw weights, ARKit blendshapes, tongue, visemes and gaze on a character document.',
      capability: 'character',
      kind: 'command',
      readOnly: false,
      undo: 'document',
      input: z.strictObject({
        document: z.unknown(),
        preset: z.string().max(80).nullable().optional(),
        intensity: z.number().finite().min(0).max(4).optional(),
        weights: RecordOfNumbers.nullable().optional(),
        arkit: RecordOfNumbers.nullable().optional(),
        visemes: RecordOfNumbers.nullable().optional(),
        tongue: RecordOfNumbers.nullable().optional(),
        gaze: GazeSchema.nullable().optional(),
        reset: z.boolean().optional(),
      }),
      output: z.strictObject({document: CharacterDocumentSchema}),
      handler(args, ctx) {
        const document = requireDocument(args)
        const next = structuredClone(document)
        const variant = variantOf(document)
        const features = {...next.expressions.features}
        if (args.reset) {
          next.expressions.active = 'neutral'
          delete next.expressions.preset
          next.expressions.weights = {}
          next.expressions.features = {}
          delete next.expressions.gaze
          return {document: CharacterDocumentSchema.parse(next)}
        }
        if (args.preset !== undefined) {
          if (args.preset === null) {
            next.expressions.active = 'neutral'
            delete next.expressions.preset
          } else {
            const canonical = canonicalPresetName(args.preset)
            if (!canonical) throw new OperationError(OperationErrorCodes.INVALID_INPUT, 'Unknown expression preset: ' + args.preset, [{path: 'preset', message: 'Known: ' + GNM_PRESET_NAMES.join(', ')}])
            next.expressions.active = canonical === 'neutral' || canonical === 'Neutral' ? 'neutral' : canonical
            if (canonical !== 'neutral' && canonical !== 'Neutral') next.expressions.preset = canonical
            else delete next.expressions.preset
          }
        }
        if (args.intensity !== undefined) {
          if (Math.abs(args.intensity - 1) < 1e-6) delete features.intensity
          else features.intensity = args.intensity
        }
        if (args.weights !== undefined) {
          if (args.weights === null) next.expressions.weights = {}
          else {
            const clean = cleanNumbers(args.weights)
            const unknown = Object.keys(clean).filter(name => !isKnownGnmMorphName(name, variant))
            if (unknown.length) throw new OperationError(OperationErrorCodes.INVALID_INPUT, 'Unknown expression morphs', [{path: 'weights', message: unknown.join(', ')}])
            next.expressions.weights = clean
          }
        }
        const applyFeatures = (prefix, input, allowed, label) => {
          for (const key of Object.keys(features)) if (key.startsWith(prefix)) delete features[key]
          if (!input) return
          for (const [name, value] of Object.entries(cleanNumbers(input))) {
            const raw = prefix === 'tongue.' && name.startsWith('GNM_tongue_') ? name.slice(11) : name
            if (!allowed.includes(raw)) throw new OperationError(OperationErrorCodes.INVALID_INPUT, 'Unknown ' + label + ': ' + name)
            features[prefix + raw] = value
          }
        }
        if (args.arkit !== undefined) applyFeatures('arkit.', args.arkit, ARKIT_52, 'ARKit blendshape')
        if (args.visemes !== undefined) applyFeatures('viseme.', args.visemes, OCULUS_VISEMES, 'viseme')
        if (args.tongue !== undefined) applyFeatures('tongue.', args.tongue, GNM_TONGUE_5.map(name => name.replace('GNM_tongue_', '')), 'tongue morph')
        next.expressions.features = features
        if (args.gaze !== undefined) {
          if (args.gaze === null) delete next.expressions.gaze
          else next.expressions.gaze = {yaw: args.gaze.yaw, pitch: args.gaze.pitch}
        }
        return {document: CharacterDocumentSchema.parse(next)}
      },
    }),

    defineOperation({
      id: 'character.pose.set',
      title: 'Set character pose',
      description: 'Set the rest-pose preset and finger / toe curl amounts (0..1) on a character document.',
      capability: 'character',
      kind: 'command',
      readOnly: false,
      undo: 'document',
      input: z.strictObject({
        document: z.unknown(),
        preset: z.string().max(60).optional(),
        fingers: z.number().finite().min(0).max(1).optional(),
        toes: z.number().finite().min(0).max(1).optional(),
      }),
      output: z.strictObject({document: CharacterDocumentSchema}),
      handler(args) {
        const document = requireDocument(args)
        const next = structuredClone(document)
        if (args.preset !== undefined) next.body.pose.preset = args.preset
        const angles = {...next.body.pose.angles}
        for (const key of ['fingers', 'toes']) {
          if (args[key] === undefined) continue
          if (args[key] < 1e-4) delete angles[key]
          else angles[key] = args[key]
        }
        next.body.pose.angles = angles
        return {document: CharacterDocumentSchema.parse(next)}
      },
    }),

    defineOperation({
      id: 'character.alive.set',
      title: 'Set alive layers',
      description: 'Enable, weight and tune the deterministic alive layers (breathing, blinking, sway) and seed.',
      capability: 'character',
      kind: 'command',
      readOnly: false,
      undo: 'document',
      input: z.strictObject({
        document: z.unknown(),
        seed: z.number().int().nonnegative().max(4294967295).optional(),
        layers: z.record(z.string().max(60), z.strictObject({
          enabled: z.boolean().optional(),
          weight: z.number().finite().min(0).max(1).optional(),
          settings: z.record(z.string().max(60), z.number().finite()).optional(),
        })).optional(),
      }),
      output: z.strictObject({document: CharacterDocumentSchema}),
      handler(args) {
        const document = requireDocument(args)
        const next = structuredClone(document)
        next.alive.provider = 'humanoit-alive'
        if (args.seed !== undefined) next.alive.seed = args.seed
        const merged = {...(next.alive.layers ?? {})}
        for (const [name, value] of Object.entries(args.layers ?? {})) {
          const previous = merged[name] ?? {}
          merged[name] = {
            enabled: value.enabled ?? previous.enabled ?? true,
            weight: value.weight ?? previous.weight ?? 1,
            settings: {...(previous.settings ?? {}), ...(value.settings ?? {})},
          }
        }
        next.alive.layers = normalizeAliveLayers(merged)
        return {document: CharacterDocumentSchema.parse(next)}
      },
    }),

    defineOperation({
      id: 'character.alive.frame',
      title: 'Sample an alive frame',
      description: 'Sample deterministic breathing, blink and micro-sway values at a time (seconds) for a character document.',
      capability: 'character',
      kind: 'query',
      readOnly: true,
      input: z.strictObject({document: z.unknown(), time: z.number().finite().nonnegative()}),
      output: AliveFrameSchema,
      handler(args) {
        const document = requireDocument(args)
        return aliveFrame(document, args.time)
      },
    }),

    defineOperation({
      id: 'character.speech.viseme.track',
      title: 'Build a preview viseme track',
      description: 'Turn text into a deterministic Oculus 15 viseme preview track (grapheme heuristic; real TTS + alignment arrives in U5).',
      capability: 'character',
      kind: 'query',
      readOnly: true,
      input: z.strictObject({text: z.string().max(400), fps: z.number().int().min(15).max(120).optional()}),
      output: z.strictObject({
        text: z.string(),
        fps: z.number().int().positive(),
        duration: z.number().finite().nonnegative(),
        visemeSet: z.literal('oculus15'),
        preview: z.boolean(),
        frames: z.array(z.strictObject({t: z.number().finite().nonnegative(), viseme: z.string(), weight: z.number().finite()})),
      }),
      handler(args) {
        return textToVisemeTrack(args.text, {fps: args.fps ?? 60})
      },
    }),

    defineOperation({
      id: 'character.speech.viseme.sample',
      title: 'Sample a preview viseme track',
      description: 'Sample the Oculus 15 viseme weights of the preview track for a text at a time (seconds).',
      capability: 'character',
      kind: 'query',
      readOnly: true,
      input: z.strictObject({text: z.string().max(400), time: z.number().finite().nonnegative(), fps: z.number().int().min(15).max(120).optional()}),
      output: z.strictObject({weights: z.record(z.string(), z.number().finite()), top: z.string()}),
      handler(args) {
        return sampleVisemeTrack(textToVisemeTrack(args.text, {fps: args.fps ?? 60}), args.time)
      },
    }),

    defineOperation({
      id: 'rig.humanoid.map',
      title: 'Map a rig to VRM humanoid bones',
      description: 'Compute or validate the VRM 1.0 humanoid bone map for a character document and optional skeleton bone names (Liminara 188-bone rig and OpenXR joint names supported).',
      capability: 'rig',
      kind: 'query',
      readOnly: true,
      input: z.strictObject({document: z.unknown(), bones: z.array(z.string().max(120)).max(2048).optional()}),
      output: z.strictObject({
        humanoid: z.record(z.string().max(60), z.string().max(120)),
        validation: z.strictObject({
          ok: z.boolean(),
          presentCount: z.number().int().nonnegative(),
          missingRequired: z.array(z.string()),
          unknown: z.array(z.string()),
        }),
        source: z.enum(['document', 'liminara', 'openxr', 'none']),
        mappedCount: z.number().int().nonnegative(),
      }),
      handler(args) {
        const document = requireDocument(args)
        if (args.bones?.length) {
          const mapped = humanoidForBones(args.bones)
          if (mapped.source !== 'none') return {humanoid: mapped.humanoid, validation: mapped.validation, source: mapped.source, mappedCount: Object.keys(mapped.humanoid).length}
          return {humanoid: {}, validation: {ok: false, presentCount: 0, missingRequired: [...VRM_REQUIRED_BONES], unknown: []}, source: 'none', mappedCount: 0}
        }
        const existing = document.rig?.humanoid ?? {}
        if (Object.keys(existing).length) {
          return {humanoid: existing, validation: validateVrmHumanoid(existing), source: 'document', mappedCount: Object.keys(existing).length}
        }
        return {humanoid: {}, validation: {ok: false, presentCount: 0, missingRequired: [...VRM_REQUIRED_BONES], unknown: []}, source: 'none', mappedCount: 0}
      },
    }),

    defineOperation({
      id: 'rig.humanoid.apply',
      title: 'Apply a VRM humanoid map',
      description: 'Compute the VRM 1.0 humanoid bone map from skeleton bone names and persist it in the character document rig.',
      capability: 'rig',
      kind: 'command',
      readOnly: false,
      undo: 'document',
      input: z.strictObject({document: z.unknown(), bones: z.array(z.string().max(120)).min(1).max(2048)}),
      output: z.strictObject({
        document: CharacterDocumentSchema,
        humanoid: z.record(z.string().max(60), z.string().max(120)),
        validation: z.strictObject({ok: z.boolean(), presentCount: z.number().int().nonnegative(), missingRequired: z.array(z.string()), unknown: z.array(z.string())}),
      }),
      handler(args) {
        const document = requireDocument(args)
        const mapped = humanoidForBones(args.bones)
        if (mapped.source === 'none' || !mapped.validation.ok) {
          throw new OperationError(OperationErrorCodes.INVALID_INPUT, 'Rig does not satisfy the VRM 1.0 humanoid contract', [{path: 'bones', message: 'missing: ' + (mapped.validation.missingRequired.join(', ') || mapped.source)}])
        }
        const next = structuredClone(document)
        next.rig.humanoidSource = mapped.source
        next.rig.humanoid = mapped.humanoid
        next.rig.jointCount = args.bones.length
        return {document: CharacterDocumentSchema.parse(next), humanoid: mapped.humanoid, validation: mapped.validation}
      },
    }),
  ]
}
