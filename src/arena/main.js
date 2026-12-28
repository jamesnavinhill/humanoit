import {ENGINE_GLB} from '../legacy/engine-ids.js'
// Character Lab (arena): a clean, capability-driven control surface over the
// Character Kernel document and the Local GLB stage. Layers follow the build
// order: Shape -> Expression -> Speech -> Alive -> Hands -> Motion.
import './arena.css'
import {getEngine} from '../app/models.js'
import {glbIds, glbName, glbCharacter} from '../glb/library.js'
import {
  safeParseDocument, gnmDictionary, GNM_BODY_DIAL_SPECS, GNM_BODY_VOLUME_SPECS, GNM_BODY_SCULPT_SPECS,
  GNM_FACE_SHAPE_SPECS, GNM_BODY_PRESETS, OCULUS_VISEMES, ALIVE_DEFAULT_LAYERS,
} from '../kernel/index.js'
import {
  createArenaRuntime, createDocumentForRecord, parseGlbBytes, runOperation, operationRegistry, providerRegistry, variantOfDocument,
} from './runtime.js'

const params = new URLSearchParams(location.search)
const qa = params.has('qa')
const STORAGE = {document: 'humanoit.arena.document.v1', view: 'humanoit.arena.view.v1'}
const DEFAULT_TALK = 'Hello. I am Liminara.'
const TABS = [
  {id: 'shape', label: 'Shape'},
  {id: 'expression', label: 'Expression'},
  {id: 'speech', label: 'Speech'},
  {id: 'alive', label: 'Alive'},
  {id: 'hands', label: 'Hands'},
  {id: 'motion', label: 'Motion'},
]
const VIEW_CHIPS = [
  {label: 'Full', crop: 'full', angle: 'front'},
  {label: '¾', crop: 'full', angle: 'threeQuarter'},
  {label: 'Head', crop: 'head', angle: 'front'},
  {label: 'Eyes', crop: 'eyes', angle: 'front'},
  {label: 'Hands', crop: 'hands', angle: 'front'},
  {label: 'Feet', crop: 'feet', angle: 'front'},
]
const CLIP_GROUPS = [
  ['idle', 'Idle'], ['locomotion', 'Locomotion'], ['gesture', 'Gesture'],
  ['action', 'Action'], ['transition', 'Transition'], ['clip', 'Pose'],
]
const defaultView = () => ({
  shade: 'clay', hair: false, clothing: false, rigOverlay: false, details: false,
  crop: 'full', angle: 'front', tab: 'shape',
  aliveOn: true,
  motion: {clip: '', playing: false, speed: 1, time: 0, loop: true},
  talk: {on: false, text: DEFAULT_TALK},
})

const el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value == null || value === false) continue
    if (key === 'class') node.className = value
    else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value)
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value)
    else if (key in node && key !== 'list') node[key] = value
    else node.setAttribute(key, value === true ? '' : value)
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue
    node.append(child.nodeType ? child : document.createTextNode(String(child)))
  }
  return node
}
const fmt = (value, step = 0.01) => {
  const places = step >= 1 ? 0 : step >= 0.1 ? 1 : 2
  return (Number(value) || 0).toFixed(places)
}

function loadView() {
  const base = defaultView()
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE.view) || 'null')
    if (raw && typeof raw === 'object') {
      return {
        ...base, ...raw,
        motion: {...base.motion, ...(raw.motion || {}), playing: false},
        talk: {...base.talk, ...(raw.talk || {}), on: false},
        tab: TABS.some(tab => tab.id === raw.tab) ? raw.tab : base.tab,
      }
    }
  } catch {}
  return base
}
function loadDocument() {
  try {
    const raw = localStorage.getItem(STORAGE.document)
    if (raw) {
      const parsed = safeParseDocument(JSON.parse(raw))
      if (parsed.success && glbIds().includes(parsed.data.body?.base)) return parsed.data
    }
  } catch {}
  const requested = params.get('preset')
  const ids = glbIds()
  // Primary character: the clean GNM Body v4 (official mesh, skeleton and morph
  // targets). Every library character stays selectable through the switcher.
  const characterId = ids.includes(requested) ? requested
    : ids.includes('gnm_body_v4_clean') ? 'gnm_body_v4_clean'
    : ids[0]
  return createDocumentForRecord(glbCharacter(characterId))
}

await getEngine(ENGINE_GLB)
const root = document.getElementById('arena')
root.innerHTML = ''
const stageHost = el('div', {id: 'stage', class: 'canvas-host arena-stage'})
const header = el('header', {class: 'arena-top'})
const rail = el('aside', {class: 'arena-rail'})
const tabsNav = el('nav', {class: 'arena-tabs', role: 'tablist'})
const panelHost = el('div', {class: 'arena-panel'})
const footer = el('div', {class: 'arena-foot'})
const toast = el('div', {class: 'arena-toast', hidden: true})
rail.append(tabsNav, panelHost)
root.append(stageHost, header, footer, rail, toast)

