// Read-only kernel operations exposed to MCP and the automation bridge.
// The command schemas come straight from the operation registry so the UI,
// MCP tools, automation and batch jobs share one definition.
import {z} from 'zod'
import {createDefaultOperationRegistry} from '../kernel/index.js'

const operations = createDefaultOperationRegistry()

const op = id => operations.require(id)

export const KERNEL_OPERATIONS = Object.freeze({
  humanoit_character_inspect: 'document.inspect',
  humanoit_character_providers: 'providers.list',
  humanoit_character_capabilities: 'character.capabilities',
  humanoit_character_morphs: 'character.morphs.resolve',
  humanoit_character_rig_humanoid: 'rig.humanoid.map',
  humanoit_character_alive: 'character.alive.frame',
  humanoit_character_delivery_spark: 'character.delivery.spark',
  humanoit_character_delivery_otio: 'character.delivery.otio',
  humanoit_character_utterance_sample: 'character.speech.utterance.sample',
})

function command(name, {description, inputSchema}) {
  const operation = op(KERNEL_OPERATIONS[name])
  if (!operation.readOnly) throw new Error('Kernel automation commands must be read-only: ' + name)
  return {description, inputSchema, outputSchema: operation.output, readOnly: true, handler: 'kernel'}
}

export const kernelCommands = {
  humanoit_character_inspect: command('humanoit_character_inspect', {
    description: 'Inspect the active character through the Character Kernel: canonical document id, providers, counts, capabilities and SHA-256 hash. Read-only.',
    inputSchema: z.strictObject({}),
  }),
  humanoit_character_providers: command('humanoit_character_providers', {
    description: 'List Character Kernel providers (manifests only), optionally filtered by kind, capability or status. Read-only.',
    inputSchema: op('providers.list').input,
  }),
  humanoit_character_capabilities: command('humanoit_character_capabilities', {
    description: 'Report the active character capabilities and which providers offer or implement them. Read-only.',
    inputSchema: z.strictObject({}),
  }),
  humanoit_character_morphs: command('humanoit_character_morphs', {
    description: 'Resolve the active character to flat morph-target weights (GNM body proportions, face shape, expression preset/ARKit/tongue/visemes and optional alive blink at a time). Read-only.',
    inputSchema: z.strictObject({
      variant: z.enum(['gnm-body', 'gnm-head']).optional(),
      aliveTime: z.number().finite().nonnegative().optional(),
    }),
  }),
  humanoit_character_rig_humanoid: command('humanoit_character_rig_humanoid', {
    description: 'Return or validate the VRM 1.0 humanoid bone map for the active character skeleton (uses the live figure joints when available). Read-only.',
    inputSchema: z.strictObject({bones: z.array(z.string().max(120)).max(2048).optional()}),
  }),
  humanoit_character_alive: command('humanoit_character_alive', {
    description: 'Sample the deterministic alive layers (breathing, blink, micro-sway) of the active character at a time in seconds. Read-only.',
    inputSchema: z.strictObject({time: z.number().finite().nonnegative()}),
  }),
  humanoit_character_delivery_spark: command('humanoit_character_delivery_spark', {
    description: 'Build the Spark contract manifest (30 fps LINEAR in-place) from the active character clip library. Read-only.',
    inputSchema: z.strictObject({}),
  }),
  humanoit_character_delivery_otio: command('humanoit_character_delivery_otio', {
    description: 'Build an OpenTimelineIO timeline from the active character clips and speech utterances. Read-only.',
    inputSchema: z.strictObject({fps: z.number().int().min(1).max(240).optional()}),
  }),
  humanoit_character_utterance_sample: command('humanoit_character_utterance_sample', {
    description: 'Sample the viseme weights of a human.utterance/1 asset at a time. Read-only.',
    inputSchema: op('character.speech.utterance.sample').input,
  }),
}

export const kernelOperationFor = name => KERNEL_OPERATIONS[name] ?? null
