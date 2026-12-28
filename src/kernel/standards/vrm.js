// VRM 1.0 / VRM 0.x vocabulary and pure JSON metadata parsing.
// Bone and expression names mirror three-vrm 3.6.1 (MIT) TypeScript types.
export const VRM1_HUMANOID_BONES = Object.freeze([
  'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
  'leftEye', 'rightEye', 'jaw',
  'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'leftToes',
  'rightUpperLeg', 'rightLowerLeg', 'rightFoot', 'rightToes',
  'leftShoulder', 'leftUpperArm', 'leftLowerArm', 'leftHand',
  'rightShoulder', 'rightUpperArm', 'rightLowerArm', 'rightHand',
  'leftThumbMetacarpal', 'leftThumbProximal', 'leftThumbDistal',
  'leftIndexProximal', 'leftIndexIntermediate', 'leftIndexDistal',
  'leftMiddleProximal', 'leftMiddleIntermediate', 'leftMiddleDistal',
  'leftRingProximal', 'leftRingIntermediate', 'leftRingDistal',
  'leftLittleProximal', 'leftLittleIntermediate', 'leftLittleDistal',
  'rightThumbMetacarpal', 'rightThumbProximal', 'rightThumbDistal',
  'rightIndexProximal', 'rightIndexIntermediate', 'rightIndexDistal',
  'rightMiddleProximal', 'rightMiddleIntermediate', 'rightMiddleDistal',
  'rightRingProximal', 'rightRingIntermediate', 'rightRingDistal',
  'rightLittleProximal', 'rightLittleIntermediate', 'rightLittleDistal',
])

export const VRM0_HUMANOID_BONES = Object.freeze([
  'chest', 'head', 'hips', 'jaw', 'leftEye', 'leftFoot', 'leftHand',
  'leftIndexDistal', 'leftIndexIntermediate', 'leftIndexProximal',
  'leftLittleDistal', 'leftLittleIntermediate', 'leftLittleProximal',
  'leftLowerArm', 'leftLowerLeg',
  'leftMiddleDistal', 'leftMiddleIntermediate', 'leftMiddleProximal',
  'leftRingDistal', 'leftRingIntermediate', 'leftRingProximal',
  'leftShoulder', 'leftThumbDistal', 'leftThumbIntermediate', 'leftThumbProximal',
  'leftToes', 'leftUpperArm', 'leftUpperLeg', 'neck', 'rightEye', 'rightFoot', 'rightHand',
  'rightIndexDistal', 'rightIndexIntermediate', 'rightIndexProximal',
  'rightLittleDistal', 'rightLittleIntermediate', 'rightLittleProximal',
  'rightLowerArm', 'rightLowerLeg',
  'rightMiddleDistal', 'rightMiddleIntermediate', 'rightMiddleProximal',
  'rightRingDistal', 'rightRingIntermediate', 'rightRingProximal',
  'rightShoulder', 'rightThumbDistal', 'rightThumbIntermediate', 'rightThumbProximal',
  'rightToes', 'rightUpperArm', 'rightUpperLeg', 'spine', 'upperChest',
])

// VRM 0.x thumb Proximal/Intermediate/Distal become VRM 1.0
// Metacarpal/Proximal/Distal; every other bone keeps its name.
export const VRM0_TO_VRM1 = Object.freeze({
  ...Object.fromEntries(VRM1_HUMANOID_BONES.filter(name => !/Thumb/.test(name)).map(name => [name, name])),
  leftThumbProximal: 'leftThumbMetacarpal', leftThumbIntermediate: 'leftThumbProximal', leftThumbDistal: 'leftThumbDistal',
  rightThumbProximal: 'rightThumbMetacarpal', rightThumbIntermediate: 'rightThumbProximal', rightThumbDistal: 'rightThumbDistal',
})

export const VRM_REQUIRED_BONES = Object.freeze([
  'hips', 'spine', 'head',
  'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot',
  'leftUpperArm', 'leftLowerArm', 'leftHand', 'rightUpperArm', 'rightLowerArm', 'rightHand',
])