let doc = loadDocument()
let view = loadView()
let runtime = null
let panelSignature = ''
const ui = {identityGroup: '', identityMorph: '', arkitName: 'jawOpen', arkitMorph: ''}
let toastTimer = 0

function say(message) {
  toast.textContent = message
  toast.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.hidden = true }, 2400)
}
function saveDocument() { try { localStorage.setItem(STORAGE.document, JSON.stringify(doc)) } catch {} }
function saveView() { try { localStorage.setItem(STORAGE.view, JSON.stringify({...view, talk: {...view.talk, on: false}, motion: {...view.motion, playing: false}})) } catch {} }

const dictionary = () => gnmDictionary(runtime?.variant ?? variantOfDocument(doc, glbCharacter(doc.body.base)))

async function edit(opId, args, {rerender = false} = {}) {
  try {
    const result = await runOperation(opId, {...args, document: doc})
    if (result.document) {
      doc = result.document
      saveDocument()
      runtime?.update(doc, view)
      renderTop()
      if (rerender) renderPanel()
    }
    return result
  } catch (error) {
    say(String(error?.message || error).slice(0, 160))
    return null
  }
}

function setView(patch, {refocus = false, rerender = false} = {}) {
  const previousMotion = view.motion
  const previousTalk = view.talk
  view = {...view, ...patch}
  if (patch.motion) view.motion = {...previousMotion, ...patch.motion}
  if (patch.talk) view.talk = {...previousTalk, ...patch.talk}
  saveView()
  runtime?.setView({shade: view.shade, hair: view.hair, clothing: view.clothing, details: view.details, aliveOn: view.aliveOn, talk: view.talk, motion: view.motion})
  if (view.rigOverlay !== undefined) runtime?.stage?.setRigOverlay?.(view.rigOverlay)
  if (refocus) runtime?.focus(view.crop, view.angle, {animated: true})
  if (rerender) { renderTop(); renderPanel() }
}

function renderTop() {
  const record = runtime?.record ?? glbCharacter(doc.body.base)
  const variant = runtime?.variant ?? variantOfDocument(doc, record)
  const summary = record ? record.stats.bones + ' bones · ' + (doc.body.mesh?.morphTargets?.length ?? 0) + ' morphs · ' + variant : ''
  header.replaceChildren(
    el('div', {class: 'arena-brand'},
      el('strong', {}, 'Character Lab'),
      el('span', {class: 'arena-sub'}, summary),
    ),
    el('div', {class: 'arena-top-group'},
      el('select', {class: 'arena-select', 'aria-label': 'Character', onChange: event => switchCharacter(event.target.value)},
        glbIds().map(id => el('option', {value: id, selected: id === doc.body.base}, glbName(id) || id)),
      ),
      el('div', {class: 'arena-chips', role: 'group', 'aria-label': 'View'},
        VIEW_CHIPS.map(item => el('button', {
          class: 'chip' + (view.crop === item.crop && view.angle === item.angle ? ' on' : ''),
          onClick: () => { view.crop = item.crop; view.angle = item.angle; saveView(); runtime?.focus(view.crop, view.angle, {animated: true}); renderTop() },
        }, item.label)),
      ),
      el('div', {class: 'arena-chips', role: 'group', 'aria-label': 'Display'},
        el('button', {class: 'chip' + (view.shade === 'clay' ? ' on' : ''), onClick: () => setView({shade: view.shade === 'clay' ? 'studio' : 'clay'}, {rerender: true})}, view.shade === 'clay' ? 'Clay' : 'Studio'),
        el('button', {class: 'chip' + (view.rigOverlay ? ' on' : ''), onClick: () => setView({rigOverlay: !view.rigOverlay}, {rerender: true})}, 'Rig'),
        el('button', {class: 'chip' + (view.hair ? ' on' : ''), onClick: () => setView({hair: !view.hair}, {rerender: true})}, 'Hair'),
        el('button', {class: 'chip' + (view.clothing ? ' on' : ''), onClick: () => setView({clothing: !view.clothing}, {rerender: true})}, 'Cloth'),
        el('button', {class: 'chip' + (view.details ? ' on' : ''), onClick: () => setView({details: !view.details}, {rerender: true}), title: 'Show nail and eye-moisture attachment meshes'}, 'Details'),
      ),
    ),
  )
  footer.replaceChildren(
    el('span', {class: 'arena-foot-label'}, 'human.character/1'),
    el('button', {class: 'chip', onClick: resetDocument, title: 'Reset the character document'}, 'Reset'),
    el('button', {class: 'chip', onClick: exportDocument, title: 'Download the human.character/1 document'}, 'Export'),
    el('button', {class: 'chip', onClick: importDocument, title: 'Load a human.character/1 document'}, 'Import'),
  )
}

