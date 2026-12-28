// Spark animation contract: 30 fps LINEAR in-place clips with loop and ground
// flags. Validators report issues instead of throwing so callers can attach
// them to loss/budget reports.
export const SPARK_CONTRACT = Object.freeze({fps: 30, interpolation: 'LINEAR', inPlace: true})

export function checkSparkClip(clip) {
  const issues = []
  if (!clip || typeof clip !== 'object') return ['Clip is not an object']
  if (typeof clip.name !== 'string' || !clip.name.trim()) issues.push('Clip needs a name')
  if (clip.fps !== undefined && clip.fps !== SPARK_CONTRACT.fps) issues.push('Spark clips are 30 fps (got ' + clip.fps + ')')
  if (clip.interpolation !== undefined && clip.interpolation !== SPARK_CONTRACT.interpolation) issues.push('Spark clips use LINEAR interpolation (got ' + clip.interpolation + ')')
  if (clip.inPlace === false) issues.push('Spark clips are in-place')
  if (clip.loop !== undefined && typeof clip.loop !== 'boolean') issues.push('loop flag must be boolean')
  if (clip.grounded !== undefined && typeof clip.grounded !== 'boolean') issues.push('grounded flag must be boolean')
  if (clip.duration !== undefined && (!Number.isFinite(clip.duration) || clip.duration < 0)) issues.push('duration must be a non-negative number')
  return issues
}

export function validateSparkManifest(manifest, {expectedClips} = {}) {
  const issues = []
  if (!manifest || typeof manifest !== 'object') return ['Manifest is not an object', []]
  if (manifest.fps !== undefined && manifest.fps !== SPARK_CONTRACT.fps) issues.push('Manifest fps is not 30')
  if (manifest.interpolation !== undefined && manifest.interpolation !== SPARK_CONTRACT.interpolation) issues.push('Manifest interpolation is not LINEAR')
  const clips = Array.isArray(manifest.clips) ? manifest.clips : []
  const clipIssues = []
  for (const clip of clips) {
    const found = checkSparkClip(clip)
    if (found.length) clipIssues.push({clip: clip?.name ?? clip?.id ?? '?', issues: found})
  }
  if (expectedClips !== undefined && clips.length !== expectedClips) issues.push('Expected ' + expectedClips + ' clips, found ' + clips.length)
  return {ok: issues.length === 0 && clipIssues.length === 0, issues, clipIssues, clipCount: clips.length}
}
