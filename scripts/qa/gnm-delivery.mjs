#!/usr/bin/env node
// Under-budget delivery GLB for the clean GNM Body v4 character.
//   raw character.glb (full: 735 morph targets + 23 clips + 65-joint OpenXR rig)
//   -> bake the neutral baseline (GNM_BODY_BASELINE_MORPHS) into the base mesh
//      and drop all morph targets (optimizeGlbBytes bakeMorphs; clips stay)
//   -> inject VRMC_vrm (54-bone OpenXR humanoid map, lookAt)
//   -> character.delivery.report against the 32 MB budget
// Writes delivery.glb next to character.glb and records bytes/sha/report.
import {readFile, writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {optimizeGlbBytes} from '../../src/kernel/standards/gltf-optimize.js'
import {injectVrmExtension} from '../../src/kernel/standards/vrm-export.js'
import {GNM_BODY_BASELINE_MORPHS} from '../../src/kernel/standards/gnm.js'
import {createCharacterDocument, createDefaultOperationRegistry} from '../../src/kernel/index.js'
import {inspectGltf} from '../../src/kernel/standards/gltf.js'

const dir = resolve(process.argv[2] || fileURLToPath(new URL('../../../body-lab/out/clean/gnm_body_v4_clean', import.meta.url)))
const budgetMb = Number(process.argv[3] || 32)
const sha256 = b => createHash('sha256').update(b).digest('hex')
const parseJson = bytes => { const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); const len = v.getUint32(12, true); return JSON.parse(new TextDecoder().decode(new Uint8Array(bytes.buffer, bytes.byteOffset + 20, len))) }

const record = JSON.parse(await readFile(join(dir, 'record.json'), 'utf8'))
const raw = new Uint8Array(await readFile(join(dir, 'character.glb')))
const {bytes: baked, report: bakeReport} = optimizeGlbBytes(raw, {bakeMorphs: {weights: GNM_BODY_BASELINE_MORPHS}})
const bakedJson = parseJson(baked)
const humanoid = record.rig?.humanoid ?? {}
const {bytes: withVrm, report: vrmReport} = injectVrmExtension(baked, {humanoid, meta: {name: record.name}, expressions: []})
const finalJson = parseJson(withVrm)
const document = createCharacterDocument({id: record.id, name: record.name})
const registry = createDefaultOperationRegistry()
const delivery = await registry.call('character.delivery.report', {document, gltf: finalJson, byteLength: withVrm.byteLength, budgetMb}, {})
const outPath = join(dir, 'delivery.glb')
await writeFile(outPath, withVrm)
const info = {file: 'delivery.glb', bytes: withVrm.byteLength, mb: +(withVrm.byteLength / 1048576).toFixed(2), sha256: sha256(withVrm), budgetMb, withinBudget: delivery.withinBudget, variant: 'baked-baseline', humanoidBones: vrmReport.missing.length === 0 ? Object.keys(humanoid).length : Object.keys(humanoid).length - vrmReport.missing.length, animations: inspectGltf(finalJson).counts.animations, triangles: delivery.triangles, morphTargets: delivery.morphTargets, loss: delivery.loss}
record.delivery = info
await writeFile(join(dir, 'delivery-report.json'), JSON.stringify({info, delivery, vrm: {missing: vrmReport.missing, dropped: vrmReport.dropped}, bake: {rawBytes: raw.byteLength, bakedBytes: baked.byteLength, bakedWeights: bakeReport.bakedWeights}}, null, 1) + '\n')
await writeFile(join(dir, 'record.json'), JSON.stringify(record, null, 1) + '\n')
console.log(JSON.stringify({bake: {rawBytes: raw.byteLength, bakedBytes: baked.byteLength, baked: bakeReport.baked, bakedWeights: bakeReport.bakedWeights, loss: bakeReport.loss}, vrm: {missing: vrmReport.missing, dropped: vrmReport.dropped.length}, delivery, info}, null, 1))
if (!delivery.withinBudget) process.exitCode = 1
