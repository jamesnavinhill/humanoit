export * from './errors.js'
export * from './registry.js'
export * from './core.js'
export * from './character.js'
export * from './delivery.js'
export * from './animation.js'
import {createOperationRegistry} from './registry.js'
import {createCoreOperations} from './core.js'
import {createCharacterOperations} from './character.js'
import {createDeliveryOperations} from './delivery.js'
import {createAnimationOperations} from './animation.js'

// One default operation set shared by UI, MCP/automation and headless jobs.
export function createDefaultOperationRegistry(options) {
  const registry = createOperationRegistry(options)
  registry.registerAll(createCoreOperations())
  registry.registerAll(createCharacterOperations())
  registry.registerAll(createDeliveryOperations())
  registry.registerAll(createAnimationOperations())
  return registry
}
