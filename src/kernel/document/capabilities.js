// Derive the capability names a document itself exhibits. Providers declare
// what they offer; this describes what the current character uses.
export function documentCapabilities(document) {
  const capabilities = new Set()
  const body = document.body ?? {}
  if (Object.keys(body.morphs ?? {}).length || (body.mesh?.morphTargets?.length ?? 0) > 0) capabilities.add('body.morphs')
  if (Object.keys(body.proportions ?? {}).length) capabilities.add('body.proportions')
  if (body.pose) capabilities.add('body.pose')
  if (body.gaze) capabilities.add('face.gaze')
  if (body.mesh?.triangleCount !== undefined) capabilities.add('body.mesh')
  const expressions = document.expressions ?? {}
  if (Object.keys(expressions.weights ?? {}).length || (expressions.active && expressions.active !== 'neutral') || Object.keys(expressions.features ?? {}).length || expressions.preset) capabilities.add('face.expressions')
  if (expressions.gaze) capabilities.add('face.gaze')
  if (document.rig?.humanoid && Object.keys(document.rig.humanoid).length) capabilities.add('rig.humanoid')
  if ((document.rig?.clips?.length ?? 0) > 0) capabilities.add('anim.clips')
  if ((document.grooms?.length ?? 0) > 0) capabilities.add('hair.groom')
  if ((document.garments?.length ?? 0) > 0) capabilities.add('cloth.garment')
  if (document.speech?.provider) capabilities.add('speech.provider')
  if (document.speech?.aligner) capabilities.add('speech.align')
  if ((document.speech?.utterances?.length ?? 0) > 0) capabilities.add('speech.utterances')
  if (Object.keys(document.alive?.layers ?? {}).length) capabilities.add('alive.layers')
  if (document.look?.provider) capabilities.add('look.studio')
  if ((document.assets?.length ?? 0) > 0) capabilities.add('assets')
  return [...capabilities].sort()
}

export function summarizeDocument(document) {
  const rigClips = document.rig?.clips ?? []
  return {
    schema: document.schema,
    version: document.version,
    id: document.id,
    name: document.name,
    access: document.access,
    providers: {
      identity: document.identity?.provider ?? null,
      body: document.body?.provider ?? null,
      expressions: document.expressions?.provider ?? null,
      rig: document.rig?.provider ?? null,
      look: document.look?.provider ?? null,
      speech: document.speech?.provider ?? null,
      aligner: document.speech?.aligner ?? null,
      physics: document.physics?.provider ?? null,
    },
    counts: {
      grooms: document.grooms?.length ?? 0,
      garments: document.garments?.length ?? 0,
      assets: document.assets?.length ?? 0,
      morphs: Object.keys(document.body?.morphs ?? {}).length,
      expressionWeights: Object.keys(document.expressions?.weights ?? {}).length,
      clips: rigClips.length,
      humanoidBones: Object.keys(document.rig?.humanoid ?? {}).length,
      utterances: document.speech?.utterances?.length ?? 0,
      aliveLayers: Object.keys(document.alive?.layers ?? {}).length,
    },
    capabilities: documentCapabilities(document),
  }
}
