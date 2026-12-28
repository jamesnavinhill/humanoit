// Spark animation clip export (U6): builds a Spark contract manifest from a
// character document's clip library. Spark clips are 30 fps LINEAR in-place;
// the manifest records the loss when a source clip is not already 30 fps or
// in-place. The actual clip GLBs ship separately; this is the editorial
// manifest the Spark contract validates (standards/spark.js).
import {checkSparkClip, validateSparkManifest} from './spark.js'

export function buildSparkManifest(document, {fps = 30} = {}) {
  const losses = []
  const clips = (document?.rig?.clips ?? [])
    .filter(clip => {
      if (clip.inPlace === false) {
        losses.push(clip.name + ': authored with root motion (not in-place); excluded from the Spark delivery')
        return false
      }
      return true
    })
    .map(clip => ({
      id: clip.id ?? clip.name,
      name: clip.name,
      duration: clip.duration ?? 0,
      fps,
      interpolation: 'LINEAR',
      inPlace: true,
      loop: clip.loop ?? true,
      grounded: clip.grounded ?? true,
      sourceFps: clip.fps ?? null,
    }))
  const manifest = {
    schema: 'human.spark/1',
    name: document?.name ?? 'Character',
    fps,
    interpolation: 'LINEAR',
    inPlace: true,
    clips,
  }
  const validation = validateSparkManifest(manifest, {expectedClips: clips.length})
  for (const clip of clips) {
    const issues = checkSparkClip(clip)
    if (clip.sourceFps && clip.sourceFps !== fps) losses.push(clip.name + ': source fps ' + clip.sourceFps + ' resampled to ' + fps + ' fps')
    if (issues.length) losses.push(clip.name + ': ' + issues.join('; '))
  }
  return {manifest, validation, losses}
}
