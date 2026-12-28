// Read-only kernel operations exposed to MCP and the automation bridge.
// The command schemas come straight from the operation registry so the UI,
// MCP tools, automation and batch jobs share one definition.
import {z} from 'zod'
import {createOperationRegistry, createCoreOperations} from '../kernel/index.js'

const operations = createOperationRegistry()
operations.registerAll(createCoreOperations())

const op = id => operations.require(id)

export const KERNEL_OPERATIONS = Object.freeze({
  humanoit_character_inspect: 'document.inspect',
  humanoit_character_providers: 'providers.list',
  humanoit_character_capabilities: 'character.capabilities',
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
}

export const kernelOperationFor = name => KERNEL_OPERATIONS[name] ?? null