export const VRM_EXPRESSION_PRESETS = Object.freeze([
  'aa', 'ih', 'ou', 'ee', 'oh', 'blink', 'happy', 'angry', 'sad', 'relaxed',
  'lookUp', 'surprised', 'lookDown', 'lookLeft', 'lookRight', 'blinkLeft', 'blinkRight', 'neutral',
])
export const VRM_VISEME_PRESETS = Object.freeze(['aa', 'ih', 'ou', 'ee', 'oh'])
export const VRM_STANDARD_EXPRESSIONS = Object.freeze(VRM_EXPRESSION_PRESETS.filter(name => !VRM_VISEME_PRESETS.includes(name)))

export const VRM0_EXPRESSION_TO_VRM1 = Object.freeze({
  a: 'aa', i: 'ih', u: 'ou', e: 'ee', o: 'oh',
  blink: 'blink', joy: 'happy', angry: 'angry', sorrow: 'sad', fun: 'relaxed',
  blink_l: 'blinkLeft', blink_r: 'blinkRight',
})

const VRM1_SET = new Set(VRM1_HUMANOID_BONES)
const array = value => Array.isArray(value) ? value : []

export function vrmVersionOf(json) {
  const extensions = json?.extensions
  if (extensions && typeof extensions === 'object') {
    if (extensions.VRMC_vrm && typeof extensions.VRMC_vrm === 'object') return '1.0'
    if (extensions.VRM && typeof extensions.VRM === 'object') return '0.x'
  }
  return null
}

export function nodeName(json, index) {
  if (!Number.isInteger(index) || index < 0) return null
  const node = json?.nodes?.[index]
  return typeof node?.name === 'string' && node.name ? node.name : null
}

export function mapHumanoidV0ToV1(bones) {
  const out = {}
  for (const [bone, node] of Object.entries(bones ?? {})) {
    const target = VRM0_TO_VRM1[bone]
    if (target) out[target] = node
  }
  return out
}

export function validateVrmHumanoid(humanoid) {
  const present = Object.keys(humanoid ?? {}).filter(name => humanoid[name])
  const missingRequired = VRM_REQUIRED_BONES.filter(name => !humanoid?.[name])
  const unknown = present.filter(name => !VRM1_SET.has(name))
  return {ok: missingRequired.length === 0 && unknown.length === 0, presentCount: present.length, missingRequired, unknown}
}

function cleanObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
}

function parseV1(json, vrm) {
  const humanoidRaw = {}
  const humanoid = {}
  const humanBones = cleanObject(vrm.humanoid?.humanBones)
  for (const [bone, entry] of Object.entries(humanBones)) {
    const index = entry && Number.isInteger(entry.node) ? entry.node : null
    const name = nodeName(json, index) ?? (typeof entry?.node === 'string' ? entry.node : null)
    humanoidRaw[bone] = {node: typeof entry?.node === 'string' ? null : index, nodeName: name}
    if (VRM1_SET.has(bone) && name) humanoid[bone] = name
  }
  const meta = cleanObject(vrm.meta)
  const preset = Object.keys(cleanObject(vrm.expressions?.preset))
  const custom = Object.keys(cleanObject(vrm.expressions?.custom))
  return {
    version: '1.0',
    meta: {
      name: typeof meta.name === 'string' ? meta.name : null,
      version: typeof meta.version === 'string' ? meta.version : null,
      authors: array(meta.authors).filter(author => typeof author === 'string'),
      licence: typeof meta.licenseUrl === 'string' ? {url: meta.licenseUrl} : null,
      commercialUsage: typeof meta.commercialUsage === 'string' ? meta.commercialUsage : null,
      creditNotation: typeof meta.creditNotation === 'string' ? meta.creditNotation : null,
      allowRedistribution: typeof meta.allowRedistribution === 'string' ? meta.allowRedistribution : null,
      modification: typeof meta.modification === 'string' ? meta.modification : null,
      avatarPermission: typeof meta.avatarPermission === 'string' ? meta.avatarPermission : null,
    },
    humanoid,
    humanoidRaw,
    expressions: {
      preset: preset.sort(),
      custom: custom.sort(),
      visemes: VRM_VISEME_PRESETS.filter(name => preset.includes(name)),
    },
    lookAt: !!vrm.lookAt,
    springBones: !!json?.extensions?.VRMC_springBone,
  }
}

