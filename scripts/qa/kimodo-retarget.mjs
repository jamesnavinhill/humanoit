// Kimodo generated-motion proof (M6): generate a SOMA-RP-v1 clip with the
// Kimodo CLI, parse the exported BVH into a kernel clip, retarget SOMA ->
// Liminara through the VRM humanoid hub, and report coverage + provenance.
// Motion data is NVIDIA Open Model License; generated clips are local data,
// never committed. Run: node scripts/qa/kimodo-retarget.mjs [bvhPath]
import {readFileSync, writeFileSync} from 'node:fs'
import {bvhToClip, SOMA_VRM_HUMANOID, somaCoverage} from '../../src/kernel/standards/soma.js'
import {LIMINARA_VRM_HUMANOID} from '../../src/kernel/standards/liminara-rig.js'
import {retargetClip, retargetCoverage} from '../../src/kernel/standards/retarget.js'

const bvhPath = process.argv[2] ?? 'C:/Users/james/Humanoit/PrivateAssets/Kimodo/clips/walk-wave.bvh'
const text = readFileSync(bvhPath, 'utf8')
const clip = bvhToClip(text, {name: 'kimodo-walk-wave'})
const {clip: retargeted, stats, dropped, loss} = retargetClip(clip, {sourceHumanoid: SOMA_VRM_HUMANOID, targetHumanoid: LIMINARA_VRM_HUMANOID})
const coverage = retargetCoverage(SOMA_VRM_HUMANOID, LIMINARA_VRM_HUMANOID)
const joints = new Set(clip.tracks.map(track => track.node))
const report = {
  schema: 'humanoit.kimodo-retarget/1',
  source: {file: bvhPath, joints: joints.size, frames: clip.tracks[0]?.times.length ?? 0, fps: clip.fps, duration: clip.duration},
  soma: somaCoverage(),
  retarget: {stats, coverage: coverage.coverage, shared: coverage.shared.length, droppedTracks: dropped.length, loss},
  target: 'Liminara (LIMINARA_VRM_HUMANOID, 55 bones)',
  provenance: 'Kimodo Kimodo-SOMA-RP-v1, NVIDIA Open Model License; generated motion data kept in PrivateAssets',
}
console.log(JSON.stringify(report, null, 2))
writeFileSync(new URL('../../../../../_ops/proof/u6/motion/kimodo-retarget.json', import.meta.url).pathname, JSON.stringify(report, null, 2) + '\n')
if (stats.retargeted < 20) throw new Error('Too few tracks retargeted: ' + stats.retargeted)
if (coverage.coverage < 0.8) throw new Error('Coverage below 0.8: ' + coverage.coverage)
console.log('KIMODO RETARGET OK')