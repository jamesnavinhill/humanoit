// Delivery profile descriptors shared by UI, AI tools and reports. The
// actual exporters land with their providers (GLB/VRM in U3+, USD/FBX/BVH/
// OTIO/Spark in U6); these profiles declare what each delivery promises.
export const DELIVERY_PROFILES = Object.freeze([
  {
    id: 'glb', name: 'glTF 2.0 binary', extension: '.glb', mediaType: 'model/gltf-binary',
    standard: 'Khronos glTF 2.0', provider: 'gltf',
    capabilities: ['meshes', 'materials', 'morph-targets', 'skins', 'animations'],
    lossNotes: ['Morph target names are limited to glTF accessor targets; look presets that need post effects are baked or dropped.'],
  },
  {
    id: 'vrm', name: 'VRM 1.0 avatar', extension: '.vrm', mediaType: 'model/gltf-binary',
    standard: 'VRM 1.0 (VRMC_vrm)', provider: 'vrm-humanoid',
    capabilities: ['humanoid', 'expressions', 'look-at', 'spring-bones', 'mtoon-materials'],
    lossNotes: ['Only VRM humanoid bones and expression presets transfer; custom rigs are mapped with a loss report.'],
  },
  {
    id: 'usd', name: 'USD / UsdSkel + MaterialX', extension: '.usdc', mediaType: 'model/vnd.usd',
    standard: 'USD 24+ / UsdSkel / MaterialX / OpenPBR', provider: 'blender-usd',
    capabilities: ['usdskel', 'blendshapes', 'materialx', 'openpbr'],
    lossNotes: ['Baked through Blender 5.2 LTS; procedural studio shading is converted to MaterialX and simplified.'],
  },
  {
    id: 'otio', name: 'OpenTimelineIO editorial', extension: '.otio', mediaType: 'application/json',
    standard: 'OpenTimelineIO', provider: 'otio',
    capabilities: ['tracks', 'clips', 'markers'],
    lossNotes: ['Editorial timing only; rig and mesh data stay in character deliveries.'],
  },
  {
    id: 'fbx', name: 'Autodesk FBX', extension: '.fbx', mediaType: 'application/octet-stream',
    standard: 'FBX 7.4 binary', provider: 'blender-fbx',
    capabilities: ['meshes', 'skeletons', 'animation'],
    lossNotes: ['Morph target and material naming follow the target engine convention.'],
  },
  {
    id: 'bvh', name: 'Biovision Hierarchy motion', extension: '.bvh', mediaType: 'text/plain',
    standard: 'BVH', provider: 'blender-bvh',
    capabilities: ['skeleton-animation'],
    lossNotes: ['Skeleton-only motion; mesh, morphs and materials are not included.'],
  },
  {
    id: 'spark', name: 'Spark animation clips', extension: '.glb', mediaType: 'model/gltf-binary',
    standard: 'Spark contract (30 fps LINEAR in-place)', provider: 'three-mixer',
    capabilities: ['in-place-clips', 'loop-flag', 'ground-flag', 'contacts', 'events'],
    lossNotes: ['Clips are resampled to 30 fps LINEAR and must be in-place.'],
  },
])

export function deliveryProfile(id) {
  const profile = DELIVERY_PROFILES.find(item => item.id === id)
  if (!profile) throw new Error('Unknown delivery profile: ' + id)
  return profile
}

export function deliveryProfileIds() {
  return DELIVERY_PROFILES.map(profile => profile.id)
}
