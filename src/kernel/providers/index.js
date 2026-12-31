// Default provider registry: active implementations plus the U1 winner and
// fallback manifests. Calling createDefaultProviderRegistry() returns a fresh
// registry so tests and callers can add or remove providers freely.
import {createProviderRegistry} from './registry.js'
import {gltfProvider} from './gltf-provider.js'
import {vrmProvider} from './vrm-provider.js'
import {lookProvider} from './look-provider.js'
import {gnmProvider} from './gnm-provider.js'
import {mhrProvider} from './mhr-provider.js'
import {aliveProvider} from './alive-provider.js'
import {catalogProviders} from './catalog.js'

export * from './manifest.js'
export * from './registry.js'
export * from './gltf-provider.js'
export * from './vrm-provider.js'
export * from './look-provider.js'
export * from './gnm-provider.js'
export * from './mhr-provider.js'
export * from './alive-provider.js'
export * from './catalog.js'

export function createDefaultProviderRegistry() {
  return createProviderRegistry([gltfProvider, vrmProvider, lookProvider, gnmProvider, mhrProvider, aliveProvider, ...catalogProviders])
}

let shared = null
export function defaultProviderRegistry() {
  if (!shared) shared = createDefaultProviderRegistry()
  return shared
}
