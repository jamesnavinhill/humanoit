// In-page mesh-2-hair run with target-head fitting (G-Lab groom): converts the
// chroma-keyed source groom with the upstream mesh-2-hair pipeline, fits it to
// the GNM head Target GLB and exports the fitted hair-card GLB in GNM native
// glTF coordinates (plus the physical preview geometry as a fallback).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { Mesh2HairPipeline } from '../../../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/Mesh2HairPipeline.ts';
import { createDefaultPipelineConfig } from '../../../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/presets.ts';
import { createGroomExportFilter } from '../../../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/serializers.ts';

const toB64 = (bytes: Uint8Array) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };

window.__hairResult = null;
try {
  const q = new URLSearchParams(location.search);
  const loader = new GLTFLoader();
  const source = await loader.loadAsync(q.get('source') ?? '/source.glb', '');
  const target = await loader.loadAsync(q.get('target') ?? '/target.glb', '');
  const group = q.get('group') ?? 'scalpOnly';
  target.scene.updateMatrixWorld(true);
  const t0 = performance.now();
  const pipeline = new Mesh2HairPipeline();
  pipeline.setSource(source.scene, 'source');
  const config = createDefaultPipelineConfig();
  const num = (k: string) => { const v = Number(q.get(k)); return Number.isFinite(v) && q.get(k) !== null && v > 0 ? v : undefined };
  const sc = num('strandCount'), seg = num('segments');
  if (sc) config.trace.strandCount = sc;
  if (seg) config.trace.segments = seg;
  // Close-up-safe coverage: dense dermal under-canopy, underfill refinement,
  // soft clumping and low root lift so the crown/hairline stays covered.
  config.trace.tipFlyaways = 0.0;
  config.trace.curlAmount = 0.12;
  config.trace.lockInternalDisarray = 0.35;
  config.trace.scalpUnderlayerRatio = 0.55;
  config.trace.underfillRefinement = 0.45;
  config.trace.volumeFill = 0.9;
  config.trace.clumping = 0.42;
  config.trace.lockRootLift = 0.3;
  config.trace.templeUnderlayerFill = 1.0;
  const out = pipeline.run(config);
  const tRun = performance.now() - t0;
  const targetSurface = pipeline.setTargetHead(target.scene, 'target');
  const tTarget = performance.now() - t0;
  const filter = createGroomExportFilter(group === 'allHair' ? 'allHair' : group === 'facialOnly' ? 'facialOnly' : 'scalpOnly');
  const preview = pipeline.buildPhysicalExportPreviewGeometries(config.geometry, filter, null, 'ue5InterchangeXZY');
  if (!preview) throw new Error('No fitted hair geometry');
  const tFit = performance.now() - t0;
  const raw = preview.hairGeometry;
  // Lean export geometry: position + normal + index only.
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', raw.getAttribute('position'));
  if (raw.getAttribute('normal')) geo.setAttribute('normal', raw.getAttribute('normal')); else geo.computeVertexNormals();
  if (raw.getIndex()) geo.setIndex(raw.getIndex());
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  const fitted = preview.payload.fittedTarget;
  const exporter = new GLTFExporter();
  const glb = await exporter.parseAsync(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x3a2a22, roughness: 0.62, metalness: 0, side: THREE.DoubleSide })), { binary: true, animations: [] });
  // Dark scalp under-cap: the target scalp mask triangles offset 2.6 mm along
  // their vertex pseudonormals so card gaps show hair-coloured scalp, not skin.
  let scalpGlb: ArrayBuffer | null = null;
  try {
    const scalpTris = targetSurface.triangles.filter(t => t.isScalp);
    const sp = new Float32Array(scalpTris.length * 9);
    const si = new Uint32Array(scalpTris.length * 3);
    const OFF = 0.0026;
    scalpTris.forEach((t: any, i: number) => {
      const pts = [[t.ax, t.ay, t.az, t.vnAx, t.vnAy, t.vnAz], [t.bx, t.by, t.bz, t.vnBx, t.vnBy, t.vnBz], [t.cx, t.cy, t.cz, t.vnCx, t.vnCy, t.vnCz]];
      pts.forEach((p, k) => { const o = i * 9 + k * 3; sp[o] = p[0] + p[3] * OFF; sp[o + 1] = p[1] + p[4] * OFF; sp[o + 2] = p[2] + p[5] * OFF; });
      si[i * 3] = i * 3; si[i * 3 + 1] = i * 3 + 1; si[i * 3 + 2] = i * 3 + 2;
    });
    const scalpGeo = new THREE.BufferGeometry();
    scalpGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    scalpGeo.setIndex(new THREE.BufferAttribute(si, 1));
    scalpGeo.computeVertexNormals();
    scalpGlb = await exporter.parseAsync(new THREE.Mesh(scalpGeo, new THREE.MeshStandardMaterial({ color: 0x2b1e17, roughness: 0.82, metalness: 0 })), { binary: true, animations: [] }) as ArrayBuffer;
  } catch (e) { (window as any).__scalpError = String((e as any)?.message ?? e); }
  let cards: any = null;
  try {
    const cardResult = pipeline.exportHairCardsGlbBytes({ geoConfig: config.geometry, allowedGroups: filter, hairCardsConfig: { targetCardCount: 1200, atlasSize: 2048, lengthSegments: 16, crossSegments: 2, alphaCutoff: 0.24, widthScale: 1.5 }, targetImportFrame: 'ue5InterchangeXZY' });
    cards = { bytes: cardResult.glbBytes.byteLength, filename: cardResult.filename, config: cardResult.config, metrics: cardResult.metrics, previewTransform: cardResult.previewTransform, atlases: Object.keys(cardResult.atlases ?? {}), cards: cardResult.cards.length };
    (window as any).__hairCards = toB64(cardResult.glbBytes);
  } catch (e) { cards = { error: String((e as any)?.message ?? e), stack: String((e as any)?.stack ?? '') }; }
  window.__hairResult = {
    ms: Math.round(performance.now() - t0), timings: {...out.timings, runMs: Math.round(tRun), targetMs: Math.round(tTarget), fitMs: Math.round(tFit)},
    strandCount: out.strands.strandCount, pointsPerStrand: out.strands.pointsPerStrand,
    groups: preview.payload.exportedGroupIds,
    target: { triangles: targetSurface.triangles.length, scalp: targetSurface.triangles.filter(t => t.isScalp).length },
    bbox: { min: box.min.toArray(), max: box.max.toArray() },
    hairVertices: geo.attributes.position.count, hairTriangles: (geo.index ? geo.index.count : 0) / 3,
    fitted: fitted ? { fittedScalpRootCount: fitted.fittedScalpRootCount, totalScalpRootCount: fitted.totalScalpRootCount, cmToNative: fitted.cmToNative, nativeToCm: fitted.nativeToCm, residuals: fitted.residuals } : null,
    metrics: preview.payload.metrics,
    cards,
    scalpTriangles: targetSurface.triangles.filter(t => t.isScalp).length,
    files: { 'hair_fitted.glb': toB64(new Uint8Array(glb as ArrayBuffer)), ...(scalpGlb ? { 'hair_scalp.glb': toB64(new Uint8Array(scalpGlb)) } : {}) },
  };
} catch (e) {
  (window as any).__hairResult = { error: String((e as any)?.message ?? e), stack: String((e as any)?.stack ?? '') };
}
