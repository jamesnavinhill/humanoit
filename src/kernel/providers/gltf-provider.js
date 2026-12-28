// Generic glTF 2.0 / GLB import provider. Inspects any .glb/.gltf container
// without three.js and turns the result into a CharacterDocument draft.
// VRM documents additionally carry the VRM humanoid map from the vrm provider.
import {defineProvider} from './manifest.js'
import {inspectGltf, parseGltfContainer, GltfParseError} from '../standards/gltf.js'
import {parseVrmJson} from '../standards/vrm.js'
import {createCharacterDocument, SCHEMA_ID, DOCUMENT_VERSION, AssetRefSchema} from '../document/schema.js'
import {assetHash} from '../document/canonical.js'
import {lossReport} from '../jobs/manifest.js'

export const gltfManifest = {
  id: 'gltf',
  name: 'glTF 2.0 / GLB import',
  kind: 'body',
  version: '2.0',
  status: 'active',
  source: {project: 'Khronos glTF 2.0 specification', url: 'https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html'},
  licence: 'Apache-2.0',
  access: 'public',
  runtime: 'browser',
  inputs: ['gltf-json', 'glb-bytes'],
  outputs: ['gltf-summary', 'character-document'],
  capabilities: ['import.gltf', 'import.glb', 'body.morphs', 'rig.skin', 'anim.clips', 'deliver.glb'],
  lossNotes: [
    'Only the glTF JSON chunk is read: texture pixels, material graphs and animation curves stay in the source asset.',
    'Morph target names come from mesh.extras.targetNames; meshes without extras receive index-based names.',
  ],
}

const morphLimits = {maxMeshes: 1024, maxMorphTargets: 4096, maxAnimations: 4096}

export function inspectGltfProvider(input) {
  const container = parseGltfContainer(input)
  const summary = {...containerHeader(container), ...inspectGltf(container.json)}
  return {
    summary,
    loss: lossReport({
      operation: 'import.gltf',
      provider: 'gltf',
      dropped: [
        {feature: 'texture pixels', reason: 'The pure container reader inspects metadata only.', severity: 'info'},
        {feature: 'animation curves', reason: 'Clip timing is read from accessor bounds; keyframe data stays in the asset.', severity: 'info'},
      ],
      notes: ['summary counts, morph target names, skin joints and clip names/durations are exact for the inspected container.'],
    }),
  }
}

function containerHeader(container) {
  return {container: container.format, binBytes: container.binLength}
}

// Build a CharacterDocument draft from raw glTF/VRM bytes or parsed JSON.
// The asset itself is recorded by content hash; zero morph weights describe
// the rest state. A VRM maps its humanoid skeleton into rig.humanoid.
export async function importGltfDocument(input, {name, id, access = 'public', licence, now} = {}) {
  const container = parseGltfContainer(input)
  const summary = inspectGltf(container.json)
  const bytes = typeof input === 'string'
    ? new TextEncoder().encode(input)
    : input instanceof Uint8Array ? input
      : ArrayBuffer.isView(input) ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
        : input instanceof ArrayBuffer ? new Uint8Array(input) : new TextEncoder().encode(JSON.stringify(container.json))
  const hash = await assetHash(bytes)
  const vrm = summary.vrm ?? parseVrmJson(container.json)
  const primarySkin = summary.skins[0]
  const morphs = Object.fromEntries(summary.morphTargets.slice(0, morphLimits.maxMorphTargets).map(target => [target, 0]))
  const clips = summary.animations.slice(0, morphLimits.maxAnimations).map((animation, index) => ({
    id: 'clip-' + (index + 1),
    name: animation.name,
    duration: animation.duration ?? undefined,
    source: 'gltf',
  }))
  const document = createCharacterDocument({
    id: id ?? ('import-' + hash.slice(7, 19)),
    name: name ?? (vrm?.meta?.name || 'Imported character'),
    access,
    ...(licence ? {licence} : {}),
    provenance: {generators: [{provider: 'gltf', operation: 'import.gltf', version: '2.0'}], source: container.format},
    identity: {provider: vrm ? 'vrm' : 'gltf', base: 'gltf-import', family: 'realistic'},
    body: {
      provider: 'gltf',
      base: 'gltf-import',
      morphs,
      mesh: {
        asset: hash,
        vertexCount: summary.totals.vertices,
        triangleCount: summary.totals.triangles,
        morphTargets: summary.morphTargets.slice(0, morphLimits.maxMorphTargets),
      },
    },
    expressions: {provider: vrm ? 'vrm' : 'gltf'},
    rig: {
      provider: vrm ? 'vrm' : (primarySkin ? 'gltf' : 'none'),
      skeleton: primarySkin?.name ?? (vrm ? 'vrm-humanoid' : undefined),
      jointCount: primarySkin?.jointCount ?? undefined,
      humanoidSource: vrm?.version === '1.0' ? 'vrm-1.0' : vrm?.version === '0.x' ? 'vrm-0.x' : 'none',
      humanoid: vrm?.humanoid ?? {},
      clips,
    },
    budgets: {
      triangles: summary.totals.triangles,
      vertices: summary.totals.vertices,
      bones: primarySkin?.jointCount,
      morphTargets: summary.counts.morphTargets,
    },
    assets: [AssetRefSchema.parse({
      hash,
      mediaType: container.format === 'glb' ? 'model/gltf-binary' : 'model/gltf+json',
      bytes: bytes.length,
      role: 'source',
      source: {label: container.format === 'glb' ? 'import.glb' : 'import.gltf', provider: 'gltf'},
      access,
      ...(licence ? {licence} : {}),
      provenance: {generator: summary.asset.generator ?? undefined, formatVersion: summary.asset.version},
    })],
    extensions: {
      'gltf-import': {
        container: container.format,
        asset: summary.asset,
        counts: summary.counts,
        totals: summary.totals,
        clips: summary.animations.map(animation => ({name: animation.name, channels: animation.channels, duration: animation.duration, interpolation: animation.interpolation})),
        skins: summary.skins,
        extensionsUsed: summary.extensionsUsed,
      },
    },
  })
  const loss = lossReport({
    operation: 'import.gltf',
    provider: 'gltf',
    dropped: [
      {feature: 'materials and textures', reason: 'The draft document records the asset hash; look work is a separate stage.', severity: 'info'},
    ],
    notes: ['The source container is kept by content hash: ' + hash],
  })
  return {document, summary, loss, hash, schema: SCHEMA_ID, version: DOCUMENT_VERSION, format: container.format}
}

export const gltfProvider = defineProvider(gltfManifest, {
  inspect(input) {
    return inspectGltfProvider(input)
  },
  async importDocument(input, options) {
    return importGltfDocument(input, options)
  },
})

export const GltfProviderError = GltfParseError