function renderTabs() {
  tabsNav.replaceChildren(...TABS.map(tab => el('button', {
    class: 'arena-tab' + (view.tab === tab.id ? ' on' : ''),
    role: 'tab', 'aria-selected': String(view.tab === tab.id),
    onClick: () => { view.tab = tab.id; saveView(); renderTabs(); renderPanel() },
  }, tab.label)))
}

function section(title, ...children) {
  return el('section', {class: 'arena-section'}, el('h3', {}, title), ...children)
}
function chipRow(items) {
  return el('div', {class: 'arena-chips wrap'}, items)
}
function sliderRow({label, value, min, max, step, unit = '', onInput, format, readoutId}) {
  const readout = el('span', {class: 'val', id: readoutId}, format ? format(value) : fmt(value, step) + unit)
  const input = el('input', {type: 'range', min, max, step, value, 'aria-label': label})
  input.addEventListener('input', () => {
    const next = Number(input.value)
    readout.textContent = format ? format(next) : fmt(next, step) + unit
    onInput(next)
  })
  return el('label', {class: 'row'}, el('span', {class: 'lbl'}, label), input, readout)
}
function selectRow(label, options, value, onChange) {
  return el('label', {class: 'row'}, el('span', {class: 'lbl'}, label),
    el('select', {class: 'arena-select grow', onChange: event => onChange(event.target.value)},
      options.map(([id, name]) => el('option', {value: id, selected: id === value}, name)),
    ))
}
function details(title, open, ...children) {
  const node = el('details', {class: 'arena-details'}, el('summary', {}, title), ...children)
  if (open) node.open = true
  return node
}

// --- Shape ------------------------------------------------------------------
function bodyPresetId() {
  const proportions = doc.body.proportions ?? {}
  for (const [id, preset] of Object.entries(GNM_BODY_PRESETS)) {
    const keys = new Set([...Object.keys(preset.proportions), ...Object.keys(proportions)])
    let match = true
    for (const key of keys) {
      const expected = preset.proportions[key] ?? 0
      const actual = proportions[key] ?? 0
      if (Math.abs(expected - actual) > 1e-4) { match = false; break }
    }
    if (match) return id
  }
  return ''
}
function identityGroups() {
  const record = runtime?.record
  const groups = new Map()
  for (const morph of record?.morphs ?? []) {
    if (morph.group !== 'Identity') continue
    const match = /^GNM_Identity_([a-z]+)_/.exec(morph.name)
    const group = match ? match[1] : 'other'
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group).push(morph)
  }
  return groups
}
function shapePanel() {
  const proportions = () => doc.body.proportions ?? {}
  const activePreset = bodyPresetId()
  // The legacy semantic body morphs (Body_*) exist only on Liminara-based GNM
  // fixtures. The clean official GNM Body carries the model's own identity
  // groups (skel/body/face/hand); hide controls that cannot drive it.
  const legacyBody = (runtime?.record?.morphs ?? []).some(morph => String(morph.name).startsWith('Body_'))
  const panel = el('div', {class: 'arena-stack'})
  if (legacyBody) {
    panel.append(section('Body presets',
      chipRow(Object.entries(GNM_BODY_PRESETS).map(([id, preset]) => el('button', {
        class: 'chip' + (activePreset === id ? ' on' : ''),
        onClick: async () => { await edit('character.shape.set', {proportions: preset.proportions, replaceProportions: true}); renderPanel() },
      }, preset.label))),
    ))
    const dials = (title, specs, open) => details(title, open,
      specs.map(spec => sliderRow({
        label: spec.label, value: proportions()[spec.id] ?? 0, min: spec.min, max: spec.max, step: spec.step,
        onInput: value => edit('character.shape.set', {proportions: {[spec.id]: value}}),
      })),
    )
    panel.append(dials('Proportions', GNM_BODY_DIAL_SPECS, true))
    panel.append(dials('Volumes', GNM_BODY_VOLUME_SPECS, true))
    panel.append(dials('Sculpt', GNM_BODY_SCULPT_SPECS, false))
  } else {
    panel.append(section('Official GNM identity', el('p', {class: 'hint'}, 'This clean GNM Body carries the model\'s own identity groups (skel, body, face, hand). Edit them in Identity morphs below, or use Face shape.')))
  }
  panel.append(details('Face shape', false,
    GNM_FACE_SHAPE_SPECS.map(spec => sliderRow({
      label: spec.label, value: proportions()[spec.id] ?? 0, min: spec.min, max: spec.max, step: spec.step,
      onInput: value => edit('character.shape.set', {proportions: {[spec.id]: value}}),
    })),
  ))
  const groups = identityGroups()
  const groupNames = [...groups.keys()]
  if (groupNames.length) {
    if (!groupNames.includes(ui.identityGroup)) ui.identityGroup = groupNames.includes('face') ? 'face' : groupNames[0]
    const list = groups.get(ui.identityGroup) ?? []
    if (!list.some(item => item.name === ui.identityMorph)) ui.identityMorph = list[0]?.name ?? ''
    const current = list.find(item => item.name === ui.identityMorph)
    const morphs = doc.body.morphs ?? {}
    const identity = details('Identity morphs (' + (recordMorphCount()) + ')', !legacyBody,
      selectRow('Group', groupNames.map(name => [name, name[0].toUpperCase() + name.slice(1)]), ui.identityGroup, value => { ui.identityGroup = value; ui.identityMorph = ''; renderPanel() }),
      selectRow('Morph', list.map(item => [item.name, item.label || item.name]), ui.identityMorph, value => { ui.identityMorph = value; renderPanel() }),
      current ? sliderRow({
        label: current.label || current.name, value: morphs[current.name] ?? 0,
        min: current.min ?? -3, max: current.max ?? 3, step: current.step ?? 0.05,
        onInput: value => edit('character.shape.set', {morphs: {[current.name]: value}}),
      }) : el('p', {class: 'hint'}, 'No identity morphs in this group.'),
      el('button', {class: 'chip', onClick: async () => { await edit('character.shape.set', {morphs: {}, replaceMorphs: true}); renderPanel() }}, 'Clear identity morphs'),
    )
    panel.append(identity)
  }
  return panel
}
function recordMorphCount() {
  return (runtime?.record?.morphs ?? []).filter(morph => morph.group === 'Identity').length
}

