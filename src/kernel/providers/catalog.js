// Static manifests for the U1 winners and fallbacks. Entries with
// status 'planned' or 'fallback' document what the registry will offer; they
// only become callable once an implementation is registered in their phase.
import {defineProvider} from './manifest.js'

const planned = (manifest) => defineProvider(manifest)

export const catalogProviders = Object.freeze([
  // Body, head, face and expressions (gnm-v4 is active in gnm-provider.js)
  planned({
    id: 'anny', name: 'Anny parametric body', kind: 'body', version: '1.0',
    status: 'fallback', source: {project: 'Anny (Apache-2.0)'},
    licence: 'Apache-2.0', access: 'public', runtime: 'browser',
    inputs: ['phenotype-axes'], outputs: ['mesh', 'rig'],
    capabilities: ['body.morphs', 'rig.humanoid'],
    lossNotes: ['Fallback only if GNM reference parity fails in U3.'],
  }),
  // Photo-fit
  planned({
    id: 'gnm-studio', name: 'GNM-Studio remote photo-fit (cpuai/GNM-Studio)', kind: 'face', version: '1.30.0',
    status: 'active', source: {project: 'cpuai/GNM-Studio (GNM v4, Apache-2.0)', url: 'https://cpuai-gnm-studio.hf.space/gradio_api/mcp/'},
    licence: 'Apache-2.0', access: 'public', runtime: 'offline',
    inputs: ['portrait-image', 'photos', 'video'], outputs: ['fitted-head-glb', 'gnm-params', 'openxr-blendshapes'],
    capabilities: ['face.photofit', 'face.landmarks', 'face.blendshapes.openxr'],
    lossNotes: ['Remote hosted fit; identity[0:170] maps to GNM_Identity_head_* morphs, the rest is baked into the fitted mesh (see character.fit.record representable report).'],
  }),
  // Hair
  planned({
    id: 'mesh-2-hair', name: 'mesh-2-hair groom provider', kind: 'hair', version: '1.0',
    status: 'active', source: {project: 'mesh-2-hair (MIT)'},
    licence: 'MIT', access: 'public', runtime: 'browser',
    inputs: ['watertight-head-mesh', 'guide-strokes'], outputs: ['groom', 'zones', 'lod'],
    capabilities: ['hair.groom', 'hair.brushes', 'hair.zones', 'hair.physics', 'hair.lod', 'hair.export'],
    lossNotes: ['Headless run proven via scripts/qa/mesh2hair-run.mjs (browser): 25,025 strands on the chroma-keyed Tripo example, .abc/.json/.obj/.glb exports. Requires a chroma-keyed textured input; untextured heads fall back to whole-surface segmentation. Physics/LOD live in the plugin studio-engine (WebGPU), not exercised headlessly.'],
  }),
  planned({
    id: 'humanoit-hair-studio', name: 'Humanoit Hair Studio', kind: 'hair', version: '1.0',
    status: 'planned', source: {project: 'Humanoit Hair Studio (MIT)'},
    licence: 'MIT', access: 'public', runtime: 'browser',
    inputs: ['groom', 'strokes'], outputs: ['groom', 'curves', 'alembic'],
    capabilities: ['hair.groom', 'hair.brushes', 'hair.locks', 'hair.dye', 'hair.physics', 'hair.lighting', 'hair.export.alembic'],
    lossNotes: ['Existing Incumbent features are absorbed in U4.'],
  }),
  // Cloth
  planned({
    id: 'humanoit-clothing-atelier', name: 'Humanoit Clothing Atelier + Companion solver', kind: 'cloth', version: '1.0',
    status: 'active', source: {project: 'Humanoit Clothing Atelier (MIT)'},
    licence: 'MIT', access: 'public', runtime: 'hybrid',
    inputs: ['pattern', 'fabric', 'body'], outputs: ['garment', 'drape-cache'],
    capabilities: ['cloth.pattern', 'cloth.sewing', 'cloth.sim', 'cloth.fit', 'cloth.fabric', 'cloth.accessories', 'cloth.import'],
    lossNotes: ['Proven end-to-end by scripts/qa/apparel-proof.mjs (NeDO CUDA bake, motion front/left decoded). The hero nocloth fixture has no sewn garment yet; the proof garment is a synthetic apron in an isolated editor.'],
  }),
  planned({
    id: 'fashioncraft', name: 'Fashioncraft offline cloth worker', kind: 'cloth', version: '0.2.9',
    status: 'fallback', source: {project: 'Fashioncraft (MIT) 92852a2'},
    licence: 'MIT', access: 'public', runtime: 'offline',
    inputs: ['dxf-aama', 'dxf-astm'], outputs: ['garment', 'glb', 'usd'],
    capabilities: ['cloth.pattern', 'cloth.sewing', 'cloth.sim', 'cloth.fit', 'cloth.export'],
    lossNotes: ['Offline alpha worker; web path is the Atelier provider.'],
  }),
  // Rig
  planned({
    id: 'make-it-animatable', name: 'Make-It-Animatable humanoid auto-rig', kind: 'rig', version: '1.0',
    status: 'planned', source: {project: 'Make-It-Animatable (MIT, Zhiyang Guo)'},
    licence: 'MIT', access: 'public', runtime: 'offline',
    inputs: ['humanoid-mesh'], outputs: ['skeleton', 'skin-weights'],
    capabilities: ['rig.autorig.humanoid', 'rig.weights'],
    lossNotes: ['Runs offline through a job worker in U3/U5.'],
  }),
  planned({
    id: 'unirig', name: 'UniRig arbitrary-mesh auto-rig', kind: 'rig', version: '1.0', 
    status: 'planned', source: {project: 'UniRig (MIT) 6793c66'},
    licence: 'MIT', access: 'public', runtime: 'offline',
    inputs: ['mesh'], outputs: ['skeleton', 'skin-weights'],
    capabilities: ['rig.autorig.arbitrary', 'rig.weights'],
    lossNotes: ['Runs offline through a job worker in U3/U5.'],
  }),
  // Animation
  planned({
    id: 'three-mixer', name: 'three AnimationMixer + glTF/VRMA clips', kind: 'animation', version: '0.181.2',
    status: 'planned', source: {project: 'three.js AnimationMixer (MIT)', commit: '0.181.2'},
    licence: 'MIT', access: 'public', runtime: 'browser',
    inputs: ['gltf-clips', 'vrma'], outputs: ['playback', 'clip-library'],
    capabilities: ['anim.clips', 'anim.retarget', 'anim.layers', 'anim.contacts', 'deliver.spark'],
    lossNotes: ['Runtime playback lives in the renderer adapter from U5.'],
  }),
  planned({
    id: 'kimodo', name: 'Kimodo motion generator', kind: 'animation', version: '1.0',
    status: 'planned', source: {project: 'Kimodo (Apache-2.0, NVIDIA)'},
    licence: 'Apache-2.0', access: 'public', runtime: 'offline',
    inputs: ['text-prompt', 'constraints'], outputs: ['motion'],
    capabilities: ['anim.generate'],
    lossNotes: ['Runs offline through a job worker in U5.'],
  }),
  planned({
    id: 'motionbricks', name: 'MotionBricks motion generator', kind: 'animation', version: '1.0',
    status: 'fallback', source: {project: 'MotionBricks (NVIDIA dual licence - terms review before public outputs)'},
    licence: 'NVIDIA dual-licence (review)', access: 'local-only', runtime: 'offline',
    inputs: ['poses', 'targets'], outputs: ['motion'],
    capabilities: ['anim.generate'],
    lossNotes: ['Fallback pending licence terms review.'],
  }),
  // Speech
  planned({
    id: 'kokoro-onnx', name: 'Kokoro-ONNX speech synthesis', kind: 'speech', version: '1.0',
    status: 'planned', source: {project: 'kokoro-onnx 7b80126 (MIT wrapper) + Kokoro 82M (Apache-2.0)'},
    licence: 'MIT + Apache-2.0', access: 'public', runtime: 'offline',
    inputs: ['text', 'voice'], outputs: ['audio-wav'],
    capabilities: ['speech.tts', 'speech.voices', 'speech.languages'],
    lossNotes: ['Executed locally in U5 with downloaded ONNX weights.'],
  }),
  planned({
    id: 'sherpa-onnx', name: 'sherpa-onnx TTS/ASR/alignment', kind: 'speech', version: '1.0',
    status: 'fallback', source: {project: 'sherpa-onnx db4e07d (Apache-2.0)'},
    licence: 'Apache-2.0', access: 'public', runtime: 'offline',
    inputs: ['text', 'audio'], outputs: ['audio-wav', 'transcript', 'alignment'],
    capabilities: ['speech.tts', 'speech.asr', 'speech.align', 'speech.vad'],
    lossNotes: ['Fallback TTS plus ASR/alignment provider.'],
  }),
  planned({
    id: 'openfacefx', name: 'OpenFaceFX viseme aligner', kind: 'speech', version: '0.24.0',
    status: 'planned', source: {project: 'OpenFaceFX 7333dc2 (MIT)'},
    licence: 'MIT', access: 'public', runtime: 'offline',
    inputs: ['text', 'audio-wav'], outputs: ['viseme-track (oculus15, 60 fps)'],
    capabilities: ['speech.align', 'speech.visemes'],
    lossNotes: ['Deterministic text + audio to Oculus 15 visemes; no ML.'],
  }),
  planned({
    id: 'headaudio', name: 'HeadAudio realtime lipsync', kind: 'speech', version: '1.1.0',
    status: 'fallback', source: {project: 'HeadAudio fda35c9 (MIT)'},
    licence: 'MIT', access: 'public', runtime: 'browser',
    inputs: ['audio-stream'], outputs: ['viseme-weights (oculus15)'],
    capabilities: ['speech.realtime', 'speech.visemes'],
    lossNotes: ['Realtime fallback driven by audio without transcript.'],
  }),
  // Deliver (planned profiles)
  planned({
    id: 'usd-delivery', name: 'USD / UsdSkel + MaterialX delivery', kind: 'deliver', version: '1.0',
    status: 'planned', source: {project: 'Blender 5.2 LTS + OpenUSD + MaterialX/OpenPBR'},
    licence: 'Apache-2.0 / MIT', access: 'public', runtime: 'offline',
    inputs: ['character-document'], outputs: ['usd', 'usdz'],
    capabilities: ['deliver.usd', 'deliver.usdz', 'deliver.materialx'],
    lossNotes: ['Baked through Blender 5.2 LTS in U6.'],
  }),
])

export function createCatalogRegistry(registry) {
  registry.registerAll(catalogProviders)
  return registry
}
