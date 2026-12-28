import {ENGINE_GLB} from '../legacy/engine-ids.js'
// Character Lab runtime: glues the Character Kernel document and providers to
// the Local GLB stage. Durable character state lives in a human.character/1
// document; view and playback state stay separate.
import {getEngine, lookFor} from '../app/models.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {createGlbStage} from '../glb/stage.js'
import {defaultGlbState} from '../glb/state.js'
import {glbCharacter} from '../glb/library.js'
import {cameraTools} from '../studio/view.js'
import {
  createDefaultOperationRegistry, createDefaultProviderRegistry, createCharacterDocument,
  gnmVariantFromMorphNames, normalizeAliveLayers, textToVisemeTrack, sampleVisemeTrack,
} from '../kernel/index.js'

export const operationRegistry = createDefaultOperationRegistry()
export const providerRegistry = createDefaultProviderRegistry()
export const runOperation = (id, args) => operationRegistry.call(id, args, {providers: providerRegistry})

// Parse raw GLB bytes with the same GLTFLoader the stage uses (QA round-trip
// for optimized/VRM delivery files; textures are not loaded for this check).
const gltfLoader = new GLTFLoader()
export function parseGlbBytes(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  return gltfLoader.parseAsync(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength), '')
}

export function variantOfDocument(document, record) {
  const names = document?.body?.mesh?.morphTargets?.length
    ? document.body.mesh.morphTargets
    : (record?.morphs ?? []).map(item => item.name)
  return gnmVariantFromMorphNames(names) ?? 'gnm-body'
}

export function createDocumentForRecord(record, {id = 'character-lab', name} = {}) {
  const morphNames = (record.morphs ?? []).map(item => item.name)
  const variant = gnmVariantFromMorphNames(morphNames) ?? 'gnm-body'
  const credits = record.credits?.author ? [{
    id: record.id,
    name: record.credits.title ? record.credits.title + ' by ' + record.credits.author : record.credits.author,
    url: record.credits.source,
    licence: record.credits.license,
  }] : []
  return createCharacterDocument({
    id, name: name ?? record.name ?? record.id,
    access: 'public',
    identity: {provider: 'gnm-v4', base: record.id, family: 'realistic', credits},
    body: {
      provider: 'gnm-v4', base: record.id,
      mesh: {morphTargets: morphNames, triangleCount: record.stats?.triangles},
      proportions: {}, morphs: {}, pose: {preset: 'relaxed', angles: {}, translations: {}},
    },
    expressions: {provider: 'gnm-v4', active: 'neutral', weights: {}, features: {}, gaze: {yaw: 0, pitch: 0}},
    rig: {
      provider: 'gltf', skeleton: record.rig?.skeleton, jointCount: record.rig?.jointCount ?? record.stats?.bones,
      humanoidSource: record.rig?.humanoidSource ?? 'none', humanoid: record.rig?.humanoid ?? {},
      clips: (record.clips ?? []).map(clip => ({
        id: clip.name, name: clip.name, duration: clip.duration, fps: clip.fps, loop: clip.loop, inPlace: clip.in_place,
      })),
    },
    alive: {provider: 'humanoit-alive', seed: 7, layers: normalizeAliveLayers({})},
    look: {provider: 'humanoit-studio', preset: 'clay'},
    budgets: {
      triangles: record.stats?.triangles, bones: record.stats?.bones,
      morphTargets: morphNames.length, textures: record.stats?.textures,
    },
    extensions: {'arena.variant': variant},
  })
}