// --- Expression -------------------------------------------------------------
function expressionPanel() {
  const dict = dictionary()
  const expressions = doc.expressions
  const features = expressions.features ?? {}
  const gaze = expressions.gaze ?? {yaw: 0, pitch: 0}
  const intensity = Number.isFinite(Number(features.intensity)) ? Number(features.intensity) : 1
  const panel = el('div', {class: 'arena-stack'})
  const presetRow = (names, title) => section(title,
    chipRow(names.map(name => el('button', {
      class: 'chip' + (String(expressions.active || 'neutral').toLowerCase() === name.toLowerCase() ? ' on' : ''),
      onClick: () => edit('character.expression.set', {preset: name, weights: null, arkit: null, tongue: null, visemes: null}, {rerender: true}),
    }, name))),
  )
  panel.append(presetRow(dict.presets, 'Presets'))
  if (dict.vrmPresets?.length) panel.append(details('VRM presets', false, chipRow(dict.vrmPresets.map(name => el('button', {
    class: 'chip' + (String(expressions.active || '').toLowerCase() === name.toLowerCase() ? ' on' : ''),
    onClick: () => edit('character.expression.set', {preset: name, weights: null, arkit: null, tongue: null, visemes: null}, {rerender: true}),
  }, name)))))
  panel.append(section('Intensity',
    sliderRow({label: 'Strength', value: intensity, min: 0, max: 2, step: 0.05, onInput: value => edit('character.expression.set', {intensity: value})}),
  ))
  panel.append(section('Gaze',
    sliderRow({label: 'Horizontal', value: gaze.yaw, min: -35, max: 35, step: 1, unit: '°', onInput: value => edit('character.expression.set', {gaze: {yaw: value, pitch: gaze.pitch}})}),
    sliderRow({label: 'Vertical', value: gaze.pitch, min: -30, max: 30, step: 1, unit: '°', onInput: value => edit('character.expression.set', {gaze: {yaw: gaze.yaw, pitch: value}})}),
  ))
  if (dict.arkit?.length) {
    if (!dict.arkit.includes(ui.arkitName)) ui.arkitName = dict.arkit[0]
    const arkitWeights = {}
    for (const [key, value] of Object.entries(features)) if (key.startsWith('arkit.')) arkitWeights[key.slice(6)] = Number(value)
    panel.append(details('ARKit 52', false,
      selectRow('Blendshape', dict.arkit.map(name => [name, name]), ui.arkitName, value => { ui.arkitName = value; renderPanel() }),
      sliderRow({
        label: ui.arkitName, value: arkitWeights[ui.arkitName] ?? 0, min: 0, max: 1, step: 0.02,
        onInput: value => edit('character.expression.set', {arkit: {...arkitWeights, [ui.arkitName]: value}}),
      }),
      el('button', {class: 'chip', onClick: () => edit('character.expression.set', {arkit: null}, {rerender: true})}, 'Clear ARKit'),
    ))
  }
  if (dict.tongue?.length) {
    panel.append(details('Tongue', false,
      dict.tongue.map(name => {
        const short = name.replace('GNM_tongue_', '')
        return sliderRow({
          label: short, value: features['tongue.' + short] ?? 0, min: 0, max: 1, step: 0.02,
          onInput: value => edit('character.expression.set', {tongue: {...Object.fromEntries(Object.entries(features).filter(([key]) => key.startsWith('tongue.')).map(([key, v]) => [key.slice(7), Number(v)])), [short]: value}}),
        })
      }),
      el('button', {class: 'chip', onClick: () => edit('character.expression.set', {tongue: null}, {rerender: true})}, 'Clear tongue'),
    ))
  }
  panel.append(section('Reset',
    el('button', {class: 'chip', onClick: () => edit('character.expression.set', {reset: true}, {rerender: true})}, 'Reset expression & gaze'),
  ))
  return panel
}

