// Editor-side runner for kernel operations exposed over MCP/automation.
// The active editor state is projected to a CharacterDocument by the legacy
// dual-run adapter; the operation registry validates input and output.
import {createOperationRegistry, createCoreOperations, defaultProviderRegistry} from '../kernel/index.js'
import {fromLegacyProject, migrateLegacyProject} from '../legacy/index.js'
import {CommandError} from './errors.js'
import {kernelOperationFor} from './kernel-protocol.js'

const operations = createOperationRegistry()
operations.registerAll(createCoreOperations())

export async function run(ctx, name, data) {
  const id = kernelOperationFor(name)
  if (!id) throw new CommandError('Unknown editor tool.')
  const context = {providers: defaultProviderRegistry(), legacy: {fromLegacyProject, migrateLegacyProject}}
  try {
    if (id === 'providers.list') return await operations.call(id, data ?? {}, context)
    const document = fromLegacyProject(ctx.s)
    return await operations.call(id, {document}, context)
  } catch (error) {
    throw new CommandError(String(error?.message ?? 'Could not run this editor command.').slice(0, 180))
  }
}
