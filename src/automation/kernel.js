// Editor-side runner for kernel operations exposed over MCP/automation.
// The active editor state is projected to a CharacterDocument by the legacy
// dual-run adapter; the operation registry validates input and output.
import {createDefaultOperationRegistry, defaultProviderRegistry} from '../kernel/index.js'
import {fromLegacyProject, migrateLegacyProject} from '../legacy/index.js'
import {CommandError} from './errors.js'
import {kernelOperationFor} from './kernel-protocol.js'

const operations = createDefaultOperationRegistry()

export async function run(ctx, name, data) {
  const id = kernelOperationFor(name)
  if (!id) throw new CommandError('Unknown editor tool.')
  const context = {providers: defaultProviderRegistry(), legacy: {fromLegacyProject, migrateLegacyProject}}
  try {
    if (id === 'providers.list') return await operations.call(id, data ?? {}, context)
    const op = operations.require(id)
    const takesDocument = !!op.input.shape?.document
    const document = takesDocument ? fromLegacyProject(ctx.s) : null
    const figure = ctx.stage?.figure
    if (document && figure?.morphNames?.length && !document.body.mesh?.morphTargets?.length) {
      document.body.mesh = {...(document.body.mesh ?? {}), morphTargets: figure.morphNames}
    }
    const input = takesDocument ? {...(data ?? {}), document} : {...(data ?? {})}
    if (id === 'rig.humanoid.map' && !input.bones?.length) {
      const joints = figure?.jointNames ?? []
      if (joints.length) input.bones = [...joints]
    }
    return await operations.call(id, input, context)
  } catch (error) {
    throw new CommandError(String(error?.message ?? 'Could not run this editor command.').slice(0, 180))
  }
}