// --- Speech -----------------------------------------------------------------
function speechPanel() {
  const talk = view.talk
  const panel = el('div', {class: 'arena-stack'})
  const input = el('input', {class: 'arena-input', type: 'text', value: talk.text, 'aria-label': 'Utterance text', maxlength: 400})
  input.addEventListener('change', () => { view.talk = {...view.talk, text: input.value}; saveView(); if (view.talk.on) startTalk(input.value) })
  panel.append(section('Utterance',
    input,
    el('div', {class: 'arena-row-buttons'},
      el('button', {class: 'chip' + (talk.on ? ' on' : ''), id: 'talk-toggle', onClick: () => talk.on ? stopTalk() : startTalk(input.value)}, talk.on ? 'Stop' : 'Talk'),
      el('button', {class: 'chip', onClick: () => { input.value = DEFAULT_TALK; view.talk = {...view.talk, text: DEFAULT_TALK}; saveView(); renderPanel() }}, 'Default line'),
    ),
    el('div', {class: 'arena-progress'}, el('span', {id: 'talk-time'}, '0.00 s'), el('span', {id: 'talk-viseme'}, 'sil')),
  ))
  panel.append(section('Visemes (Oculus 15)',
    el('div', {class: 'arena-chips wrap', id: 'viseme-row'},
      OCULUS_VISEMES.map(name => el('span', {class: 'chip static', 'data-viseme': name}, name)),
    ),
  ))
  panel.append(el('p', {class: 'hint'}, 'Preview viseme track from text. Local TTS (Kokoro-ONNX) and OpenFaceFX alignment arrive in U5.'))
  return panel
}
function startTalk(text) {
  const value = String(text ?? view.talk.text ?? DEFAULT_TALK)
  view.talk = {...view.talk, on: true, text: value}
  saveView()
  const info = runtime.talk(value)
  renderPanel()
  return info
}
function stopTalk() {
  view.talk = {...view.talk, on: false}
  saveView()
  runtime.stopTalk()
  renderPanel()
}

// --- Alive ------------------------------------------------------------------
function alivePanel() {
  const layers = doc.alive.layers ?? {}
  const layer = name => ({...ALIVE_DEFAULT_LAYERS[name], ...(layers[name] ?? {}), settings: {...ALIVE_DEFAULT_LAYERS[name].settings, ...(layers[name]?.settings ?? {})}})
  const setLayer = (name, patch) => edit('character.alive.set', {layers: {[name]: patch}}, {rerender: true})
  const panel = el('div', {class: 'arena-stack'})
  const breath = layer('breath'), blink = layer('blink'), sway = layer('sway')
  const saccade = layer('saccade'), micro = layer('microExpression'), lookAt = layer('lookAt'), idle = layer('idle'), speech = layer('speech')
  panel.append(section('Layers',
    chipRow(['breath', 'blink', 'sway', 'saccade', 'microExpression', 'lookAt', 'idle', 'speech'].map(name => el('button', {
      class: 'chip' + (layer(name).enabled ? ' on' : ''),
      onClick: () => setLayer(name, {enabled: !layer(name).enabled}),
    }, name)) ),
    el('div', {class: 'arena-meter', id: 'alive-readout'}, 'breath 0.00 · blink 0.00 · sway 0.0°'),
  ))
  panel.append(details('Breathing', true,
    sliderRow({label: 'Rate', value: breath.settings.rateHz, min: 0.08, max: 0.5, step: 0.01, unit: ' Hz', onInput: value => edit('character.alive.set', {layers: {breath: {settings: {rateHz: value}}}})}),
    sliderRow({label: 'Depth', value: breath.settings.depth, min: 0.2, max: 1.5, step: 0.05, onInput: value => edit('character.alive.set', {layers: {breath: {settings: {depth: value}}}})}),
  ))
  panel.append(details('Blinking', true,
    sliderRow({label: 'Rate', value: blink.settings.ratePerMin, min: 4, max: 30, step: 1, unit: '/min', onInput: value => edit('character.alive.set', {layers: {blink: {settings: {ratePerMin: value}}}})}),
  ))
  panel.append(details('Micro-sway', true,
    sliderRow({label: 'Amount', value: sway.weight, min: 0, max: 1, step: 0.05, onInput: value => edit('character.alive.set', {layers: {sway: {weight: value}}})}),
  ))
  panel.append(details('Saccades', false,
    sliderRow({label: 'Interval', value: saccade.settings.intervalSec, min: 0.8, max: 5, step: 0.1, unit: ' s', onInput: value => edit('character.alive.set', {layers: {saccade: {settings: {intervalSec: value}}}})}),
    sliderRow({label: 'Max yaw', value: saccade.settings.maxYawDeg, min: 5, max: 35, step: 1, unit: '°', onInput: value => edit('character.alive.set', {layers: {saccade: {settings: {maxYawDeg: value}}}})}),
  ))
  panel.append(details('Micro-expressions', false,
    sliderRow({label: 'Interval', value: micro.settings.intervalSec, min: 2, max: 12, step: 0.5, unit: ' s', onInput: value => edit('character.alive.set', {layers: {microExpression: {settings: {intervalSec: value}}}})}),
    sliderRow({label: 'Amount', value: micro.weight, min: 0, max: 1, step: 0.05, onInput: value => edit('character.alive.set', {layers: {microExpression: {weight: value}}})}),
  ))
  panel.append(details('Look-at', false,
    sliderRow({label: 'Drift', value: lookAt.settings.yawDeg, min: 0, max: 20, step: 1, unit: '°', onInput: value => edit('character.alive.set', {layers: {lookAt: {settings: {yawDeg: value}}}})}),
  ))
  panel.append(details('Idle & speech', false,
    sliderRow({label: 'Idle amount', value: idle.weight, min: 0, max: 1, step: 0.05, onInput: value => edit('character.alive.set', {layers: {idle: {weight: value}}})}),
    sliderRow({label: 'Speech nod', value: speech.settings.nodDeg, min: 0, max: 3, step: 0.1, unit: '°', onInput: value => edit('character.alive.set', {layers: {speech: {settings: {nodDeg: value}}}})}),
  ))
  const seed = el('input', {class: 'arena-input small', type: 'number', min: 0, max: 4294967295, step: 1, value: doc.alive.seed ?? 0, 'aria-label': 'Alive seed'})
  seed.addEventListener('change', () => edit('character.alive.set', {seed: Math.max(0, Math.trunc(Number(seed.value) || 0))}))
  panel.append(section('Seed', seed))
  return panel
}