export async function createArenaRuntime({host, document, view, onTick}) {
  const engine = await getEngine(ENGINE_GLB)
  const characterId = document.body.base
  const record = glbCharacter(characterId)
  if (!record) throw new Error('Local GLB character not found: ' + characterId)
  engine.character = characterId
  const stage = await createGlbStage(host, engine, {panOnDrag: false})
  const camera = cameraTools(stage, host)
  const lookBase = lookFor(characterId, ENGINE_GLB)

  let currentDocument = document
  let currentView = {...view}
  let variant = variantOfDocument(document, record)
  let look = {...lookBase, shade: currentView.shade || 'clay'}
  let talkTrack = textToVisemeTrack(currentView.talk?.text ?? '')
  let talkText = currentView.talk?.text ?? ''
  let talkStartClock = 0
  let clockFrozen = null
  let clockStart = performance.now()
  let raf = 0
  let disposed = false
  let lastFrame = null
  let lastDetails = null

  // Detail attachments (nails, eye moisture) are hidden by default in the
  // mesh-first lab. The GNM Body skin replaces the Liminara hand geometry with
  // the GNM Body hand (no nail beds), so Liminara's nail meshes never fit that
  // variant and stay hidden even when Details is on; eye moisture still shows.
  function syncDetails() {
    const want = currentView.details === true
    const key = want + '|' + variant
    if (lastDetails === key) return
    lastDetails = key
    const model = stage.figure?.model
    if (!model) return
    model.traverse(node => {
      if (!node.isMesh) return
      const name = node.name || ''
      if (/EyeMoisture/i.test(name)) node.visible = want
      else if (/Fingernails|Toenails/i.test(name)) node.visible = want && variant !== 'gnm-body'
    })
  }

  const clipInfo = name => (record.clips ?? []).find(clip => clip.name === name) ?? null
  const clipDuration = name => Number(clipInfo(name)?.duration) || 0
  let motionState = {...(currentView.motion ?? {clip: '', playing: false, speed: 1, time: 0, loop: true})}
  let clipStart = 0
  let clipBase = Number(motionState.time) || 0

  const clockNow = () => clockFrozen != null ? clockFrozen : (performance.now() - clockStart) / 1000

  function effectiveClipTime() {
    const clip = motionState.clip
    if (!clip) return {time: 0, playing: false, finished: false}
    const duration = clipDuration(clip)
    const speed = Number(motionState.speed) || 1
    if (!motionState.playing) return {time: clipBase, playing: false, finished: false}
    let t = clipBase + Math.max(0, clockNow() - clipStart) * speed
    if (duration > 0) {
      if (motionState.loop !== false) t = ((t % duration) + duration) % duration
      else if (t >= duration) return {time: duration, playing: false, finished: true}
    }
    return {time: t, playing: true, finished: false}
  }

  function syncMotion(nextMotion) {
    if (!nextMotion) return
    const incoming = {...motionState, ...nextMotion}
    const previous = motionState
    const now = clockNow()
    const effective = effectiveClipTime()
    if (incoming.clip !== previous.clip) {
      clipBase = Number(incoming.time) || 0
      clipStart = now
      motionState = {...incoming, time: clipBase}
      return
    }
    if (incoming.playing !== previous.playing) {
      if (incoming.playing) {
        clipBase = effective.time
        clipStart = now
        motionState = {...incoming, time: clipBase}
      } else {
        const requested = Number(incoming.time)
        const useRequested = Number.isFinite(requested) && Math.abs(requested - (Number(previous.time) || 0)) > 1e-6
        clipBase = useRequested ? requested : effective.time
        motionState = {...incoming, playing: false, time: clipBase}
      }
      return
    }
    const seek = Number(incoming.time) || 0
    if (!incoming.playing && Math.abs(seek - clipBase) > 1e-4) {
      clipBase = seek
      clipStart = now
      motionState = {...incoming, time: clipBase}
      return
    }
    if ((Number(incoming.speed) || 1) !== (Number(previous.speed) || 1) || incoming.loop !== previous.loop) {
      if (incoming.playing) { clipBase = effective.time; clipStart = now }
      motionState = {...incoming, time: clipBase}
      return
    }
    motionState = {...incoming, time: motionState.time}
  }

  function resolve() {
    const aliveOn = currentView.aliveOn !== false
    const aliveTime = aliveOn ? clockNow() : null
    const talk = currentView.talk ?? {}
    let visemes = null
    let talkState = null
    if (talk.on) {
      const t = Math.max(0, clockNow() - talkStartClock)
      if (t > talkTrack.duration) {
        talkState = {time: t, duration: talkTrack.duration, top: 'sil', weights: {}, done: true}
      } else {
        const sample = sampleVisemeTrack(talkTrack, t)
        visemes = sample.weights
        talkState = {time: t, duration: talkTrack.duration, top: sample.top, weights: sample.weights, done: false}
      }
    }
    const gnm = providerRegistry.get('gnm-v4')
    const resolved = gnm.resolveMorphs(currentDocument, {variant, aliveTime, visemes})
    return {resolved, aliveTime, talkState}
  }

  function buildGlbState({resolved}) {
    const base = defaultGlbState(characterId)
    const alive = resolved.alive ? {breath: resolved.alive.breath, sway: resolved.alive.sway} : null
    const hairOn = currentView.hair === true
    const clothingOn = currentView.clothing === true
    const clip = effectiveClipTime()
    if (clip.finished) {
      clipBase = clip.time
      motionState = {...motionState, playing: false, time: clip.time}
    }
    const aliveGaze = resolved.alive
      ? {yaw: (resolved.alive.gaze?.yaw ?? 0) + (resolved.alive.lookAt?.yaw ?? 0), pitch: (resolved.alive.gaze?.pitch ?? 0) + (resolved.alive.lookAt?.pitch ?? 0)}
      : null
    return {
      ...base,
      character: characterId,
      humanoid: currentDocument?.rig?.humanoid ?? {},
      morphs: resolved.weights,
      body: {dials: {}, volume: {}, sculpt: resolved.posture ? {posture: resolved.posture} : {}, blend: 1, apply: true},
      face: {
        ...base.face,
        gaze: aliveGaze ?? currentDocument.expressions.gaze ?? {yaw: 0, pitch: 0},
        expressionChip: currentDocument.expressions.active ?? 'Neutral',
        shape: {}, sculpt: {}, transform: {}, blend: 0, apply: false,
      },
      hair: {...base.hair, on: hairOn, lashes: hairOn, brows: hairOn},
      clothing: {...base.clothing, on: clothingOn},
      pose: {
        ...base.pose,
        fingers: Number(currentDocument.body.pose?.angles?.fingers) || 0,
        toes: Number(currentDocument.body.pose?.angles?.toes) || 0,
      },
      shape: {hands: 1, feet: 1},
      dynamics: {hairSway: 0, clothSway: 0},
      motion: {
        clip: motionState.clip || '', playing: clip.playing, speed: Number(motionState.speed) || 1,
        loop: motionState.loop !== false, time: clip.time, customClips: [],
        ground: motionState.ground !== false,
      },
      alive,
      look: {...base.look},
    }
  }

  function apply({full = false} = {}) {
    if (disposed) return null
    stage.humanoid = currentDocument?.rig?.humanoid ?? {}
    const {resolved, aliveTime, talkState} = resolve()
    const glb = buildGlbState({resolved})
    look = {...lookBase, shade: currentView.shade || 'clay'}
    if (full || !stage.ready) {
      const fit = !stage.ready
      stage.update({engine: ENGINE_GLB, glb, positions: new Float32Array(0), normals: new Float32Array(0), joints: new Float32Array(0), values: {}, stature: 1}, look, fit)
    } else {
      stage.figure.applyState(glb, look)
      stage.render()
    }
    syncDetails()
    lastFrame = {glb, aliveTime, talkState, resolved, look, motionTime: glb.motion.time, motionPlaying: glb.motion.playing}
    return lastFrame
  }

  const needsLoop = () => !disposed && (currentView.aliveOn !== false || !!currentView.talk?.on || !!motionState.playing)

  function loop() {
    raf = 0
    if (disposed) return
    if (!needsLoop()) { onTick?.(null); return }
    const result = apply()
    onTick?.(result)
    raf = requestAnimationFrame(loop)
  }

  function syncLoop() {
    if (disposed) return
    if (needsLoop()) { if (!raf) raf = requestAnimationFrame(loop) }
    else if (raf) { cancelAnimationFrame(raf); raf = 0; onTick?.(null) }
  }

  function update(nextDocument, nextView, {full = false} = {}) {
    currentDocument = nextDocument
    variant = variantOfDocument(nextDocument, record)
    if (nextView) {
      const previousTalkText = talkText
      currentView = {...nextView}
      const text = currentView.talk?.text ?? ''
      if (text !== previousTalkText) { talkText = text; talkTrack = textToVisemeTrack(text) }
      if (currentView.motion) syncMotion(currentView.motion)
    }
    const result = apply({full})
    syncLoop()
    return result
  }

  function setView(nextView, {full = false} = {}) {
    currentView = {...currentView, ...nextView}
    if (nextView.motion) syncMotion(nextView.motion)
    const result = apply({full})
    syncLoop()
    return result
  }

  function focus(crop = 'full', angle = 'front', {animated = false, side = 'both'} = {}) {
    const map = {full: 'full', threeQuarter: 'full', head: 'head', eyes: 'eyes', hands: 'hands', feet: 'feet', torso: 'torso'}
    camera.focus(map[crop] ?? crop, angle, animated, side)
    if (crop === 'full' || crop === 'threeQuarter') {
      const target = stage.orbit.target
      stage.camera.position.sub(target).multiplyScalar(1.1).add(target)
      stage.orbit.update()
      stage.render()
    }
  }

  function talk(text) {
    const value = String(text ?? currentView.talk?.text ?? '')
    talkText = value
    talkTrack = textToVisemeTrack(value)
    talkStartClock = clockNow()
    currentView = {...currentView, talk: {on: true, text: value, source: 'preview'}}
    const result = apply()
    syncLoop()
    return {duration: talkTrack.duration, frames: talkTrack.frames.length, result}
  }

  // Play a real utterance asset (TTS + OpenFaceFX alignment) instead of the
  // preview grapheme heuristic: the asset track drives visemes + expression.
  function talkUtterance(asset) {
    if (!asset?.track?.frames?.length) throw new Error('Utterance asset has no viseme track')
    talkText = asset.text ?? ''
    talkTrack = asset.track
    talkStartClock = clockNow()
    currentView = {...currentView, talk: {on: true, text: talkText, source: 'utterance', voice: asset.voice ?? null}}
    const result = apply()
    syncLoop()
    return {duration: talkTrack.duration, frames: talkTrack.frames.length, result}
  }

  function stopTalk() {
    currentView = {...currentView, talk: {...(currentView.talk ?? {}), on: false, text: talkText}}
    apply(); syncLoop()
  }

  function setClock(t) {
    clockFrozen = t == null ? null : Number(t)
    if (clockFrozen == null) clockStart = performance.now()
    return clockNow()
  }

  function capture() {
    apply()
    return stage.renderer.domElement.toDataURL('image/png')
  }

  function dispose() {
    disposed = true
    if (raf) cancelAnimationFrame(raf)
    stage.dispose()
  }

  // Initial frame + camera.
  apply({full: true})
  focus(currentView.crop || 'full', currentView.angle || 'front')
  syncLoop()

  return {
    stage, camera, record,
    get variant() { return variant },
    get glbState() { return lastFrame?.glb ?? null },
    get talkState() { return lastFrame?.talkState ?? null },
    get aliveTime() { return lastFrame?.aliveTime ?? null },
    get motionTime() { return lastFrame?.motionTime ?? 0 },
    get view() { return currentView },
    update, setView, focus, talk, talkUtterance, stopTalk, setClock, capture, dispose,
    clockNow,
  }
}
