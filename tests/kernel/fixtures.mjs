// Synthetic, runtime-built fixtures for kernel tests. No binary files are
// committed: GLB containers are packed in memory from JSON.
const encoder = new TextEncoder()

export function packGlb(json, bin) {
  let jsonBytes = encoder.encode(JSON.stringify(json))
  const jsonPad = (4 - (jsonBytes.length % 4)) % 4
  if (jsonPad) {
    const next = new Uint8Array(jsonBytes.length + jsonPad)
    next.set(jsonBytes)
    next.fill(0x20, jsonBytes.length)
    jsonBytes = next
  }
  let binBytes = bin ? new Uint8Array(bin) : new Uint8Array(0)
  if (binBytes.length % 4) {
    const next = new Uint8Array(binBytes.length + (4 - (binBytes.length % 4)))
    next.set(binBytes)
    binBytes = next
  }
  const hasBin = binBytes.length > 0
  const total = 12 + 8 + jsonBytes.length + (hasBin ? 8 + binBytes.length : 0)
  const out = new Uint8Array(total)
  const view = new DataView(out.buffer)
  view.setUint32(0, 0x46546c67, true)
  view.setUint32(4, 2, true)
  view.setUint32(8, total, true)
  view.setUint32(12, jsonBytes.length, true)
  view.setUint32(16, 0x4e4f534a, true)
  out.set(jsonBytes, 20)
  let offset = 20 + jsonBytes.length
  if (hasBin) {
    view.setUint32(offset, binBytes.length, true)
    view.setUint32(offset + 4, 0x004e4942, true)
    out.set(binBytes, offset + 8)
  }
  return out
}

export const SYNTHETIC_BONES = [
  ['hips', 'Hips'], ['spine', 'Spine'], ['head', 'Head'],
  ['leftUpperLeg', 'LeftUpperLeg'], ['leftLowerLeg', 'LeftLowerLeg'], ['leftFoot', 'LeftFoot'],
  ['rightUpperLeg', 'RightUpperLeg'], ['rightLowerLeg', 'RightLowerLeg'], ['rightFoot', 'RightFoot'],
  ['leftUpperArm', 'LeftUpperArm'], ['leftLowerArm', 'LeftLowerArm'], ['leftHand', 'LeftHand'],
  ['rightUpperArm', 'RightUpperArm'], ['rightLowerArm', 'RightLowerArm'], ['rightHand', 'RightHand'],
]

export function makeGltfJson({morphNames = ['Smile', 'Blink'], animationName = 'Idle', animationDuration = 2, vrm = null, bones = SYNTHETIC_BONES} = {}) {
  const json = {
    asset: {version: '2.0', generator: 'kernel-test'},
    scene: 0,
    scenes: [{nodes: [0]}],
    nodes: bones.map(([, name]) => ({name})),
    meshes: [{
      name: 'Body',
      primitives: [{attributes: {POSITION: 0}, indices: 1, targets: morphNames.map(() => ({POSITION: 0}))}],
      extras: {targetNames: [...morphNames]},
      weights: morphNames.map(() => 0),
    }],
    accessors: [
      {componentType: 5126, count: 120, type: 'VEC3', min: [0, 0, 0], max: [1, 2, 1]},
      {componentType: 5123, count: 180, type: 'SCALAR'},
      {componentType: 5126, count: 2, type: 'SCALAR', min: [0], max: [animationDuration]},
    ],
    materials: [{name: 'Skin'}],
    textures: [],
    images: [],
    skins: [{name: 'TestRig', joints: bones.map((_, index) => index)}],
    animations: [{
      name: animationName,
      channels: [{sampler: 0, target: {node: 0, path: 'rotation'}}],
      samplers: [{input: 2, output: 0, interpolation: 'LINEAR'}],
    }],
  }
  if (vrm === '1.0') {
    json.extensionsUsed = ['VRMC_vrm', 'VRMC_springBone']
    json.extensions = {
      VRMC_vrm: {
        specVersion: '1.0',
        meta: {
          name: 'Test VRM One', version: '1.0', authors: ['Kernel Test'],
          licenseUrl: 'https://example.org/licence', commercialUsage: 'personalNonProfit',
          creditNotation: 'required', allowRedistribution: 'prohibited', modification: 'prohibited',
        },
        humanoid: {humanBones: Object.fromEntries(bones.map(([bone], index) => [bone, {node: index}]))},
        expressions: {
          preset: {happy: {morphTargetBinds: []}, aa: {morphTargetBinds: []}, blink: {morphTargetBinds: []}},
          custom: {smirk: {morphTargetBinds: []}},
        },
        lookAt: {type: 'bone'},
      },
      VRMC_springBone: {specVersion: '1.0', joints: []},
    }
  } else if (vrm === '0.x') {
    json.extensionsUsed = ['VRM']
    json.extensions = {
      VRM: {
        exporterVersion: '0.0', specVersion: '0.0',
        meta: {title: 'Test VRM Zero', author: 'Kernel Test', licenseName: 'CC0', commercialUssageName: 'Allow', allowedUserName: 'Everyone'},
        humanoid: {humanBones: bones.map(([bone], index) => ({bone, node: index}))},
        blendShapeMaster: {
          blendShapeGroups: [
            {name: 'Joy', presetName: 'joy'},
            {name: 'A', presetName: 'a'},
            {name: 'Smirk', presetName: 'unknown'},
          ],
        },
        secondaryAnimation: {boneGroups: [], colliderGroups: []},
      },
    }
  }
  return json
}