function parseV0(json, vrm) {
  const humanoidRaw = {}
  const mapped = {}
  for (const entry of array(vrm.humanoid?.humanBones)) {
    if (!entry || typeof entry.bone !== 'string') continue
    const index = Number.isInteger(entry.node) ? entry.node : null
    const name = nodeName(json, index) ?? (typeof entry.node === 'string' ? entry.node : null)
    humanoidRaw[entry.bone] = {node: index, nodeName: name}
    if (name) mapped[entry.bone] = name
  }
  const humanoid = mapHumanoidV0ToV1(mapped)
  const meta = cleanObject(vrm.meta)
  const preset = []
  const custom = []
  for (const group of array(vrm.blendShapeMaster?.blendShapeGroups)) {
    if (!group || typeof group !== 'object') continue
    const presetName = typeof group.presetName === 'string' ? group.presetName : 'unknown'
    if (presetName === 'unknown') {
      if (typeof group.name === 'string' && group.name) custom.push(group.name)
    } else if (VRM0_EXPRESSION_TO_VRM1[presetName]) preset.push(VRM0_EXPRESSION_TO_VRM1[presetName])
    else if (presetName === 'unknown') continue
  }
  const uniquePreset = [...new Set(preset)].sort()
  return {
    version: '0.x',
    meta: {
      name: typeof meta.title === 'string' ? meta.title : null,
      version: typeof meta.version === 'string' ? meta.version : null,
      authors: typeof meta.author === 'string' && meta.author ? [meta.author] : [],
      licence: (typeof meta.licenseName === 'string' || typeof meta.otherLicenseUrl === 'string')
        ? {name: typeof meta.licenseName === 'string' ? meta.licenseName : undefined, url: typeof meta.otherLicenseUrl === 'string' && meta.otherLicenseUrl ? meta.otherLicenseUrl : undefined}
        : null,
      commercialUsage: typeof meta.commercialUssageName === 'string' ? meta.commercialUssageName : null,
      creditNotation: null,
      allowRedistribution: typeof meta.allowedUserName === 'string' ? meta.allowedUserName : null,
      modification: typeof meta.otherPermissionUrl === 'string' ? meta.otherPermissionUrl : null,
      avatarPermission: null,
    },
    humanoid,
    humanoidRaw,
    expressions: {
      preset: uniquePreset,
      custom: [...new Set(custom)].sort(),
      visemes: VRM_VISEME_PRESETS.filter(name => uniquePreset.includes(name)),
    },
    lookAt: false,
    springBones: !!vrm.secondaryAnimation,
  }
}

export function parseVrmJson(json) {
  const version = vrmVersionOf(json)
  if (!version) return null
  const vrm = version === '1.0' ? json.extensions.VRMC_vrm : json.extensions.VRM
  const parsed = version === '1.0' ? parseV1(json, vrm) : parseV0(json, vrm)
  return {...parsed, humanoidCheck: validateVrmHumanoid(parsed.humanoid)}
}

export function vrmSummary(json) {
  const parsed = parseVrmJson(json)
  if (!parsed) return null
  return {
    version: parsed.version,
    meta: parsed.meta,
    humanoidCount: Object.keys(parsed.humanoid).length,
    humanoid: parsed.humanoid,
    missingRequiredBones: parsed.humanoidCheck.missingRequired,
    expressions: parsed.expressions,
    lookAt: parsed.lookAt,
    springBones: parsed.springBones,
  }
}