// --- Hands ------------------------------------------------------------------
function handsPanel() {
  const angles = doc.body.pose?.angles ?? {}
  const proportions = doc.body.proportions ?? {}
  const panel = el('div', {class: 'arena-stack'})
  const restIfClip = () => { if (view.motion.clip || view.motion.playing) setView({motion: {clip: '', playing: false, time: 0}}) }
  panel.append(section('Hands',
    sliderRow({label: 'Finger curl', value: angles.fingers ?? 0, min: 0, max: 1, step: 0.02, onInput: value => { restIfClip(); edit('character.pose.set', {fingers: value}) }}),
    sliderRow({label: 'Toe curl', value: angles.toes ?? 0, min: 0, max: 1, step: 0.02, onInput: value => edit('character.pose.set', {toes: value})}),
    sliderRow({label: 'Hand volume', value: proportions.hands ?? 0, min: -1, max: 1, step: 0.02, onInput: value => edit('character.shape.set', {proportions: {hands: value}})}),
  ))
  panel.append(section('Gestures',
    el('div', {class: 'arena-row-buttons'},
      el('button', {class: 'chip', onClick: () => { selectClip('Wave'); view.tab = 'motion'; saveView(); renderTabs(); renderPanel() }}, 'Wave clip'),
      el('button', {class: 'chip', onClick: () => { view.crop = 'hands'; view.angle = 'front'; saveView(); runtime?.focus('hands', 'front', {animated: true}); renderTop() }}, 'Hands view'),
    ),
  ))
  return panel
}

