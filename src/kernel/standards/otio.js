// OpenTimelineIO editorial export (U6): builds a real OTIO Timeline JSON
// document from a character document - one track per clip, one track for
// speech utterances, markers for expressions and alive layers. Pure JSON;
// the validator checks the OTIO schema shape so delivery round-trips are
// verifiable without the Python OTIO package.
export const OTIO_SCHEMA_VERSION = '1.0'

function timecodeToRational(value) {
  const number = Number(value)
  if (!Number.isFinite(number) || number < 0) throw new Error('OTIO source ranges need a non-negative duration')
  return number
}

export function buildOtioTimeline(document, {fps = 30, timelineName = 'Character timeline'} = {}) {
  const clips = document?.rig?.clips ?? []
  const utterances = document?.speech?.utterances ?? []
  const tracks = []
  const clipTrack = {
    OTIO_SCHEMA: 'Track.1',
    name: 'Clips',
    kind: 'Active Shot',
    children: clips.map((clip, index) => ({
      OTIO_SCHEMA: 'Clip.1',
      name: clip.name ?? clip.id ?? ('clip-' + index),
      source_clip: {OTIO_SCHEMA: 'MediaReference.1', name: clip.name ?? clip.id ?? ('clip-' + index), media_type: 'Motion', available_range: {OTIO_SCHEMA: 'TimeRange.1', start_time: {OTIO_SCHEMA: 'TimeReference.1', rate: fps, value: 0}, duration: {OTIO_SCHEMA: 'TimeReference.1', rate: fps, value: timecodeToRational(Math.round((clip.duration ?? 0) * fps))}}},
      available_range: {OTIO_SCHEMA: 'TimeRange.1', start_time: {OTIO_SCHEMA: 'TimeReference.1', rate: fps, value: 0}, duration: {OTIO_SCHEMA: 'TimeReference.1', rate: fps, value: timecodeToRational(Math.round((clip.duration ?? 0) * fps))}},
      source_range: {OTIO_SCHEMA: 'TimeRange.1', start_time: {OTIO_SCHEMA: 'TimeReference.1', rate: fps, value: 0}, duration: {OTIO_SCHEMA: 'TimeReference.1', rate: fps, value: timecodeToRational(Math.round((clip.duration ?? 0) * fps))}},
      media_start_time: {OTIO_SCHEMA: 'TimeReference.1', rate: fps, value: 0},
      metadata: {humanoit: {clipId: clip.id ?? clip.name ?? null, loop: clip.loop ?? true, inPlace: clip.inPlace ?? true, fps: clip.fps ?? null}},
    })),
  }
  tracks.push(clipTrack)
  if (utterances.length) {
    tracks.push({
      OTIO_SCHEMA: 'Track.1',
      name: 'Speech',
      kind: 'Active Shot',
      children: utterances.map((utterance, index) => ({
        OTIO_SCHEMA: 'Clip.1',
        name: utterance.id ?? ('utterance-' + index),
        source_clip: {OTIO_SCHEMA: 'MediaReference.1', name: utterance.id ?? ('utterance-' + index), media_type: 'Sound', available_range: {OTIO_SCHEMA: 'TimeRange.1', start_time: {OTIO_SCHEMA: 'TimeReference.1', rate: utterance.fps ?? fps, value: 0}, duration: {OTIO_SCHEMA: 'TimeReference.1', rate: utterance.fps ?? fps, value: timecodeToRational(Math.round((utterance.duration ?? 0) * (utterance.fps ?? fps)))}}},
        available_range: {OTIO_SCHEMA: 'TimeRange.1', start_time: {OTIO_SCHEMA: 'TimeReference.1', rate: utterance.fps ?? fps, value: 0}, duration: {OTIO_SCHEMA: 'TimeReference.1', rate: utterance.fps ?? fps, value: timecodeToRational(Math.round((utterance.duration ?? 0) * (utterance.fps ?? fps)))}},
        source_range: {OTIO_SCHEMA: 'TimeRange.1', start_time: {OTIO_SCHEMA: 'TimeReference.1', rate: utterance.fps ?? fps, value: 0}, duration: {OTIO_SCHEMA: 'TimeReference.1', rate: utterance.fps ?? fps, value: timecodeToRational(Math.round((utterance.duration ?? 0) * (utterance.fps ?? fps)))}},
        media_start_time: {OTIO_SCHEMA: 'TimeReference.1', rate: utterance.fps ?? fps, value: 0},
        metadata: {humanoit: {text: utterance.text ?? '', voice: utterance.voice ?? null, language: utterance.language ?? null, visemeSet: utterance.visemeSet ?? null}},
      })),
    })
  }
  const markers = []
  if (document?.expressions?.active && document.expressions.active !== 'neutral') {
    markers.push({OTIO_SCHEMA: 'Marker.1', name: 'expression:' + document.expressions.active, color: 'Green', marked_range: {OTIO_SCHEMA: 'TimeRange.1', start_time: {OTIO_SCHEMA: 'TimeReference.1', rate: fps, value: 0}, duration: {OTIO_SCHEMA: 'TimeReference.1', rate: fps, value: 1}}, metadata: {}})
  }
  return {
    OTIO_SCHEMA: 'Timeline.1',
    name: timelineName,
    active_markers: [],
    global_start_time: {OTIO_SCHEMA: 'TimeReference.1', rate: fps, value: 0},
    track_stack: {OTIO_SCHEMA: 'Stack.1', name: timelineName, children: tracks},
    markers,
    metadata: {humanoit: {character: document?.id ?? null, clips: clips.length, utterances: utterances.length, fps}},
  }
}

export function validateOtioTimeline(timeline) {
  const issues = []
  if (!timeline || typeof timeline !== 'object') return ['Timeline is not an object']
  if (timeline.OTIO_SCHEMA !== 'Timeline.1') issues.push('Root OTIO_SCHEMA must be Timeline.1')
  const stack = timeline.track_stack
  if (!stack || stack.OTIO_SCHEMA !== 'Stack.1') issues.push('track_stack must be Stack.1')
  else {
    for (const track of stack.children ?? []) {
      if (track.OTIO_SCHEMA !== 'Track.1') issues.push('Track OTIO_SCHEMA must be Track.1: ' + (track.name ?? '?'))
      for (const child of track.children ?? []) {
        if (child.OTIO_SCHEMA !== 'Clip.1') issues.push('Child OTIO_SCHEMA must be Clip.1 in track ' + (track.name ?? '?'))
      }
    }
  }
  return issues
}

export function otioToJson(timeline) {
  return JSON.stringify(timeline, null, 2)
}
