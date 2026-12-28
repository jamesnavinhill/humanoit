// In-page mesh-2-hair run: loads a GLB, runs convertMeshToHair, exports
// groom.json / groom.obj / groom.abc / hair.glb / mannequin.glb, then posts
// the results back through window.__hairResult (base64) for Playwright.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { convertMeshToHair } from '../../../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/Mesh2HairPipeline.ts';
import { serializeStrandCloudToJSON, serializeStrandCloudToBlenderOBJ } from '../../../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/serializers.ts';
import { serializeStrandCloudToAlembicBytes } from '../../../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/alembicExporter.ts';

const toB64 = (bytes: Uint8Array) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };

window.__hairResult = null;
try {
  const loader = new GLTFLoader();
  const inputUrl = new URLSearchParams(location.search).get('input') ?? '/input.glb';
  const gltf = await loader.loadAsync(inputUrl, '');
  const t0 = Date.now();
  const out = convertMeshToHair(gltf.scene, {}, 'model');
  const exporter = new GLTFExporter();
  const hairGlb = await exporter.parseAsync(new THREE.Mesh(out.hairGeometry, new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.6 })), { binary: true, animations: [] });
  const manGlb = await exporter.parseAsync(new THREE.Mesh(out.mannequinGeometry, new THREE.MeshStandardMaterial({ color: 0xd9b8a6, roughness: 0.65 })), { binary: true, animations: [] });
  (window as any).__hairResult = {
    ms: Date.now() - t0,
    timings: out.timings,
    strandCount: out.strands.strandCount,
    pointsPerStrand: out.strands.pointsPerStrand,
    files: {
      'groom.json': toB64(new TextEncoder().encode(JSON.stringify(serializeStrandCloudToJSON(out.strands, out.surface, 100000, out.volume)))),
      'groom.obj': toB64(new TextEncoder().encode(serializeStrandCloudToBlenderOBJ(out.strands, out.volume))),
      'groom.abc': toB64(new Uint8Array(serializeStrandCloudToAlembicBytes(out.strands, {}))),
      'hair.glb': toB64(new Uint8Array(hairGlb as ArrayBuffer)),
      'mannequin.glb': toB64(new Uint8Array(manGlb as ArrayBuffer)),
    },
  };
} catch (e) {
  (window as any).__hairResult = { error: String((e as any)?.message ?? e) };
}

