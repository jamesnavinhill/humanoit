export * from './errors.js'
export * from './registry.js'
export * from './core.js'
export * from './character.js'
export * from './delivery.js'
import {createOperationRegistry} from './registry.js'
import {createCoreOperations} from './core.js'
import {createCharacterOperations} from './character.js'
import {createDeliveryOperations} from './delivery.js'

// One default operation set shared by UI, MCP/automation and headless jobs.
export function createDefaultOperationRegistry(options) {
  const registry = createOperationRegistry(options)
  registry.registerAll(createCoreOperations())
  registry.registerAll(createCharacterOperations())
  registry.registerAll(createDeliveryOperations())
  return registry
}
