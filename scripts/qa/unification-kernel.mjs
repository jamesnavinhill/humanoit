#!/usr/bin/env node
// Character Kernel evidence tool (U2+):
//   node scripts/qa/unification-kernel.mjs --write-schema
//   node scripts/qa/unification-kernel.mjs --check-schema --liminara --out-json <file>
// Emits the JSON Schema snapshot, inventories operations/providers/standards
// and verifies the pure glTF provider against the installed Local GLB library
// records (hashes, morph names, clip names, joints).
import {createHash} from 'node:crypto'
import {existsSync} from 'node:fs'
import {readFile, readdir, writeFile, mkdir} from 'node:fs/promises'
import {homedir} from 'node:os'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import * as kernel from '../../src/kernel/index.js'
import {fromLegacyProject, toLegacyState} from '../../src/legacy/index.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const args = process.argv.slice(2)
const has = name => args.includes(name)
const option = name => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : undefined }
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const date = option('--date') ?? new Date().toISOString().slice(0, 10)

const schemaPath = join(root, 'docs', 'schema', 'human.character.v1.schema.json')

async function schemaStep() {
  const text = kernel.schemaJsonText({target: 'draft-2020-12', io: 'input'})
  if (has('--write-schema')) {
    await mkdir(dirname(schemaPath), {recursive: true})
    await writeFile(schemaPath, text)
    return {path: 'docs/schema/human.character.v1.schema.json', written: true, bytes: Buffer.byteLength(text)}
  }
  if (!existsSync(schemaPath)) throw new Error('Missing schema snapshot: run with --write-schema')
  const current = await readFile(schemaPath, 'utf8')
  const fresh = current.replace(/\r\n/g, '\n') === text
  if (has('--check-schema') && !fresh) throw new Error('docs/schema/human.character.v1.schema.json is stale: run --write-schema')
  return {path: 'docs/schema/human.character.v1.schema.json', fresh, bytes: Buffer.byteLength(text)}
}

function inventory() {
  const operations = kernel.createOperationRegistry()
  operations.registerAll(kernel.createCoreOperations())
  const providers = kernel.createDefaultProviderRegistry()
  return {
    operations: operations.list().map(op => ({id: op.id, kind: op.kind, readOnly: op.readOnly, capability: op.capability})),
    providers: providers.manifests().map(manifest => ({
      id: manifest.id, name: manifest.name, kind: manifest.kind, status: manifest.status,
      implemented: providers.get(manifest.id).implemented, access: manifest.access, licence: manifest.licence,
      capabilities: manifest.capabilities.length,
    })),
    implementedProviders: providers.implementations().map(provider => provider.manifest.id),
    capabilityCount: Object.keys(providers.capabilityIndex()).length,
    standards: {
      arkitBlendshapes: kernel.ARKIT_COUNT,
      vrm1HumanoidBones: kernel.VRM1_HUMANOID_BONES.length,
      vrm0HumanoidBones: kernel.VRM0_HUMANOID_BONES.length,
      vrmExpressionPresets: kernel.VRM_EXPRESSION_PRESETS.length,
      vrmVisemes: kernel.VRM_VISEMES.length,
      oculusVisemes: kernel.OCULUS_VISEMES.length,
      deliveryProfiles: kernel.DELIVERY_PROFILES.length,
    },
  }
}

