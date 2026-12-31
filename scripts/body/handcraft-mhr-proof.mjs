#!/usr/bin/env node
// Phase 2 proof: retarget all 64 Handcraft takes (both hands) onto the native
// MHR LOD1 GLB using Handcraft's own retarget adapter and the Canon v2
// 'handcraft' map (thumb_01..03 -> thumb1..3, thumb0/pinky0 at rest).
// Writes:
//   _ops/proof/mhr-v1/phase2/reports/handcraft_mhr_64_takes.json
//   apps/humanoit/public/body/mhr/handcraft_sample.json (Line, both hands)
//
// Run: node scripts/body/handcraft-mhr-proof.mjs
import {readFileSync, writeFileSync, mkdirSync, existsSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {CANON_MHR_ADAPTERS} from '../../src/rig/canon-mhr-adapters.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const humanRoot = resolve(root, '../..');
const handcraftRoot = process.env.HANDCRAFT_ROOT
  ? resolve(process.env.HANDCRAFT_ROOT)
  : resolve(root, '../../../../TOOLS/asset-pipeline/handcraft');
const glbPath = process.env.MHR_GLB
  ? resolve(process.env.MHR_GLB)
  : resolve(humanRoot, '_ops/proof/mhr-v1/phase1/glb/mhr_body_lod1.glb');
const proofDir = resolve(humanRoot, '_ops/proof/mhr-v1/phase2/reports');
if (!existsSync(glbPath)) throw new Error('Missing MHR GLB: ' + glbPath);
if (!existsSync(resolve(handcraftRoot, 'library/hands.glb'))) throw new Error('Missing Handcraft library: ' + handcraftRoot);

const {unpack} = await import(pathToFileURL(resolve(handcraftRoot, 'retarget/glb.js')).href);
const {adapter} = await import(pathToFileURL(resolve(handcraftRoot, 'retarget/adapter.js')).href);
const bank = unpack(readFileSync(resolve(handcraftRoot, 'library/hands.glb')));
const destination = unpack(readFileSync(glbPath));
const catalog = JSON.parse(readFileSync(resolve(handcraftRoot, 'library/catalog.json'), 'utf8'));
const spec = CANON_MHR_ADAPTERS.handcraft;

function mapFor(side) {
  return Object.fromEntries(Object.entries(spec.externalToNative)
    .filter(([ext]) => ext.endsWith('_' + side))
    .map(([ext, native]) => [ext, native]));
}
function quatAngleDeg(q0, v, off) {
  let dot = Math.abs(q0[0]*v[off] + q0[1]*v[off+1] + q0[2]*v[off+2] + q0[3]*v[off+3]);
  return 2 * Math.acos(Math.min(1, dot)) * 180 / Math.PI;
}
function motionRange(values) {
  let max = 0;
  const q0 = [values[0], values[1], values[2], values[3]];
  for (let i = 4; i < values.length; i += 4) max = Math.max(max, quatAngleDeg(q0, values, i));
  return +max.toFixed(3);
}
const nodeName = (id) => destination.doc.nodes[id]?.name || String(id);

const report = {
  schema: 'canon-handcraft-mhr-proof/1',
  glb: glbPath.replace(/\\/g, '/'),
  handcraft_root: handcraftRoot.replace(/\\/g, '/'),
  map: spec.externalToNative,
  takes_expected: catalog.takes.length,
  sides: {},
  sample: null,
};
let sample = null;
for (const side of ['l', 'r']) {
  const map = mapFor(side);
  const a = adapter(bank, destination, side, {map, fit: true});
  const sideReport = {mapped_names: a.names, takes_ok: 0, takes_failed: [], keys_per_take: {}, thumb_ranges: {}, sample: {}};
  for (const take of catalog.takes) {
    const clipName = take.handClips?.[side];
    try {
      if (!clipName) throw new Error('no hand clip for side ' + side);
      const clip = a.track(clipName, true);
      if (clip.keys.length !== 16) throw new Error('expected 16 keys (15 fingers + wrist), got ' + clip.keys.length);
      sideReport.takes_ok += 1;
      const keyNames = clip.keys.map((k) => nodeName(k.node));
      sideReport.keys_per_take[take.id] = keyNames;
      const thumb = {};
      for (const key of clip.keys) {
        const name = nodeName(key.node);
        if (/thumb/.test(name)) thumb[name] = motionRange(key.values);
      }
      sideReport.thumb_ranges[take.id] = thumb;
      if (take.id === 'Line') {
        sideReport.sample = {
          clip: clip.name,
          keys: clip.keys.map((k) => ({
            native: nodeName(k.node),
            frames: k.times.length,
            times: Array.from(k.times, (t) => +Number(t).toFixed(5)),
            values: Array.from(k.values, (v) => +Number(v).toFixed(6)),
          })),
          thumb_range_deg: thumb,
          source_times: Array.from(clip.keys[0].times, (t) => +Number(t).toFixed(5)),
        };
        if (!sample) sample = {schema: 'canon-handcraft-mhr-sample/1', take: 'Line', label: take.label, group: take.group, fps: catalog.rate, hands: {}};
        sample.take_id = take.id;
        sample.label = take.label;
        sample.group = take.group;
        sample.fps = catalog.rate;
        sample.frames = clip.keys[0].times.length;
        sample.duration = +Number(clip.keys[0].times.at(-1)).toFixed(5);
        sample.hands[side] = {clip: clip.name, mask: 'fingers+wrist', tracks: sideReport.sample.keys};
      }
    } catch (error) {
      sideReport.takes_failed.push({take: take.id, error: String(error?.message || error)});
    }
  }
  report.sides[side] = sideReport;
  console.log(side, 'ok', sideReport.takes_ok, '/', catalog.takes.length, 'failed', sideReport.takes_failed.length);
}
report.take_count = catalog.takes.length;
report.total_ok = report.sides.l.takes_ok + report.sides.r.takes_ok;
report.total_expected = catalog.takes.length * 2;
report.total_failed = report.sides.l.takes_failed.length + report.sides.r.takes_failed.length;
report.ok = report.total_failed === 0 && report.total_ok === report.total_expected;
report.line_thumb_ranges = {l: report.sides.l.thumb_ranges.Line, r: report.sides.r.thumb_ranges.Line};
mkdirSync(proofDir, {recursive: true});
writeFileSync(resolve(proofDir, 'handcraft_mhr_64_takes.json'), JSON.stringify(report, null, 2));
if (sample) {
  const pubDir = resolve(root, 'public/body/mhr');
  mkdirSync(pubDir, {recursive: true});
  writeFileSync(resolve(pubDir, 'handcraft_sample.json'), JSON.stringify(sample));
  console.log('wrote sample', resolve(pubDir, 'handcraft_sample.json'), JSON.stringify(sample).length, 'bytes');
}
console.log('RESULT', report.total_ok, '/', report.total_expected, 'ok =', report.ok);
if (!report.ok) process.exitCode = 1;