// --- Motion -----------------------------------------------------------------
function clipsByKind() {
  const record = runtime?.record
  const groups = new Map()
  for (const clip of record?.clips ?? []) {
    const kind = clip.kind || 'pose'
    if (!groups.has(kind)) groups.set(kind, [])
    groups.get(kind).push(clip)
  }
  return groups
}
function currentClipInfo() {
  return (runtime?.record?.clips ?? []).find(clip => clip.name === view.motion.clip) || null
}
function selectClip(name) {
  const info = (runtime?.record?.clips ?? []).find(clip => clip.name === name)
  if (!info) return
  view.motion = {...view.motion, clip: name, playing: true, time: 0}
  saveView()
  runtime?.setView({motion: view.motion})
  renderPanel()
}
function playClip(playing) {
  view.motion = playing
    ? {...view.motion, playing: true}
    : {...view.motion, playing: false, time: runtime?.motionTime ?? view.motion.time}
  saveView()
  runtime?.setView({motion: view.motion})
  renderPanel()
}
function seekClip(time) {
  const info = currentClipInfo()
  const value = Math.max(0, Math.min(info?.duration ?? 0, Number(time) || 0))
  view.motion = {...view.motion, time: value, playing: false}
  saveView()
  runtime?.setView({motion: view.motion})
}
function motionPanel() {
  const groups = clipsByKind()
  const motion = view.motion
  const info = currentClipInfo()
  const panel = el('div', {class: 'arena-stack'})
  panel.append(section('Transport',
    el('div', {class: 'arena-row-buttons'},
      el('button', {class: 'chip' + (motion.playing ? ' on' : ''), id: 'clip-toggle', disabled: !motion.clip, onClick: () => playClip(!motion.playing)}, motion.playing ? 'Pause' : 'Play'),
      el('button', {class: 'chip' + (motion.loop ? ' on' : ''), onClick: () => { view.motion = {...view.motion, loop: !view.motion.loop}; saveView(); runtime?.setView({motion: view.motion}); renderPanel() }}, 'Loop'),
      el('button', {class: 'chip', onClick: () => { view.motion = {...view.motion, clip: '', playing: false, time: 0}; saveView(); runtime?.setView({motion: view.motion}); renderPanel() }}, 'Rest pose'),
    ),
    el('div', {class: 'arena-progress'}, el('span', {id: 'clip-name'}, motion.clip || 'Rest pose'), el('span', {id: 'clip-time'}, fmt(motion.time, 0.01) + ' / ' + fmt(info?.duration ?? 0, 0.01) + ' s')),
    sliderRow({label: 'Speed', value: motion.speed, min: 0.25, max: 2.5, step: 0.05, unit: '×', onInput: value => { view.motion = {...view.motion, speed: value}; runtime?.setView({motion: view.motion}) }}),
    sliderRow({label: 'Time', value: Math.min(motion.time, info?.duration ?? 0), min: 0, max: Math.max(0.01, info?.duration ?? 1), step: 0.01, unit: ' s', readoutId: 'clip-slider-val', onInput: value => seekClip(value)}),
  ))
  const orderedKinds = [...CLIP_GROUPS.map(([id]) => id), ...[...groups.keys()].filter(kind => !CLIP_GROUPS.some(([id]) => id === kind))]
  for (const kind of orderedKinds) {
    const list = groups.get(kind)
    if (!list?.length) continue
    const label = CLIP_GROUPS.find(([id]) => id === kind)?.[1] || (kind[0].toUpperCase() + kind.slice(1))
    panel.append(section(label,
      el('div', {class: 'arena-clips'},
        list.map(clip => el('button', {
          class: 'clip-row' + (motion.clip === clip.name ? ' on' : ''),
          onClick: () => selectClip(clip.name),
        }, el('span', {}, clip.name), el('span', {class: 'val'}, fmt(clip.duration, 0.01) + ' s'))),
      ),
    ))
  }
  return panel
}

function renderPanel() {
  const builders = {shape: shapePanel, expression: expressionPanel, speech: speechPanel, alive: alivePanel, hands: handsPanel, motion: motionPanel}
  const builder = builders[view.tab] || shapePanel
  const scroll = panelHost.scrollTop
  panelHost.replaceChildren(builder())
  panelHost.scrollTop = scroll
}