async function liminaraEvidence() {
  const charactersRoot = join(homedir(), 'Humanoit', 'PrivateAssets', 'Bridge', 'Glb', 'characters')
  if (!existsSync(charactersRoot)) return {available: false, note: 'Local GLB library not present on this machine'}
  const folders = (await readdir(charactersRoot, {withFileTypes: true})).filter(entry => entry.isDirectory()).map(entry => entry.name).sort()
  const results = []
  for (const id of folders) {
    const recordPath = join(charactersRoot, id, 'record.json')
    const glbPath = join(charactersRoot, id, 'character.glb')
    if (!existsSync(recordPath) || !existsSync(glbPath)) continue
    const record = JSON.parse(await readFile(recordPath, 'utf8'))
    const bytes = await readFile(glbPath)
    const hash = 'sha256:' + sha256(bytes)
    let row
    try {
      const container = kernel.parseGltfContainer(bytes)
      const summary = kernel.inspectGltf(container.json)
      const {document, loss} = await kernel.importGltfDocument(bytes, {name: record.name, access: 'public'})
      const recordMorphs = (record.morphs ?? []).map(morph => morph.name)
      const recordClips = (record.clips ?? []).map(clip => clip.name)
      const parsedClips = summary.animations.map(animation => animation.name)
      const morphsMatch = JSON.stringify(recordMorphs) === JSON.stringify(summary.morphTargets)
      const morphNamesEqual = [...recordMorphs].sort().join('|') === [...summary.morphTargets].sort().join('|')
      const clipsMatch = JSON.stringify(recordClips) === JSON.stringify(parsedClips)
      const maxJoints = Math.max(0, ...summary.skins.map(skin => skin.jointCount))
      const legacy = fromLegacyProject({
        version: 3, engine: 'glb', preset: 'neutral', name: record.name,
        glb: {version: 3, character: id, morphs: {[summary.morphTargets[0] ?? 'Body_height']: 0.25}},
        look: {skin: '#e4b7a6', shade: 'studio'},
      })
      const roundTrip = JSON.stringify(toLegacyState(legacy)) === JSON.stringify({
        version: 3, engine: 'glb', preset: 'neutral', name: record.name,
        glb: {version: 3, character: id, morphs: {[summary.morphTargets[0] ?? 'Body_height']: 0.25}},
        look: {skin: '#e4b7a6', shade: 'studio'},
      })
      row = {
        id, name: record.name,
        bytes: bytes.length,
        recordSha256: record.glb?.sha256 ?? null,
        parsedSha256: hash.slice(7),
        shaMatch: record.glb?.sha256 === hash.slice(7),
        recordMorphs: recordMorphs.length, parsedMorphTargets: summary.morphTargets.length,
        morphNameOrderEqual: morphsMatch, morphNameSetEqual: morphNamesEqual,
        recordClips: recordClips.length, parsedAnimations: parsedClips.length, clipNamesEqual: clipsMatch,
        meshes: summary.counts.meshes, skins: summary.counts.skins, maxJoints, triangles: summary.totals.triangles,
        recordStats: record.stats ?? null,
        imported: {documentId: document.id, rigClips: document.rig.clips.length, morphs: Object.keys(document.body.morphs).length, capabilities: kernel.documentCapabilities(document)},
        lossSchema: loss.schema,
        legacyRoundTrip: roundTrip,
        ok: record.glb?.sha256 === hash.slice(7) && morphNamesEqual && clipsMatch && roundTrip,
      }
    } catch (error) {
      row = {id, ok: false, error: error.message}
    }
    results.push(row)
  }
  return {available: true, characters: results.length, passed: results.filter(row => row.ok).length, results}
}

const report = {
  schema: 'humanoit.kernel-evidence/1',
  date,
  schemaSnapshot: await schemaStep(),
  inventory: inventory(),
}
if (has('--liminara')) report.liminara = await liminaraEvidence()
const outJson = option('--out-json')
if (outJson) await writeFile(outJson, JSON.stringify(report, null, 2) + '\n')
if (!has('--quiet')) {
  console.log('kernel schema:', report.schemaSnapshot)
  console.log('operations:', report.inventory.operations.map(op => op.id).join(', '))
  console.log('providers:', report.inventory.providers.map(provider => provider.id + ':' + provider.status + (provider.implemented ? '*' : '')).join(', '))
  console.log('standards:', JSON.stringify(report.inventory.standards))
  if (report.liminara?.available) {
    console.log('liminara library:', report.liminara.passed + '/' + report.liminara.characters + ' verified')
    for (const row of report.liminara.results) {
      console.log(' -', row.id, row.ok ? 'OK' : 'FAIL', row.error ?? ('morphs ' + row.parsedMorphTargets + ' clips ' + row.parsedAnimations + ' joints ' + row.maxJoints + ' tris ' + row.triangles + ' legacyRT ' + row.legacyRoundTrip))
    }
  } else if (report.liminara) console.log('liminara library:', report.liminara.note)
}