export function legacyGlbState() {
  return {
    version: 3, engine: 'glb', preset: 'neutral', name: 'Liminara 01',
    pose: 'relaxed', angles: {}, translations: {},
    look: {skin: '#e4b7a6', top: '#292936', shorts: '#22232e', shade: 'studio', hair: 'none', hairColor: '#302328'},
    glb: {
      version: 3, character: 'liminara',
      morphs: {Body_height: 0.2, Face_smile: 1},
      body: {dials: {}, volume: {}, sculpt: {}, blend: 1, apply: true},
      face: {
        gaze: {yaw: 4, pitch: -2}, expressionChip: 'Happy', shape: {}, sculpt: {},
        transform: {yaw: 0, pitch: 0, roll: 0, shiftX: 0, shiftY: 0},
        features: {teethWhiten: 0.2, lipTint: 0.5, lipColor: '#b64f5b'},
      },
      hair: {on: true, parts: {}, lashes: true, brows: true, color: '#ffffff', browColor: '#000000', gloss: 1},
      clothing: {on: true, garments: {}, colors: {}},
      motion: {clip: 'Idle', playing: false, speed: 1, loop: true, time: 0, customClips: [{id: 'wave', name: 'Wave', duration: 2.4, fps: 30, loop: false, inPlace: true}]},
      dynamics: {hairSway: 0.25, clothSway: 0.1},
      voice: {on: true, volume: 1, offset: 0, loop: false},
    },
    voice: {on: true},
  }
}

export function legacyEpicState() {
  return {
    version: 3, engine: 'epic', preset: 'neutral', name: 'Epic Test',
    targets: {0: 0.2, 1: -0.1, 7: 0.5}, prior: null,
    detail: {proportions: {height: 1.74, shoulder: 0.12}},
    layers: [], parametric: false, bodyDelta: 1, pose: 'study', amount: 100, correctives: true,
    angles: {head: 5, neck_01: -2}, translations: {root: [0, 0.01, 0]}, poseOffsets: null,
    reference: true, ranges: {}, custom: false, clean: false, head: {},
    digits: {left: {}, right: {}}, measurements: {height: 1740},
    attachments: {body: {id: 'abc'}},
    look: {skin: '#c89173', top: '#656477', shade: 'studio', hair: 'crop', hairColor: '#4f392c'},
    wardrobe: {items: [{id: 'jacket-1', name: 'Jacket', regions: {whole: {material: {color: '#332211'}}}}]},
  }
}

export function legacyGenesisState() {
  return {
    version: 3, engine: 'genesis', preset: 'river', name: 'River 01',
    pose: 'relaxed', angles: {}, translations: {},
    look: {skin: '#e4b7a6', shade: 'studio'},
    genesis: {dialect: 'g9', morphs: {Height: 0.4}},
  }
}

export function legacyDazState() {
  return {
    version: 3, engine: 'daz', preset: 'kat', name: 'Kat 01',
    pose: 'relaxed', angles: {}, translations: {},
    look: {skin: '#e4b7a6', shade: 'clay'},
    daz: {figure: 'kat', morphs: {}},
  }
}

export function legacyMomentumState() {
  return {
    version: 3, engine: 'momentum', preset: 'neutral', name: 'Momentum 01',
    targets: {7: 0.1}, pose: 'relaxed', angles: {7: 3}, translations: {},
    look: {skin: '#c89173', shade: 'clay'},
    dynamics: {hair: 0.5},
  }
}

export const legacyStates = {
  glb: legacyGlbState,
  epic: legacyEpicState,
  genesis: legacyGenesisState,
  daz: legacyDazState,
  momentum: legacyMomentumState,
}