// --- Character lifecycle ----------------------------------------------------
async function boot() {
  if (runtime) { runtime.dispose(); runtime = null }
  stageHost.replaceChildren()
  runtime = await createArenaRuntime({
    host: stageHost,
    document: doc,
    view: view,
    onTick: handleTick,
  })
  if (view.rigOverlay) runtime.stage.setRigOverlay(true)
  // createArenaRuntime already placed the camera on the saved crop; a second
  // focus here would restart (and visibly snap) the framing.
  renderTop(); renderTabs(); renderPanel()
}
async function switchCharacter(characterId) {
  const record = glbCharacter(characterId)
  if (!record) return
  doc = createDocumentForRecord(record)
  saveDocument()
  view = {...view, motion: {clip: '', playing: false, speed: 1, time: 0, loop: true}}
  saveView()
  await boot()
}
async function resetDocument() {
  const record = glbCharacter(doc.body.base)
  if (!record) return
  doc = createDocumentForRecord(record)
  saveDocument()
  runtime.update(doc, view, {full: true})
  renderTop(); renderPanel()
  say('Character document reset')
}
function exportDocument() {
  const blob = new Blob([JSON.stringify(doc, null, 2)], {type: 'application/json'})
  const url = URL.createObjectURL(blob)
  const link = el('a', {href: url, download: (doc.id || 'character') + '.human.character.json'})
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function importDocument() {
  const input = el('input', {type: 'file', accept: 'application/json,.json'})
  input.addEventListener('change', async () => {
    const file = input.files?.[0]
    if (!file) return
    try {
      const parsed = safeParseDocument(JSON.parse(await file.text()))
      if (!parsed.success) throw new Error('Invalid human.character/1 document')
      if (!glbIds().includes(parsed.data.body?.base)) throw new Error('Document references a character not in the Local GLB library: ' + parsed.data.body?.base)
      doc = parsed.data
      saveDocument()
      await boot()
      say('Document loaded')
    } catch (error) { say(String(error?.message || error).slice(0, 160)) }
  })
  input.click()
}

// --- Live readouts ----------------------------------------------------------
let tickCount = 0
function handleTick(result) {
  if (result && result.motionPlaying === false && view.motion.playing) {
    view.motion = {...view.motion, playing: false, time: result.motionTime ?? view.motion.time}
    saveView()
    const toggle = document.getElementById('clip-toggle')
    if (toggle) toggle.textContent = 'Play'
  }
  if (!result || !result.talkState) {
    if (!view.talk.on) {
      const row = document.getElementById('viseme-row')
      if (row) for (const node of row.children) node.classList.remove('on')
    }
  }
  tickCount += 1
  if (tickCount % 2) return
  const figure = runtime?.stage?.figure
  if (result?.talkState) {
    const talk = result.talkState
    const timeNode = document.getElementById('talk-time')
    const visemeNode = document.getElementById('talk-viseme')
    if (timeNode) timeNode.textContent = Math.min(talk.time, talk.duration).toFixed(2) + ' / ' + talk.duration.toFixed(2) + ' s'
    if (visemeNode) visemeNode.textContent = talk.top
    const row = document.getElementById('viseme-row')
    if (row) for (const node of row.children) node.classList.toggle('on', node.dataset.viseme === talk.top)
    if (talk.done && view.talk.on) stopTalk()
  }
  if (view.motion.playing && result?.motionTime != null && view.motion.clip) {
    const t = result.motionTime || 0
    const info = currentClipInfo()
    const timeNode = document.getElementById('clip-time')
    if (timeNode && info) timeNode.textContent = t.toFixed(2) + ' / ' + info.duration.toFixed(2) + ' s'
    const sliderVal = document.getElementById('clip-slider-val')
    if (sliderVal) sliderVal.textContent = fmt(t, 0.01) + ' s'
    const sliders = panelHost.querySelectorAll('input[type="range"]')
    const timeSlider = sliders[sliders.length - 1]
    if (timeSlider && document.activeElement !== timeSlider && view.tab === 'motion') timeSlider.value = String(t)
  }
  const aliveNode = document.getElementById('alive-readout')
  if (aliveNode && result?.resolved?.alive) {
    const frame = result.resolved.alive
    aliveNode.textContent = 'breath ' + frame.breath.toFixed(2) + ' · blink ' + Math.max(frame.blinkL, frame.blinkR).toFixed(2) + ' · sway ' + (frame.sway?.yaw ?? 0).toFixed(1) + '°'
  }
}

function snapshot() {
  const glb = runtime?.glbState
  return {
    character: doc.body.base,
    variant: runtime?.variant ?? variantOfDocument(doc, runtime?.record),
    shade: view.shade,
    crop: view.crop,
    angle: view.angle,
    tab: view.tab,
    proportions: {...(doc.body.proportions ?? {})},
    morphs: {...(doc.body.morphs ?? {})},
    expression: {active: doc.expressions.active, features: {...doc.expressions.features}, gaze: doc.expressions.gaze ?? null},
    pose: doc.body.pose?.angles ?? {},
    alive: {seed: doc.alive.seed, layers: doc.alive.layers},
    aliveOn: view.aliveOn,
    motion: {...view.motion},
    talk: {...view.talk},
    rigOverlay: view.rigOverlay,
    details: view.details,
    glbMorphCount: glb ? Object.keys(glb.morphs).length : 0,
    glbAlive: glb?.alive ? {breath: glb.alive.breath, sway: glb.alive.sway} : null,
    glbClip: glb?.motion?.clip ?? '',
    clipTime: runtime?.motionTime ?? 0,
    figure: runtime?.stage?.figure ? {
      ready: runtime.stage.figure.ready,
      bones: runtime.stage.figure.jointNames.length,
      morphs: runtime.stage.figure.morphNames.length,
      clips: runtime.stage.figure.clips.length,
      groundLift: +(runtime.stage.figure.groundLift || 0).toFixed(4),
    } : null,
    talkState: runtime?.talkState ? {top: runtime.talkState.top, time: runtime.talkState.time, duration: runtime.talkState.duration, done: runtime.talkState.done} : null,
  }
}

await boot()
if (qa) {
  window.arena = {
    get ready() { return !!runtime && runtime.stage.ready },
    get document() { return doc },
    get view() { return view },
    get variant() { return runtime?.variant },
    get record() { return runtime?.record },
    get runtime() { return runtime },
    operations: operationRegistry,
    providers: providerRegistry,
    edit, setView, snapshot, reset: resetDocument, switchCharacter,
    setTab: tab => { view.tab = tab; saveView(); renderTabs(); renderPanel() },
    focus: (crop, angle, side) => { view.crop = crop; view.angle = angle ?? view.angle; saveView(); runtime.focus(view.crop, view.angle, {side: side ?? 'both'}); renderTop() },
    selectClip, playClip, seekClip, startTalk, stopTalk,
    talkUtterance: asset => runtime.talkUtterance(asset),
    freeze: t => runtime.setClock(t),
    parseGlbBytes,
    refresh: () => runtime.update(doc, view, {full: true}),
    capture: () => runtime.capture(),
    stage: () => runtime.stage,
  }
}
document.documentElement.dataset.ready = 'true'
