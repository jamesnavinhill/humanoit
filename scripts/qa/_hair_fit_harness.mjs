// scripts/qa/_hair_fit_browser.ts
import * as THREE11 from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/Mesh2HairPipeline.ts
import * as THREE10 from "three";

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/presets.ts
function createDefaultPipelineConfig() {
  return {
    segmentation: {
      characterArchetype: "auto",
      hairstyleType: "auto",
      facialHairMode: "auto",
      enableScalpHair: "auto",
      enableMustache: "auto",
      enableBeard: "auto",
      enableStubble: "auto",
      enableEyebrows: "auto",
      customRootPoints: null,
      templeUnderlayerFill: 0.85,
      useChromaKey: true,
      chromaThreshold: 0.14,
      chromaSpillSuppression: 0.92,
      useAccessoryKey: true,
      accessoryThreshold: 0.16,
      manualTriangleOverrides: null,
      manualOverrideVersion: 0
    },
    trace: {
      generationMethod: "macroLocks",
      seed: 1337,
      strandCount: 11500,
      strandLength: 0.215,
      segments: 20,
      rootDepth: 0.88,
      volumeFill: 0.78,
      autoCleanInterior: true,
      underfillRefinement: 0,
      scalpUnderlayerRatio: 0.3,
      rootShingling: 0.82,
      silhouetteLock: 0.8,
      clumping: 0.56,
      lockRoundness: 0.64,
      lockInternalDisarray: 0.52,
      lockRootLift: 0.45,
      mustacheStrandCount: 3800,
      mustacheLengthScale: 1,
      mustacheWidthScale: 1,
      mustacheExitAngleDeg: 14.5,
      mustacheWingSweep: 0.55,
      mustacheLayerFill: 0.82,
      mustacheDensityScale: 1,
      beardStrandCount: 2600,
      beardLengthScale: 1,
      beardWidthScale: 1,
      beardWaveAmount: 0.22,
      beardSilhouetteLock: 0.8,
      stubbleStrandCount: 3200,
      stubbleLengthScale: 1,
      stubbleWidthScale: 1,
      eyebrowStrandCount: 950,
      eyebrowLengthScale: 1,
      eyebrowWidthScale: 1,
      curlAmount: 0.16,
      curlFrequency: 2.2,
      tipFlyaways: 0.14,
      textureMode: "alongStrand",
      textureFlowWeight: 0.55
    },
    geometry: {
      geometryType: "vLocks",
      strandWidth: 0.0165,
      facialStrandWidth: 42e-4,
      physicalFiberDiameterMm: 0.1,
      tipTaperPower: 0.68
    },
    shader: {
      normalTransfer: 0.76,
      anisotropyStrength: 0.74,
      specularSharpness: 38,
      rimTransmission: 0.52,
      rootAO: 0.64,
      strandVariation: 0.14,
      colorSaturation: 1.08,
      fiberMicroDetail: 0.76
    }
  };
}

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/groomExportContract.ts
import * as THREE3 from "three";

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/serializers.ts
var GROOM_GROUP_NAMES = {
  0: "head_hair",
  1: "mustache",
  2: "beard",
  3: "stubble",
  4: "eyebrows"
};
var ALL_GROOM_GROUP_IDS = [0, 1, 2, 3, 4];
var DEFAULT_GROOM_NECK_ELEVATION_CM = 150;
function createDefaultGroomExportTransform() {
  return {
    scale: 1,
    offsetXCm: 0,
    offsetYCm: 0,
    offsetZCm: 0
  };
}
function sanitizeGroomExportTransform(transform) {
  if (!transform) {
    return createDefaultGroomExportTransform();
  }
  const rawScale = Number(transform.scale);
  const scale = Number.isFinite(rawScale) ? Math.min(10, Math.max(0.05, rawScale)) : 1;
  const clampOffset = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(1e3, Math.max(-1e3, n)) : 0;
  };
  return {
    scale,
    offsetXCm: clampOffset(transform.offsetXCm),
    offsetYCm: clampOffset(transform.offsetYCm),
    offsetZCm: clampOffset(transform.offsetZCm)
  };
}
function isIdentityGroomExportTransform(transform) {
  if (!transform) return true;
  const clean = sanitizeGroomExportTransform(transform);
  return Math.abs(clean.scale - 1) < 1e-6 && Math.abs(clean.offsetXCm) < 1e-6 && Math.abs(clean.offsetYCm) < 1e-6 && Math.abs(clean.offsetZCm) < 1e-6;
}
function createGroomExportFilter(preset = "allHair") {
  if (preset === "scalpOnly") {
    return {
      preset: "scalpOnly",
      headHair: true,
      mustache: false,
      beard: false,
      stubble: false,
      eyebrows: false,
      includeMannequin: false
    };
  }
  if (preset === "facialOnly") {
    return {
      preset: "facialOnly",
      headHair: false,
      mustache: true,
      beard: true,
      stubble: true,
      eyebrows: true,
      includeMannequin: false
    };
  }
  return {
    preset: "allHair",
    headHair: true,
    mustache: true,
    beard: true,
    stubble: true,
    eyebrows: true,
    includeMannequin: false
  };
}
function resolveExportAllowedGroupIds(filter) {
  if (!filter) return null;
  if (Array.isArray(filter)) {
    const clean = /* @__PURE__ */ new Set();
    for (let i = 0; i < filter.length; i++) {
      const id = filter[i];
      if (Number.isInteger(id) && id >= 0 && id <= 4) {
        clean.add(id);
      }
    }
    return clean;
  }
  const f = filter;
  if (f.preset === "scalpOnly") {
    return /* @__PURE__ */ new Set([0]);
  }
  const allowed = /* @__PURE__ */ new Set();
  if (f.headHair) allowed.add(0);
  if (f.mustache) allowed.add(1);
  if (f.beard) allowed.add(2);
  if (f.stubble) allowed.add(3);
  if (f.eyebrows) allowed.add(4);
  return allowed;
}
function resolveExportGroupIdList(filter) {
  const set = resolveExportAllowedGroupIds(filter);
  if (!set) return [...ALL_GROOM_GROUP_IDS];
  return Array.from(set).sort((a, b) => a - b);
}
function round5(n) {
  return Math.round(n * 1e5) / 1e5;
}
function exactF32Number(n) {
  const f = Math.fround(n);
  return Number.isFinite(f) ? Number(f.toPrecision(9)) : 0;
}
function sanitizeUnfittedExportFrame(frame) {
  return frame === "sourceMesh" ? "sourceMesh" : "metaHumanApprox";
}
function sanitizeSourceMeshFrame(frame) {
  if (!frame) return null;
  const s = Number(frame.normalizationScale);
  const o = frame.normalizationOffset;
  if (!Number.isFinite(s) || s <= 0 || !Array.isArray(o) || o.length !== 3) {
    return null;
  }
  const ox = Number(o[0]);
  const oy = Number(o[1]);
  const oz = Number(o[2]);
  if (!Number.isFinite(ox) || !Number.isFinite(oy) || !Number.isFinite(oz)) {
    return null;
  }
  return { normalizationScale: s, normalizationOffset: [ox, oy, oz] };
}
function createCoordinateTransformer(coordinateSpace, volume, rawExportTransform, options = {}) {
  const sourceFrame = sanitizeSourceMeshFrame(options.sourceMeshFrame);
  if (sourceFrame) {
    return createSourceMeshCoordinateTransformer(
      coordinateSpace,
      volume,
      rawExportTransform,
      sourceFrame,
      options.importFrame ?? DEFAULT_TARGET_IMPORT_FRAME
    );
  }
  const exportTransform = sanitizeGroomExportTransform(rawExportTransform);
  const { scale, offsetXCm, offsetYCm, offsetZCm } = exportTransform;
  const isIdentity = isIdentityGroomExportTransform(exportTransform);
  const faceUnit = volume ? Math.max(0.16, volume.semantics.faceUnit) : 0.42;
  const metersPerNormalizedUnit = 0.074 / faceUnit;
  const baseCmPerNormalizedUnit = metersPerNormalizedUnit * 100;
  const [pivotX, pivotY, pivotZ] = resolveAnatomicalNeckPivot(volume);
  const computeSphericalRootUV = createSphericalRootUVSampler(volume);
  const transformPointToUE5Cm = (x, y, z) => {
    const localFwdCm = (z - pivotZ) * baseCmPerNormalizedUnit;
    const localRightCm = -(x - pivotX) * baseCmPerNormalizedUnit;
    const localUpCm = (y - pivotY) * baseCmPerNormalizedUnit;
    return [
      localFwdCm * scale + offsetXCm,
      localRightCm * scale + offsetYCm,
      DEFAULT_GROOM_NECK_ELEVATION_CM + localUpCm * scale + offsetZCm
    ];
  };
  const transformPointToThreePreview = (x, y, z) => {
    if (isIdentity) {
      return [x, y, z];
    }
    const invCm = 1 / baseCmPerNormalizedUnit;
    return [
      pivotX + (x - pivotX) * scale - offsetYCm * invCm,
      pivotY + (y - pivotY) * scale + offsetZCm * invCm,
      pivotZ + (z - pivotZ) * scale + offsetXCm * invCm
    ];
  };
  if (coordinateSpace === "threeYUpNormalized") {
    return {
      transformPoint: (x, y, z) => {
        if (isIdentity) {
          return [round5(x), round5(y), round5(z)];
        }
        const [tx, ty, tz] = transformPointToThreePreview(x, y, z);
        return [round5(tx), round5(ty), round5(tz)];
      },
      transformPointToUE5Cm,
      transformPointToThreePreview,
      transformVector: (vx, vy, vz) => [round5(vx), round5(vy), round5(vz)],
      lengthScale: scale,
      unitScaleToMeters: metersPerNormalizedUnit,
      baseCmPerNormalizedUnit,
      pivotThree: [pivotX, pivotY, pivotZ],
      exportTransform,
      unfittedFrame: "metaHumanApprox",
      computeSphericalRootUV
    };
  }
  const isUeCm = coordinateSpace === "ue5MetaHumanCentimeters";
  const baseMult = isUeCm ? baseCmPerNormalizedUnit : metersPerNormalizedUnit;
  const mult = baseMult * scale;
  const unitFromCm = isUeCm ? 1 : 0.01;
  if (isUeCm) {
    return {
      transformPoint: (x, y, z) => {
        const [ux, uy, uz] = transformPointToUE5Cm(x, y, z);
        return [round5(ux), round5(uy), round5(uz)];
      },
      transformPointToUE5Cm,
      transformPointToThreePreview,
      transformVector: (vx, vy, vz) => [
        round5(vz),
        round5(-vx),
        round5(vy)
      ],
      lengthScale: mult,
      unitScaleToMeters: 0.01,
      baseCmPerNormalizedUnit,
      pivotThree: [pivotX, pivotY, pivotZ],
      exportTransform,
      unfittedFrame: "metaHumanApprox",
      computeSphericalRootUV
    };
  }
  const baseZOffset = DEFAULT_GROOM_NECK_ELEVATION_CM * unitFromCm;
  const dxOffset = -offsetYCm * unitFromCm;
  const dyOffset = -offsetXCm * unitFromCm;
  const dzOffset = baseZOffset + offsetZCm * unitFromCm;
  return {
    transformPoint: (x, y, z) => [
      round5((x - pivotX) * mult + dxOffset),
      round5(-(z - pivotZ) * mult + dyOffset),
      round5((y - pivotY) * mult + dzOffset)
    ],
    transformPointToUE5Cm,
    transformPointToThreePreview,
    transformVector: (vx, vy, vz) => [
      round5(vx),
      round5(-vz),
      round5(vy)
    ],
    lengthScale: mult,
    unitScaleToMeters: 1,
    baseCmPerNormalizedUnit,
    pivotThree: [pivotX, pivotY, pivotZ],
    exportTransform,
    unfittedFrame: "metaHumanApprox",
    computeSphericalRootUV
  };
}
function resolveAnatomicalNeckPivot(volume) {
  if (!volume) return [0, 0.25, 0];
  const sem = volume.semantics;
  return [sem.noseTip[0], sem.chinY - sem.faceUnit * 0.28, sem.craniumCenter[2]];
}
function createSphericalRootUVSampler(volume) {
  const cranCx = volume ? volume.semantics.craniumCenter[0] : 0;
  const cranCy = volume ? volume.semantics.craniumCenter[1] : 1.05;
  const cranCz = volume ? volume.semantics.craniumCenter[2] : 0;
  return (x, y, z) => {
    const dx = x - cranCx;
    const dy = y - cranCy;
    const dz = z - cranCz;
    const r = Math.hypot(dx, dy, dz) || 1;
    const u = 0.5 + Math.atan2(dx, dz) / (Math.PI * 2);
    const v = 0.5 + Math.asin(Math.max(-1, Math.min(1, dy / r))) / Math.PI;
    return [round5(u), round5(v)];
  };
}
var SOURCE_GLTF_UNIT_TO_CM = 100;
function createSourceMeshCoordinateTransformer(coordinateSpace, volume, rawExportTransform, sourceFrame, importFrame) {
  const exportTransform = sanitizeGroomExportTransform(rawExportTransform);
  const { scale, offsetXCm, offsetYCm, offsetZCm } = exportTransform;
  const isIdentity = isIdentityGroomExportTransform(exportTransform);
  const normScale = sourceFrame.normalizationScale;
  const [normOffX, normOffY, normOffZ] = sourceFrame.normalizationOffset;
  const baseCmPerNormalizedUnit = SOURCE_GLTF_UNIT_TO_CM / normScale;
  const [pivotX, pivotY, pivotZ] = resolveAnatomicalNeckPivot(volume);
  const computeSphericalRootUV = createSphericalRootUVSampler(volume);
  const isXForward = importFrame === "ue5XForwardZNegXY";
  const gltfToUE5 = (gx, gy, gz) => isXForward ? [gz, -gx, gy] : [gx, gz, gy];
  const cmToNormalized = normScale / SOURCE_GLTF_UNIT_TO_CM;
  const offsetNormX = (isXForward ? -offsetYCm : offsetXCm) * cmToNormalized;
  const offsetNormY = offsetZCm * cmToNormalized;
  const offsetNormZ = (isXForward ? offsetXCm : offsetYCm) * cmToNormalized;
  const transformPointToUE5Cm = (x, y, z) => {
    const sx = (pivotX + (x - pivotX) * scale) / normScale - normOffX;
    const sy = (pivotY + (y - pivotY) * scale) / normScale - normOffY;
    const sz = (pivotZ + (z - pivotZ) * scale) / normScale - normOffZ;
    const [ux, uy, uz] = gltfToUE5(sx, sy, sz);
    return [
      ux * SOURCE_GLTF_UNIT_TO_CM + offsetXCm,
      uy * SOURCE_GLTF_UNIT_TO_CM + offsetYCm,
      uz * SOURCE_GLTF_UNIT_TO_CM + offsetZCm
    ];
  };
  const transformPointToThreePreview = (x, y, z) => {
    if (isIdentity) {
      return [x, y, z];
    }
    return [
      pivotX + (x - pivotX) * scale + offsetNormX,
      pivotY + (y - pivotY) * scale + offsetNormY,
      pivotZ + (z - pivotZ) * scale + offsetNormZ
    ];
  };
  const shared = {
    transformPointToUE5Cm,
    transformPointToThreePreview,
    baseCmPerNormalizedUnit,
    pivotThree: [pivotX, pivotY, pivotZ],
    exportTransform,
    unfittedFrame: "sourceMesh",
    sourceImportFrame: importFrame,
    computeSphericalRootUV
  };
  if (coordinateSpace === "threeYUpNormalized") {
    return {
      ...shared,
      transformPoint: (x, y, z) => {
        const [tx, ty, tz] = transformPointToThreePreview(x, y, z);
        return [round5(tx), round5(ty), round5(tz)];
      },
      transformVector: (vx, vy, vz) => [round5(vx), round5(vy), round5(vz)],
      lengthScale: scale,
      unitScaleToMeters: 1 / normScale
    };
  }
  if (coordinateSpace === "ue5MetaHumanCentimeters") {
    return {
      ...shared,
      transformPoint: (x, y, z) => {
        const [ux, uy, uz] = transformPointToUE5Cm(x, y, z);
        return [round5(ux), round5(uy), round5(uz)];
      },
      transformVector: (vx, vy, vz) => {
        const [ux, uy, uz] = gltfToUE5(vx, vy, vz);
        return [round5(ux), round5(uy), round5(uz)];
      },
      lengthScale: baseCmPerNormalizedUnit * scale,
      unitScaleToMeters: 0.01
    };
  }
  return {
    ...shared,
    transformPoint: (x, y, z) => {
      const [ux, uy, uz] = transformPointToUE5Cm(x, y, z);
      return [round5(-uy * 0.01), round5(-ux * 0.01), round5(uz * 0.01)];
    },
    transformVector: (vx, vy, vz) => {
      const [ux, uy, uz] = gltfToUE5(vx, vy, vz);
      return [round5(-uy), round5(-ux), round5(uz)];
    },
    lengthScale: baseCmPerNormalizedUnit * 0.01 * scale,
    unitScaleToMeters: 1
  };
}
function serializeStrandCloudToJSON(cloud, surface, maxStrands = 1e5, volume, coordinateSpace = "blenderZUpMeters", baseStrandWidth = 0.0165, allowedGroups, exportTransform, options = {}) {
  const cleanTransform = sanitizeGroomExportTransform(exportTransform);
  const tipTaperPower = options.tipTaperPower ?? 0.68;
  const facialStrandWidth = options.facialStrandWidth ?? 42e-4;
  const sourceMeshFrame = options.targetHead ? null : options.sourceMeshFrame ?? null;
  const unified = buildUnifiedGroomExportPayload(cloud, {
    volume,
    targetHead: options.targetHead,
    referenceAnchors: options.referenceAnchors,
    targetImportFrame: options.targetImportFrame,
    sourceMeshFrame,
    allowedGroups,
    exportTransform: cleanTransform,
    baseStrandWidth,
    facialStrandWidth,
    physicalFiberDiameterMm: options.physicalFiberDiameterMm,
    tipTaperPower
  });
  const xf = createCoordinateTransformer(
    coordinateSpace,
    volume,
    cleanTransform,
    { sourceMeshFrame, importFrame: unified.targetImportFrame }
  );
  const ptsCount = cloud.pointsPerStrand;
  const strands = [];
  const groupCounts = [0, 0, 0, 0, 0];
  const guideCounts = [0, 0, 0, 0, 0];
  const cmToOutWidth = coordinateSpace === "ue5MetaHumanCentimeters" ? 1 : coordinateSpace === "blenderZUpMeters" ? 0.01 : options.targetHead ? 1 / options.targetHead.unitToCm : 1 / Math.max(1e-4, xf.baseCmPerNormalizedUnit);
  const appendCurveSet = (set, maxCount) => {
    const stride = set.curveCount > maxCount ? Math.ceil(set.curveCount / maxCount) : 1;
    for (let c = 0; c < set.curveCount; c += stride) {
      const s = set.sourceStrandIndices[c];
      const srcBase = s * ptsCount * 3;
      const vtxBase = c * ptsCount;
      const groupId = set.groups[c];
      const isGuide = set.guideFlags[c];
      if (isGuide === 1) {
        guideCounts[groupId]++;
      } else {
        groupCounts[groupId]++;
      }
      const points = new Array(ptsCount * 3);
      const colorsLinear = new Array(ptsCount * 3);
      for (let p = 0; p < ptsCount; p++) {
        const p3 = (vtxBase + p) * 3;
        if (coordinateSpace === "ue5MetaHumanCentimeters") {
          points[p * 3] = exactF32Number(set.ue5PositionsCm[p3]);
          points[p * 3 + 1] = exactF32Number(set.ue5PositionsCm[p3 + 1]);
          points[p * 3 + 2] = exactF32Number(set.ue5PositionsCm[p3 + 2]);
        } else if (coordinateSpace === "blenderZUpMeters") {
          points[p * 3] = exactF32Number(set.blenderPositionsM[p3]);
          points[p * 3 + 1] = exactF32Number(set.blenderPositionsM[p3 + 1]);
          points[p * 3 + 2] = exactF32Number(set.blenderPositionsM[p3 + 2]);
        } else {
          points[p * 3] = exactF32Number(set.previewPositions[p3]);
          points[p * 3 + 1] = exactF32Number(set.previewPositions[p3 + 1]);
          points[p * 3 + 2] = exactF32Number(set.previewPositions[p3 + 2]);
        }
        colorsLinear[p * 3] = exactF32Number(set.rgb[p3]);
        colorsLinear[p * 3 + 1] = exactF32Number(set.rgb[p3 + 1]);
        colorsLinear[p * 3 + 2] = exactF32Number(set.rgb[p3 + 2]);
      }
      const rootU = exactF32Number(set.uv[c * 2]);
      const rootV = exactF32Number(set.uv[c * 2 + 1]);
      const [pnx, pny, pnz] = xf.transformVector(
        cloud.proxyNormals[srcBase],
        cloud.proxyNormals[srcBase + 1],
        cloud.proxyNormals[srcBase + 2]
      );
      const widthCm = exactF32Number(set.rootWidthCm[c]);
      const widthOut = exactF32Number(set.rootWidthCm[c] * cmToOutWidth);
      strands.push({
        groom_group_id: groupId,
        groom_guide: isGuide,
        groom_width: widthOut,
        groom_width_cm: widthCm,
        tipTaperPower,
        clumpId: round5(cloud.pointMeta[srcBase + 1]),
        groom_root_uv: [rootU, rootV],
        rootOrigin: [points[0], points[1], points[2]],
        rootColorLinear: [
          colorsLinear[0],
          colorsLinear[1],
          colorsLinear[2]
        ],
        colorsLinear,
        rootProxyNormal: [pnx, pny, pnz],
        points
      });
    }
  };
  appendCurveSet(unified.guides, maxStrands);
  appendCurveSet(unified.renderStrands, maxStrands);
  const renderOutCount = groupCounts.reduce((a, b) => a + b, 0);
  const guideOutCount = guideCounts.reduce((a, b) => a + b, 0);
  return {
    format: "mesh2hair.curves.v3",
    generator: "mesh2hair",
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    sourceName: surface?.name ?? "unknown",
    coordinateSpace,
    unitScaleToMeters: coordinateSpace === "ue5MetaHumanCentimeters" ? 0.01 : coordinateSpace === "blenderZUpMeters" ? 1 : options.targetHead ? options.targetHead.unitToMeters : xf.unitScaleToMeters,
    generationMethod: cloud.resolvedGenerationMethod,
    exportedGroupIds: unified.exportedGroupIds,
    exportTransform: {
      // Full precision: these are the values baked into the points, needed to invert the placement exactly
      scale: cleanTransform.scale,
      offsetCm: [
        cleanTransform.offsetXCm,
        cleanTransform.offsetYCm,
        cleanTransform.offsetZCm
      ],
      pivotZCm: unified.pivotZCm,
      axes: "UE5_Z_UP_CM (+X Forward, +Y Right, +Z Up)",
      ...options.targetHead ? {
        targetHeadName: options.targetHead.name,
        ...options.referenceAnchors ? {
          referenceHeadName: options.referenceAnchors.referenceName,
          referenceTopologyHash: options.referenceAnchors.referenceTopologyHash
        } : {},
        ...unified.metrics.transferMode ? { transferMode: unified.metrics.transferMode } : {},
        targetImportFrame: unified.targetImportFrame,
        ...unified.metrics.targetResiduals ? { targetResiduals: unified.metrics.targetResiduals } : {}
      } : {
        unfittedFrame: xf.unfittedFrame,
        ...xf.sourceImportFrame ? { sourceImportFrame: xf.sourceImportFrame } : {},
        baseCmPerNormalizedUnit: xf.baseCmPerNormalizedUnit,
        pivotNormalized: [
          xf.pivotThree[0],
          xf.pivotThree[1],
          xf.pivotThree[2]
        ],
        pivotUE5Cm: xf.transformPointToUE5Cm(...xf.pivotThree)
      }
    },
    semantics: volume ? {
      resolvedArchetype: volume.semantics.resolvedArchetype ?? "auto",
      resolvedHairstyle: volume.semantics.resolvedHairstyle ?? "shortMedium",
      resolvedFacialHair: volume.semantics.resolvedFacialHair ?? "none",
      macroLockCount: volume.macroLocks?.locks?.length ?? 0
    } : void 0,
    groomGroups: [0, 1, 2, 3, 4].map((id) => ({
      id,
      name: GROOM_GROUP_NAMES[id],
      count: groupCounts[id],
      guideCount: guideCounts[id]
    })),
    strandCount: renderOutCount,
    renderStrandCount: renderOutCount,
    guideStrandCount: guideOutCount,
    exportedStrandCount: strands.length,
    pointsPerStrand: ptsCount,
    tipTaperPower,
    normalization: surface ? {
      scale: surface.normalizationScale,
      offset: [
        surface.normalizationOffset[0],
        surface.normalizationOffset[1],
        surface.normalizationOffset[2]
      ]
    } : void 0,
    strands
  };
}
function serializeStrandCloudToBlenderOBJ(cloud, volume, coordinateSpace = "blenderZUpMeters", sourceName = "model", allowedGroups, exportTransform, targetHead, targetImportFrame, referenceAnchors, sourceMeshFrame) {
  const { pointsPerStrand } = cloud;
  const cleanTransform = sanitizeGroomExportTransform(exportTransform);
  const unified = buildUnifiedGroomExportPayload(cloud, {
    volume,
    targetHead,
    referenceAnchors,
    targetImportFrame,
    sourceMeshFrame: targetHead ? null : sourceMeshFrame,
    allowedGroups,
    exportTransform: cleanTransform
  });
  const buckets = /* @__PURE__ */ new Map();
  const collectSet = (set, role) => {
    for (let c = 0; c < set.curveCount; c++) {
      const gid = set.groups[c];
      const gName = GROOM_GROUP_NAMES[gid] ?? "head_hair";
      const objName = `groom_${gName}_${role}`;
      let bucket = buckets.get(objName);
      if (!bucket) {
        bucket = { set, curveIndices: [] };
        buckets.set(objName, bucket);
      }
      bucket.curveIndices.push(c);
    }
  };
  collectSet(unified.renderStrands, "strands");
  collectSet(unified.guides, "guides");
  const lines = [
    "# Mesh2Hair \u2014 Standard Blender / DCC Polyline Hair Curves (.OBJ)",
    `# Source: ${sourceName} | Visible Strands: ${unified.renderStrands.curveCount} | Separate Guides: ${unified.guides.curveCount} | Points/Strand: ${pointsPerStrand}`,
    `# Coordinate Space: ${coordinateSpace} (Blender: File -> Import -> Wavefront .obj, Forward: -Y, Up: Z, then Object -> Convert -> Curve)`,
    `# UE5 Export Transform (Z-Up cm): scale=${round5(cleanTransform.scale)}, offsetCm=[${round5(cleanTransform.offsetXCm)}, ${round5(cleanTransform.offsetYCm)}, ${round5(cleanTransform.offsetZCm)}] (+X Fwd, +Y Right, +Z Up)`,
    `# Placement: ${targetHead ? `fitted to Target GLB ${targetHead.name} (frame=${unified.targetImportFrame})` : unified.unfittedFrame === "sourceMesh" ? `source mesh coordinates (glTF meters, frame=${unified.targetImportFrame})` : "approximate MetaHuman scale (unfitted heuristic)"}`,
    ""
  ];
  let globalVertOffset = 1;
  for (const [objName, { set, curveIndices }] of buckets) {
    if (curveIndices.length === 0) continue;
    lines.push(`o ${objName}`);
    lines.push(`g ${objName}`);
    const polyLines = [];
    for (let i = 0; i < curveIndices.length; i++) {
      const c = curveIndices[i];
      const vtxBase = c * pointsPerStrand;
      const vIndices = new Array(pointsPerStrand);
      for (let p = 0; p < pointsPerStrand; p++) {
        const p3 = (vtxBase + p) * 3;
        let tx;
        let ty;
        let tz;
        if (coordinateSpace === "ue5MetaHumanCentimeters") {
          tx = round5(set.ue5PositionsCm[p3]);
          ty = round5(set.ue5PositionsCm[p3 + 1]);
          tz = round5(set.ue5PositionsCm[p3 + 2]);
        } else if (coordinateSpace === "blenderZUpMeters") {
          tx = round5(set.blenderPositionsM[p3]);
          ty = round5(set.blenderPositionsM[p3 + 1]);
          tz = round5(set.blenderPositionsM[p3 + 2]);
        } else {
          tx = round5(set.previewPositions[p3]);
          ty = round5(set.previewPositions[p3 + 1]);
          tz = round5(set.previewPositions[p3 + 2]);
        }
        lines.push(`v ${tx} ${ty} ${tz}`);
        vIndices[p] = globalVertOffset++;
      }
      polyLines.push(`l ${vIndices.join(" ")}`);
    }
    for (let i = 0; i < polyLines.length; i++) {
      lines.push(polyLines[i]);
    }
    lines.push("");
  }
  return lines.join("\n");
}
function buildBlenderMetaHumanPythonScript(jsonFilename, abcFilename, locale = "en", allowedGroups, exportTransform, unfittedFrame) {
  const isRu = locale === "ru";
  const allowedGroupIds = resolveExportGroupIdList(allowedGroups);
  const allowedGroupNames = allowedGroupIds.map((id) => `${id}:${GROOM_GROUP_NAMES[id] ?? id}`).join(", ");
  const cleanTransform = sanitizeGroomExportTransform(exportTransform);
  const isSourceFrame = unfittedFrame === "sourceMesh";
  const xfPlacement = isSourceFrame ? "source mesh coordinates (glTF meters, original origin), pivot = anatomical neck" : `pivot Z=${DEFAULT_GROOM_NECK_ELEVATION_CM} cm`;
  const xfAxes = isSourceFrame ? "UE5 Z-up cm axes of the selected import frame" : "UE5 +X Forward, +Y Right, +Z Up";
  const xfSummary = `Scale=${round5(cleanTransform.scale)}x (${xfPlacement}), Offset=[X=${round5(cleanTransform.offsetXCm)}, Y=${round5(cleanTransform.offsetYCm)}, Z=${round5(cleanTransform.offsetZCm)}] cm (${xfAxes})`;
  const headerDoc = isRu ? `\u0418\u043D\u0441\u0442\u0440\u0443\u043A\u0446\u0438\u044F \u043F\u043E \u0437\u0430\u043F\u0443\u0441\u043A\u0443 \u0432 Blender 3.6 / 4.x+:
1. \u0420\u0430\u0441\u043F\u0430\u043A\u0443\u0439\u0442\u0435 \u043E\u0431\u0430 \u0444\u0430\u0439\u043B\u0430 \u0438\u0437 \u0430\u0440\u0445\u0438\u0432\u0430 .zip (\u044D\u0442\u043E\u0442 \u0441\u043A\u0440\u0438\u043F\u0442 \u0438 "${jsonFilename}") \u0432 \u043E\u0434\u043D\u0443 \u043F\u0430\u043F\u043A\u0443 (\u0438\u043B\u0438 \u0432 Downloads).
   \u0412 JSON \u0437\u0430\u043F\u0438\u0441\u0430\u043D\u044B \u0412\u0421\u0415 \u0432\u0438\u0434\u0438\u043C\u044B\u0435 \u043A\u0440\u0438\u0432\u044B\u0435 (\`groom_guide = 0\`) \u0418 \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0435 \u043A\u043E\u043F\u0438\u0438 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0445 (\`groom_guide = 1\`),
   \u0441 \u043E\u0431\u0449\u0438\u043C \u043A\u043E\u043D\u0442\u0440\u0430\u043A\u0442\u043E\u043C \u043E\u0441\u0435\u0439, \u0444\u0438\u0437\u0438\u0447\u0435\u0441\u043A\u0438\u0445 \u0434\u0438\u0430\u043C\u0435\u0442\u0440\u043E\u0432 \u0438 \u0442\u0440\u0430\u043D\u0441\u0444\u043E\u0440\u043C\u043E\u043C UE5: ${xfSummary}.
2. \u0412\u0410\u0416\u041D\u041E \u041E \u041F\u0420\u0418\u0412\u042F\u0417\u041A\u0415 \u041A \u041C\u0415\u0428\u0423:
   - \u0415\u0441\u043B\u0438 \u043F\u0435\u0440\u0435\u0434 \u0437\u0430\u043F\u0443\u0441\u043A\u043E\u043C \u0432 \u0441\u0446\u0435\u043D\u0435 \u0430\u043A\u0442\u0438\u0432\u0435\u043D MESH-\u043E\u0431\u044A\u0435\u043A\u0442, \u0441\u043A\u0440\u0438\u043F\u0442 \u0432\u044B\u0441\u0442\u0430\u0432\u043B\u044F\u0435\u0442 \u0422\u041E\u041B\u042C\u041A\u041E \u0441\u0441\u044B\u043B\u043A\u0438 \u043C\u0435\u0442\u0430\u0434\u0430\u043D\u043D\u044B\u0445
     \`curve_data.surface\` \u0438 \u0438\u043C\u044F \u0430\u043A\u0442\u0438\u0432\u043D\u043E\u0433\u043E UV-\u0441\u043B\u043E\u044F \`curve_data.surface_uv_map\`.
   - \u0421\u043A\u0440\u0438\u043F\u0442 \u041D\u0415 \u043F\u0435\u0440\u0435\u0441\u0447\u0438\u0442\u044B\u0432\u0430\u0435\u0442 \u0438 \u041D\u0415 \u043F\u0440\u0438\u0442\u044F\u0433\u0438\u0432\u0430\u0435\u0442 (no snap) 3D-\u043F\u043E\u0437\u0438\u0446\u0438\u0438 \u043A\u043E\u0440\u043D\u0435\u0439 \u043A \u043C\u0435\u0448\u0443 \u0432 Blender \u0438 \u041D\u0415 \u043F\u0435\u0440\u0435\u0437\u0430\u043F\u0438\u0441\u044B\u0432\u0430\u0435\u0442
     \`groom_root_uv\` (\`FLOAT2\`): \u0435\u0441\u043B\u0438 \u0432 Mesh2Hair \u0431\u044B\u043B \u0437\u0430\u0433\u0440\u0443\u0436\u0435\u043D MetaHuman Target .GLB, \u043A\u043E\u0440\u043D\u0438 \u0438 UV \u0443\u0436\u0435 \u043F\u043E\u0441\u0430\u0436\u0435\u043D\u044B \u043D\u0430 \u0435\u0433\u043E \u0441\u043A\u0430\u043B\u044C\u043F.
3. \u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u0432\u043A\u043B\u0430\u0434\u043A\u0443 Scripting \u0432 Blender -> Open -> \u0432\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u044D\u0442\u043E\u0442 .py \u0444\u0430\u0439\u043B -> Run Script (Alt+P).
4. \u0421\u043A\u0440\u0438\u043F\u0442 \u043E\u0441\u0442\u0430\u0432\u043B\u044F\u0435\u0442 \u043E\u0431\u044A\u0435\u043A\u0442 Blender Hair Curves \u0432\u0435\u0440\u0442\u0438\u043A\u0430\u043B\u044C\u043D\u044B\u043C (+Z Up, \u043C\u0435\u0442\u0440\u044B), \u0437\u0430\u043F\u0438\u0441\u044B\u0432\u0430\u0435\u0442 \u0430\u0442\u0440\u0438\u0431\u0443\u0442\u044B UE5 Groom
   (\`groom_group_id\` INT, \`groom_guide\` INT, \`groom_width\` POINT FLOAT \u0432 \u0441\u043C, \`groom_color\` POINT FLOAT_VECTOR float3 RGB,
   \`groom_root_uv\` CURVE FLOAT2), \u043D\u0430 \u0432\u0440\u0435\u043C\u044F \u0437\u0430\u043F\u0438\u0441\u0438 .abc \u043F\u0435\u0440\u0435\u0432\u043E\u0434\u0438\u0442 \`radius\` \u0432 \u0441\u043C \u0438 \u0437\u0430\u0442\u0435\u043C \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u0430\u0432\u043B\u0438\u0432\u0430\u0435\u0442 \u043C\u0435\u0442\u0440\u044B \u0432 \u0441\u0446\u0435\u043D\u0435.` : `How to run in Blender 3.6 / 4.x+:
1. Extract both files from the .zip archive (this script and "${jsonFilename}") into the same folder (or Downloads).
   The JSON contains 100% of visible render curves (\`groom_guide = 0\`) PLUS separate guide copies (\`groom_guide = 1\`)
   under the unified UE5 Groom coordinate & physical width contract: ${xfSummary}.
2. IMPORTANT \u2014 SURFACE REFERENCE vs. ACTUAL ROOT BINDING:
   - If a MESH object is active before running, the script ONLY sets metadata references
     \`curve_data.surface\` and \`curve_data.surface_uv_map\` (the mesh's active UV layer name).
   - It does NOT snap or reproject 3D curve root positions onto that mesh in Blender or overwrite \`groom_root_uv\` (\`FLOAT2\`).
     When a MetaHuman Target .GLB was loaded in Mesh2Hair, roots and \`groom_root_uv\` are already fitted to its native scalp.
   - In Unreal Engine 5, skeletal deformation binding is created via \`GroomBindingAsset\` targeting your character \`SkeletalMesh\`.
3. Open Blender's Scripting workspace -> Open -> select this .py file -> press Run Script (Alt+P).
4. The script filters the selected export groups (${allowedGroupNames}), keeps the Blender Hair Curves object upright (+Z Up, meters),
   writes UE5 Groom attributes (\`groom_group_id\` INT, \`groom_guide\` INT, \`groom_width\` POINT FLOAT in cm,
   \`groom_color\` POINT FLOAT_VECTOR float3 RGB for UE 5.8, \`groom_root_uv\` CURVE FLOAT2), scales \`radius\` to cm only during
   Alembic write (restoring meter radius afterward), deselects scene meshes, and exports "${abcFilename}" aligned with Direct .ABC.`;
  const notFoundMsg = isRu ? `\u041D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D \u0444\u0430\u0439\u043B {JSON_FILENAME}. \u0420\u0430\u0441\u043F\u0430\u043A\u0443\u0439\u0442\u0435 \u043E\u0431\u0430 \u0444\u0430\u0439\u043B\u0430 \u0438\u0437 .zip \u0432 \u043E\u0434\u043D\u0443 \u043F\u0430\u043F\u043A\u0443 \u0438\u043B\u0438 \u043F\u043E\u043B\u043E\u0436\u0438\u0442\u0435 \u0440\u044F\u0434\u043E\u043C \u0441 .blend / \u0432 \u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0438 (Downloads).` : `File {JSON_FILENAME} not found. Extract both files from the .zip archive into the same folder, or place it next to the .blend file / in Downloads.`;
  const emptyMsg = isRu ? "Mesh2Hair: \u043D\u0435\u0442 \u043F\u0440\u044F\u0434\u0435\u0439 \u0434\u043B\u044F \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u0433\u043E \u0444\u0438\u043B\u044C\u0442\u0440\u0430 \u0433\u0440\u0443\u043F\u043F \u044D\u043A\u0441\u043F\u043E\u0440\u0442\u0430." : "Mesh2Hair: no strands matched ALLOWED_GROOM_GROUPS.";
  const importedMsg = isRu ? "Mesh2Hair: \u0438\u043C\u043F\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u043E {render_count} render + {guide_count} \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0445 guides (\u0432\u0441\u0435\u0433\u043E {len(strands)} \u043A\u0440\u0438\u0432\u044B\u0445, \u0433\u0440\u0443\u043F\u043F\u044B {sorted(allowed_groups)}, {xf_info}) \u0432 \u0432\u0435\u0440\u0442\u0438\u043A\u0430\u043B\u044C\u043D\u044B\u0439 \u043E\u0431\u044A\u0435\u043A\u0442 Blender Hair Curves." : "Mesh2Hair: imported {render_count} render + {guide_count} separate guides ({len(strands)} total curves, groups {sorted(allowed_groups)}, {xf_info}) as upright Blender Hair Curves.";
  const exportedMsg = isRu ? "Mesh2Hair: \u0433\u043E\u0442\u043E\u0432\u044B\u0439 UE5 / MetaHuman Groom Alembic (\u0441\u043E\u0432\u043F\u0430\u0434\u0430\u044E\u0449\u0438\u0439 \u0441 Direct .ABC) \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D \u0432: {abc_path}" : "Mesh2Hair: UE5 / MetaHuman Groom Alembic (matching Direct .ABC) saved to: {abc_path}";
  return `"""
Mesh2Hair -> Blender 3.6 / 4.x+ Native Hair Curves -> Unreal Engine 5 / MetaHuman Groom (.abc)
==============================================================================================
${headerDoc}
"""

import bpy
import json
import os
import sys

JSON_FILENAME = ${JSON.stringify(jsonFilename)}
ABC_FILENAME = ${JSON.stringify(abcFilename)}
ALLOWED_GROOM_GROUPS = [${allowedGroupIds.join(", ")}]
EXPORT_ALEMBIC_AUTOMATICALLY = True
CREATE_UNIFIED_GROOM_FOR_UE5 = True
ASSIGN_ACTIVE_MESH_SURFACE_REF = True


def _safe_abspath(raw_path):
    if not raw_path:
        return ""
    s = str(raw_path)
    try:
        bpy_path = getattr(bpy, "path", None)
        if bpy_path is not None and s.startswith("//"):
            s = bpy_path.abspath(s)
    except Exception:
        pass
    return os.path.abspath(os.path.expanduser(s))


def _resolve_blender_context_handles():
    wm = getattr(bpy.context, "window_manager", None)
    if wm is None:
        wms = getattr(bpy.data, "window_managers", None)
        if wms is not None and len(wms) > 0:
            wm = wms[0]
    win = getattr(bpy.context, "window", None)
    if win is None and wm is not None:
        wins = getattr(wm, "windows", None)
        if wins is not None and len(wins) > 0:
            win = wins[0]
    scene = getattr(bpy.context, "scene", None)
    if scene is None and win is not None:
        scene = getattr(win, "scene", None)
    if scene is None:
        scenes = getattr(bpy.data, "scenes", None)
        if scenes is not None and len(scenes) > 0:
            scene = scenes[0]
    view_layer = getattr(bpy.context, "view_layer", None)
    if view_layer is None and win is not None:
        view_layer = getattr(win, "view_layer", None)
    if view_layer is None and scene is not None:
        vls = getattr(scene, "view_layers", None)
        if vls is not None and len(vls) > 0:
            view_layer = vls[0]
    collection = getattr(bpy.context, "collection", None)
    if collection is None and scene is not None:
        collection = getattr(scene, "collection", None)
    return wm, win, scene, view_layer, collection


def resolve_input_json_path():
    candidates = []

    # 1. Resolve adjacent JSON via __file__ first (works identically for CLI blender --python and Scripting tab)
    script_file = globals().get("__file__")
    if script_file:
        try:
            abs_script = _safe_abspath(script_file)
            if abs_script:
                candidates.append(os.path.join(os.path.dirname(abs_script), JSON_FILENAME))
                real_script = os.path.realpath(abs_script)
                if real_script:
                    candidates.append(os.path.join(os.path.dirname(real_script), JSON_FILENAME))
        except Exception:
            pass

    # 2. Scan sys.argv for --python / -P script path when run from CLI
    try:
        argv = list(getattr(sys, "argv", []) or [])
        for idx, arg in enumerate(argv):
            if arg in ("--python", "-P") and idx + 1 < len(argv):
                cli_script = _safe_abspath(argv[idx + 1])
                if cli_script:
                    candidates.append(os.path.join(os.path.dirname(cli_script), JSON_FILENAME))
            elif isinstance(arg, str) and arg.lower().endswith(".py"):
                cli_script = _safe_abspath(arg)
                if cli_script:
                    candidates.append(os.path.join(os.path.dirname(cli_script), JSON_FILENAME))
    except Exception:
        pass

    # 3. Interactive Blender Text Editor / loaded text blocks / saved .blend directory
    try:
        space = getattr(bpy.context, "space_data", None)
        active_text = getattr(space, "text", None) if space is not None else None
        if active_text is not None and getattr(active_text, "filepath", ""):
            candidates.append(os.path.join(os.path.dirname(_safe_abspath(active_text.filepath)), JSON_FILENAME))
    except Exception:
        pass

    try:
        for txt in getattr(bpy.data, "texts", []) or []:
            if getattr(txt, "filepath", ""):
                candidates.append(os.path.join(os.path.dirname(_safe_abspath(txt.filepath)), JSON_FILENAME))
    except Exception:
        pass

    try:
        blend_fp = getattr(bpy.data, "filepath", "")
        if blend_fp:
            candidates.append(os.path.join(os.path.dirname(_safe_abspath(blend_fp)), JSON_FILENAME))
    except Exception:
        pass

    # 4. Current working directory and user Downloads fallback
    try:
        candidates.append(os.path.join(os.getcwd(), JSON_FILENAME))
    except Exception:
        pass
    candidates.append(os.path.join(os.path.expanduser("~"), "Downloads", JSON_FILENAME))

    seen = set()
    for path in candidates:
        if not path or path in seen:
            continue
        seen.add(path)
        if os.path.isfile(path):
            return path
    raise FileNotFoundError(
        f${JSON.stringify(notFoundMsg)}
    )


def resolve_source_frame(doc):
    """
    Unfitted "Source mesh" documents in threeYUpNormalized hold normalized viewport points: returns the source
    .GLB normalization (normalized = scale * (source + offset)) and import axes needed to restore them, else None.
    """
    if doc.get("coordinateSpace") != "threeYUpNormalized":
        return None
    xf_doc = doc.get("exportTransform") or {}
    norm = doc.get("normalization") or {}
    if xf_doc.get("unfittedFrame") != "sourceMesh" or "scale" not in norm or "offset" not in norm:
        return None
    scale = float(norm["scale"])
    offset = [float(v) for v in norm["offset"]]
    if scale <= 0.0 or len(offset) != 3:
        return None
    return {
        "scale": scale,
        "offset": offset,
        "import_frame": xf_doc.get("sourceImportFrame", "ue5InterchangeXZY"),
    }


def decode_point_to_upright_blender_m_and_ue5_cm(px, py, pz, coord_space, unit_to_m, target_import_frame=None, source_frame=None):
    """
    Returns:
      - upright_bl_m: (bl_x, bl_y, bl_z) upright in Blender Z-Up meters (+X char-left, -Y forward, +Z up)
      - ue5_cm: (ue_x, ue_y, ue_z) canonical UE5 Groom Z-Up centimeters (+X forward, +Y right, +Z up)
    """
    if coord_space == "ue5MetaHumanCentimeters":
        ue_x, ue_y, ue_z = px, py, pz
        return (-ue_y * 0.01, -ue_x * 0.01, ue_z * 0.01), (ue_x, ue_y, ue_z)
    if coord_space == "blenderZUpMeters":
        bl_x, bl_y, bl_z = px, py, pz
        return (bl_x, bl_y, bl_z), (-bl_y * 100.0, -bl_x * 100.0, bl_z * 100.0)
    if source_frame is not None:
        # Source mesh placement: undo the import normalization (glTF meters, original origin), then map the
        # selected import axes into UE5 cm exactly like the Direct .ABC export
        s = source_frame["scale"]
        ox, oy, oz = source_frame["offset"]
        gx = px / s - ox
        gy = py / s - oy
        gz = pz / s - oz
        if source_frame["import_frame"] == "ue5XForwardZNegXY":
            ue_x, ue_y, ue_z = gz * 100.0, -gx * 100.0, gy * 100.0
        else:
            ue_x, ue_y, ue_z = gx * 100.0, gz * 100.0, gy * 100.0
        return (-ue_y * 0.01, -ue_x * 0.01, ue_z * 0.01), (ue_x, ue_y, ue_z)
    # threeYUpNormalized / glTF Y-up (+X char-left, +Y up, +Z forward)
    scale_m = unit_to_m if unit_to_m > 0.0 else 1.0
    if target_import_frame == "ue5InterchangeXZY":
        ue_x = px * scale_m * 100.0
        ue_y = pz * scale_m * 100.0
        ue_z = py * scale_m * 100.0
        return (-ue_y * 0.01, -ue_x * 0.01, ue_z * 0.01), (ue_x, ue_y, ue_z)
    bl_x = px * scale_m
    bl_y = -pz * scale_m
    bl_z = py * scale_m
    return (bl_x, bl_y, bl_z), (pz * scale_m * 100.0, -px * scale_m * 100.0, py * scale_m * 100.0)


def resolve_root_width_cm(entry, coord_space, unit_to_m):
    if "groom_width_cm" in entry and entry["groom_width_cm"] is not None:
        return float(entry["groom_width_cm"])
    raw_w = float(entry.get("groom_width", 0.0001))
    if coord_space == "ue5MetaHumanCentimeters":
        return raw_w
    if coord_space == "blenderZUpMeters":
        return raw_w * 100.0
    return raw_w * (unit_to_m if unit_to_m > 0.0 else 1.0) * 100.0


def build_hair_curves_object(obj_name, entries, pts_per_strand, coord_space, unit_to_m, doc_taper_power=0.68, target_head_obj=None, target_import_frame=None, source_frame=None):
    curve_data = bpy.data.hair_curves.new(name=obj_name)
    strand_count = len(entries)
    curve_data.add_curves([pts_per_strand] * strand_count)

    upright_bl_co = []
    abc_precomp_co = []
    flat_radius_m = []
    abc_radius_cm = []
    flat_width_cm = []
    flat_point_rgb = []
    abc_precomp_rgb = []
    group_ids = []
    guide_flags = []
    root_uvs = []

    for s in entries:
        pts = s["points"]
        taper_power = float(s.get("tipTaperPower", doc_taper_power))
        root_w_cm = resolve_root_width_cm(s, coord_space, unit_to_m)
        pt_cols = s.get("colorsLinear")
        root_col = s.get("rootColorLinear", [0.18, 0.11, 0.07])
        has_pt_cols = isinstance(pt_cols, list) and len(pt_cols) >= pts_per_strand * 3

        for p in range(pts_per_strand):
            i3 = p * 3
            (bl_x, bl_y, bl_z), (ue_x, ue_y, ue_z) = decode_point_to_upright_blender_m_and_ue5_cm(
                float(pts[i3]),
                float(pts[i3 + 1]),
                float(pts[i3 + 2]),
                coord_space,
                unit_to_m,
                target_import_frame=target_import_frame,
                source_frame=source_frame,
            )
            upright_bl_co.extend([bl_x, bl_y, bl_z])
            # Blender's C++ AbcCurveWriter applies copy_yup_from_zup(x, y, z) -> (x, z, -y).
            # Passing (ue_x, -ue_z, ue_y) makes Blender write (ue_x, ue_y, ue_z) into Alembic P!
            abc_precomp_co.extend([ue_x, -ue_z, ue_y])

            t = p / max(1, pts_per_strand - 1)
            taper = max(0.10, (1.0 - t) ** taper_power)
            pw_cm = root_w_cm * taper
            flat_width_cm.append(pw_cm)
            flat_radius_m.append(pw_cm * 0.005)
            # Blender's C++ AbcCurveWriter writes standard Alembic widths = 2.0 * radius (at global_scale=1.0).
            # Temporarily setting radius = pw_cm * 0.5 during .abc write emits widths = pw_cm (cm), matching Direct .ABC!
            abc_radius_cm.append(pw_cm * 0.5)

            if has_pt_cols:
                cr = max(0.0, min(1.0, float(pt_cols[i3])))
                cg = max(0.0, min(1.0, float(pt_cols[i3 + 1])))
                cb = max(0.0, min(1.0, float(pt_cols[i3 + 2])))
            else:
                cr = max(0.0, min(1.0, float(root_col[0])))
                cg = max(0.0, min(1.0, float(root_col[1])))
                cb = max(0.0, min(1.0, float(root_col[2])))
            flat_point_rgb.extend([cr, cg, cb])
            # Blender's C++ AbcCurveWriter applies copy_yup_from_zup(vx, vy, vz) -> (vx, vz, -vy) to FLOAT_VECTOR attributes,
            # which otherwise turns (R, G, B) into (R, B, -G). Temporarily encoding (R, -B, G) during .abc write emits (R, G, B)!
            abc_precomp_rgb.extend([cr, -cb, cg])

        group_ids.append(int(s.get("groom_group_id", 0)))
        guide_flags.append(int(s.get("groom_guide", 0)))
        uv = s.get("groom_root_uv", [0.5, 0.5])
        root_uvs.extend([float(uv[0]), float(uv[1])])

    curve_data.points.foreach_set("position", upright_bl_co)
    curve_data.points.foreach_set("radius", flat_radius_m)

    # Unreal Engine 5 / MetaHuman Groom Schema Attributes
    attr_group = curve_data.attributes.new(name="groom_group_id", type="INT", domain="CURVE")
    attr_group.data.foreach_set("value", group_ids)

    attr_guide = curve_data.attributes.new(name="groom_guide", type="INT", domain="CURVE")
    attr_guide.data.foreach_set("value", guide_flags)

    # 2D UV attribute on CURVE domain (FLOAT2 -> [u, v], NOT 3D FLOAT_VECTOR)
    attr_uv = curve_data.attributes.new(name="groom_root_uv", type="FLOAT2", domain="CURVE")
    attr_uv.data.foreach_set("vector", root_uvs)

    attr_width = curve_data.attributes.new(name="groom_width", type="FLOAT", domain="POINT")
    attr_width.data.foreach_set("value", flat_width_cm)

    # 3-component float3 RGB attribute on POINT domain (UE 5.8 Groom importer expects point float3 RGB)
    attr_col = curve_data.attributes.new(name="groom_color", type="FLOAT_VECTOR", domain="POINT")
    attr_col.data.foreach_set("vector", flat_point_rgb)

    obj = bpy.data.objects.new(obj_name, curve_data)
    _, _, _, _, target_collection = _resolve_blender_context_handles()
    if target_collection is not None:
        target_collection.objects.link(obj)

    if target_head_obj is not None and getattr(target_head_obj, "type", None) == "MESH":
        # Metadata reference ONLY: sets curve_data.surface and active UV map name.
        # Does NOT snap/reproject 3D root positions or overwrite groom_root_uv.
        curve_data.surface = target_head_obj
        if getattr(target_head_obj.data, "uv_layers", None):
            active_uv = target_head_obj.data.uv_layers.active or target_head_obj.data.uv_layers[0]
            curve_data.surface_uv_map = active_uv.name

    return obj, upright_bl_co, abc_precomp_co, flat_radius_m, abc_radius_cm, flat_point_rgb, abc_precomp_rgb


def main():
    json_path = resolve_input_json_path()
    with open(json_path, "r", encoding="utf-8") as f:
        doc = json.load(f)

    allowed_groups = set(ALLOWED_GROOM_GROUPS)
    raw_strands = doc.get("strands", [])
    strands = [
        s for s in raw_strands
        if int(s.get("groom_group_id", 0)) in allowed_groups
    ]
    pts_per_strand = int(doc.get("pointsPerStrand", 14))
    if not strands:
        print(${JSON.stringify(emptyMsg)})
        return

    coord_space = doc.get("coordinateSpace", "blenderZUpMeters")
    unit_to_m = float(doc.get("unitScaleToMeters", 1.0))
    doc_taper_power = float(doc.get("tipTaperPower", 0.68))
    guide_count = sum(1 for s in strands if int(s.get("groom_guide", 0)) == 1)
    render_count = len(strands) - guide_count

    xf_doc = doc.get("exportTransform") or {}
    target_import_frame = xf_doc.get("targetImportFrame")
    source_frame = resolve_source_frame(doc)
    xf_info = f"scale={xf_doc.get('scale', 1.0)}x, offsetCm={xf_doc.get('offsetCm', [0, 0, 0])}"

    _, win, scene, view_layer, _ = _resolve_blender_context_handles()
    active_obj = getattr(bpy.context, "active_object", None)
    if active_obj is None and view_layer is not None:
        active_obj = getattr(view_layer.objects, "active", None)
    cur_mode = getattr(bpy.context, "mode", "OBJECT")

    if active_obj is not None and cur_mode != "OBJECT":
        try:
            bpy.ops.object.mode_set(mode="OBJECT")
        except Exception:
            pass

    target_head = (
        active_obj
        if (
            ASSIGN_ACTIVE_MESH_SURFACE_REF
            and active_obj is not None
            and getattr(active_obj, "type", None) == "MESH"
        )
        else None
    )

    created_records = []
    if CREATE_UNIFIED_GROOM_FOR_UE5:
        rec = build_hair_curves_object(
            "MetaHuman_Groom_Unified",
            strands,
            pts_per_strand,
            coord_space=coord_space,
            unit_to_m=unit_to_m,
            doc_taper_power=doc_taper_power,
            target_head_obj=target_head,
            target_import_frame=target_import_frame,
            source_frame=source_frame,
        )
        created_records.append(rec)
    else:
        by_group = {}
        for s in strands:
            gid = int(s.get("groom_group_id", 0))
            by_group.setdefault(gid, []).append(s)
        names = {0: "head_hair", 1: "mustache", 2: "beard", 3: "stubble", 4: "eyebrows"}
        for gid, group_strands in sorted(by_group.items()):
            rec = build_hair_curves_object(
                f"Groom_{names.get(gid, gid)}",
                group_strands,
                pts_per_strand,
                coord_space=coord_space,
                unit_to_m=unit_to_m,
                doc_taper_power=doc_taper_power,
                target_head_obj=target_head,
                target_import_frame=target_import_frame,
                source_frame=source_frame,
            )
            created_records.append(rec)

    created_objs = [rec[0] for rec in created_records]
    if view_layer is not None:
        for existing_obj in view_layer.objects:
            try:
                existing_obj.select_set(False, view_layer=view_layer)
            except TypeError:
                existing_obj.select_set(False)
            except Exception:
                pass
        for obj in created_objs:
            try:
                obj.select_set(True, view_layer=view_layer)
            except TypeError:
                obj.select_set(True)
            except Exception:
                pass
        view_layer.objects.active = created_objs[0]

    print(f${JSON.stringify(importedMsg)})

    if EXPORT_ALEMBIC_AUTOMATICALLY:
        abc_path = os.path.join(os.path.dirname(json_path), ABC_FILENAME)
        export_kwargs = {
            "filepath": abc_path,
            "selected": True,
            "curves_as_mesh": False,
            "export_hair": True,
            "export_custom_properties": True,
            "global_scale": 1.0,
        }
        try:
            rna_props = bpy.ops.wm.alembic_export.get_rna_type().properties
            valid_keys = {p.identifier for p in rna_props}
            export_kwargs = {k: v for k, v in export_kwargs.items() if k in valid_keys}
            if "start" in valid_keys and "end" in valid_keys:
                cur_frame = int(getattr(scene, "frame_current", 1)) if scene is not None else 1
                export_kwargs["start"] = cur_frame
                export_kwargs["end"] = cur_frame
        except Exception:
            pass

        try:
            for obj, _, abc_co, _, abc_rad_cm, _, abc_rgb in created_records:
                obj.data.points.foreach_set("position", abc_co)
                obj.data.points.foreach_set("radius", abc_rad_cm)
                col_attr = obj.data.attributes.get("groom_color")
                if col_attr is not None:
                    col_attr.data.foreach_set("vector", abc_rgb)
                obj.data.update_tag()
            if view_layer is not None:
                view_layer.update()

            if hasattr(bpy.context, "temp_override"):
                override_kwargs = {
                    "selected_objects": created_objs,
                    "active_object": created_objs[0],
                }
                if win is not None:
                    override_kwargs["window"] = win
                    if getattr(win, "screen", None) is not None:
                        override_kwargs["screen"] = win.screen
                if scene is not None:
                    override_kwargs["scene"] = scene
                if view_layer is not None:
                    override_kwargs["view_layer"] = view_layer
                with bpy.context.temp_override(**override_kwargs):
                    bpy.ops.wm.alembic_export(**export_kwargs)
            else:
                bpy.ops.wm.alembic_export(**export_kwargs)
        finally:
            # Always restore upright Z-Up meter coordinates, meter radius, and clean Blender (R, G, B) groom_color
            for obj, upright_co, _, upright_rad_m, _, upright_rgb, _ in created_records:
                obj.data.points.foreach_set("position", upright_co)
                obj.data.points.foreach_set("radius", upright_rad_m)
                col_attr = obj.data.attributes.get("groom_color")
                if col_attr is not None:
                    col_attr.data.foreach_set("vector", upright_rgb)
                obj.data.update_tag()
            if view_layer is not None:
                view_layer.update()
        print(f${JSON.stringify(exportedMsg)})


if __name__ == "__main__":
    main()
`;
}
function resolveBlenderBundleFilenames(rawModelName, allowedGroups, unfittedLabel = false) {
  const cleanBase = rawModelName.replace(/\.(glb|gltf)$/i, "").trim() || "model";
  const pyBase = cleanBase.replace(/[^a-zA-Z0-9_]/g, "_") || "model";
  const groupIds = resolveExportGroupIdList(allowedGroups);
  const isScalpOnly = groupIds.length === 1 && groupIds[0] === 0;
  const isFacialOnly = groupIds.length === 4 && groupIds[0] === 1 && groupIds[1] === 2 && groupIds[2] === 3 && groupIds[3] === 4;
  const isAllHair = groupIds.length === 5;
  const groupTag = isScalpOnly ? "-scalp" : isFacialOnly ? "-facial" : isAllHair ? "" : "-custom";
  const pyGroupTag = isScalpOnly ? "_scalp" : isFacialOnly ? "_facial" : isAllHair ? "" : "_custom";
  const fitTag = unfittedLabel ? "-unfitted" : "";
  const pyFitTag = unfittedLabel ? "_unfitted" : "";
  const jsonFilename = `${cleanBase}${groupTag}${fitTag}-groom-curves.json`;
  const abcFilename = `${cleanBase}${groupTag}${fitTag}_MetaHuman_Groom.abc`;
  const pyFilename = `import_${pyBase}${pyGroupTag}${pyFitTag}_to_metahuman.py`;
  const zipFilename = `${cleanBase}${groupTag}${fitTag}-blender-groom.zip`;
  return {
    zipFilename,
    jsonFilename,
    pyFilename,
    abcFilename
  };
}

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/stages/5_geometryBuilder.ts
import * as THREE from "three";
function getGroomGroupWidthScale(groupId) {
  if (groupId === 1) return 0.94;
  if (groupId === 2) return 0.98;
  if (groupId === 3) return 0.6;
  if (groupId === 4) return 0.64;
  return 1;
}
function getCrossSectionProfile(type) {
  if (type === "ribbons") {
    return {
      colsPerRing: 2,
      closedRing: false,
      profile: [
        [-1, 0, 0],
        [1, 0, 1]
      ]
    };
  }
  if (type === "vLocks") {
    return {
      colsPerRing: 3,
      closedRing: false,
      profile: [
        [-1, -0.18, 0],
        [0, 0.48, 0.5],
        [1, -0.18, 1]
      ]
    };
  }
  if (type === "strands") {
    return {
      colsPerRing: 3,
      closedRing: true,
      profile: [
        [-0.866, -0.5, 0],
        [0, 1, 0.5],
        [0.866, -0.5, 1]
      ]
    };
  }
  return {
    colsPerRing: 4,
    closedRing: true,
    profile: [
      [-1, 0, 0],
      [0, 0.85, 0.33],
      [1, 0, 0.67],
      [0, -0.85, 1]
    ]
  };
}
function getFacialBristleProfile(colsPerRing) {
  if (colsPerRing === 2) {
    return [
      [-0.86, 0.06, 0],
      [0.86, 0.06, 1]
    ];
  }
  if (colsPerRing === 3) {
    return [
      [-0.86, -0.07, 0],
      [0, 0.22, 0.5],
      [0.86, -0.07, 1]
    ];
  }
  return [
    [-0.88, 0, 0],
    [0, 0.42, 0.33],
    [0.88, 0, 0.67],
    [0, -0.42, 1]
  ];
}
function createEmptyHairBufferGeometry() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(0), 3)
  );
  geo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(0), 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(0), 2));
  geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(0), 3));
  geo.setAttribute(
    "aProxyNormal",
    new THREE.BufferAttribute(new Float32Array(0), 3)
  );
  geo.setAttribute(
    "aHairTangent",
    new THREE.BufferAttribute(new Float32Array(0), 3)
  );
  geo.setAttribute(
    "aHairMeta",
    new THREE.BufferAttribute(new Float32Array(0), 3)
  );
  geo.setAttribute(
    "aGuideBind",
    new THREE.BufferAttribute(new Float32Array(0), 4)
  );
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(0), 1));
  return geo;
}
function buildHairBufferGeometry(cloud, config, options) {
  const { strandCount, pointsPerStrand } = cloud;
  if (strandCount === 0 || pointsPerStrand < 2) {
    return createEmptyHairBufferGeometry();
  }
  const skipInactive = Boolean(options?.skipInactive && cloud.strandActive);
  const allowedGroupIds = options?.allowedGroupIds ?? null;
  const activeMask = cloud.strandActive;
  let buildStrandIndices = null;
  let effectiveStrandCount = strandCount;
  if (skipInactive && activeMask || allowedGroupIds) {
    buildStrandIndices = [];
    for (let s = 0; s < strandCount; s++) {
      if (skipInactive && activeMask && activeMask[s] === 0) continue;
      const gid = Math.min(4, Math.max(0, cloud.strandGroupIds?.[s] ?? 0));
      if (allowedGroupIds && !allowedGroupIds.has(gid)) continue;
      buildStrandIndices.push(s);
    }
    effectiveStrandCount = buildStrandIndices.length;
    if (effectiveStrandCount === 0) {
      return createEmptyHairBufferGeometry();
    }
  }
  const segments = pointsPerStrand - 1;
  const type = config.geometryType;
  const halfWidthScalp = config.strandWidth * 0.5;
  const halfWidthFacial = (config.facialStrandWidth ?? 42e-4) * 0.5;
  const taperPow = config.tipTaperPower ?? 0.72;
  const { colsPerRing, closedRing, profile } = getCrossSectionProfile(type);
  const facialProfile = getFacialBristleProfile(colsPerRing);
  const quadsPerSegment = closedRing ? colsPerRing : colsPerRing - 1;
  const totalVerts = effectiveStrandCount * pointsPerStrand * colsPerRing;
  const totalIndices = effectiveStrandCount * segments * quadsPerSegment * 6;
  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);
  const colArr = new Float32Array(totalVerts * 3);
  const proxyNormArr = new Float32Array(totalVerts * 3);
  const tangentArr = new Float32Array(totalVerts * 3);
  const metaArr = new Float32Array(totalVerts * 3);
  const guideBindArr = new Float32Array(totalVerts * 4);
  const indexArr = totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);
  let vPtr = 0;
  let uvPtr = 0;
  let bindPtr = 0;
  let idxPtr = 0;
  for (let outIdx = 0; outIdx < effectiveStrandCount; outIdx++) {
    const s = buildStrandIndices ? buildStrandIndices[outIdx] : outIdx;
    const isActive = !activeMask || activeMask[s] !== 0;
    const strandVertBase = outIdx * pointsPerStrand * colsPerRing;
    const cloudStrandBase = s * pointsPerStrand * 3;
    const groupId = cloud.strandGroupIds ? cloud.strandGroupIds[s] : 0;
    const isFacial = groupId !== 0;
    const activeProfile = isFacial ? facialProfile : profile;
    const halfWidthBase = isFacial ? halfWidthFacial : halfWidthScalp;
    const strandCaliber = cloud.strandWidthScales ? cloud.strandWidthScales[s] : 1;
    const groupWidthScale = getGroomGroupWidthScale(groupId) * strandCaliber;
    const rootX = cloud.positions[cloudStrandBase];
    const rootY = cloud.positions[cloudStrandBase + 1];
    const rootZ = cloud.positions[cloudStrandBase + 2];
    for (let p = 0; p < pointsPerStrand; p++) {
      const t = p / segments;
      const rootEase = isFacial ? p === 0 ? 0.28 : p === 1 ? 0.74 : 1 : p === 0 ? 0.82 : 1;
      const tipTaper = isFacial ? Math.max(0.03, Math.pow(1 - t * 0.985, 0.82)) : Math.max(0.035, Math.pow(1 - t, taperPow));
      const radius = isActive ? halfWidthBase * groupWidthScale * rootEase * tipTaper : 0;
      const cIdx = cloudStrandBase + p * 3;
      const px = isActive ? cloud.positions[cIdx] : rootX;
      const py = isActive ? cloud.positions[cIdx + 1] : rootY;
      const pz = isActive ? cloud.positions[cIdx + 2] : rootZ;
      const tx = cloud.tangents[cIdx];
      const ty = cloud.tangents[cIdx + 1];
      const tz = cloud.tangents[cIdx + 2];
      const sx = cloud.sideVectors[cIdx];
      const sy = cloud.sideVectors[cIdx + 1];
      const sz = cloud.sideVectors[cIdx + 2];
      const fnx = cloud.fiberNormals[cIdx];
      const fny = cloud.fiberNormals[cIdx + 1];
      const fnz = cloud.fiberNormals[cIdx + 2];
      const pnx = cloud.proxyNormals[cIdx];
      const pny = cloud.proxyNormals[cIdx + 1];
      const pnz = cloud.proxyNormals[cIdx + 2];
      const cr = cloud.colors[cIdx];
      const cg = cloud.colors[cIdx + 1];
      const cb = cloud.colors[cIdx + 2];
      const m0 = cloud.pointMeta[cIdx];
      const m1 = cloud.pointMeta[cIdx + 1];
      const m2 = cloud.pointMeta[cIdx + 2];
      for (let c = 0; c < colsPerRing; c++) {
        const [sw, nw, uCoord] = activeProfile[c];
        const ox = sx * sw + fnx * nw;
        const oy = sy * sw + fny * nw;
        const oz = sz * sw + fnz * nw;
        posArr[vPtr] = px + ox * radius;
        posArr[vPtr + 1] = py + oy * radius;
        posArr[vPtr + 2] = pz + oz * radius;
        let gnx = fnx + sx * sw * 0.45;
        let gny = fny + sy * sw * 0.45;
        let gnz = fnz + sz * sw * 0.45;
        if (isFacial) {
          gnx = closedRing ? ox * 0.52 + fnx * 0.78 : fnx * 0.88 + sx * sw * 0.36;
          gny = closedRing ? oy * 0.52 + fny * 0.78 : fny * 0.88 + sy * sw * 0.36;
          gnz = closedRing ? oz * 0.52 + fnz * 0.78 : fnz * 0.88 + sz * sw * 0.36;
        } else if (closedRing) {
          gnx = ox;
          gny = oy;
          gnz = oz;
        }
        const gnLen = Math.hypot(gnx, gny, gnz) || 1;
        normArr[vPtr] = gnx / gnLen;
        normArr[vPtr + 1] = gny / gnLen;
        normArr[vPtr + 2] = gnz / gnLen;
        uvArr[uvPtr] = uCoord;
        uvArr[uvPtr + 1] = t;
        colArr[vPtr] = cr;
        colArr[vPtr + 1] = cg;
        colArr[vPtr + 2] = cb;
        proxyNormArr[vPtr] = pnx;
        proxyNormArr[vPtr + 1] = pny;
        proxyNormArr[vPtr + 2] = pnz;
        tangentArr[vPtr] = tx;
        tangentArr[vPtr + 1] = ty;
        tangentArr[vPtr + 2] = tz;
        metaArr[vPtr] = m0;
        metaArr[vPtr + 1] = m1;
        metaArr[vPtr + 2] = m2;
        guideBindArr[bindPtr] = -1;
        guideBindArr[bindPtr + 1] = -1;
        guideBindArr[bindPtr + 2] = 1;
        guideBindArr[bindPtr + 3] = p;
        vPtr += 3;
        uvPtr += 2;
        bindPtr += 4;
      }
    }
    for (let p = 0; p < segments; p++) {
      const ring0 = strandVertBase + p * colsPerRing;
      const ring1 = ring0 + colsPerRing;
      for (let q = 0; q < quadsPerSegment; q++) {
        const c0 = q;
        const c1 = (q + 1) % colsPerRing;
        const a = ring0 + c0;
        const b = ring0 + c1;
        const c = ring1 + c0;
        const d = ring1 + c1;
        indexArr[idxPtr++] = a;
        indexArr[idxPtr++] = b;
        indexArr[idxPtr++] = c;
        indexArr[idxPtr++] = b;
        indexArr[idxPtr++] = d;
        indexArr[idxPtr++] = c;
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normArr, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvArr, 2));
  geo.setAttribute("color", new THREE.BufferAttribute(colArr, 3));
  geo.setAttribute("aProxyNormal", new THREE.BufferAttribute(proxyNormArr, 3));
  geo.setAttribute("aTangent", new THREE.BufferAttribute(tangentArr, 3));
  geo.setAttribute("aStrandMeta", new THREE.BufferAttribute(metaArr, 3));
  geo.setAttribute("aGuideBind", new THREE.BufferAttribute(guideBindArr, 4));
  geo.setIndex(new THREE.BufferAttribute(indexArr, 1));
  geo.computeBoundingSphere();
  return geo;
}
function buildFlowGuideLinesGeometry(surface, volume, textureFlowWeight, maxArrows = 1400) {
  const { activeSampleIndices, sampleFlowDirections, sampleGroupIds } = volume;
  const count = Math.min(maxArrows, activeSampleIndices.length);
  const stride = Math.max(
    1,
    Math.floor(activeSampleIndices.length / Math.max(1, count))
  );
  const positions = [];
  const colors = [];
  for (let i = 0; i < activeSampleIndices.length; i += stride) {
    const s = surface.samples[activeSampleIndices[i]];
    const groupId = sampleGroupIds[i];
    const effTexW = groupId === 1 ? textureFlowWeight * 0.18 : groupId === 2 ? textureFlowWeight * 0.34 : groupId === 3 || groupId === 4 ? 0 : textureFlowWeight;
    const sfx = sampleFlowDirections[i * 3];
    const sfy = sampleFlowDirections[i * 3 + 1];
    const sfz = sampleFlowDirections[i * 3 + 2];
    let fx = sfx * (1 - effTexW) + s.ftx * effTexW;
    let fy = sfy * (1 - effTexW) + s.fty * effTexW;
    let fz = sfz * (1 - effTexW) + s.ftz * effTexW;
    const fl = Math.hypot(fx, fy, fz) || 1;
    fx /= fl;
    fy /= fl;
    fz /= fl;
    const arrowLen = groupId === 3 ? 0.012 : groupId === 4 ? 0.018 : groupId === 1 ? 0.026 : 0.042;
    const x0 = s.px + s.pnx * 5e-3;
    const y0 = s.py + s.pny * 5e-3;
    const z0 = s.pz + s.pnz * 5e-3;
    const x1 = x0 + fx * arrowLen;
    const y1 = y0 + fy * arrowLen;
    const z1 = z0 + fz * arrowLen;
    positions.push(x0, y0, z0, x1, y1, z1);
    if (groupId === 1) {
      colors.push(0.98, 0.32, 0.48, 0.98, 0.82, 0.35);
    } else if (groupId === 2) {
      colors.push(0.42, 0.88, 0.56, 0.25, 0.85, 0.98);
    } else if (groupId === 3) {
      colors.push(0.18, 0.85, 0.74, 0.65, 0.98, 0.92);
    } else if (groupId === 4) {
      colors.push(0.65, 0.54, 0.98, 0.88, 0.82, 1);
    } else {
      colors.push(0.96, 0.51, 0.13, 0.25, 0.85, 0.98);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/targetFitting.ts
import * as THREE2 from "three";
function clamp(v, min, max) {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}
function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}
function computeQuantileSorted(sorted, q) {
  const n = sorted.length;
  if (n === 0) return 0;
  if (n === 1) return sorted[0];
  const pos = clamp(q, 0, 1) * (n - 1);
  const lo = Math.floor(pos);
  const hi = Math.min(n - 1, lo + 1);
  const frac = pos - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}
var AZIMUTH_BINS = 72;
function azimuthToContinuousBin(az) {
  let norm = (az + Math.PI) / (Math.PI * 2);
  norm -= Math.floor(norm);
  return norm * AZIMUTH_BINS;
}
function sampleCircularProfile(profile, az) {
  const n = profile.length;
  let fBin = azimuthToContinuousBin(az) - 0.5;
  if (fBin < 0) fBin += n;
  const i0 = Math.floor(fBin) % n;
  const i1 = (i0 + 1) % n;
  const t = fBin - Math.floor(fBin);
  return profile[i0] * (1 - t) + profile[i1] * t;
}
function smoothAndFillCircularProfile(rawBins, quantile, fallbackPhi, passes = 3) {
  const n = rawBins.length;
  const values = new Float64Array(n);
  const populated = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const arr = rawBins[i];
    if (arr.length > 0) {
      arr.sort((a, b) => a - b);
      const sorted = Float64Array.from(arr);
      values[i] = computeQuantileSorted(sorted, quantile);
      populated[i] = 1;
    }
  }
  let anyPopulated = false;
  for (let i = 0; i < n; i++) {
    if (populated[i]) {
      anyPopulated = true;
      break;
    }
  }
  if (!anyPopulated) {
    values.fill(fallbackPhi);
    return values;
  }
  for (let i = 0; i < n; i++) {
    if (populated[i]) continue;
    let dPrev = 1;
    while (dPrev < n && !populated[(i - dPrev + n) % n]) dPrev++;
    let dNext = 1;
    while (dNext < n && !populated[(i + dNext) % n]) dNext++;
    const vPrev = values[(i - dPrev + n) % n];
    const vNext = values[(i + dNext) % n];
    const w = dPrev / Math.max(1, dPrev + dNext);
    values[i] = vPrev * (1 - w) + vNext * w;
  }
  let cur = values;
  let tmp = new Float64Array(n);
  for (let pass = 0; pass < passes; pass++) {
    for (let i = 0; i < n; i++) {
      const prev = cur[(i - 1 + n) % n];
      const self = cur[i];
      const next = cur[(i + 1) % n];
      tmp[i] = 0.25 * prev + 0.5 * self + 0.25 * next;
    }
    const swap = cur;
    cur = tmp;
    tmp = swap;
  }
  return cur;
}
function closestPointOnTriangleBarycentric(px, py, pz, t, outBary) {
  const abx = t.bx - t.ax;
  const aby = t.by - t.ay;
  const abz = t.bz - t.az;
  const acx = t.cx - t.ax;
  const acy = t.cy - t.ay;
  const acz = t.cz - t.az;
  const apx = px - t.ax;
  const apy = py - t.ay;
  const apz = pz - t.az;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) {
    outBary[0] = 1;
    outBary[1] = 0;
    outBary[2] = 0;
    return 1;
  }
  const bpx = px - t.bx;
  const bpy = py - t.by;
  const bpz = pz - t.bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) {
    outBary[0] = 0;
    outBary[1] = 1;
    outBary[2] = 0;
    return 2;
  }
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v2 = d1 / (d1 - d3 || 1e-12);
    outBary[0] = 1 - v2;
    outBary[1] = v2;
    outBary[2] = 0;
    return 4;
  }
  const cpx = px - t.cx;
  const cpy = py - t.cy;
  const cpz = pz - t.cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) {
    outBary[0] = 0;
    outBary[1] = 0;
    outBary[2] = 1;
    return 3;
  }
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w2 = d2 / (d2 - d6 || 1e-12);
    outBary[0] = 1 - w2;
    outBary[1] = 0;
    outBary[2] = w2;
    return 6;
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w2 = (d4 - d3) / (d4 - d3 + (d5 - d6) || 1e-12);
    outBary[0] = 0;
    outBary[1] = 1 - w2;
    outBary[2] = w2;
    return 5;
  }
  const denom = 1 / (va + vb + vc || 1e-12);
  const v = vb * denom;
  const w = vc * denom;
  outBary[0] = 1 - v - w;
  outBary[1] = v;
  outBary[2] = w;
  return 0;
}
function evaluateFeaturePseudonormal(t, feature, outN) {
  if (feature === 1) {
    outN[0] = t.vnAx;
    outN[1] = t.vnAy;
    outN[2] = t.vnAz;
  } else if (feature === 2) {
    outN[0] = t.vnBx;
    outN[1] = t.vnBy;
    outN[2] = t.vnBz;
  } else if (feature === 3) {
    outN[0] = t.vnCx;
    outN[1] = t.vnCy;
    outN[2] = t.vnCz;
  } else if (feature === 4) {
    outN[0] = t.enABx;
    outN[1] = t.enABy;
    outN[2] = t.enABz;
  } else if (feature === 5) {
    outN[0] = t.enBCx;
    outN[1] = t.enBCy;
    outN[2] = t.enBCz;
  } else if (feature === 6) {
    outN[0] = t.enCAx;
    outN[1] = t.enCAy;
    outN[2] = t.enCAz;
  } else {
    outN[0] = t.nx;
    outN[1] = t.ny;
    outN[2] = t.nz;
  }
}
function populateAngleWeightedPseudonormals(triangles, weldEps, cranCx, cranCy, cranCz) {
  const invEps = 1 / Math.max(1e-7, weldEps);
  const vertKeyToId = /* @__PURE__ */ new Map();
  const triVertIds = new Int32Array(triangles.length * 3);
  let vertCount = 0;
  const getVertId = (x, y, z) => {
    const kx = Math.round(x * invEps);
    const ky = Math.round(y * invEps);
    const kz = Math.round(z * invEps);
    const key = `${kx},${ky},${kz}`;
    let id = vertKeyToId.get(key);
    if (id === void 0) {
      id = vertCount++;
      vertKeyToId.set(key, id);
    }
    return id;
  };
  let outwardVote = 0;
  for (let i = 0; i < triangles.length; i++) {
    const t = triangles[i];
    if (t.py > cranCy) {
      outwardVote += ((t.px - cranCx) * t.nx + (t.py - cranCy) * t.ny + (t.pz - cranCz) * t.nz) * t.area;
    }
  }
  if (outwardVote < 0) {
    for (let i = 0; i < triangles.length; i++) {
      const t = triangles[i];
      t.nx = -t.nx;
      t.ny = -t.ny;
      t.nz = -t.nz;
    }
  }
  for (let i = 0; i < triangles.length; i++) {
    const t = triangles[i];
    triVertIds[i * 3] = getVertId(t.ax, t.ay, t.az);
    triVertIds[i * 3 + 1] = getVertId(t.bx, t.by, t.bz);
    triVertIds[i * 3 + 2] = getVertId(t.cx, t.cy, t.cz);
  }
  const vNormals = new Float64Array(vertCount * 3);
  const edgeNormals = /* @__PURE__ */ new Map();
  const addEdgeNormal = (u, v, nx, ny, nz) => {
    const lo = u < v ? u : v;
    const hi = u < v ? v : u;
    const key = `${lo}:${hi}`;
    const cur = edgeNormals.get(key);
    if (cur) {
      cur[0] += nx;
      cur[1] += ny;
      cur[2] += nz;
    } else {
      edgeNormals.set(key, [nx, ny, nz]);
    }
  };
  const cornerAngle = (ux, uy, uz, vx, vy, vz) => {
    const lu = Math.hypot(ux, uy, uz) || 1e-12;
    const lv = Math.hypot(vx, vy, vz) || 1e-12;
    return Math.acos(clamp((ux * vx + uy * vy + uz * vz) / (lu * lv), -1, 1));
  };
  for (let i = 0; i < triangles.length; i++) {
    const t = triangles[i];
    if (t.area <= 1e-14) continue;
    const idA = triVertIds[i * 3];
    const idB = triVertIds[i * 3 + 1];
    const idC = triVertIds[i * 3 + 2];
    const angA = cornerAngle(
      t.bx - t.ax,
      t.by - t.ay,
      t.bz - t.az,
      t.cx - t.ax,
      t.cy - t.ay,
      t.cz - t.az
    );
    const angB = cornerAngle(
      t.ax - t.bx,
      t.ay - t.by,
      t.az - t.bz,
      t.cx - t.bx,
      t.cy - t.by,
      t.cz - t.bz
    );
    const angC = Math.max(0, Math.PI - angA - angB);
    vNormals[idA * 3] += t.nx * angA;
    vNormals[idA * 3 + 1] += t.ny * angA;
    vNormals[idA * 3 + 2] += t.nz * angA;
    vNormals[idB * 3] += t.nx * angB;
    vNormals[idB * 3 + 1] += t.ny * angB;
    vNormals[idB * 3 + 2] += t.nz * angB;
    vNormals[idC * 3] += t.nx * angC;
    vNormals[idC * 3 + 1] += t.ny * angC;
    vNormals[idC * 3 + 2] += t.nz * angC;
    addEdgeNormal(idA, idB, t.nx, t.ny, t.nz);
    addEdgeNormal(idB, idC, t.nx, t.ny, t.nz);
    addEdgeNormal(idC, idA, t.nx, t.ny, t.nz);
  }
  for (let v = 0; v < vertCount; v++) {
    const l = Math.hypot(
      vNormals[v * 3],
      vNormals[v * 3 + 1],
      vNormals[v * 3 + 2]
    );
    if (l > 1e-12) {
      vNormals[v * 3] /= l;
      vNormals[v * 3 + 1] /= l;
      vNormals[v * 3 + 2] /= l;
    }
  }
  for (const vec of edgeNormals.values()) {
    const l = Math.hypot(vec[0], vec[1], vec[2]);
    if (l > 1e-12) {
      vec[0] /= l;
      vec[1] /= l;
      vec[2] /= l;
    }
  }
  const readEdge = (u, v, fx, fy, fz) => {
    const lo = u < v ? u : v;
    const hi = u < v ? v : u;
    const e = edgeNormals.get(`${lo}:${hi}`);
    if (!e || e[0] === 0 && e[1] === 0 && e[2] === 0) return [fx, fy, fz];
    return e;
  };
  for (let i = 0; i < triangles.length; i++) {
    const t = triangles[i];
    const idA = triVertIds[i * 3];
    const idB = triVertIds[i * 3 + 1];
    const idC = triVertIds[i * 3 + 2];
    t.vnAx = vNormals[idA * 3] || t.nx;
    t.vnAy = vNormals[idA * 3 + 1] || t.ny;
    t.vnAz = vNormals[idA * 3 + 2] || t.nz;
    t.vnBx = vNormals[idB * 3] || t.nx;
    t.vnBy = vNormals[idB * 3 + 1] || t.ny;
    t.vnBz = vNormals[idB * 3 + 2] || t.nz;
    t.vnCx = vNormals[idC * 3] || t.nx;
    t.vnCy = vNormals[idC * 3 + 1] || t.ny;
    t.vnCz = vNormals[idC * 3 + 2] || t.nz;
    [t.enABx, t.enABy, t.enABz] = readEdge(idA, idB, t.nx, t.ny, t.nz);
    [t.enBCx, t.enBCy, t.enBCz] = readEdge(idB, idC, t.nx, t.ny, t.nz);
    [t.enCAx, t.enCAy, t.enCAz] = readEdge(idC, idA, t.nx, t.ny, t.nz);
  }
}
var TargetTriangleBVH = class {
  constructor(triangles, sourceIndices) {
    this.nodeCount = 0;
    this.scratchStack = new Int32Array(128);
    this.scratchBary = new Float64Array(3);
    this.scratchPseudo = new Float64Array(3);
    this.triangles = triangles;
    this.orderedIndices = new Uint32Array(sourceIndices);
    const maxNodes = Math.max(1, sourceIndices.length * 2);
    this.bounds = new Float32Array(maxNodes * 6);
    this.leftOrStart = new Int32Array(maxNodes);
    this.rightOrCount = new Int32Array(maxNodes);
    this.isLeaf = new Uint8Array(maxNodes);
    if (sourceIndices.length > 0) {
      this.buildRecursive(0, sourceIndices.length);
    }
  }
  buildRecursive(start, end) {
    const nodeIdx = this.nodeCount++;
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;
    let cMinX = Infinity;
    let cMinY = Infinity;
    let cMinZ = Infinity;
    let cMaxX = -Infinity;
    let cMaxY = -Infinity;
    let cMaxZ = -Infinity;
    for (let i = start; i < end; i++) {
      const t = this.triangles[this.orderedIndices[i]];
      const tMinX = Math.min(t.ax, t.bx, t.cx);
      const tMinY = Math.min(t.ay, t.by, t.cy);
      const tMinZ = Math.min(t.az, t.bz, t.cz);
      const tMaxX = Math.max(t.ax, t.bx, t.cx);
      const tMaxY = Math.max(t.ay, t.by, t.cy);
      const tMaxZ = Math.max(t.az, t.bz, t.cz);
      if (tMinX < minX) minX = tMinX;
      if (tMinY < minY) minY = tMinY;
      if (tMinZ < minZ) minZ = tMinZ;
      if (tMaxX > maxX) maxX = tMaxX;
      if (tMaxY > maxY) maxY = tMaxY;
      if (tMaxZ > maxZ) maxZ = tMaxZ;
      if (t.px < cMinX) cMinX = t.px;
      if (t.py < cMinY) cMinY = t.py;
      if (t.pz < cMinZ) cMinZ = t.pz;
      if (t.px > cMaxX) cMaxX = t.px;
      if (t.py > cMaxY) cMaxY = t.py;
      if (t.pz > cMaxZ) cMaxZ = t.pz;
    }
    const b6 = nodeIdx * 6;
    this.bounds[b6] = minX;
    this.bounds[b6 + 1] = minY;
    this.bounds[b6 + 2] = minZ;
    this.bounds[b6 + 3] = maxX;
    this.bounds[b6 + 4] = maxY;
    this.bounds[b6 + 5] = maxZ;
    const count = end - start;
    if (count <= 6) {
      this.isLeaf[nodeIdx] = 1;
      this.leftOrStart[nodeIdx] = start;
      this.rightOrCount[nodeIdx] = count;
      return nodeIdx;
    }
    const sx = cMaxX - cMinX;
    const sy = cMaxY - cMinY;
    const sz = cMaxZ - cMinZ;
    const axis = sx >= sy && sx >= sz ? 0 : sy >= sz ? 1 : 2;
    const splitVal = axis === 0 ? 0.5 * (cMinX + cMaxX) : axis === 1 ? 0.5 * (cMinY + cMaxY) : 0.5 * (cMinZ + cMaxZ);
    let mid = start;
    for (let i = start; i < end; i++) {
      const ti = this.orderedIndices[i];
      const t = this.triangles[ti];
      const c = axis === 0 ? t.px : axis === 1 ? t.py : t.pz;
      if (c < splitVal) {
        this.orderedIndices[i] = this.orderedIndices[mid];
        this.orderedIndices[mid] = ti;
        mid++;
      }
    }
    if (mid === start || mid === end) {
      mid = start + end >>> 1;
    }
    this.isLeaf[nodeIdx] = 0;
    const leftChild = this.buildRecursive(start, mid);
    const rightChild = this.buildRecursive(mid, end);
    this.leftOrStart[nodeIdx] = leftChild;
    this.rightOrCount[nodeIdx] = rightChild;
    return nodeIdx;
  }
  boxDistSq(nodeIdx, x, y, z) {
    const b6 = nodeIdx * 6;
    const dx = x < this.bounds[b6] ? this.bounds[b6] - x : x > this.bounds[b6 + 3] ? x - this.bounds[b6 + 3] : 0;
    const dy = y < this.bounds[b6 + 1] ? this.bounds[b6 + 1] - y : y > this.bounds[b6 + 4] ? y - this.bounds[b6 + 4] : 0;
    const dz = z < this.bounds[b6 + 2] ? this.bounds[b6 + 2] - z : z > this.bounds[b6 + 5] ? z - this.bounds[b6 + 5] : 0;
    return dx * dx + dy * dy + dz * dz;
  }
  queryClosest(x, y, z, maxDist, out, prefDirX = 0, prefDirY = 0, prefDirZ = 0, minNormalDot = -2) {
    if (this.nodeCount === 0) return false;
    const useNormalFilter = minNormalDot > -1 && prefDirX * prefDirX + prefDirY * prefDirY + prefDirZ * prefDirZ > 1e-8;
    let bestD2 = maxDist > 0 && Number.isFinite(maxDist) ? maxDist * maxDist : Infinity;
    let bestTri = -1;
    let bestFeature = 0;
    let bestQx = 0;
    let bestQy = 0;
    let bestQz = 0;
    let bestU = 0.5;
    let bestV = 0.5;
    let bestBaryU = 0;
    let bestBaryV = 0;
    const stack = this.scratchStack;
    const bary = this.scratchBary;
    let sp = 0;
    stack[sp++] = 0;
    while (sp > 0) {
      const node = stack[--sp];
      if (this.boxDistSq(node, x, y, z) > bestD2) continue;
      if (this.isLeaf[node]) {
        const start = this.leftOrStart[node];
        const end = start + this.rightOrCount[node];
        for (let i = start; i < end; i++) {
          const ti = this.orderedIndices[i];
          const t = this.triangles[ti];
          if (useNormalFilter && t.nx * prefDirX + t.ny * prefDirY + t.nz * prefDirZ < minNormalDot) {
            continue;
          }
          const feat = closestPointOnTriangleBarycentric(x, y, z, t, bary);
          const qx = bary[0] * t.ax + bary[1] * t.bx + bary[2] * t.cx;
          const qy = bary[0] * t.ay + bary[1] * t.by + bary[2] * t.cy;
          const qz = bary[0] * t.az + bary[1] * t.bz + bary[2] * t.cz;
          const ddx = x - qx;
          const ddy = y - qy;
          const ddz = z - qz;
          const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestTri = ti;
            bestFeature = feat;
            bestQx = qx;
            bestQy = qy;
            bestQz = qz;
            bestBaryU = bary[1];
            bestBaryV = bary[2];
            bestU = bary[0] * t.ua + bary[1] * t.ub + bary[2] * t.uc;
            bestV = bary[0] * t.va + bary[1] * t.vb + bary[2] * t.vc;
          }
        }
      } else {
        const left = this.leftOrStart[node];
        const right = this.rightOrCount[node];
        const dl = this.boxDistSq(left, x, y, z);
        const dr = this.boxDistSq(right, x, y, z);
        if (dl < dr) {
          if (dr <= bestD2) stack[sp++] = right;
          if (dl <= bestD2) stack[sp++] = left;
        } else {
          if (dl <= bestD2) stack[sp++] = left;
          if (dr <= bestD2) stack[sp++] = right;
        }
      }
    }
    if (bestTri < 0) return false;
    const hitTri = this.triangles[bestTri];
    evaluateFeaturePseudonormal(hitTri, bestFeature, this.scratchPseudo);
    const pnx = this.scratchPseudo[0];
    const pny = this.scratchPseudo[1];
    const pnz = this.scratchPseudo[2];
    const dist = Math.sqrt(bestD2);
    const dotPseudo = (x - bestQx) * pnx + (y - bestQy) * pny + (z - bestQz) * pnz;
    out.qx = bestQx;
    out.qy = bestQy;
    out.qz = bestQz;
    out.nx = hitTri.nx;
    out.ny = hitTri.ny;
    out.nz = hitTri.nz;
    out.pnx = pnx;
    out.pny = pny;
    out.pnz = pnz;
    out.u = bestU;
    out.v = bestV;
    out.baryU = bestBaryU;
    out.baryV = bestBaryV;
    out.dist = dist;
    out.signedDist = dotPseudo < 0 ? -dist : dist;
    out.triIndex = bestTri;
    return true;
  }
  rayIntersectsBox(nodeIdx, ox, oy, oz, invDx, invDy, invDz, maxT) {
    const b6 = nodeIdx * 6;
    const tx1 = (this.bounds[b6] - ox) * invDx;
    const tx2 = (this.bounds[b6 + 3] - ox) * invDx;
    let tmin = Math.min(tx1, tx2);
    let tmax = Math.max(tx1, tx2);
    const ty1 = (this.bounds[b6 + 1] - oy) * invDy;
    const ty2 = (this.bounds[b6 + 4] - oy) * invDy;
    tmin = Math.max(tmin, Math.min(ty1, ty2));
    tmax = Math.min(tmax, Math.max(ty1, ty2));
    const tz1 = (this.bounds[b6 + 2] - oz) * invDz;
    const tz2 = (this.bounds[b6 + 5] - oz) * invDz;
    tmin = Math.max(tmin, Math.min(tz1, tz2));
    tmax = Math.min(tmax, Math.max(tz1, tz2));
    if (tmax < Math.max(0, tmin) || tmin > maxT) return Infinity;
    return Math.max(0, tmin);
  }
  /**
   * Outward raycast from `(ox, oy, oz)` along unit `(dx, dy, dz)` returning the outermost valid front-facing intersection.
   */
  raycastOutward(ox, oy, oz, dx, dy, dz, out) {
    if (this.nodeCount === 0) return false;
    const invDx = Math.abs(dx) > 1e-12 ? 1 / dx : dx >= 0 ? 1e12 : -1e12;
    const invDy = Math.abs(dy) > 1e-12 ? 1 / dy : dy >= 0 ? 1e12 : -1e12;
    const invDz = Math.abs(dz) > 1e-12 ? 1 / dz : dz >= 0 ? 1e12 : -1e12;
    let bestT = -1;
    let bestTri = -1;
    let bestU = 0.5;
    let bestV = 0.5;
    const stack = this.scratchStack;
    let sp = 0;
    stack[sp++] = 0;
    while (sp > 0) {
      const node = stack[--sp];
      if (this.rayIntersectsBox(node, ox, oy, oz, invDx, invDy, invDz, 1e9) === Infinity) {
        continue;
      }
      if (this.isLeaf[node]) {
        const start = this.leftOrStart[node];
        const end = start + this.rightOrCount[node];
        for (let i = start; i < end; i++) {
          const ti = this.orderedIndices[i];
          const tr = this.triangles[ti];
          if (tr.nx * dx + tr.ny * dy + tr.nz * dz <= 0.04) continue;
          const e1x = tr.bx - tr.ax;
          const e1y = tr.by - tr.ay;
          const e1z = tr.bz - tr.az;
          const e2x = tr.cx - tr.ax;
          const e2y = tr.cy - tr.ay;
          const e2z = tr.cz - tr.az;
          const hx = dy * e2z - dz * e2y;
          const hy = dz * e2x - dx * e2z;
          const hz = dx * e2y - dy * e2x;
          const det = e1x * hx + e1y * hy + e1z * hz;
          if (Math.abs(det) < 1e-12) continue;
          const invDet = 1 / det;
          const sx = ox - tr.ax;
          const sy = oy - tr.ay;
          const sz = oz - tr.az;
          const bu = invDet * (sx * hx + sy * hy + sz * hz);
          if (bu < -1e-5 || bu > 1 + 1e-5) continue;
          const qx = sy * e1z - sz * e1y;
          const qy = sz * e1x - sx * e1z;
          const qz = sx * e1y - sy * e1x;
          const bv = invDet * (dx * qx + dy * qy + dz * qz);
          if (bv < -1e-5 || bu + bv > 1 + 1e-5) continue;
          const tRay = invDet * (e2x * qx + e2y * qy + e2z * qz);
          if (tRay > 0 && tRay > bestT) {
            bestT = tRay;
            bestTri = ti;
            const wB = clamp(bu, 0, 1);
            const wC = clamp(bv, 0, Math.max(0, 1 - wB));
            const wA = Math.max(0, 1 - wB - wC);
            bestU = wA * tr.ua + wB * tr.ub + wC * tr.uc;
            bestV = wA * tr.va + wB * tr.vb + wC * tr.vc;
          }
        }
      } else {
        stack[sp++] = this.leftOrStart[node];
        stack[sp++] = this.rightOrCount[node];
      }
    }
    if (bestTri < 0) return false;
    const hitTri = this.triangles[bestTri];
    out.qx = ox + dx * bestT;
    out.qy = oy + dy * bestT;
    out.qz = oz + dz * bestT;
    out.nx = hitTri.nx;
    out.ny = hitTri.ny;
    out.nz = hitTri.nz;
    out.pnx = hitTri.nx;
    out.pny = hitTri.ny;
    out.pnz = hitTri.nz;
    out.u = bestU;
    out.v = bestV;
    out.dist = 0;
    out.signedDist = 0;
    out.triIndex = bestTri;
    return true;
  }
};
function extractTargetHeadSurface(rawRoot, name = "target-head.glb") {
  rawRoot.updateMatrixWorld(true);
  const triangles = [];
  let hasMeshUVs = false;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  const vA = new THREE2.Vector3();
  const vB = new THREE2.Vector3();
  const vC = new THREE2.Vector3();
  const e1 = new THREE2.Vector3();
  const e2 = new THREE2.Vector3();
  const faceN = new THREE2.Vector3();
  rawRoot.traverse((obj) => {
    if (!(obj instanceof THREE2.Mesh) || !obj.geometry) return;
    const geo = obj.geometry;
    const pos = geo.getAttribute("position");
    if (!pos || pos.count < 3) return;
    const uvAttr = geo.getAttribute("uv");
    if (uvAttr && uvAttr.itemSize >= 2) {
      hasMeshUVs = true;
    }
    const index = geo.getIndex();
    const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);
    const matWorld = obj.matrixWorld;
    for (let t = 0; t < triCount; t++) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
      vA.fromBufferAttribute(pos, i0).applyMatrix4(matWorld);
      vB.fromBufferAttribute(pos, i1).applyMatrix4(matWorld);
      vC.fromBufferAttribute(pos, i2).applyMatrix4(matWorld);
      e1.subVectors(vB, vA);
      e2.subVectors(vC, vA);
      faceN.crossVectors(e1, e2);
      const twiceArea = faceN.length();
      if (twiceArea <= 1e-12) continue;
      faceN.multiplyScalar(1 / twiceArea);
      if (vA.x < minX) minX = vA.x;
      if (vB.x < minX) minX = vB.x;
      if (vC.x < minX) minX = vC.x;
      if (vA.x > maxX) maxX = vA.x;
      if (vB.x > maxX) maxX = vB.x;
      if (vC.x > maxX) maxX = vC.x;
      if (vA.y < minY) minY = vA.y;
      if (vB.y < minY) minY = vB.y;
      if (vC.y < minY) minY = vC.y;
      if (vA.y > maxY) maxY = vA.y;
      if (vB.y > maxY) maxY = vB.y;
      if (vC.y > maxY) maxY = vC.y;
      if (vA.z < minZ) minZ = vA.z;
      if (vB.z < minZ) minZ = vB.z;
      if (vC.z < minZ) minZ = vC.z;
      if (vA.z > maxZ) maxZ = vA.z;
      if (vB.z > maxZ) maxZ = vB.z;
      if (vC.z > maxZ) maxZ = vC.z;
      const ua = uvAttr ? uvAttr.getX(i0) : 0.5;
      const va = uvAttr ? uvAttr.getY(i0) : 0.5;
      const ub = uvAttr ? uvAttr.getX(i1) : 0.5;
      const vb = uvAttr ? uvAttr.getY(i1) : 0.5;
      const uc = uvAttr ? uvAttr.getX(i2) : 0.5;
      const vc = uvAttr ? uvAttr.getY(i2) : 0.5;
      triangles.push({
        ax: vA.x,
        ay: vA.y,
        az: vA.z,
        bx: vB.x,
        by: vB.y,
        bz: vB.z,
        cx: vC.x,
        cy: vC.y,
        cz: vC.z,
        px: (vA.x + vB.x + vC.x) / 3,
        py: (vA.y + vB.y + vC.y) / 3,
        pz: (vA.z + vB.z + vC.z) / 3,
        nx: faceN.x,
        ny: faceN.y,
        nz: faceN.z,
        vnAx: faceN.x,
        vnAy: faceN.y,
        vnAz: faceN.z,
        vnBx: faceN.x,
        vnBy: faceN.y,
        vnBz: faceN.z,
        vnCx: faceN.x,
        vnCy: faceN.y,
        vnCz: faceN.z,
        enABx: faceN.x,
        enABy: faceN.y,
        enABz: faceN.z,
        enBCx: faceN.x,
        enBCy: faceN.y,
        enBCz: faceN.z,
        enCAx: faceN.x,
        enCAy: faceN.y,
        enCAz: faceN.z,
        ua: Number.isFinite(ua) ? ua : 0.5,
        va: Number.isFinite(va) ? va : 0.5,
        ub: Number.isFinite(ub) ? ub : 0.5,
        vb: Number.isFinite(vb) ? vb : 0.5,
        uc: Number.isFinite(uc) ? uc : 0.5,
        vc: Number.isFinite(vc) ? vc : 0.5,
        area: twiceArea * 0.5,
        isScalp: false
      });
    }
  });
  if (triangles.length === 0) {
    throw new Error(
      "Target GLB contains no valid mesh triangles for MetaHuman scalp fitting."
    );
  }
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const spanZ = maxZ - minZ;
  const isFullBodyAspect = spanY > Math.max(spanX, spanZ) * 2.05;
  const roughCrownFloorY = isFullBodyAspect ? maxY - spanY * 0.13 : maxY - Math.min(spanY * 0.58, Math.max(spanX, spanZ) * 0.85);
  let domeMinX = Infinity;
  let domeMaxX = -Infinity;
  let domeMinZ = Infinity;
  let domeMaxZ = -Infinity;
  for (let i = 0; i < triangles.length; i++) {
    const t = triangles[i];
    if (t.py < roughCrownFloorY) continue;
    if (t.px < domeMinX) domeMinX = t.px;
    if (t.px > domeMaxX) domeMaxX = t.px;
    if (t.pz < domeMinZ) domeMinZ = t.pz;
    if (t.pz > domeMaxZ) domeMaxZ = t.pz;
  }
  if (!Number.isFinite(domeMinX)) {
    domeMinX = minX;
    domeMaxX = maxX;
    domeMinZ = minZ;
    domeMaxZ = maxZ;
  }
  const headHorizSpan = Math.max(domeMaxX - domeMinX, domeMaxZ - domeMinZ, 1e-4);
  const isCentimeters = headHorizSpan > 2.5;
  const unitToCm = isCentimeters ? 1 : 100;
  const unitToMeters = isCentimeters ? 0.01 : 1;
  const unitLabel = isCentimeters ? "cm" : "m";
  const vaultFloorY = maxY - Math.min(spanY * 0.42, 9 / unitToCm);
  const vaultCeilY = maxY - Math.min(spanY * 0.06, 1.2 / unitToCm);
  const vaultXs = [];
  const vaultZs = [];
  for (let i = 0; i < triangles.length; i++) {
    const t = triangles[i];
    if (t.py < vaultFloorY || t.py > vaultCeilY) continue;
    vaultXs.push(t.ax, t.bx, t.cx);
    vaultZs.push(t.az, t.bz, t.cz);
  }
  let cranCx;
  let cranCz;
  let cranRx;
  let cranRz;
  if (vaultXs.length >= 24) {
    vaultXs.sort((a, b) => a - b);
    vaultZs.sort((a, b) => a - b);
    const sx = Float64Array.from(vaultXs);
    const sz = Float64Array.from(vaultZs);
    const vMinX = computeQuantileSorted(sx, 5e-3);
    const vMaxX = computeQuantileSorted(sx, 0.995);
    const vMinZ = computeQuantileSorted(sz, 5e-3);
    const vMaxZ = computeQuantileSorted(sz, 0.995);
    cranCx = 0.5 * (vMinX + vMaxX);
    cranCz = 0.5 * (vMinZ + vMaxZ);
    cranRx = Math.max(4.5 / unitToCm, 0.5 * (vMaxX - vMinX) * 1.02);
    cranRz = Math.max(5 / unitToCm, 0.5 * (vMaxZ - vMinZ) * 1.02);
  } else {
    cranCx = 0.5 * (domeMinX + domeMaxX);
    cranCz = 0.5 * (domeMinZ + domeMaxZ);
    cranRx = Math.max(4.5 / unitToCm, 0.5 * (domeMaxX - domeMinX));
    cranRz = Math.max(5 / unitToCm, 0.5 * (domeMaxZ - domeMinZ));
  }
  const cranRy = Math.max(4.8 / unitToCm, 0.535 * (cranRx + cranRz));
  const cranCy = maxY - cranRy;
  populateAngleWeightedPseudonormals(
    triangles,
    2e-3 / unitToCm,
    cranCx,
    cranCy,
    cranCz
  );
  const midFaceTopY = cranCy - cranRy * 0.05;
  const midFaceBotY = cranCy - cranRy * 1.05;
  let maxMidPosZ = 0;
  let maxMidNegZ = 0;
  for (let i = 0; i < triangles.length; i++) {
    const t = triangles[i];
    if (t.py > midFaceTopY || t.py < midFaceBotY) continue;
    if (Math.abs(t.px - cranCx) > cranRx * 0.36) continue;
    const dz = t.pz - cranCz;
    if (dz > maxMidPosZ) maxMidPosZ = dz;
    if (-dz > maxMidNegZ) maxMidNegZ = -dz;
  }
  const forwardSignZ = maxMidNegZ > maxMidPosZ * 1.12 ? -1 : 1;
  let earAreaSum = 0;
  let earAbsXSum = 0;
  let earYSum = 0;
  let earZFwdSum = 0;
  for (let i = 0; i < triangles.length; i++) {
    const t = triangles[i];
    const qy = (t.py - cranCy) / cranRy;
    if (qy < -0.58 || qy > 0.14) continue;
    const absDx = Math.abs(t.px - cranCx);
    const qxAbs = absDx / cranRx;
    const qzFwd = (t.pz - cranCz) / cranRz * forwardSignZ;
    if (qxAbs > 0.98 && qzFwd > -0.38 && qzFwd < 0.22) {
      earAreaSum += t.area;
      earAbsXSum += absDx * t.area;
      earYSum += (t.py - cranCy) * t.area;
      earZFwdSum += (t.pz - cranCz) * forwardSignZ * t.area;
    }
  }
  const earAbsQx = earAreaSum > 0 ? clamp(earAbsXSum / earAreaSum / cranRx, 0.94, 1.16) : 1.01;
  const earQy = earAreaSum > 0 ? clamp(earYSum / earAreaSum / cranRy, -0.42, -0.04) : -0.22;
  const earQzFwd = earAreaSum > 0 ? clamp(earZFwdSum / earAreaSum / cranRz, -0.26, 0.06) : -0.08;
  const scalpList = [];
  const azBins = Array.from({ length: AZIMUTH_BINS }, () => []);
  let crownY = -Infinity;
  for (let i = 0; i < triangles.length; i++) {
    const t = triangles[i];
    const qx = (t.px - cranCx) / cranRx;
    const absQx = Math.abs(qx);
    const qy = (t.py - cranCy) / cranRy;
    const qzRaw = (t.pz - cranCz) / cranRz;
    const qzFwd = qzRaw * forwardSignZ;
    const qRad = Math.hypot(qx, qy, qzFwd);
    if (!hasMeshUVs) {
      const writeSphericalCorner = (vx, vy, vz) => {
        const dx = vx - cranCx;
        const dy = vy - cranCy;
        const dz = (vz - cranCz) * forwardSignZ;
        const r = Math.hypot(dx, dy, dz) || 1;
        const u = 0.5 + Math.atan2(dx * forwardSignZ, dz) / (Math.PI * 2);
        const v = 0.5 + Math.asin(clamp(dy / r, -1, 1)) / Math.PI;
        return [u, v];
      };
      [t.ua, t.va] = writeSphericalCorner(t.ax, t.ay, t.az);
      [t.ub, t.vb] = writeSphericalCorner(t.bx, t.by, t.bz);
      [t.uc, t.vc] = writeSphericalCorner(t.cx, t.cy, t.cz);
    }
    if (qy < -0.62 || qRad > 1.38) continue;
    const radialDot = (t.nx * qx + t.ny * qy + t.nz * qzRaw) / Math.max(1e-4, qRad);
    if (radialDot < 0.34) continue;
    const nFwd = t.nz * forwardSignZ;
    const nLat = Math.abs(t.nx);
    const qax = Math.abs(t.ax - cranCx) / cranRx;
    const qbx = Math.abs(t.bx - cranCx) / cranRx;
    const qcx = Math.abs(t.cx - cranCx) / cranRx;
    const minVertAbsQx = Math.min(qax, qbx, qcx);
    const qay = (t.ay - cranCy) / cranRy;
    const qby = (t.by - cranCy) / cranRy;
    const qcy = (t.cy - cranCy) / cranRy;
    const minVertQy = Math.min(qay, qby, qcy);
    const qazFwd = (t.az - cranCz) / cranRz * forwardSignZ;
    const qbzFwd = (t.bz - cranCz) / cranRz * forwardSignZ;
    const qczFwd = (t.cz - cranCz) / cranRz * forwardSignZ;
    const maxVertQzFwd = Math.max(qazFwd, qbzFwd, qczFwd);
    const evalEarEllip = (aqx, eqy, eqz) => Math.hypot(
      (aqx - earAbsQx) / 0.172,
      (eqy - earQy) / 0.275,
      (eqz - earQzFwd) / 0.168
    );
    const minEarEllipDist = Math.min(
      evalEarEllip(absQx, qy, qzFwd),
      evalEarEllip(qax, qay, qazFwd),
      evalEarEllip(qbx, qby, qbzFwd),
      evalEarEllip(qcx, qcy, qczFwd),
      evalEarEllip(
        0.5 * (qax + qbx),
        0.5 * (qay + qby),
        0.5 * (qazFwd + qbzFwd)
      ),
      evalEarEllip(
        0.5 * (qbx + qcx),
        0.5 * (qby + qcy),
        0.5 * (qbzFwd + qczFwd)
      ),
      evalEarEllip(
        0.5 * (qcx + qax),
        0.5 * (qcy + qay),
        0.5 * (qczFwd + qazFwd)
      )
    );
    if (minEarEllipDist < 1.04) continue;
    if (absQx > 0.93 && qy < earQy + 0.26 && qzFwd > earQzFwd - 0.19 && qzFwd < earQzFwd + 0.15 && radialDot < 0.68) {
      continue;
    }
    if (minVertAbsQx < 0.665 && maxVertQzFwd > 0.495 && minVertQy < 0.585) {
      continue;
    }
    if (qzFwd > earQzFwd + 0.11) {
      const isLateralTemple = absQx >= 0.69 && minVertAbsQx >= 0.665 && nLat >= 0.42 && nFwd <= 0.68 && qzFwd <= 0.59;
      if (isLateralTemple) {
        const fwdFade = smoothstep(earQzFwd + 0.24, 0.58, qzFwd);
        const minTempleQy = -0.06 + 0.62 * fwdFade;
        if (qy < minTempleQy) continue;
      } else {
        const antT = smoothstep(0.1, 0.72, qzFwd);
        const cornerLift = 0.04 * smoothstep(0.26, 0.6, absQx);
        const minForeheadHairlineQy = 0.14 + (0.5 + cornerLift) * antT;
        if (qy < minForeheadHairlineQy) continue;
        if (qzFwd > 0.42 && nFwd > 0.55 && qy < 0.62) continue;
      }
    } else {
      const overEarT = 1 - smoothstep(0, 0.42, earQzFwd + 0.11 - qzFwd);
      const minPosteriorQy = -0.46 + (Math.max(0.06, earQy + 0.28) - -0.46) * overEarT;
      if (qy < minPosteriorQy) continue;
    }
    t.isScalp = true;
    scalpList.push(i);
    const triTopY = Math.max(t.ay, t.by, t.cy);
    if (triTopY > crownY) crownY = triTopY;
    const recordSample = (vx, vy, vz) => {
      const ux = (vx - cranCx) / cranRx * forwardSignZ;
      const uy = (vy - cranCy) / cranRy;
      const uz = (vz - cranCz) / cranRz * forwardSignZ;
      const r = Math.hypot(ux, uy, uz);
      if (r < 1e-6) return;
      const az = Math.atan2(ux, uz);
      const phi = Math.acos(clamp(uy / r, -1, 1));
      const bIdx = Math.floor(azimuthToContinuousBin(az)) % AZIMUTH_BINS;
      azBins[bIdx].push(phi);
    };
    recordSample(t.ax, t.ay, t.az);
    recordSample(t.bx, t.by, t.bz);
    recordSample(t.cx, t.cy, t.cz);
    recordSample(0.5 * (t.ax + t.bx), 0.5 * (t.ay + t.by), 0.5 * (t.az + t.bz));
    recordSample(0.5 * (t.bx + t.cx), 0.5 * (t.by + t.cy), 0.5 * (t.bz + t.cz));
    recordSample(0.5 * (t.cx + t.ax), 0.5 * (t.cy + t.ay), 0.5 * (t.cz + t.az));
    recordSample(t.px, t.py, t.pz);
  }
  if (scalpList.length === 0) {
    for (let i = 0; i < triangles.length; i++) {
      const t = triangles[i];
      if (t.py >= cranCy + cranRy * 0.25 && t.ny > 0.2) {
        t.isScalp = true;
        scalpList.push(i);
        const triTopY = Math.max(t.ay, t.by, t.cy);
        if (triTopY > crownY) crownY = triTopY;
      }
    }
  }
  if (!Number.isFinite(crownY)) {
    crownY = maxY;
  }
  const scalpAzimuthMaxPhi = smoothAndFillCircularProfile(
    azBins,
    0.985,
    1.35,
    3
  );
  const scalpTriangleIndices = new Uint32Array(scalpList);
  const allTriangleIndices = new Uint32Array(triangles.length);
  for (let i = 0; i < triangles.length; i++) {
    allTriangleIndices[i] = i;
  }
  const scalpBVH = new TargetTriangleBVH(triangles, scalpTriangleIndices);
  const fullHeadBVH = new TargetTriangleBVH(triangles, allTriangleIndices);
  const neckPivot = [
    cranCx,
    cranCy - cranRy * 1.48,
    cranCz
  ];
  const canonicalLod0 = extractCanonicalLod0HeadMesh(rawRoot, name);
  return {
    name,
    triangleCount: triangles.length,
    scalpTriangleCount: scalpTriangleIndices.length,
    hasMeshUVs,
    unitToCm,
    unitToMeters,
    unitLabel,
    forwardSignZ,
    boundsMin: [minX, minY, minZ],
    boundsMax: [maxX, maxY, maxZ],
    cranCenter: [cranCx, cranCy, cranCz],
    cranRadii: [cranRx, cranRy, cranRz],
    earOffset: [
      earAbsQx * cranRx,
      earQy * cranRy,
      earQzFwd * cranRz * forwardSignZ
    ],
    scalpAzimuthMaxPhi,
    crownY,
    neckPivot,
    triangles,
    scalpTriangleIndices,
    queryNearestScalpPoint: (x, y, z, maxDist, out, prefDirX = 0, prefDirY = 0, prefDirZ = 0, minNormalDot = -2) => scalpBVH.queryClosest(
      x,
      y,
      z,
      maxDist,
      out,
      prefDirX,
      prefDirY,
      prefDirZ,
      minNormalDot
    ),
    raycastScalp: (ox, oy, oz, dx, dy, dz, out) => scalpBVH.raycastOutward(ox, oy, oz, dx, dy, dz, out),
    queryNearestHeadPoint: (x, y, z, maxDist, out) => fullHeadBVH.queryClosest(x, y, z, maxDist, out),
    canonicalLod0
  };
}
function evaluateFullHeadRootResiduals(targetHead, nativePositions, pointsPerStrand, curveIndices) {
  const nativeToMm = targetHead.unitToCm * 10;
  const nativeToCm = targetHead.unitToCm;
  const totalCurves = curveIndices ? curveIndices.length : Math.floor(nativePositions.length / (pointsPerStrand * 3));
  if (totalCurves === 0) {
    return {
      evaluatedRootCount: 0,
      within2MmCount: 0,
      insideOver2MmCount: 0,
      outsideOver2MmCount: 0,
      shortRootCount: 0,
      shortMissOver2MmCount: 0,
      medianAbsMm: 0,
      p95AbsMm: 0,
      maxAbsMm: 0
    };
  }
  const absDistsMm = new Float64Array(totalCurves);
  const hit = {
    qx: 0,
    qy: 0,
    qz: 0,
    nx: 0,
    ny: 1,
    nz: 0,
    pnx: 0,
    pny: 1,
    pnz: 0,
    u: 0.5,
    v: 0.5,
    dist: 0,
    signedDist: 0,
    triIndex: -1
  };
  let insideOver2MmCount = 0;
  let outsideOver2MmCount = 0;
  let within2MmCount = 0;
  let shortRootCount = 0;
  let shortMissOver2MmCount = 0;
  let maxAbsMm = 0;
  for (let i = 0; i < totalCurves; i++) {
    const c = curveIndices ? curveIndices[i] : i;
    const base = c * pointsPerStrand * 3;
    const rx = nativePositions[base];
    const ry = nativePositions[base + 1];
    const rz = nativePositions[base + 2];
    let arcLenCm = 0;
    for (let p = 1; p < pointsPerStrand; p++) {
      const i0 = base + (p - 1) * 3;
      const i1 = base + p * 3;
      arcLenCm += Math.hypot(
        nativePositions[i1] - nativePositions[i0],
        nativePositions[i1 + 1] - nativePositions[i0 + 1],
        nativePositions[i1 + 2] - nativePositions[i0 + 2]
      );
    }
    arcLenCm *= nativeToCm;
    const isShort = arcLenCm < 2;
    if (isShort) shortRootCount++;
    targetHead.queryNearestHeadPoint(rx, ry, rz, Infinity, hit);
    const signedMm = hit.signedDist * nativeToMm;
    const absMm = Math.abs(signedMm);
    absDistsMm[i] = absMm;
    if (absMm > maxAbsMm) maxAbsMm = absMm;
    if (signedMm < -2) {
      insideOver2MmCount++;
      if (isShort) shortMissOver2MmCount++;
    } else if (signedMm > 2) {
      outsideOver2MmCount++;
      if (isShort) shortMissOver2MmCount++;
    } else {
      within2MmCount++;
    }
  }
  absDistsMm.sort();
  const round3 = (v) => Math.round(v * 1e3) / 1e3;
  return {
    evaluatedRootCount: totalCurves,
    within2MmCount,
    insideOver2MmCount,
    outsideOver2MmCount,
    shortRootCount,
    shortMissOver2MmCount,
    medianAbsMm: round3(computeQuantileSorted(absDistsMm, 0.5)),
    p95AbsMm: round3(computeQuantileSorted(absDistsMm, 0.95)),
    maxAbsMm: round3(maxAbsMm)
  };
}
function buildClampedTransportRotation(fromX, fromY, fromZ, toX, toY, toZ, weight, maxAngleRad, outMat9) {
  const ax = fromY * toZ - fromZ * toY;
  const ay = fromZ * toX - fromX * toZ;
  const az = fromX * toY - fromY * toX;
  const sinA = Math.hypot(ax, ay, az);
  const cosA = clamp(fromX * toX + fromY * toY + fromZ * toZ, -1, 1);
  if (sinA < 1e-6 || weight <= 0 || maxAngleRad <= 0) {
    outMat9[0] = 1;
    outMat9[1] = 0;
    outMat9[2] = 0;
    outMat9[3] = 0;
    outMat9[4] = 1;
    outMat9[5] = 0;
    outMat9[6] = 0;
    outMat9[7] = 0;
    outMat9[8] = 1;
    return;
  }
  const rawAngle = Math.atan2(sinA, cosA);
  const angle = Math.min(maxAngleRad, rawAngle * weight);
  const kx = ax / sinA;
  const ky = ay / sinA;
  const kz = az / sinA;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const omc = 1 - c;
  outMat9[0] = c + kx * kx * omc;
  outMat9[1] = kx * ky * omc - kz * s;
  outMat9[2] = kx * kz * omc + ky * s;
  outMat9[3] = ky * kx * omc + kz * s;
  outMat9[4] = c + ky * ky * omc;
  outMat9[5] = ky * kz * omc - kx * s;
  outMat9[6] = kz * kx * omc - ky * s;
  outMat9[7] = kz * ky * omc + kx * s;
  outMat9[8] = c + kz * kz * omc;
}
function fitStrandCloudToTargetHead(cloud, volume, targetHead, options = {}) {
  const cleanXf = sanitizeGroomExportTransform(options.exportTransform);
  const targetImportFrame = options.targetImportFrame ?? "ue5InterchangeXZY";
  const N = cloud.strandCount;
  const P = cloud.pointsPerStrand;
  const faceUnit = volume ? Math.max(0.16, volume.semantics.faceUnit) : 0.42;
  const defaultCmPerNorm = 0.074 / faceUnit * 100;
  const activeScalpIndices = [];
  const rootXs = [];
  const rootYs = [];
  const rootZs = [];
  for (let s = 0; s < N; s++) {
    if (cloud.strandActive && cloud.strandActive[s] === 0) continue;
    if ((cloud.strandGroupIds[s] ?? 0) !== 0) continue;
    activeScalpIndices.push(s);
    const b = s * P * 3;
    rootXs.push(cloud.positions[b]);
    rootYs.push(cloud.positions[b + 1]);
    rootZs.push(cloud.positions[b + 2]);
  }
  let srcCx = volume ? volume.semantics.craniumCenter[0] : 0;
  let srcCy = volume ? volume.semantics.craniumCenter[1] : 1.05;
  let srcCz = volume ? volume.semantics.craniumCenter[2] : 0;
  let srcDomeRx = volume ? Math.max(0.06, volume.semantics.craniumRadii[0]) : 0.22;
  let srcDomeRy = volume ? Math.max(0.06, volume.semantics.craniumRadii[1]) : 0.25;
  let srcDomeRz = volume ? Math.max(0.06, volume.semantics.craniumRadii[2]) : 0.24;
  if (activeScalpIndices.length >= 16) {
    const sx = Float64Array.from(rootXs).sort();
    const sy = Float64Array.from(rootYs).sort();
    const sz = Float64Array.from(rootZs).sort();
    const x01 = computeQuantileSorted(sx, 0.01);
    const x99 = computeQuantileSorted(sx, 0.99);
    const y98 = computeQuantileSorted(sy, 0.985);
    const z02 = computeQuantileSorted(sz, 0.015);
    const z98 = computeQuantileSorted(sz, 0.985);
    srcCx = 0.5 * (x01 + x99);
    srcDomeRx = Math.max(0.06, 0.5 * (x99 - x01));
    const rawRootMidZ = 0.5 * (z02 + z98);
    srcDomeRz = Math.max(0.06, 0.5 * (z98 - z02));
    if (volume) {
      const sem = volume.semantics;
      const earEqY = sem.earCenter[1] + 0.22 * sem.craniumRadii[1];
      srcCy = 0.5 * (sem.craniumCenter[1] + earEqY);
      const earAnchoredCz = sem.earCenter[2] + 0.12 * srcDomeRz;
      srcCz = 0.55 * rawRootMidZ + 0.45 * earAnchoredCz;
    } else {
      srcCz = rawRootMidZ;
      const y10 = computeQuantileSorted(sy, 0.1);
      srcCy = y10 + 0.35 * (y98 - y10);
    }
    srcDomeRy = Math.max(0.06, y98 - srcCy);
  }
  const srcAzBins = Array.from({ length: AZIMUTH_BINS }, () => []);
  for (let i = 0; i < activeScalpIndices.length; i++) {
    const s = activeScalpIndices[i];
    const b = s * P * 3;
    const ux = (cloud.positions[b] - srcCx) / srcDomeRx;
    const uy = (cloud.positions[b + 1] - srcCy) / srcDomeRy;
    const uz = (cloud.positions[b + 2] - srcCz) / srcDomeRz;
    const r = Math.hypot(ux, uy, uz);
    if (r < 1e-6) continue;
    const az = Math.atan2(ux, uz);
    const phi = Math.acos(clamp(uy / r, -1, 1));
    const bIdx = Math.floor(azimuthToContinuousBin(az)) % AZIMUTH_BINS;
    srcAzBins[bIdx].push(phi);
  }
  const srcAzimuthMaxPhi = smoothAndFillCircularProfile(
    srcAzBins,
    0.985,
    1.35,
    3
  );
  const binRatios = new Float64Array(AZIMUTH_BINS);
  for (let i = 0; i < AZIMUTH_BINS; i++) {
    binRatios[i] = clamp(
      targetHead.scalpAzimuthMaxPhi[i] / Math.max(0.25, srcAzimuthMaxPhi[i]),
      0.55,
      1.45
    );
  }
  const sortedRatios = Float64Array.from(binRatios).sort();
  const crownIsotropicPhiRatio = computeQuantileSorted(sortedRatios, 0.5);
  const DERM_AZ_BINS = 36;
  const DERM_PHI_BINS = 12;
  const DERM_PHI_MAX = 1.95;
  const dermCellLists = Array.from(
    { length: DERM_AZ_BINS * DERM_PHI_BINS },
    () => []
  );
  const allRootRadii = [];
  for (let i = 0; i < activeScalpIndices.length; i++) {
    const s = activeScalpIndices[i];
    const b = s * P * 3;
    const dx = cloud.positions[b] - srcCx;
    const dy = cloud.positions[b + 1] - srcCy;
    const dz = cloud.positions[b + 2] - srcCz;
    const rWorld = Math.hypot(dx, dy, dz);
    if (rWorld < 1e-5) continue;
    allRootRadii.push(rWorld);
    const ux = dx / srcDomeRx;
    const uy = dy / srcDomeRy;
    const uz = dz / srcDomeRz;
    const ur = Math.hypot(ux, uy, uz) || 1;
    const az = Math.atan2(ux, uz);
    const phi = Math.acos(clamp(uy / ur, -1, 1));
    let azNorm = (az + Math.PI) / (Math.PI * 2);
    azNorm -= Math.floor(azNorm);
    const aIdx = Math.min(DERM_AZ_BINS - 1, Math.floor(azNorm * DERM_AZ_BINS));
    const pIdx = Math.min(
      DERM_PHI_BINS - 1,
      Math.floor(clamp(phi, 0, DERM_PHI_MAX) / DERM_PHI_MAX * DERM_PHI_BINS)
    );
    dermCellLists[pIdx * DERM_AZ_BINS + aIdx].push(rWorld);
  }
  allRootRadii.sort((a, b) => a - b);
  const fallbackDermalR = allRootRadii.length > 0 ? computeQuantileSorted(Float64Array.from(allRootRadii), 0.22) : Math.sqrt(srcDomeRx * srcDomeRz) * 0.9;
  const srcDermalGrid = new Float64Array(DERM_AZ_BINS * DERM_PHI_BINS);
  const dermPop = new Uint8Array(DERM_AZ_BINS * DERM_PHI_BINS);
  for (let c = 0; c < dermCellLists.length; c++) {
    const arr = dermCellLists[c];
    if (arr.length > 0) {
      arr.sort((a, b) => a - b);
      srcDermalGrid[c] = computeQuantileSorted(Float64Array.from(arr), 0.22);
      dermPop[c] = 1;
    } else {
      srcDermalGrid[c] = fallbackDermalR;
    }
  }
  for (let pIdx = 0; pIdx < DERM_PHI_BINS; pIdx++) {
    const rowOff = pIdx * DERM_AZ_BINS;
    for (let aIdx = 0; aIdx < DERM_AZ_BINS; aIdx++) {
      if (dermPop[rowOff + aIdx]) continue;
      let sum = 0;
      let cnt = 0;
      for (let dp = -1; dp <= 1; dp++) {
        const np = pIdx + dp;
        if (np < 0 || np >= DERM_PHI_BINS) continue;
        for (let da = -2; da <= 2; da++) {
          const na = (aIdx + da + DERM_AZ_BINS) % DERM_AZ_BINS;
          if (dermPop[np * DERM_AZ_BINS + na]) {
            sum += srcDermalGrid[np * DERM_AZ_BINS + na];
            cnt++;
          }
        }
      }
      if (cnt > 0) srcDermalGrid[rowOff + aIdx] = sum / cnt;
    }
  }
  const sampleSourceDermalRadius = (az, phi) => {
    let azNorm = (az + Math.PI) / (Math.PI * 2);
    azNorm -= Math.floor(azNorm);
    let fA = azNorm * DERM_AZ_BINS - 0.5;
    if (fA < 0) fA += DERM_AZ_BINS;
    const a0 = Math.floor(fA) % DERM_AZ_BINS;
    const a1 = (a0 + 1) % DERM_AZ_BINS;
    const tA = fA - Math.floor(fA);
    const fP = clamp(
      phi / DERM_PHI_MAX * DERM_PHI_BINS - 0.5,
      0,
      DERM_PHI_BINS - 1.0001
    );
    const p0 = Math.floor(fP);
    const p1 = Math.min(DERM_PHI_BINS - 1, p0 + 1);
    const tP = fP - p0;
    const r00 = srcDermalGrid[p0 * DERM_AZ_BINS + a0];
    const r10 = srcDermalGrid[p0 * DERM_AZ_BINS + a1];
    const r01 = srcDermalGrid[p1 * DERM_AZ_BINS + a0];
    const r11 = srcDermalGrid[p1 * DERM_AZ_BINS + a1];
    const r0 = r00 * (1 - tA) + r10 * tA;
    const r1 = r01 * (1 - tA) + r11 * tA;
    return r0 * (1 - tP) + r1 * tP;
  };
  const srcSkullHorizR = volume ? (() => {
    const sem = volume.semantics;
    const innerRx = Math.max(
      0.05,
      Math.min(
        sem.earCenter[0] > 0.04 ? sem.earCenter[0] * 0.98 : sem.craniumRadii[0],
        sem.craniumRadii[0]
      )
    );
    const innerRz = Math.max(
      innerRx,
      Math.min(sem.craniumRadii[2] * 0.9, innerRx * 1.32)
    );
    return Math.sqrt(innerRx * innerRz);
  })() : Math.sqrt(srcDomeRx * srcDomeRz) * 0.88;
  const [tgtCx, tgtCy, tgtCz] = targetHead.cranCenter;
  const [tgtRx, tgtRy, tgtRz] = targetHead.cranRadii;
  const tgtHorizR = Math.sqrt(tgtRx * tgtRz);
  const baselineScaleToNative = defaultCmPerNorm / targetHead.unitToCm;
  const skullRatioScale = tgtHorizR / Math.max(0.04, srcSkullHorizR);
  const baseScaleToNative = clamp(
    0.88 * skullRatioScale + 0.12 * baselineScaleToNative,
    baselineScaleToNative * 0.55,
    baselineScaleToNative * 2.15
  );
  const scaleToNative = baseScaleToNative * cleanXf.scale;
  const lengthScaleToCm = scaleToNative * targetHead.unitToCm;
  const fwdSign = targetHead.forwardSignZ;
  const cmToNative = 1 / targetHead.unitToCm;
  const xfOffsetNativeX = targetImportFrame === "ue5XForwardZNegXY" ? -cleanXf.offsetYCm * cmToNative : cleanXf.offsetXCm * cmToNative;
  const xfOffsetNativeY = cleanXf.offsetZCm * cmToNative;
  const xfOffsetNativeZ = targetImportFrame === "ue5XForwardZNegXY" ? cleanXf.offsetXCm * cmToNative : cleanXf.offsetYCm * cmToNative;
  const [pivX, pivY, pivZ] = targetHead.neckPivot;
  const applyExportTransformNative = (bx, by, bz, out) => {
    out[0] = pivX + (bx - pivX) * cleanXf.scale + xfOffsetNativeX;
    out[1] = pivY + (by - pivY) * cleanXf.scale + xfOffsetNativeY;
    out[2] = pivZ + (bz - pivZ) * cleanXf.scale + xfOffsetNativeZ;
  };
  const computeTargetSphericalUV = (nx, ny, nz) => {
    const dx = (nx - tgtCx) * fwdSign;
    const dy = ny - tgtCy;
    const dz = (nz - tgtCz) * fwdSign;
    const r = Math.hypot(dx, dy, dz) || 1;
    const u = 0.5 + Math.atan2(dx, dz) / (Math.PI * 2);
    const v = 0.5 + Math.asin(clamp(dy / r, -1, 1)) / Math.PI;
    return [u, v];
  };
  const nativePositions = new Float32Array(N * P * 3);
  const rootUVs = new Float32Array(N * 2);
  const fittedMask = new Uint8Array(N);
  const xfPt = new Float64Array(3);
  const rotMat = new Float64Array(9);
  const hit = {
    qx: 0,
    qy: 0,
    qz: 0,
    nx: 0,
    ny: 1,
    nz: 0,
    pnx: 0,
    pny: 1,
    pnz: 0,
    u: 0.5,
    v: 0.5,
    dist: 0,
    signedDist: 0,
    triIndex: -1
  };
  const rayOriginX = tgtCx;
  const rayOriginY = tgtCy - tgtRy * 0.06;
  const rayOriginZ = tgtCz;
  const skinClearanceNative = 0.045 * cmToNative;
  const shaftQueryRadius = Math.max(2.2 * cmToNative, skinClearanceNative * 6);
  let fittedScalpRootCount = 0;
  let totalScalpRootCount = 0;
  for (let s = 0; s < N; s++) {
    const isActive = !cloud.strandActive || cloud.strandActive[s] !== 0;
    const gid = cloud.strandGroupIds[s] ?? 0;
    const sBase = s * P * 3;
    const srx = cloud.positions[sBase];
    const sry = cloud.positions[sBase + 1];
    const srz = cloud.positions[sBase + 2];
    let srcArcLen = 0;
    for (let p = 1; p < P; p++) {
      const i0 = sBase + (p - 1) * 3;
      const i1 = sBase + p * 3;
      srcArcLen += Math.hypot(
        cloud.positions[i1] - cloud.positions[i0],
        cloud.positions[i1 + 1] - cloud.positions[i0 + 1],
        cloud.positions[i1 + 2] - cloud.positions[i0 + 2]
      );
    }
    const isShortStrand = srcArcLen * lengthScaleToCm < 2;
    let seatX;
    let seatY;
    let seatZ;
    let surfNx = 0;
    let surfNy = 1;
    let surfNz = 0;
    let srcOutX = 0;
    let srcOutY = 1;
    let srcOutZ = 0;
    let rootU = 0.5;
    let rootV = 0.5;
    let didFit = false;
    if (isActive && gid === 0) {
      totalScalpRootCount++;
      const ux = (srx - srcCx) / srcDomeRx;
      const uy = (sry - srcCy) / srcDomeRy;
      const uz = (srz - srcCz) / srcDomeRz;
      const ur = Math.hypot(ux, uy, uz) || 1;
      srcOutX = ux / ur * fwdSign;
      srcOutY = uy / ur;
      srcOutZ = uz / ur * fwdSign;
      const az = Math.atan2(ux, uz);
      const phiSrc = Math.acos(clamp(uy / ur, -1, 1));
      const phiSrcMax = Math.max(
        0.25,
        sampleCircularProfile(srcAzimuthMaxPhi, az)
      );
      const phiTgtMax = Math.max(
        0.25,
        sampleCircularProfile(targetHead.scalpAzimuthMaxPhi, az)
      );
      const uPhi = phiSrc / phiSrcMax;
      const frontness = smoothstep(0.64, 0.88, Math.cos(az));
      const maxAllowRatio = 1.72 - 0.7 * frontness;
      const azRatio = clamp(phiTgtMax / phiSrcMax, 0.52, maxAllowRatio);
      const crownRatio = Math.min(crownIsotropicPhiRatio, maxAllowRatio);
      const blend = smoothstep(0.08, 0.72, uPhi);
      const effRatio = crownRatio * (1 - blend) + azRatio * blend;
      let phiTgt = phiSrc * effRatio;
      const softStart = phiTgtMax * 0.9;
      const hardCap = phiTgtMax * 0.992;
      if (phiTgt > softStart) {
        const span = Math.max(1e-4, hardCap - softStart);
        phiTgt = softStart + span * Math.tanh((phiTgt - softStart) / span);
      }
      const sinPhi = Math.sin(phiTgt);
      const cosPhi = Math.cos(phiTgt);
      const dirX = sinPhi * Math.sin(az) * fwdSign;
      const dirY = cosPhi;
      const dirZ = sinPhi * Math.cos(az) * fwdSign;
      const candX = tgtCx + dirX * tgtRx;
      const candY = tgtCy + dirY * tgtRy;
      const candZ = tgtCz + dirZ * tgtRz;
      let rdx = candX - rayOriginX;
      let rdy = candY - rayOriginY;
      let rdz = candZ - rayOriginZ;
      const rLen = Math.hypot(rdx, rdy, rdz) || 1;
      rdx /= rLen;
      rdy /= rLen;
      rdz /= rLen;
      let projected = targetHead.raycastScalp(
        rayOriginX,
        rayOriginY,
        rayOriginZ,
        rdx,
        rdy,
        rdz,
        hit
      );
      if (!projected) {
        projected = targetHead.queryNearestScalpPoint(
          candX,
          candY,
          candZ,
          Infinity,
          hit,
          rdx,
          rdy,
          rdz,
          0
        );
      }
      if (!projected) {
        projected = targetHead.queryNearestScalpPoint(
          candX,
          candY,
          candZ,
          Infinity,
          hit
        );
      }
      if (projected) {
        seatX = hit.qx;
        seatY = hit.qy;
        seatZ = hit.qz;
        surfNx = hit.nx;
        surfNy = hit.ny;
        surfNz = hit.nz;
        rootU = hit.u;
        rootV = hit.v;
        didFit = true;
        fittedScalpRootCount++;
        fittedMask[s] = 1;
      } else {
        seatX = candX;
        seatY = candY;
        seatZ = candZ;
        surfNx = rdx;
        surfNy = rdy;
        surfNz = rdz;
      }
    } else {
      seatX = tgtCx + (srx - srcCx) * fwdSign * baseScaleToNative;
      seatY = tgtCy + (sry - srcCy) * baseScaleToNative;
      seatZ = tgtCz + (srz - srcCz) * fwdSign * baseScaleToNative;
      if (isActive && targetHead.queryNearestHeadPoint(
        seatX,
        seatY,
        seatZ,
        3 * cmToNative,
        hit
      )) {
        seatX = hit.qx;
        seatY = hit.qy;
        seatZ = hit.qz;
        surfNx = hit.nx;
        surfNy = hit.ny;
        surfNz = hit.nz;
        rootU = hit.u;
        rootV = hit.v;
        didFit = true;
        fittedMask[s] = 1;
      }
    }
    applyExportTransformNative(seatX, seatY, seatZ, xfPt);
    const finalRootX = xfPt[0];
    const finalRootY = xfPt[1];
    const finalRootZ = xfPt[2];
    if (!didFit) {
      [rootU, rootV] = computeTargetSphericalUV(
        finalRootX,
        finalRootY,
        finalRootZ
      );
    }
    rootUVs[s * 2] = rootU;
    rootUVs[s * 2 + 1] = rootV;
    nativePositions[sBase] = finalRootX;
    nativePositions[sBase + 1] = finalRootY;
    nativePositions[sBase + 2] = finalRootZ;
    if (isActive && gid === 0 && didFit) {
      buildClampedTransportRotation(
        srcOutX,
        srcOutY,
        srcOutZ,
        surfNx,
        surfNy,
        surfNz,
        isShortStrand ? 0.92 : 0.55,
        isShortStrand ? 0.52 : 0.34,
        rotMat
      );
    } else {
      rotMat[0] = 1;
      rotMat[1] = 0;
      rotMat[2] = 0;
      rotMat[3] = 0;
      rotMat[4] = 1;
      rotMat[5] = 0;
      rotMat[6] = 0;
      rotMat[7] = 0;
      rotMat[8] = 1;
    }
    let lockElevNative = 0;
    if (isActive && gid === 0 && didFit && !isShortStrand) {
      const rdx0 = srx - srcCx;
      const rdy0 = sry - srcCy;
      const rdz0 = srz - srcCz;
      const rRootWorld = Math.hypot(rdx0, rdy0, rdz0);
      const ux0 = rdx0 / srcDomeRx;
      const uy0 = rdy0 / srcDomeRy;
      const uz0 = rdz0 / srcDomeRz;
      const ur0 = Math.hypot(ux0, uy0, uz0) || 1;
      const az0 = Math.atan2(ux0, uz0);
      const phi0 = Math.acos(clamp(uy0 / ur0, -1, 1));
      const rDermWorld = sampleSourceDermalRadius(az0, phi0);
      const excessWorld = rRootWorld - rDermWorld;
      if (excessWorld > 12e-4) {
        lockElevNative = Math.min(
          2.5 * cmToNative,
          (excessWorld - 6e-4) * scaleToNative
        );
      }
    }
    let carryPushX = 0;
    let carryPushY = 0;
    let carryPushZ = 0;
    for (let p = 1; p < P; p++) {
      const idx = sBase + p * 3;
      const prevIdx = idx - 3;
      const targetSegLen = Math.hypot(
        cloud.positions[idx] - cloud.positions[prevIdx],
        cloud.positions[idx + 1] - cloud.positions[prevIdx + 1],
        cloud.positions[idx + 2] - cloud.positions[prevIdx + 2]
      ) * scaleToNative;
      const relX = (cloud.positions[idx] - srx) * fwdSign * scaleToNative;
      const relY = (cloud.positions[idx + 1] - sry) * scaleToNative;
      const relZ = (cloud.positions[idx + 2] - srz) * fwdSign * scaleToNative;
      const rotX = rotMat[0] * relX + rotMat[1] * relY + rotMat[2] * relZ;
      const rotY = rotMat[3] * relX + rotMat[4] * relY + rotMat[5] * relZ;
      const rotZ = rotMat[6] * relX + rotMat[7] * relY + rotMat[8] * relZ;
      const tNorm = P > 1 ? p / (P - 1) : 1;
      const elevAlpha = lockElevNative > 0 ? smoothstep(0, 0.24, tNorm) * (1 - 0.14 * tNorm) : 0;
      const elevOff = lockElevNative * elevAlpha;
      let px = finalRootX + rotX + surfNx * elevOff + carryPushX;
      let py = finalRootY + rotY + surfNy * elevOff + carryPushY;
      let pz = finalRootZ + rotZ + surfNz * elevOff + carryPushZ;
      const minClear = p === 1 ? skinClearanceNative * 0.45 : skinClearanceNative;
      if (isActive && py > tgtCy - tgtRy * 1.45 && targetHead.queryNearestHeadPoint(px, py, pz, shaftQueryRadius, hit)) {
        if (hit.signedDist < minClear && hit.signedDist > -3.5 * cmToNative) {
          const push = minClear - hit.signedDist;
          const pushX = hit.pnx * push;
          const pushY = hit.pny * push;
          const pushZ = hit.pnz * push;
          px += pushX;
          py += pushY;
          pz += pushZ;
          carryPushX = (carryPushX + pushX) * 0.82;
          carryPushY = (carryPushY + pushY) * 0.82;
          carryPushZ = (carryPushZ + pushZ) * 0.82;
        } else {
          carryPushX *= 0.86;
          carryPushY *= 0.86;
          carryPushZ *= 0.86;
        }
      }
      const prevX = nativePositions[prevIdx];
      const prevY = nativePositions[prevIdx + 1];
      const prevZ = nativePositions[prevIdx + 2];
      let dx = px - prevX;
      let dy = py - prevY;
      let dz = pz - prevZ;
      let curLen = Math.hypot(dx, dy, dz);
      if (curLen > 1e-8 && targetSegLen > 1e-8) {
        const ratio = targetSegLen / curLen;
        px = prevX + dx * ratio;
        py = prevY + dy * ratio;
        pz = prevZ + dz * ratio;
        if (isActive && py > tgtCy - tgtRy * 1.45 && targetHead.queryNearestHeadPoint(
          px,
          py,
          pz,
          skinClearanceNative * 3,
          hit
        ) && hit.signedDist < 0) {
          px -= hit.pnx * (hit.signedDist - minClear * 0.5);
          py -= hit.pny * (hit.signedDist - minClear * 0.5);
          pz -= hit.pnz * (hit.signedDist - minClear * 0.5);
          dx = px - prevX;
          dy = py - prevY;
          dz = pz - prevZ;
          curLen = Math.hypot(dx, dy, dz);
          if (curLen > 1e-8) {
            const r2 = targetSegLen / curLen;
            px = prevX + dx * r2;
            py = prevY + dy * r2;
            pz = prevZ + dz * r2;
          }
        }
      }
      nativePositions[idx] = px;
      nativePositions[idx + 1] = py;
      nativePositions[idx + 2] = pz;
    }
  }
  const residuals = evaluateFullHeadRootResiduals(
    targetHead,
    nativePositions,
    P,
    activeScalpIndices
  );
  return {
    nativePositions,
    rootUVs,
    fittedMask,
    lengthScaleToCm,
    cmToNative,
    nativeToCm: targetHead.unitToCm,
    fittedScalpRootCount,
    totalScalpRootCount,
    residuals
  };
}
var TargetTopologyMismatchError = class extends Error {
  constructor(compatibility) {
    super(compatibility.message);
    this.name = "TargetTopologyMismatchError";
    this.compatibility = compatibility;
  }
};
function createDefaultReferenceOverlayAdjustment() {
  return {
    scale: 1,
    offsetXMm: 0,
    offsetYMm: 0,
    offsetZMm: 0,
    pitchDeg: 0,
    yawDeg: 0,
    rollDeg: 0
  };
}
function sanitizeReferenceOverlayAdjustment(adj) {
  if (!adj) {
    return createDefaultReferenceOverlayAdjustment();
  }
  const num = (v, def, min, max) => {
    const n = Number(v);
    return Number.isFinite(n) ? clamp(n, min, max) : def;
  };
  return {
    scale: num(adj.scale, 1, 0.4, 2.5),
    offsetXMm: num(adj.offsetXMm, 0, -250, 250),
    offsetYMm: num(adj.offsetYMm, 0, -250, 250),
    offsetZMm: num(adj.offsetZMm, 0, -250, 250),
    pitchDeg: num(adj.pitchDeg, 0, -45, 45),
    yawDeg: num(adj.yawDeg, 0, -45, 45),
    rollDeg: num(adj.rollDeg, 0, -45, 45)
  };
}
function hashIntSequenceFnv64Hex(values, seedTag = 0) {
  let h1 = (2166136261 ^ seedTag) >>> 0;
  let h2 = (2216829733 ^ seedTag * 2654435761) >>> 0;
  const len = values.length;
  h1 = Math.imul(h1 ^ len & 65535, 16777619) >>> 0;
  h2 = Math.imul(h2 ^ len >>> 16 & 65535, 16777619) >>> 0;
  for (let i = 0; i < len; i++) {
    const v = values[i] | 0;
    const b0 = v & 255;
    const b1 = v >>> 8 & 255;
    const b2 = v >>> 16 & 255;
    const b3 = v >>> 24 & 255;
    h1 = Math.imul(h1 ^ b0, 16777619) >>> 0;
    h1 = Math.imul(h1 ^ b1, 16777619) >>> 0;
    h1 = Math.imul(h1 ^ b2, 16777619) >>> 0;
    h1 = Math.imul(h1 ^ b3, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ b3, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ b2, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ b1, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ (b0 ^ i & 255), 16777619) >>> 0;
  }
  return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
}
function computeWeldedEdgeAdjacencyHash(triangles, weldEps) {
  const triCount = triangles.length;
  const invEps = 1 / Math.max(1e-7, weldEps);
  const vertMap = /* @__PURE__ */ new Map();
  const triWeld = new Int32Array(triCount * 3);
  let nextVert = 0;
  const weldId = (x, y, z) => {
    const key = `${Math.round(x * invEps)},${Math.round(y * invEps)},${Math.round(z * invEps)}`;
    let id = vertMap.get(key);
    if (id === void 0) {
      id = nextVert++;
      vertMap.set(key, id);
    }
    return id;
  };
  for (let t = 0; t < triCount; t++) {
    const tr = triangles[t];
    if (tr.area <= 1e-14) {
      triWeld[t * 3] = -1;
      triWeld[t * 3 + 1] = -1;
      triWeld[t * 3 + 2] = -1;
      continue;
    }
    triWeld[t * 3] = weldId(tr.ax, tr.ay, tr.az);
    triWeld[t * 3 + 1] = weldId(tr.bx, tr.by, tr.bz);
    triWeld[t * 3 + 2] = weldId(tr.cx, tr.cy, tr.cz);
  }
  const edgeToHalfEdges = /* @__PURE__ */ new Map();
  for (let t = 0; t < triCount; t++) {
    const v0 = triWeld[t * 3];
    if (v0 < 0) continue;
    const v1 = triWeld[t * 3 + 1];
    const v2 = triWeld[t * 3 + 2];
    const verts = [v0, v1, v2];
    for (let e = 0; e < 3; e++) {
      const a = verts[e];
      const b = verts[(e + 1) % 3];
      const lo = a < b ? a : b;
      const hi = a < b ? b : a;
      const key = `${lo}:${hi}`;
      const list = edgeToHalfEdges.get(key);
      const packed = t * 4 + e;
      if (list) list.push(packed);
      else edgeToHalfEdges.set(key, [packed]);
    }
  }
  const adjSignature = new Int32Array(triCount * 3);
  adjSignature.fill(-1);
  for (const list of edgeToHalfEdges.values()) {
    if (list.length === 2) {
      const h0 = list[0];
      const h1 = list[1];
      adjSignature[(h0 >>> 2) * 3 + (h0 & 3)] = h1;
      adjSignature[(h1 >>> 2) * 3 + (h1 & 3)] = h0;
    } else if (list.length > 2) {
      for (let i = 0; i < list.length; i++) {
        const h = list[i];
        adjSignature[(h >>> 2) * 3 + (h & 3)] = -2 - list.length;
      }
    }
  }
  return hashIntSequenceFnv64Hex(adjSignature, 1296576561);
}
function computeStabilizedPinnaCentroid(candidates, maxSideDist, fallbackCenter) {
  if (candidates.length === 0 || maxSideDist <= 1e-6) {
    return fallbackCenter;
  }
  const minDist = maxSideDist * 0.895;
  const pinna = candidates.filter((c) => c.sideDist >= minDist);
  const active = pinna.length >= 3 ? pinna : candidates;
  let areaSum = 0;
  let ax = 0;
  let ay = 0;
  let az = 0;
  const xs = [];
  const ys = [];
  const zs = [];
  for (let i = 0; i < active.length; i++) {
    const c = active[i];
    const w = Math.max(1e-9, c.area);
    areaSum += w;
    ax += c.x * w;
    ay += c.y * w;
    az += c.z * w;
    xs.push(c.x);
    ys.push(c.y);
    zs.push(c.z);
  }
  if (areaSum <= 0) return fallbackCenter;
  ax /= areaSum;
  ay /= areaSum;
  az /= areaSum;
  xs.sort((a, b) => a - b);
  ys.sort((a, b) => a - b);
  zs.sort((a, b) => a - b);
  const sx = Float64Array.from(xs);
  const sy = Float64Array.from(ys);
  const sz = Float64Array.from(zs);
  const bx = 0.5 * (computeQuantileSorted(sx, 0.05) + computeQuantileSorted(sx, 0.95));
  const by = 0.5 * (computeQuantileSorted(sy, 0.05) + computeQuantileSorted(sy, 0.95));
  const bz = 0.5 * (computeQuantileSorted(sz, 0.05) + computeQuantileSorted(sz, 0.95));
  return [0.5 * (ax + bx), 0.5 * (ay + by), 0.5 * (az + bz)];
}
function extractCanonicalLod0HeadMesh(rawRoot, name = "metahuman-head.glb") {
  rawRoot.updateMatrixWorld(true);
  const ACCESSORY_NAME_RE = /\b(eye|eyes|eyeball|cornea|sclera|iris|teeth|tooth|gum|gums|tongue|saliva|lacrimal|caruncle|eyelash|lashes|eyebrow|brows|cartilage)\b/i;
  const HEAD_SKIN_NAME_RE = /\b(head|face|skin|lod0|body|metahuman)\b/i;
  const candidates = [];
  rawRoot.traverse((obj) => {
    if (!(obj instanceof THREE2.Mesh) || !obj.geometry) return;
    const geo2 = obj.geometry;
    const pos2 = geo2.getAttribute("position");
    if (!pos2 || pos2.count < 3) return;
    const index2 = geo2.getIndex();
    const triCount2 = index2 ? Math.floor(index2.count / 3) : Math.floor(pos2.count / 3);
    if (triCount2 <= 0) return;
    const fullLabel = `${obj.name || ""} ${obj.parent?.name || ""}`;
    const isAccessory = ACCESSORY_NAME_RE.test(fullLabel);
    const isHeadNamed = HEAD_SKIN_NAME_RE.test(fullLabel);
    const score = triCount2 * (isHeadNamed ? 1.5 : 1) * (isAccessory ? 0.05 : 1);
    candidates.push({ mesh: obj, triCount: triCount2, isAccessory, score });
  });
  if (candidates.length === 0) {
    throw new Error(
      `Mesh "${name}" contains no valid LOD0 triangle geometry.`
    );
  }
  const nonAccessory = candidates.filter((c) => !c.isAccessory);
  const pool = nonAccessory.length > 0 ? nonAccessory : candidates;
  pool.sort((a, b) => b.score - a.score);
  const chosen = pool[0].mesh;
  const geo = chosen.geometry;
  const pos = geo.getAttribute("position");
  const uvAttr = geo.getAttribute("uv");
  const hasMeshUVs = Boolean(uvAttr && uvAttr.itemSize >= 2);
  const index = geo.getIndex();
  const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);
  const vertexCount = pos.count;
  const matWorld = chosen.matrixWorld;
  const indices = new Uint32Array(triCount * 3);
  const triangles = new Array(triCount);
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  const vA = new THREE2.Vector3();
  const vB = new THREE2.Vector3();
  const vC = new THREE2.Vector3();
  const e1 = new THREE2.Vector3();
  const e2 = new THREE2.Vector3();
  const faceN = new THREE2.Vector3();
  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    indices[t * 3] = i0;
    indices[t * 3 + 1] = i1;
    indices[t * 3 + 2] = i2;
    vA.fromBufferAttribute(pos, i0).applyMatrix4(matWorld);
    vB.fromBufferAttribute(pos, i1).applyMatrix4(matWorld);
    vC.fromBufferAttribute(pos, i2).applyMatrix4(matWorld);
    e1.subVectors(vB, vA);
    e2.subVectors(vC, vA);
    faceN.crossVectors(e1, e2);
    const twiceArea = faceN.length();
    if (twiceArea > 1e-14) {
      faceN.multiplyScalar(1 / twiceArea);
    } else {
      faceN.set(0, 1, 0);
    }
    if (twiceArea > 1e-14) {
      if (vA.x < minX) minX = vA.x;
      if (vB.x < minX) minX = vB.x;
      if (vC.x < minX) minX = vC.x;
      if (vA.x > maxX) maxX = vA.x;
      if (vB.x > maxX) maxX = vB.x;
      if (vC.x > maxX) maxX = vC.x;
      if (vA.y < minY) minY = vA.y;
      if (vB.y < minY) minY = vB.y;
      if (vC.y < minY) minY = vC.y;
      if (vA.y > maxY) maxY = vA.y;
      if (vB.y > maxY) maxY = vB.y;
      if (vC.y > maxY) maxY = vC.y;
      if (vA.z < minZ) minZ = vA.z;
      if (vB.z < minZ) minZ = vB.z;
      if (vC.z < minZ) minZ = vC.z;
      if (vA.z > maxZ) maxZ = vA.z;
      if (vB.z > maxZ) maxZ = vB.z;
      if (vC.z > maxZ) maxZ = vC.z;
    }
    const ua = uvAttr ? uvAttr.getX(i0) : 0.5;
    const va = uvAttr ? uvAttr.getY(i0) : 0.5;
    const ub = uvAttr ? uvAttr.getX(i1) : 0.5;
    const vb = uvAttr ? uvAttr.getY(i1) : 0.5;
    const uc = uvAttr ? uvAttr.getX(i2) : 0.5;
    const vc = uvAttr ? uvAttr.getY(i2) : 0.5;
    triangles[t] = {
      ax: vA.x,
      ay: vA.y,
      az: vA.z,
      bx: vB.x,
      by: vB.y,
      bz: vB.z,
      cx: vC.x,
      cy: vC.y,
      cz: vC.z,
      px: (vA.x + vB.x + vC.x) / 3,
      py: (vA.y + vB.y + vC.y) / 3,
      pz: (vA.z + vB.z + vC.z) / 3,
      nx: faceN.x,
      ny: faceN.y,
      nz: faceN.z,
      vnAx: faceN.x,
      vnAy: faceN.y,
      vnAz: faceN.z,
      vnBx: faceN.x,
      vnBy: faceN.y,
      vnBz: faceN.z,
      vnCx: faceN.x,
      vnCy: faceN.y,
      vnCz: faceN.z,
      enABx: faceN.x,
      enABy: faceN.y,
      enABz: faceN.z,
      enBCx: faceN.x,
      enBCy: faceN.y,
      enBCz: faceN.z,
      enCAx: faceN.x,
      enCAy: faceN.y,
      enCAz: faceN.z,
      ua: Number.isFinite(ua) ? ua : 0.5,
      va: Number.isFinite(va) ? va : 0.5,
      ub: Number.isFinite(ub) ? ub : 0.5,
      vb: Number.isFinite(vb) ? vb : 0.5,
      uc: Number.isFinite(uc) ? uc : 0.5,
      vc: Number.isFinite(vc) ? vc : 0.5,
      area: twiceArea > 1e-14 ? twiceArea * 0.5 : 0,
      isScalp: false
    };
  }
  if (!Number.isFinite(minX)) {
    throw new Error(`Mesh "${name}" contains only degenerate zero-area triangles.`);
  }
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const spanZ = maxZ - minZ;
  const isFullBodyAspect = spanY > Math.max(spanX, spanZ) * 2.05;
  const roughCrownFloorY = isFullBodyAspect ? maxY - spanY * 0.13 : maxY - Math.min(spanY * 0.58, Math.max(spanX, spanZ) * 0.85);
  let domeMinX = Infinity;
  let domeMaxX = -Infinity;
  let domeMinZ = Infinity;
  let domeMaxZ = -Infinity;
  for (let i = 0; i < triCount; i++) {
    const t = triangles[i];
    if (t.area <= 0 || t.py < roughCrownFloorY) continue;
    if (t.px < domeMinX) domeMinX = t.px;
    if (t.px > domeMaxX) domeMaxX = t.px;
    if (t.pz < domeMinZ) domeMinZ = t.pz;
    if (t.pz > domeMaxZ) domeMaxZ = t.pz;
  }
  if (!Number.isFinite(domeMinX)) {
    domeMinX = minX;
    domeMaxX = maxX;
    domeMinZ = minZ;
    domeMaxZ = maxZ;
  }
  const headHorizSpan = Math.max(domeMaxX - domeMinX, domeMaxZ - domeMinZ, 1e-4);
  const isCentimeters = headHorizSpan > 2.5;
  const unitToCm = isCentimeters ? 1 : 100;
  const unitToMeters = isCentimeters ? 0.01 : 1;
  const unitLabel = isCentimeters ? "cm" : "m";
  const vaultFloorY = maxY - Math.min(spanY * 0.42, 9 / unitToCm);
  const vaultCeilY = maxY - Math.min(spanY * 0.06, 1.2 / unitToCm);
  const vaultXs = [];
  const vaultZs = [];
  for (let i = 0; i < triCount; i++) {
    const t = triangles[i];
    if (t.area <= 0 || t.py < vaultFloorY || t.py > vaultCeilY) continue;
    vaultXs.push(t.ax, t.bx, t.cx);
    vaultZs.push(t.az, t.bz, t.cz);
  }
  let cranCx;
  let cranCz;
  let cranRx;
  let cranRz;
  if (vaultXs.length >= 24) {
    vaultXs.sort((a, b) => a - b);
    vaultZs.sort((a, b) => a - b);
    const sx = Float64Array.from(vaultXs);
    const sz = Float64Array.from(vaultZs);
    const vMinX = computeQuantileSorted(sx, 5e-3);
    const vMaxX = computeQuantileSorted(sx, 0.995);
    const vMinZ = computeQuantileSorted(sz, 5e-3);
    const vMaxZ = computeQuantileSorted(sz, 0.995);
    cranCx = 0.5 * (vMinX + vMaxX);
    cranCz = 0.5 * (vMinZ + vMaxZ);
    cranRx = Math.max(4.5 / unitToCm, 0.5 * (vMaxX - vMinX) * 1.02);
    cranRz = Math.max(5 / unitToCm, 0.5 * (vMaxZ - vMinZ) * 1.02);
  } else {
    cranCx = 0.5 * (domeMinX + domeMaxX);
    cranCz = 0.5 * (domeMinZ + domeMaxZ);
    cranRx = Math.max(4.5 / unitToCm, 0.5 * (domeMaxX - domeMinX));
    cranRz = Math.max(5 / unitToCm, 0.5 * (domeMaxZ - domeMinZ));
  }
  const cranRy = Math.max(4.8 / unitToCm, 0.535 * (cranRx + cranRz));
  const cranCy = maxY - cranRy;
  populateAngleWeightedPseudonormals(
    triangles,
    2e-3 / unitToCm,
    cranCx,
    cranCy,
    cranCz
  );
  const midFaceTopY = cranCy - cranRy * 0.05;
  const midFaceBotY = cranCy - cranRy * 1.05;
  let maxMidPosZ = 0;
  let maxMidNegZ = 0;
  for (let i = 0; i < triCount; i++) {
    const t = triangles[i];
    if (t.area <= 0 || t.py > midFaceTopY || t.py < midFaceBotY) continue;
    if (Math.abs(t.px - cranCx) > cranRx * 0.36) continue;
    const dz = t.pz - cranCz;
    if (dz > maxMidPosZ) maxMidPosZ = dz;
    if (-dz > maxMidNegZ) maxMidNegZ = -dz;
  }
  const forwardSignZ = maxMidNegZ > maxMidPosZ * 1.12 ? -1 : 1;
  if (!hasMeshUVs) {
    for (let i = 0; i < triCount; i++) {
      const t = triangles[i];
      const writeCorner = (vx, vy, vz) => {
        const dx = vx - cranCx;
        const dy = vy - cranCy;
        const dz = (vz - cranCz) * forwardSignZ;
        const r = Math.hypot(dx, dy, dz) || 1;
        const u = 0.5 + Math.atan2(dx * forwardSignZ, dz) / (Math.PI * 2);
        const v = 0.5 + Math.asin(clamp(dy / r, -1, 1)) / Math.PI;
        return [u, v];
      };
      [t.ua, t.va] = writeCorner(t.ax, t.ay, t.az);
      [t.ub, t.vb] = writeCorner(t.bx, t.by, t.bz);
      [t.uc, t.vc] = writeCorner(t.cx, t.cy, t.cz);
    }
  }
  const charLeftSign = forwardSignZ;
  const leftEarSamples = [];
  const rightEarSamples = [];
  const leftDists = [];
  const rightDists = [];
  const crownYs = [];
  for (let i = 0; i < triCount; i++) {
    const t = triangles[i];
    if (t.area <= 0) continue;
    const qy = (t.py - cranCy) / cranRy;
    const qzFwd = (t.pz - cranCz) / cranRz * forwardSignZ;
    const signedCharLeft = (t.px - cranCx) * charLeftSign;
    const absDx = Math.abs(signedCharLeft);
    if (qy >= -0.58 && qy <= 0.16 && qzFwd >= -0.44 && qzFwd <= 0.24 && absDx >= cranRx * 0.75) {
      if (signedCharLeft >= 0) {
        leftEarSamples.push({
          x: t.px,
          y: t.py,
          z: t.pz,
          sideDist: absDx,
          area: t.area
        });
        leftDists.push(absDx);
      } else {
        rightEarSamples.push({
          x: t.px,
          y: t.py,
          z: t.pz,
          sideDist: absDx,
          area: t.area
        });
        rightDists.push(absDx);
      }
    }
    if (absDx <= cranRx * 0.45 && Math.abs(t.pz - cranCz) <= cranRz * 0.55 && t.py >= cranCy + cranRy * 0.4) {
      crownYs.push(t.ay, t.by, t.cy);
    }
  }
  leftDists.sort((a, b) => a - b);
  rightDists.sort((a, b) => a - b);
  const maxLeftDist = leftDists.length > 0 ? computeQuantileSorted(Float64Array.from(leftDists), 0.995) : cranRx * 1.02;
  const maxRightDist = rightDists.length > 0 ? computeQuantileSorted(Float64Array.from(rightDists), 0.995) : cranRx * 1.02;
  const fallbackLeftEar = [
    cranCx + charLeftSign * cranRx * 1.01,
    cranCy - cranRy * 0.22,
    cranCz - forwardSignZ * cranRz * 0.08
  ];
  const fallbackRightEar = [
    cranCx - charLeftSign * cranRx * 1.01,
    cranCy - cranRy * 0.22,
    cranCz - forwardSignZ * cranRz * 0.08
  ];
  const leftEarCenter = computeStabilizedPinnaCentroid(
    leftEarSamples,
    maxLeftDist,
    fallbackLeftEar
  );
  const rightEarCenter = computeStabilizedPinnaCentroid(
    rightEarSamples,
    maxRightDist,
    fallbackRightEar
  );
  const earMidpoint = [
    0.5 * (leftEarCenter[0] + rightEarCenter[0]),
    0.5 * (leftEarCenter[1] + rightEarCenter[1]),
    0.5 * (leftEarCenter[2] + rightEarCenter[2])
  ];
  const earSpan = Math.max(
    1e-4,
    Math.hypot(
      leftEarCenter[0] - rightEarCenter[0],
      leftEarCenter[1] - rightEarCenter[1],
      leftEarCenter[2] - rightEarCenter[2]
    )
  );
  crownYs.sort((a, b) => a - b);
  const crownTopY = crownYs.length > 0 ? computeQuantileSorted(Float64Array.from(crownYs), 0.996) : maxY;
  const crownApex = [
    earMidpoint[0],
    crownTopY,
    cranCz
  ];
  const earToCrownHeight = Math.max(1e-4, crownApex[1] - earMidpoint[1]);
  const landmarks = {
    leftEarCenter,
    rightEarCenter,
    earMidpoint,
    crownApex,
    earSpan,
    earToCrownHeight,
    forwardSignZ,
    unitToCm
  };
  const anchorableList = [];
  const exteriorList = [];
  const earAbsQx = 0.5 * (Math.abs(leftEarCenter[0] - cranCx) + Math.abs(rightEarCenter[0] - cranCx)) / cranRx;
  const earQy = (earMidpoint[1] - cranCy) / cranRy;
  const earQzFwd = (earMidpoint[2] - cranCz) / cranRz * forwardSignZ;
  for (let i = 0; i < triCount; i++) {
    const t = triangles[i];
    if (t.area <= 0) continue;
    exteriorList.push(i);
    const qx = (t.px - cranCx) / cranRx;
    const absQx = Math.abs(qx);
    const qy = (t.py - cranCy) / cranRy;
    const qzRaw = (t.pz - cranCz) / cranRz;
    const qzFwd = qzRaw * forwardSignZ;
    const qRad = Math.hypot(qx, qy, qzFwd) || 1;
    if (qy < -1.3 || qRad > 1.55) continue;
    const radialDot = (t.nx * qx + t.ny * qy + t.nz * qzRaw) / qRad;
    if (radialDot < 0.14 && qy > -0.65) continue;
    const earEllip = Math.hypot(
      (absQx - earAbsQx) / 0.165,
      (qy - earQy) / 0.26,
      (qzFwd - earQzFwd) / 0.158
    );
    if (earEllip < 0.96) continue;
    if (qzFwd > 0.36 && qy < 0.16 && absQx < 0.64) continue;
    anchorableList.push(i);
  }
  const finalAnchorable = anchorableList.length >= 16 ? anchorableList : exteriorList;
  const anchorableBVH = new TargetTriangleBVH(
    triangles,
    new Uint32Array(finalAnchorable)
  );
  const exteriorBVH = new TargetTriangleBVH(
    triangles,
    new Uint32Array(exteriorList)
  );
  const indexBufferHash = hashIntSequenceFnv64Hex(indices, 1280263216);
  const edgeAdjacencyHash = computeWeldedEdgeAdjacencyHash(
    triangles,
    2e-3 / unitToCm
  );
  return {
    name,
    meshName: chosen.name || "LOD0",
    triangleCount: triCount,
    vertexCount,
    hasMeshUVs,
    unitToCm,
    unitToMeters,
    unitLabel,
    forwardSignZ,
    boundsMin: [minX, minY, minZ],
    boundsMax: [maxX, maxY, maxZ],
    cranCenter: [cranCx, cranCy, cranCz],
    cranRadii: [cranRx, cranRy, cranRz],
    landmarks,
    indices,
    indexBufferHash,
    edgeAdjacencyHash,
    triangles,
    queryAnchorableScalpPoint: (x, y, z, out, prefDirX = 0, prefDirY = 0, prefDirZ = 0, minNormalDot = -2) => anchorableBVH.queryClosest(
      x,
      y,
      z,
      Infinity,
      out,
      prefDirX,
      prefDirY,
      prefDirZ,
      minNormalDot
    ),
    queryNearestSkinPoint: (x, y, z, out, prefDirX = 0, prefDirY = 0, prefDirZ = 0, minNormalDot = -2) => exteriorBVH.queryClosest(
      x,
      y,
      z,
      Infinity,
      out,
      prefDirX,
      prefDirY,
      prefDirZ,
      minNormalDot
    )
  };
}
function detectSourceMannequinLandmarks(surface, volume) {
  const samples = surface.samples;
  const totalTris = surface.totalTriangles;
  const sem = volume?.semantics ?? null;
  const faceUnit = sem ? Math.max(0.16, sem.faceUnit) : 0.42;
  const unitToCm = 0.074 / faceUnit * 100;
  const noseX = sem ? sem.noseTip[0] : surface.center.x;
  const noseZ = sem ? sem.noseTip[2] : surface.boundsMax.z;
  const cranCx = sem ? sem.craniumCenter[0] : surface.center.x;
  const cranCy = sem ? sem.craniumCenter[1] : surface.center.y + 0.25;
  const cranCz = sem ? sem.craniumCenter[2] : surface.center.z;
  const cranRx = sem ? Math.max(0.06, sem.craniumRadii[0]) : 0.22;
  const cranRy = sem ? Math.max(0.06, sem.craniumRadii[1]) : 0.25;
  const cranRz = sem ? Math.max(0.06, sem.craniumRadii[2]) : 0.24;
  const earMinY = sem ? sem.mouthCleftY - faceUnit * 0.1 : cranCy - cranRy * 0.58;
  const earMaxY = sem ? sem.browY + faceUnit * 0.18 : cranCy + cranRy * 0.16;
  const earMinZ = cranCz - cranRz * 0.56;
  const earMaxZ = sem ? noseZ - faceUnit * 0.38 : cranCz + cranRz * 0.24;
  const leftEarSamples = [];
  const rightEarSamples = [];
  const leftDists = [];
  const rightDists = [];
  const zoneIds = volume?.triangleZoneIds ?? null;
  const dermalMask = volume?.dermalUnderlayerMask ?? null;
  const hasChroma = surface.hasChromaKeyMask;
  for (let t = 0; t < totalTris; t++) {
    const s = samples[t];
    if (s.area <= 1e-9) continue;
    const isBareSkin = zoneIds ? zoneIds[t] === -1 || zoneIds[t] === 3 || dermalMask !== null && dermalMask[t] === 1 : hasChroma ? s.greenScore >= 0.28 : true;
    if (!isBareSkin) continue;
    if (s.py < earMinY || s.py > earMaxY || s.pz < earMinZ || s.pz > earMaxZ) {
      continue;
    }
    const dxSigned = s.px - noseX;
    const absDx = Math.abs(dxSigned);
    if (absDx < cranRx * 0.68) continue;
    if (dxSigned >= 0) {
      leftEarSamples.push({
        x: s.px,
        y: s.py,
        z: s.pz,
        sideDist: absDx,
        area: s.area
      });
      leftDists.push(absDx);
    } else {
      rightEarSamples.push({
        x: s.px,
        y: s.py,
        z: s.pz,
        sideDist: absDx,
        area: s.area
      });
      rightDists.push(absDx);
    }
  }
  const semEarAbsX = sem ? sem.earCenter[0] : cranRx * 0.96;
  const semEarY = sem ? sem.earCenter[1] : cranCy - cranRy * 0.2;
  const semEarZ = sem ? sem.earCenter[2] : cranCz - cranRz * 0.08;
  const fallbackLeft = [
    noseX + semEarAbsX,
    semEarY,
    semEarZ
  ];
  const fallbackRight = [
    noseX - semEarAbsX,
    semEarY,
    semEarZ
  ];
  leftDists.sort((a, b) => a - b);
  rightDists.sort((a, b) => a - b);
  const maxLeft = leftDists.length > 0 ? computeQuantileSorted(Float64Array.from(leftDists), 0.995) : semEarAbsX;
  const maxRight = rightDists.length > 0 ? computeQuantileSorted(Float64Array.from(rightDists), 0.995) : semEarAbsX;
  let leftEarCenter = computeStabilizedPinnaCentroid(
    leftEarSamples,
    maxLeft,
    fallbackLeft
  );
  let rightEarCenter = computeStabilizedPinnaCentroid(
    rightEarSamples,
    maxRight,
    fallbackRight
  );
  if (leftEarSamples.length >= 6 && rightEarSamples.length < 4) {
    rightEarCenter = [
      2 * noseX - leftEarCenter[0],
      leftEarCenter[1],
      leftEarCenter[2]
    ];
  } else if (rightEarSamples.length >= 6 && leftEarSamples.length < 4) {
    leftEarCenter = [
      2 * noseX - rightEarCenter[0],
      rightEarCenter[1],
      rightEarCenter[2]
    ];
  }
  const earMidpoint = [
    0.5 * (leftEarCenter[0] + rightEarCenter[0]),
    0.5 * (leftEarCenter[1] + rightEarCenter[1]),
    0.5 * (leftEarCenter[2] + rightEarCenter[2])
  ];
  const earSpan = Math.max(
    1e-4,
    Math.hypot(
      leftEarCenter[0] - rightEarCenter[0],
      leftEarCenter[1] - rightEarCenter[1],
      leftEarCenter[2] - rightEarCenter[2]
    )
  );
  const anthropometricCrownY = earMidpoint[1] + 0.785 * earSpan;
  let crownTopY = anthropometricCrownY;
  if (volume && volume.inferredRootPositions.length >= 9) {
    const roots = volume.inferredRootPositions;
    const grp = volume.sampleGroupIds;
    const crownInferredYs = [];
    const capRadius = earSpan * 0.36;
    for (let i = 0; i < grp.length; i++) {
      if (grp[i] !== 0) continue;
      const rx = roots[i * 3];
      const ry = roots[i * 3 + 1];
      const rz = roots[i * 3 + 2];
      if (ry > earMidpoint[1] + earSpan * 0.32 && Math.hypot(rx - earMidpoint[0], rz - earMidpoint[2]) <= capRadius) {
        crownInferredYs.push(ry);
      }
    }
    if (crownInferredYs.length >= 8) {
      crownInferredYs.sort((a, b) => a - b);
      const dermalCapY = computeQuantileSorted(
        Float64Array.from(crownInferredYs),
        0.32
      );
      crownTopY = 0.52 * dermalCapY + 0.48 * anthropometricCrownY;
    } else {
      crownTopY = 0.5 * (cranCy + cranRy) + 0.5 * anthropometricCrownY;
    }
  } else {
    crownTopY = Math.min(surface.boundsMax.y, anthropometricCrownY);
  }
  const minCrownY = sem ? Math.max(sem.foreheadHairlineY + faceUnit * 0.16, earMidpoint[1] + earSpan * 0.55) : earMidpoint[1] + earSpan * 0.55;
  crownTopY = clamp(
    crownTopY,
    minCrownY,
    Math.max(minCrownY, surface.boundsMax.y - 2e-3)
  );
  const crownApex = [
    earMidpoint[0],
    crownTopY,
    cranCz
  ];
  const earToCrownHeight = Math.max(1e-4, crownApex[1] - earMidpoint[1]);
  return {
    leftEarCenter,
    rightEarCenter,
    earMidpoint,
    crownApex,
    earSpan,
    earToCrownHeight,
    forwardSignZ: 1,
    unitToCm
  };
}
function buildHeadOrthonormalFrame(landmarks) {
  let xx = landmarks.leftEarCenter[0] - landmarks.rightEarCenter[0];
  let xy = landmarks.leftEarCenter[1] - landmarks.rightEarCenter[1];
  let xz = landmarks.leftEarCenter[2] - landmarks.rightEarCenter[2];
  const xLen = Math.hypot(xx, xy, xz);
  if (xLen > 1e-6) {
    xx /= xLen;
    xy /= xLen;
    xz /= xLen;
  } else {
    xx = landmarks.forwardSignZ;
    xy = 0;
    xz = 0;
  }
  let yx = -xy * xx;
  let yy = 1 - xy * xy;
  let yz = -xy * xz;
  const yLen = Math.hypot(yx, yy, yz);
  if (yLen > 1e-6) {
    yx /= yLen;
    yy /= yLen;
    yz /= yLen;
  } else {
    yx = 0;
    yy = 1;
    yz = 0;
  }
  const zx = xy * yz - xz * yy;
  const zy = xz * yx - xx * yz;
  const zz = xx * yy - xy * yx;
  return {
    ex: [xx, xy, xz],
    ey: [yx, yy, yz],
    ez: [zx, zy, zz]
  };
}
function computeFrameRotationMat9(fromLandmarks, toLandmarks) {
  const f = buildHeadOrthonormalFrame(fromLandmarks);
  const t = buildHeadOrthonormalFrame(toLandmarks);
  return [
    t.ex[0] * f.ex[0] + t.ey[0] * f.ey[0] + t.ez[0] * f.ez[0],
    t.ex[0] * f.ex[1] + t.ey[0] * f.ey[1] + t.ez[0] * f.ez[1],
    t.ex[0] * f.ex[2] + t.ey[0] * f.ey[2] + t.ez[0] * f.ez[2],
    t.ex[1] * f.ex[0] + t.ey[1] * f.ey[0] + t.ez[1] * f.ez[0],
    t.ex[1] * f.ex[1] + t.ey[1] * f.ey[1] + t.ez[1] * f.ez[1],
    t.ex[1] * f.ex[2] + t.ey[1] * f.ey[2] + t.ez[1] * f.ez[2],
    t.ex[2] * f.ex[0] + t.ey[2] * f.ey[0] + t.ez[2] * f.ez[0],
    t.ex[2] * f.ex[1] + t.ey[2] * f.ey[1] + t.ez[2] * f.ez[1],
    t.ex[2] * f.ex[2] + t.ey[2] * f.ey[2] + t.ez[2] * f.ez[2]
  ];
}
function multiplyMat9(a, b) {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
    a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
    a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
    a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
    a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
    a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
    a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
    a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
    a[6] * b[2] + a[7] * b[5] + a[8] * b[8]
  ];
}
function eulerAdjustMat9(pitchDeg, yawDeg, rollDeg) {
  const euler = new THREE2.Euler(
    THREE2.MathUtils.degToRad(pitchDeg),
    THREE2.MathUtils.degToRad(yawDeg),
    THREE2.MathUtils.degToRad(rollDeg),
    "YXZ"
  );
  const m4 = new THREE2.Matrix4().makeRotationFromEuler(euler);
  const e = m4.elements;
  return [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]];
}
function computeReferenceToSourceAlignment(referenceMesh, surface, volume, rawAdjustment) {
  const adjustment = sanitizeReferenceOverlayAdjustment(rawAdjustment);
  const refLm = referenceMesh.landmarks;
  const srcLm = detectSourceMannequinLandmarks(surface, volume);
  const scaleEar = srcLm.earSpan / Math.max(1e-5, refLm.earSpan);
  const scaleCrown = srcLm.earToCrownHeight / Math.max(1e-5, refLm.earToCrownHeight);
  const autoRefToSrcScale = clamp(
    0.58 * scaleEar + 0.42 * scaleCrown,
    scaleEar * 0.76,
    scaleEar * 1.28
  );
  const refToSrcScale = autoRefToSrcScale * adjustment.scale;
  const sourceUnitsPerMm = autoRefToSrcScale * (0.1 / referenceMesh.unitToCm);
  const baseR = computeFrameRotationMat9(refLm, srcLm);
  const userR = eulerAdjustMat9(
    adjustment.pitchDeg,
    adjustment.yawDeg,
    adjustment.rollDeg
  );
  const refToSrcRotation = multiplyMat9(userR, baseR);
  const crownResidualY = srcLm.crownApex[1] - (srcLm.earMidpoint[1] + autoRefToSrcScale * refLm.earToCrownHeight);
  const pivotSrcX = srcLm.earMidpoint[0] + adjustment.offsetXMm * sourceUnitsPerMm;
  const pivotSrcY = srcLm.earMidpoint[1] + 0.45 * crownResidualY + adjustment.offsetYMm * sourceUnitsPerMm;
  const pivotSrcZ = srcLm.earMidpoint[2] + adjustment.offsetZMm * sourceUnitsPerMm;
  const rx = refLm.earMidpoint[0];
  const ry = refLm.earMidpoint[1];
  const rz = refLm.earMidpoint[2];
  const rotEarX = refToSrcRotation[0] * rx + refToSrcRotation[1] * ry + refToSrcRotation[2] * rz;
  const rotEarY = refToSrcRotation[3] * rx + refToSrcRotation[4] * ry + refToSrcRotation[5] * rz;
  const rotEarZ = refToSrcRotation[6] * rx + refToSrcRotation[7] * ry + refToSrcRotation[8] * rz;
  const refToSrcTranslation = [
    pivotSrcX - refToSrcScale * rotEarX,
    pivotSrcY - refToSrcScale * rotEarY,
    pivotSrcZ - refToSrcScale * rotEarZ
  ];
  return {
    refToSrcScale,
    autoRefToSrcScale,
    refToSrcRotation,
    refToSrcTranslation,
    sourceUnitsPerMm,
    referenceLandmarks: refLm,
    sourceLandmarks: srcLm,
    adjustment
  };
}
function mapSourcePointToReferenceSpace(alignment, sx, sy, sz, out) {
  const invS = 1 / Math.max(1e-8, alignment.refToSrcScale);
  const dx = (sx - alignment.refToSrcTranslation[0]) * invS;
  const dy = (sy - alignment.refToSrcTranslation[1]) * invS;
  const dz = (sz - alignment.refToSrcTranslation[2]) * invS;
  const r = alignment.refToSrcRotation;
  out[0] = r[0] * dx + r[3] * dy + r[6] * dz;
  out[1] = r[1] * dx + r[4] * dy + r[7] * dz;
  out[2] = r[2] * dx + r[5] * dy + r[8] * dz;
}
function bakeReferenceLod0RootAnchors(cloud, referenceMesh, alignment) {
  const N = cloud.strandCount;
  const P = cloud.pointsPerStrand;
  const triIndices = new Uint32Array(N);
  const baryUV = new Float32Array(N * 2);
  const refAnchorPositions = new Float32Array(N * 3);
  const refAnchorNormals = new Float32Array(N * 3);
  const refPt = new Float64Array(3);
  const hit = {
    qx: 0,
    qy: 0,
    qz: 0,
    nx: 0,
    ny: 1,
    nz: 0,
    pnx: 0,
    pny: 1,
    pnz: 0,
    u: 0.5,
    v: 0.5,
    baryU: 0,
    baryV: 0,
    dist: 0,
    signedDist: 0,
    triIndex: 0
  };
  const [cranCx, cranCy, cranCz] = referenceMesh.cranCenter;
  let anchoredScalpCount = 0;
  for (let s = 0; s < N; s++) {
    const gid = cloud.strandGroupIds[s] ?? 0;
    const isActive = !cloud.strandActive || cloud.strandActive[s] !== 0;
    const b = s * P * 3;
    mapSourcePointToReferenceSpace(
      alignment,
      cloud.positions[b],
      cloud.positions[b + 1],
      cloud.positions[b + 2],
      refPt
    );
    let outX = refPt[0] - cranCx;
    let outY = refPt[1] - cranCy;
    let outZ = refPt[2] - cranCz;
    const outLen = Math.hypot(outX, outY, outZ) || 1;
    outX /= outLen;
    outY /= outLen;
    outZ /= outLen;
    let okHit = false;
    if (gid === 0) {
      okHit = referenceMesh.queryAnchorableScalpPoint(
        refPt[0],
        refPt[1],
        refPt[2],
        hit,
        outX,
        outY,
        outZ,
        -0.12
      );
      if (!okHit) {
        okHit = referenceMesh.queryAnchorableScalpPoint(
          refPt[0],
          refPt[1],
          refPt[2],
          hit
        );
      }
      if (isActive && okHit) anchoredScalpCount++;
    } else {
      okHit = referenceMesh.queryNearestSkinPoint(
        refPt[0],
        refPt[1],
        refPt[2],
        hit,
        outX,
        outY,
        outZ,
        -0.2
      );
      if (!okHit) {
        okHit = referenceMesh.queryNearestSkinPoint(
          refPt[0],
          refPt[1],
          refPt[2],
          hit
        );
      }
    }
    const triIdx = okHit ? Math.min(referenceMesh.triangleCount - 1, Math.max(0, hit.triIndex)) : 0;
    const wB = okHit ? clamp(hit.baryU ?? 0, 0, 1) : 0;
    const wC = okHit ? clamp(hit.baryV ?? 0, 0, Math.max(0, 1 - wB)) : 0;
    const wA = Math.max(0, 1 - wB - wC);
    const tr = referenceMesh.triangles[triIdx];
    const qx = wA * tr.ax + wB * tr.bx + wC * tr.cx;
    const qy = wA * tr.ay + wB * tr.by + wC * tr.cy;
    const qz = wA * tr.az + wB * tr.bz + wC * tr.cz;
    let nx = wA * tr.vnAx + wB * tr.vnBx + wC * tr.vnCx;
    let ny = wA * tr.vnAy + wB * tr.vnBy + wC * tr.vnCy;
    let nz = wA * tr.vnAz + wB * tr.vnBz + wC * tr.vnCz;
    const nLen = Math.hypot(nx, ny, nz);
    if (nLen > 1e-8) {
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;
    } else {
      nx = tr.nx;
      ny = tr.ny;
      nz = tr.nz;
    }
    triIndices[s] = triIdx;
    baryUV[s * 2] = wB;
    baryUV[s * 2 + 1] = wC;
    refAnchorPositions[s * 3] = qx;
    refAnchorPositions[s * 3 + 1] = qy;
    refAnchorPositions[s * 3 + 2] = qz;
    refAnchorNormals[s * 3] = nx;
    refAnchorNormals[s * 3 + 1] = ny;
    refAnchorNormals[s * 3 + 2] = nz;
  }
  return {
    referenceName: referenceMesh.name,
    referenceMeshName: referenceMesh.meshName,
    referenceTriangleCount: referenceMesh.triangleCount,
    referenceVertexCount: referenceMesh.vertexCount,
    referenceTopologyHash: referenceMesh.indexBufferHash,
    referenceEdgeAdjacencyHash: referenceMesh.edgeAdjacencyHash,
    referenceUnitToCm: referenceMesh.unitToCm,
    referenceLandmarks: referenceMesh.landmarks,
    alignment,
    strandCount: N,
    pointsPerStrand: P,
    triIndices,
    baryUV,
    refAnchorPositions,
    refAnchorNormals,
    anchoredScalpCount,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function verifyTargetHeadTopology(anchorSet, targetLod0) {
  if (!anchorSet) {
    return {
      compatible: false,
      matchedBy: "none",
      reason: "noAnchorSet",
      expectedTriangles: 0,
      actualTriangles: targetLod0.triangleCount,
      expectedTopologyHash: "",
      actualTopologyHash: targetLod0.indexBufferHash,
      expectedAdjacencyHash: "",
      actualAdjacencyHash: targetLod0.edgeAdjacencyHash,
      message: "Reference MetaHuman LOD0 root anchors have not been baked yet. Upload metahuman-head.glb first."
    };
  }
  if (targetLod0.triangleCount !== anchorSet.referenceTriangleCount) {
    return {
      compatible: false,
      matchedBy: "none",
      reason: "triangleCountMismatch",
      expectedTriangles: anchorSet.referenceTriangleCount,
      actualTriangles: targetLod0.triangleCount,
      expectedTopologyHash: anchorSet.referenceTopologyHash,
      actualTopologyHash: targetLod0.indexBufferHash,
      expectedAdjacencyHash: anchorSet.referenceEdgeAdjacencyHash,
      actualAdjacencyHash: targetLod0.edgeAdjacencyHash,
      message: `Incompatible target topology: "${targetLod0.name}" has ${targetLod0.triangleCount.toLocaleString()} LOD0 triangles, expected ${anchorSet.referenceTriangleCount.toLocaleString()} matching "${anchorSet.referenceName}".`
    };
  }
  const indexMatch = targetLod0.indexBufferHash === anchorSet.referenceTopologyHash;
  const adjacencyMatch = targetLod0.edgeAdjacencyHash === anchorSet.referenceEdgeAdjacencyHash;
  if (!indexMatch && !adjacencyMatch) {
    return {
      compatible: false,
      matchedBy: "none",
      reason: "topologyConnectivityMismatch",
      expectedTriangles: anchorSet.referenceTriangleCount,
      actualTriangles: targetLod0.triangleCount,
      expectedTopologyHash: anchorSet.referenceTopologyHash,
      actualTopologyHash: targetLod0.indexBufferHash,
      expectedAdjacencyHash: anchorSet.referenceEdgeAdjacencyHash,
      actualAdjacencyHash: targetLod0.edgeAdjacencyHash,
      message: `Incompatible target topology: "${targetLod0.name}" (${targetLod0.triangleCount.toLocaleString()} tris, hash ${targetLod0.indexBufferHash.slice(0, 8)}) does not match reference "${anchorSet.referenceName}" connectivity (${anchorSet.referenceTopologyHash.slice(0, 8)}).`
    };
  }
  for (let i = 0; i < anchorSet.triIndices.length; i++) {
    if (anchorSet.triIndices[i] >= targetLod0.triangleCount) {
      return {
        compatible: false,
        matchedBy: "none",
        reason: "anchorIndexOutOfBounds",
        expectedTriangles: anchorSet.referenceTriangleCount,
        actualTriangles: targetLod0.triangleCount,
        expectedTopologyHash: anchorSet.referenceTopologyHash,
        actualTopologyHash: targetLod0.indexBufferHash,
        expectedAdjacencyHash: anchorSet.referenceEdgeAdjacencyHash,
        actualAdjacencyHash: targetLod0.edgeAdjacencyHash,
        message: `Anchor triangle index ${anchorSet.triIndices[i]} exceeds target triangle count ${targetLod0.triangleCount}.`
      };
    }
  }
  return {
    compatible: true,
    matchedBy: indexMatch ? "indexBuffer" : "edgeAdjacency",
    reason: "ok",
    expectedTriangles: anchorSet.referenceTriangleCount,
    actualTriangles: targetLod0.triangleCount,
    expectedTopologyHash: anchorSet.referenceTopologyHash,
    actualTopologyHash: targetLod0.indexBufferHash,
    expectedAdjacencyHash: anchorSet.referenceEdgeAdjacencyHash,
    actualAdjacencyHash: targetLod0.edgeAdjacencyHash,
    message: `Compatible MetaHuman LOD0 topology verified (${targetLod0.triangleCount.toLocaleString()} triangles).`
  };
}
function transferAnchoredStrandsToTargetHead(cloud, anchorSet, targetHead, options = {}) {
  const targetLod0 = targetHead.canonicalLod0;
  const compat = verifyTargetHeadTopology(anchorSet, targetLod0);
  if (!compat.compatible) {
    throw new TargetTopologyMismatchError(compat);
  }
  const N = cloud.strandCount;
  const P = cloud.pointsPerStrand;
  if (anchorSet.strandCount !== N) {
    throw new Error(
      `Reference anchor count (${anchorSet.strandCount}) does not match active strand count (${N}). Re-bake reference anchors.`
    );
  }
  const cleanXf = sanitizeGroomExportTransform(options.exportTransform);
  const targetImportFrame = options.targetImportFrame ?? "ue5InterchangeXZY";
  const refLm = anchorSet.referenceLandmarks;
  const dstLm = targetLod0.landmarks;
  const earRatio = dstLm.earSpan / Math.max(1e-5, refLm.earSpan);
  const crownRatio = dstLm.earToCrownHeight / Math.max(1e-5, refLm.earToCrownHeight);
  const refToDstScale = clamp(
    0.58 * earRatio + 0.42 * crownRatio,
    earRatio * 0.78,
    earRatio * 1.26
  );
  const refToDstRot = computeFrameRotationMat9(refLm, dstLm);
  const cmToNative = 1 / targetHead.unitToCm;
  const nativeToCm = targetHead.unitToCm;
  const srcToRefScale = 1 / Math.max(1e-8, anchorSet.alignment.refToSrcScale);
  const baseLengthScaleToNative = srcToRefScale * refToDstScale;
  const lengthScaleToCm = baseLengthScaleToNative * cleanXf.scale * nativeToCm;
  const xfOffsetNativeX = targetImportFrame === "ue5XForwardZNegXY" ? -cleanXf.offsetYCm * cmToNative : cleanXf.offsetXCm * cmToNative;
  const xfOffsetNativeY = cleanXf.offsetZCm * cmToNative;
  const xfOffsetNativeZ = targetImportFrame === "ue5XForwardZNegXY" ? cleanXf.offsetXCm * cmToNative : cleanXf.offsetYCm * cmToNative;
  const [pivX, pivY, pivZ] = targetHead.neckPivot;
  const applyExportTransformNative = (bx, by, bz, out) => {
    out[0] = pivX + (bx - pivX) * cleanXf.scale + xfOffsetNativeX;
    out[1] = pivY + (by - pivY) * cleanXf.scale + xfOffsetNativeY;
    out[2] = pivZ + (bz - pivZ) * cleanXf.scale + xfOffsetNativeZ;
  };
  const nativePositions = new Float32Array(N * P * 3);
  const rootUVs = new Float32Array(N * 2);
  const fittedMask = new Uint8Array(N);
  const srcRootRef = new Float64Array(3);
  const ptRef = new Float64Array(3);
  const xfPt = new Float64Array(3);
  const rotMat = new Float64Array(9);
  const hit = {
    qx: 0,
    qy: 0,
    qz: 0,
    nx: 0,
    ny: 1,
    nz: 0,
    pnx: 0,
    pny: 1,
    pnz: 0,
    u: 0.5,
    v: 0.5,
    dist: 0,
    signedDist: 0,
    triIndex: -1
  };
  const [tgtCx, tgtCy, tgtCz] = targetHead.cranCenter;
  const [, tgtRy] = targetHead.cranRadii;
  const skinClearanceNative = 0.04 * cmToNative;
  const shaftQueryRadius = Math.max(2 * cmToNative, skinClearanceNative * 6);
  const activeScalpIndices = [];
  let fittedScalpRootCount = 0;
  let totalScalpRootCount = 0;
  for (let s = 0; s < N; s++) {
    const isActive = !cloud.strandActive || cloud.strandActive[s] !== 0;
    const gid = cloud.strandGroupIds[s] ?? 0;
    const sBase = s * P * 3;
    const triIdx = anchorSet.triIndices[s];
    const wB = anchorSet.baryUV[s * 2];
    const wC = anchorSet.baryUV[s * 2 + 1];
    const wA = Math.max(0, 1 - wB - wC);
    const dstTri = targetLod0.triangles[triIdx];
    const qDstX = wA * dstTri.ax + wB * dstTri.bx + wC * dstTri.cx;
    const qDstY = wA * dstTri.ay + wB * dstTri.by + wC * dstTri.cy;
    const qDstZ = wA * dstTri.az + wB * dstTri.bz + wC * dstTri.cz;
    const dstU = wA * dstTri.ua + wB * dstTri.ub + wC * dstTri.uc;
    const dstV = wA * dstTri.va + wB * dstTri.vb + wC * dstTri.vc;
    rootUVs[s * 2] = dstU;
    rootUVs[s * 2 + 1] = dstV;
    let dstNx = wA * dstTri.vnAx + wB * dstTri.vnBx + wC * dstTri.vnCx;
    let dstNy = wA * dstTri.vnAy + wB * dstTri.vnBy + wC * dstTri.vnCy;
    let dstNz = wA * dstTri.vnAz + wB * dstTri.vnBz + wC * dstTri.vnCz;
    const dstNLen = Math.hypot(dstNx, dstNy, dstNz);
    if (dstNLen > 1e-8) {
      dstNx /= dstNLen;
      dstNy /= dstNLen;
      dstNz /= dstNLen;
    } else {
      dstNx = dstTri.nx;
      dstNy = dstTri.ny;
      dstNz = dstTri.nz;
    }
    if (isActive) {
      fittedMask[s] = 1;
      if (gid === 0) {
        totalScalpRootCount++;
        fittedScalpRootCount++;
        activeScalpIndices.push(s);
      }
    }
    applyExportTransformNative(qDstX, qDstY, qDstZ, xfPt);
    nativePositions[sBase] = xfPt[0];
    nativePositions[sBase + 1] = xfPt[1];
    nativePositions[sBase + 2] = xfPt[2];
    const qRefX = anchorSet.refAnchorPositions[s * 3];
    const qRefY = anchorSet.refAnchorPositions[s * 3 + 1];
    const qRefZ = anchorSet.refAnchorPositions[s * 3 + 2];
    const nRefX = anchorSet.refAnchorNormals[s * 3];
    const nRefY = anchorSet.refAnchorNormals[s * 3 + 1];
    const nRefZ = anchorSet.refAnchorNormals[s * 3 + 2];
    const nRefInDstX = refToDstRot[0] * nRefX + refToDstRot[1] * nRefY + refToDstRot[2] * nRefZ;
    const nRefInDstY = refToDstRot[3] * nRefX + refToDstRot[4] * nRefY + refToDstRot[5] * nRefZ;
    const nRefInDstZ = refToDstRot[6] * nRefX + refToDstRot[7] * nRefY + refToDstRot[8] * nRefZ;
    mapSourcePointToReferenceSpace(
      anchorSet.alignment,
      cloud.positions[sBase],
      cloud.positions[sBase + 1],
      cloud.positions[sBase + 2],
      srcRootRef
    );
    const elevRefX = srcRootRef[0] - qRefX;
    const elevRefY = srcRootRef[1] - qRefY;
    const elevRefZ = srcRootRef[2] - qRefZ;
    let srcArcLen = 0;
    for (let p = 1; p < P; p++) {
      const i0 = sBase + (p - 1) * 3;
      const i1 = sBase + p * 3;
      srcArcLen += Math.hypot(
        cloud.positions[i1] - cloud.positions[i0],
        cloud.positions[i1 + 1] - cloud.positions[i0 + 1],
        cloud.positions[i1 + 2] - cloud.positions[i0 + 2]
      );
    }
    const isShortStrand = srcArcLen * lengthScaleToCm < 2;
    let carryPushX = 0;
    let carryPushY = 0;
    let carryPushZ = 0;
    for (let p = 1; p < P; p++) {
      const idx = sBase + p * 3;
      mapSourcePointToReferenceSpace(
        anchorSet.alignment,
        cloud.positions[idx],
        cloud.positions[idx + 1],
        cloud.positions[idx + 2],
        ptRef
      );
      const relFromSrcRootX = ptRef[0] - srcRootRef[0];
      const relFromSrcRootY = ptRef[1] - srcRootRef[1];
      const relFromSrcRootZ = ptRef[2] - srcRootRef[2];
      const elevRamp = p === 1 && P >= 4 ? 0.55 : p === 2 && P >= 5 ? 0.88 : 1;
      const dRefX = elevRefX * elevRamp + relFromSrcRootX;
      const dRefY = elevRefY * elevRamp + relFromSrcRootY;
      const dRefZ = elevRefZ * elevRamp + relFromSrcRootZ;
      const dGlobX = refToDstScale * (refToDstRot[0] * dRefX + refToDstRot[1] * dRefY + refToDstRot[2] * dRefZ);
      const dGlobY = refToDstScale * (refToDstRot[3] * dRefX + refToDstRot[4] * dRefY + refToDstRot[5] * dRefZ);
      const dGlobZ = refToDstScale * (refToDstRot[6] * dRefX + refToDstRot[7] * dRefY + refToDstRot[8] * dRefZ);
      const tNorm = P > 1 ? p / (P - 1) : 1;
      const localWeight = isShortStrand ? 0.82 * (1 - smoothstep(0, 0.78, tNorm)) : 0.42 * (1 - smoothstep(0, 0.4, tNorm));
      let rotX = dGlobX;
      let rotY = dGlobY;
      let rotZ = dGlobZ;
      if (localWeight > 1e-4) {
        buildClampedTransportRotation(
          nRefInDstX,
          nRefInDstY,
          nRefInDstZ,
          dstNx,
          dstNy,
          dstNz,
          localWeight,
          isShortStrand ? 0.38 : 0.22,
          rotMat
        );
        rotX = rotMat[0] * dGlobX + rotMat[1] * dGlobY + rotMat[2] * dGlobZ;
        rotY = rotMat[3] * dGlobX + rotMat[4] * dGlobY + rotMat[5] * dGlobZ;
        rotZ = rotMat[6] * dGlobX + rotMat[7] * dGlobY + rotMat[8] * dGlobZ;
      }
      let rawDstX = qDstX + rotX + carryPushX;
      let rawDstY = qDstY + rotY + carryPushY;
      let rawDstZ = qDstZ + rotZ + carryPushZ;
      const minClear = p === 1 ? skinClearanceNative * 0.35 : skinClearanceNative;
      if (isActive && rawDstY > tgtCy - tgtRy * 1.48 && Math.hypot(rawDstX - tgtCx, rawDstZ - tgtCz) < targetHead.cranRadii[0] * 1.85 && targetHead.queryNearestHeadPoint(
        rawDstX,
        rawDstY,
        rawDstZ,
        shaftQueryRadius,
        hit
      )) {
        if (hit.signedDist < minClear && hit.signedDist > -2.8 * cmToNative) {
          const push = minClear - hit.signedDist;
          const pushX = hit.pnx * push;
          const pushY = hit.pny * push;
          const pushZ = hit.pnz * push;
          rawDstX += pushX;
          rawDstY += pushY;
          rawDstZ += pushZ;
          carryPushX = (carryPushX + pushX) * 0.78;
          carryPushY = (carryPushY + pushY) * 0.78;
          carryPushZ = (carryPushZ + pushZ) * 0.78;
        } else {
          carryPushX *= 0.84;
          carryPushY *= 0.84;
          carryPushZ *= 0.84;
        }
      }
      applyExportTransformNative(rawDstX, rawDstY, rawDstZ, xfPt);
      nativePositions[idx] = xfPt[0];
      nativePositions[idx + 1] = xfPt[1];
      nativePositions[idx + 2] = xfPt[2];
    }
  }
  const residuals = evaluateFullHeadRootResiduals(
    targetHead,
    nativePositions,
    P,
    activeScalpIndices
  );
  return {
    nativePositions,
    rootUVs,
    fittedMask,
    lengthScaleToCm,
    cmToNative,
    nativeToCm,
    fittedScalpRootCount,
    totalScalpRootCount,
    residuals
  };
}
function encodeBytesToBase64(bytes) {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString(
      "base64"
    );
  }
  const CHUNK = 32768;
  const parts = [];
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + CHUNK));
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(""));
}
function decodeBase64ToBytes(b64) {
  if (typeof Buffer !== "undefined") {
    const buf = Buffer.from(b64, "base64");
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength).slice();
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}
var ANCHOR_RECORD_STRIDE_BYTES = 32;
function serializeReferenceRootAnchorSet(anchorSet) {
  const N = anchorSet.strandCount;
  const buf = new ArrayBuffer(N * ANCHOR_RECORD_STRIDE_BYTES);
  const dv = new DataView(buf);
  for (let s = 0; s < N; s++) {
    const off = s * ANCHOR_RECORD_STRIDE_BYTES;
    dv.setUint32(off, anchorSet.triIndices[s] >>> 0, true);
    dv.setFloat32(off + 4, anchorSet.baryUV[s * 2], true);
    dv.setFloat32(off + 8, anchorSet.baryUV[s * 2 + 1], true);
    dv.setFloat32(off + 12, anchorSet.refAnchorPositions[s * 3], true);
    dv.setFloat32(off + 16, anchorSet.refAnchorPositions[s * 3 + 1], true);
    dv.setFloat32(off + 20, anchorSet.refAnchorPositions[s * 3 + 2], true);
    const qNorm = (v) => Math.round(clamp(v, -1, 1) * 32767);
    dv.setInt16(off + 24, qNorm(anchorSet.refAnchorNormals[s * 3]), true);
    dv.setInt16(off + 26, qNorm(anchorSet.refAnchorNormals[s * 3 + 1]), true);
    dv.setInt16(off + 28, qNorm(anchorSet.refAnchorNormals[s * 3 + 2]), true);
    dv.setInt16(off + 30, 0, true);
  }
  return {
    format: "mesh2hair.lod0_anchors.v1",
    referenceName: anchorSet.referenceName,
    referenceMeshName: anchorSet.referenceMeshName,
    referenceTriangleCount: anchorSet.referenceTriangleCount,
    referenceVertexCount: anchorSet.referenceVertexCount,
    referenceTopologyHash: anchorSet.referenceTopologyHash,
    referenceEdgeAdjacencyHash: anchorSet.referenceEdgeAdjacencyHash,
    referenceUnitToCm: anchorSet.referenceUnitToCm,
    referenceLandmarks: anchorSet.referenceLandmarks,
    alignment: anchorSet.alignment,
    strandCount: anchorSet.strandCount,
    pointsPerStrand: anchorSet.pointsPerStrand,
    anchoredScalpCount: anchorSet.anchoredScalpCount,
    createdAt: anchorSet.createdAt,
    packedBinaryBase64: encodeBytesToBase64(new Uint8Array(buf))
  };
}
function deserializeReferenceRootAnchorSet(doc) {
  if (!doc || doc.format !== "mesh2hair.lod0_anchors.v1") {
    throw new Error("Invalid serialized LOD0 anchor set format.");
  }
  const N = doc.strandCount;
  const bytes = decodeBase64ToBytes(doc.packedBinaryBase64);
  if (bytes.byteLength < N * ANCHOR_RECORD_STRIDE_BYTES) {
    throw new Error(
      `Corrupted LOD0 anchor binary payload: expected ${N * ANCHOR_RECORD_STRIDE_BYTES} bytes, got ${bytes.byteLength}.`
    );
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const triIndices = new Uint32Array(N);
  const baryUV = new Float32Array(N * 2);
  const refAnchorPositions = new Float32Array(N * 3);
  const refAnchorNormals = new Float32Array(N * 3);
  const inv32767 = 1 / 32767;
  for (let s = 0; s < N; s++) {
    const off = s * ANCHOR_RECORD_STRIDE_BYTES;
    triIndices[s] = dv.getUint32(off, true);
    baryUV[s * 2] = dv.getFloat32(off + 4, true);
    baryUV[s * 2 + 1] = dv.getFloat32(off + 8, true);
    refAnchorPositions[s * 3] = dv.getFloat32(off + 12, true);
    refAnchorPositions[s * 3 + 1] = dv.getFloat32(off + 16, true);
    refAnchorPositions[s * 3 + 2] = dv.getFloat32(off + 20, true);
    let nx = dv.getInt16(off + 24, true) * inv32767;
    let ny = dv.getInt16(off + 26, true) * inv32767;
    let nz = dv.getInt16(off + 28, true) * inv32767;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    refAnchorNormals[s * 3] = nx;
    refAnchorNormals[s * 3 + 1] = ny;
    refAnchorNormals[s * 3 + 2] = nz;
  }
  return {
    referenceName: doc.referenceName,
    referenceMeshName: doc.referenceMeshName,
    referenceTriangleCount: doc.referenceTriangleCount,
    referenceVertexCount: doc.referenceVertexCount,
    referenceTopologyHash: doc.referenceTopologyHash,
    referenceEdgeAdjacencyHash: doc.referenceEdgeAdjacencyHash,
    referenceUnitToCm: doc.referenceUnitToCm,
    referenceLandmarks: doc.referenceLandmarks,
    alignment: {
      ...doc.alignment,
      adjustment: sanitizeReferenceOverlayAdjustment(doc.alignment?.adjustment)
    },
    strandCount: doc.strandCount,
    pointsPerStrand: doc.pointsPerStrand,
    triIndices,
    baryUV,
    refAnchorPositions,
    refAnchorNormals,
    anchoredScalpCount: doc.anchoredScalpCount,
    createdAt: doc.createdAt
  };
}

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/groomExportContract.ts
var DEFAULT_TARGET_IMPORT_FRAME = "ue5InterchangeXZY";
var MIN_PHYSICAL_GROOM_WIDTH_CM = 4e-3;
var DEFAULT_PHYSICAL_FIBER_DIAMETER_MM = 0.1;
function selectUnifiedRenderAndGuideIndices(cloud, allowedSet = null) {
  const activeMask = cloud.strandActive;
  const byGroup = [[], [], [], [], []];
  const flaggedGuidesByGroup = [[], [], [], [], []];
  const renderIndices = [];
  for (let s = 0; s < cloud.strandCount; s++) {
    if (activeMask && activeMask[s] === 0) continue;
    const gid = Math.min(4, Math.max(0, cloud.strandGroupIds[s] ?? 0));
    if (allowedSet && !allowedSet.has(gid)) continue;
    renderIndices.push(s);
    byGroup[gid].push(s);
    if (cloud.strandGuideFlags[s]) {
      flaggedGuidesByGroup[gid].push(s);
    }
  }
  const guideIndices = [];
  for (let gid = 0; gid < 5; gid++) {
    const groupAll = byGroup[gid];
    if (groupAll.length === 0) continue;
    const flagged = flaggedGuidesByGroup[gid];
    const minGuidesNeeded = Math.min(
      groupAll.length,
      Math.max(4, Math.round(groupAll.length * 0.025))
    );
    const maxGuidesForGroup = gid === 0 ? 640 : 160;
    if (flagged.length >= minGuidesNeeded) {
      if (flagged.length <= maxGuidesForGroup) {
        for (let i = 0; i < flagged.length; i++) {
          guideIndices.push(flagged[i]);
        }
      } else {
        const stride = flagged.length / maxGuidesForGroup;
        for (let i = 0; i < maxGuidesForGroup; i++) {
          guideIndices.push(
            flagged[Math.min(flagged.length - 1, Math.floor(i * stride))]
          );
        }
      }
    } else {
      const targetCount = Math.min(
        maxGuidesForGroup,
        Math.max(minGuidesNeeded, Math.round(groupAll.length * 0.05))
      );
      const picked = new Set(flagged);
      const stride = groupAll.length / Math.max(1, targetCount);
      for (let i = 0; i < targetCount && picked.size < targetCount; i++) {
        picked.add(
          groupAll[Math.min(groupAll.length - 1, Math.floor(i * stride))]
        );
      }
      for (const idx of picked) {
        guideIndices.push(idx);
      }
    }
  }
  return { renderIndices, guideIndices };
}
function computeMedian(values) {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = sorted.length >>> 1;
  return sorted.length % 2 === 1 ? sorted[mid] : 0.5 * (sorted[mid - 1] + sorted[mid]);
}
function buildUnifiedGroomExportPayload(cloud, options = {}) {
  const allowedSet = resolveExportAllowedGroupIds(options.allowedGroups);
  const exportedGroupIds = resolveExportGroupIdList(options.allowedGroups);
  const cleanTransform = sanitizeGroomExportTransform(options.exportTransform);
  const facialStrandWidth = options.facialStrandWidth ?? 42e-4;
  const physicalFiberDiameterMm = Number.isFinite(
    options.physicalFiberDiameterMm
  ) ? Math.max(
    MIN_PHYSICAL_GROOM_WIDTH_CM * 10,
    Math.min(0.6, options.physicalFiberDiameterMm)
  ) : DEFAULT_PHYSICAL_FIBER_DIAMETER_MM;
  const basePhysicalDiameterCm = physicalFiberDiameterMm * 0.1;
  const facialCaliberScale = Math.max(
    0.35,
    Math.min(3, facialStrandWidth / 42e-4)
  );
  const tipTaperPower = options.tipTaperPower ?? 0.68;
  const { renderIndices, guideIndices } = selectUnifiedRenderAndGuideIndices(
    cloud,
    allowedSet
  );
  if (renderIndices.length === 0) {
    throw new Error(
      "No active hair strands match the selected export group filter."
    );
  }
  const targetHead = options.targetHead ?? null;
  const referenceAnchors = options.referenceAnchors ?? null;
  const targetImportFrame = options.targetImportFrame ?? DEFAULT_TARGET_IMPORT_FRAME;
  const fittedTarget = targetHead ? referenceAnchors ? transferAnchoredStrandsToTargetHead(cloud, referenceAnchors, targetHead, {
    exportTransform: cleanTransform,
    targetImportFrame
  }) : fitStrandCloudToTargetHead(cloud, options.volume, targetHead, {
    exportTransform: cleanTransform,
    maxSnapDistanceCm: options.maxTargetSnapDistanceCm,
    targetImportFrame
  }) : null;
  const xf = createCoordinateTransformer(
    "ue5MetaHumanCentimeters",
    options.volume,
    cleanTransform,
    {
      sourceMeshFrame: fittedTarget ? null : options.sourceMeshFrame,
      importFrame: targetImportFrame
    }
  );
  const cmToPreview = fittedTarget ? fittedTarget.cmToNative : 1 / Math.max(1e-4, xf.baseCmPerNormalizedUnit);
  const P = cloud.pointsPerStrand;
  const taperLut = new Float32Array(P);
  for (let p = 0; p < P; p++) {
    const t = P > 1 ? p / (P - 1) : 0;
    taperLut[p] = Math.max(0.1, Math.pow(1 - t, tipTaperPower));
  }
  const buildCurveSet = (indices, isGuideSet, startCurveId) => {
    const nCurves = indices.length;
    const nVerts = nCurves * P;
    const sourceStrandIndices = new Int32Array(nCurves);
    const cv = new Int32Array(nCurves);
    const groups = new Int32Array(nCurves);
    const ids = new Int32Array(nCurves);
    const guideFlags = new Int32Array(nCurves);
    const uv = new Float32Array(nCurves * 2);
    const rootWidthCm = new Float32Array(nCurves);
    const ue5PositionsCm = new Float32Array(nVerts * 3);
    const blenderPositionsM = new Float32Array(nVerts * 3);
    const previewPositions = new Float32Array(nVerts * 3);
    const widthCm = new Float32Array(nVerts);
    const previewWidth = new Float32Array(nVerts);
    const rgb = new Float32Array(nVerts * 3);
    const guideFlagVal = isGuideSet ? 1 : 0;
    for (let c = 0; c < nCurves; c++) {
      const s = indices[c];
      const gid = Math.min(4, Math.max(0, cloud.strandGroupIds[s] ?? 0));
      const strandWidthMult = cloud.strandWidthScales?.[s] ?? 1;
      sourceStrandIndices[c] = s;
      cv[c] = P;
      groups[c] = gid;
      ids[c] = startCurveId + c;
      guideFlags[c] = guideFlagVal;
      const sBase = s * P * 3;
      if (fittedTarget) {
        uv[c * 2] = fittedTarget.rootUVs[s * 2];
        uv[c * 2 + 1] = fittedTarget.rootUVs[s * 2 + 1];
      } else {
        const [ru, rv] = xf.computeSphericalRootUV(
          cloud.positions[sBase],
          cloud.positions[sBase + 1],
          cloud.positions[sBase + 2]
        );
        uv[c * 2] = ru;
        uv[c * 2 + 1] = rv;
      }
      const domainCaliberScale = gid === 0 ? 1 : facialCaliberScale;
      const rWidthCm = Math.max(
        MIN_PHYSICAL_GROOM_WIDTH_CM,
        basePhysicalDiameterCm * domainCaliberScale * strandWidthMult * getGroomGroupWidthScale(gid) * cleanTransform.scale
      );
      rootWidthCm[c] = rWidthCm;
      const vtxBase = c * P;
      for (let p = 0; p < P; p++) {
        const srcIdx = sBase + p * 3;
        const dstVtx = vtxBase + p;
        const dst3 = dstVtx * 3;
        let ueX;
        let ueY;
        let ueZ;
        let prevX;
        let prevY;
        let prevZ;
        if (fittedTarget) {
          const gx = fittedTarget.nativePositions[srcIdx];
          const gy = fittedTarget.nativePositions[srcIdx + 1];
          const gz = fittedTarget.nativePositions[srcIdx + 2];
          prevX = gx;
          prevY = gy;
          prevZ = gz;
          const toCm = fittedTarget.nativeToCm;
          if (targetImportFrame === "ue5XForwardZNegXY") {
            ueX = gz * toCm;
            ueY = -gx * toCm;
            ueZ = gy * toCm;
          } else {
            ueX = gx * toCm;
            ueY = gz * toCm;
            ueZ = gy * toCm;
          }
        } else {
          const rx = cloud.positions[srcIdx];
          const ry = cloud.positions[srcIdx + 1];
          const rz = cloud.positions[srcIdx + 2];
          [ueX, ueY, ueZ] = xf.transformPointToUE5Cm(rx, ry, rz);
          [prevX, prevY, prevZ] = xf.transformPointToThreePreview(rx, ry, rz);
        }
        ue5PositionsCm[dst3] = ueX;
        ue5PositionsCm[dst3 + 1] = ueY;
        ue5PositionsCm[dst3 + 2] = ueZ;
        const f32UeX = ue5PositionsCm[dst3];
        const f32UeY = ue5PositionsCm[dst3 + 1];
        const f32UeZ = ue5PositionsCm[dst3 + 2];
        blenderPositionsM[dst3] = -f32UeY * 0.01;
        blenderPositionsM[dst3 + 1] = -f32UeX * 0.01;
        blenderPositionsM[dst3 + 2] = f32UeZ * 0.01;
        previewPositions[dst3] = prevX;
        previewPositions[dst3 + 1] = prevY;
        previewPositions[dst3 + 2] = prevZ;
        const pwCm = rWidthCm * taperLut[p];
        widthCm[dstVtx] = pwCm;
        previewWidth[dstVtx] = pwCm * cmToPreview;
        rgb[dst3] = Math.max(0, Math.min(1, cloud.colors[srcIdx]));
        rgb[dst3 + 1] = Math.max(0, Math.min(1, cloud.colors[srcIdx + 1]));
        rgb[dst3 + 2] = Math.max(0, Math.min(1, cloud.colors[srcIdx + 2]));
      }
    }
    return {
      curveCount: nCurves,
      pointsPerStrand: P,
      sourceStrandIndices,
      cv,
      groups,
      ids,
      guideFlags,
      uv,
      ue5PositionsCm,
      blenderPositionsM,
      previewPositions,
      rootWidthCm,
      widthCm,
      previewWidth,
      rgb
    };
  };
  const guides = buildCurveSet(guideIndices, true, 0);
  const renderStrands = buildCurveSet(renderIndices, false, guideIndices.length);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let minRootDiamMm = Infinity;
  let maxRootDiamMm = -Infinity;
  const rootDiametersMm = [];
  const shortLengthsMm = [];
  const longLengthsCm = [];
  for (let c = 0; c < renderStrands.curveCount; c++) {
    const dMm = renderStrands.rootWidthCm[c] * 10;
    rootDiametersMm.push(dMm);
    if (dMm < minRootDiamMm) minRootDiamMm = dMm;
    if (dMm > maxRootDiamMm) maxRootDiamMm = dMm;
    const cBase = c * P * 3;
    let arcLenCm = 0;
    for (let p = 0; p < P; p++) {
      const idx = cBase + p * 3;
      const ux = renderStrands.ue5PositionsCm[idx];
      const uy = renderStrands.ue5PositionsCm[idx + 1];
      const uz = renderStrands.ue5PositionsCm[idx + 2];
      if (ux < minX) minX = ux;
      if (ux > maxX) maxX = ux;
      if (uy < minY) minY = uy;
      if (uy > maxY) maxY = uy;
      if (uz < minZ) minZ = uz;
      if (uz > maxZ) maxZ = uz;
      if (p > 0) {
        const prevIdx = idx - 3;
        arcLenCm += Math.hypot(
          ux - renderStrands.ue5PositionsCm[prevIdx],
          uy - renderStrands.ue5PositionsCm[prevIdx + 1],
          uz - renderStrands.ue5PositionsCm[prevIdx + 2]
        );
      }
    }
    if (arcLenCm < 2) {
      shortLengthsMm.push(arcLenCm * 10);
    } else {
      longLengthsCm.push(arcLenCm);
    }
  }
  if (!Number.isFinite(minX)) {
    minX = maxX = minY = maxY = minZ = maxZ = 0;
  }
  if (!Number.isFinite(minRootDiamMm)) {
    minRootDiamMm = maxRootDiamMm = 0;
  }
  const medianRootDiamMm = computeMedian(rootDiametersMm);
  const pivotZCm = fittedTarget ? Math.round(targetHead.neckPivot[1] * fittedTarget.nativeToCm * 100) / 100 : xf.unfittedFrame === "sourceMesh" ? Math.round(xf.transformPointToUE5Cm(...xf.pivotThree)[2] * 100) / 100 : Math.round(
    (DEFAULT_GROOM_NECK_ELEVATION_CM + cleanTransform.offsetZCm) * 100
  ) / 100;
  const boundsUE5Cm = {
    minX: Math.round(minX * 100) / 100,
    maxX: Math.round(maxX * 100) / 100,
    minY: Math.round(minY * 100) / 100,
    maxY: Math.round(maxY * 100) / 100,
    minZ: Math.round(minZ * 100) / 100,
    maxZ: Math.round(maxZ * 100) / 100,
    pivotZCm,
    curveCount: renderStrands.curveCount,
    guideCount: guides.curveCount
  };
  const targetResiduals = fittedTarget && targetHead ? evaluateFullHeadRootResiduals(
    targetHead,
    renderStrands.previewPositions,
    P
  ) : null;
  const totalExportedCurves = renderStrands.curveCount + guides.curveCount;
  const metrics = {
    visibleRenderCount: renderStrands.curveCount,
    separateGuideCount: guides.curveCount,
    totalExportedCurves,
    pointsPerStrand: P,
    totalExportedPoints: totalExportedCurves * P,
    shortCoverageCount: shortLengthsMm.length,
    longStrandCount: longLengthsCm.length,
    shortMedianLengthMm: Math.round(computeMedian(shortLengthsMm) * 100) / 100,
    longMedianLengthCm: Math.round(computeMedian(longLengthsCm) * 100) / 100,
    physicalFiberDiameterMm: Math.round(physicalFiberDiameterMm * 1e3) / 1e3,
    minRootDiameterMm: Math.round(minRootDiamMm * 1e3) / 1e3,
    medianRootDiameterMm: Math.round(medianRootDiamMm * 1e3) / 1e3,
    maxRootDiameterMm: Math.round(maxRootDiamMm * 1e3) / 1e3,
    hasTargetHeadFit: Boolean(fittedTarget),
    transferMode: fittedTarget ? referenceAnchors ? "lod0Barycentric" : "heuristic" : "unfitted",
    ...referenceAnchors ? { referenceHeadName: referenceAnchors.referenceName } : {},
    fittedTargetRoots: fittedTarget?.fittedScalpRootCount ?? 0,
    totalTargetScalpRoots: fittedTarget?.totalScalpRootCount ?? 0,
    targetResiduals
  };
  return {
    exportedGroupIds,
    exportTransform: cleanTransform,
    targetImportFrame,
    unfittedFrame: fittedTarget ? null : xf.unfittedFrame,
    pivotZCm,
    tipTaperPower,
    guides,
    renderStrands,
    boundsUE5Cm,
    metrics,
    fittedTarget
  };
}
function readCurveSetPointForSpace(set, vertexIndex, coordinateSpace, forAlembicStream = false) {
  const i3 = vertexIndex * 3;
  if (coordinateSpace === "ue5MetaHumanCentimeters") {
    return [
      set.ue5PositionsCm[i3],
      set.ue5PositionsCm[i3 + 1],
      set.ue5PositionsCm[i3 + 2]
    ];
  }
  if (coordinateSpace === "blenderZUpMeters") {
    const bx = set.blenderPositionsM[i3];
    const by = set.blenderPositionsM[i3 + 1];
    const bz = set.blenderPositionsM[i3 + 2];
    return forAlembicStream ? [bx, bz, -by] : [bx, by, bz];
  }
  return [
    set.previewPositions[i3],
    set.previewPositions[i3 + 1],
    set.previewPositions[i3 + 2]
  ];
}
function buildPhysicalExportPreviewHairGeometry(payload) {
  const geo = new THREE3.BufferGeometry();
  const set = payload.renderStrands;
  const nCurves = set.curveCount;
  const P = set.pointsPerStrand;
  if (nCurves === 0 || P < 2) return geo;
  const vertsPerCurve = P * 3;
  const trisPerCurve = (P - 1) * 6;
  const totalVerts = nCurves * vertsPerCurve;
  const totalIndices = nCurves * trisPerCurve * 3;
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 3);
  const hairMeta = new Float32Array(totalVerts * 3);
  const hairTangent = new Float32Array(totalVerts * 3);
  const hairProxyNormal = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIndices);
  const COS_120 = -0.5;
  const SIN_120 = 0.8660254;
  let iCursor = 0;
  for (let c = 0; c < nCurves; c++) {
    const strandRand = (c * 73 + 19) % 997 / 997;
    const clumpRand = (c * 31 + 7) % 509 / 509;
    let prevBx = 1;
    let prevBy = 0;
    let prevBz = 0;
    for (let p = 0; p < P; p++) {
      const srcVtx = c * P + p;
      const src3 = srcVtx * 3;
      const px = set.previewPositions[src3];
      const py = set.previewPositions[src3 + 1];
      const pz = set.previewPositions[src3 + 2];
      const pPrev = Math.max(0, p - 1);
      const pNext = Math.min(P - 1, p + 1);
      const iPrev = (c * P + pPrev) * 3;
      const iNext = (c * P + pNext) * 3;
      let tx = set.previewPositions[iNext] - set.previewPositions[iPrev];
      let ty = set.previewPositions[iNext + 1] - set.previewPositions[iPrev + 1];
      let tz = set.previewPositions[iNext + 2] - set.previewPositions[iPrev + 2];
      const tLen = Math.hypot(tx, ty, tz) || 1;
      tx /= tLen;
      ty /= tLen;
      tz /= tLen;
      if (p === 0) {
        if (Math.abs(ty) < 0.92) {
          prevBx = tz;
          prevBy = 0;
          prevBz = -tx;
        } else {
          prevBx = 1;
          prevBy = 0;
          prevBz = 0;
        }
      } else {
        const dotBT = prevBx * tx + prevBy * ty + prevBz * tz;
        prevBx -= tx * dotBT;
        prevBy -= ty * dotBT;
        prevBz -= tz * dotBT;
      }
      const bLen = Math.hypot(prevBx, prevBy, prevBz) || 1;
      prevBx /= bLen;
      prevBy /= bLen;
      prevBz /= bLen;
      const nxAxis = ty * prevBz - tz * prevBy;
      const nyAxis = tz * prevBx - tx * prevBz;
      const nzAxis = tx * prevBy - ty * prevBx;
      const radius = 0.5 * set.previewWidth[srcVtx];
      const vCoord = P > 1 ? p / (P - 1) : 0;
      const cr = set.rgb[src3];
      const cg = set.rgb[src3 + 1];
      const cb = set.rgb[src3 + 2];
      for (let k = 0; k < 3; k++) {
        const ca = k === 0 ? 1 : COS_120;
        const sa = k === 0 ? 0 : k === 1 ? SIN_120 : -SIN_120;
        const ox = prevBx * ca + nxAxis * sa;
        const oy = prevBy * ca + nyAxis * sa;
        const oz = prevBz * ca + nzAxis * sa;
        const dstV = c * vertsPerCurve + p * 3 + k;
        const dst3 = dstV * 3;
        const dst2 = dstV * 2;
        positions[dst3] = px + ox * radius;
        positions[dst3 + 1] = py + oy * radius;
        positions[dst3 + 2] = pz + oz * radius;
        normals[dst3] = ox;
        normals[dst3 + 1] = oy;
        normals[dst3 + 2] = oz;
        uvs[dst2] = k / 3;
        uvs[dst2 + 1] = vCoord;
        colors[dst3] = cr;
        colors[dst3 + 1] = cg;
        colors[dst3 + 2] = cb;
        hairMeta[dst3] = strandRand;
        hairMeta[dst3 + 1] = clumpRand;
        hairMeta[dst3 + 2] = 0.12 * (1 - vCoord);
        hairTangent[dst3] = tx;
        hairTangent[dst3 + 1] = ty;
        hairTangent[dst3 + 2] = tz;
        hairProxyNormal[dst3] = ox;
        hairProxyNormal[dst3 + 1] = oy;
        hairProxyNormal[dst3 + 2] = oz;
      }
      if (p < P - 1) {
        const r0 = c * vertsPerCurve + p * 3;
        const r1 = r0 + 3;
        for (let k = 0; k < 3; k++) {
          const kn = (k + 1) % 3;
          indices[iCursor++] = r0 + k;
          indices[iCursor++] = r1 + k;
          indices[iCursor++] = r0 + kn;
          indices[iCursor++] = r0 + kn;
          indices[iCursor++] = r1 + k;
          indices[iCursor++] = r1 + kn;
        }
      }
    }
  }
  geo.setAttribute("position", new THREE3.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE3.BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE3.BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE3.BufferAttribute(colors, 3));
  geo.setAttribute("hairMeta", new THREE3.BufferAttribute(hairMeta, 3));
  geo.setAttribute("hairTangent", new THREE3.BufferAttribute(hairTangent, 3));
  geo.setAttribute(
    "hairProxyNormal",
    new THREE3.BufferAttribute(hairProxyNormal, 3)
  );
  geo.setIndex(new THREE3.BufferAttribute(indices, 1));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}
function buildPhysicalExportPreviewGuidesGeometry(payload) {
  const geo = new THREE3.BufferGeometry();
  const set = payload.guides;
  const nGuides = set.curveCount;
  const P = set.pointsPerStrand;
  if (nGuides === 0 || P < 2) return geo;
  const segsPerGuide = P - 1;
  const totalVerts = nGuides * segsPerGuide * 2;
  const positions = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  let dst = 0;
  for (let g = 0; g < nGuides; g++) {
    const gBase = g * P * 3;
    for (let p = 0; p < segsPerGuide; p++) {
      const t0 = p / segsPerGuide;
      const t1 = (p + 1) / segsPerGuide;
      const i0 = gBase + p * 3;
      const i1 = gBase + (p + 1) * 3;
      positions[dst] = set.previewPositions[i0];
      positions[dst + 1] = set.previewPositions[i0 + 1];
      positions[dst + 2] = set.previewPositions[i0 + 2];
      colors[dst] = 0.16 + t0 * 0.82;
      colors[dst + 1] = 0.86 - t0 * 0.18;
      colors[dst + 2] = 0.96 - t0 * 0.74;
      dst += 3;
      positions[dst] = set.previewPositions[i1];
      positions[dst + 1] = set.previewPositions[i1 + 1];
      positions[dst + 2] = set.previewPositions[i1 + 2];
      colors[dst] = 0.16 + t1 * 0.82;
      colors[dst + 1] = 0.86 - t1 * 0.18;
      colors[dst + 2] = 0.96 - t1 * 0.74;
      dst += 3;
    }
  }
  geo.setAttribute("position", new THREE3.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE3.BufferAttribute(colors, 3));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/alembicExporter.ts
var DATA_BIT = 1n << 63n;
var PROP_SCALAR = 1;
var PROP_ARRAY = 2;
var POD_BOOL = 0;
var POD_UINT8 = 1;
var POD_INT16 = 4;
var POD_INT32 = 6;
var POD_F32 = 10;
var POD_F64 = 11;
var CURVE_SCHEMA = "schema=AbcGeom_Curve_v2;schemaBaseType=AbcGeom_GeomBase_v1";
var XFORM_SCHEMA = "schema=AbcGeom_Xform_v3";
var textEncoder = new TextEncoder();
var textDecoder = new TextDecoder();
var ByteSink = class {
  constructor() {
    this.chunks = [];
    this.offset = 0;
  }
  tell() {
    return this.offset;
  }
  write(bytes) {
    if (bytes.byteLength === 0) return;
    const owned = bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength ? bytes : bytes.slice();
    this.chunks.push(owned);
    this.offset += owned.byteLength;
  }
  writeRawView(bytes) {
    if (bytes.byteLength === 0) return;
    this.chunks.push(bytes);
    this.offset += bytes.byteLength;
  }
  toBlob(mime = "application/octet-stream") {
    return new Blob(this.chunks, { type: mime });
  }
  toUint8Array() {
    return concatBytes(this.chunks);
  }
};
function u64LE(v) {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigUint64(0, v, true);
  return b;
}
function u32LE(v) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, v >>> 0, true);
  return b;
}
function i32LE(v) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setInt32(0, v | 0, true);
  return b;
}
function i16LE(v) {
  const b = new Uint8Array(2);
  new DataView(b.buffer).setInt16(0, v, true);
  return b;
}
function asBytes(arr) {
  return new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
}
function concatBytes(parts) {
  let total = 0;
  for (let i = 0; i < parts.length; i++) {
    total += parts[i].byteLength;
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (let i = 0; i < parts.length; i++) {
    out.set(parts[i], off);
    off += parts[i].byteLength;
  }
  return out;
}
function computeContentKey(blocks) {
  let h1 = 0x6c62272e07bb0142n;
  let h2 = 0x62b821756295c58dn;
  const prime = 0x00000100000001b3n;
  const mask64 = 0xffffffffffffffffn;
  for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
    const block = blocks[bIdx];
    const step = block.byteLength > 65536 ? 7 : 1;
    for (let i = 0; i < block.byteLength; i += step) {
      const byteVal = BigInt(block[i]);
      h1 = (h1 ^ byteVal) * prime & mask64;
      h2 = (h2 ^ byteVal + BigInt(i & 255)) * prime & mask64;
    }
    h1 = (h1 ^ BigInt(block.byteLength)) * prime & mask64;
  }
  const out = new Uint8Array(16);
  const dv = new DataView(out.buffer);
  dv.setBigUint64(0, h1, true);
  dv.setBigUint64(8, h2, true);
  return out;
}
function encodePropHeader(p) {
  const nameB = textEncoder.encode(p.name);
  const metaB = textEncoder.encode(p.meta);
  const flags = p.flags | (metaB.length > 0 ? 255 << 20 : 0);
  const parts = [u32LE(flags)];
  if (p.flags !== 0) {
    parts.push(new Uint8Array([1]));
  }
  parts.push(new Uint8Array([nameB.length]), nameB);
  if (metaB.length > 0) {
    parts.push(new Uint8Array([metaB.length]), metaB);
  }
  return concatBytes(parts);
}
var OgawaArchiveWriter = class {
  constructor() {
    this.sink = new ByteSink();
    this.headerBytes = new Uint8Array(16);
    this.headerBytes.set(textEncoder.encode("Ogawa"), 0);
    this.headerBytes[5] = 0;
    this.headerBytes[6] = 0;
    this.headerBytes[7] = 1;
    this.sink.writeRawView(this.headerBytes);
  }
  data(...blocks) {
    let size = 0;
    for (let i = 0; i < blocks.length; i++) {
      size += blocks[i].byteLength;
    }
    if (size === 0) return DATA_BIT;
    const addr = BigInt(this.sink.tell());
    this.sink.write(u64LE(BigInt(size)));
    for (let i = 0; i < blocks.length; i++) {
      this.sink.write(blocks[i]);
    }
    return addr | DATA_BIT;
  }
  group(entries) {
    if (entries.length === 0) return 0n;
    const addr = BigInt(this.sink.tell());
    const buf = new Uint8Array((entries.length + 1) * 8);
    const dv = new DataView(buf.buffer);
    dv.setBigUint64(0, BigInt(entries.length), true);
    for (let i = 0; i < entries.length; i++) {
      dv.setBigUint64((i + 1) * 8, entries[i], true);
    }
    this.sink.writeRawView(buf);
    return addr;
  }
  leaf(name, pod, extent, raw, isArray = false, meta = "") {
    const key = computeContentKey([raw]);
    const sample = this.data(key, raw);
    const entries = isArray ? [sample, DATA_BIT] : [sample];
    const flags = extent << 12 | pod << 4 | 3072 | (isArray ? PROP_ARRAY : PROP_SCALAR);
    return {
      name,
      flags,
      meta,
      pointer: this.group(entries),
      key
    };
  }
  compound(name, children, meta = "") {
    const headers = concatBytes(children.map(encodePropHeader));
    const entries = children.map((c) => c.pointer);
    if (entries.length > 0) {
      entries.push(this.data(headers));
    }
    const key = computeContentKey([headers, ...children.map((c) => c.key)]);
    return {
      name,
      flags: 0,
      meta,
      pointer: this.group(entries),
      key
    };
  }
  object(name, meta, props, children = []) {
    const childHeaders = concatBytes(children.map((c) => c.header));
    const childKey = computeContentKey([
      childHeaders,
      ...children.map((c) => c.key)
    ]);
    const headers = this.data(childHeaders, props.key, childKey);
    const pointer = this.group([
      props.pointer,
      ...children.map((c) => c.pointer),
      headers
    ]);
    const nameB = textEncoder.encode(name);
    const metaB = textEncoder.encode(meta);
    const header = metaB.length > 0 ? concatBytes([
      u32LE(nameB.length),
      nameB,
      new Uint8Array([255]),
      u32LE(metaB.length),
      metaB
    ]) : concatBytes([u32LE(nameB.length), nameB, new Uint8Array([0])]);
    return {
      header,
      pointer,
      key: computeContentKey([props.key, childKey])
    };
  }
  finalizeArchive(topPointer, archiveInfo) {
    const tsBuf = new Uint8Array(24);
    const dv = new DataView(tsBuf.buffer);
    dv.setUint32(0, 1, true);
    dv.setFloat64(4, 1, true);
    dv.setUint32(12, 1, true);
    dv.setFloat64(16, 0, true);
    const archive = this.group([
      this.data(i32LE(0)),
      this.data(i32LE(10809)),
      // Alembic 1.8.9 archive version tag
      topPointer,
      this.data(textEncoder.encode(archiveInfo)),
      this.data(tsBuf),
      DATA_BIT
    ]);
    this.headerBytes[5] = 255;
    this.headerBytes[6] = 0;
    this.headerBytes[7] = 1;
    new DataView(this.headerBytes.buffer).setBigUint64(8, archive, true);
  }
  finishBlob(topPointer, archiveInfo) {
    this.finalizeArchive(topPointer, archiveInfo);
    return this.sink.toBlob("application/octet-stream");
  }
  finishBytes(topPointer, archiveInfo) {
    this.finalizeArchive(topPointer, archiveInfo);
    return this.sink.toUint8Array();
  }
};
function buildGeomParamMeta(scope, pod, extent = 1) {
  const podName = pod === POD_INT32 ? "int32_t" : "float32_t";
  const interp = extent > 1 ? "interpretation=vector;" : "";
  return `arrayExtent=1;geoScope=${scope};${interp}isGeomParam=true;podExtent=${extent};podName=${podName}`;
}
function adaptUnifiedCurveSetForAlembic(set, coordinateSpace) {
  if (coordinateSpace === "ue5MetaHumanCentimeters") {
    return {
      cv: set.cv,
      xyz: set.ue5PositionsCm,
      groups: set.groups,
      ids: set.ids,
      guideFlags: set.guideFlags,
      uv: set.uv,
      width: set.widthCm,
      rgb: set.rgb
    };
  }
  const nVerts = set.curveCount * set.pointsPerStrand;
  const xyz = new Float32Array(nVerts * 3);
  const width = new Float32Array(nVerts);
  const isBlenderMeters = coordinateSpace === "blenderZUpMeters";
  for (let v = 0; v < nVerts; v++) {
    const [px, py, pz] = readCurveSetPointForSpace(
      set,
      v,
      coordinateSpace,
      true
    );
    xyz[v * 3] = px;
    xyz[v * 3 + 1] = py;
    xyz[v * 3 + 2] = pz;
    width[v] = isBlenderMeters ? set.widthCm[v] * 0.01 : set.previewWidth[v];
  }
  return {
    cv: set.cv,
    xyz,
    groups: set.groups,
    ids: set.ids,
    guideFlags: set.guideFlags,
    uv: set.uv,
    width,
    rgb: set.rgb
  };
}
function writeAlembicCurveObject(w, name, data) {
  const geomParam = (propName, values, scope, pod = POD_F32, extent = 1) => w.leaf(
    propName,
    pod,
    extent,
    asBytes(values),
    true,
    buildGeomParamMeta(scope, pod, extent)
  );
  const groomWidthProp = geomParam("groom_width", data.width, "vtx", POD_F32, 1);
  const arbGeomParams = w.compound(".arbGeomParams", [
    geomParam("groom_guide", data.guideFlags, "uni", POD_INT32, 1),
    geomParam("groom_group_id", data.groups, "uni", POD_INT32, 1),
    geomParam("groom_id", data.ids, "uni", POD_INT32, 1),
    geomParam("groom_root_uv", data.uv, "uni", POD_F32, 2),
    groomWidthProp,
    geomParam("groom_color", data.rgb, "vtx", POD_F32, 3)
  ]);
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < data.xyz.length; i += 3) {
    const x = data.xyz[i];
    const y = data.xyz[i + 1];
    const z = data.xyz[i + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }
  if (!Number.isFinite(minX)) {
    minX = minY = minZ = 0;
    maxX = maxY = maxZ = 0;
  }
  const selfBounds = new Float64Array([minX, minY, minZ, maxX, maxY, maxZ]);
  const standardWidthAlias = {
    ...groomWidthProp,
    name: "width"
  };
  const geomSchema = w.compound(
    ".geom",
    [
      w.leaf(
        ".selfBnds",
        POD_F64,
        6,
        asBytes(selfBounds),
        false,
        "interpretation=box"
      ),
      w.leaf(
        "P",
        POD_F32,
        3,
        asBytes(data.xyz),
        true,
        "geoScope=vtx;interpretation=point"
      ),
      w.leaf("nVertices", POD_INT32, 1, asBytes(data.cv), true),
      w.leaf("curveBasisAndType", POD_UINT8, 4, new Uint8Array([1, 0, 0, 0])),
      standardWidthAlias,
      arbGeomParams
    ],
    CURVE_SCHEMA
  );
  return w.object(
    name,
    `${CURVE_SCHEMA};schemaObjTitle=AbcGeom_Curve_v2:.geom`,
    w.compound("", [geomSchema])
  );
}
function collectRenderAndGuideStrands(cloud, allowedSet = null) {
  return selectUnifiedRenderAndGuideIndices(cloud, allowedSet);
}
function computeGroomExportBoundsInUE5Cm(cloud, volume, allowedGroups, exportTransform, targetHead, targetImportFrame, referenceAnchors, sourceMeshFrame) {
  try {
    const payload = buildUnifiedGroomExportPayload(cloud, {
      volume,
      targetHead,
      referenceAnchors,
      targetImportFrame,
      sourceMeshFrame,
      allowedGroups,
      exportTransform
    });
    return payload.boundsUE5Cm;
  } catch {
    return null;
  }
}
function computeGroomPhysicalExportMetrics(cloud, options = {}) {
  try {
    return buildUnifiedGroomExportPayload(cloud, options).metrics;
  } catch {
    return null;
  }
}
function serializeStrandCloudToAlembicBlob(cloud, options = {}) {
  const bytes = serializeStrandCloudToAlembicBytes(cloud, options);
  return new Blob([bytes], { type: "application/octet-stream" });
}
function serializeStrandCloudToAlembicBytes(cloud, options = {}) {
  const coordinateSpace = options.coordinateSpace ?? "ue5MetaHumanCentimeters";
  const baseStrandWidth = options.baseStrandWidth ?? 0.0165;
  const facialStrandWidth = options.facialStrandWidth ?? 42e-4;
  const tipTaperPower = options.tipTaperPower ?? 0.68;
  const guidesOnly = options.guidesOnly ?? false;
  const sourceName = options.sourceName ?? "Mesh2Hair";
  const cleanTransform = sanitizeGroomExportTransform(options.exportTransform);
  const unified = buildUnifiedGroomExportPayload(cloud, {
    volume: options.volume,
    targetHead: options.targetHead,
    referenceAnchors: options.referenceAnchors,
    targetImportFrame: options.targetImportFrame,
    sourceMeshFrame: options.targetHead ? null : options.sourceMeshFrame,
    allowedGroups: options.allowedGroups,
    exportTransform: cleanTransform,
    baseStrandWidth,
    facialStrandWidth,
    physicalFiberDiameterMm: options.physicalFiberDiameterMm,
    tipTaperPower
  });
  const w = new OgawaArchiveWriter();
  const children = [];
  const guidesPayload = adaptUnifiedCurveSetForAlembic(
    unified.guides,
    coordinateSpace
  );
  children.push(writeAlembicCurveObject(w, "Guides", guidesPayload));
  if (!guidesOnly) {
    const renderPayload = adaptUnifiedCurveSetForAlembic(
      unified.renderStrands,
      coordinateSpace
    );
    children.push(writeAlembicCurveObject(w, "RenderStrands", renderPayload));
  }
  const userProps = w.compound(".userProperties", [
    w.leaf("groom_version_major", POD_INT16, 1, i16LE(1)),
    w.leaf("groom_version_minor", POD_INT16, 1, i16LE(5))
  ]);
  const identityMat = new Float64Array(16);
  identityMat[0] = 1;
  identityMat[5] = 1;
  identityMat[10] = 1;
  identityMat[15] = 1;
  const xformSchema = w.compound(
    ".xform",
    [
      w.leaf(".inherits", POD_BOOL, 1, new Uint8Array([1])),
      w.leaf(".ops", POD_UINT8, 1, new Uint8Array([48])),
      w.leaf(".vals", POD_F64, 16, asBytes(identityMat)),
      userProps
    ],
    XFORM_SCHEMA
  );
  const groomRoot = w.object(
    "Groom",
    `${XFORM_SCHEMA};schemaObjTitle=AbcGeom_Xform_v3:.xform`,
    w.compound("", [xformSchema]),
    children
  );
  const topObj = w.object("", "", w.compound("", []), [groomRoot]);
  const spaceDesc = coordinateSpace === "ue5MetaHumanCentimeters" ? "UE5 Groom (cm, +X forward, +Z up)" : coordinateSpace === "blenderZUpMeters" ? "Blender Groom (m)" : "Normalized Y-Up";
  const targetDesc = options.targetHead ? ` [TargetGLB=${options.targetHead.name}, frame=${unified.targetImportFrame}]` : unified.unfittedFrame === "sourceMesh" ? ` [SourceMeshFrame=glTF meters, frame=${unified.targetImportFrame}]` : " [Unfitted=approximate MetaHuman scale]";
  const xfDesc = isIdentityGroomExportTransform(cleanTransform) ? "" : ` [UE5 scale=${cleanTransform.scale.toFixed(3)}, offsetCm=(${cleanTransform.offsetXCm.toFixed(2)},${cleanTransform.offsetYCm.toFixed(2)},${cleanTransform.offsetZCm.toFixed(2)})]`;
  return w.finishBytes(
    topObj.pointer,
    `_ai_Application=Mesh2Hair Studio;_ai_Description=${sourceName} ${spaceDesc}${targetDesc}${xfDesc}`
  );
}

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/zipBundler.ts
var CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 3988292384 ^ c >>> 1 : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();
function computeCrc32(bytes) {
  let crc = 4294967295;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 255] ^ crc >>> 8;
  }
  return (crc ^ 4294967295) >>> 0;
}
function sanitizeZipEntryFilename(rawName) {
  const normalized = rawName.replace(/\\/g, "/").split("/").map((part) => part.trim()).filter((part) => part.length > 0 && part !== "." && part !== "..").join("/");
  return normalized || "file.bin";
}
function encodeDosDateTime(date) {
  const year = Math.min(2107, Math.max(1980, date.getFullYear()));
  const month = Math.min(12, Math.max(1, date.getMonth() + 1));
  const day = Math.min(31, Math.max(1, date.getDate()));
  const hours = Math.min(23, Math.max(0, date.getHours()));
  const minutes = Math.min(59, Math.max(0, date.getMinutes()));
  const seconds = Math.min(29, Math.max(0, Math.floor(date.getSeconds() / 2)));
  const dosTime = (hours & 31) << 11 | (minutes & 63) << 5 | seconds & 31;
  const dosDate = (year - 1980 & 127) << 9 | (month & 15) << 5 | day & 31;
  return { dosTime, dosDate };
}
function buildZipArchive(inputs) {
  const encoder = new TextEncoder();
  const prepared = inputs.map((item) => {
    const cleanName = sanitizeZipEntryFilename(item.filename);
    const nameBytes = encoder.encode(cleanName);
    const dataBytes = typeof item.content === "string" ? encoder.encode(item.content) : item.content;
    const crc = computeCrc32(dataBytes);
    const { dosTime, dosDate } = encodeDosDateTime(item.modifiedAt ?? /* @__PURE__ */ new Date());
    return {
      cleanName,
      nameBytes,
      dataBytes,
      crc,
      dosTime,
      dosDate,
      localHeaderOffset: 0
    };
  });
  let localTotalBytes = 0;
  let centralTotalBytes = 0;
  for (let i = 0; i < prepared.length; i++) {
    const entry = prepared[i];
    entry.localHeaderOffset = localTotalBytes;
    localTotalBytes += 30 + entry.nameBytes.length + entry.dataBytes.length;
    centralTotalBytes += 46 + entry.nameBytes.length;
  }
  const totalBytes = localTotalBytes + centralTotalBytes + 22;
  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);
  const utf8Flag = 2048;
  const versionNeeded = 20;
  const versionMadeBy = 20;
  let cursor = 0;
  for (let i = 0; i < prepared.length; i++) {
    const entry = prepared[i];
    const size = entry.dataBytes.length;
    view.setUint32(cursor, 67324752, true);
    view.setUint16(cursor + 4, versionNeeded, true);
    view.setUint16(cursor + 6, utf8Flag, true);
    view.setUint16(cursor + 8, 0, true);
    view.setUint16(cursor + 10, entry.dosTime, true);
    view.setUint16(cursor + 12, entry.dosDate, true);
    view.setUint32(cursor + 14, entry.crc, true);
    view.setUint32(cursor + 18, size, true);
    view.setUint32(cursor + 22, size, true);
    view.setUint16(cursor + 26, entry.nameBytes.length, true);
    view.setUint16(cursor + 28, 0, true);
    cursor += 30;
    out.set(entry.nameBytes, cursor);
    cursor += entry.nameBytes.length;
    out.set(entry.dataBytes, cursor);
    cursor += size;
  }
  const centralDirOffset = cursor;
  for (let i = 0; i < prepared.length; i++) {
    const entry = prepared[i];
    const size = entry.dataBytes.length;
    view.setUint32(cursor, 33639248, true);
    view.setUint16(cursor + 4, versionMadeBy, true);
    view.setUint16(cursor + 6, versionNeeded, true);
    view.setUint16(cursor + 8, utf8Flag, true);
    view.setUint16(cursor + 10, 0, true);
    view.setUint16(cursor + 12, entry.dosTime, true);
    view.setUint16(cursor + 14, entry.dosDate, true);
    view.setUint32(cursor + 16, entry.crc, true);
    view.setUint32(cursor + 20, size, true);
    view.setUint32(cursor + 24, size, true);
    view.setUint16(cursor + 28, entry.nameBytes.length, true);
    view.setUint16(cursor + 30, 0, true);
    view.setUint16(cursor + 32, 0, true);
    view.setUint16(cursor + 34, 0, true);
    view.setUint16(cursor + 36, 0, true);
    view.setUint32(cursor + 38, 0, true);
    view.setUint32(cursor + 42, entry.localHeaderOffset, true);
    cursor += 46;
    out.set(entry.nameBytes, cursor);
    cursor += entry.nameBytes.length;
  }
  const centralDirSize = cursor - centralDirOffset;
  view.setUint32(cursor, 101010256, true);
  view.setUint16(cursor + 4, 0, true);
  view.setUint16(cursor + 6, 0, true);
  view.setUint16(cursor + 8, prepared.length, true);
  view.setUint16(cursor + 10, prepared.length, true);
  view.setUint32(cursor + 12, centralDirSize, true);
  view.setUint32(cursor + 16, centralDirOffset, true);
  view.setUint16(cursor + 20, 0, true);
  return out;
}

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/hairCardsExporter.ts
import * as THREE4 from "three";
var DEFAULT_HAIR_CARDS_EXPORT_CONFIG = {
  targetCardCount: 180,
  atlasSize: 1024,
  lengthSegments: 14,
  crossSegments: 2,
  alphaCutoff: 0.38,
  widthScale: 1
};
function sanitizeHairCardsExportConfig(raw) {
  if (!raw) {
    return { ...DEFAULT_HAIR_CARDS_EXPORT_CONFIG };
  }
  const targetCardCount = Number.isFinite(raw.targetCardCount) ? Math.max(16, Math.min(1200, Math.round(raw.targetCardCount))) : DEFAULT_HAIR_CARDS_EXPORT_CONFIG.targetCardCount;
  const atlasSize = raw.atlasSize === 512 || raw.atlasSize === 1024 || raw.atlasSize === 2048 ? raw.atlasSize : DEFAULT_HAIR_CARDS_EXPORT_CONFIG.atlasSize;
  const lengthSegments = Number.isFinite(raw.lengthSegments) ? Math.max(4, Math.min(24, Math.round(raw.lengthSegments))) : DEFAULT_HAIR_CARDS_EXPORT_CONFIG.lengthSegments;
  const crossSegments = raw.crossSegments === 1 || raw.crossSegments === 2 ? raw.crossSegments : DEFAULT_HAIR_CARDS_EXPORT_CONFIG.crossSegments;
  const alphaCutoff = Number.isFinite(raw.alphaCutoff) ? Math.max(0.05, Math.min(0.9, Number(raw.alphaCutoff))) : DEFAULT_HAIR_CARDS_EXPORT_CONFIG.alphaCutoff;
  const widthScale = Number.isFinite(raw.widthScale) ? Math.max(0.35, Math.min(2.5, Number(raw.widthScale))) : DEFAULT_HAIR_CARDS_EXPORT_CONFIG.widthScale;
  return {
    targetCardCount,
    atlasSize,
    lengthSegments,
    crossSegments,
    alphaCutoff,
    widthScale
  };
}
var PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
var CRC32_TABLE2 = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 3988292384 ^ c >>> 1 : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();
function crc32Bytes(parts) {
  let c = 4294967295;
  for (let p = 0; p < parts.length; p++) {
    const buf = parts[p];
    for (let i = 0; i < buf.length; i++) {
      c = CRC32_TABLE2[(c ^ buf[i]) & 255] ^ c >>> 8;
    }
  }
  return (c ^ 4294967295) >>> 0;
}
function adler32Bytes(data) {
  let a = 1;
  let b = 0;
  const MOD = 65521;
  let i = 0;
  const len = data.length;
  while (i < len) {
    const end = Math.min(len, i + 5550);
    for (; i < end; i++) {
      a += data[i];
      b += a;
    }
    a %= MOD;
    b %= MOD;
  }
  return (b << 16 | a) >>> 0;
}
var DEFLATE_LEN_BASE = new Uint16Array([
  3,
  4,
  5,
  6,
  7,
  8,
  9,
  10,
  11,
  13,
  15,
  17,
  19,
  23,
  27,
  31,
  35,
  43,
  51,
  59,
  67,
  83,
  99,
  115,
  131,
  163,
  195,
  227,
  258
]);
var DEFLATE_LEN_EXTRA = new Uint8Array([
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  1,
  1,
  1,
  1,
  2,
  2,
  2,
  2,
  3,
  3,
  3,
  3,
  4,
  4,
  4,
  4,
  5,
  5,
  5,
  5,
  0
]);
var DEFLATE_DIST_BASE = new Uint16Array([
  1,
  2,
  3,
  4,
  5,
  7,
  9,
  13,
  17,
  25,
  33,
  49,
  65,
  97,
  129,
  193,
  257,
  385,
  513,
  769,
  1025,
  1537,
  2049,
  3073,
  4097,
  6145,
  8193,
  12289,
  16385,
  24577
]);
var DEFLATE_DIST_EXTRA = new Uint8Array([
  0,
  0,
  0,
  0,
  1,
  1,
  2,
  2,
  3,
  3,
  4,
  4,
  5,
  5,
  6,
  6,
  7,
  7,
  8,
  8,
  9,
  9,
  10,
  10,
  11,
  11,
  12,
  12,
  13,
  13
]);
function reverseBits(val, bits) {
  let r = 0;
  for (let i = 0; i < bits; i++) {
    r = r << 1 | val >>> i & 1;
  }
  return r;
}
var FIXED_LIT_CODES = (() => {
  const codes = new Uint16Array(288);
  const lens = new Uint8Array(288);
  for (let s = 0; s <= 143; s++) {
    lens[s] = 8;
    codes[s] = reverseBits(48 + s, 8);
  }
  for (let s = 144; s <= 255; s++) {
    lens[s] = 9;
    codes[s] = reverseBits(400 + (s - 144), 9);
  }
  for (let s = 256; s <= 279; s++) {
    lens[s] = 7;
    codes[s] = reverseBits(s - 256, 7);
  }
  for (let s = 280; s <= 287; s++) {
    lens[s] = 8;
    codes[s] = reverseBits(192 + (s - 280), 8);
  }
  return { codes, lens };
})();
var FIXED_DIST_CODES = (() => {
  const codes = new Uint16Array(30);
  for (let d = 0; d < 30; d++) {
    codes[d] = reverseBits(d, 5);
  }
  return codes;
})();
function findLengthCode(length) {
  for (let i = DEFLATE_LEN_BASE.length - 1; i >= 0; i--) {
    if (length >= DEFLATE_LEN_BASE[i]) return i;
  }
  return 0;
}
function findDistanceCode(dist) {
  for (let i = DEFLATE_DIST_BASE.length - 1; i >= 0; i--) {
    if (dist >= DEFLATE_DIST_BASE[i]) return i;
  }
  return 0;
}
function zlibCompressFixedHuffman(input) {
  const n = input.length;
  let cap = Math.max(256, (n >> 1) + 128);
  let out = new Uint8Array(cap);
  out[0] = 120;
  out[1] = 1;
  let bytePos = 2;
  let bitBuf = 0;
  let bitCount = 0;
  const ensure = (extraBytes) => {
    if (bytePos + extraBytes + 8 <= cap) return;
    while (bytePos + extraBytes + 8 > cap) cap *= 2;
    const next = new Uint8Array(cap);
    next.set(out.subarray(0, bytePos));
    out = next;
  };
  const writeBits = (val, bits) => {
    bitBuf |= val << bitCount;
    bitCount += bits;
    while (bitCount >= 8) {
      if (bytePos + 4 > cap) ensure(64);
      out[bytePos++] = bitBuf & 255;
      bitBuf >>>= 8;
      bitCount -= 8;
    }
  };
  writeBits(3, 3);
  const HASH_SIZE = 1 << 14;
  const HASH_MASK2 = HASH_SIZE - 1;
  const head = new Int32Array(HASH_SIZE).fill(-1);
  const prev = new Int32Array(32768).fill(-1);
  const hash3 = (p) => (input[p] << 10 ^ input[p + 1] << 5 ^ input[p + 2]) * 2654435761 >>> 18 & HASH_MASK2;
  let pos = 0;
  while (pos < n) {
    let bestLen = 0;
    let bestDist = 0;
    if (pos + 2 < n) {
      const h = hash3(pos);
      let cand = head[h];
      prev[pos & 32767] = cand;
      head[h] = pos;
      let chainSteps = 0;
      const maxMatch = Math.min(258, n - pos);
      while (cand >= 0 && pos - cand <= 32768 && chainSteps < 20) {
        chainSteps++;
        if (input[cand + bestLen] === input[pos + bestLen] && input[cand] === input[pos]) {
          let l = 1;
          while (l < maxMatch && input[cand + l] === input[pos + l]) {
            l++;
          }
          if (l > bestLen) {
            bestLen = l;
            bestDist = pos - cand;
            if (bestLen >= 128) break;
          }
        }
        const nextCand = prev[cand & 32767];
        if (nextCand >= cand) break;
        cand = nextCand;
      }
    }
    if (bestLen >= 3) {
      const lIdx = findLengthCode(bestLen);
      const lSym = 257 + lIdx;
      writeBits(FIXED_LIT_CODES.codes[lSym], FIXED_LIT_CODES.lens[lSym]);
      const lExtra = DEFLATE_LEN_EXTRA[lIdx];
      if (lExtra > 0) {
        writeBits(bestLen - DEFLATE_LEN_BASE[lIdx], lExtra);
      }
      const dIdx = findDistanceCode(bestDist);
      writeBits(FIXED_DIST_CODES[dIdx], 5);
      const dExtra = DEFLATE_DIST_EXTRA[dIdx];
      if (dExtra > 0) {
        writeBits(bestDist - DEFLATE_DIST_BASE[dIdx], dExtra);
      }
      const stepEnd = Math.min(n - 2, pos + bestLen);
      for (let s = pos + 1; s < stepEnd; s++) {
        const hs = hash3(s);
        prev[s & 32767] = head[hs];
        head[hs] = s;
      }
      pos += bestLen;
    } else {
      const lit = input[pos];
      writeBits(FIXED_LIT_CODES.codes[lit], FIXED_LIT_CODES.lens[lit]);
      pos++;
    }
  }
  writeBits(FIXED_LIT_CODES.codes[256], FIXED_LIT_CODES.lens[256]);
  if (bitCount > 0) {
    ensure(2);
    out[bytePos++] = bitBuf & 255;
    bitBuf = 0;
    bitCount = 0;
  }
  ensure(4);
  const adler = adler32Bytes(input);
  out[bytePos++] = adler >>> 24 & 255;
  out[bytePos++] = adler >>> 16 & 255;
  out[bytePos++] = adler >>> 8 & 255;
  out[bytePos++] = adler & 255;
  return out.slice(0, bytePos);
}
function buildHuffmanDecodeTable(codeLengths) {
  let maxBits = 1;
  for (let i = 0; i < codeLengths.length; i++) {
    if (codeLengths[i] > maxBits) maxBits = codeLengths[i];
  }
  const blCount = new Uint16Array(maxBits + 1);
  for (let i = 0; i < codeLengths.length; i++) {
    const l = codeLengths[i];
    if (l > 0) blCount[l]++;
  }
  const nextCode = new Uint16Array(maxBits + 1);
  let code = 0;
  for (let bits = 1; bits <= maxBits; bits++) {
    code = code + blCount[bits - 1] << 1;
    nextCode[bits] = code;
  }
  const size = 1 << maxBits;
  const table = new Uint32Array(size);
  for (let sym = 0; sym < codeLengths.length; sym++) {
    const len = codeLengths[sym];
    if (len === 0) continue;
    const hCode = nextCode[len]++;
    const rev = reverseBits(hCode, len);
    const entry = len << 16 | sym;
    const step = 1 << len;
    for (let idx = rev; idx < size; idx += step) {
      table[idx] = entry;
    }
  }
  return { maxBits, table };
}
var FIXED_LIT_DECODE_TABLE = buildHuffmanDecodeTable(FIXED_LIT_CODES.lens);
var FIXED_DIST_DECODE_TABLE = (() => {
  const lens = new Uint8Array(32).fill(5);
  return buildHuffmanDecodeTable(lens);
})();
function makePngChunk(typeAscii, data) {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = typeAscii.charCodeAt(i);
  }
  chunk.set(data, 8);
  const crc = crc32Bytes([chunk.subarray(4, 8 + data.length)]);
  view.setUint32(8 + data.length, crc, false);
  return chunk;
}
function encodeRgbaToPng(rgba, width, height) {
  if (rgba.length !== width * height * 4) {
    throw new Error(
      `encodeRgbaToPng expected ${width * height * 4} bytes, got ${rgba.length}.`
    );
  }
  const rowBytes = width * 4;
  const rawScanlines = new Uint8Array((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    const srcOff = y * rowBytes;
    const dstOff = y * (rowBytes + 1);
    rawScanlines[dstOff] = 1;
    for (let i = 0; i < rowBytes; i++) {
      const left = i >= 4 ? rgba[srcOff + i - 4] : 0;
      rawScanlines[dstOff + 1 + i] = rgba[srcOff + i] - left & 255;
    }
  }
  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const compressedIdat = zlibCompressFixedHuffman(rawScanlines);
  const ihdrChunk = makePngChunk("IHDR", ihdr);
  const idatChunk = makePngChunk("IDAT", compressedIdat);
  const iendChunk = makePngChunk("IEND", new Uint8Array(0));
  const png = new Uint8Array(
    PNG_SIGNATURE.length + ihdrChunk.length + idatChunk.length + iendChunk.length
  );
  let offset = 0;
  png.set(PNG_SIGNATURE, offset);
  offset += PNG_SIGNATURE.length;
  png.set(ihdrChunk, offset);
  offset += ihdrChunk.length;
  png.set(idatChunk, offset);
  offset += idatChunk.length;
  png.set(iendChunk, offset);
  return png;
}
function clamp2(v, min, max) {
  return v < min ? min : v > max ? max : v;
}
function smoothstep2(e0, e1, x) {
  const t = clamp2((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function linearToSrgbByte(linearVal) {
  const c = clamp2(linearVal, 0, 1);
  const srgb = c <= 31308e-7 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.round(clamp2(srgb, 0, 1) * 255);
}
function resolveGltfExportStrands(cloud, payload, sourceMeshFrame) {
  const set = payload.renderStrands;
  const nCurves = set.curveCount;
  const P = set.pointsPerStrand;
  let placementMode;
  let gltfUnitsPerCm;
  let previewScale = 1;
  let previewOffset = [0, 0, 0];
  if (payload.fittedTarget) {
    placementMode = "fittedTarget";
    gltfUnitsPerCm = payload.fittedTarget.cmToNative;
    previewScale = 1;
    previewOffset = [0, 0, 0];
  } else if (payload.unfittedFrame === "sourceMesh" && sourceMeshFrame) {
    placementMode = "sourceMesh";
    gltfUnitsPerCm = 0.01;
    previewScale = sourceMeshFrame.normalizationScale;
    const [ox, oy, oz] = sourceMeshFrame.normalizationOffset;
    previewOffset = [ox * previewScale, oy * previewScale, oz * previewScale];
  } else {
    placementMode = "metaHumanApprox";
    gltfUnitsPerCm = 0.01;
  }
  const allExportPos = new Float32Array(nCurves * P * 3);
  let sumRx = 0;
  let sumRy = 0;
  let sumRz = 0;
  if (placementMode === "fittedTarget") {
    allExportPos.set(set.previewPositions);
  } else if (placementMode === "sourceMesh" && sourceMeshFrame) {
    const invNorm = 1 / Math.max(1e-6, sourceMeshFrame.normalizationScale);
    const [ox, oy, oz] = sourceMeshFrame.normalizationOffset;
    for (let i = 0; i < nCurves * P; i++) {
      const i3 = i * 3;
      allExportPos[i3] = set.previewPositions[i3] * invNorm - ox;
      allExportPos[i3 + 1] = set.previewPositions[i3 + 1] * invNorm - oy;
      allExportPos[i3 + 2] = set.previewPositions[i3 + 2] * invNorm - oz;
    }
  } else {
    for (let i = 0; i < nCurves * P; i++) {
      const i3 = i * 3;
      const ueX = set.ue5PositionsCm[i3];
      const ueY = set.ue5PositionsCm[i3 + 1];
      const ueZ = set.ue5PositionsCm[i3 + 2];
      allExportPos[i3] = -ueY * 0.01;
      allExportPos[i3 + 1] = ueZ * 0.01;
      allExportPos[i3 + 2] = ueX * 0.01;
    }
    const totalPts = nCurves * P;
    let meanGx = 0;
    let meanGy = 0;
    let meanGz = 0;
    let meanPx = 0;
    let meanPy = 0;
    let meanPz = 0;
    for (let i = 0; i < totalPts; i++) {
      const i3 = i * 3;
      meanGx += allExportPos[i3];
      meanGy += allExportPos[i3 + 1];
      meanGz += allExportPos[i3 + 2];
      meanPx += set.previewPositions[i3];
      meanPy += set.previewPositions[i3 + 1];
      meanPz += set.previewPositions[i3 + 2];
    }
    const invN = 1 / Math.max(1, totalPts);
    meanGx *= invN;
    meanGy *= invN;
    meanGz *= invN;
    meanPx *= invN;
    meanPy *= invN;
    meanPz *= invN;
    let num = 0;
    let den = 0;
    for (let i = 0; i < totalPts; i++) {
      const i3 = i * 3;
      const dgx = allExportPos[i3] - meanGx;
      const dgy = allExportPos[i3 + 1] - meanGy;
      const dgz = allExportPos[i3 + 2] - meanGz;
      const dpx = set.previewPositions[i3] - meanPx;
      const dpy = set.previewPositions[i3 + 1] - meanPy;
      const dpz = set.previewPositions[i3 + 2] - meanPz;
      num += dgx * dpx + dgy * dpy + dgz * dpz;
      den += dgx * dgx + dgy * dgy + dgz * dgz;
    }
    previewScale = den > 1e-10 ? num / den : 1;
    previewOffset = [
      meanPx - meanGx * previewScale,
      meanPy - meanGy * previewScale,
      meanPz - meanGz * previewScale
    ];
  }
  for (let c = 0; c < nCurves; c++) {
    const r3 = c * P * 3;
    sumRx += allExportPos[r3];
    sumRy += allExportPos[r3 + 1];
    sumRz += allExportPos[r3 + 2];
  }
  const invCurves = 1 / Math.max(1, nCurves);
  const headCenterGltf = [
    sumRx * invCurves,
    sumRy * invCurves - 4.5 * gltfUnitsPerCm,
    sumRz * invCurves
  ];
  const midP = Math.min(P - 1, Math.max(1, Math.floor(P * 0.45)));
  const strands = new Array(nCurves);
  for (let c = 0; c < nCurves; c++) {
    const srcIdx = set.sourceStrandIndices[c];
    const gid = set.groups[c];
    const cVertBase = c * P;
    const cBase3 = cVertBase * 3;
    const pts = allExportPos.slice(cBase3, cBase3 + P * 3);
    const rgb = set.rgb.slice(cBase3, cBase3 + P * 3);
    const radii = new Float32Array(P);
    const cavity = new Float32Array(P);
    const metaOff = srcIdx * P * 3;
    let arcLen = 0;
    let sumCr = 0;
    let sumCg = 0;
    let sumCb = 0;
    for (let p = 0; p < P; p++) {
      radii[p] = 0.5 * set.widthCm[cVertBase + p] * gltfUnitsPerCm;
      const mIdx = metaOff + p * 3 + 2;
      cavity[p] = mIdx >= 0 && mIdx < cloud.pointMeta.length ? clamp2(cloud.pointMeta[mIdx], 0, 1) : 0;
      const p3 = p * 3;
      const crRaw = rgb[p3];
      let cgRaw = rgb[p3 + 1];
      const cbRaw = rgb[p3 + 2];
      const maxNatG = Math.max(cbRaw * 0.96, crRaw * 0.56 + cbRaw * 0.46);
      if (cgRaw > maxNatG) {
        const preL = 0.34 * crRaw + 0.48 * cgRaw + 0.18 * cbRaw;
        cgRaw = maxNatG * 0.84 + cgRaw * 0.16;
        const postL = Math.max(
          1e-5,
          0.34 * crRaw + 0.48 * cgRaw + 0.18 * cbRaw
        );
        const lGain = clamp2(preL / postL, 0.86, 1.12);
        rgb[p3] = crRaw * lGain;
        rgb[p3 + 1] = cgRaw * lGain;
        rgb[p3 + 2] = cbRaw * lGain;
      }
      sumCr += rgb[p3];
      sumCg += rgb[p3 + 1];
      sumCb += rgb[p3 + 2];
      if (p > 0) {
        arcLen += Math.hypot(
          pts[p3] - pts[p3 - 3],
          pts[p3 + 1] - pts[p3 - 2],
          pts[p3 + 2] - pts[p3 - 1]
        );
      }
    }
    const arcLengthCm = arcLen / Math.max(1e-6, gltfUnitsPerCm);
    const isShortTier = gid !== 0 || arcLengthCm < 2.2;
    const clumpMeta = metaOff + 1 < cloud.pointMeta.length ? cloud.pointMeta[metaOff + 1] : 0;
    const clumpKey = Math.round(clamp2(clumpMeta, 0, 1) * 2048);
    const p1 = Math.min(P - 1, 2);
    let rtx = pts[p1 * 3] - pts[0];
    let rty = pts[p1 * 3 + 1] - pts[1];
    let rtz = pts[p1 * 3 + 2] - pts[2];
    const rtl = Math.hypot(rtx, rty, rtz) || 1;
    rtx /= rtl;
    rty /= rtl;
    rtz /= rtl;
    const mPrev = Math.max(0, midP - 1);
    const mNext = Math.min(P - 1, midP + 1);
    let mtx = pts[mNext * 3] - pts[mPrev * 3];
    let mty = pts[mNext * 3 + 1] - pts[mPrev * 3 + 1];
    let mtz = pts[mNext * 3 + 2] - pts[mPrev * 3 + 2];
    const mtl = Math.hypot(mtx, mty, mtz) || 1;
    mtx /= mtl;
    mty /= mtl;
    mtz /= mtl;
    let pnx = metaOff + 2 < cloud.proxyNormals.length ? cloud.proxyNormals[metaOff] : 0;
    let pny = metaOff + 2 < cloud.proxyNormals.length ? cloud.proxyNormals[metaOff + 1] : 1;
    let pnz = metaOff + 2 < cloud.proxyNormals.length ? cloud.proxyNormals[metaOff + 2] : 0;
    const radX = pts[0] - headCenterGltf[0];
    const radY = pts[1] - headCenterGltf[1];
    const radZ = pts[2] - headCenterGltf[2];
    const radL = Math.hypot(radX, radY, radZ) || 1;
    const rxN = radX / radL;
    const ryN = radY / radL;
    const rzN = radZ / radL;
    if (pnx * rxN + pny * ryN + pnz * rzN < -0.15) {
      pnx = rxN;
      pny = ryN;
      pnz = rzN;
    } else {
      pnx = pnx * 0.65 + rxN * 0.35;
      pny = pny * 0.65 + ryN * 0.35;
      pnz = pnz * 0.65 + rzN * 0.35;
    }
    const nDotT = pnx * mtx + pny * mty + pnz * mtz;
    pnx -= mtx * nDotT;
    pny -= mty * nDotT;
    pnz -= mtz * nDotT;
    let nl = Math.hypot(pnx, pny, pnz);
    if (nl < 1e-5) {
      pnx = rxN;
      pny = ryN;
      pnz = rzN;
      nl = Math.hypot(pnx, pny, pnz) || 1;
    }
    pnx /= nl;
    pny /= nl;
    pnz /= nl;
    const invP = 1 / Math.max(1, P);
    strands[c] = {
      exportCurveIndex: c,
      sourceStrandIndex: srcIdx,
      groupId: gid,
      clumpKey,
      isShortTier,
      arcLength: arcLen,
      arcLengthCm,
      rootRadiusGltf: radii[0],
      pts,
      rgb,
      radii,
      cavity,
      rootPos: [pts[0], pts[1], pts[2]],
      midPos: [pts[midP * 3], pts[midP * 3 + 1], pts[midP * 3 + 2]],
      tipPos: [pts[(P - 1) * 3], pts[(P - 1) * 3 + 1], pts[(P - 1) * 3 + 2]],
      rootTan: [rtx, rty, rtz],
      midTan: [mtx, mty, mtz],
      outNormal: [pnx, pny, pnz],
      meanColor: [sumCr * invP, sumCg * invP, sumCb * invP]
    };
  }
  return {
    placementMode,
    gltfUnitsPerCm,
    previewTransform: {
      scale: previewScale,
      position: previewOffset
    },
    headCenterGltf,
    strands
  };
}
function strandLockFlowDistance(a, b, invRootScale, invMidScale, invTipScale) {
  const dr = Math.hypot(
    a.rootPos[0] - b.rootPos[0],
    a.rootPos[1] - b.rootPos[1],
    a.rootPos[2] - b.rootPos[2]
  );
  const dm = Math.hypot(
    a.midPos[0] - b.midPos[0],
    a.midPos[1] - b.midPos[1],
    a.midPos[2] - b.midPos[2]
  );
  const dt = Math.hypot(
    a.tipPos[0] - b.tipPos[0],
    a.tipPos[1] - b.tipPos[1],
    a.tipPos[2] - b.tipPos[2]
  );
  const dotRootT = a.rootTan[0] * b.rootTan[0] + a.rootTan[1] * b.rootTan[1] + a.rootTan[2] * b.rootTan[2];
  const dotMidT = a.midTan[0] * b.midTan[0] + a.midTan[1] * b.midTan[1] + a.midTan[2] * b.midTan[2];
  const dotN = a.outNormal[0] * b.outNormal[0] + a.outNormal[1] * b.outNormal[1] + a.outNormal[2] * b.outNormal[2];
  const lenDiff = Math.abs(a.arcLength - b.arcLength) / Math.max(1e-5, Math.max(a.arcLength, b.arcLength));
  const clumpPenalty = a.clumpKey === b.clumpKey ? 0 : 2.35;
  return 1.15 * dr * invRootScale + 1.45 * dm * invMidScale + 0.95 * dt * invTipScale + 1.75 * (1 - dotRootT) + 2.15 * (1 - dotMidT) + 1.95 * Math.max(0, 0.8 - dotN) + 0.95 * lenDiff + clumpPenalty;
}
function clusterExportStrandsByLockAndFlow(strands, targetCardCount, gltfUnitsPerCm) {
  if (strands.length === 0) return [];
  const bucketMap = /* @__PURE__ */ new Map();
  for (let i = 0; i < strands.length; i++) {
    const st = strands[i];
    const key = `${st.groupId}:${st.isShortTier ? 1 : 0}`;
    let arr = bucketMap.get(key);
    if (!arr) {
      arr = [];
      bucketMap.set(key, arr);
    }
    arr.push(st);
  }
  const buckets = Array.from(bucketMap.entries()).map(([, list]) => {
    let totalLenCm = 0;
    for (let i = 0; i < list.length; i++) totalLenCm += list[i].arcLengthCm;
    const weight = Math.sqrt(list.length * Math.max(0.5, totalLenCm));
    return { list, weight, quota: 1 };
  });
  let weightSum = 0;
  for (const b of buckets) weightSum += b.weight;
  const preSplitTarget = Math.min(
    strands.length,
    Math.max(buckets.length, Math.round(targetCardCount * 0.72))
  );
  let assigned = 0;
  for (const b of buckets) {
    const q = Math.min(
      b.list.length,
      Math.max(
        1,
        Math.round(b.weight / Math.max(1e-6, weightSum) * preSplitTarget)
      )
    );
    b.quota = q;
    assigned += q;
  }
  while (assigned > preSplitTarget) {
    let bestIdx = -1;
    let bestQ = 1;
    for (let i = 0; i < buckets.length; i++) {
      if (buckets[i].quota > bestQ) {
        bestQ = buckets[i].quota;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) break;
    buckets[bestIdx].quota--;
    assigned--;
  }
  const rawClusters = [];
  const invRootScale = 1 / Math.max(1e-5, 1.65 * gltfUnitsPerCm);
  const invMidScale = 1 / Math.max(1e-5, 2.05 * gltfUnitsPerCm);
  const invTipScale = 1 / Math.max(1e-5, 3.1 * gltfUnitsPerCm);
  for (const bucket of buckets) {
    const list = bucket.list;
    const K = Math.min(list.length, Math.max(1, bucket.quota));
    if (K >= list.length) {
      for (const s of list) {
        rawClusters.push({
          groupId: s.groupId,
          isShortTier: s.isShortTier,
          clumpKey: s.clumpKey,
          members: [s]
        });
      }
      continue;
    }
    let firstSeed = 0;
    let bestLen = -1;
    for (let i = 0; i < list.length; i++) {
      if (list[i].arcLength > bestLen) {
        bestLen = list[i].arcLength;
        firstSeed = i;
      }
    }
    const medoidIndices = new Int32Array(K);
    medoidIndices[0] = firstSeed;
    const minDist = new Float32Array(list.length).fill(Infinity);
    const assign = new Int32Array(list.length);
    for (let k = 1; k < K; k++) {
      const prevMedoid = list[medoidIndices[k - 1]];
      let farthestIdx = 0;
      let farthestD = -1;
      for (let i = 0; i < list.length; i++) {
        const d = strandLockFlowDistance(
          list[i],
          prevMedoid,
          invRootScale,
          invMidScale,
          invTipScale
        );
        if (d < minDist[i]) {
          minDist[i] = d;
          assign[i] = k - 1;
        }
        if (minDist[i] > farthestD) {
          farthestD = minDist[i];
          farthestIdx = i;
        }
      }
      medoidIndices[k] = farthestIdx;
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < list.length; i++) {
        let bestK = 0;
        let bestD = Infinity;
        for (let k = 0; k < K; k++) {
          const d = strandLockFlowDistance(
            list[i],
            list[medoidIndices[k]],
            invRootScale,
            invMidScale,
            invTipScale
          );
          if (d < bestD) {
            bestD = d;
            bestK = k;
          }
        }
        assign[i] = bestK;
      }
      if (pass === 0) {
        const groupLists = Array.from({ length: K }, () => []);
        for (let i = 0; i < list.length; i++) {
          groupLists[assign[i]].push(i);
        }
        for (let k = 0; k < K; k++) {
          const g = groupLists[k];
          if (g.length <= 2) continue;
          let cx = 0;
          let cy = 0;
          let cz = 0;
          let tx = 0;
          let ty = 0;
          let tz = 0;
          for (let j = 0; j < g.length; j++) {
            const st = list[g[j]];
            cx += st.midPos[0];
            cy += st.midPos[1];
            cz += st.midPos[2];
            tx += st.midTan[0];
            ty += st.midTan[1];
            tz += st.midTan[2];
          }
          const invG = 1 / g.length;
          cx *= invG;
          cy *= invG;
          cz *= invG;
          const tl = Math.hypot(tx, ty, tz) || 1;
          tx /= tl;
          ty /= tl;
          tz /= tl;
          let bestMed = g[0];
          let bestScore = Infinity;
          for (let j = 0; j < g.length; j++) {
            const st = list[g[j]];
            const distMid = Math.hypot(
              st.midPos[0] - cx,
              st.midPos[1] - cy,
              st.midPos[2] - cz
            );
            const tDot = st.midTan[0] * tx + st.midTan[1] * ty + st.midTan[2] * tz;
            const sc = distMid * invMidScale + 1.5 * (1 - tDot);
            if (sc < bestScore) {
              bestScore = sc;
              bestMed = g[j];
            }
          }
          medoidIndices[k] = bestMed;
        }
      }
    }
    const grouped = Array.from(
      { length: K },
      () => []
    );
    for (let i = 0; i < list.length; i++) {
      grouped[assign[i]].push(list[i]);
    }
    for (let k = 0; k < K; k++) {
      if (grouped[k].length === 0) continue;
      rawClusters.push({
        groupId: grouped[k][0].groupId,
        isShortTier: grouped[k][0].isShortTier,
        clumpKey: grouped[k][0].clumpKey,
        members: grouped[k]
      });
    }
  }
  const finalClusters = [];
  const queue = rawClusters.slice();
  const maxWidthSplitBudget = Math.max(
    buckets.length + 6,
    Math.round(targetCardCount * 1.18)
  );
  queue.sort((a, b) => a.members.length - b.members.length);
  while (queue.length > 0) {
    const cl = queue.pop();
    const m = cl.members;
    if (m.length <= 1) {
      finalClusters.push(cl);
      continue;
    }
    let mx = 0;
    let my = 0;
    let mz = 0;
    let tx = 0;
    let ty = 0;
    let tz = 0;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    for (let i = 0; i < m.length; i++) {
      mx += m[i].midPos[0];
      my += m[i].midPos[1];
      mz += m[i].midPos[2];
      tx += m[i].midTan[0];
      ty += m[i].midTan[1];
      tz += m[i].midTan[2];
      nx += m[i].outNormal[0];
      ny += m[i].outNormal[1];
      nz += m[i].outNormal[2];
    }
    const invM = 1 / m.length;
    mx *= invM;
    my *= invM;
    mz *= invM;
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl;
    ty /= tl;
    tz /= tl;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;
    let bx = ty * nz - tz * ny;
    let by = tz * nx - tx * nz;
    let bz = tx * ny - ty * nx;
    const bl = Math.hypot(bx, by, bz);
    if (bl < 1e-5) {
      bx = 1;
      by = 0;
      bz = 0;
    } else {
      bx /= bl;
      by /= bl;
      bz /= bl;
    }
    let minTanDot = 1;
    let minNormDot = 1;
    const latVals = new Float32Array(m.length);
    for (let i = 0; i < m.length; i++) {
      const dx = m[i].midPos[0] - mx;
      const dy = m[i].midPos[1] - my;
      const dz = m[i].midPos[2] - mz;
      latVals[i] = dx * bx + dy * by + dz * bz;
      const tDot = m[i].midTan[0] * tx + m[i].midTan[1] * ty + m[i].midTan[2] * tz;
      const nDot = m[i].outNormal[0] * nx + m[i].outNormal[1] * ny + m[i].outNormal[2] * nz;
      if (tDot < minTanDot) minTanDot = tDot;
      if (nDot < minNormDot) minNormDot = nDot;
    }
    const sortedLat = Float32Array.from(latVals).sort();
    const loIdx = Math.floor((m.length - 1) * 0.08);
    const hiIdx = Math.ceil((m.length - 1) * 0.92);
    const coreSpan = sortedLat[hiIdx] - sortedLat[loIdx];
    let maxLatGap = 0;
    let maxGapSplitVal = sortedLat[m.length >>> 1];
    for (let i = 0; i < m.length - 1; i++) {
      const gap = sortedLat[i + 1] - sortedLat[i];
      if (gap > maxLatGap) {
        maxLatGap = gap;
        maxGapSplitVal = 0.5 * (sortedLat[i] + sortedLat[i + 1]);
      }
    }
    const maxCoreWidth = (cl.isShortTier ? 0.95 : 1.55) * gltfUnitsPerCm;
    const hardEmptyGapThresh = (cl.isShortTier ? 2.2 : 3.2) * gltfUnitsPerCm;
    const currentTotal = finalClusters.length + queue.length + 1;
    const mustSplitCrossHeadGap = maxLatGap > hardEmptyGapThresh;
    const shouldSplitSubLock = currentTotal < maxWidthSplitBudget && (coreSpan > maxCoreWidth || minTanDot < 0.1 || minNormDot < -0.35);
    if (!mustSplitCrossHeadGap && !shouldSplitSubLock) {
      finalClusters.push(cl);
      continue;
    }
    const left = [];
    const right = [];
    if (mustSplitCrossHeadGap) {
      for (let i = 0; i < m.length; i++) {
        if (latVals[i] <= maxGapSplitVal && left.length < m.length - 1) {
          left.push(m[i]);
        } else {
          right.push(m[i]);
        }
      }
    } else if (minNormDot < -0.25) {
      for (let i = 0; i < m.length; i++) {
        const nDot = m[i].outNormal[0] * nx + m[i].outNormal[1] * ny + m[i].outNormal[2] * nz;
        if (nDot >= 0) left.push(m[i]);
        else right.push(m[i]);
      }
    } else {
      const medianLat = sortedLat[m.length >>> 1];
      for (let i = 0; i < m.length; i++) {
        if (latVals[i] <= medianLat && left.length < m.length - 1) {
          left.push(m[i]);
        } else {
          right.push(m[i]);
        }
      }
    }
    if (left.length === 0 || right.length === 0) {
      const half = m.length >>> 1;
      finalClusters.push(
        { ...cl, members: m.slice(0, half) },
        { ...cl, members: m.slice(half) }
      );
    } else {
      queue.push(
        { ...cl, clumpKey: left[0].clumpKey, members: left },
        { ...cl, clumpKey: right[0].clumpKey, members: right }
      );
    }
  }
  finalClusters.sort((a, b) => {
    if (a.groupId !== b.groupId) return a.groupId - b.groupId;
    if (a.isShortTier !== b.isShortTier) return a.isShortTier ? 1 : -1;
    return b.members[0].rootPos[1] - a.members[0].rootPos[1];
  });
  return finalClusters;
}
function resampleCatmullRomAtParam(pts, P, vNorm, outPt, outOffset) {
  if (P <= 2) {
    const t4 = clamp2(vNorm, 0, 1);
    const inv = 1 - t4;
    outPt[outOffset] = pts[0] * inv + pts[(P - 1) * 3] * t4;
    outPt[outOffset + 1] = pts[1] * inv + pts[(P - 1) * 3 + 1] * t4;
    outPt[outOffset + 2] = pts[2] * inv + pts[(P - 1) * 3 + 2] * t4;
    return;
  }
  const f = clamp2(vNorm, 0, 1) * (P - 1);
  const i1 = Math.min(P - 1, Math.floor(f));
  const i2 = Math.min(P - 1, i1 + 1);
  const i0 = Math.max(0, i1 - 1);
  const i3 = Math.min(P - 1, i2 + 1);
  const t = f - i1;
  const t2 = t * t;
  const t3 = t2 * t;
  const w0 = -0.5 * t3 + t2 - 0.5 * t;
  const w1 = 1.5 * t3 - 2.5 * t2 + 1;
  const w2 = -1.5 * t3 + 2 * t2 + 0.5 * t;
  const w3 = 0.5 * t3 - 0.5 * t2;
  const a0 = i0 * 3;
  const a1 = i1 * 3;
  const a2 = i2 * 3;
  const a3 = i3 * 3;
  outPt[outOffset] = pts[a0] * w0 + pts[a1] * w1 + pts[a2] * w2 + pts[a3] * w3;
  outPt[outOffset + 1] = pts[a0 + 1] * w0 + pts[a1 + 1] * w1 + pts[a2 + 1] * w2 + pts[a3 + 1] * w3;
  outPt[outOffset + 2] = pts[a0 + 2] * w0 + pts[a1 + 2] * w1 + pts[a2 + 2] * w2 + pts[a3 + 2] * w3;
}
function buildTaperedStripsAndAtlasLayout(clusters, P, config, gltfUnitsPerCm) {
  const L = config.lengthSegments;
  const rows = L + 1;
  const maxTiles = config.atlasSize >= 1024 ? 128 : 64;
  let tileCols = 4;
  let tileRows = 1;
  if (clusters.length <= 8) {
    tileCols = 4;
    tileRows = 2;
  } else if (clusters.length <= 16) {
    tileCols = 8;
    tileRows = 2;
  } else if (clusters.length <= 32) {
    tileCols = 8;
    tileRows = 4;
  } else if (clusters.length <= 64 || maxTiles === 64) {
    tileCols = 16;
    tileRows = 4;
  } else {
    tileCols = 16;
    tileRows = 8;
  }
  const totalSlots = tileCols * tileRows;
  const usedTiles = Math.min(totalSlots, Math.max(1, clusters.length));
  const padU = 3.5 / config.atlasSize;
  const padV = 3.5 / config.atlasSize;
  const strips = new Array(clusters.length);
  const memberResampled = new Float32Array(rows * 3);
  const medoidResampled = new Float32Array(rows * 3);
  for (let ci = 0; ci < clusters.length; ci++) {
    const cl = clusters[ci];
    const members = cl.members;
    const mCount = members.length;
    const spine = new Float32Array(rows * 3);
    const tangents = new Float32Array(rows * 3);
    const binormals = new Float32Array(rows * 3);
    const normals = new Float32Array(rows * 3);
    let wSum = 0;
    let avgNx = 0;
    let avgNy = 0;
    let avgNz = 0;
    let avgCr = 0;
    let avgCg = 0;
    let avgCb = 0;
    let meanMidX = 0;
    let meanMidY = 0;
    let meanMidZ = 0;
    for (let m = 0; m < mCount; m++) {
      const st = members[m];
      const w = Math.max(1e-4, st.arcLength);
      wSum += w;
      avgNx += st.outNormal[0] * w;
      avgNy += st.outNormal[1] * w;
      avgNz += st.outNormal[2] * w;
      avgCr += st.meanColor[0] * w;
      avgCg += st.meanColor[1] * w;
      avgCb += st.meanColor[2] * w;
      meanMidX += st.midPos[0] * w;
      meanMidY += st.midPos[1] * w;
      meanMidZ += st.midPos[2] * w;
      for (let s = 0; s < rows; s++) {
        resampleCatmullRomAtParam(
          st.pts,
          P,
          s / L,
          memberResampled,
          s * 3
        );
        const s3 = s * 3;
        spine[s3] += memberResampled[s3] * w;
        spine[s3 + 1] += memberResampled[s3 + 1] * w;
        spine[s3 + 2] += memberResampled[s3 + 2] * w;
      }
    }
    const invW = 1 / Math.max(1e-8, wSum);
    for (let i = 0; i < rows * 3; i++) spine[i] *= invW;
    avgCr *= invW;
    avgCg *= invW;
    avgCb *= invW;
    meanMidX *= invW;
    meanMidY *= invW;
    meanMidZ *= invW;
    let maxMemberLen = 0;
    for (let m = 0; m < mCount; m++) {
      if (members[m].arcLength > maxMemberLen) {
        maxMemberLen = members[m].arcLength;
      }
    }
    let medoidStrand = members[0];
    let bestMedScore = Infinity;
    for (let m = 0; m < mCount; m++) {
      const st = members[m];
      const dMid = Math.hypot(
        st.midPos[0] - meanMidX,
        st.midPos[1] - meanMidY,
        st.midPos[2] - meanMidZ
      );
      const shortPen = maxMemberLen > 1e-5 ? Math.max(0, 0.88 - st.arcLength / maxMemberLen) * maxMemberLen * 0.45 : 0;
      const sc = dMid + shortPen;
      if (sc < bestMedScore) {
        bestMedScore = sc;
        medoidStrand = st;
      }
    }
    for (let s = 0; s < rows; s++) {
      resampleCatmullRomAtParam(
        medoidStrand.pts,
        P,
        s / L,
        medoidResampled,
        s * 3
      );
      const s3 = s * 3;
      spine[s3] = medoidResampled[s3] * 0.62 + spine[s3] * 0.38;
      spine[s3 + 1] = medoidResampled[s3 + 1] * 0.62 + spine[s3 + 1] * 0.38;
      spine[s3 + 2] = medoidResampled[s3 + 2] * 0.62 + spine[s3 + 2] * 0.38;
    }
    let refNl = Math.hypot(avgNx, avgNy, avgNz);
    if (refNl < 1e-5) {
      avgNx = 0;
      avgNy = 0;
      avgNz = 1;
      refNl = 1;
    }
    avgNx /= refNl;
    avgNy /= refNl;
    avgNz /= refNl;
    let prevNx = avgNx;
    let prevNy = avgNy;
    let prevNz = avgNz;
    let arcLengthGltf = 0;
    for (let s = 0; s < rows; s++) {
      const sPrev = Math.max(0, s - 1);
      const sNext = Math.min(rows - 1, s + 1);
      let tx = spine[sNext * 3] - spine[sPrev * 3];
      let ty = spine[sNext * 3 + 1] - spine[sPrev * 3 + 1];
      let tz = spine[sNext * 3 + 2] - spine[sPrev * 3 + 2];
      const tl = Math.hypot(tx, ty, tz);
      if (tl > 1e-7) {
        tx /= tl;
        ty /= tl;
        tz /= tl;
      } else {
        tx = medoidStrand.rootTan[0];
        ty = medoidStrand.rootTan[1];
        tz = medoidStrand.rootTan[2];
      }
      if (s > 0) {
        arcLengthGltf += Math.hypot(
          spine[s * 3] - spine[(s - 1) * 3],
          spine[s * 3 + 1] - spine[(s - 1) * 3 + 1],
          spine[s * 3 + 2] - spine[(s - 1) * 3 + 2]
        );
      }
      let nx = prevNx * 0.82 + avgNx * 0.18;
      let ny = prevNy * 0.82 + avgNy * 0.18;
      let nz = prevNz * 0.82 + avgNz * 0.18;
      const nDotT = nx * tx + ny * ty + nz * tz;
      nx -= tx * nDotT;
      ny -= ty * nDotT;
      nz -= tz * nDotT;
      let nl = Math.hypot(nx, ny, nz);
      if (nl < 1e-5) {
        if (Math.abs(ty) < 0.9) {
          nx = -tz;
          ny = 0;
          nz = tx;
        } else {
          nx = 1;
          ny = 0;
          nz = 0;
        }
        nl = Math.hypot(nx, ny, nz) || 1;
      }
      nx /= nl;
      ny /= nl;
      nz /= nl;
      let bx = ty * nz - tz * ny;
      let by = tz * nx - tx * nz;
      let bz = tx * ny - ty * nx;
      const bl = Math.hypot(bx, by, bz) || 1;
      bx /= bl;
      by /= bl;
      bz /= bl;
      prevNx = nx;
      prevNy = ny;
      prevNz = nz;
      const s3 = s * 3;
      tangents[s3] = tx;
      tangents[s3 + 1] = ty;
      tangents[s3 + 2] = tz;
      binormals[s3] = bx;
      binormals[s3 + 1] = by;
      binormals[s3 + 2] = bz;
      normals[s3] = nx;
      normals[s3 + 1] = ny;
      normals[s3 + 2] = nz;
    }
    const rawHalfW = new Float32Array(rows);
    const rawDepth = new Float32Array(rows);
    const minMidHalfW = (cl.isShortTier ? 0.12 : 0.22) * gltfUnitsPerCm;
    const maxAllowedHalfW = (cl.isShortTier ? 0.45 : 0.74) * gltfUnitsPerCm;
    const absUScratch = new Float32Array(mCount);
    const absDScratch = new Float32Array(mCount);
    for (let s = 0; s < rows; s++) {
      const vNorm = s / L;
      const s3 = s * 3;
      const cx = spine[s3];
      const cy = spine[s3 + 1];
      const cz = spine[s3 + 2];
      const bx = binormals[s3];
      const by = binormals[s3 + 1];
      const bz = binormals[s3 + 2];
      const nx = normals[s3];
      const ny = normals[s3 + 1];
      const nz = normals[s3 + 2];
      for (let m = 0; m < mCount; m++) {
        const st = members[m];
        resampleCatmullRomAtParam(st.pts, P, vNorm, memberResampled, 0);
        const dx = memberResampled[0] - cx;
        const dy = memberResampled[1] - cy;
        const dz = memberResampled[2] - cz;
        const fRad = st.radii[Math.min(P - 1, Math.round(vNorm * (P - 1)))];
        absUScratch[m] = Math.abs(dx * bx + dy * by + dz * bz) + fRad * 2;
        absDScratch[m] = Math.abs(dx * nx + dy * ny + dz * nz) + fRad * 1.4;
      }
      absUScratch.sort();
      absDScratch.sort();
      const qIdx = Math.min(mCount - 1, Math.floor((mCount - 1) * 0.78));
      const repAbsU = absUScratch[qIdx];
      const repAbsD = absDScratch[qIdx];
      const minEnv = minMidHalfW * (0.4 + 0.6 * Math.pow(1 - vNorm, 0.52));
      rawHalfW[s] = clamp2(
        Math.max(minEnv, repAbsU * 1.04),
        0.035 * gltfUnitsPerCm,
        maxAllowedHalfW
      );
      rawDepth[s] = Math.min(
        rawHalfW[s] * 0.38,
        Math.max(0.016 * gltfUnitsPerCm, repAbsD)
      );
    }
    const halfWidths = new Float32Array(rows);
    const camberDepths = new Float32Array(rows);
    let maxWidthGltf = 0;
    const peakMidHalfW = rawHalfW[Math.min(rows - 1, Math.max(1, Math.floor(rows * 0.35)))];
    for (let s = 0; s < rows; s++) {
      const sM = Math.max(0, s - 1);
      const sP = Math.min(rows - 1, s + 1);
      let hw = 0.25 * rawHalfW[sM] + 0.5 * rawHalfW[s] + 0.25 * rawHalfW[sP];
      const vNorm = s / L;
      const rootPinch = 0.76 + 0.24 * smoothstep2(0, 0.18, vNorm);
      const tipTaperFactor = 1 - 0.78 * smoothstep2(0.54, 1, vNorm);
      const targetTipHw = peakMidHalfW * tipTaperFactor;
      if (vNorm > 0.54) {
        const blend = smoothstep2(0.54, 1, vNorm) * 0.76;
        hw = hw * (1 - blend) + Math.min(hw, targetTipHw) * blend;
      }
      hw = Math.max(
        0.03 * gltfUnitsPerCm,
        hw * rootPinch * config.widthScale
      );
      halfWidths[s] = hw;
      camberDepths[s] = Math.min(
        hw * 0.34,
        0.25 * rawDepth[sM] + 0.5 * rawDepth[s] + 0.25 * rawDepth[sP]
      );
      if (hw * 2 > maxWidthGltf) maxWidthGltf = hw * 2;
    }
    let tileIndex = ci;
    if (ci >= usedTiles) {
      let bestTile = 0;
      let bestDist = Infinity;
      for (let t = 0; t < usedTiles; t++) {
        const ref = strips[t];
        if (ref.isShortTier !== cl.isShortTier) continue;
        const dc = Math.hypot(
          ref.meanColor[0] - avgCr,
          ref.meanColor[1] - avgCg,
          ref.meanColor[2] - avgCb
        );
        const dm = Math.abs(ref.members.length - mCount) / Math.max(1, ref.members.length + mCount);
        const dl = Math.abs(ref.arcLengthGltf - arcLengthGltf) / Math.max(1e-5, ref.arcLengthGltf + arcLengthGltf);
        const d = dc * 2.2 + dm + dl;
        if (d < bestDist) {
          bestDist = d;
          bestTile = t;
        }
      }
      tileIndex = bestTile;
    }
    const col = tileIndex % tileCols;
    const row = Math.floor(tileIndex / tileCols);
    const u0 = col / tileCols + padU;
    const u1 = (col + 1) / tileCols - padU;
    const v0 = row / tileRows + padV;
    const v1 = (row + 1) / tileRows - padV;
    strips[ci] = {
      cardIndex: ci,
      groupId: cl.groupId,
      clumpKey: cl.clumpKey,
      isShortTier: cl.isShortTier,
      members,
      spine,
      tangents,
      binormals,
      normals,
      halfWidths,
      camberDepths,
      arcLengthGltf,
      maxWidthGltf,
      meanColor: [avgCr, avgCg, avgCb],
      tileIndex,
      uvRect: [u0, v0, u1, v1]
    };
  }
  return { strips, tileCols, tileRows, usedTiles };
}
function dilateColorAndFlowBorders(colorAlpha, flowRgba, width, height, passes = 4) {
  const total = width * height;
  const filled = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (colorAlpha[i * 4 + 3] > 6) filled[i] = 1;
  }
  const nextFilled = new Uint8Array(total);
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1]
  ];
  for (let pass = 0; pass < passes; pass++) {
    nextFilled.set(filled);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (filled[idx]) continue;
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let fx = 0;
        let fy = 0;
        let count = 0;
        for (let d = 0; d < 8; d++) {
          const nx = x + dirs[d][0];
          const ny = y + dirs[d][1];
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const nIdx = ny * width + nx;
          if (!filled[nIdx]) continue;
          const n4 = nIdx * 4;
          sr += colorAlpha[n4];
          sg += colorAlpha[n4 + 1];
          sb += colorAlpha[n4 + 2];
          fx += flowRgba[n4];
          fy += flowRgba[n4 + 1];
          count++;
        }
        if (count > 0) {
          const i4 = idx * 4;
          colorAlpha[i4] = Math.round(sr / count);
          colorAlpha[i4 + 1] = Math.round(sg / count);
          colorAlpha[i4 + 2] = Math.round(sb / count);
          flowRgba[i4] = Math.round(fx / count);
          flowRgba[i4 + 1] = Math.round(fy / count);
          flowRgba[i4 + 2] = 128;
          flowRgba[i4 + 3] = 255;
          nextFilled[idx] = 1;
        }
      }
    }
    filled.set(nextFilled);
  }
}
function bakeHairCardAtlases(strips, P, config, tileCols, tileRows, usedTiles) {
  const W = config.atlasSize;
  const H = config.atlasSize;
  const totalPixels = W * H;
  const colorAccumR = new Float32Array(totalPixels);
  const colorAccumG = new Float32Array(totalPixels);
  const colorAccumB = new Float32Array(totalPixels);
  const alphaAccum = new Float32Array(totalPixels);
  const flowAccumX = new Float32Array(totalPixels);
  const flowAccumY = new Float32Array(totalPixels);
  const flowWeight = new Float32Array(totalPixels);
  const depthMax = new Float32Array(totalPixels);
  const L = config.lengthSegments;
  const ptScratch = new Float32Array(3);
  const midStation = Math.floor(L / 2) * 3;
  for (let tileIdx = 0; tileIdx < usedTiles; tileIdx++) {
    const strip = strips[tileIdx];
    if (!strip) continue;
    const [u0, v0, u1, v1] = strip.uvRect;
    const tileMinX = Math.max(0, Math.floor(u0 * W - 2));
    const tileMaxX = Math.min(W - 1, Math.ceil(u1 * W + 2));
    const tileMinY = Math.max(0, Math.floor(v0 * H - 2));
    const tileMaxY = Math.min(H - 1, Math.ceil(v1 * H + 2));
    const tilePxW = Math.max(6, (u1 - u0) * W);
    const tilePxH = Math.max(12, (v1 - v0) * H);
    const ordered = strip.members.slice().sort((a, b) => {
      const da = (a.midPos[0] - strip.spine[midStation]) * strip.normals[midStation] + (a.midPos[1] - strip.spine[midStation + 1]) * strip.normals[midStation + 1] + (a.midPos[2] - strip.spine[midStation + 2]) * strip.normals[midStation + 2];
      const db = (b.midPos[0] - strip.spine[midStation]) * strip.normals[midStation] + (b.midPos[1] - strip.spine[midStation + 1]) * strip.normals[midStation + 1] + (b.midPos[2] - strip.spine[midStation + 2]) * strip.normals[midStation + 2];
      return da - db;
    });
    let maxArcLen = 1e-5;
    for (let i = 0; i < ordered.length; i++) {
      if (ordered[i].arcLength > maxArcLen) maxArcLen = ordered[i].arcLength;
    }
    const minFibersPerTile = 20;
    const maxFibersPerTile = 32;
    const renderFibers = [];
    const stride = ordered.length > maxFibersPerTile ? ordered.length / maxFibersPerTile : 1;
    const baseCount = Math.min(ordered.length, maxFibersPerTile);
    for (let i = 0; i < baseCount; i++) {
      const st = ordered[Math.min(ordered.length - 1, Math.floor(i * stride))];
      const seed01 = (tileIdx * 131 + i * 73 + 19) % 251 / 251;
      const lenRatio = clamp2(st.arcLength / maxArcLen, 0.55, 1);
      const midHw = Math.max(1e-6, strip.halfWidths[Math.floor(L / 2)]);
      const midLat = (st.midPos[0] - strip.spine[midStation]) * strip.binormals[midStation] + (st.midPos[1] - strip.spine[midStation + 1]) * strip.binormals[midStation + 1] + (st.midPos[2] - strip.spine[midStation + 2]) * strip.binormals[midStation + 2];
      const edgeFrac = clamp2(Math.abs(midLat) / midHw, 0, 1);
      const tipEndV = clamp2(
        0.64 + 0.355 * lenRatio - 0.14 * edgeFrac - 0.08 * seed01,
        0.54,
        0.995
      );
      renderFibers.push({
        strand: st,
        uJitter: (seed01 - 0.5) * 0.08,
        wavePhase: seed01 * Math.PI * 2,
        tipEndV,
        seed01
      });
    }
    while (renderFibers.length < minFibersPerTile && ordered.length > 0) {
      const idx = renderFibers.length;
      const st = ordered[idx % ordered.length];
      const seed01 = (tileIdx * 197 + idx * 89 + 43) % 257 / 257;
      const slotT = (idx - baseCount + 0.5) / Math.max(1, minFibersPerTile - baseCount);
      const uJitter = (slotT * 2 - 1) * 0.35 + (seed01 - 0.5) * 0.06;
      const edgeFrac = Math.min(1, Math.abs(uJitter) / 0.36);
      const lenRatio = clamp2(st.arcLength / maxArcLen, 0.58, 1);
      const tipEndV = clamp2(
        0.62 + 0.37 * lenRatio - 0.16 * edgeFrac - 0.09 * seed01,
        0.52,
        0.992
      );
      renderFibers.unshift({
        strand: st,
        uJitter,
        wavePhase: seed01 * Math.PI * 2,
        tipEndV,
        seed01
      });
    }
    const baseFiberRadiusPx = clamp2(tilePxW / 21, 0.85, 1.58);
    const sampleSteps = Math.max(P * 3, Math.ceil(tilePxH * 0.95));
    const uCoords = new Float32Array(sampleSteps + 1);
    const vCoords = new Float32Array(sampleSteps + 1);
    const dCoords = new Float32Array(sampleSteps + 1);
    const crArr = new Float32Array(sampleSteps + 1);
    const cgArr = new Float32Array(sampleSteps + 1);
    const cbArr = new Float32Array(sampleSteps + 1);
    for (let fi = 0; fi < renderFibers.length; fi++) {
      const fb = renderFibers[fi];
      const st = fb.strand;
      const layerT = renderFibers.length > 1 ? fi / (renderFibers.length - 1) : 1;
      const layerAo = 0.54 + 0.46 * Math.pow(layerT, 0.72);
      const strandVar = 0.86 + 0.22 * fb.seed01;
      const activeSteps = Math.max(
        4,
        Math.min(sampleSteps, Math.round(fb.tipEndV * sampleSteps))
      );
      for (let k = 0; k <= activeSteps; k++) {
        const fiberProgress = k / activeSteps;
        const vLocal = k / sampleSteps;
        resampleCatmullRomAtParam(st.pts, P, fiberProgress, ptScratch, 0);
        const sf = vLocal * L;
        const s0 = Math.min(L, Math.floor(sf));
        const s1 = Math.min(L, s0 + 1);
        const stF = sf - s0;
        const stI = 1 - stF;
        const a3 = s0 * 3;
        const b3 = s1 * 3;
        const cx = strip.spine[a3] * stI + strip.spine[b3] * stF;
        const cy = strip.spine[a3 + 1] * stI + strip.spine[b3 + 1] * stF;
        const cz = strip.spine[a3 + 2] * stI + strip.spine[b3 + 2] * stF;
        const bx = strip.binormals[a3] * stI + strip.binormals[b3] * stF;
        const by = strip.binormals[a3 + 1] * stI + strip.binormals[b3 + 1] * stF;
        const bz = strip.binormals[a3 + 2] * stI + strip.binormals[b3 + 2] * stF;
        const nx = strip.normals[a3] * stI + strip.normals[b3] * stF;
        const ny = strip.normals[a3 + 1] * stI + strip.normals[b3 + 1] * stF;
        const nz = strip.normals[a3 + 2] * stI + strip.normals[b3 + 2] * stF;
        const hw = Math.max(
          1e-6,
          strip.halfWidths[s0] * stI + strip.halfWidths[s1] * stF
        );
        const cd = Math.max(
          1e-6,
          strip.camberDepths[s0] * stI + strip.camberDepths[s1] * stF
        );
        const dx = ptScratch[0] - cx;
        const dy = ptScratch[1] - cy;
        const dz = ptScratch[2] - cz;
        const rawLat = (dx * bx + dy * by + dz * bz) / hw;
        const softLat = rawLat / (1 + 0.35 * Math.abs(rawLat));
        const microWaveU = 0.024 * Math.sin(vLocal * Math.PI * 3.5 + fb.wavePhase);
        const tipGather = 1 - 0.28 * smoothstep2(0.55, 1, vLocal);
        const uLocal = clamp2(
          0.5 + (softLat * 0.38 + fb.uJitter) * tipGather + microWaveU,
          0.05,
          0.95
        );
        const depthNorm = clamp2(
          0.22 + 0.52 * layerT + (dx * nx + dy * ny + dz * nz) / (cd * 2.4) * 0.24,
          0.06,
          0.98
        );
        uCoords[k] = (u0 + (u1 - u0) * uLocal) * (W - 1);
        vCoords[k] = (v0 + (v1 - v0) * vLocal) * (H - 1);
        dCoords[k] = depthNorm;
        const cf = fiberProgress * (P - 1);
        const c0 = Math.min(P - 1, Math.floor(cf));
        const c1 = Math.min(P - 1, c0 + 1);
        const ct = cf - c0;
        const ci0 = 1 - ct;
        const cav = st.cavity[c0] * ci0 + st.cavity[c1] * ct;
        const rootAo = 0.64 + 0.36 * smoothstep2(0, 0.22, vLocal);
        const cavAo = 1 - cav * 0.28;
        const gain = strandVar * layerAo * rootAo * cavAo;
        crArr[k] = (st.rgb[c0 * 3] * ci0 + st.rgb[c1 * 3] * ct) * gain;
        cgArr[k] = (st.rgb[c0 * 3 + 1] * ci0 + st.rgb[c1 * 3 + 1] * ct) * gain;
        cbArr[k] = (st.rgb[c0 * 3 + 2] * ci0 + st.rgb[c1 * 3 + 2] * ct) * gain;
      }
      for (let k = 0; k <= activeSteps; k++) {
        const fiberProgress = k / activeSteps;
        const taperR = baseFiberRadiusPx * (0.42 + 0.58 * Math.pow(1 - fiberProgress, 0.55));
        const radPx = Math.max(0.62, taperR);
        const px = uCoords[k];
        const py = vCoords[k];
        const kPrev = Math.max(0, k - 1);
        const kNext = Math.min(activeSteps, k + 1);
        let fux = uCoords[kNext] - uCoords[kPrev];
        let fvy = vCoords[kNext] - vCoords[kPrev];
        const fl = Math.hypot(fux, fvy);
        if (fl > 1e-5) {
          fux /= fl;
          fvy /= fl;
        } else {
          fux = 0;
          fvy = 1;
        }
        const xStart = Math.max(tileMinX, Math.floor(px - radPx - 0.5));
        const xEnd = Math.min(tileMaxX, Math.ceil(px + radPx + 0.5));
        const yStart = Math.max(tileMinY, Math.floor(py - radPx - 0.5));
        const yEnd = Math.min(tileMaxY, Math.ceil(py + radPx + 0.5));
        const tipAlphaFade = 1 - 0.72 * smoothstep2(0.84, 1, fiberProgress);
        for (let iy = yStart; iy <= yEnd; iy++) {
          const dy = iy - py;
          for (let ix = xStart; ix <= xEnd; ix++) {
            const dx = ix - px;
            const dist = Math.hypot(dx, dy);
            if (dist > radPx) continue;
            const rNorm = dist / radPx;
            const cylCrown = Math.sqrt(Math.max(0, 1 - rNorm * rNorm));
            const cov = clamp2(cylCrown * 1.18 * tipAlphaFade, 0, 1);
            if (cov <= 1e-3) continue;
            const pIdx = iy * W + ix;
            const fiberCylShade = 0.56 + 0.46 * Math.pow(cylCrown, 0.62);
            const sr = clamp2(crArr[k] * fiberCylShade, 0, 1);
            const sg = clamp2(cgArr[k] * fiberCylShade, 0, 1);
            const sb = clamp2(cbArr[k] * fiberCylShade, 0, 1);
            const prevA = alphaAccum[pIdx];
            const outA = prevA + cov * (1 - prevA);
            const blend = outA > 1e-5 ? cov / outA : 1;
            colorAccumR[pIdx] = colorAccumR[pIdx] * (1 - blend) + sr * blend;
            colorAccumG[pIdx] = colorAccumG[pIdx] * (1 - blend) + sg * blend;
            colorAccumB[pIdx] = colorAccumB[pIdx] * (1 - blend) + sb * blend;
            alphaAccum[pIdx] = outA;
            flowAccumX[pIdx] += fux * cov;
            flowAccumY[pIdx] += fvy * cov;
            flowWeight[pIdx] += cov;
            const localHeight = clamp2(
              dCoords[k] * 0.74 + cylCrown * 0.26,
              0,
              1
            );
            if (localHeight > depthMax[pIdx]) {
              depthMax[pIdx] = localHeight;
            }
          }
        }
      }
    }
  }
  const colorAlphaRgba = new Uint8Array(totalPixels * 4);
  const alphaRgba = new Uint8Array(totalPixels * 4);
  const flowRgba = new Uint8Array(totalPixels * 4);
  const depthRgba = new Uint8Array(totalPixels * 4);
  for (let i = 0; i < totalPixels; i++) {
    const i4 = i * 4;
    const aByte = Math.round(clamp2(alphaAccum[i], 0, 1) * 255);
    if (aByte > 0) {
      colorAlphaRgba[i4] = linearToSrgbByte(colorAccumR[i]);
      colorAlphaRgba[i4 + 1] = linearToSrgbByte(colorAccumG[i]);
      colorAlphaRgba[i4 + 2] = linearToSrgbByte(colorAccumB[i]);
      colorAlphaRgba[i4 + 3] = aByte;
    }
    alphaRgba[i4] = aByte;
    alphaRgba[i4 + 1] = aByte;
    alphaRgba[i4 + 2] = aByte;
    alphaRgba[i4 + 3] = 255;
    if (flowWeight[i] > 1e-5) {
      let fx = flowAccumX[i];
      let fy = flowAccumY[i];
      const fl = Math.hypot(fx, fy) || 1;
      fx /= fl;
      fy /= fl;
      flowRgba[i4] = Math.round(clamp2(fx * 0.5 + 0.5, 0, 1) * 255);
      flowRgba[i4 + 1] = Math.round(clamp2(fy * 0.5 + 0.5, 0, 1) * 255);
      flowRgba[i4 + 2] = 128;
      flowRgba[i4 + 3] = 255;
    } else {
      flowRgba[i4] = 128;
      flowRgba[i4 + 1] = 255;
      flowRgba[i4 + 2] = 128;
      flowRgba[i4 + 3] = 255;
    }
    const dByte = Math.round(clamp2(depthMax[i], 0, 1) * 255);
    depthRgba[i4] = dByte;
    depthRgba[i4 + 1] = dByte;
    depthRgba[i4 + 2] = dByte;
    depthRgba[i4 + 3] = 255;
  }
  dilateColorAndFlowBorders(colorAlphaRgba, flowRgba, W, H, 4);
  return {
    width: W,
    height: H,
    tileCols,
    tileRows,
    usedTiles,
    colorAlphaRgba,
    alphaRgba,
    flowRgba,
    depthRgba,
    colorAlphaPng: encodeRgbaToPng(colorAlphaRgba, W, H),
    alphaPng: encodeRgbaToPng(alphaRgba, W, H),
    flowPng: encodeRgbaToPng(flowRgba, W, H),
    depthPng: encodeRgbaToPng(depthRgba, W, H)
  };
}
function buildCombinedStripsMeshBuffers(strips, config) {
  const L = config.lengthSegments;
  const C = config.crossSegments;
  const rows = L + 1;
  const cols = C + 1;
  const vertsPerCard = rows * cols;
  const trisPerCard = L * C * 2;
  const nCards = strips.length;
  const totalVerts = nCards * vertsPerCard;
  const totalIndices = nCards * trisPerCard * 3;
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const tangents = new Float32Array(totalVerts * 4);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIndices);
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  let vCursor = 0;
  let iCursor = 0;
  for (let ci = 0; ci < nCards; ci++) {
    const strip = strips[ci];
    const [u0, v0, u1, v1] = strip.uvRect;
    const baseVert = vCursor;
    for (let r = 0; r < rows; r++) {
      const vLocal = r / L;
      const r3 = r * 3;
      const cx = strip.spine[r3];
      const cy = strip.spine[r3 + 1];
      const cz = strip.spine[r3 + 2];
      const bx = strip.binormals[r3];
      const by = strip.binormals[r3 + 1];
      const bz = strip.binormals[r3 + 2];
      const nx = strip.normals[r3];
      const ny = strip.normals[r3 + 1];
      const nz = strip.normals[r3 + 2];
      const hw = strip.halfWidths[r];
      const camber = C === 2 ? strip.camberDepths[r] : 0;
      for (let c = 0; c < cols; c++) {
        const uLocal = c / C;
        const side = uLocal * 2 - 1;
        const nOff = C === 2 ? camber * (0.45 - 0.95 * side * side) : 0;
        const px = cx + bx * (side * hw) + nx * nOff;
        const py = cy + by * (side * hw) + ny * nOff;
        const pz = cz + bz * (side * hw) + nz * nOff;
        if (px < minX) minX = px;
        if (py < minY) minY = py;
        if (pz < minZ) minZ = pz;
        if (px > maxX) maxX = px;
        if (py > maxY) maxY = py;
        if (pz > maxZ) maxZ = pz;
        let vnx = nx + bx * (side * 0.34);
        let vny = ny + by * (side * 0.34);
        let vnz = nz + bz * (side * 0.34);
        const vnl = Math.hypot(vnx, vny, vnz) || 1;
        vnx /= vnl;
        vny /= vnl;
        vnz /= vnl;
        const bDotN = bx * vnx + by * vny + bz * vnz;
        let vtx = bx - vnx * bDotN;
        let vty = by - vny * bDotN;
        let vtz = bz - vnz * bDotN;
        const vtl = Math.hypot(vtx, vty, vtz) || 1;
        vtx /= vtl;
        vty /= vtl;
        vtz /= vtl;
        const p3 = vCursor * 3;
        const p4 = vCursor * 4;
        const p2 = vCursor * 2;
        positions[p3] = px;
        positions[p3 + 1] = py;
        positions[p3 + 2] = pz;
        normals[p3] = vnx;
        normals[p3 + 1] = vny;
        normals[p3 + 2] = vnz;
        tangents[p4] = vtx;
        tangents[p4 + 1] = vty;
        tangents[p4 + 2] = vtz;
        tangents[p4 + 3] = 1;
        uvs[p2] = u0 + (u1 - u0) * uLocal;
        uvs[p2 + 1] = v0 + (v1 - v0) * vLocal;
        vCursor++;
      }
    }
    for (let r = 0; r < L; r++) {
      for (let c = 0; c < C; c++) {
        const i00 = baseVert + r * cols + c;
        const i10 = i00 + 1;
        const i01 = baseVert + (r + 1) * cols + c;
        const i11 = i01 + 1;
        indices[iCursor++] = i00;
        indices[iCursor++] = i01;
        indices[iCursor++] = i10;
        indices[iCursor++] = i10;
        indices[iCursor++] = i01;
        indices[iCursor++] = i11;
      }
    }
  }
  if (!Number.isFinite(minX)) {
    minX = minY = minZ = maxX = maxY = maxZ = 0;
  }
  return {
    positions,
    normals,
    tangents,
    uvs,
    indices,
    boundsMin: [minX, minY, minZ],
    boundsMax: [maxX, maxY, maxZ]
  };
}
var GLB_MAGIC = 1179937895;
var GLB_CHUNK_JSON = 1313821514;
var GLB_CHUNK_BIN = 5130562;
function align4(n) {
  return n + 3 & ~3;
}
function buildHairCardsGlbBinary(params) {
  const { meshBuffers, atlases, config } = params;
  const posBytes = new Uint8Array(
    meshBuffers.positions.buffer,
    meshBuffers.positions.byteOffset,
    meshBuffers.positions.byteLength
  );
  const normBytes = new Uint8Array(
    meshBuffers.normals.buffer,
    meshBuffers.normals.byteOffset,
    meshBuffers.normals.byteLength
  );
  const tanBytes = new Uint8Array(
    meshBuffers.tangents.buffer,
    meshBuffers.tangents.byteOffset,
    meshBuffers.tangents.byteLength
  );
  const uvBytes = new Uint8Array(
    meshBuffers.uvs.buffer,
    meshBuffers.uvs.byteOffset,
    meshBuffers.uvs.byteLength
  );
  const idxBytes = new Uint8Array(
    meshBuffers.indices.buffer,
    meshBuffers.indices.byteOffset,
    meshBuffers.indices.byteLength
  );
  const chunks = [
    { bytes: posBytes, target: 34962, offset: 0, length: posBytes.byteLength },
    {
      bytes: normBytes,
      target: 34962,
      offset: 0,
      length: normBytes.byteLength
    },
    { bytes: tanBytes, target: 34962, offset: 0, length: tanBytes.byteLength },
    { bytes: uvBytes, target: 34962, offset: 0, length: uvBytes.byteLength },
    { bytes: idxBytes, target: 34963, offset: 0, length: idxBytes.byteLength },
    {
      bytes: atlases.colorAlphaPng,
      offset: 0,
      length: atlases.colorAlphaPng.byteLength
    },
    { bytes: atlases.alphaPng, offset: 0, length: atlases.alphaPng.byteLength },
    { bytes: atlases.flowPng, offset: 0, length: atlases.flowPng.byteLength },
    { bytes: atlases.depthPng, offset: 0, length: atlases.depthPng.byteLength }
  ];
  let binTotal = 0;
  for (const ch of chunks) {
    ch.offset = binTotal;
    binTotal = align4(binTotal + ch.length);
  }
  const binBuffer = new Uint8Array(binTotal);
  for (const ch of chunks) {
    binBuffer.set(ch.bytes, ch.offset);
  }
  const vertCount = meshBuffers.positions.length / 3;
  const idxCount = meshBuffers.indices.length;
  const gltfJson = {
    asset: {
      version: "2.0",
      generator: "Mesh2Hair HairCards Exporter",
      extras: {
        format: "mesh2hair.haircards.v1",
        sourceName: params.sourceName,
        cardCount: params.cardCount,
        sourceStrandCount: params.sourceStrandCount,
        triangleCount: idxCount / 3,
        atlasSize: config.atlasSize,
        placementMode: params.placementMode,
        gltfUnitsPerCm: params.gltfUnitsPerCm,
        previewTransform: params.previewTransform
      }
    },
    extensionsUsed: ["KHR_materials_specular"],
    scene: 0,
    scenes: [{ name: "HairCardsScene", nodes: [0] }],
    nodes: [{ name: "HairCards", mesh: 0 }],
    meshes: [
      {
        name: "HairCardsMesh",
        primitives: [
          {
            attributes: {
              POSITION: 0,
              NORMAL: 1,
              TANGENT: 2,
              TEXCOORD_0: 3
            },
            indices: 4,
            material: 0,
            mode: 4
          }
        ]
      }
    ],
    materials: [
      {
        name: "HairCardsMaskedMaterial",
        pbrMetallicRoughness: {
          baseColorTexture: { index: 0 },
          metallicFactor: 0,
          roughnessFactor: 0.86
        },
        extensions: {
          KHR_materials_specular: {
            specularFactor: 0.22
          }
        },
        alphaMode: "MASK",
        alphaCutoff: Number(config.alphaCutoff.toFixed(4)),
        doubleSided: true,
        extras: {
          hairCardAtlases: {
            colorAlphaTexture: 0,
            alphaTexture: 1,
            flowTexture: 2,
            depthTexture: 3
          }
        }
      }
    ],
    samplers: [
      {
        magFilter: 9729,
        // LINEAR
        minFilter: 9987,
        // LINEAR_MIPMAP_LINEAR
        wrapS: 33071,
        // CLAMP_TO_EDGE
        wrapT: 33071
        // CLAMP_TO_EDGE
      }
    ],
    textures: [
      { name: "hair_cards_color_alpha", sampler: 0, source: 0 },
      { name: "hair_cards_alpha", sampler: 0, source: 1 },
      { name: "hair_cards_flow", sampler: 0, source: 2 },
      { name: "hair_cards_depth", sampler: 0, source: 3 }
    ],
    images: [
      {
        name: "hair_cards_color_alpha",
        bufferView: 5,
        mimeType: "image/png"
      },
      {
        name: "hair_cards_alpha",
        bufferView: 6,
        mimeType: "image/png"
      },
      {
        name: "hair_cards_flow",
        bufferView: 7,
        mimeType: "image/png"
      },
      {
        name: "hair_cards_depth",
        bufferView: 8,
        mimeType: "image/png"
      }
    ],
    accessors: [
      {
        bufferView: 0,
        byteOffset: 0,
        componentType: 5126,
        // FLOAT
        count: vertCount,
        type: "VEC3",
        min: [
          meshBuffers.boundsMin[0],
          meshBuffers.boundsMin[1],
          meshBuffers.boundsMin[2]
        ],
        max: [
          meshBuffers.boundsMax[0],
          meshBuffers.boundsMax[1],
          meshBuffers.boundsMax[2]
        ]
      },
      {
        bufferView: 1,
        byteOffset: 0,
        componentType: 5126,
        count: vertCount,
        type: "VEC3"
      },
      {
        bufferView: 2,
        byteOffset: 0,
        componentType: 5126,
        count: vertCount,
        type: "VEC4"
      },
      {
        bufferView: 3,
        byteOffset: 0,
        componentType: 5126,
        count: vertCount,
        type: "VEC2"
      },
      {
        bufferView: 4,
        byteOffset: 0,
        componentType: 5125,
        // UNSIGNED_INT
        count: idxCount,
        type: "SCALAR"
      }
    ],
    bufferViews: chunks.map((ch) => ({
      buffer: 0,
      byteOffset: ch.offset,
      byteLength: ch.length,
      ...ch.target ? { target: ch.target } : {}
    })),
    buffers: [{ byteLength: binTotal }]
  };
  const jsonRaw = new TextEncoder().encode(JSON.stringify(gltfJson));
  const jsonPaddedLen = align4(jsonRaw.byteLength);
  const jsonChunk = new Uint8Array(jsonPaddedLen).fill(32);
  jsonChunk.set(jsonRaw, 0);
  const totalLength = 12 + 8 + jsonPaddedLen + 8 + binTotal;
  const glb = new Uint8Array(totalLength);
  const view = new DataView(glb.buffer);
  view.setUint32(0, GLB_MAGIC, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLength, true);
  view.setUint32(12, jsonPaddedLen, true);
  view.setUint32(16, GLB_CHUNK_JSON, true);
  glb.set(jsonChunk, 20);
  const binHeaderOff = 20 + jsonPaddedLen;
  view.setUint32(binHeaderOff, binTotal, true);
  view.setUint32(binHeaderOff + 4, GLB_CHUNK_BIN, true);
  glb.set(binBuffer, binHeaderOff + 8);
  return glb;
}
function resolveHairCardsFilename(rawModelName = "model", isUnfitted = false) {
  const clean = rawModelName.replace(/\.(glb|gltf|obj|fbx|abc)$/i, "").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "model";
  return isUnfitted ? `${clean}-hair-cards-unfitted.glb` : `${clean}-hair-cards.glb`;
}
function exportHairCardsGlb(cloud, payload, options = {}) {
  const config = sanitizeHairCardsExportConfig(options.config);
  const placement = resolveGltfExportStrands(
    cloud,
    payload,
    options.sourceMeshFrame
  );
  const clusters = clusterExportStrandsByLockAndFlow(
    placement.strands,
    config.targetCardCount,
    placement.gltfUnitsPerCm
  );
  const P = payload.renderStrands.pointsPerStrand;
  const { strips, tileCols, tileRows, usedTiles } = buildTaperedStripsAndAtlasLayout(
    clusters,
    P,
    config,
    placement.gltfUnitsPerCm
  );
  const atlases = bakeHairCardAtlases(
    strips,
    P,
    config,
    tileCols,
    tileRows,
    usedTiles
  );
  const meshBuffers = buildCombinedStripsMeshBuffers(strips, config);
  const sourceName = options.sourceName ?? "model";
  const glbBytes = buildHairCardsGlbBinary({
    sourceName,
    config,
    placementMode: placement.placementMode,
    gltfUnitsPerCm: placement.gltfUnitsPerCm,
    previewTransform: placement.previewTransform,
    cardCount: strips.length,
    sourceStrandCount: placement.strands.length,
    meshBuffers,
    atlases
  });
  const filename = resolveHairCardsFilename(
    sourceName,
    payload.fittedTarget === null
  );
  const cards = strips.map((st) => ({
    cardIndex: st.cardIndex,
    groupId: st.groupId,
    clumpKey: st.clumpKey,
    strandIndices: st.members.map((m) => m.sourceStrandIndex),
    tileIndex: st.tileIndex,
    uvRect: st.uvRect,
    arcLengthGltf: st.arcLengthGltf,
    maxWidthGltf: st.maxWidthGltf
  }));
  return {
    glbBytes,
    filename,
    config,
    metrics: {
      cardCount: strips.length,
      sourceStrandCount: placement.strands.length,
      vertexCount: meshBuffers.positions.length / 3,
      triangleCount: meshBuffers.indices.length / 3,
      atlasSize: config.atlasSize,
      usedAtlasTiles: usedTiles,
      alphaCutoff: config.alphaCutoff,
      glbByteLength: glbBytes.byteLength,
      placementMode: placement.placementMode,
      gltfUnitsPerCm: placement.gltfUnitsPerCm,
      boundsMin: meshBuffers.boundsMin,
      boundsMax: meshBuffers.boundsMax
    },
    previewTransform: placement.previewTransform,
    cards,
    atlases
  };
}

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/stages/1_surfaceExtractor.ts
import * as THREE5 from "three";
function srgbByteToLinear(byteVal) {
  const c = byteVal / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
function extractTexturePixelBuffer(texture, maxResolution = 1024) {
  if (!texture || !texture.image) return null;
  const rawImg = texture.image;
  if (rawImg.data && typeof rawImg.width === "number" && typeof rawImg.height === "number" && Number.isFinite(rawImg.width) && Number.isFinite(rawImg.height) && rawImg.width > 0 && rawImg.height > 0 && rawImg.data.length > 0) {
    const srcW2 = Math.max(1, Math.floor(rawImg.width));
    const srcH2 = Math.max(1, Math.floor(rawImg.height));
    const scale2 = Math.min(1, maxResolution / Math.max(srcW2, srcH2));
    const width2 = Math.max(16, Math.round(srcW2 * scale2));
    const height2 = Math.max(16, Math.round(srcH2 * scale2));
    const pixels2 = new Uint8ClampedArray(width2 * height2 * 4);
    const luma2 = new Float32Array(width2 * height2);
    const rawChannels = Math.floor(rawImg.data.length / (srcW2 * srcH2));
    const channels = rawChannels >= 4 ? 4 : rawChannels === 3 ? 3 : rawChannels >= 1 ? rawChannels : 4;
    for (let y = 0; y < height2; y++) {
      const sy = Math.min(srcH2 - 1, Math.floor(y / height2 * srcH2));
      for (let x = 0; x < width2; x++) {
        const sx = Math.min(srcW2 - 1, Math.floor(x / width2 * srcW2));
        const sp = (sy * srcW2 + sx) * channels;
        const dp = (y * width2 + x) * 4;
        const raw0 = rawImg.data[sp] ?? 0;
        const r0 = Number.isFinite(raw0) ? raw0 : 0;
        const raw1 = channels >= 3 ? rawImg.data[sp + 1] ?? 0 : r0;
        const raw2 = channels >= 3 ? rawImg.data[sp + 2] ?? 0 : r0;
        const raw3 = channels >= 4 ? rawImg.data[sp + 3] ?? 255 : 255;
        const r = r0;
        const g = Number.isFinite(raw1) ? raw1 : 0;
        const b = Number.isFinite(raw2) ? raw2 : 0;
        const a = Number.isFinite(raw3) ? raw3 : 255;
        pixels2[dp] = r;
        pixels2[dp + 1] = g;
        pixels2[dp + 2] = b;
        pixels2[dp + 3] = a;
        luma2[y * width2 + x] = (0.299 * pixels2[dp] + 0.587 * pixels2[dp + 1] + 0.114 * pixels2[dp + 2]) / 255;
      }
    }
    return {
      width: width2,
      height: height2,
      pixels: pixels2,
      luma: luma2,
      flipY: Boolean(texture.flipY)
    };
  }
  if (typeof document === "undefined") return null;
  const img = texture.image;
  const srcW = img.naturalWidth || img.width || 0;
  const srcH = img.naturalHeight || img.height || 0;
  if (srcW <= 0 || srcH <= 0) return null;
  const scale = Math.min(1, maxResolution / Math.max(srcW, srcH));
  const width = Math.max(16, Math.round(srcW * scale));
  const height = Math.max(16, Math.round(srcH * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, width, height);
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const luma = new Float32Array(width * height);
  for (let i = 0, p = 0; i < luma.length; i++, p += 4) {
    luma[i] = (0.299 * pixels[p] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + 2]) / 255;
  }
  return {
    width,
    height,
    pixels,
    luma,
    flipY: Boolean(texture.flipY)
  };
}
function evaluateAccessoryChromaSrgb(rs, gs, bs) {
  const maxC = Math.max(rs, gs, bs);
  const minC = Math.min(rs, gs, bs);
  const chroma = maxC - minC;
  if (maxC < 0.07 || chroma < 0.075) return 0;
  const sat = chroma / Math.max(0.07, maxC);
  if (sat < 0.28) return 0;
  let coolScore = 0;
  const blueOverRed = bs - rs;
  if (blueOverRed > 0.075) {
    const gOverB = gs / Math.max(0.03, bs);
    if (gOverB < 1.66) {
      const greenSkinExclusion = gOverB <= 1.34 ? 1 : Math.max(0, 1 - (gOverB - 1.34) / 0.32);
      const satGate = Math.min(1, Math.max(0, (sat - 0.28) / 0.24));
      const excessNorm = Math.min(1, (blueOverRed - 0.075) / 0.26);
      const cyanBalance = Math.min(gs, bs) > rs + 0.06 ? Math.min(1, (Math.min(gs, bs) - rs - 0.06) / 0.22) : 0;
      coolScore = Math.max(excessNorm * 0.92, cyanBalance) * satGate * greenSkinExclusion;
    }
  }
  let violetScore = 0;
  if (bs > gs + 0.11 && rs > gs + 0.04 && bs > rs * 0.68) {
    const satGate = Math.min(1, Math.max(0, (sat - 0.32) / 0.24));
    violetScore = Math.min(1, (bs - gs - 0.11) / 0.26 * satGate);
  }
  return Math.max(0, Math.min(1, Math.max(coolScore, violetScore)));
}
function evaluateChromaAndSpillSrgb(rs, gs, bs, rLin, gLin, bLin, outScores) {
  const accessoryScore = evaluateAccessoryChromaSrgb(rs, gs, bs);
  outScores.accessoryScore = accessoryScore;
  const nonAccessoryGate = accessoryScore > 0.08 ? Math.max(0, 1 - Math.min(1, (accessoryScore - 0.08) * 1.65)) : 1;
  const primaryExcess = Math.max(0, gs - Math.max(rs, bs));
  let limeFringe = 0;
  if (gs >= rs * 0.95 && gs > bs + 0.075) {
    const rbBase = 0.72 * rs + 0.28 * bs;
    const gate = Math.min(1, Math.max(0, (gs - rs * 0.95) / 0.1));
    limeFringe = Math.max(0, gs - rbBase) * 0.54 * gate;
  }
  outScores.greenScore = Math.max(primaryExcess, Math.min(1, primaryExcess * 0.76 + limeFringe)) * nonAccessoryGate;
  const naturalGMax = 0.52 * rLin + 0.48 * bLin;
  const linExcess = Math.max(0, gLin - naturalGMax);
  const relLinSpill = linExcess > 3e-3 ? linExcess / Math.max(0.035, gLin + 0.22 * rLin) : 0;
  const srgbOliveExcess = gs > bs + 0.05 ? Math.max(0, gs - (0.64 * rs + 0.36 * bs)) : 0;
  outScores.spillScore = Math.min(
    1,
    Math.max(
      outScores.greenScore * 1.35,
      relLinSpill * 1.18,
      srgbOliveExcess * 1.25
    )
  ) * nonAccessoryGate;
}
var UV_LOOKAHEAD_DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-0.7071, -0.7071],
  [0.7071, -0.7071],
  [-0.7071, 0.7071],
  [0.7071, 0.7071]
];
var UV_LOOKAHEAD_RADII = [4, 10, 18, 28];
function samplePigmentAndChroma(sampler, fallbackColor, u, v, out) {
  const scores = { greenScore: 0, spillScore: 0, accessoryScore: 0 };
  if (!sampler || sampler.width < 1 || sampler.height < 1) {
    out.r = Number.isFinite(fallbackColor.r) ? fallbackColor.r : 0.43;
    out.g = Number.isFinite(fallbackColor.g) ? fallbackColor.g : 0.31;
    out.b = Number.isFinite(fallbackColor.b) ? fallbackColor.b : 0.23;
    const rs2 = Math.pow(Math.max(0, out.r), 1 / 2.2);
    const gs2 = Math.pow(Math.max(0, out.g), 1 / 2.2);
    const bs2 = Math.pow(Math.max(0, out.b), 1 / 2.2);
    evaluateChromaAndSpillSrgb(rs2, gs2, bs2, out.r, out.g, out.b, scores);
    out.greenScore = scores.greenScore;
    out.spillScore = scores.spillScore;
    out.accessoryScore = scores.accessoryScore;
    out.cleanR = out.r;
    out.cleanG = out.g;
    out.cleanB = out.b;
    return;
  }
  const safeU = Number.isFinite(u) ? u : 0.5;
  const safeV = Number.isFinite(v) ? v : 0.5;
  const uu = (safeU % 1 + 1) % 1;
  const vvRaw = (safeV % 1 + 1) % 1;
  const vv = sampler.flipY ? 1 - vvRaw : vvRaw;
  const fx = uu * (sampler.width - 1);
  const fy = vv * (sampler.height - 1);
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(sampler.width - 1, x0 + 1);
  const y1 = Math.min(sampler.height - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const p00 = (y0 * sampler.width + x0) * 4;
  const p10 = (y0 * sampler.width + x1) * 4;
  const p01 = (y1 * sampler.width + x0) * 4;
  const p11 = (y1 * sampler.width + x1) * 4;
  const w00 = (1 - tx) * (1 - ty);
  const w10 = tx * (1 - ty);
  const w01 = (1 - tx) * ty;
  const w11 = tx * ty;
  const rByte = sampler.pixels[p00] * w00 + sampler.pixels[p10] * w10 + sampler.pixels[p01] * w01 + sampler.pixels[p11] * w11;
  const gByte = sampler.pixels[p00 + 1] * w00 + sampler.pixels[p10 + 1] * w10 + sampler.pixels[p01 + 1] * w01 + sampler.pixels[p11 + 1] * w11;
  const bByte = sampler.pixels[p00 + 2] * w00 + sampler.pixels[p10 + 2] * w10 + sampler.pixels[p01 + 2] * w01 + sampler.pixels[p11 + 2] * w11;
  const rLin = srgbByteToLinear(rByte);
  const gLin = srgbByteToLinear(gByte);
  const bLin = srgbByteToLinear(bByte);
  const rs = rByte / 255;
  const gs = gByte / 255;
  const bs = bByte / 255;
  evaluateChromaAndSpillSrgb(rs, gs, bs, rLin, gLin, bLin, scores);
  out.r = rLin;
  out.g = gLin;
  out.b = bLin;
  out.greenScore = scores.greenScore;
  out.spillScore = scores.spillScore;
  out.accessoryScore = scores.accessoryScore;
  let cleanR = rLin;
  let cleanG = gLin;
  let cleanB = bLin;
  if (scores.spillScore > 0.015 && scores.accessoryScore < 0.14) {
    let bestCost = scores.spillScore;
    const baseByteSum = rByte + gByte + bByte;
    const minValidByteSum = baseByteSum > 24 ? 16 : 4;
    const resScale = Math.max(
      0.5,
      Math.min(2, Math.max(sampler.width, sampler.height) / 1024)
    );
    const candScores = { greenScore: 0, spillScore: 0, accessoryScore: 0 };
    for (let ri = 0; ri < UV_LOOKAHEAD_RADII.length; ri++) {
      const step = Math.max(1, Math.round(UV_LOOKAHEAD_RADII[ri] * resScale));
      const distPenalty = ri * 0.012;
      for (let di = 0; di < UV_LOOKAHEAD_DIRS.length; di++) {
        const dir = UV_LOOKAHEAD_DIRS[di];
        const nx = Math.max(
          0,
          Math.min(sampler.width - 1, Math.round(fx + dir[0] * step))
        );
        const ny = Math.max(
          0,
          Math.min(sampler.height - 1, Math.round(fy + dir[1] * step))
        );
        const np = (ny * sampler.width + nx) * 4;
        const nr = sampler.pixels[np];
        const ng = sampler.pixels[np + 1];
        const nb = sampler.pixels[np + 2];
        if (nr + ng + nb < minValidByteSum) continue;
        const nRLin = srgbByteToLinear(nr);
        const nGLin = srgbByteToLinear(ng);
        const nBLin = srgbByteToLinear(nb);
        evaluateChromaAndSpillSrgb(
          nr / 255,
          ng / 255,
          nb / 255,
          nRLin,
          nGLin,
          nBLin,
          candScores
        );
        if (candScores.accessoryScore > 0.12) continue;
        const cost = candScores.spillScore + distPenalty;
        if (cost < bestCost) {
          bestCost = cost;
          cleanR = nRLin;
          cleanG = nGLin;
          cleanB = nBLin;
        }
      }
      if (bestCost < 0.025) break;
    }
  }
  out.cleanR = cleanR;
  out.cleanG = cleanG;
  out.cleanB = cleanB;
}
function extractIntermediateSurface(rawRoot, name = "model", targetHeight = 1.8) {
  rawRoot.updateMatrixWorld(true);
  const rawBox = new THREE5.Box3();
  const boxVertTmp = new THREE5.Vector3();
  rawRoot.traverse((obj) => {
    if (!(obj instanceof THREE5.Mesh) || !obj.geometry) return;
    const posAttr = obj.geometry.getAttribute("position");
    if (!posAttr) return;
    for (let i = 0; i < posAttr.count; i++) {
      boxVertTmp.fromBufferAttribute(posAttr, i).applyMatrix4(obj.matrixWorld);
      if (Number.isFinite(boxVertTmp.x) && Number.isFinite(boxVertTmp.y) && Number.isFinite(boxVertTmp.z)) {
        rawBox.expandByPoint(boxVertTmp);
      }
    }
  });
  if (rawBox.isEmpty() || !Number.isFinite(rawBox.min.x) || !Number.isFinite(rawBox.min.y) || !Number.isFinite(rawBox.min.z) || !Number.isFinite(rawBox.max.x) || !Number.isFinite(rawBox.max.y) || !Number.isFinite(rawBox.max.z)) {
    rawBox.set(new THREE5.Vector3(-0.5, 0, -0.5), new THREE5.Vector3(0.5, 1, 0.5));
  }
  const rawSize = rawBox.getSize(new THREE5.Vector3());
  const rawCenter = rawBox.getCenter(new THREE5.Vector3());
  const safeTargetHeight = Number.isFinite(targetHeight) && targetHeight > 1e-4 ? targetHeight : 1.8;
  const maxDim = Math.max(1e-3, rawSize.x, rawSize.y, rawSize.z);
  const normScale = safeTargetHeight / maxDim;
  const offsetX = -rawCenter.x;
  const offsetY = -rawBox.min.y;
  const offsetZ = -rawCenter.z;
  const normMatrix = new THREE5.Matrix4().makeScale(normScale, normScale, normScale).multiply(new THREE5.Matrix4().makeTranslation(offsetX, offsetY, offsetZ));
  const normalizedSourceGroup = new THREE5.Group();
  normalizedSourceGroup.add(rawRoot.clone(true));
  normalizedSourceGroup.position.set(
    offsetX * normScale,
    offsetY * normScale,
    offsetZ * normScale
  );
  normalizedSourceGroup.scale.setScalar(normScale);
  normalizedSourceGroup.updateMatrixWorld(true);
  const samplers = [];
  const fallbackColors = [];
  const meshEntries = [];
  const texCache = /* @__PURE__ */ new Map();
  rawRoot.traverse((obj) => {
    if (!(obj instanceof THREE5.Mesh) || !obj.geometry) return;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    let tex = null;
    let fallbackColor = new THREE5.Color("#6e4e3a");
    if (mat && "map" in mat && mat.map instanceof THREE5.Texture) {
      tex = mat.map;
    }
    if (mat && "color" in mat && mat.color instanceof THREE5.Color) {
      fallbackColor = mat.color.clone();
    }
    let sampler = null;
    if (tex) {
      if (texCache.has(tex)) {
        sampler = texCache.get(tex) ?? null;
      } else {
        sampler = extractTexturePixelBuffer(tex);
        texCache.set(tex, sampler);
      }
    }
    const samplerIdx = samplers.length;
    samplers.push(sampler);
    fallbackColors.push(fallbackColor);
    const worldMat = new THREE5.Matrix4().multiplyMatrices(
      normMatrix,
      obj.matrixWorld
    );
    const normalMat = new THREE5.Matrix3().getNormalMatrix(worldMat);
    meshEntries.push({
      geometry: obj.geometry,
      worldMat,
      normalMat,
      samplerIdx
    });
  });
  const vertPos = [];
  const vertNorm = [];
  const vertUV = [];
  const vertGreen = [];
  const triRaw = [];
  const triWelded = [];
  const triSampler = [];
  const weldMap = /* @__PURE__ */ new Map();
  const weldedPos = [];
  const weldedNormSum = [];
  const weldQuant = 750;
  const vTmp = new THREE5.Vector3();
  const nTmp = new THREE5.Vector3();
  const cOut = { r: 0, g: 0, b: 0, greenScore: 0 };
  const boundsMin = new THREE5.Vector3(Infinity, Infinity, Infinity);
  const boundsMax = new THREE5.Vector3(-Infinity, -Infinity, -Infinity);
  for (const entry of meshEntries) {
    const geo = entry.geometry;
    const posAttr = geo.getAttribute("position");
    if (!posAttr) continue;
    const normAttr = geo.getAttribute("normal");
    const uvAttr = geo.getAttribute("uv");
    const indexAttr = geo.getIndex();
    const baseRaw = vertPos.length / 3;
    const rawToWelded = new Uint32Array(posAttr.count);
    const validVertex = new Uint8Array(posAttr.count);
    const sampler = samplers[entry.samplerIdx];
    const fbColor = fallbackColors[entry.samplerIdx];
    for (let i = 0; i < posAttr.count; i++) {
      vTmp.fromBufferAttribute(posAttr, i).applyMatrix4(entry.worldMat);
      const isPosFinite = Number.isFinite(vTmp.x) && Number.isFinite(vTmp.y) && Number.isFinite(vTmp.z);
      if (isPosFinite) {
        validVertex[i] = 1;
        boundsMin.min(vTmp);
        boundsMax.max(vTmp);
      } else {
        vTmp.set(0, 0, 0);
      }
      if (normAttr) {
        nTmp.fromBufferAttribute(normAttr, i).applyMatrix3(entry.normalMat);
        if (!Number.isFinite(nTmp.x) || !Number.isFinite(nTmp.y) || !Number.isFinite(nTmp.z) || nTmp.lengthSq() < 1e-12) {
          nTmp.set(0, 1, 0);
        } else {
          nTmp.normalize();
        }
      } else {
        nTmp.set(0, 1, 0);
      }
      const rawU = uvAttr ? uvAttr.getX(i) : 0.5;
      const rawV = uvAttr ? uvAttr.getY(i) : 0.5;
      const u = Number.isFinite(rawU) ? rawU : 0.5;
      const v = Number.isFinite(rawV) ? rawV : 0.5;
      samplePigmentAndChroma(sampler, fbColor, u, v, cOut);
      vertPos.push(vTmp.x, vTmp.y, vTmp.z);
      vertNorm.push(nTmp.x, nTmp.y, nTmp.z);
      vertUV.push(u, v);
      vertGreen.push(cOut.greenScore);
      const key = `${Math.round(vTmp.x * weldQuant)}_${Math.round(
        vTmp.y * weldQuant
      )}_${Math.round(vTmp.z * weldQuant)}`;
      let wIdx = weldMap.get(key);
      if (wIdx === void 0) {
        wIdx = weldedPos.length / 3;
        weldMap.set(key, wIdx);
        weldedPos.push(vTmp.x, vTmp.y, vTmp.z);
        weldedNormSum.push(nTmp.x, nTmp.y, nTmp.z);
      } else {
        weldedNormSum[wIdx * 3] += nTmp.x;
        weldedNormSum[wIdx * 3 + 1] += nTmp.y;
        weldedNormSum[wIdx * 3 + 2] += nTmp.z;
      }
      rawToWelded[i] = wIdx;
    }
    const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);
    for (let t = 0; t < triCount; t++) {
      const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
      const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;
      if (!Number.isInteger(i0) || !Number.isInteger(i1) || !Number.isInteger(i2) || i0 < 0 || i1 < 0 || i2 < 0 || i0 >= posAttr.count || i1 >= posAttr.count || i2 >= posAttr.count || !validVertex[i0] || !validVertex[i1] || !validVertex[i2]) {
        continue;
      }
      triRaw.push(baseRaw + i0, baseRaw + i1, baseRaw + i2);
      triWelded.push(rawToWelded[i0], rawToWelded[i1], rawToWelded[i2]);
      triSampler.push(entry.samplerIdx);
    }
  }
  if (boundsMin.x === Infinity) {
    boundsMin.set(-0.5, 0, -0.5);
    boundsMax.set(0.5, safeTargetHeight, 0.5);
  }
  const center = boundsMin.clone().add(boundsMax).multiplyScalar(0.5);
  const W = weldedPos.length / 3;
  const weldedRawNormals = new Float32Array(W * 3);
  for (let i = 0; i < W; i++) {
    const nx = weldedNormSum[i * 3];
    const ny = weldedNormSum[i * 3 + 1];
    const nz = weldedNormSum[i * 3 + 2];
    const len = Math.hypot(nx, ny, nz) || 1;
    weldedRawNormals[i * 3] = nx / len;
    weldedRawNormals[i * 3 + 1] = ny / len;
    weldedRawNormals[i * 3 + 2] = nz / len;
  }
  return {
    name,
    normalizationScale: normScale,
    normalizationOffset: [offsetX, offsetY, offsetZ],
    boundsMin,
    boundsMax,
    center,
    normalizedSourceGroup,
    rawPositions: new Float32Array(vertPos),
    rawNormals: new Float32Array(vertNorm),
    rawUVs: new Float32Array(vertUV),
    rawGreenScores: new Float32Array(vertGreen),
    triRawIndices: new Uint32Array(triRaw),
    triWeldedIndices: new Uint32Array(triWelded),
    triSamplerIndex: new Int32Array(triSampler),
    weldedPositions: new Float32Array(weldedPos),
    weldedRawNormals,
    samplers,
    fallbackColors
  };
}

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/stages/2_flowFieldSolver.ts
function sampleUVStreakTangent(sampler, u, v, out) {
  out.du = 0;
  out.dv = 0;
  out.confidence = 0;
  if (!sampler || sampler.width < 5 || sampler.height < 5 || !Number.isFinite(u) || !Number.isFinite(v)) {
    return;
  }
  const uu = (u % 1 + 1) % 1;
  const vvRaw = (v % 1 + 1) % 1;
  const vv = sampler.flipY ? 1 - vvRaw : vvRaw;
  const cx = Math.max(
    2,
    Math.min(sampler.width - 3, Math.round(uu * (sampler.width - 1)))
  );
  const cy = Math.max(
    2,
    Math.min(sampler.height - 3, Math.round(vv * (sampler.height - 1)))
  );
  const w = sampler.width;
  const L = sampler.luma;
  let jxx = 0;
  let jxy = 0;
  let jyy = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      const gx = -L[(y - 1) * w + (x - 1)] + L[(y - 1) * w + (x + 1)] - 2 * L[y * w + (x - 1)] + 2 * L[y * w + (x + 1)] - L[(y + 1) * w + (x - 1)] + L[(y + 1) * w + (x + 1)];
      const gy = -L[(y - 1) * w + (x - 1)] - 2 * L[(y - 1) * w + x] - L[(y - 1) * w + (x + 1)] + L[(y + 1) * w + (x - 1)] + 2 * L[(y + 1) * w + x] + L[(y + 1) * w + (x + 1)];
      jxx += gx * gx;
      jxy += gx * gy;
      jyy += gy * gy;
    }
  }
  const trace = jxx + jyy;
  if (trace < 1e-5) return;
  const diff = jxx - jyy;
  const disc = Math.sqrt(diff * diff + 4 * jxy * jxy);
  const lambda1 = 0.5 * (trace + disc);
  const lambda2 = 0.5 * (trace - disc);
  const coherence = (lambda1 - lambda2) / (trace + 1e-6);
  if (coherence < 0.12) return;
  let ex = jxy;
  let ey = lambda2 - jxx;
  const len = Math.hypot(ex, ey);
  if (len < 1e-7) {
    ex = 1;
    ey = 0;
  } else {
    ex /= len;
    ey /= len;
  }
  out.du = ex;
  out.dv = sampler.flipY ? -ey : ey;
  out.confidence = Math.min(1, coherence * 1.35);
}
function solveSurfaceFlowField(mesh) {
  const W = mesh.weldedPositions.length / 3;
  const totalTriangles = mesh.triWeldedIndices.length / 3;
  const neighbors = Array.from({ length: W }, () => []);
  const link = (a, b) => {
    if (a === b) return;
    const la = neighbors[a];
    if (la.length < 18 && !la.includes(b)) la.push(b);
    const lb = neighbors[b];
    if (lb.length < 18 && !lb.includes(a)) lb.push(a);
  };
  for (let t = 0; t < totalTriangles; t++) {
    const w0 = mesh.triWeldedIndices[t * 3];
    const w1 = mesh.triWeldedIndices[t * 3 + 1];
    const w2 = mesh.triWeldedIndices[t * 3 + 2];
    link(w0, w1);
    link(w1, w2);
    link(w2, w0);
  }
  let proxyNorm = new Float32Array(mesh.weldedRawNormals);
  let scratchNorm = new Float32Array(W * 3);
  for (let pass = 0; pass < 5; pass++) {
    for (let i = 0; i < W; i++) {
      let sx = proxyNorm[i * 3] * 1.5;
      let sy = proxyNorm[i * 3 + 1] * 1.5;
      let sz = proxyNorm[i * 3 + 2] * 1.5;
      const nb = neighbors[i];
      for (let k = 0; k < nb.length; k++) {
        const j = nb[k];
        sx += proxyNorm[j * 3];
        sy += proxyNorm[j * 3 + 1];
        sz += proxyNorm[j * 3 + 2];
      }
      const len = Math.hypot(sx, sy, sz) || 1;
      scratchNorm[i * 3] = sx / len;
      scratchNorm[i * 3 + 1] = sy / len;
      scratchNorm[i * 3 + 2] = sz / len;
    }
    const tmp = proxyNorm;
    proxyNorm = scratchNorm;
    scratchNorm = tmp;
  }
  const weldedCavity = new Float32Array(W);
  let weldedFlow = new Float32Array(W * 3);
  const heightSpan = Math.max(0.01, mesh.boundsMax.y - mesh.boundsMin.y);
  const crownX = mesh.center.x;
  const crownY = mesh.boundsMin.y + heightSpan * 0.91;
  const crownZ = mesh.center.z - (mesh.boundsMax.z - mesh.boundsMin.z) * 0.08;
  for (let i = 0; i < W; i++) {
    const px = mesh.weldedPositions[i * 3];
    const py = mesh.weldedPositions[i * 3 + 1];
    const pz = mesh.weldedPositions[i * 3 + 2];
    const rnx = mesh.weldedRawNormals[i * 3];
    const rny = mesh.weldedRawNormals[i * 3 + 1];
    const rnz = mesh.weldedRawNormals[i * 3 + 2];
    const pnx = proxyNorm[i * 3];
    const pny = proxyNorm[i * 3 + 1];
    const pnz = proxyNorm[i * 3 + 2];
    let ux = 0, uy = 1, uz = 0;
    if (Math.abs(pny) > 0.92) {
      ux = 1;
      uy = 0;
      uz = 0;
    }
    let t1x = uy * pnz - uz * pny;
    let t1y = uz * pnx - ux * pnz;
    let t1z = ux * pny - uy * pnx;
    const t1Len = Math.hypot(t1x, t1y, t1z) || 1;
    t1x /= t1Len;
    t1y /= t1Len;
    t1z /= t1Len;
    const t2x = pny * t1z - pnz * t1y;
    const t2y = pnz * t1x - pnx * t1z;
    const t2z = pnx * t1y - pny * t1x;
    const yNorm = (py - mesh.boundsMin.y) / heightSpan;
    let gx;
    let gy;
    let gz;
    if (yNorm > 0.68) {
      const dx = px - crownX;
      const dy = py - crownY;
      const dz = pz - crownZ;
      const dLen = Math.hypot(dx, dy, dz) || 1;
      gx = dx / dLen * 0.58;
      gy = dy / dLen * 0.42 - 0.85;
      gz = dz / dLen * 0.58;
    } else {
      gx = 0;
      gy = -0.97;
      gz = pz >= mesh.center.z ? 0.12 : -0.06;
    }
    const gDotN = gx * pnx + gy * pny + gz * pnz;
    gx -= gDotN * pnx;
    gy -= gDotN * pny;
    gz -= gDotN * pnz;
    const gLen = Math.hypot(gx, gy, gz);
    if (gLen > 1e-5) {
      gx /= gLen;
      gy /= gLen;
      gz /= gLen;
    } else {
      gx = t1x;
      gy = t1y;
      gz = t1z;
    }
    const nb = neighbors[i];
    let cxx = 0, cxy = 0, cyy = 0;
    let cavSum = 0;
    for (let k = 0; k < nb.length; k++) {
      const j = nb[k];
      const dnx = mesh.weldedRawNormals[j * 3] - rnx;
      const dny = mesh.weldedRawNormals[j * 3 + 1] - rny;
      const dnz = mesh.weldedRawNormals[j * 3 + 2] - rnz;
      const u1 = dnx * t1x + dny * t1y + dnz * t1z;
      const u2 = dnx * t2x + dny * t2y + dnz * t2z;
      cxx += u1 * u1;
      cxy += u1 * u2;
      cyy += u2 * u2;
      const dpx = mesh.weldedPositions[j * 3] - px;
      const dpy = mesh.weldedPositions[j * 3 + 1] - py;
      const dpz = mesh.weldedPositions[j * 3 + 2] - pz;
      const dpLen = Math.hypot(dpx, dpy, dpz) || 1;
      cavSum += (dpx * rnx + dpy * rny + dpz * rnz) / dpLen;
    }
    if (nb.length > 0) {
      weldedCavity[i] = Math.max(
        0,
        Math.min(1, cavSum / nb.length * 2.4 + 0.15)
      );
    }
    let fx = gx, fy = gy, fz = gz;
    const trace = cxx + cyy;
    if (trace > 1e-5) {
      const diff = cxx - cyy;
      const disc = Math.sqrt(diff * diff + 4 * cxy * cxy);
      const l1 = 0.5 * (trace + disc);
      const l2 = 0.5 * (trace - disc);
      const ridgeAniso = Math.min(1, (l1 - l2) / (trace + 1e-6) * 1.4);
      if (ridgeAniso > 0.1) {
        let e1 = cxy;
        let e2 = l2 - cxx;
        const eLen = Math.hypot(e1, e2);
        if (eLen > 1e-6) {
          e1 /= eLen;
          e2 /= eLen;
          let rx = t1x * e1 + t2x * e2;
          let ry = t1y * e1 + t2y * e2;
          let rz = t1z * e1 + t2z * e2;
          if (rx * gx + ry * gy + rz * gz < 0) {
            rx = -rx;
            ry = -ry;
            rz = -rz;
          }
          const w = ridgeAniso * 0.72;
          fx = fx * (1 - w) + rx * w;
          fy = fy * (1 - w) + ry * w;
          fz = fz * (1 - w) + rz * w;
          const fl = Math.hypot(fx, fy, fz) || 1;
          fx /= fl;
          fy /= fl;
          fz /= fl;
        }
      }
    }
    weldedFlow[i * 3] = fx;
    weldedFlow[i * 3 + 1] = fy;
    weldedFlow[i * 3 + 2] = fz;
  }
  let nextFlow = new Float32Array(W * 3);
  for (let pass = 0; pass < 5; pass++) {
    for (let i = 0; i < W; i++) {
      let sx = weldedFlow[i * 3] * 1.5;
      let sy = weldedFlow[i * 3 + 1] * 1.5;
      let sz = weldedFlow[i * 3 + 2] * 1.5;
      const nb = neighbors[i];
      for (let k = 0; k < nb.length; k++) {
        const j = nb[k];
        sx += weldedFlow[j * 3];
        sy += weldedFlow[j * 3 + 1];
        sz += weldedFlow[j * 3 + 2];
      }
      const pnx = proxyNorm[i * 3];
      const pny = proxyNorm[i * 3 + 1];
      const pnz = proxyNorm[i * 3 + 2];
      const d = sx * pnx + sy * pny + sz * pnz;
      sx -= d * pnx;
      sy -= d * pny;
      sz -= d * pnz;
      const len = Math.hypot(sx, sy, sz) || 1;
      nextFlow[i * 3] = sx / len;
      nextFlow[i * 3 + 1] = sy / len;
      nextFlow[i * 3 + 2] = sz / len;
    }
    const tmp = weldedFlow;
    weldedFlow = nextFlow;
    nextFlow = tmp;
  }
  const samples = new Array(totalTriangles);
  let chromaCount = 0;
  const cOut = {
    r: 0.3,
    g: 0.2,
    b: 0.15,
    cleanR: 0.3,
    cleanG: 0.2,
    cleanB: 0.15,
    greenScore: 0,
    spillScore: 0,
    accessoryScore: 0
  };
  const qSample = {
    r: 0.3,
    g: 0.2,
    b: 0.15,
    cleanR: 0.3,
    cleanG: 0.2,
    cleanB: 0.15,
    greenScore: 0,
    spillScore: 0,
    accessoryScore: 0
  };
  const qRawR = new Float32Array(7);
  const qRawG = new Float32Array(7);
  const qRawB = new Float32Array(7);
  const qCleanR = new Float32Array(7);
  const qCleanG = new Float32Array(7);
  const qCleanB = new Float32Array(7);
  const qSpills = new Float32Array(7);
  const qAccs = new Float32Array(7);
  const quadUV = new Float32Array(14);
  const uvDir = { du: 0, dv: 0, confidence: 0 };
  for (let t = 0; t < totalTriangles; t++) {
    const r0 = mesh.triRawIndices[t * 3];
    const r1 = mesh.triRawIndices[t * 3 + 1];
    const r2 = mesh.triRawIndices[t * 3 + 2];
    const w0 = mesh.triWeldedIndices[t * 3];
    const w1 = mesh.triWeldedIndices[t * 3 + 1];
    const w2 = mesh.triWeldedIndices[t * 3 + 2];
    const ax = mesh.rawPositions[r0 * 3], ay = mesh.rawPositions[r0 * 3 + 1], az = mesh.rawPositions[r0 * 3 + 2];
    const bx = mesh.rawPositions[r1 * 3], by = mesh.rawPositions[r1 * 3 + 1], bz = mesh.rawPositions[r1 * 3 + 2];
    const cx = mesh.rawPositions[r2 * 3], cy = mesh.rawPositions[r2 * 3 + 1], cz = mesh.rawPositions[r2 * 3 + 2];
    const px = (ax + bx + cx) / 3;
    const py = (ay + by + cy) / 3;
    const pz = (az + bz + cz) / 3;
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    const crx = e1y * e2z - e1z * e2y;
    const cry = e1z * e2x - e1x * e2z;
    const crz = e1x * e2y - e1y * e2x;
    const area = Math.hypot(crx, cry, crz) * 0.5;
    let nx = (mesh.rawNormals[r0 * 3] + mesh.rawNormals[r1 * 3] + mesh.rawNormals[r2 * 3]) / 3;
    let ny = (mesh.rawNormals[r0 * 3 + 1] + mesh.rawNormals[r1 * 3 + 1] + mesh.rawNormals[r2 * 3 + 1]) / 3;
    let nz = (mesh.rawNormals[r0 * 3 + 2] + mesh.rawNormals[r1 * 3 + 2] + mesh.rawNormals[r2 * 3 + 2]) / 3;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;
    let pnx = (proxyNorm[w0 * 3] + proxyNorm[w1 * 3] + proxyNorm[w2 * 3]) / 3;
    let pny = (proxyNorm[w0 * 3 + 1] + proxyNorm[w1 * 3 + 1] + proxyNorm[w2 * 3 + 1]) / 3;
    let pnz = (proxyNorm[w0 * 3 + 2] + proxyNorm[w1 * 3 + 2] + proxyNorm[w2 * 3 + 2]) / 3;
    const pnl = Math.hypot(pnx, pny, pnz) || 1;
    pnx /= pnl;
    pny /= pnl;
    pnz /= pnl;
    let fgx = (weldedFlow[w0 * 3] + weldedFlow[w1 * 3] + weldedFlow[w2 * 3]) / 3;
    let fgy = (weldedFlow[w0 * 3 + 1] + weldedFlow[w1 * 3 + 1] + weldedFlow[w2 * 3 + 1]) / 3;
    let fgz = (weldedFlow[w0 * 3 + 2] + weldedFlow[w1 * 3 + 2] + weldedFlow[w2 * 3 + 2]) / 3;
    const fgl = Math.hypot(fgx, fgy, fgz) || 1;
    fgx /= fgl;
    fgy /= fgl;
    fgz /= fgl;
    const u0 = mesh.rawUVs[r0 * 2], v0 = mesh.rawUVs[r0 * 2 + 1];
    const u1 = mesh.rawUVs[r1 * 2], v1 = mesh.rawUVs[r1 * 2 + 1];
    const u2 = mesh.rawUVs[r2 * 2], v2 = mesh.rawUVs[r2 * 2 + 1];
    const cu = (u0 + u1 + u2) / 3;
    const cv = (v0 + v1 + v2) / 3;
    const sIdx = mesh.triSamplerIndex[t];
    const sampler = mesh.samplers[sIdx];
    const fbColor = mesh.fallbackColors[sIdx];
    let ftx = fgx, fty = fgy, ftz = fgz;
    sampleUVStreakTangent(sampler, cu, cv, uvDir);
    if (uvDir.confidence > 0.12) {
      const du1 = u1 - u0, dv1 = v1 - v0;
      const du2 = u2 - u0, dv2 = v2 - v0;
      const det = du1 * dv2 - dv1 * du2;
      if (Math.abs(det) > 1e-8) {
        const invDet = 1 / det;
        const dPduX = (e1x * dv2 - e2x * dv1) * invDet;
        const dPduY = (e1y * dv2 - e2y * dv1) * invDet;
        const dPduZ = (e1z * dv2 - e2z * dv1) * invDet;
        const dPdvX = (e2x * du1 - e1x * du2) * invDet;
        const dPdvY = (e2y * du1 - e1y * du2) * invDet;
        const dPdvZ = (e2z * du1 - e1z * du2) * invDet;
        let tx = dPduX * uvDir.du + dPdvX * uvDir.dv;
        let ty = dPduY * uvDir.du + dPdvY * uvDir.dv;
        let tz = dPduZ * uvDir.du + dPdvZ * uvDir.dv;
        const tDotN = tx * pnx + ty * pny + tz * pnz;
        tx -= tDotN * pnx;
        ty -= tDotN * pny;
        tz -= tDotN * pnz;
        const tl = Math.hypot(tx, ty, tz);
        if (tl > 1e-5) {
          tx /= tl;
          ty /= tl;
          tz /= tl;
          if (tx * fgx + ty * fgy + tz * fgz < 0) {
            tx = -tx;
            ty = -ty;
            tz = -tz;
          }
          const uvW = Math.min(0.95, 0.36 + uvDir.confidence * 0.64);
          ftx = fgx * (1 - uvW) + tx * uvW;
          fty = fgy * (1 - uvW) + ty * uvW;
          ftz = fgz * (1 - uvW) + tz * uvW;
          const ftl = Math.hypot(ftx, fty, ftz) || 1;
          ftx /= ftl;
          fty /= ftl;
          ftz /= ftl;
        }
      }
    }
    quadUV[0] = cu;
    quadUV[1] = cv;
    quadUV[2] = u0;
    quadUV[3] = v0;
    quadUV[4] = u1;
    quadUV[5] = v1;
    quadUV[6] = u2;
    quadUV[7] = v2;
    quadUV[8] = (u0 + u1) * 0.5;
    quadUV[9] = (v0 + v1) * 0.5;
    quadUV[10] = (u1 + u2) * 0.5;
    quadUV[11] = (v1 + v2) * 0.5;
    quadUV[12] = (u2 + u0) * 0.5;
    quadUV[13] = (v2 + v0) * 0.5;
    samplePigmentAndChroma(sampler, fbColor, cu, cv, cOut);
    let sumGScore = cOut.greenScore * 1.4;
    let sumAccScore = (cOut.accessoryScore ?? 0) * 1.4;
    let sumGW = 1.4;
    let maxG = Math.max(
      cOut.greenScore,
      mesh.rawGreenScores[r0],
      mesh.rawGreenScores[r1],
      mesh.rawGreenScores[r2]
    );
    let maxAcc = cOut.accessoryScore ?? 0;
    let greenHitCount = cOut.greenScore > 0.11 ? 1 : 0;
    let accHitCount = (cOut.accessoryScore ?? 0) > 0.14 ? 1 : 0;
    qRawR[0] = cOut.r;
    qRawG[0] = cOut.g;
    qRawB[0] = cOut.b;
    qCleanR[0] = cOut.cleanR ?? cOut.r;
    qCleanG[0] = cOut.cleanG ?? cOut.g;
    qCleanB[0] = cOut.cleanB ?? cOut.b;
    qSpills[0] = cOut.spillScore ?? 0;
    qAccs[0] = cOut.accessoryScore ?? 0;
    let minSpill = qSpills[0];
    let avgSpillSum = qSpills[0];
    for (let q = 1; q < 7; q++) {
      samplePigmentAndChroma(
        sampler,
        fbColor,
        quadUV[q * 2],
        quadUV[q * 2 + 1],
        qSample
      );
      const qG = qSample.greenScore;
      const qSpill = qSample.spillScore ?? 0;
      const qAcc = qSample.accessoryScore ?? 0;
      const qAreaW = q <= 3 ? 0.85 : 1.05;
      sumGScore += qG * qAreaW;
      sumAccScore += qAcc * qAreaW;
      sumGW += qAreaW;
      if (qG > maxG) maxG = qG;
      if (qAcc > maxAcc) maxAcc = qAcc;
      if (qG > 0.11) greenHitCount++;
      if (qAcc > 0.14) accHitCount++;
      if (qSpill < minSpill) minSpill = qSpill;
      avgSpillSum += qSpill;
      qRawR[q] = qSample.r;
      qRawG[q] = qSample.g;
      qRawB[q] = qSample.b;
      qCleanR[q] = qSample.cleanR ?? qSample.r;
      qCleanG[q] = qSample.cleanG ?? qSample.g;
      qCleanB[q] = qSample.cleanB ?? qSample.b;
      qSpills[q] = qSpill;
      qAccs[q] = qAcc;
    }
    const avgAcc = sumAccScore / sumGW;
    const accMajorityBoost = accHitCount >= 5 ? 0.12 : accHitCount >= 4 ? 0.06 : 0;
    const accessoryScore = Math.min(
      1,
      avgAcc * 0.66 + maxAcc * 0.34 + accMajorityBoost * maxAcc
    );
    const isMajorityAccessory = accHitCount >= 4 || avgAcc >= 0.22;
    let rawRSum = 0, rawGSum = 0, rawBSum = 0, cleanRSum = 0, cleanGSum = 0, cleanBSum = 0, colWSum = 0;
    for (let q = 0; q < 7; q++) {
      const qSpill = qSpills[q];
      const qAcc = qAccs[q];
      const baseW = q === 0 ? 1 : q <= 3 ? 0.9 : 1;
      const penalty = isMajorityAccessory ? Math.max(0, 0.65 - qAcc) + qSpill * 0.5 : Math.max(qSpill, qAcc * 1.35);
      const wCol = baseW / (8e-4 + penalty * penalty * penalty + penalty * 0.08);
      rawRSum += qRawR[q] * wCol;
      rawGSum += qRawG[q] * wCol;
      rawBSum += qRawB[q] * wCol;
      cleanRSum += qCleanR[q] * wCol;
      cleanGSum += qCleanG[q] * wCol;
      cleanBSum += qCleanB[q] * wCol;
      colWSum += wCol;
    }
    const avgG = sumGScore / sumGW;
    const majorityBoost = greenHitCount >= 5 ? 0.1 : greenHitCount >= 4 ? 0.045 : 0;
    const greenScore = Math.min(
      1,
      avgG * 0.64 + maxG * 0.36 + majorityBoost * maxG
    );
    if (greenScore > 0.14) chromaCount++;
    const invColW = 1 / Math.max(1e-8, colWSum);
    const triRawR = rawRSum * invColW;
    const triRawG = rawGSum * invColW;
    const triRawB = rawBSum * invColW;
    const triCleanR = cleanRSum * invColW;
    const triCleanG = cleanGSum * invColW;
    const triCleanB = cleanBSum * invColW;
    const greenSpill = Math.min(1, minSpill * 0.45 + avgSpillSum / 7 * 0.55);
    const cavity = (weldedCavity[w0] + weldedCavity[w1] + weldedCavity[w2]) / 3;
    const yNorm = Math.max(0, Math.min(1, (py - mesh.boundsMin.y) / heightSpan));
    samples[t] = {
      px,
      py,
      pz,
      ax,
      ay,
      az,
      bx,
      by,
      bz,
      cx,
      cy,
      cz,
      nx,
      ny,
      nz,
      pnx,
      pny,
      pnz,
      fgx,
      fgy,
      fgz,
      ftx,
      fty,
      ftz,
      cr: triRawR,
      cg: triRawG,
      cb: triRawB,
      cleanCr: triCleanR,
      cleanCg: triCleanG,
      cleanCb: triCleanB,
      greenScore,
      greenSpill,
      accessoryScore,
      area,
      cavity,
      yNorm
    };
  }
  return {
    name: mesh.name,
    totalTriangles,
    hasChromaKeyMask: totalTriangles > 0 && chromaCount / totalTriangles > 0.04,
    normalizationScale: mesh.normalizationScale,
    normalizationOffset: mesh.normalizationOffset,
    boundsMin: mesh.boundsMin,
    boundsMax: mesh.boundsMax,
    center: mesh.center,
    samples,
    rawPositions: mesh.rawPositions,
    rawNormals: mesh.rawNormals,
    triRawIndices: mesh.triRawIndices,
    triWeldedIndices: mesh.triWeldedIndices,
    weldedPositions: mesh.weldedPositions,
    normalizedSourceGroup: mesh.normalizedSourceGroup
  };
}

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/stages/3_regionSegmenter.ts
import * as THREE8 from "three";

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/stages/3a_semanticClassifier.ts
import * as THREE6 from "three";
function resolveRequestedSemantics(config) {
  const characterArchetype = config.characterArchetype ?? "auto";
  let hairstyleType = config.hairstyleType ?? "auto";
  let facialHairMode = config.facialHairMode ?? "auto";
  let useChromaKey = config.useChromaKey ?? true;
  if (config.regionMode) {
    if (config.regionMode === "entireMesh") {
      useChromaKey = false;
    } else if (config.regionMode === "hairOnly" && hairstyleType === "auto" && facialHairMode === "auto") {
      facialHairMode = "none";
    } else if (config.regionMode === "beardOnly" && hairstyleType === "auto" && facialHairMode === "auto") {
      hairstyleType = "none";
      facialHairMode = "mustacheAndBeard";
    }
  }
  if (config.chromaThreshold <= 5e-3) {
    useChromaKey = false;
  }
  return { characterArchetype, hairstyleType, facialHairMode, useChromaKey };
}
function resolveZoneToggle(toggle, fallback) {
  if (toggle === "on") return true;
  if (toggle === "off") return false;
  return fallback;
}
function resolveAccessoryKeying(surface, config, chromaActive) {
  const { samples, totalTriangles } = surface;
  const threshold = THREE6.MathUtils.clamp(
    config.accessoryThreshold ?? 0.16,
    0.04,
    0.85
  );
  const wantAccessoryKey = (config.useAccessoryKey ?? true) && (config.accessoryThreshold ?? 0.16) > 5e-3;
  let melaninHairAreaPre = 0;
  let candidateAccessoryAreaPre = 0;
  if (wantAccessoryKey) {
    for (let t = 0; t < totalTriangles; t++) {
      const s = samples[t];
      if (s.area < 1e-9) continue;
      if (chromaActive && s.greenScore > config.chromaThreshold) continue;
      if ((s.accessoryScore ?? 0) >= threshold) {
        candidateAccessoryAreaPre += s.area;
      } else {
        melaninHairAreaPre += s.area;
      }
    }
  }
  const active = wantAccessoryKey && candidateAccessoryAreaPre > 1e-7 && melaninHairAreaPre > 1e-6 && candidateAccessoryAreaPre < 0.45 * (melaninHairAreaPre + candidateAccessoryAreaPre);
  return { threshold, active };
}
function analyzeHairSemantics(surface, config, options = {}) {
  const { samples, totalTriangles, boundsMin, boundsMax, center, rawPositions, triRawIndices } = surface;
  const { characterArchetype, hairstyleType, facialHairMode, useChromaKey } = resolveRequestedSemantics(config);
  const widthSpan = Math.max(0.05, boundsMax.x - boundsMin.x);
  const heightSpan = Math.max(0.05, boundsMax.y - boundsMin.y);
  const depthSpan = Math.max(0.05, boundsMax.z - boundsMin.z);
  const chromaActive = useChromaKey && surface.hasChromaKeyMask;
  const greenValues = [];
  let hairRefR = 0, hairRefG = 0, hairRefB = 0, hairRefW = 0;
  let fallbackHairR = 0, fallbackHairG = 0, fallbackHairB = 0, fallbackHairW = 0;
  let skinKeyR = 0, skinKeyG = 0, skinKeyB = 0, skinKeyW = 0;
  const domeMinY = boundsMax.y - heightSpan * 0.3;
  let domeMinX = Infinity, domeMaxX = -Infinity, domeMinZ = Infinity, domeMaxZ = -Infinity;
  for (let t = 0; t < totalTriangles; t++) {
    const s = samples[t];
    if (s.area < 1e-9) continue;
    if (s.py >= domeMinY) {
      if (s.px < domeMinX) domeMinX = s.px;
      if (s.px > domeMaxX) domeMaxX = s.px;
      if (s.pz < domeMinZ) domeMinZ = s.pz;
      if (s.pz > domeMaxZ) domeMaxZ = s.pz;
    }
    if (s.greenScore > 0.08) {
      greenValues.push(s.greenScore);
      if (s.greenScore > 0.16) {
        const kw = s.area * s.greenScore;
        skinKeyR += s.cr * kw;
        skinKeyG += s.cg * kw;
        skinKeyB += s.cb * kw;
        skinKeyW += kw;
      }
    } else if (s.greenScore < 0.045 && (s.accessoryScore ?? 0) < 0.14 && s.yNorm > 0.6) {
      const spill = s.greenSpill ?? 0;
      const isCleanMelanin = !chromaActive || spill < 0.045 && s.cg <= 0.54 * s.cr + 0.46 * s.cb + 4e-3;
      if (isCleanMelanin) {
        hairRefR += s.cr * s.area;
        hairRefG += s.cg * s.area;
        hairRefB += s.cb * s.area;
        hairRefW += s.area;
      } else {
        const cR = s.cleanCr ?? s.cr;
        const cG = Math.min(s.cleanCg ?? s.cg, 0.48 * cR + 0.44 * (s.cleanCb ?? s.cb));
        const cB = s.cleanCb ?? s.cb;
        fallbackHairR += cR * s.area;
        fallbackHairG += cG * s.area;
        fallbackHairB += cB * s.area;
        fallbackHairW += s.area;
      }
    }
  }
  if (domeMinX > domeMaxX) {
    domeMinX = boundsMin.x;
    domeMaxX = boundsMax.x;
    domeMinZ = boundsMin.z;
    domeMaxZ = boundsMax.z;
  }
  greenValues.sort((a, b) => a - b);
  const skinGreenBaseline = greenValues.length > 20 ? greenValues[Math.floor(greenValues.length * 0.8)] : 0.35;
  const bareSkinThreshold = chromaActive ? Math.max(config.chromaThreshold, skinGreenBaseline * 0.66) : 999;
  const skinChromaColor = skinKeyW > 1e-8 ? [skinKeyR / skinKeyW, skinKeyG / skinKeyW, skinKeyB / skinKeyW] : [0.055, 0.66, 0.032];
  const referenceHairPigment = hairRefW > 1e-6 ? [hairRefR / hairRefW, hairRefG / hairRefW, hairRefB / hairRefW] : fallbackHairW > 1e-6 ? [
    fallbackHairR / fallbackHairW,
    fallbackHairG / fallbackHairW,
    fallbackHairB / fallbackHairW
  ] : [0.16, 0.082, 0.045];
  let noseX = (domeMinX + domeMaxX) * 0.5;
  let noseY = boundsMin.y + heightSpan * 0.55;
  let noseZ = boundsMax.z;
  let foreheadHairlineY = boundsMax.y - heightSpan * 0.16;
  let skinMinX = Infinity, skinMaxX = -Infinity;
  if (chromaActive) {
    const centralCandidates = [];
    const foreheadYs = [];
    for (let t = 0; t < totalTriangles; t++) {
      const s = samples[t];
      if (s.area < 1e-9 || s.greenScore < bareSkinThreshold) continue;
      if (s.py > boundsMin.y + heightSpan * 0.28) {
        if (s.px < skinMinX) skinMinX = s.px;
        if (s.px > skinMaxX) skinMaxX = s.px;
      }
      if (Math.abs(s.px - center.x) < widthSpan * 0.13 && s.yNorm >= 0.32 && s.yNorm <= 0.82 && s.pz > center.z) {
        centralCandidates.push({ x: s.px, y: s.py, z: s.pz });
      }
    }
    if (centralCandidates.length >= 8) {
      centralCandidates.sort((a, b) => b.z - a.z);
      const topK = Math.max(
        3,
        Math.min(18, Math.floor(centralCandidates.length * 0.08))
      );
      let sx = 0, sy = 0, sz = 0;
      for (let k = 0; k < topK; k++) {
        sx += centralCandidates[k].x;
        sy += centralCandidates[k].y;
        sz += centralCandidates[k].z;
      }
      noseX = sx / topK;
      noseY = sy / topK;
      noseZ = sz / topK;
      for (let t = 0; t < totalTriangles; t++) {
        const s = samples[t];
        if (s.area >= 1e-9 && s.greenScore >= bareSkinThreshold && s.py > noseY + heightSpan * 0.04 && Math.abs(s.px - noseX) < widthSpan * 0.15 && s.pz > center.z) {
          foreheadYs.push(s.py);
        }
      }
      if (foreheadYs.length >= 6) {
        foreheadYs.sort((a, b) => a - b);
        foreheadHairlineY = foreheadYs[Math.floor(foreheadYs.length * 0.94)];
      } else {
        foreheadHairlineY = Math.min(
          boundsMax.y - heightSpan * 0.08,
          noseY + (domeMaxX - domeMinX) * 0.36
        );
      }
    }
  }
  const domeWidth = Math.max(0.22, domeMaxX - domeMinX);
  const faceUnit = THREE6.MathUtils.clamp(
    foreheadHairlineY - noseY,
    Math.min(heightSpan * 0.14, domeWidth * 0.24),
    Math.max(heightSpan * 0.36, domeWidth * 0.56)
  );
  const browY = noseY + faceUnit * 0.38;
  const mouthCleftY = noseY - faceUnit * 0.34;
  const chinY = noseY - faceUnit * 0.84;
  const hasSkinSpan = skinMinX < skinMaxX;
  const rawHeadHalfW = hasSkinSpan ? Math.max(Math.abs(skinMinX - noseX), Math.abs(skinMaxX - noseX)) : domeWidth * 0.36;
  const craniumRx = THREE6.MathUtils.clamp(
    rawHeadHalfW * 0.92,
    domeWidth * 0.24,
    domeWidth * 0.43
  );
  const craniumRy = THREE6.MathUtils.clamp(
    faceUnit * 0.92,
    heightSpan * 0.14,
    heightSpan * 0.28
  );
  const craniumRz = THREE6.MathUtils.clamp(
    Math.max(domeMaxZ - domeMinZ, depthSpan * 0.72) * 0.38,
    depthSpan * 0.22,
    depthSpan * 0.4
  );
  const craniumCx = noseX;
  const craniumCy = Math.min(
    boundsMax.y - craniumRy * 0.95,
    noseY + faceUnit * 0.44
  );
  const craniumCz = chromaActive ? Math.min((domeMinZ + domeMaxZ) * 0.5, noseZ - craniumRz * 1.02) : (domeMinZ + domeMaxZ) * 0.5;
  let absEarApexX = craniumRx * 0.94;
  let earApexY = noseY + faceUnit * 0.16;
  let earApexZ = craniumCz - craniumRz * 0.1;
  let hasExposedRightEar = !chromaActive;
  let hasExposedLeftEar = !chromaActive;
  if (chromaActive) {
    const earSkinThreshold = Math.max(
      config.chromaThreshold,
      bareSkinThreshold * 0.8
    );
    const earCandidates = [];
    let rightEarTris = 0;
    let leftEarTris = 0;
    for (let t = 0; t < totalTriangles; t++) {
      const s = samples[t];
      if (s.area < 1e-9 || s.greenScore < earSkinThreshold) continue;
      const dxSigned = s.px - noseX;
      const absDx = Math.abs(dxSigned);
      if (absDx >= craniumRx * 0.68 && s.py >= mouthCleftY - faceUnit * 0.08 && s.py <= browY + faceUnit * 0.16 && s.pz >= craniumCz - craniumRz * 0.52 && s.pz <= noseZ - faceUnit * 0.42) {
        earCandidates.push({ absX: absDx, y: s.py, z: s.pz });
        if (dxSigned >= 0) rightEarTris++;
        else leftEarTris++;
      }
    }
    hasExposedRightEar = rightEarTris >= 4;
    hasExposedLeftEar = leftEarTris >= 4;
    if (earCandidates.length >= 6) {
      earCandidates.sort((a, b) => b.absX - a.absX);
      const topE = Math.max(
        3,
        Math.min(16, Math.floor(earCandidates.length * 0.1))
      );
      let sx = 0, sy = 0, sz = 0;
      for (let k = 0; k < topE; k++) {
        sx += earCandidates[k].absX;
        sy += earCandidates[k].y;
        sz += earCandidates[k].z;
      }
      absEarApexX = sx / topE;
      earApexY = sy / topE;
      earApexZ = sz / topE;
    }
  }
  const earCenter = [
    Math.max(craniumRx * 0.72, absEarApexX - faceUnit * 0.052),
    earApexY - faceUnit * 0.072,
    earApexZ - faceUnit * 0.012
  ];
  const earRadii = [
    Math.max(0.036, faceUnit * 0.096),
    Math.max(0.042, faceUnit * 0.125),
    Math.max(0.036, faceUnit * 0.118)
  ];
  const BARRIER_NX = 24;
  const BARRIER_NY = 24;
  const barrierMinX = noseX - faceUnit * 0.64;
  const barrierMaxX = noseX + faceUnit * 0.64;
  const barrierMinY = chinY - faceUnit * 0.18;
  const barrierMaxY = browY + faceUnit * 0.14;
  const barrierInvSpanX = 1 / Math.max(1e-4, barrierMaxX - barrierMinX);
  const barrierInvSpanY = 1 / Math.max(1e-4, barrierMaxY - barrierMinY);
  const barrierCellZ = new Float32Array(BARRIER_NX * BARRIER_NY).fill(NaN);
  const barrierCellSamples = Array.from(
    { length: BARRIER_NX * BARRIER_NY },
    () => []
  );
  const skinBarrierChromaMin = chromaActive ? Math.max(config.chromaThreshold * 0.82, bareSkinThreshold * 0.52) : -1;
  for (let t = 0; t < totalTriangles; t++) {
    const s = samples[t];
    if (s.area < 1e-9) continue;
    if (s.px < barrierMinX || s.px > barrierMaxX || s.py < barrierMinY || s.py > barrierMaxY || s.pz < craniumCz - craniumRz * 0.05) {
      continue;
    }
    if (s.pnz < 0.24 || s.nz < 0.2 || Math.abs(s.ny) > 0.78) continue;
    if (chromaActive && s.greenScore < skinBarrierChromaMin) continue;
    const inProtrudingNoseCone = Math.abs(s.px - noseX) < faceUnit * 0.16 && s.py >= noseY - faceUnit * 0.055 && s.py <= noseY + faceUnit * 0.28 && s.pz > noseZ - faceUnit * 0.082;
    const clampedSkinZ = inProtrudingNoseCone ? noseZ - faceUnit * 0.082 : s.pz;
    const ix = THREE6.MathUtils.clamp(
      Math.floor((s.px - barrierMinX) * barrierInvSpanX * BARRIER_NX),
      0,
      BARRIER_NX - 1
    );
    const iy = THREE6.MathUtils.clamp(
      Math.floor((s.py - barrierMinY) * barrierInvSpanY * BARRIER_NY),
      0,
      BARRIER_NY - 1
    );
    barrierCellSamples[iy * BARRIER_NX + ix].push(clampedSkinZ);
  }
  const barrierKnown = new Uint8Array(BARRIER_NX * BARRIER_NY);
  let knownCellCount = 0;
  const fallbackAnteriorZ = noseZ - faceUnit * 0.12;
  for (let c = 0; c < BARRIER_NX * BARRIER_NY; c++) {
    const zs = barrierCellSamples[c];
    if (zs.length > 0) {
      zs.sort((a, b) => a - b);
      const pIdx = Math.min(zs.length - 1, Math.floor((zs.length - 1) * 0.85));
      barrierCellZ[c] = zs[pIdx];
      barrierKnown[c] = 1;
      knownCellCount++;
    } else {
      barrierCellZ[c] = fallbackAnteriorZ;
    }
  }
  if (knownCellCount > 4) {
    for (let iy = 0; iy < BARRIER_NY; iy++) {
      for (let ix = 0; ix < BARRIER_NX; ix++) {
        const c = iy * BARRIER_NX + ix;
        if (!barrierKnown[c]) continue;
        let maxNb = -Infinity;
        if (ix > 0 && barrierKnown[c - 1])
          maxNb = Math.max(maxNb, barrierCellZ[c - 1]);
        if (ix + 1 < BARRIER_NX && barrierKnown[c + 1])
          maxNb = Math.max(maxNb, barrierCellZ[c + 1]);
        if (iy > 0 && barrierKnown[c - BARRIER_NX])
          maxNb = Math.max(maxNb, barrierCellZ[c - BARRIER_NX]);
        if (iy + 1 < BARRIER_NY && barrierKnown[c + BARRIER_NX])
          maxNb = Math.max(maxNb, barrierCellZ[c + BARRIER_NX]);
        if (Number.isFinite(maxNb) && barrierCellZ[c] < maxNb - faceUnit * 0.075) {
          barrierKnown[c] = 0;
          knownCellCount--;
        }
      }
    }
  }
  if (knownCellCount > 0 && knownCellCount < BARRIER_NX * BARRIER_NY) {
    for (let iy = 0; iy < BARRIER_NY; iy++) {
      for (let ix = 0; ix < BARRIER_NX; ix++) {
        const c = iy * BARRIER_NX + ix;
        if (barrierKnown[c]) continue;
        let bestD2 = Infinity;
        let bestZ = fallbackAnteriorZ;
        for (let ky = 0; ky < BARRIER_NY; ky++) {
          for (let kx = 0; kx < BARRIER_NX; kx++) {
            const kc = ky * BARRIER_NX + kx;
            if (!barrierKnown[kc]) continue;
            const d2 = (kx - ix) * (kx - ix) + (ky - iy) * (ky - iy);
            if (d2 < bestD2) {
              bestD2 = d2;
              bestZ = barrierCellZ[kc];
            }
          }
        }
        barrierCellZ[c] = bestZ;
      }
    }
    const barrierScratch = new Float32Array(barrierCellZ);
    for (let iter = 0; iter < 22; iter++) {
      for (let iy = 0; iy < BARRIER_NY; iy++) {
        for (let ix = 0; ix < BARRIER_NX; ix++) {
          const c = iy * BARRIER_NX + ix;
          if (barrierKnown[c]) {
            barrierScratch[c] = barrierCellZ[c];
            continue;
          }
          let sum = 0;
          let cnt = 0;
          if (ix > 0) {
            sum += barrierCellZ[c - 1];
            cnt++;
          }
          if (ix + 1 < BARRIER_NX) {
            sum += barrierCellZ[c + 1];
            cnt++;
          }
          if (iy > 0) {
            sum += barrierCellZ[c - BARRIER_NX];
            cnt++;
          }
          if (iy + 1 < BARRIER_NY) {
            sum += barrierCellZ[c + BARRIER_NX];
            cnt++;
          }
          barrierScratch[c] = cnt > 0 ? sum / cnt : barrierCellZ[c];
        }
      }
      barrierCellZ.set(barrierScratch);
    }
  }
  const getFaceSkinBarrierZ = (x, y) => {
    if (knownCellCount === 0) return -Infinity;
    if (x < barrierMinX || x > barrierMaxX || y < barrierMinY || y > barrierMaxY) {
      return -Infinity;
    }
    const fx = THREE6.MathUtils.clamp(
      (x - barrierMinX) * barrierInvSpanX * BARRIER_NX - 0.5,
      0,
      BARRIER_NX - 1.0001
    );
    const fy = THREE6.MathUtils.clamp(
      (y - barrierMinY) * barrierInvSpanY * BARRIER_NY - 0.5,
      0,
      BARRIER_NY - 1.0001
    );
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const x1 = Math.min(BARRIER_NX - 1, x0 + 1);
    const y1 = Math.min(BARRIER_NY - 1, y0 + 1);
    const tx = fx - x0;
    const ty = fy - y0;
    const z00 = barrierCellZ[y0 * BARRIER_NX + x0];
    const z10 = barrierCellZ[y0 * BARRIER_NX + x1];
    const z01 = barrierCellZ[y1 * BARRIER_NX + x0];
    const z11 = barrierCellZ[y1 * BARRIER_NX + x1];
    const z0 = z00 * (1 - tx) + z10 * tx;
    const z1 = z01 * (1 - tx) + z11 * tx;
    return z0 * (1 - ty) + z1 * ty;
  };
  let scalpHairArea = 0;
  let drapedBelowChinArea = 0;
  let drapedBehindOrBesideArea = 0;
  let lowestDrapedBehindOrBesideY = Infinity;
  const accessoryKeying = options.accessoryKeying ?? resolveAccessoryKeying(surface, config, chromaActive);
  let centralMustacheArea = 0;
  let philtrumMustacheArea = 0;
  let sculptedChinBeardArea = 0;
  let paintedStubbleArea = 0;
  let paintedEyebrowArea = 0;
  const jawGreenScores = [];
  let mustacheMinY = mouthCleftY;
  let mustacheMaxY = noseY - faceUnit * 0.03;
  let foundMustacheMinY = Infinity;
  let foundMustacheMaxY = -Infinity;
  for (let t = 0; t < totalTriangles; t++) {
    const s = samples[t];
    if (s.area < 1e-9) continue;
    const absDx = Math.abs(s.px - noseX);
    const localSkinBarrierZ = getFaceSkinBarrierZ(s.px, s.py);
    const oralMarginZ = Math.max(45e-4, faceUnit * 0.046);
    const inOralOrNasalCavity = absDx <= faceUnit * 0.42 && s.py >= chinY + faceUnit * 0.02 && s.py <= noseY + faceUnit * 0.05 && s.pz > craniumCz - craniumRz * 0.28 && (Number.isFinite(localSkinBarrierZ) && s.pz < localSkinBarrierZ - oralMarginZ || s.pz < (Number.isFinite(localSkinBarrierZ) ? localSkinBarrierZ - oralMarginZ * 0.35 : noseZ - faceUnit * 0.14) && (s.pnz < -0.04 || s.nz < -0.08) || chromaActive && absDx < faceUnit * 0.34 && s.py >= mouthCleftY - faceUnit * 0.22 && s.py <= noseY - faceUnit * 0.06 && s.pz < noseZ - faceUnit * 0.25);
    if (inOralOrNasalCavity) continue;
    const inMustacheBox = absDx <= faceUnit * 0.42 && s.py >= mouthCleftY - faceUnit * 0.03 && s.py <= noseY + faceUnit * 0.04 && s.pz >= (Number.isFinite(localSkinBarrierZ) ? localSkinBarrierZ - oralMarginZ : noseZ - faceUnit * 0.24);
    const inJawStubbleEnvelope = chromaActive && !inMustacheBox && absDx <= faceUnit * 0.65 && s.py >= chinY - faceUnit * 0.12 && s.py <= noseY - faceUnit * 0.1 && s.pz >= noseZ - faceUnit * 0.74 && s.ny > -0.68;
    if (inJawStubbleEnvelope) {
      jawGreenScores.push(s.greenScore);
      if (s.greenScore > config.chromaThreshold && s.greenScore < skinGreenBaseline * 0.7) {
        paintedStubbleArea += s.area;
      }
    }
    const inEyebrowEnvelope = chromaActive && absDx >= faceUnit * 0.09 && absDx <= faceUnit * 0.45 && s.py >= browY - faceUnit * 0.09 && s.py <= browY + faceUnit * 0.12 && s.pz >= noseZ - faceUnit * 0.28 && s.pnz > 0.25;
    if (inEyebrowEnvelope && s.greenScore < Math.max(config.chromaThreshold * 1.35, skinGreenBaseline * 0.48)) {
      paintedEyebrowArea += s.area;
    }
    if (chromaActive && s.greenScore > config.chromaThreshold) continue;
    const inChinBeardBox = absDx <= faceUnit * 0.54 && s.py >= chinY - faceUnit * 0.16 && s.py < mouthCleftY - faceUnit * 0.04 && s.pz >= noseZ - faceUnit * 0.46;
    if (inMustacheBox) {
      centralMustacheArea += s.area;
      if (absDx <= faceUnit * 0.24) {
        philtrumMustacheArea += s.area;
      }
      if (s.pnz > 0.08 && s.ny > -0.52) {
        if (s.py < foundMustacheMinY) foundMustacheMinY = s.py;
        if (s.py > foundMustacheMaxY) foundMustacheMaxY = s.py;
      }
    } else if (inChinBeardBox) {
      sculptedChinBeardArea += s.area;
    } else if (inEyebrowEnvelope) {
    } else if (s.py < chinY - faceUnit * 0.18) {
      drapedBelowChinArea += s.area;
      const isKeyedAccessory = accessoryKeying.active && (s.accessoryScore ?? 0) >= accessoryKeying.threshold;
      if (!isKeyedAccessory && (s.pz < craniumCz || absDx > faceUnit * 0.5)) {
        drapedBehindOrBesideArea += s.area;
        const lowestVertexY = Math.min(
          rawPositions[triRawIndices[t * 3] * 3 + 1],
          rawPositions[triRawIndices[t * 3 + 1] * 3 + 1],
          rawPositions[triRawIndices[t * 3 + 2] * 3 + 1]
        );
        if (lowestVertexY < lowestDrapedBehindOrBesideY) {
          lowestDrapedBehindOrBesideY = lowestVertexY;
        }
      }
    } else {
      scalpHairArea += s.area;
    }
  }
  if (foundMustacheMinY < foundMustacheMaxY) {
    mustacheMinY = foundMustacheMinY;
    mustacheMaxY = foundMustacheMaxY;
  }
  let detectedHairstyle = "shortMedium";
  const totalHairRef = Math.max(
    1e-6,
    scalpHairArea + drapedBelowChinArea + centralMustacheArea + sculptedChinBeardArea
  );
  const bustDepthBelowChin = chinY - boundsMin.y;
  const longHairByArea = drapedBelowChinArea / Math.max(1e-6, scalpHairArea + drapedBelowChinArea) > 0.13 || bustDepthBelowChin > faceUnit * 1.15 && drapedBelowChinArea > totalHairRef * 0.04;
  const hairHangsToBustCut = bustDepthBelowChin >= faceUnit * 0.6 && lowestDrapedBehindOrBesideY <= boundsMin.y + faceUnit * 0.1 && drapedBehindOrBesideArea > totalHairRef * 0.04;
  if (scalpHairArea + drapedBelowChinArea < totalHairRef * 0.08) {
    detectedHairstyle = "none";
  } else if (longHairByArea || hairHangsToBustCut) {
    detectedHairstyle = "longFemale";
  } else {
    detectedHairstyle = "shortMedium";
  }
  const suppressFaceZonesForLongHair = detectedHairstyle === "longFemale" && longHairByArea;
  let hasMustache = false;
  let hasBeard = false;
  let hasStubble = false;
  let hasEyebrows = false;
  if (chromaActive) {
    const mustacheRefUnit = faceUnit * faceUnit * 0.022;
    const philtrumRefUnit = faceUnit * faceUnit * 8e-3;
    const beardRefUnit = faceUnit * faceUnit * 0.036;
    const stubbleRefUnit = faceUnit * faceUnit * 0.055;
    const browRefUnit = faceUnit * faceUnit * 9e-3;
    hasMustache = centralMustacheArea > mustacheRefUnit && philtrumMustacheArea > philtrumRefUnit;
    hasBeard = sculptedChinBeardArea > beardRefUnit;
    jawGreenScores.sort((a, b) => a - b);
    const jawGreenMedian = jawGreenScores.length >= 16 ? jawGreenScores[Math.floor(jawGreenScores.length * 0.5)] : skinGreenBaseline;
    hasStubble = !hasBeard && !suppressFaceZonesForLongHair && paintedStubbleArea > stubbleRefUnit && jawGreenMedian < skinGreenBaseline * 0.68;
    hasEyebrows = !suppressFaceZonesForLongHair && paintedEyebrowArea > browRefUnit;
  }
  let detectedFacialHair = "none";
  if (hasMustache && hasBeard) {
    detectedFacialHair = "mustacheAndBeard";
  } else if (hasMustache) {
    detectedFacialHair = "mustacheOnly";
  } else if (hasBeard) {
    detectedFacialHair = "beardOnly";
  }
  const archetypeEvidence = hasMustache || hasBeard || hasStubble ? "facialHair" : detectedHairstyle === "longFemale" ? "longHair" : "none";
  const detectedArchetype = archetypeEvidence === "facialHair" ? "male" : archetypeEvidence === "longHair" ? "female" : "undetermined";
  const resolvedArchetype = characterArchetype === "auto" ? detectedArchetype : characterArchetype;
  let resolvedHairstyle;
  if (hairstyleType !== "auto") {
    resolvedHairstyle = hairstyleType;
  } else if (characterArchetype === "female") {
    resolvedHairstyle = detectedHairstyle === "none" ? "none" : "longFemale";
  } else if (characterArchetype === "male" && detectedHairstyle === "longFemale") {
    resolvedHairstyle = "shortMedium";
  } else {
    resolvedHairstyle = detectedHairstyle;
  }
  let baseWantMustache = hasMustache;
  let baseWantBeard = hasBeard;
  let baseWantStubble = hasStubble;
  if (characterArchetype === "female" && facialHairMode === "auto") {
    baseWantMustache = false;
    baseWantBeard = false;
    baseWantStubble = false;
  } else if (facialHairMode !== "auto") {
    baseWantMustache = facialHairMode === "mustacheOnly" || facialHairMode === "mustacheAndBeard";
    baseWantBeard = facialHairMode === "beardOnly" || facialHairMode === "mustacheAndBeard";
    if (facialHairMode === "none") {
      baseWantStubble = false;
    }
  }
  const detectedZones = {
    headHair: detectedHairstyle !== "none",
    mustache: hasMustache,
    beard: hasBeard,
    stubble: hasStubble,
    eyebrows: hasEyebrows
  };
  const resolvedZones = {
    headHair: resolveZoneToggle(
      config.enableScalpHair,
      resolvedHairstyle !== "none"
    ),
    mustache: resolveZoneToggle(config.enableMustache, baseWantMustache),
    beard: resolveZoneToggle(config.enableBeard, baseWantBeard),
    stubble: resolveZoneToggle(config.enableStubble, baseWantStubble),
    eyebrows: resolveZoneToggle(config.enableEyebrows, hasEyebrows)
  };
  if (!resolvedZones.headHair) {
    resolvedHairstyle = "none";
  } else if (resolvedHairstyle === "none") {
    resolvedHairstyle = resolvedArchetype === "female" ? "longFemale" : "shortMedium";
  }
  const longHairFromBustCutOnly = resolvedHairstyle === "longFemale" && hairstyleType === "auto" && characterArchetype === "auto" && detectedHairstyle === "longFemale" && !longHairByArea;
  let resolvedFacialHair = "none";
  if (resolvedZones.mustache && resolvedZones.beard) {
    resolvedFacialHair = "mustacheAndBeard";
  } else if (resolvedZones.mustache) {
    resolvedFacialHair = "mustacheOnly";
  } else if (resolvedZones.beard) {
    resolvedFacialHair = "beardOnly";
  }
  const snapToUpperHairSurface = (tx, ty, tz) => {
    let bestD2 = Infinity;
    let bx = tx;
    let by = ty;
    let bz = tz;
    const minSnapY = Math.max(browY, boundsMin.y + heightSpan * 0.56);
    for (let t = 0; t < totalTriangles; t++) {
      const s = samples[t];
      if (s.area < 1e-9 || s.py < minSnapY) continue;
      if (chromaActive && s.greenScore > config.chromaThreshold) continue;
      const dx = s.px - tx;
      const dy = s.py - ty;
      const dz = s.pz - tz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bx = s.px;
        by = s.py;
        bz = s.pz;
      }
    }
    return [bx, by, bz];
  };
  const autoTopY = Math.min(boundsMax.y - heightSpan * 0.025, craniumCy + craniumRy * 0.92);
  const autoFrontZ = craniumCz + craniumRz * 0.36;
  const autoMidZ = craniumCz - craniumRz * 0.06;
  const autoBackZ = craniumCz - craniumRz * 0.44;
  const autoRootPoints = [
    snapToUpperHairSurface(craniumCx, autoTopY - heightSpan * 0.035, autoFrontZ),
    snapToUpperHairSurface(craniumCx, autoTopY, autoMidZ),
    snapToUpperHairSurface(craniumCx, autoTopY - heightSpan * 0.045, autoBackZ)
  ];
  const dedupedAutoRoots = [];
  for (const pt of autoRootPoints) {
    const tooClose = dedupedAutoRoots.some(
      (o) => Math.hypot(pt[0] - o[0], pt[1] - o[1], pt[2] - o[2]) < Math.max(0.055, faceUnit * 0.14)
    );
    if (!tooClose) dedupedAutoRoots.push(pt);
  }
  if (dedupedAutoRoots.length === 0) {
    dedupedAutoRoots.push([craniumCx, autoTopY, autoMidZ]);
  }
  const rawCustomRoots = config.customRootPoints;
  const validCustomRoots = Array.isArray(rawCustomRoots) ? rawCustomRoots.filter(
    (p) => Array.isArray(p) && p.length === 3 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Number.isFinite(p[2])
  ).map((p) => [p[0], p[1], p[2]]) : [];
  const isCustomRootPoints = validCustomRoots.length > 0;
  const hairRootPoints = isCustomRootPoints ? validCustomRoots : dedupedAutoRoots;
  let resolvedCraniumCx = craniumCx;
  let resolvedCraniumCy = craniumCy;
  let resolvedCraniumCz = craniumCz;
  if (isCustomRootPoints) {
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (const pt of hairRootPoints) {
      sx += pt[0];
      sy += pt[1];
      sz += pt[2];
    }
    const invN = 1 / hairRootPoints.length;
    resolvedCraniumCx = sx * invN;
    resolvedCraniumCy = Math.min(
      boundsMax.y - craniumRy * 0.42,
      sy * invN - craniumRy * 0.72
    );
    resolvedCraniumCz = sz * invN;
  }
  return {
    resolvedHairstyle,
    resolvedFacialHair,
    detectedHairstyle,
    detectedFacialHair,
    detectedArchetype,
    resolvedArchetype,
    archetypeEvidence,
    longHairFromBustCutOnly,
    detectedZones,
    resolvedZones,
    skinGreenBaseline,
    noseTip: [noseX, noseY, noseZ],
    foreheadHairlineY,
    browY,
    mouthCleftY,
    chinY,
    faceUnit,
    mustacheMinY,
    mustacheMaxY,
    craniumCenter: [resolvedCraniumCx, resolvedCraniumCy, resolvedCraniumCz],
    craniumRadii: [craniumRx, craniumRy, craniumRz],
    earCenter,
    earRadii,
    hasExposedRightEar,
    hasExposedLeftEar,
    hairRootPoints,
    isCustomRootPoints,
    referenceHairPigment,
    skinChromaColor,
    getFaceSkinBarrierZ
  };
}

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/stages/3b_macroLockAnalyzer.ts
import * as THREE7 from "three";
var LOCK_PREVIEW_PALETTE = [
  [0.84, 0.48, 0.58],
  // dusty rose
  [0.48, 0.72, 0.54],
  // sage olive
  [0.54, 0.56, 0.82],
  // periwinkle lavender
  [0.88, 0.62, 0.42],
  // warm apricot
  [0.42, 0.74, 0.76],
  // muted teal
  [0.78, 0.52, 0.76],
  // orchid plum
  [0.74, 0.76, 0.44],
  // chartreuse moss
  [0.86, 0.46, 0.44],
  // coral terracotta
  [0.48, 0.66, 0.86],
  // cerulean slate
  [0.84, 0.72, 0.48]
  // ochre sand
];
var GRID_BUCKETS = 16384;
var GRID_MASK = GRID_BUCKETS - 1;
function hashGrid3D(ix, iy, iz) {
  return (Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791)) & GRID_MASK;
}
function smoothstepMacro(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}
function closestPointOnTriangle(px, py, pz, s, out) {
  const ax = s.ax, ay = s.ay, az = s.az;
  const bx = s.bx, by = s.by, bz = s.bz;
  const cx = s.cx, cy = s.cy, cz = s.cz;
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) {
    out[0] = ax;
    out[1] = ay;
    out[2] = az;
    return apx * apx + apy * apy + apz * apz;
  }
  const bpx = px - bx, bpy = py - by, bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) {
    out[0] = bx;
    out[1] = by;
    out[2] = bz;
    return bpx * bpx + bpy * bpy + bpz * bpz;
  }
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v2 = d1 / (d1 - d3 || 1);
    const qx2 = ax + v2 * abx;
    const qy2 = ay + v2 * aby;
    const qz2 = az + v2 * abz;
    out[0] = qx2;
    out[1] = qy2;
    out[2] = qz2;
    const dx2 = px - qx2, dy2 = py - qy2, dz2 = pz - qz2;
    return dx2 * dx2 + dy2 * dy2 + dz2 * dz2;
  }
  const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) {
    out[0] = cx;
    out[1] = cy;
    out[2] = cz;
    return cpx * cpx + cpy * cpy + cpz * cpz;
  }
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w2 = d2 / (d2 - d6 || 1);
    const qx2 = ax + w2 * acx;
    const qy2 = ay + w2 * acy;
    const qz2 = az + w2 * acz;
    out[0] = qx2;
    out[1] = qy2;
    out[2] = qz2;
    const dx2 = px - qx2, dy2 = py - qy2, dz2 = pz - qz2;
    return dx2 * dx2 + dy2 * dy2 + dz2 * dz2;
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w2 = (d4 - d3) / (d4 - d3 + (d5 - d6) || 1);
    const qx2 = bx + w2 * (cx - bx);
    const qy2 = by + w2 * (cy - by);
    const qz2 = bz + w2 * (cz - bz);
    out[0] = qx2;
    out[1] = qy2;
    out[2] = qz2;
    const dx2 = px - qx2, dy2 = py - qy2, dz2 = pz - qz2;
    return dx2 * dx2 + dy2 * dy2 + dz2 * dz2;
  }
  const denom = 1 / (va + vb + vc || 1);
  const v = vb * denom;
  const w = vc * denom;
  const qx = ax + abx * v + acx * w;
  const qy = ay + aby * v + acy * w;
  const qz = az + abz * v + acz * w;
  out[0] = qx;
  out[1] = qy;
  out[2] = qz;
  const dx = px - qx, dy = py - qy, dz = pz - qz;
  return dx * dx + dy * dy + dz * dz;
}
function extractMacroLocks(surface, semantics, activeSampleIndices, sampleGroupIds, inferredRootPositions, sampleCleanColors, sampleFlowDirections, activeTriangleMask, cranialPolarityDirections, dermalUnderlayerMask, templeUnderlayerFill = 0.85, cuffAnchors, detachedHairMask, isEmptyExteriorAirBetween) {
  const { samples, totalTriangles, triWeldedIndices, weldedPositions } = surface;
  const WN = weldedPositions.length / 3;
  const triangleLockIds = new Int32Array(totalTriangles).fill(-1);
  if (WN === 0 || activeSampleIndices.length === 0) {
    return { locks: [], triangleLockIds };
  }
  const scalpActivePosList = [];
  for (let i = 0; i < activeSampleIndices.length; i++) {
    if (sampleGroupIds[i] !== 0) continue;
    const tIdx = activeSampleIndices[i];
    if (dermalUnderlayerMask && dermalUnderlayerMask[tIdx] === 1) continue;
    scalpActivePosList.push(i);
  }
  const M = scalpActivePosList.length;
  if (M === 0) {
    return { locks: [], triangleLockIds };
  }
  const scalpActivePos = new Uint32Array(scalpActivePosList);
  const scalpTriIdx = new Uint32Array(M);
  for (let m = 0; m < M; m++) {
    scalpTriIdx[m] = activeSampleIndices[scalpActivePos[m]];
  }
  const [noseX, , noseZ] = semantics.noseTip;
  const {
    chinY,
    browY,
    foreheadHairlineY,
    faceUnit,
    craniumCenter,
    craniumRadii,
    earCenter,
    earRadii
  } = semantics;
  const [cranCx, cranCy, cranCz] = craniumCenter;
  const [cranRx, cranRy, cranRz] = craniumRadii;
  const [earCx, earCy, earCz] = earCenter;
  const [earRx, earRy, earRz] = earRadii;
  const templeFill = THREE7.MathUtils.clamp(templeUnderlayerFill, 0, 1);
  const isDetachedM = new Uint8Array(M);
  let detachedCount = 0;
  let scalpMinY = Infinity;
  let scalpMaxY = -Infinity;
  let posteriorScalpMinY = Infinity;
  let lateralAttachedMinY = Infinity;
  for (let m = 0; m < M; m++) {
    const t = scalpTriIdx[m];
    const s = samples[t];
    if (detachedHairMask && detachedHairMask[t] === 1) {
      isDetachedM[m] = 1;
      detachedCount++;
    }
    if (s.py < scalpMinY) scalpMinY = s.py;
    if (s.py > scalpMaxY) scalpMaxY = s.py;
    if (s.pz <= noseZ - faceUnit * 0.28 && s.py < posteriorScalpMinY) {
      posteriorScalpMinY = s.py;
    }
    if (!isDetachedM[m] && Math.abs(s.px - noseX) >= cranRx * 0.42 && s.pz >= earCz - earRz * 1.6 && s.py < lateralAttachedMinY) {
      lateralAttachedMinY = s.py;
    }
  }
  const hasDetachedBraidOrTail = detachedCount > Math.max(8, M * 0.035);
  const templeIsShortSwept = hasDetachedBraidOrTail && (!Number.isFinite(lateralAttachedMinY) || lateralAttachedMinY > chinY + faceUnit * 0.04);
  const refPosteriorMinY = Number.isFinite(posteriorScalpMinY) ? posteriorScalpMinY : scalpMinY;
  const drapeBelowChinUnits = (chinY - refPosteriorMinY) / Math.max(0.05, faceUnit);
  const earTuckLengthFactor = smoothstepMacro(-0.08, 0.52, drapeBelowChinUnits);
  const vertTouchesKeyed = new Uint8Array(WN);
  if (activeTriangleMask) {
    for (let t = 0; t < totalTriangles; t++) {
      if (activeTriangleMask[t] === 0) {
        vertTouchesKeyed[triWeldedIndices[t * 3]] = 1;
        vertTouchesKeyed[triWeldedIndices[t * 3 + 1]] = 1;
        vertTouchesKeyed[triWeldedIndices[t * 3 + 2]] = 1;
      }
    }
  } else {
    const isScalpTri = new Uint8Array(totalTriangles);
    for (let m = 0; m < M; m++) isScalpTri[scalpTriIdx[m]] = 1;
    for (let t = 0; t < totalTriangles; t++) {
      if (!isScalpTri[t] && samples[t].greenScore > 0.12) {
        vertTouchesKeyed[triWeldedIndices[t * 3]] = 1;
        vertTouchesKeyed[triWeldedIndices[t * 3 + 1]] = 1;
        vertTouchesKeyed[triWeldedIndices[t * 3 + 2]] = 1;
      }
    }
  }
  const vertCounts = new Uint32Array(WN);
  for (let m = 0; m < M; m++) {
    const t = scalpTriIdx[m];
    vertCounts[triWeldedIndices[t * 3]]++;
    vertCounts[triWeldedIndices[t * 3 + 1]]++;
    vertCounts[triWeldedIndices[t * 3 + 2]]++;
  }
  const vertOffsets = new Uint32Array(WN + 1);
  for (let w = 0; w < WN; w++) {
    vertOffsets[w + 1] = vertOffsets[w] + vertCounts[w];
  }
  const vertScalpTris = new Uint32Array(vertOffsets[WN]);
  vertCounts.fill(0);
  for (let m = 0; m < M; m++) {
    const t = scalpTriIdx[m];
    for (let k = 0; k < 3; k++) {
      const w = triWeldedIndices[t * 3 + k];
      vertScalpTris[vertOffsets[w] + vertCounts[w]++] = m;
    }
  }
  const edgeMap = /* @__PURE__ */ new Map();
  for (let m = 0; m < M; m++) {
    const t = scalpTriIdx[m];
    const w0 = triWeldedIndices[t * 3];
    const w1 = triWeldedIndices[t * 3 + 1];
    const w2 = triWeldedIndices[t * 3 + 2];
    const pairs = [
      [w0, w1],
      [w1, w2],
      [w2, w0]
    ];
    for (let p = 0; p < 3; p++) {
      let a = pairs[p][0];
      let b = pairs[p][1];
      if (a === b) continue;
      if (a > b) {
        const tmp = a;
        a = b;
        b = tmp;
      }
      const key = a * WN + b;
      const prev = edgeMap.get(key);
      if (prev === void 0) {
        edgeMap.set(key, m);
      } else if (prev >= 0 && prev !== m) {
        edgeMap.set(key, -2);
      }
    }
  }
  let lockFlow = new Float32Array(M * 3);
  const ribbonBoundaryDir = new Float32Array(M * 3);
  const hasRibbonBoundary = new Uint8Array(M);
  for (let m = 0; m < M; m++) {
    const aPos = scalpActivePos[m];
    const s = samples[scalpTriIdx[m]];
    const bfx = sampleFlowDirections ? sampleFlowDirections[aPos * 3] : s.fgx;
    const bfy = sampleFlowDirections ? sampleFlowDirections[aPos * 3 + 1] : s.fgy;
    const bfz = sampleFlowDirections ? sampleFlowDirections[aPos * 3 + 2] : s.fgz;
    let uvx = s.ftx;
    let uvy = s.fty;
    let uvz = s.ftz;
    if (uvx * bfx + uvy * bfy + uvz * bfz < 0) {
      uvx = -uvx;
      uvy = -uvy;
      uvz = -uvz;
    }
    const flowBaseW = semantics.isCustomRootPoints ? 0.86 : 0.68;
    const flowUvW = 1 - flowBaseW;
    let fx = bfx * flowBaseW + uvx * flowUvW;
    let fy = bfy * flowBaseW + uvy * flowUvW;
    let fz = bfz * flowBaseW + uvz * flowUvW;
    const fDotN = fx * s.pnx + fy * s.pny + fz * s.pnz;
    fx -= fDotN * s.pnx;
    fy -= fDotN * s.pny;
    fz -= fDotN * s.pnz;
    const fl = Math.hypot(fx, fy, fz);
    if (fl > 1e-5) {
      lockFlow[m * 3] = fx / fl;
      lockFlow[m * 3 + 1] = fy / fl;
      lockFlow[m * 3 + 2] = fz / fl;
    } else {
      lockFlow[m * 3] = bfx;
      lockFlow[m * 3 + 1] = bfy;
      lockFlow[m * 3 + 2] = bfz;
    }
    if (isDetachedM[m] === 1 && s.py < earCy + earRy * 0.55 && lockFlow[m * 3 + 1] > 0.12) {
      lockFlow[m * 3] = -lockFlow[m * 3];
      lockFlow[m * 3 + 1] = -lockFlow[m * 3 + 1];
      lockFlow[m * 3 + 2] = -lockFlow[m * 3 + 2];
    }
  }
  const earCutoutDir = new Float32Array(M * 3);
  const earCutoutWeight = new Float32Array(M);
  const hasEarCutoutBoundary = new Uint8Array(M);
  edgeMap.forEach((ownerM, key) => {
    if (ownerM < 0) return;
    const b = key % WN;
    const a = (key - b) / WN;
    const ax = weldedPositions[a * 3];
    const ay = weldedPositions[a * 3 + 1];
    const az = weldedPositions[a * 3 + 2];
    const bx = weldedPositions[b * 3];
    const by = weldedPositions[b * 3 + 1];
    const bz = weldedPositions[b * 3 + 2];
    let ex = bx - ax;
    let ey = by - ay;
    let ez = bz - az;
    const el = Math.hypot(ex, ey, ez);
    if (el < 1e-5) return;
    ex /= el;
    ey /= el;
    ez /= el;
    if (!vertTouchesKeyed[a] && !vertTouchesKeyed[b]) {
      const fx = lockFlow[ownerM * 3];
      const fy = lockFlow[ownerM * 3 + 1];
      const fz = lockFlow[ownerM * 3 + 2];
      const dot = ex * fx + ey * fy + ez * fz;
      if (dot < -0.08 || Math.abs(dot) <= 0.08 && ey > 0) {
        ex = -ex;
        ey = -ey;
        ez = -ez;
      }
      ribbonBoundaryDir[ownerM * 3] += ex * el;
      ribbonBoundaryDir[ownerM * 3 + 1] += ey * el;
      ribbonBoundaryDir[ownerM * 3 + 2] += ez * el;
      hasRibbonBoundary[ownerM] = 1;
      return;
    }
    if (semantics.isCustomRootPoints) return;
    const mx = 0.5 * (ax + bx);
    const my = 0.5 * (ay + by);
    const mz = 0.5 * (az + bz);
    const sideSign = mx >= noseX ? 1 : -1;
    const hasSideEar = sideSign >= 0 ? semantics.hasExposedRightEar ?? true : semantics.hasExposedLeftEar ?? true;
    if (!hasSideEar) return;
    const absDx = Math.abs(mx - noseX);
    if (absDx < cranRx * 0.42 || my < earCy - earRy * 1.25 || my > foreheadHairlineY + faceUnit * 0.03 || mz > noseZ - faceUnit * 0.34 || mz < earCz - earRz * 1.85) {
      return;
    }
    const isBehindEarArch = mz < earCz - earRz * 0.72;
    if (isBehindEarArch ? ey > 0 : ez > 0) {
      ex = -ex;
      ey = -ey;
      ez = -ez;
    }
    const sTri = samples[scalpTriIdx[ownerM]];
    let inX = sTri.px - mx;
    let inY = sTri.py - my;
    let inZ = sTri.pz - mz;
    const earWorldX = noseX + sideSign * earCx;
    inX = inX * 0.65 + (mx - earWorldX) * 0.35;
    inY = inY * 0.65 + (my - earCy) * 0.35;
    inZ = inZ * 0.65 + (mz - earCz) * 0.35;
    const inDotE = inX * ex + inY * ey + inZ * ez;
    inX -= inDotE * ex;
    inY -= inDotE * ey;
    inZ -= inDotE * ez;
    const inDotN = inX * sTri.pnx + inY * sTri.pny + inZ * sTri.pnz;
    inX -= inDotN * sTri.pnx;
    inY -= inDotN * sTri.pny;
    inZ -= inDotN * sTri.pnz;
    const inL = Math.hypot(inX, inY, inZ);
    if (inL > 1e-5) {
      inX /= inL;
      inY /= inL;
      inZ /= inL;
      const cushion = inZ > 0.25 ? 0.08 : 0.24;
      ex = ex * (1 - cushion) + inX * cushion;
      ey = ey * (1 - cushion) + inY * cushion;
      ez = ez * (1 - cushion) + inZ * cushion;
    }
    const eDotN = ex * sTri.pnx + ey * sTri.pny + ez * sTri.pnz;
    ex -= eDotN * sTri.pnx;
    ey -= eDotN * sTri.pny;
    ez -= eDotN * sTri.pnz;
    const eNorm = Math.hypot(ex, ey, ez);
    if (eNorm < 1e-5) return;
    ex /= eNorm;
    ey /= eNorm;
    ez /= eNorm;
    earCutoutDir[ownerM * 3] += ex * el;
    earCutoutDir[ownerM * 3 + 1] += ey * el;
    earCutoutDir[ownerM * 3 + 2] += ez * el;
    hasEarCutoutBoundary[ownerM] = 1;
  });
  for (let m = 0; m < M; m++) {
    let rx = ribbonBoundaryDir[m * 3];
    let ry = ribbonBoundaryDir[m * 3 + 1];
    let rz = ribbonBoundaryDir[m * 3 + 2];
    let blendWeight = hasRibbonBoundary[m] ? 0.76 : 0;
    if (!hasRibbonBoundary[m]) {
      const t = scalpTriIdx[m];
      const s = samples[t];
      for (let k = 0; k < 3; k++) {
        const w = triWeldedIndices[t * 3 + k];
        for (let ptr = vertOffsets[w]; ptr < vertOffsets[w + 1]; ptr++) {
          const nb = vertScalpTris[ptr];
          if (!hasRibbonBoundary[nb]) continue;
          const snb = samples[scalpTriIdx[nb]];
          if (s.pnx * snb.pnx + s.pny * snb.pny + s.pnz * snb.pnz < 0.4) {
            continue;
          }
          rx += ribbonBoundaryDir[nb * 3];
          ry += ribbonBoundaryDir[nb * 3 + 1];
          rz += ribbonBoundaryDir[nb * 3 + 2];
        }
      }
      if (rx * rx + ry * ry + rz * rz > 1e-9) {
        blendWeight = 0.52;
        hasRibbonBoundary[m] = 2;
      }
    }
    if (blendWeight > 0) {
      const rl = Math.hypot(rx, ry, rz);
      if (rl > 1e-5) {
        rx /= rl;
        ry /= rl;
        rz /= rl;
        const fx = lockFlow[m * 3];
        const fy = lockFlow[m * 3 + 1];
        const fz = lockFlow[m * 3 + 2];
        if (rx * fx + ry * fy + rz * fz < 0) {
          rx = -rx;
          ry = -ry;
          rz = -rz;
        }
        const s = samples[scalpTriIdx[m]];
        let mx = fx * (1 - blendWeight) + rx * blendWeight;
        let my = fy * (1 - blendWeight) + ry * blendWeight;
        let mz = fz * (1 - blendWeight) + rz * blendWeight;
        const mdn = mx * s.pnx + my * s.pny + mz * s.pnz;
        mx -= mdn * s.pnx;
        my -= mdn * s.pny;
        mz -= mdn * s.pnz;
        const ml = Math.hypot(mx, my, mz);
        if (ml > 1e-5) {
          lockFlow[m * 3] = mx / ml;
          lockFlow[m * 3 + 1] = my / ml;
          lockFlow[m * 3 + 2] = mz / ml;
        }
      }
    }
  }
  const interiorTuckStrength = (0.32 + 0.68 * templeFill) * (0.48 + 0.52 * earTuckLengthFactor);
  for (let m = 0; m < M; m++) {
    if (!hasEarCutoutBoundary[m] || hasRibbonBoundary[m] > 0) {
      hasEarCutoutBoundary[m] = 0;
      continue;
    }
    const dl = Math.hypot(
      earCutoutDir[m * 3],
      earCutoutDir[m * 3 + 1],
      earCutoutDir[m * 3 + 2]
    );
    if (dl > 1e-5) {
      earCutoutDir[m * 3] /= dl;
      earCutoutDir[m * 3 + 1] /= dl;
      earCutoutDir[m * 3 + 2] /= dl;
      earCutoutWeight[m] = 0.97;
    } else {
      hasEarCutoutBoundary[m] = 0;
    }
  }
  if (!semantics.isCustomRootPoints) {
    const nextDir = new Float32Array(M * 3);
    const nextWeight = new Float32Array(M);
    for (let ring = 1; ring <= 12; ring++) {
      nextDir.set(earCutoutDir);
      nextWeight.set(earCutoutWeight);
      const decay = Math.pow(0.88, ring) * interiorTuckStrength;
      for (let m = 0; m < M; m++) {
        if (hasRibbonBoundary[m] > 0 || hasEarCutoutBoundary[m] === 1) continue;
        const t = scalpTriIdx[m];
        const s = samples[t];
        const sideSign = s.px >= noseX ? 1 : -1;
        const hasSideEar = sideSign >= 0 ? semantics.hasExposedRightEar ?? true : semantics.hasExposedLeftEar ?? true;
        if (!hasSideEar) continue;
        const absDx = Math.abs(s.px - noseX);
        if (absDx < cranRx * 0.38 || s.py < earCy - earRy * 1.15 || s.py > foreheadHairlineY + faceUnit * 0.08 || s.pz > noseZ - faceUnit * 0.35 || s.pz < earCz - earRz * 2.05) {
          continue;
        }
        let accX = earCutoutDir[m * 3] * earCutoutWeight[m] * 1.5;
        let accY = earCutoutDir[m * 3 + 1] * earCutoutWeight[m] * 1.5;
        let accZ = earCutoutDir[m * 3 + 2] * earCutoutWeight[m] * 1.5;
        let maxNbW = earCutoutWeight[m];
        for (let k = 0; k < 3; k++) {
          const w = triWeldedIndices[t * 3 + k];
          for (let ptr = vertOffsets[w]; ptr < vertOffsets[w + 1]; ptr++) {
            const nb = vertScalpTris[ptr];
            const nbW = earCutoutWeight[nb];
            if (nbW <= 1e-4) continue;
            const snb = samples[scalpTriIdx[nb]];
            const nDot = s.pnx * snb.pnx + s.pny * snb.pny + s.pnz * snb.pnz;
            if (nDot < 0.36) continue;
            accX += earCutoutDir[nb * 3] * nbW * nDot;
            accY += earCutoutDir[nb * 3 + 1] * nbW * nDot;
            accZ += earCutoutDir[nb * 3 + 2] * nbW * nDot;
            if (nbW > maxNbW) maxNbW = nbW;
          }
        }
        const adn = accX * s.pnx + accY * s.pny + accZ * s.pnz;
        accX -= adn * s.pnx;
        accY -= adn * s.pny;
        accZ -= adn * s.pnz;
        const al = Math.hypot(accX, accY, accZ);
        if (al > 1e-5 && maxNbW > 1e-4) {
          nextDir[m * 3] = accX / al;
          nextDir[m * 3 + 1] = accY / al;
          nextDir[m * 3 + 2] = accZ / al;
          const heightFade = 1 - smoothstepMacro(
            foreheadHairlineY - faceUnit * 0.04,
            foreheadHairlineY + faceUnit * 0.08,
            s.py
          );
          nextWeight[m] = Math.max(
            earCutoutWeight[m],
            Math.min(0.86, decay * heightFade)
          );
        }
      }
      earCutoutDir.set(nextDir);
      earCutoutWeight.set(nextWeight);
    }
  }
  const applyEarCutoutTuckField = () => {
    for (let m = 0; m < M; m++) {
      const w = earCutoutWeight[m];
      if (w <= 1e-4) continue;
      const s = samples[scalpTriIdx[m]];
      const ex = earCutoutDir[m * 3];
      const ey = earCutoutDir[m * 3 + 1];
      const ez = earCutoutDir[m * 3 + 2];
      let fx = lockFlow[m * 3];
      let fy = lockFlow[m * 3 + 1];
      let fz = lockFlow[m * 3 + 2];
      if (fx * ex + fy * ey + fz * ez < -0.15) {
        fx = -fx;
        fy = -fy;
        fz = -fz;
      }
      let mx = fx * (1 - w) + ex * w;
      let my = fy * (1 - w) + ey * w;
      let mz = fz * (1 - w) + ez * w;
      const mdn = mx * s.pnx + my * s.pny + mz * s.pnz;
      mx -= mdn * s.pnx;
      my -= mdn * s.pny;
      mz -= mdn * s.pnz;
      const ml = Math.hypot(mx, my, mz);
      if (ml > 1e-5) {
        lockFlow[m * 3] = mx / ml;
        lockFlow[m * 3 + 1] = my / ml;
        lockFlow[m * 3 + 2] = mz / ml;
      }
    }
  };
  applyEarCutoutTuckField();
  let smoothScratch = new Float32Array(M * 3);
  for (let pass = 0; pass < 2; pass++) {
    for (let m = 0; m < M; m++) {
      const t = scalpTriIdx[m];
      const s = samples[t];
      const fx = lockFlow[m * 3];
      const fy = lockFlow[m * 3 + 1];
      const fz = lockFlow[m * 3 + 2];
      let sx = fx * 2.2;
      let sy = fy * 2.2;
      let sz = fz * 2.2;
      for (let k = 0; k < 3; k++) {
        const w = triWeldedIndices[t * 3 + k];
        for (let ptr = vertOffsets[w]; ptr < vertOffsets[w + 1]; ptr++) {
          const nb = vertScalpTris[ptr];
          if (nb === m) continue;
          const snb = samples[scalpTriIdx[nb]];
          if (s.pnx * snb.pnx + s.pny * snb.pny + s.pnz * snb.pnz < 0.35) {
            continue;
          }
          const nfx = lockFlow[nb * 3];
          const nfy = lockFlow[nb * 3 + 1];
          const nfz = lockFlow[nb * 3 + 2];
          const fDot = fx * nfx + fy * nfy + fz * nfz;
          if (fDot > 0.2) {
            sx += nfx * fDot;
            sy += nfy * fDot;
            sz += nfz * fDot;
          }
        }
      }
      const sdn = sx * s.pnx + sy * s.pny + sz * s.pnz;
      sx -= sdn * s.pnx;
      sy -= sdn * s.pny;
      sz -= sdn * s.pnz;
      const sl = Math.hypot(sx, sy, sz);
      if (sl > 1e-5) {
        smoothScratch[m * 3] = sx / sl;
        smoothScratch[m * 3 + 1] = sy / sl;
        smoothScratch[m * 3 + 2] = sz / sl;
      } else {
        smoothScratch[m * 3] = fx;
        smoothScratch[m * 3 + 1] = fy;
        smoothScratch[m * 3 + 2] = fz;
      }
    }
    const tmp = lockFlow;
    lockFlow = smoothScratch;
    smoothScratch = tmp;
  }
  if (cranialPolarityDirections) {
    const isShortMale = semantics.resolvedHairstyle === "shortMedium";
    for (let m = 0; m < M; m++) {
      const aPos = scalpActivePos[m];
      const s = samples[scalpTriIdx[m]];
      if (isDetachedM[m] === 1) {
        if (s.py < earCy + earRy * 0.55 && lockFlow[m * 3 + 1] > 0.12) {
          lockFlow[m * 3] = -lockFlow[m * 3];
          lockFlow[m * 3 + 1] = -lockFlow[m * 3 + 1];
          lockFlow[m * 3 + 2] = -lockFlow[m * 3 + 2];
        }
        continue;
      }
      if (s.py < chinY) continue;
      let pcx = cranialPolarityDirections[aPos * 3];
      let pcy = cranialPolarityDirections[aPos * 3 + 1];
      let pcz = cranialPolarityDirections[aPos * 3 + 2];
      const pDotN = pcx * s.pnx + pcy * s.pny + pcz * s.pnz;
      pcx -= pDotN * s.pnx;
      pcy -= pDotN * s.pny;
      pcz -= pDotN * s.pnz;
      const pcl = Math.hypot(pcx, pcy, pcz);
      if (pcl > 1e-5) {
        pcx /= pcl;
        pcy /= pcl;
        pcz /= pcl;
      }
      let fx = lockFlow[m * 3];
      let fy = lockFlow[m * 3 + 1];
      let fz = lockFlow[m * 3 + 2];
      let pDot = fx * pcx + fy * pcy + fz * pcz;
      if (pDot < 0 && hasRibbonBoundary[m] === 0) {
        fx = -fx;
        fy = -fy;
        fz = -fz;
        pDot = -pDot;
      }
      if (isShortMale) {
        const minConeCos = 0.18;
        if (pDot < minConeCos) {
          const pull = THREE7.MathUtils.clamp(
            0.32 + 0.38 * (minConeCos - pDot),
            0.32,
            0.72
          );
          fx = fx * (1 - pull) + pcx * pull;
          fy = fy * (1 - pull) + pcy * pull;
          fz = fz * (1 - pull) + pcz * pull;
          const fdn = fx * s.pnx + fy * s.pny + fz * s.pnz;
          fx -= fdn * s.pnx;
          fy -= fdn * s.pny;
          fz -= fdn * s.pnz;
          const fl = Math.hypot(fx, fy, fz) || 1;
          fx /= fl;
          fy /= fl;
          fz /= fl;
        }
      }
      lockFlow[m * 3] = fx;
      lockFlow[m * 3 + 1] = fy;
      lockFlow[m * 3 + 2] = fz;
    }
  }
  applyEarCutoutTuckField();
  const triCellSize = 0.034;
  const triCellHead = new Int32Array(GRID_BUCKETS).fill(-1);
  const triCellNext = new Int32Array(M).fill(-1);
  for (let m = 0; m < M; m++) {
    const s = samples[scalpTriIdx[m]];
    const h = hashGrid3D(
      Math.floor(s.px / triCellSize),
      Math.floor(s.py / triCellSize),
      Math.floor(s.pz / triCellSize)
    );
    triCellNext[m] = triCellHead[h];
    triCellHead[h] = m;
  }
  const visitStamp = new Uint32Array(M);
  let curStamp = 1;
  const ring1Buf = new Uint32Array(256);
  const projScratch = new Float64Array(3);
  const probeScratch = new Float64Array(3);
  const isInsideExposedEarVolume = (qx, qy, qz) => {
    const sideSign = qx >= noseX ? 1 : -1;
    const hasSideEar = sideSign >= 0 ? semantics.hasExposedRightEar ?? true : semantics.hasExposedLeftEar ?? true;
    if (!hasSideEar) return false;
    const absDx = Math.abs(qx - noseX);
    if (qz < earCz + earRz * 0.42 && absDx < earCx - earRx * 0.42) {
      return false;
    }
    if (absDx < earCx - earRx * 0.45 || absDx > earCx + earRx * 1.58) {
      return false;
    }
    const eqx = absDx > earCx ? (absDx - earCx) / Math.max(1e-4, earRx * 1.52) : (absDx - earCx) / Math.max(1e-4, earRx * 0.85);
    const eqy = (qy - earCy) / Math.max(1e-4, earRy * 1.08);
    const eqz = (qz - earCz) / Math.max(1e-4, earRz * 1.02);
    return eqx * eqx + eqy * eqy + eqz * eqz < 1;
  };
  const stepAlongSurface = (px, py, pz, mCur, dirX, dirY, dirZ, dirSign, stepSize, outState) => {
    const candX = px + dirX * stepSize;
    const candY = py + dirY * stepSize;
    const candZ = pz + dirZ * stepSize;
    const sCur = samples[scalpTriIdx[mCur]];
    curStamp = curStamp + 1 >>> 0 || 1;
    const stamp = curStamp;
    let bestM = -1;
    let bestD2 = Infinity;
    let bestQx = 0, bestQy = 0, bestQz = 0;
    const evalCandidate = (mCand, minNormalDot, minFlowDot) => {
      const sCand = samples[scalpTriIdx[mCand]];
      if (sCur.pnx * sCand.pnx + sCur.pny * sCand.pny + sCur.pnz * sCand.pnz < minNormalDot) {
        return;
      }
      const cfx = lockFlow[mCand * 3] * dirSign;
      const cfy = lockFlow[mCand * 3 + 1] * dirSign;
      const cfz = lockFlow[mCand * 3 + 2] * dirSign;
      if (cfx * dirX + cfy * dirY + cfz * dirZ < minFlowDot) {
        return;
      }
      const d2 = closestPointOnTriangle(candX, candY, candZ, sCand, projScratch);
      if (d2 < bestD2) {
        if (isInsideExposedEarVolume(projScratch[0], projScratch[1], projScratch[2])) {
          return;
        }
        bestD2 = d2;
        bestM = mCand;
        bestQx = projScratch[0];
        bestQy = projScratch[1];
        bestQz = projScratch[2];
      }
    };
    visitStamp[mCur] = stamp;
    evalCandidate(mCur, -0.25, -0.05);
    let r1Count = 0;
    const tCur = scalpTriIdx[mCur];
    for (let k = 0; k < 3; k++) {
      const w = triWeldedIndices[tCur * 3 + k];
      for (let ptr = vertOffsets[w]; ptr < vertOffsets[w + 1]; ptr++) {
        const nb = vertScalpTris[ptr];
        if (visitStamp[nb] === stamp) continue;
        visitStamp[nb] = stamp;
        evalCandidate(nb, -0.15, 0.02);
        if (r1Count < ring1Buf.length) {
          ring1Buf[r1Count++] = nb;
        }
      }
    }
    if (bestD2 > 25e-4 * 25e-4) {
      for (let i = 0; i < r1Count; i++) {
        const t1 = scalpTriIdx[ring1Buf[i]];
        for (let k = 0; k < 3; k++) {
          const w = triWeldedIndices[t1 * 3 + k];
          for (let ptr = vertOffsets[w]; ptr < vertOffsets[w + 1]; ptr++) {
            const nb2 = vertScalpTris[ptr];
            if (visitStamp[nb2] === stamp) continue;
            visitStamp[nb2] = stamp;
            evalCandidate(nb2, -0.1, 0.05);
          }
        }
      }
    }
    const topoAdvance = bestM >= 0 ? (bestQx - px) * dirX + (bestQy - py) * dirY + (bestQz - pz) * dirZ : -1;
    const isCurDetached = isDetachedM[mCur] === 1;
    let tunneledThroughCuff = false;
    const isNearEarTuckPassage = pz < noseZ - faceUnit * 0.36 && pz > earCz - earRz * 1.9 && py >= earCy - earRy * 1.25 && py <= foreheadHairlineY;
    if (bestD2 > 45e-4 * 45e-4 || topoAdvance < stepSize * 0.45) {
      const maxBridge = dirSign < 0 ? 0.015 : isNearEarTuckPassage ? 0.0145 : 88e-4;
      const maxBridgeSq = maxBridge * maxBridge;
      const gx = Math.floor(candX / triCellSize);
      const gy = Math.floor(candY / triCellSize);
      const gz = Math.floor(candZ / triCellSize);
      let bridgeM = -1;
      let bridgeD2 = maxBridgeSq;
      let bQx = 0, bQy = 0, bQz = 0;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            let mCand = triCellHead[hashGrid3D(gx + dx, gy + dy, gz + dz)];
            while (mCand !== -1) {
              if (visitStamp[mCand] !== stamp) {
                const isCandDetached = isDetachedM[mCand] === 1;
                if (!(!isCurDetached && isCandDetached && dirSign > 0)) {
                  const sCand = samples[scalpTriIdx[mCand]];
                  if (sCur.pnx * sCand.pnx + sCur.pny * sCand.pny + sCur.pnz * sCand.pnz > 0.36) {
                    const cfx = lockFlow[mCand * 3] * dirSign;
                    const cfy = lockFlow[mCand * 3 + 1] * dirSign;
                    const cfz = lockFlow[mCand * 3 + 2] * dirSign;
                    if (cfx * dirX + cfy * dirY + cfz * dirZ > 0.42) {
                      const d2 = closestPointOnTriangle(
                        candX,
                        candY,
                        candZ,
                        sCand,
                        projScratch
                      );
                      if (d2 < bridgeD2 && !isInsideExposedEarVolume(
                        projScratch[0],
                        projScratch[1],
                        projScratch[2]
                      ) && !(detachedCount > 0 && isEmptyExteriorAirBetween && isEmptyExteriorAirBetween(
                        px,
                        py,
                        pz,
                        projScratch[0],
                        projScratch[1],
                        projScratch[2]
                      ))) {
                        const adv = (projScratch[0] - px) * dirX + (projScratch[1] - py) * dirY + (projScratch[2] - pz) * dirZ;
                        if (adv >= stepSize * 0.34) {
                          bridgeD2 = d2;
                          bridgeM = mCand;
                          bQx = projScratch[0];
                          bQy = projScratch[1];
                          bQz = projScratch[2];
                        }
                      }
                    }
                  }
                }
              }
              mCand = triCellNext[mCand];
            }
          }
        }
      }
      if (bridgeM >= 0 && (topoAdvance < stepSize * 0.38 || bridgeD2 < bestD2 * 0.65)) {
        bestM = bridgeM;
        bestD2 = bridgeD2;
        bestQx = bQx;
        bestQy = bQy;
        bestQz = bQz;
      }
    }
    const curAdvanceAfterP2 = bestM >= 0 ? (bestQx - px) * dirX + (bestQy - py) * dirY + (bestQz - pz) * dirZ : -1;
    if (isCurDetached && (bestM < 0 || bestD2 > 55e-4 * 55e-4 || curAdvanceAfterP2 < stepSize * 0.34)) {
      const vertDirY = dirSign > 0 ? -0.82 : 0.82;
      let oDx = dirX * 0.42;
      let oDy = dirY * 0.35 + vertDirY * 0.65;
      let oDz = dirZ * 0.42;
      const oDl = Math.hypot(oDx, oDy, oDz) || 1;
      oDx /= oDl;
      oDy /= oDl;
      oDz /= oDl;
      const oCandX = px + oDx * stepSize;
      const oCandY = py + oDy * stepSize;
      const oCandZ = pz + oDz * stepSize;
      const maxOverlapR = Math.max(0.022, faceUnit * 0.11);
      const maxOverlapSq = maxOverlapR * maxOverlapR;
      const ovSearchR = Math.max(1, Math.ceil(maxOverlapR / triCellSize));
      const gx = Math.floor(oCandX / triCellSize);
      const gy = Math.floor(oCandY / triCellSize);
      const gz = Math.floor(oCandZ / triCellSize);
      let overM = -1;
      let overD2 = maxOverlapSq;
      let oQx = 0, oQy = 0, oQz = 0;
      for (let dz = -ovSearchR; dz <= ovSearchR; dz++) {
        for (let dy = -ovSearchR; dy <= ovSearchR; dy++) {
          for (let dx = -ovSearchR; dx <= ovSearchR; dx++) {
            let mCand = triCellHead[hashGrid3D(gx + dx, gy + dy, gz + dz)];
            while (mCand !== -1) {
              if (mCand !== mCur) {
                const isCandDetached = isDetachedM[mCand] === 1;
                if (isCandDetached || dirSign < 0) {
                  const sCand = samples[scalpTriIdx[mCand]];
                  const pnDot = sCur.pnx * sCand.pnx + sCur.pny * sCand.pny + sCur.pnz * sCand.pnz;
                  if (pnDot > -0.22) {
                    const cfy = lockFlow[mCand * 3 + 1] * dirSign;
                    if (dirSign > 0 ? cfy < -0.1 : cfy > 0.1) {
                      const d2 = closestPointOnTriangle(
                        oCandX,
                        oCandY,
                        oCandZ,
                        sCand,
                        projScratch
                      );
                      if (d2 < overD2 && !isInsideExposedEarVolume(
                        projScratch[0],
                        projScratch[1],
                        projScratch[2]
                      ) && !(isEmptyExteriorAirBetween && isEmptyExteriorAirBetween(
                        px,
                        py,
                        pz,
                        projScratch[0],
                        projScratch[1],
                        projScratch[2]
                      ))) {
                        const vertProg = (projScratch[1] - py) * (dirSign > 0 ? -1 : 1);
                        const oAdv = (projScratch[0] - px) * oDx + (projScratch[1] - py) * oDy + (projScratch[2] - pz) * oDz;
                        if (vertProg >= stepSize * 0.22 && oAdv >= stepSize * 0.26) {
                          overD2 = d2;
                          overM = mCand;
                          oQx = projScratch[0];
                          oQy = projScratch[1];
                          oQz = projScratch[2];
                        }
                      }
                    }
                  }
                }
              }
              mCand = triCellNext[mCand];
            }
          }
        }
      }
      if (overM >= 0) {
        bestM = overM;
        bestD2 = overD2;
        bestQx = oQx;
        bestQy = oQy;
        bestQz = oQz;
        tunneledThroughCuff = true;
      }
    }
    const curAdvanceAfterP2a = bestM >= 0 ? (bestQx - px) * dirX + (bestQy - py) * dirY + (bestQz - pz) * dirZ : -1;
    if (cuffAnchors && cuffAnchors.length > 0 && (bestM < 0 || bestD2 > 6e-3 * 6e-3 || curAdvanceAfterP2a < stepSize * 0.28)) {
      for (let ci = 0; ci < cuffAnchors.length; ci++) {
        const cuff = cuffAnchors[ci];
        const cuffH = Math.max(8e-3, cuff.maxY - cuff.minY);
        const cuffReachPad = Math.max(0.02, faceUnit * 0.09);
        if (candY < cuff.minY - cuffReachPad || candY > cuff.maxY + cuffReachPad) {
          continue;
        }
        let axX = cuff.axis[0];
        let axY = cuff.axis[1];
        let axZ = cuff.axis[2];
        if (dirSign > 0 ? axY > 0 : axY < 0) {
          axX = -axX;
          axY = -axY;
          axZ = -axZ;
        }
        if (dirX * axX + dirY * axY + dirZ * axZ < -0.2) continue;
        const rcx = candX - cuff.center[0];
        const rcy = candY - cuff.center[1];
        const rcz = candZ - cuff.center[2];
        const axProj = rcx * axX + rcy * axY + rcz * axZ;
        const radX = rcx - axProj * axX;
        const radY = rcy - axProj * axY;
        const radZ = rcz - axProj * axZ;
        const radDist = Math.hypot(radX, radY, radZ);
        if (radDist > cuff.outerRadius * 1.5 + cuffReachPad * 0.65 || Math.abs(axProj) > cuffH * 0.85 + cuffReachPad) {
          continue;
        }
        const exitPad = Math.max(0.012, faceUnit * 0.035);
        const portalX = cuff.center[0] + axX * (cuffH * 0.5 + exitPad);
        const portalY = cuff.center[1] + axY * (cuffH * 0.5 + exitPad);
        const portalZ = cuff.center[2] + axZ * (cuffH * 0.5 + exitPad);
        const maxPortalR = Math.max(0.042, faceUnit * 0.2, cuff.outerRadius * 1.6 + exitPad);
        const maxPortalRSq = maxPortalR * maxPortalR;
        const minGx = Math.floor((portalX - maxPortalR) / triCellSize);
        const maxGx = Math.floor((portalX + maxPortalR) / triCellSize);
        const minGy = Math.floor((portalY - maxPortalR) / triCellSize);
        const maxGy = Math.floor((portalY + maxPortalR) / triCellSize);
        const minGz = Math.floor((portalZ - maxPortalR) / triCellSize);
        const maxGz = Math.floor((portalZ + maxPortalR) / triCellSize);
        let exitM = -1;
        let exitD2 = maxPortalRSq;
        let eQx = 0, eQy = 0, eQz = 0;
        for (let gz = minGz; gz <= maxGz; gz++) {
          for (let gy = minGy; gy <= maxGy; gy++) {
            for (let gx = minGx; gx <= maxGx; gx++) {
              let mCand = triCellHead[hashGrid3D(gx, gy, gz)];
              while (mCand !== -1) {
                const sCand = samples[scalpTriIdx[mCand]];
                const exitAx = (sCand.px - cuff.center[0]) * axX + (sCand.py - cuff.center[1]) * axY + (sCand.pz - cuff.center[2]) * axZ;
                if (exitAx >= cuffH * 0.16) {
                  const d2 = closestPointOnTriangle(
                    portalX,
                    portalY,
                    portalZ,
                    sCand,
                    projScratch
                  );
                  if (d2 < exitD2 && !(isEmptyExteriorAirBetween && isEmptyExteriorAirBetween(
                    portalX,
                    portalY,
                    portalZ,
                    projScratch[0],
                    projScratch[1],
                    projScratch[2]
                  ))) {
                    const stepFwd = (projScratch[0] - px) * axX + (projScratch[1] - py) * axY + (projScratch[2] - pz) * axZ;
                    if (stepFwd >= stepSize * 0.35) {
                      exitD2 = d2;
                      exitM = mCand;
                      eQx = projScratch[0];
                      eQy = projScratch[1];
                      eQz = projScratch[2];
                    }
                  }
                }
                mCand = triCellNext[mCand];
              }
            }
          }
        }
        if (exitM >= 0) {
          let tDx = dirX * 0.35 + axX * 0.65;
          let tDy = dirY * 0.35 + axY * 0.65;
          let tDz = dirZ * 0.35 + axZ * 0.65;
          const tDl = Math.hypot(tDx, tDy, tDz) || 1;
          tDx /= tDl;
          tDy /= tDl;
          tDz /= tDl;
          let wX = px + tDx * stepSize;
          let wY = py + tDy * stepSize;
          let wZ = pz + tDz * stepSize;
          const wRelX = wX - cuff.center[0];
          const wRelY = wY - cuff.center[1];
          const wRelZ = wZ - cuff.center[2];
          const wAx = wRelX * axX + wRelY * axY + wRelZ * axZ;
          let wRadX = wRelX - wAx * axX;
          let wRadY = wRelY - wAx * axY;
          let wRadZ = wRelZ - wAx * axZ;
          const wRadL = Math.hypot(wRadX, wRadY, wRadZ);
          const maxWaistR = Math.max(28e-4, cuff.innerRadius * 0.58);
          if (wRadL > maxWaistR) {
            const sClamp = maxWaistR / wRadL;
            wRadX *= sClamp;
            wRadY *= sClamp;
            wRadZ *= sClamp;
            wX = cuff.center[0] + wAx * axX + wRadX;
            wY = cuff.center[1] + wAx * axY + wRadY;
            wZ = cuff.center[2] + wAx * axZ + wRadZ;
          }
          const dToExit = Math.hypot(eQx - wX, eQy - wY, eQz - wZ);
          if (dToExit <= stepSize * 1.15 || wAx >= cuffH * 0.5 + 2e-3) {
            bestQx = eQx;
            bestQy = eQy;
            bestQz = eQz;
          } else {
            bestQx = wX;
            bestQy = wY;
            bestQz = wZ;
          }
          bestM = exitM;
          bestD2 = 0;
          tunneledThroughCuff = true;
          break;
        }
      }
    }
    if ((bestM < 0 || bestD2 > 0.0155 * 0.0155 || (bestQx - px) * dirX + (bestQy - py) * dirY + (bestQz - pz) * dirZ < stepSize * 0.24) && !tunneledThroughCuff && dirSign > 0 && earCutoutWeight[mCur] > 0.5) {
      const rdx = earCutoutDir[mCur * 3];
      const rdy = earCutoutDir[mCur * 3 + 1];
      const rdz = earCutoutDir[mCur * 3 + 2];
      const halfStep = stepSize * 0.72;
      const hx = px + rdx * halfStep;
      const hy = py + rdy * halfStep;
      const hz = pz + rdz * halfStep;
      for (let i = 0; i < r1Count; i++) {
        const nb = ring1Buf[i];
        const snb = samples[scalpTriIdx[nb]];
        const d2 = closestPointOnTriangle(hx, hy, hz, snb, projScratch);
        if (d2 < 0.012 * 0.012 && !isInsideExposedEarVolume(
          projScratch[0],
          projScratch[1],
          projScratch[2]
        )) {
          const adv = (projScratch[0] - px) * rdx + (projScratch[1] - py) * rdy + (projScratch[2] - pz) * rdz;
          if (adv >= stepSize * 0.22) {
            bestM = nb;
            bestD2 = d2;
            bestQx = projScratch[0];
            bestQy = projScratch[1];
            bestQz = projScratch[2];
            break;
          }
        }
      }
    }
    if (bestM < 0 || bestD2 > 0.016 * 0.016) {
      return false;
    }
    const advance = (bestQx - px) * dirX + (bestQy - py) * dirY + (bestQz - pz) * dirZ;
    if (advance < stepSize * 0.22 && earCutoutWeight[bestM] <= 0.5 && !tunneledThroughCuff) {
      return false;
    }
    if (Math.hypot(bestQx - px, bestQy - py, bestQz - pz) < stepSize * 0.18) {
      return false;
    }
    if (!tunneledThroughCuff && (hasRibbonBoundary[bestM] > 0 || hasEarCutoutBoundary[bestM] > 0)) {
      const sNext = samples[scalpTriIdx[bestM]];
      let wx = dirY * sNext.pnz - dirZ * sNext.pny;
      let wy = dirZ * sNext.pnx - dirX * sNext.pnz;
      let wz = dirX * sNext.pny - dirY * sNext.pnx;
      const wl = Math.hypot(wx, wy, wz);
      if (wl > 1e-5) {
        wx /= wl;
        wy /= wl;
        wz /= wl;
        const probeDist = 85e-4;
        let minPlusD2 = Infinity;
        let minMinusD2 = Infinity;
        const tNext = scalpTriIdx[bestM];
        for (let k = 0; k < 3; k++) {
          const w = triWeldedIndices[tNext * 3 + k];
          for (let ptr = vertOffsets[w]; ptr < vertOffsets[w + 1]; ptr++) {
            const nb = vertScalpTris[ptr];
            const snb = samples[scalpTriIdx[nb]];
            const dp = closestPointOnTriangle(
              bestQx + wx * probeDist,
              bestQy + wy * probeDist,
              bestQz + wz * probeDist,
              snb,
              probeScratch
            );
            if (dp < minPlusD2) minPlusD2 = dp;
            const dm = closestPointOnTriangle(
              bestQx - wx * probeDist,
              bestQy - wy * probeDist,
              bestQz - wz * probeDist,
              snb,
              probeScratch
            );
            if (dm < minMinusD2) minMinusD2 = dm;
          }
        }
        const errPlus = Math.sqrt(minPlusD2);
        const errMinus = Math.sqrt(minMinusD2);
        if (Math.abs(errPlus - errMinus) > 12e-4) {
          const shift = THREE7.MathUtils.clamp(
            (errMinus - errPlus) * 0.42,
            -32e-4,
            32e-4
          );
          closestPointOnTriangle(
            bestQx + wx * shift,
            bestQy + wy * shift,
            bestQz + wz * shift,
            sNext,
            probeScratch
          );
          if (!isInsideExposedEarVolume(
            probeScratch[0],
            probeScratch[1],
            probeScratch[2]
          )) {
            bestQx = probeScratch[0];
            bestQy = probeScratch[1];
            bestQz = probeScratch[2];
          }
        }
      }
    }
    outState[0] = bestQx;
    outState[1] = bestQy;
    outState[2] = bestQz;
    outState[3] = bestM;
    return true;
  };
  const stepState = new Float64Array(4);
  const upPtsBuf = new Float32Array(240 * 3);
  const upTriBuf = new Int32Array(240);
  const dnPtsBuf = new Float32Array(240 * 3);
  const dnTriBuf = new Int32Array(240);
  const cranBottomY = cranCy - cranRy;
  const drapeBelowSkull = Math.max(0, cranBottomY - scalpMinY);
  const maxPhysicalLockArc = cranRy * (1.08 + 0.16 * earTuckLengthFactor) + drapeBelowSkull * 1.44;
  const isShortHaircut = semantics.resolvedHairstyle === "shortMedium";
  const traceBidirectionalLock = (mSeed) => {
    const s0 = samples[scalpTriIdx[mSeed]];
    const stepSize = 8e-3;
    let localMaxLockArc = maxPhysicalLockArc;
    if (isShortHaircut && earTuckLengthFactor < 0.35 && !semantics.isCustomRootPoints) {
      const absSeedDx = Math.abs(s0.px - noseX);
      const crownHeightAlpha = smoothstepMacro(
        earCy - faceUnit * 0.05,
        foreheadHairlineY + faceUnit * 0.08,
        s0.py
      );
      const frontPompadourAlpha = smoothstepMacro(
        cranCz - cranRz * 0.15,
        cranCz + cranRz * 0.65,
        s0.pz
      );
      const lateralTempleAlpha = smoothstepMacro(
        cranRx * 0.52,
        cranRx * 0.86,
        absSeedDx
      );
      const dSkull = Math.max(
        0,
        Math.hypot(
          (s0.px - cranCx) / cranRx,
          (s0.py - cranCy) / cranRy,
          (s0.pz - cranCz) / cranRz
        ) - 1
      );
      const regionalUnit = 0.33 + 0.14 * crownHeightAlpha + 0.09 * frontPompadourAlpha * crownHeightAlpha + Math.min(0.22, dSkull * 0.65) - 0.05 * lateralTempleAlpha * (1 - 0.5 * crownHeightAlpha);
      localMaxLockArc = Math.min(
        maxPhysicalLockArc,
        Math.max(0.095, faceUnit * regionalUnit)
      );
    }
    const maxUpArc = isShortHaircut && earTuckLengthFactor < 0.35 ? localMaxLockArc * 0.58 : localMaxLockArc * 0.85;
    const maxUpSteps = Math.min(
      195,
      Math.max(16, Math.ceil(maxUpArc / stepSize))
    );
    const maxDnSteps = Math.min(
      235,
      Math.max(20, Math.ceil(localMaxLockArc * 0.96 / stepSize))
    );
    let upCount = 0;
    let upLen = 0;
    {
      let px = s0.px, py = s0.py, pz = s0.pz;
      let mCur = mSeed;
      let dx = -lockFlow[mSeed * 3];
      let dy = -lockFlow[mSeed * 3 + 1];
      let dz = -lockFlow[mSeed * 3 + 2];
      for (let step = 0; step < maxUpSteps; step++) {
        if (!stepAlongSurface(px, py, pz, mCur, dx, dy, dz, -1, stepSize, stepState)) {
          break;
        }
        const qx = stepState[0], qy = stepState[1], qz = stepState[2];
        const mNext = stepState[3] | 0;
        if (semantics.isCustomRootPoints && semantics.hairRootPoints.length > 0) {
          let curMinD = Infinity;
          let nextMinD = Infinity;
          const roots = semantics.hairRootPoints;
          for (let k = 0; k < roots.length; k++) {
            const rp = roots[k];
            const dc = Math.hypot(px - rp[0], py - rp[1], pz - rp[2]);
            const dn = Math.hypot(qx - rp[0], qy - rp[1], qz - rp[2]);
            if (dc < curMinD) curMinD = dc;
            if (dn < nextMinD) nextMinD = dn;
          }
          if (nextMinD < 0.032 || curMinD < 0.24 && nextMinD > curMinD + 25e-4) {
            break;
          }
        } else if (isShortHaircut) {
          if (qy < browY - faceUnit * 0.08) {
            break;
          }
          if (qz < cranCz - cranRz * 0.35 && py < earCy + faceUnit * 0.25 && qy < py - 3e-3) {
            break;
          }
        } else {
          const crossedSagittalMidline = py > foreheadHairlineY - faceUnit * 0.06 && (px - noseX) * (qx - noseX) <= 0;
          const descendingPastCrownParting = py > foreheadHairlineY - faceUnit * 0.03 && Math.abs(qx - noseX) < cranRx * 0.28 && qy < py - 24e-4;
          if (crossedSagittalMidline || descendingPastCrownParting) {
            break;
          }
        }
        if (upCount >= 14) {
          const prev14Idx = (upCount - 14) * 3;
          const netDisp = Math.hypot(
            qx - upPtsBuf[prev14Idx],
            qy - upPtsBuf[prev14Idx + 1],
            qz - upPtsBuf[prev14Idx + 2]
          );
          if (netDisp < stepSize * 5.6) break;
        }
        const segD = Math.hypot(qx - px, qy - py, qz - pz);
        if (upLen + segD > maxUpArc) break;
        upLen += segD;
        upPtsBuf[upCount * 3] = qx;
        upPtsBuf[upCount * 3 + 1] = qy;
        upPtsBuf[upCount * 3 + 2] = qz;
        upTriBuf[upCount] = mNext;
        upCount++;
        const nfx = -lockFlow[mNext * 3];
        const nfy = -lockFlow[mNext * 3 + 1];
        const nfz = -lockFlow[mNext * 3 + 2];
        const upDot = nfx * dx + nfy * dy + nfz * dz;
        const allowBraidWeaveTurnUp = isDetachedM[mNext] === 1 && nfy > 0.14 && upDot > -0.26;
        if (upDot < 0.2 && !allowBraidWeaveTurnUp) {
          break;
        }
        dx = dx * 0.28 + nfx * 0.72;
        dy = dy * 0.28 + nfy * 0.72;
        dz = dz * 0.28 + nfz * 0.72;
        const dl = Math.hypot(dx, dy, dz) || 1;
        dx /= dl;
        dy /= dl;
        dz /= dl;
        px = qx;
        py = qy;
        pz = qz;
        mCur = mNext;
      }
    }
    const rootX = upCount > 0 ? upPtsBuf[(upCount - 1) * 3] : s0.px;
    const rootY = upCount > 0 ? upPtsBuf[(upCount - 1) * 3 + 1] : s0.py;
    const rootZ = upCount > 0 ? upPtsBuf[(upCount - 1) * 3 + 2] : s0.pz;
    const isLateralTempleOrigin = Math.abs(rootX - noseX) >= cranRx * 0.54 && rootY <= foreheadHairlineY + faceUnit * 0.04 && rootZ >= earCz - earRz * 0.35;
    let dnCount = 0;
    let dnLen = 0;
    {
      let px = s0.px, py = s0.py, pz = s0.pz;
      let mCur = mSeed;
      let dx = lockFlow[mSeed * 3];
      let dy = lockFlow[mSeed * 3 + 1];
      let dz = lockFlow[mSeed * 3 + 2];
      for (let step = 0; step < maxDnSteps; step++) {
        if (!stepAlongSurface(px, py, pz, mCur, dx, dy, dz, 1, stepSize, stepState)) {
          break;
        }
        const qx = stepState[0], qy = stepState[1], qz = stepState[2];
        const mNext = stepState[3] | 0;
        if (py < chinY && qy > py + 42e-4) {
          break;
        }
        if (isShortHaircut) {
          if (py < earCy - faceUnit * 0.06 && qy > py + 42e-4) {
            break;
          }
        } else if (py < foreheadHairlineY && qy > py + 42e-4 && (qz >= pz - 12e-4 || py < earCy - faceUnit * 0.15)) {
          break;
        }
        if ((earTuckLengthFactor < 0.38 || templeIsShortSwept) && isLateralTempleOrigin) {
          if (isDetachedM[mCur] === 0 && isDetachedM[mNext] === 1) {
            break;
          }
          const maxTempleArc = templeIsShortSwept ? faceUnit * 0.56 : faceUnit * 0.34;
          const passedBehindEar = qz < earCz - earRz * (0.95 + 0.45 * templeFill);
          const droppedBelowEarRear = qz < earCz - earRz * 0.35 && qy < earCy - earRy * (templeIsShortSwept ? 1.05 : 0.78);
          if (passedBehindEar && upLen + dnLen > maxTempleArc || droppedBelowEarRear) {
            break;
          }
        }
        const sPrevTri = samples[scalpTriIdx[mCur]];
        const sNextTri = samples[scalpTriIdx[mNext]];
        const rawNormDot = sPrevTri.nx * sNextTri.nx + sPrevTri.ny * sNextTri.ny + sPrevTri.nz * sNextTri.nz;
        const proxyNormDot = sPrevTri.pnx * sNextTri.pnx + sPrevTri.pny * sNextTri.pny + sPrevTri.pnz * sNextTri.pnz;
        const isDetachedStep = isDetachedM[mCur] === 1 || isDetachedM[mNext] === 1;
        if (isDetachedStep) {
          if (proxyNormDot < -0.25) {
            break;
          }
        } else if (earTuckLengthFactor > 0.45) {
          if (rawNormDot < 0.05 && proxyNormDot < 0.18 && sNextTri.cavity > 0.52) {
            break;
          }
        } else if (rawNormDot < 0.08 && sNextTri.cavity > 0.48) {
          break;
        }
        if (dnCount >= 14) {
          const prev14Idx = (dnCount - 14) * 3;
          const netDisp = Math.hypot(
            qx - dnPtsBuf[prev14Idx],
            qy - dnPtsBuf[prev14Idx + 1],
            qz - dnPtsBuf[prev14Idx + 2]
          );
          if (netDisp < stepSize * 5.6) break;
        }
        const segD = Math.hypot(qx - px, qy - py, qz - pz);
        if (upLen + dnLen + segD > localMaxLockArc) break;
        dnLen += segD;
        dnPtsBuf[dnCount * 3] = qx;
        dnPtsBuf[dnCount * 3 + 1] = qy;
        dnPtsBuf[dnCount * 3 + 2] = qz;
        dnTriBuf[dnCount] = mNext;
        dnCount++;
        const nfx = lockFlow[mNext * 3];
        const nfy = lockFlow[mNext * 3 + 1];
        const nfz = lockFlow[mNext * 3 + 2];
        const dnDot = nfx * dx + nfy * dy + nfz * dz;
        const allowBraidWeaveTurnDn = isDetachedM[mNext] === 1 && nfy < -0.14 && dnDot > -0.26;
        if (dnDot < 0.18 && !allowBraidWeaveTurnDn) {
          break;
        }
        dx = dx * 0.28 + nfx * 0.72;
        dy = dy * 0.28 + nfy * 0.72;
        dz = dz * 0.28 + nfz * 0.72;
        const dl = Math.hypot(dx, dy, dz) || 1;
        dx /= dl;
        dy /= dl;
        dz /= dl;
        px = qx;
        py = qy;
        pz = qz;
        mCur = mNext;
      }
    }
    const nPts = upCount + 1 + dnCount;
    if (nPts < 2) {
      const halfSpan = Math.max(
        9e-3,
        Math.sqrt(Math.max(1e-6, s0.area)) * 1.15
      );
      const fx = lockFlow[mSeed * 3];
      const fy = lockFlow[mSeed * 3 + 1];
      const fz = lockFlow[mSeed * 3 + 2];
      const pts2 = new Float32Array([
        s0.px - fx * halfSpan,
        s0.py - fy * halfSpan,
        s0.pz - fz * halfSpan,
        s0.px + fx * halfSpan,
        s0.py + fy * halfSpan,
        s0.pz + fz * halfSpan
      ]);
      const triIndices2 = new Int32Array([mSeed, mSeed]);
      return { pts: pts2, triIndices: triIndices2, nPts: 2, arcLength: halfSpan * 2 };
    }
    const pts = new Float32Array(nPts * 3);
    const triIndices = new Int32Array(nPts);
    let writePtr = 0;
    for (let i = upCount - 1; i >= 0; i--) {
      pts[writePtr * 3] = upPtsBuf[i * 3];
      pts[writePtr * 3 + 1] = upPtsBuf[i * 3 + 1];
      pts[writePtr * 3 + 2] = upPtsBuf[i * 3 + 2];
      triIndices[writePtr] = upTriBuf[i];
      writePtr++;
    }
    pts[writePtr * 3] = s0.px;
    pts[writePtr * 3 + 1] = s0.py;
    pts[writePtr * 3 + 2] = s0.pz;
    triIndices[writePtr] = mSeed;
    writePtr++;
    for (let i = 0; i < dnCount; i++) {
      pts[writePtr * 3] = dnPtsBuf[i * 3];
      pts[writePtr * 3 + 1] = dnPtsBuf[i * 3 + 1];
      pts[writePtr * 3 + 2] = dnPtsBuf[i * 3 + 2];
      triIndices[writePtr] = dnTriBuf[i];
      writePtr++;
    }
    let arcLength = 0;
    let flowAlignSum = 0;
    for (let i = 1; i < nPts; i++) {
      const sdx = pts[i * 3] - pts[(i - 1) * 3];
      const sdy = pts[i * 3 + 1] - pts[(i - 1) * 3 + 1];
      const sdz = pts[i * 3 + 2] - pts[(i - 1) * 3 + 2];
      arcLength += Math.hypot(sdx, sdy, sdz);
      const mSeg = triIndices[i - 1];
      flowAlignSum += sdx * lockFlow[mSeg * 3] + sdy * lockFlow[mSeg * 3 + 1] + sdz * lockFlow[mSeg * 3 + 2];
      if (cranialPolarityDirections && !isDetachedM[mSeg] && samples[scalpTriIdx[mSeg]].py >= chinY) {
        const aSeg = scalpActivePos[mSeg];
        flowAlignSum += (sdx * cranialPolarityDirections[aSeg * 3] + sdy * cranialPolarityDirections[aSeg * 3 + 1] + sdz * cranialPolarityDirections[aSeg * 3 + 2]) * 1.25;
      }
    }
    if (flowAlignSum < 0) {
      const half = nPts >>> 1;
      for (let i = 0; i < half; i++) {
        const j = nPts - 1 - i;
        for (let c = 0; c < 3; c++) {
          const tmpP = pts[i * 3 + c];
          pts[i * 3 + c] = pts[j * 3 + c];
          pts[j * 3 + c] = tmpP;
        }
        const tmpT = triIndices[i];
        triIndices[i] = triIndices[j];
        triIndices[j] = tmpT;
      }
    }
    return { pts, triIndices, nPts, arcLength };
  };
  const tipSeeds = [];
  for (let m = 0; m < M; m++) {
    if (earTuckLengthFactor > 0.42 && hasEarCutoutBoundary[m] === 1) continue;
    const t = scalpTriIdx[m];
    const s = samples[t];
    const fx = lockFlow[m * 3];
    const fy = lockFlow[m * 3 + 1];
    const fz = lockFlow[m * 3 + 2];
    let maxForward = 0;
    for (let k = 0; k < 3; k++) {
      const w = triWeldedIndices[t * 3 + k];
      for (let ptr = vertOffsets[w]; ptr < vertOffsets[w + 1]; ptr++) {
        const nb = vertScalpTris[ptr];
        if (nb === m) continue;
        const snb = samples[scalpTriIdx[nb]];
        const fwd = (snb.px - s.px) * fx + (snb.py - s.py) * fy + (snb.pz - s.pz) * fz;
        if (fwd > maxForward) maxForward = fwd;
      }
    }
    if (maxForward < 55e-4) {
      tipSeeds.push(m);
    }
  }
  tipSeeds.sort((a, b) => {
    const sa = samples[scalpTriIdx[a]];
    const sb = samples[scalpTriIdx[b]];
    const scoreA = -sa.py + (hasRibbonBoundary[a] ? 0.25 : 0);
    const scoreB = -sb.py + (hasRibbonBoundary[b] ? 0.25 : 0);
    return scoreB - scoreA;
  });
  const triMinDistSq = new Float64Array(M).fill(Infinity);
  const rawLocks = [];
  const maxMacroLocks = isShortHaircut ? 460 : M > 15e3 ? 480 : 360;
  const coverRadius = isShortHaircut ? 0.028 : 0.036;
  const markCoverage = (traced) => {
    const { pts, nPts } = traced;
    for (let p = 0; p < nPts; p++) {
      const x = pts[p * 3];
      const y = pts[p * 3 + 1];
      const z = pts[p * 3 + 2];
      let tx, ty, tz;
      if (p === 0) {
        tx = pts[3] - x;
        ty = pts[4] - y;
        tz = pts[5] - z;
      } else {
        tx = x - pts[(p - 1) * 3];
        ty = y - pts[(p - 1) * 3 + 1];
        tz = z - pts[(p - 1) * 3 + 2];
      }
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl;
      ty /= tl;
      tz /= tl;
      const minGx = Math.floor((x - coverRadius) / triCellSize);
      const maxGx = Math.floor((x + coverRadius) / triCellSize);
      const minGy = Math.floor((y - coverRadius) / triCellSize);
      const maxGy = Math.floor((y + coverRadius) / triCellSize);
      const minGz = Math.floor((z - coverRadius) / triCellSize);
      const maxGz = Math.floor((z + coverRadius) / triCellSize);
      for (let gz = minGz; gz <= maxGz; gz++) {
        for (let gy = minGy; gy <= maxGy; gy++) {
          for (let gx = minGx; gx <= maxGx; gx++) {
            let m = triCellHead[hashGrid3D(gx, gy, gz)];
            while (m !== -1) {
              const s = samples[scalpTriIdx[m]];
              const dx = s.px - x;
              const dy = s.py - y;
              const dz = s.pz - z;
              const d2 = dx * dx + dy * dy + dz * dz;
              if (d2 < triMinDistSq[m]) {
                const fDot = lockFlow[m * 3] * tx + lockFlow[m * 3 + 1] * ty + lockFlow[m * 3 + 2] * tz;
                if (fDot > 0.15) {
                  triMinDistSq[m] = d2;
                }
              }
              m = triCellNext[m];
            }
          }
        }
      }
    }
  };
  const tipMinUncoveredSq = isShortHaircut ? 0.017 * 0.017 : 0.021 * 0.021;
  const minPrimaryLockLen = earTuckLengthFactor > 0.5 ? Math.max(0.18, faceUnit * 0.44) : 0.028;
  for (let i = 0; i < tipSeeds.length && rawLocks.length < 220; i++) {
    const mTip = tipSeeds[i];
    if (triMinDistSq[mTip] <= tipMinUncoveredSq) continue;
    const traced = traceBidirectionalLock(mTip);
    const reqPrimaryLen = isDetachedM[mTip] === 1 ? 0.036 : templeIsShortSwept ? Math.max(0.055, faceUnit * 0.18) : minPrimaryLockLen;
    if (traced.arcLength < reqPrimaryLen) continue;
    rawLocks.push(traced);
    markCoverage(traced);
  }
  const targetCoverDistSq = hasDetachedBraidOrTail ? 0.016 * 0.016 : isShortHaircut ? 0.017 * 0.017 : 0.021 * 0.021;
  const minPhase2LongLockLen = Math.max(0.22, faceUnit * 0.52);
  while (rawLocks.length < maxMacroLocks) {
    let worstM = -1;
    let worstScore = targetCoverDistSq;
    for (let m = 0; m < M; m++) {
      const d2 = triMinDistSq[m];
      if (d2 <= targetCoverDistSq) continue;
      const cappedD2 = Math.min(0.16, d2);
      const crownPriority = 1 + 0.22 * samples[scalpTriIdx[m]].yNorm + 0.18 * earCutoutWeight[m] + (isDetachedM[m] === 1 ? 0.24 : 0);
      const score = cappedD2 * crownPriority;
      if (score > worstScore) {
        worstScore = score;
        worstM = m;
      }
    }
    if (worstM === -1) break;
    const traced = traceBidirectionalLock(worstM);
    const minReqPhase2 = isDetachedM[worstM] === 1 ? 0.034 : isShortHaircut ? 0.032 : templeIsShortSwept ? Math.max(0.055, faceUnit * 0.18) : earTuckLengthFactor > 0.5 ? minPhase2LongLockLen : 0.032;
    if (traced.arcLength < minReqPhase2) {
      triMinDistSq[worstM] = 0;
      continue;
    }
    rawLocks.push(traced);
    markCoverage(traced);
    if (triMinDistSq[worstM] > targetCoverDistSq * 0.5) {
      triMinDistSq[worstM] = 0;
    }
  }
  if (rawLocks.length === 0) {
    return { locks: [], triangleLockIds };
  }
  const stationCount = 40;
  const K = rawLocks.length;
  const locks = new Array(K);
  for (let lid = 0; lid < K; lid++) {
    const raw = rawLocks[lid];
    const nRaw = raw.nPts;
    let pts = raw.pts;
    if (nRaw >= 4) {
      let scratch = new Float32Array(nRaw * 3);
      for (let pass = 0; pass < 2; pass++) {
        scratch.set(pts);
        for (let k = 1; k < nRaw - 1; k++) {
          scratch[k * 3] = pts[(k - 1) * 3] * 0.22 + pts[k * 3] * 0.56 + pts[(k + 1) * 3] * 0.22;
          scratch[k * 3 + 1] = pts[(k - 1) * 3 + 1] * 0.22 + pts[k * 3 + 1] * 0.56 + pts[(k + 1) * 3 + 1] * 0.22;
          scratch[k * 3 + 2] = pts[(k - 1) * 3 + 2] * 0.22 + pts[k * 3 + 2] * 0.56 + pts[(k + 1) * 3 + 2] * 0.22;
        }
        pts = scratch;
        scratch = new Float32Array(nRaw * 3);
      }
    }
    const cumLen = new Float32Array(nRaw);
    let totalLen = 0;
    for (let k = 1; k < nRaw; k++) {
      totalLen += Math.hypot(
        pts[k * 3] - pts[(k - 1) * 3],
        pts[k * 3 + 1] - pts[(k - 1) * 3 + 1],
        pts[k * 3 + 2] - pts[(k - 1) * 3 + 2]
      );
      cumLen[k] = totalLen;
    }
    totalLen = Math.max(0.012, totalLen);
    const spinePositions = new Float32Array(stationCount * 3);
    const spineTangents = new Float32Array(stationCount * 3);
    const widthAxes = new Float32Array(stationCount * 3);
    const normalAxes = new Float32Array(stationCount * 3);
    const spineColors = new Float32Array(stationCount * 3);
    const spineProxyNormals = new Float32Array(stationCount * 3);
    const spineCavities = new Float32Array(stationCount);
    const stationRootPositions = new Float32Array(stationCount * 3);
    const stationScalpWeights = new Float32Array(stationCount);
    let segPtr = 0;
    for (let s = 0; s < stationCount; s++) {
      const targetD = s / (stationCount - 1) * cumLen[nRaw - 1];
      while (segPtr < nRaw - 2 && cumLen[segPtr + 1] < targetD) {
        segPtr++;
      }
      const d0 = cumLen[segPtr];
      const d1 = cumLen[segPtr + 1];
      const alpha = d1 > d0 + 1e-7 ? (targetD - d0) / (d1 - d0) : 0;
      const inv = 1 - alpha;
      spinePositions[s * 3] = pts[segPtr * 3] * inv + pts[(segPtr + 1) * 3] * alpha;
      spinePositions[s * 3 + 1] = pts[segPtr * 3 + 1] * inv + pts[(segPtr + 1) * 3 + 1] * alpha;
      spinePositions[s * 3 + 2] = pts[segPtr * 3 + 2] * inv + pts[(segPtr + 1) * 3 + 2] * alpha;
      const m0 = raw.triIndices[segPtr];
      const m1 = raw.triIndices[Math.min(nRaw - 1, segPtr + 1)];
      const a0 = scalpActivePos[m0];
      const a1 = scalpActivePos[m1];
      const tri0 = samples[scalpTriIdx[m0]];
      const tri1 = samples[scalpTriIdx[m1]];
      spineColors[s * 3] = sampleCleanColors[a0 * 3] * inv + sampleCleanColors[a1 * 3] * alpha;
      spineColors[s * 3 + 1] = sampleCleanColors[a0 * 3 + 1] * inv + sampleCleanColors[a1 * 3 + 1] * alpha;
      spineColors[s * 3 + 2] = sampleCleanColors[a0 * 3 + 2] * inv + sampleCleanColors[a1 * 3 + 2] * alpha;
      const pnx = tri0.pnx * inv + tri1.pnx * alpha;
      const pny = tri0.pny * inv + tri1.pny * alpha;
      const pnz = tri0.pnz * inv + tri1.pnz * alpha;
      const pnl = Math.hypot(pnx, pny, pnz) || 1;
      spineProxyNormals[s * 3] = pnx / pnl;
      spineProxyNormals[s * 3 + 1] = pny / pnl;
      spineProxyNormals[s * 3 + 2] = pnz / pnl;
      spineCavities[s] = tri0.cavity * inv + tri1.cavity * alpha;
      stationRootPositions[s * 3] = inferredRootPositions[a0 * 3] * inv + inferredRootPositions[a1 * 3] * alpha;
      stationRootPositions[s * 3 + 1] = inferredRootPositions[a0 * 3 + 1] * inv + inferredRootPositions[a1 * 3 + 1] * alpha;
      stationRootPositions[s * 3 + 2] = inferredRootPositions[a0 * 3 + 2] * inv + inferredRootPositions[a1 * 3 + 2] * alpha;
    }
    for (let s = 0; s < stationCount; s++) {
      let tx, ty, tz;
      if (s === 0) {
        tx = spinePositions[3] - spinePositions[0];
        ty = spinePositions[4] - spinePositions[1];
        tz = spinePositions[5] - spinePositions[2];
      } else if (s === stationCount - 1) {
        tx = spinePositions[s * 3] - spinePositions[(s - 1) * 3];
        ty = spinePositions[s * 3 + 1] - spinePositions[(s - 1) * 3 + 1];
        tz = spinePositions[s * 3 + 2] - spinePositions[(s - 1) * 3 + 2];
      } else {
        tx = spinePositions[(s + 1) * 3] - spinePositions[(s - 1) * 3];
        ty = spinePositions[(s + 1) * 3 + 1] - spinePositions[(s - 1) * 3 + 1];
        tz = spinePositions[(s + 1) * 3 + 2] - spinePositions[(s - 1) * 3 + 2];
      }
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl;
      ty /= tl;
      tz /= tl;
      spineTangents[s * 3] = tx;
      spineTangents[s * 3 + 1] = ty;
      spineTangents[s * 3 + 2] = tz;
      let nx = spineProxyNormals[s * 3];
      let ny = spineProxyNormals[s * 3 + 1];
      let nz = spineProxyNormals[s * 3 + 2];
      const nDotT = nx * tx + ny * ty + nz * tz;
      nx -= nDotT * tx;
      ny -= nDotT * ty;
      nz -= nDotT * tz;
      let nl = Math.hypot(nx, ny, nz);
      if (nl < 1e-4) {
        nx = 0;
        ny = 0;
        nz = 1;
        nl = 1;
      }
      nx /= nl;
      ny /= nl;
      nz /= nl;
      if (s === 0) {
        const outDx = spinePositions[0] - cranCx;
        const outDy = spinePositions[1] - cranCy;
        const outDz = spinePositions[2] - cranCz;
        if (nx * outDx + ny * outDy + nz * outDz < 0) {
          nx = -nx;
          ny = -ny;
          nz = -nz;
        }
      } else if (nx * normalAxes[(s - 1) * 3] + ny * normalAxes[(s - 1) * 3 + 1] + nz * normalAxes[(s - 1) * 3 + 2] < 0) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
      normalAxes[s * 3] = nx;
      normalAxes[s * 3 + 1] = ny;
      normalAxes[s * 3 + 2] = nz;
      const wx = ty * nz - tz * ny;
      const wy = tz * nx - tx * nz;
      const wz = tx * ny - ty * nx;
      const wl = Math.hypot(wx, wy, wz) || 1;
      widthAxes[s * 3] = wx / wl;
      widthAxes[s * 3 + 1] = wy / wl;
      widthAxes[s * 3 + 2] = wz / wl;
    }
    const inferredRootOrigin = [
      stationRootPositions[0],
      stationRootPositions[1],
      stationRootPositions[2]
    ];
    locks[lid] = {
      id: lid,
      arcLength: totalLen,
      surfaceArea: 0,
      stationCount,
      inferredRootOrigin,
      spinePositions,
      spineTangents,
      widthAxes,
      normalAxes,
      halfWidths: new Float32Array(stationCount).fill(0.015),
      halfThicknesses: new Float32Array(stationCount).fill(6e-3),
      spineColors,
      spineProxyNormals,
      spineCavities,
      stationRootPositions,
      stationScalpWeights
    };
  }
  const stCellSize = 0.048;
  const totalStations = K * stationCount;
  const stCellHead = new Int32Array(GRID_BUCKETS).fill(-1);
  const stCellNext = new Int32Array(totalStations).fill(-1);
  const stationHintDetached = new Uint8Array(totalStations);
  for (let lid = 0; lid < K; lid++) {
    const pos = locks[lid].spinePositions;
    const raw = rawLocks[lid];
    const nRaw = raw.nPts;
    for (let s = 0; s < stationCount; s++) {
      const gIdx = lid * stationCount + s;
      const rawIdx = Math.min(
        nRaw - 1,
        Math.round(s / (stationCount - 1) * (nRaw - 1))
      );
      if (isDetachedM[raw.triIndices[rawIdx]] === 1) {
        stationHintDetached[gIdx] = 1;
      }
      const h = hashGrid3D(
        Math.floor(pos[s * 3] / stCellSize),
        Math.floor(pos[s * 3 + 1] / stCellSize),
        Math.floor(pos[s * 3 + 2] / stCellSize)
      );
      stCellNext[gIdx] = stCellHead[h];
      stCellHead[h] = gIdx;
    }
  }
  const widthBuckets = Array.from(
    { length: K },
    () => Array.from({ length: stationCount }, () => [])
  );
  const thickBuckets = Array.from(
    { length: K },
    () => Array.from({ length: stationCount }, () => [])
  );
  const stationAreaAcc = new Float64Array(totalStations);
  const stationDetachedArea = new Float64Array(totalStations);
  const stationRootSum = new Float64Array(totalStations * 3);
  for (let m = 0; m < M; m++) {
    const t = scalpTriIdx[m];
    const tri = samples[t];
    const triDetached = isDetachedM[m];
    const fx = lockFlow[m * 3];
    const fy = lockFlow[m * 3 + 1];
    const fz = lockFlow[m * 3 + 2];
    const gx = Math.floor(tri.px / stCellSize);
    const gy = Math.floor(tri.py / stCellSize);
    const gz = Math.floor(tri.pz / stCellSize);
    let bestLock = -1;
    let bestStation = 0;
    let bestCost = Infinity;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          let gIdx = stCellHead[hashGrid3D(gx + dx, gy + dy, gz + dz)];
          while (gIdx !== -1) {
            const lid = gIdx / stationCount | 0;
            const st = gIdx - lid * stationCount;
            const lk2 = locks[lid];
            const sx = lk2.spinePositions[st * 3];
            const sy = lk2.spinePositions[st * 3 + 1];
            const sz = lk2.spinePositions[st * 3 + 2];
            const rx2 = tri.px - sx;
            const ry2 = tri.py - sy;
            const rz2 = tri.pz - sz;
            const d2 = rx2 * rx2 + ry2 * ry2 + rz2 * rz2;
            if (d2 > 0.095 * 0.095) {
              gIdx = stCellNext[gIdx];
              continue;
            }
            const fDot = fx * lk2.spineTangents[st * 3] + fy * lk2.spineTangents[st * 3 + 1] + fz * lk2.spineTangents[st * 3 + 2];
            const flowPenalty = fDot >= 0.45 ? 1 : fDot >= 0 ? 1.55 : 3.6;
            const detachPenalty = triDetached !== stationHintDetached[gIdx] ? 6.5 : 1;
            const airPenalty = detachedCount > 0 && isEmptyExteriorAirBetween && d2 > 0.015 * 0.015 && isEmptyExteriorAirBetween(tri.px, tri.py, tri.pz, sx, sy, sz) ? 42 : 1;
            const cost = d2 * flowPenalty * detachPenalty * airPenalty;
            if (cost < bestCost) {
              bestCost = cost;
              bestLock = lid;
              bestStation = st;
            }
            gIdx = stCellNext[gIdx];
          }
        }
      }
    }
    if (bestLock === -1) {
      for (let lid = 0; lid < K; lid++) {
        const lk2 = locks[lid];
        for (let st = 0; st < stationCount; st++) {
          const gIdx = lid * stationCount + st;
          const sx = lk2.spinePositions[st * 3];
          const sy = lk2.spinePositions[st * 3 + 1];
          const sz = lk2.spinePositions[st * 3 + 2];
          const rx2 = tri.px - sx;
          const ry2 = tri.py - sy;
          const rz2 = tri.pz - sz;
          const d2 = rx2 * rx2 + ry2 * ry2 + rz2 * rz2;
          const fDot = fx * lk2.spineTangents[st * 3] + fy * lk2.spineTangents[st * 3 + 1] + fz * lk2.spineTangents[st * 3 + 2];
          const detachPenalty = triDetached !== stationHintDetached[gIdx] ? 6.5 : 1;
          const airPenalty = detachedCount > 0 && isEmptyExteriorAirBetween && d2 > 0.016 * 0.016 && isEmptyExteriorAirBetween(tri.px, tri.py, tri.pz, sx, sy, sz) ? 42 : 1;
          const cost = d2 * (fDot >= 0.2 ? 1 : 2.4) * detachPenalty * airPenalty;
          if (cost < bestCost) {
            bestCost = cost;
            bestLock = lid;
            bestStation = st;
          }
        }
      }
    }
    triangleLockIds[t] = bestLock;
    const lk = locks[bestLock];
    lk.surfaceArea += tri.area;
    const gChosen = bestLock * stationCount + bestStation;
    stationAreaAcc[gChosen] += tri.area;
    if (triDetached === 1) {
      stationDetachedArea[gChosen] += tri.area;
    }
    const aPos = scalpActivePos[m];
    stationRootSum[gChosen * 3] += inferredRootPositions[aPos * 3] * tri.area;
    stationRootSum[gChosen * 3 + 1] += inferredRootPositions[aPos * 3 + 1] * tri.area;
    stationRootSum[gChosen * 3 + 2] += inferredRootPositions[aPos * 3 + 2] * tri.area;
    const rx = tri.px - lk.spinePositions[bestStation * 3];
    const ry = tri.py - lk.spinePositions[bestStation * 3 + 1];
    const rz = tri.pz - lk.spinePositions[bestStation * 3 + 2];
    const wProj = Math.abs(
      rx * lk.widthAxes[bestStation * 3] + ry * lk.widthAxes[bestStation * 3 + 1] + rz * lk.widthAxes[bestStation * 3 + 2]
    );
    const nProj = Math.abs(
      rx * lk.normalAxes[bestStation * 3] + ry * lk.normalAxes[bestStation * 3 + 1] + rz * lk.normalAxes[bestStation * 3 + 2]
    );
    widthBuckets[bestLock][bestStation].push(wProj);
    thickBuckets[bestLock][bestStation].push(nProj);
  }
  const rawHW = new Float32Array(stationCount);
  const rawHT = new Float32Array(stationCount);
  const rootSmoothScratch = new Float32Array(stationCount * 3);
  for (let lid = 0; lid < K; lid++) {
    const lk = locks[lid];
    const fallbackHW = THREE7.MathUtils.clamp(
      Math.sqrt(Math.max(1e-6, lk.surfaceArea) / Math.max(0.03, lk.arcLength)) * 0.62,
      9e-3,
      0.036
    );
    const maxScalpStation = Math.round(
      (stationCount - 1) * (isShortHaircut ? 0.78 : 0.62)
    );
    for (let s = 0; s < stationCount; s++) {
      const gIdx = lid * stationCount + s;
      const stArea = stationAreaAcc[gIdx];
      if (stArea > 1e-8) {
        lk.stationRootPositions[s * 3] = stationRootSum[gIdx * 3] / stArea;
        lk.stationRootPositions[s * 3 + 1] = stationRootSum[gIdx * 3 + 1] / stArea;
        lk.stationRootPositions[s * 3 + 2] = stationRootSum[gIdx * 3 + 2] / stArea;
      }
      const sx = lk.spinePositions[s * 3];
      const sy = lk.spinePositions[s * 3 + 1];
      const sz = lk.spinePositions[s * 3 + 2];
      const stIsDetached = stationHintDetached[gIdx] === 1 || stArea > 1e-8 && stationDetachedArea[gIdx] > stArea * 0.45;
      const qCran = Math.hypot(
        (sx - cranCx) / cranRx,
        (sy - cranCy) / cranRy,
        (sz - cranCz) / cranRz
      );
      const inFrontOfFace = sz > noseZ - faceUnit * 0.38 && sy < foreheadHairlineY - faceUnit * 0.08;
      if (stIsDetached) {
        lk.stationScalpWeights[s] = 0;
      } else if (s === 0) {
        lk.stationScalpWeights[s] = Math.max(
          1e-5,
          stArea || lk.surfaceArea * 0.15
        );
      } else if (!inFrontOfFace && sy >= chinY + faceUnit * 0.12 && qCran <= 1.38 && s <= maxScalpStation) {
        lk.stationScalpWeights[s] = Math.max(
          stArea,
          isShortHaircut ? lk.surfaceArea * 0.02 : 0
        );
      } else {
        lk.stationScalpWeights[s] = 0;
      }
      const wb = widthBuckets[lid][s];
      const tb = thickBuckets[lid][s];
      if (wb.length >= 2) {
        wb.sort((a, b) => a - b);
        rawHW[s] = THREE7.MathUtils.clamp(
          wb[Math.min(wb.length - 1, Math.floor(wb.length * 0.9))] * 1.14,
          85e-4,
          0.044
        );
      } else {
        rawHW[s] = fallbackHW * (1 - s / (stationCount - 1) * 0.38);
      }
      if (tb.length >= 2) {
        tb.sort((a, b) => a - b);
        rawHT[s] = THREE7.MathUtils.clamp(
          tb[Math.min(tb.length - 1, Math.floor(tb.length * 0.88))] * 1.08,
          35e-4,
          0.024
        );
      } else {
        rawHT[s] = THREE7.MathUtils.clamp(rawHW[s] * 0.4, 35e-4, 0.014);
      }
      if (cuffAnchors && cuffAnchors.length > 0) {
        for (let ci = 0; ci < cuffAnchors.length; ci++) {
          const cuff = cuffAnchors[ci];
          if (sy < cuff.minY - 5e-3 || sy > cuff.maxY + 5e-3) continue;
          const rcx = sx - cuff.center[0];
          const rcy = sy - cuff.center[1];
          const rcz = sz - cuff.center[2];
          const axProj = rcx * cuff.axis[0] + rcy * cuff.axis[1] + rcz * cuff.axis[2];
          let radX = rcx - axProj * cuff.axis[0];
          let radY = rcy - axProj * cuff.axis[1];
          let radZ = rcz - axProj * cuff.axis[2];
          const radDist = Math.hypot(radX, radY, radZ);
          if (radDist <= cuff.outerRadius * 1.38 + 8e-3) {
            const maxSpineR = Math.max(25e-4, cuff.innerRadius * 0.52);
            if (radDist > maxSpineR) {
              const sClamp = maxSpineR / radDist;
              radX *= sClamp;
              radY *= sClamp;
              radZ *= sClamp;
              lk.spinePositions[s * 3] = cuff.center[0] + axProj * cuff.axis[0] + radX;
              lk.spinePositions[s * 3 + 1] = cuff.center[1] + axProj * cuff.axis[1] + radY;
              lk.spinePositions[s * 3 + 2] = cuff.center[2] + axProj * cuff.axis[2] + radZ;
            }
            lk.stationRootPositions[s * 3] = cuff.center[0] + axProj * cuff.axis[0];
            lk.stationRootPositions[s * 3 + 1] = cuff.center[1] + axProj * cuff.axis[1];
            lk.stationRootPositions[s * 3 + 2] = cuff.center[2] + axProj * cuff.axis[2];
            rawHW[s] = Math.min(
              rawHW[s],
              Math.max(32e-4, cuff.innerRadius * 0.68)
            );
            rawHT[s] = Math.min(
              rawHT[s],
              Math.max(28e-4, cuff.innerRadius * 0.64)
            );
          }
        }
      }
    }
    for (let pass = 0; pass < 3; pass++) {
      rootSmoothScratch.set(lk.stationRootPositions);
      for (let s = 1; s < stationCount - 1; s++) {
        rootSmoothScratch[s * 3] = lk.stationRootPositions[(s - 1) * 3] * 0.25 + lk.stationRootPositions[s * 3] * 0.5 + lk.stationRootPositions[(s + 1) * 3] * 0.25;
        rootSmoothScratch[s * 3 + 1] = lk.stationRootPositions[(s - 1) * 3 + 1] * 0.25 + lk.stationRootPositions[s * 3 + 1] * 0.5 + lk.stationRootPositions[(s + 1) * 3 + 1] * 0.25;
        rootSmoothScratch[s * 3 + 2] = lk.stationRootPositions[(s - 1) * 3 + 2] * 0.25 + lk.stationRootPositions[s * 3 + 2] * 0.5 + lk.stationRootPositions[(s + 1) * 3 + 2] * 0.25;
      }
      lk.stationRootPositions.set(rootSmoothScratch);
    }
    lk.inferredRootOrigin = [
      lk.stationRootPositions[0],
      lk.stationRootPositions[1],
      lk.stationRootPositions[2]
    ];
    for (let s = 0; s < stationCount; s++) {
      const sPrev = Math.max(0, s - 1);
      const sNext = Math.min(stationCount - 1, s + 1);
      const tipDecay = hasDetachedBraidOrTail ? 0.34 : 0.62;
      const tipTaper = 1 - Math.pow(s / (stationCount - 1), 3.4) * tipDecay;
      lk.halfWidths[s] = (rawHW[sPrev] + rawHW[s] * 2 + rawHW[sNext]) * 0.25 * tipTaper;
      lk.halfThicknesses[s] = (rawHT[sPrev] + rawHT[s] * 2 + rawHT[sNext]) * 0.25 * tipTaper;
    }
  }
  return {
    locks,
    triangleLockIds
  };
}
function buildMacroLockDiagnosticGeometries(surface, decomposition) {
  const { triangleLockIds, locks } = decomposition;
  let countTris = 0;
  for (let t = 0; t < surface.totalTriangles; t++) {
    if (triangleLockIds[t] >= 0) countTris++;
  }
  const posOut = new Float32Array(countTris * 9);
  const normOut = new Float32Array(countTris * 9);
  const colOut = new Float32Array(countTris * 9);
  let ptr = 0;
  for (let t = 0; t < surface.totalTriangles; t++) {
    const lid = triangleLockIds[t];
    if (lid < 0) continue;
    const pal = LOCK_PREVIEW_PALETTE[lid % LOCK_PREVIEW_PALETTE.length];
    const cavShade = 1 - surface.samples[t].cavity * 0.35;
    for (let k = 0; k < 3; k++) {
      const rIdx = surface.triRawIndices[t * 3 + k];
      posOut[ptr] = surface.rawPositions[rIdx * 3];
      posOut[ptr + 1] = surface.rawPositions[rIdx * 3 + 1];
      posOut[ptr + 2] = surface.rawPositions[rIdx * 3 + 2];
      normOut[ptr] = surface.rawNormals[rIdx * 3];
      normOut[ptr + 1] = surface.rawNormals[rIdx * 3 + 1];
      normOut[ptr + 2] = surface.rawNormals[rIdx * 3 + 2];
      colOut[ptr] = pal[0] * cavShade;
      colOut[ptr + 1] = pal[1] * cavShade;
      colOut[ptr + 2] = pal[2] * cavShade;
      ptr += 3;
    }
  }
  const coloredLocksMeshGeometry = new THREE7.BufferGeometry();
  coloredLocksMeshGeometry.setAttribute(
    "position",
    new THREE7.BufferAttribute(posOut, 3)
  );
  coloredLocksMeshGeometry.setAttribute(
    "normal",
    new THREE7.BufferAttribute(normOut, 3)
  );
  coloredLocksMeshGeometry.setAttribute(
    "color",
    new THREE7.BufferAttribute(colOut, 3)
  );
  const linePos = [];
  const lineCol = [];
  for (let i = 0; i < locks.length; i++) {
    const lk = locks[i];
    const M = lk.stationCount;
    for (let s = 0; s < M - 1; s++) {
      const t0 = s / (M - 1);
      const t1 = (s + 1) / (M - 1);
      const n0x = lk.normalAxes[s * 3] * 3e-3;
      const n0y = lk.normalAxes[s * 3 + 1] * 3e-3;
      const n0z = lk.normalAxes[s * 3 + 2] * 3e-3;
      const n1x = lk.normalAxes[(s + 1) * 3] * 3e-3;
      const n1y = lk.normalAxes[(s + 1) * 3 + 1] * 3e-3;
      const n1z = lk.normalAxes[(s + 1) * 3 + 2] * 3e-3;
      linePos.push(
        lk.spinePositions[s * 3] + n0x,
        lk.spinePositions[s * 3 + 1] + n0y,
        lk.spinePositions[s * 3 + 2] + n0z,
        lk.spinePositions[(s + 1) * 3] + n1x,
        lk.spinePositions[(s + 1) * 3 + 1] + n1y,
        lk.spinePositions[(s + 1) * 3 + 2] + n1z
      );
      lineCol.push(
        0.98 * (1 - t0) + 0.35 * t0,
        0.78 * (1 - t0) + 0.96 * t0,
        0.25 * (1 - t0) + 0.92 * t0,
        0.98 * (1 - t1) + 0.35 * t1,
        0.78 * (1 - t1) + 0.96 * t1,
        0.25 * (1 - t1) + 0.92 * t1
      );
    }
  }
  const lockSpinesLineGeometry = new THREE7.BufferGeometry();
  lockSpinesLineGeometry.setAttribute(
    "position",
    new THREE7.Float32BufferAttribute(linePos, 3)
  );
  lockSpinesLineGeometry.setAttribute(
    "color",
    new THREE7.Float32BufferAttribute(lineCol, 3)
  );
  return {
    coloredLocksMeshGeometry,
    lockSpinesLineGeometry
  };
}

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/stages/3_regionSegmenter.ts
function hashCell(ix, iy, iz) {
  return ix + 512 & 1023 | (iy + 512 & 1023) << 10 | (iz + 512 & 1023) << 20;
}
function smoothstep3(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}
function evaluateCranialPolarityAt(px, py, pz, pnx, pny, pnz, semantics, outDir, outOffset = 0, earApexYOverride) {
  const [noseX, , noseZ] = semantics.noseTip;
  const [cranCx, cranCy, cranCz] = semantics.craniumCenter;
  const [cranRx, cranRy, cranRz] = semantics.craniumRadii;
  const [earCx, earCy, earCz] = semantics.earCenter;
  const [earRx, earRy, earRz] = semantics.earRadii;
  const { browY, chinY, foreheadHairlineY, faceUnit, resolvedHairstyle } = semantics;
  let gnx = pnx;
  let gny = pny;
  let gnz = pnz;
  if (py >= chinY) {
    let cnx = (px - cranCx) / Math.max(1e-4, cranRx * cranRx);
    let cny = (py - cranCy) / Math.max(1e-4, cranRy * cranRy);
    let cnz = (pz - cranCz) / Math.max(1e-4, cranRz * cranRz);
    const cnl = Math.hypot(cnx, cny, cnz) || 1;
    cnx /= cnl;
    cny /= cnl;
    cnz /= cnl;
    if (resolvedHairstyle === "shortMedium" || py >= browY) {
      const surfW = resolvedHairstyle === "shortMedium" ? 0.24 : 0.4;
      gnx = cnx * (1 - surfW) + pnx * surfW;
      gny = cny * (1 - surfW) + pny * surfW;
      gnz = cnz * (1 - surfW) + pnz * surfW;
      const gnl = Math.hypot(gnx, gny, gnz) || 1;
      gnx /= gnl;
      gny /= gnl;
      gnz /= gnl;
    }
  }
  let dirX = 0;
  let dirY = -1;
  let dirZ = 0;
  if (semantics.isCustomRootPoints && semantics.hairRootPoints.length > 0) {
    const roots = semantics.hairRootPoints;
    let outX = 0;
    let outY = 0;
    let outZ = 0;
    let wSum = 0;
    let minDist = Infinity;
    for (let k = 0; k < roots.length; k++) {
      const rpt = roots[k];
      const vx = px - rpt[0];
      const vy = py - rpt[1];
      const vz = pz - rpt[2];
      const d = Math.hypot(vx, vy, vz);
      if (d < minDist) minDist = d;
      const invD = d > 1e-5 ? 1 / d : 0;
      const w = 1 / (d * d * d + 25e-4);
      outX += vx * invD * w;
      outY += vy * invD * w;
      outZ += vz * invD * w;
      wSum += w;
    }
    if (wSum > 1e-6) {
      outX /= wSum;
      outY /= wSum;
      outZ /= wSum;
    }
    const radDot = outX * gnx + outY * gny + outZ * gnz;
    outX -= radDot * gnx;
    outY -= radDot * gny;
    outZ -= radDot * gnz;
    const radLen = Math.hypot(outX, outY, outZ) || 1;
    outX /= radLen;
    outY /= radLen;
    outZ /= radLen;
    const gravMix = smoothstep3(0.08, 0.54, minDist) * 0.46;
    dirX = outX * (1 - gravMix);
    dirY = outY * (1 - gravMix) - gravMix;
    dirZ = outZ * (1 - gravMix);
  } else if (resolvedHairstyle === "shortMedium") {
    const sideSign = px >= noseX ? 1 : -1;
    const absDx = Math.abs(px - noseX);
    const lateralAlpha = smoothstep3(cranRx * 0.46, cranRx * 0.82, absDx);
    const frontAlpha = smoothstep3(
      cranCz - cranRz * 0.05,
      cranCz + cranRz * 0.78,
      pz
    );
    const backAlpha = smoothstep3(
      cranCz - cranRz * 0.08,
      cranCz - cranRz * 0.74,
      pz
    );
    const lowerNapeAlpha = smoothstep3(
      earCy + faceUnit * 0.18,
      chinY + faceUnit * 0.05,
      py
    );
    const crownX = sideSign * (0.14 + 0.08 * (1 - backAlpha));
    const crownY = THREE8.MathUtils.lerp(
      THREE8.MathUtils.lerp(-0.08, 0.62, frontAlpha),
      -0.9,
      Math.max(backAlpha, lowerNapeAlpha * 0.85)
    );
    const crownZ = THREE8.MathUtils.lerp(-0.94, -0.38, backAlpha);
    const hasSideEar = sideSign >= 0 ? semantics.hasExposedRightEar ?? true : semantics.hasExposedLeftEar ?? true;
    let templeX = sideSign * 0.1;
    let templeY = -0.22;
    let templeZ = -0.96;
    if (hasSideEar && pz > earCz - earRz * 1.1) {
      const gateX = sideSign * Math.max(cranRx * 0.76, earCx - earRx * 0.15);
      const gateY = earCy + earRy * 0.42;
      const gateZ = earCz - earRz * 1.18;
      const gvx = gateX - px;
      const gvy = gateY - py;
      const gvz = Math.min(-0.04, gateZ - pz);
      const gvl = Math.hypot(gvx, gvy, gvz) || 1;
      templeX = gvx / gvl * 0.35 + sideSign * 0.08;
      templeY = THREE8.MathUtils.clamp(gvy / gvl * 0.65 - 0.1, -0.46, 0.18);
      templeZ = Math.min(-0.82, gvz / gvl);
    }
    const templeWeight = lateralAlpha * (1 - 0.72 * backAlpha) * (1 - smoothstep3(foreheadHairlineY + faceUnit * 0.02, foreheadHairlineY + faceUnit * 0.24, py));
    dirX = crownX * (1 - templeWeight) + templeX * templeWeight;
    dirY = crownY * (1 - templeWeight) + templeY * templeWeight;
    dirZ = crownZ * (1 - templeWeight) + templeZ * templeWeight;
  } else {
    const sideSign = px >= noseX ? 1 : -1;
    const absDx = Math.abs(px - noseX);
    if (py < chinY + faceUnit * 0.04) {
      dirX = sideSign * 0.05;
      dirY = -0.98;
      dirZ = pz >= cranCz ? 0.08 : -0.08;
    } else {
      const crownAlpha = smoothstep3(
        browY + faceUnit * 0.08,
        foreheadHairlineY + faceUnit * 0.1,
        py
      );
      const frontalCenterGuard = (1 - smoothstep3(cranRx * 0.18, cranRx * 0.62, absDx)) * smoothstep3(cranCz, noseZ - faceUnit * 0.2, pz) * smoothstep3(browY, foreheadHairlineY - faceUnit * 0.04, py);
      const partX = sideSign * (0.58 + 0.24 * frontalCenterGuard);
      const partY = -0.52 + 0.22 * frontalCenterGuard;
      const partZ = -0.36 - 0.26 * frontalCenterGuard;
      let drapeX = sideSign * 0.12;
      let drapeY = -0.93;
      let drapeZ = pz >= noseZ - faceUnit * 0.42 ? 0.1 : -0.24;
      const partWeight = 0.22 + 0.56 * crownAlpha;
      dirX = partX * partWeight + drapeX * (1 - partWeight);
      dirY = partY * partWeight + drapeY * (1 - partWeight);
      dirZ = partZ * partWeight + drapeZ * (1 - partWeight);
      const hasSideEar = sideSign >= 0 ? semantics.hasExposedRightEar ?? true : semantics.hasExposedLeftEar ?? true;
      if (hasSideEar) {
        const latT = smoothstep3(cranRx * 0.44, cranRx * 0.68, absDx);
        const yLowT = smoothstep3(
          earCy - faceUnit * 0.12,
          earCy + faceUnit * 0.04,
          py
        );
        const yHighT = 1 - smoothstep3(
          foreheadHairlineY + faceUnit * 0.02,
          foreheadHairlineY + faceUnit * 0.22,
          py
        );
        const zFrontT = 1 - smoothstep3(
          noseZ - faceUnit * 0.48,
          noseZ - faceUnit * 0.34,
          pz
        );
        const zBackT = smoothstep3(
          earCz - earRz * 2.1,
          earCz - earRz * 0.55,
          pz
        );
        const earTuckAlpha = latT * yLowT * yHighT * zFrontT * zBackT;
        if (earTuckAlpha > 0.01) {
          const pastEarApex = smoothstep3(
            earCz + earRz * 0.68,
            earCz - earRz * 1.18,
            pz
          );
          const supraEarApexY = earApexYOverride !== void 0 ? earApexYOverride + 0.014 : earCy + Math.max(earRy * 1.55, faceUnit * 0.27);
          const gateX = sideSign * Math.max(cranRx * 0.72, earCx - earRx * 0.24);
          const gateY = THREE8.MathUtils.lerp(
            supraEarApexY,
            earCy - faceUnit * 0.16,
            pastEarApex
          );
          const gateZ = THREE8.MathUtils.lerp(
            earCz - earRz * 0.92,
            earCz - earRz * 1.65,
            pastEarApex
          );
          let tx = gateX - px;
          let ty = gateY - py;
          let tz = Math.min(-0.06, gateZ - pz);
          const tl = Math.hypot(tx, ty, tz) || 1;
          tx = tx / tl * (1 - pastEarApex * 0.65);
          ty = ty / tl * (1 - pastEarApex * 0.52) - 0.92 * pastEarApex * 0.52;
          tz = tz / tl * (1 - pastEarApex * 0.45) - 0.28 * pastEarApex * 0.45;
          const tnl = Math.hypot(tx, ty, tz) || 1;
          tx /= tnl;
          ty /= tnl;
          tz /= tnl;
          const tuckW = Math.min(0.94, earTuckAlpha * 0.94);
          dirX = dirX * (1 - tuckW) + tx * tuckW;
          dirY = dirY * (1 - tuckW) + ty * tuckW;
          dirZ = dirZ * (1 - tuckW) + tz * tuckW;
        }
      }
    }
  }
  const dDotN = dirX * gnx + dirY * gny + dirZ * gnz;
  dirX -= dDotN * gnx;
  dirY -= dDotN * gny;
  dirZ -= dDotN * gnz;
  const dl = Math.hypot(dirX, dirY, dirZ);
  if (dl > 1e-5) {
    outDir[outOffset] = dirX / dl;
    outDir[outOffset + 1] = dirY / dl;
    outDir[outOffset + 2] = dirZ / dl;
  } else {
    let fx;
    let fy;
    let fz;
    if (Math.abs(gny) < 0.9) {
      fx = gny * gnx;
      fy = -1 + gny * gny;
      fz = gny * gnz;
    } else {
      fx = gnz * gnx;
      fy = gnz * gny;
      fz = -1 + gnz * gnz;
    }
    const fl = Math.hypot(fx, fy, fz) || 1;
    outDir[outOffset] = fx / fl;
    outDir[outOffset + 1] = fy / fl;
    outDir[outOffset + 2] = fz / fl;
  }
}
function segmentHairVolume(surface, config) {
  const { samples, totalTriangles, triWeldedIndices, weldedPositions } = surface;
  const { useChromaKey } = resolveRequestedSemantics(config);
  const chromaActive = useChromaKey && surface.hasChromaKeyMask;
  const accessoryKeying = resolveAccessoryKeying(surface, config, chromaActive);
  const semantics = analyzeHairSemantics(surface, config, { accessoryKeying });
  const {
    resolvedHairstyle,
    resolvedZones,
    detectedZones,
    skinGreenBaseline,
    noseTip,
    foreheadHairlineY,
    browY,
    mouthCleftY,
    chinY,
    faceUnit,
    mustacheMinY,
    mustacheMaxY,
    craniumCenter,
    craniumRadii,
    earCenter,
    earRadii,
    referenceHairPigment
  } = semantics;
  const [noseX, noseY, noseZ] = noseTip;
  const [cranCx, cranCy, cranCz] = craniumCenter;
  const [cranRx, cranRy, cranRz] = craniumRadii;
  const [earCx, earCy, earCz] = earCenter;
  const [earRx, earRy, earRz] = earRadii;
  const manualOverrides = config.manualTriangleOverrides && config.manualTriangleOverrides.length === totalTriangles ? config.manualTriangleOverrides : null;
  const activeMask = new Uint8Array(totalTriangles);
  const dermalUnderlayerMask = new Uint8Array(totalTriangles);
  const accessoryTriangleMask = new Uint8Array(totalTriangles);
  const oralCavityMask = new Uint8Array(totalTriangles);
  const mannequinFacialBevelMask = new Uint8Array(totalTriangles);
  const triangleZoneIds = new Int8Array(totalTriangles).fill(-1);
  const activeList = [];
  const rawGroupList = [];
  let keyedSkinList = [];
  const zoneCounts = {
    headHair: 0,
    mustache: 0,
    beard: 0,
    stubble: 0,
    eyebrows: 0,
    excludedSkin: 0,
    accessory: 0
  };
  const { threshold: accThreshold, active: accessoryKeyActive } = accessoryKeying;
  const longHairFaceZoneRules = resolvedHairstyle === "longFemale" && !semantics.longHairFromBustCutOnly;
  const synthesizeCleanJawStubble = resolvedZones.stubble && !detectedZones.stubble;
  const synthesizeCleanBrows = resolvedZones.eyebrows && !detectedZones.eyebrows;
  for (let t = 0; t < totalTriangles; t++) {
    const s = samples[t];
    if (s.area < 1e-9) continue;
    const manualCode = manualOverrides ? manualOverrides[t] : -1;
    if (manualCode === 0) {
      keyedSkinList.push(t);
      zoneCounts.excludedSkin++;
      continue;
    }
    if (manualCode >= 1 && manualCode <= 5) {
      const forcedGroupId = manualCode - 1;
      activeMask[t] = 1;
      triangleZoneIds[t] = forcedGroupId;
      activeList.push(t);
      rawGroupList.push(forcedGroupId);
      if (forcedGroupId === 0) zoneCounts.headHair++;
      else if (forcedGroupId === 1) zoneCounts.mustache++;
      else if (forcedGroupId === 2) zoneCounts.beard++;
      else if (forcedGroupId === 3) zoneCounts.stubble++;
      else if (forcedGroupId === 4) zoneCounts.eyebrows++;
      continue;
    }
    const absDx = Math.abs(s.px - noseX);
    const localSkinBarrierZ = semantics.getFaceSkinBarrierZ(s.px, s.py);
    const oralMarginZ = Math.max(45e-4, faceUnit * 0.046);
    const inInternalOralPocket = absDx <= faceUnit * 0.42 && s.py >= chinY - faceUnit * 0.04 && s.py <= noseY + faceUnit * 0.06 && s.pz > cranCz - cranRz * 0.32 && (Number.isFinite(localSkinBarrierZ) && s.pz < localSkinBarrierZ - oralMarginZ || absDx <= faceUnit * 0.36 && s.pz < (Number.isFinite(localSkinBarrierZ) ? localSkinBarrierZ - oralMarginZ * 0.35 : noseZ - faceUnit * 0.14) && (s.pnz < -0.04 || s.nz < -0.08) || chromaActive && absDx < faceUnit * 0.34 && s.py >= mouthCleftY - faceUnit * 0.22 && s.py <= noseY - faceUnit * 0.06 && s.pz < noseZ - faceUnit * 0.25);
    if (inInternalOralPocket) {
      oralCavityMask[t] = 1;
      keyedSkinList.push(t);
      zoneCounts.excludedSkin++;
      continue;
    }
    const inMustacheRegion = absDx <= faceUnit * 0.44 && s.py >= mouthCleftY - faceUnit * 0.03 && s.py <= noseY + faceUnit * 0.04 && s.pz >= (Number.isFinite(localSkinBarrierZ) ? localSkinBarrierZ - oralMarginZ : noseZ - faceUnit * 0.25);
    const browU = (absDx - faceUnit * 0.095) / (faceUnit * 0.31);
    const browArchCenterY = browY + faceUnit * (0.032 * Math.sin(THREE8.MathUtils.clamp(browU, 0, 1) * Math.PI) - 0.018 * Math.max(0, browU - 0.65));
    const browHalfThickness = faceUnit * (0.046 * (1 - 0.38 * THREE8.MathUtils.clamp(browU, 0, 1)));
    const inAnatomicalBrowArch = browU >= 0 && browU <= 1 && Math.abs(s.py - browArchCenterY) <= browHalfThickness && s.pz >= noseZ - faceUnit * 0.27 && s.pnz > 0.28;
    const inLipsExclusion = absDx <= faceUnit * 0.27 && s.py >= mouthCleftY - faceUnit * 0.11 && s.py <= mouthCleftY + faceUnit * 0.09 && s.pz >= noseZ - faceUnit * 0.26;
    const cheekUpperLineY = mouthCleftY - faceUnit * 0.04 + smoothstep3(faceUnit * 0.24, faceUnit * 0.56, absDx) * (faceUnit * 0.38);
    const inJawStubbleEnvelope = !inMustacheRegion && !inLipsExclusion && absDx <= faceUnit * 0.64 && s.py >= chinY - faceUnit * 0.11 && s.py <= cheekUpperLineY && s.pz >= noseZ - faceUnit * 0.75 && s.ny > -0.66;
    const isChromaGreen = chromaActive && s.greenScore > config.chromaThreshold;
    if (isChromaGreen) {
      if (resolvedZones.eyebrows && inAnatomicalBrowArch) {
        const hasDarkBrowTint = s.greenScore < skinGreenBaseline * 0.62;
        if (hasDarkBrowTint || synthesizeCleanBrows) {
          activeMask[t] = 1;
          triangleZoneIds[t] = 4;
          activeList.push(t);
          rawGroupList.push(4);
          zoneCounts.eyebrows++;
          continue;
        }
      }
      if (resolvedZones.stubble && inJawStubbleEnvelope) {
        const hasPaintedStubbleStreaks = s.greenScore < skinGreenBaseline * 0.72;
        if (hasPaintedStubbleStreaks || synthesizeCleanJawStubble) {
          activeMask[t] = 1;
          triangleZoneIds[t] = 3;
          activeList.push(t);
          rawGroupList.push(3);
          zoneCounts.stubble++;
          continue;
        }
      }
      keyedSkinList.push(t);
      zoneCounts.excludedSkin++;
      continue;
    }
    if (accessoryKeyActive && (s.accessoryScore ?? 0) >= accThreshold) {
      accessoryTriangleMask[t] = 1;
      triangleZoneIds[t] = -2;
      activeMask[t] = 0;
      zoneCounts.accessory = (zoneCounts.accessory ?? 0) + 1;
      continue;
    }
    if (chromaActive) {
      const sideHasEar = s.px >= noseX ? semantics.hasExposedRightEar ?? false : semantics.hasExposedLeftEar ?? false;
      if (sideHasEar) {
        const qEarConcha = Math.hypot(
          (absDx - earCx) / Math.max(1e-4, earRx * 0.96),
          (s.py - earCy) / Math.max(1e-4, earRy * 0.94),
          (s.pz - earCz) / Math.max(1e-4, earRz * 0.94)
        );
        if (qEarConcha < 1) {
          keyedSkinList.push(t);
          zoneCounts.excludedSkin++;
          continue;
        }
      }
    }
    if (chromaActive && !resolvedZones.mustache && !resolvedZones.beard && !(resolvedZones.eyebrows && inAnatomicalBrowArch)) {
      const inCentralEyesOrNose = absDx < faceUnit * 0.32 && s.py >= mouthCleftY - faceUnit * 0.05 && s.py <= browY - faceUnit * 0.04 && s.pz > noseZ - faceUnit * 0.24;
      if (inCentralEyesOrNose) {
        keyedSkinList.push(t);
        zoneCounts.excludedSkin++;
        continue;
      }
    }
    const inBeardRegion = !longHairFaceZoneRules && absDx <= faceUnit * 0.62 && s.py >= chinY - faceUnit * 0.18 && s.py < mouthCleftY - faceUnit * 0.03 && s.pz >= noseZ - faceUnit * 0.52;
    let groupId = 0;
    if (resolvedZones.eyebrows && inAnatomicalBrowArch) {
      groupId = 4;
    } else if (longHairFaceZoneRules && !resolvedZones.mustache && !resolvedZones.beard && !resolvedZones.stubble) {
      if (!resolvedZones.headHair) {
        keyedSkinList.push(t);
        zoneCounts.excludedSkin++;
        continue;
      }
      groupId = 0;
    } else if (inMustacheRegion) {
      if (!resolvedZones.mustache) {
        keyedSkinList.push(t);
        zoneCounts.excludedSkin++;
        continue;
      }
      groupId = 1;
    } else if (inBeardRegion) {
      if (resolvedZones.beard) {
        groupId = 2;
      } else if (resolvedZones.stubble) {
        groupId = 3;
      } else {
        keyedSkinList.push(t);
        zoneCounts.excludedSkin++;
        continue;
      }
    } else {
      if (!resolvedZones.headHair) {
        keyedSkinList.push(t);
        zoneCounts.excludedSkin++;
        continue;
      }
      groupId = 0;
    }
    if (config.customFilter && !config.customFilter(s, t)) {
      zoneCounts.excludedSkin++;
      continue;
    }
    activeMask[t] = 1;
    triangleZoneIds[t] = groupId;
    activeList.push(t);
    rawGroupList.push(groupId);
    if (groupId === 0) zoneCounts.headHair++;
    else if (groupId === 1) zoneCounts.mustache++;
    else if (groupId === 2) zoneCounts.beard++;
    else if (groupId === 3) zoneCounts.stubble++;
    else if (groupId === 4) zoneCounts.eyebrows++;
  }
  {
    const WN_FACE = weldedPositions.length / 3;
    const oralVertFlag = new Uint8Array(WN_FACE);
    let hasOralSeed = false;
    for (let t = 0; t < totalTriangles; t++) {
      if (oralCavityMask[t] === 0) continue;
      hasOralSeed = true;
      oralVertFlag[triWeldedIndices[t * 3]] = 1;
      oralVertFlag[triWeldedIndices[t * 3 + 1]] = 1;
      oralVertFlag[triWeldedIndices[t * 3 + 2]] = 1;
    }
    let modifiedOralOrMustache = false;
    const oralFloodMarginZ = Math.max(4e-3, faceUnit * 0.038);
    if (hasOralSeed) {
      for (let ring = 0; ring < 4; ring++) {
        let added = false;
        for (let t = 0; t < totalTriangles; t++) {
          if (oralCavityMask[t] === 1) continue;
          if (manualOverrides && manualOverrides[t] !== -1) continue;
          const w0 = triWeldedIndices[t * 3];
          const w1 = triWeldedIndices[t * 3 + 1];
          const w2 = triWeldedIndices[t * 3 + 2];
          if ((oralVertFlag[w0] | oralVertFlag[w1] | oralVertFlag[w2]) === 0) {
            continue;
          }
          const s = samples[t];
          const absDx = Math.abs(s.px - noseX);
          if (absDx <= faceUnit * 0.44 && s.py >= chinY - faceUnit * 0.06 && s.py <= browY - faceUnit * 0.02 && s.pz > cranCz - cranRz * 0.36) {
            const bZ = semantics.getFaceSkinBarrierZ(s.px, s.py);
            const isBehindFaceBarrier = Number.isFinite(bZ) ? s.pz < bZ - oralFloodMarginZ : s.pz < noseZ - faceUnit * 0.24;
            if (isBehindFaceBarrier || s.pnz < -0.05 && Number.isFinite(bZ) && s.pz < bZ - oralFloodMarginZ * 0.35) {
              oralCavityMask[t] = 1;
              if (triangleZoneIds[t] !== -1) {
                triangleZoneIds[t] = -1;
                activeMask[t] = 0;
                modifiedOralOrMustache = true;
              }
              oralVertFlag[w0] = 1;
              oralVertFlag[w1] = 1;
              oralVertFlag[w2] = 1;
              added = true;
            }
          }
        }
        if (!added) break;
      }
    }
    if (resolvedZones.mustache && zoneCounts.mustache > 0) {
      const buildMustEdgeMap = () => {
        const edgeMap = /* @__PURE__ */ new Map();
        for (let t = 0; t < totalTriangles; t++) {
          if (triangleZoneIds[t] !== 1) continue;
          const w0 = triWeldedIndices[t * 3];
          const w1 = triWeldedIndices[t * 3 + 1];
          const w2 = triWeldedIndices[t * 3 + 2];
          const pairs = [
            [w0, w1],
            [w1, w2],
            [w2, w0]
          ];
          for (let e = 0; e < 3; e++) {
            const a = pairs[e][0];
            const b = pairs[e][1];
            if (a === b) continue;
            const key = a < b ? a * WN_FACE + b : b * WN_FACE + a;
            let list = edgeMap.get(key);
            if (!list) {
              list = [];
              edgeMap.set(key, list);
            }
            list.push(t);
          }
        }
        return edgeMap;
      };
      {
        const edgeMap = buildMustEdgeMap();
        const visited = new Uint8Array(totalTriangles);
        const comps = [];
        let maxCompLen = 0;
        for (let t = 0; t < totalTriangles; t++) {
          if (triangleZoneIds[t] !== 1 || visited[t]) continue;
          const comp = [];
          const queue = [t];
          visited[t] = 1;
          while (queue.length > 0) {
            const cur = queue.pop();
            comp.push(cur);
            const w0 = triWeldedIndices[cur * 3];
            const w1 = triWeldedIndices[cur * 3 + 1];
            const w2 = triWeldedIndices[cur * 3 + 2];
            const pairs = [
              [w0, w1],
              [w1, w2],
              [w2, w0]
            ];
            for (let e = 0; e < 3; e++) {
              const a = pairs[e][0];
              const b = pairs[e][1];
              if (a === b) continue;
              const key = a < b ? a * WN_FACE + b : b * WN_FACE + a;
              const nbs = edgeMap.get(key);
              if (!nbs) continue;
              for (let m = 0; m < nbs.length; m++) {
                const nb = nbs[m];
                if (!visited[nb]) {
                  visited[nb] = 1;
                  queue.push(nb);
                }
              }
            }
          }
          if (comp.length > maxCompLen) maxCompLen = comp.length;
          comps.push(comp);
        }
        const minKeepSize = Math.max(5, Math.floor(maxCompLen * 0.12));
        for (let c = 0; c < comps.length; c++) {
          const comp = comps[c];
          if (comp.length < minKeepSize && maxCompLen >= 6) {
            for (let k = 0; k < comp.length; k++) {
              const ct = comp[k];
              if (manualOverrides && manualOverrides[ct] !== -1) continue;
              triangleZoneIds[ct] = -1;
              activeMask[ct] = 0;
              modifiedOralOrMustache = true;
            }
          }
        }
      }
      for (let pass = 0; pass < 4; pass++) {
        let curMaxAbsX = 0;
        for (let t = 0; t < totalTriangles; t++) {
          if (triangleZoneIds[t] !== 1) continue;
          const adx = Math.abs(samples[t].px - noseX);
          if (adx > curMaxAbsX) curMaxAbsX = adx;
        }
        const edgeMap = buildMustEdgeMap();
        let prunedAny = false;
        for (let t = 0; t < totalTriangles; t++) {
          if (triangleZoneIds[t] !== 1) continue;
          if (manualOverrides && manualOverrides[t] !== -1) continue;
          const w0 = triWeldedIndices[t * 3];
          const w1 = triWeldedIndices[t * 3 + 1];
          const w2 = triWeldedIndices[t * 3 + 2];
          const pairs = [
            [w0, w1],
            [w1, w2],
            [w2, w0]
          ];
          let sharedEdges = 0;
          for (let e = 0; e < 3; e++) {
            const a = pairs[e][0];
            const b = pairs[e][1];
            if (a === b) continue;
            const key = a < b ? a * WN_FACE + b : b * WN_FACE + a;
            if ((edgeMap.get(key)?.length ?? 0) > 1) sharedEdges++;
          }
          const s = samples[t];
          const absDx = Math.abs(s.px - noseX);
          const isProtectedWingApex = curMaxAbsX > 1e-4 && absDx >= curMaxAbsX * 0.86 && absDx <= faceUnit * 0.38 && s.py >= mouthCleftY + faceUnit * 0.055 && s.pnz >= 0.08;
          const isDanglingSpur = sharedEdges === 0 || sharedEdges === 1 && !isProtectedWingApex;
          if (isDanglingSpur) {
            triangleZoneIds[t] = -1;
            activeMask[t] = 0;
            prunedAny = true;
            modifiedOralOrMustache = true;
          }
        }
        if (!prunedAny) break;
      }
      let mustMaxAbsX = 0;
      let cleanMustMinY = Infinity;
      for (let t = 0; t < totalTriangles; t++) {
        if (triangleZoneIds[t] !== 1) continue;
        const s = samples[t];
        const adx = Math.abs(s.px - noseX);
        if (adx > mustMaxAbsX) mustMaxAbsX = adx;
        if (s.py < cleanMustMinY) cleanMustMinY = s.py;
      }
      if (mustMaxAbsX > 0 && Number.isFinite(cleanMustMinY)) {
        const activeBevelEdges = /* @__PURE__ */ new Set();
        const registerTriEdges = (t) => {
          const w0 = triWeldedIndices[t * 3];
          const w1 = triWeldedIndices[t * 3 + 1];
          const w2 = triWeldedIndices[t * 3 + 2];
          if (w0 !== w1)
            activeBevelEdges.add(w0 < w1 ? w0 * WN_FACE + w1 : w1 * WN_FACE + w0);
          if (w1 !== w2)
            activeBevelEdges.add(w1 < w2 ? w1 * WN_FACE + w2 : w2 * WN_FACE + w1);
          if (w2 !== w0)
            activeBevelEdges.add(w2 < w0 ? w2 * WN_FACE + w0 : w0 * WN_FACE + w2);
        };
        for (let t = 0; t < totalTriangles; t++) {
          if (triangleZoneIds[t] === 1) registerTriEdges(t);
        }
        const ledgeProtrudeEps = Math.max(2e-3, faceUnit * 0.012);
        for (let ring = 0; ring < 2; ring++) {
          const ringHits = [];
          for (let t = 0; t < totalTriangles; t++) {
            if (triangleZoneIds[t] !== -1 || oralCavityMask[t] === 1 || mannequinFacialBevelMask[t] === 1) {
              continue;
            }
            const w0 = triWeldedIndices[t * 3];
            const w1 = triWeldedIndices[t * 3 + 1];
            const w2 = triWeldedIndices[t * 3 + 2];
            const e01 = w0 < w1 ? w0 * WN_FACE + w1 : w1 * WN_FACE + w0;
            const e12 = w1 < w2 ? w1 * WN_FACE + w2 : w2 * WN_FACE + w1;
            const e20 = w2 < w0 ? w2 * WN_FACE + w0 : w0 * WN_FACE + w2;
            if (!activeBevelEdges.has(e01) && !activeBevelEdges.has(e12) && !activeBevelEdges.has(e20)) {
              continue;
            }
            const s = samples[t];
            const absDx = Math.abs(s.px - noseX);
            if (absDx > mustMaxAbsX + faceUnit * 0.025 || s.py < Math.max(mouthCleftY + faceUnit * 0.06, cleanMustMinY + faceUnit * 0.02) || s.py > noseY - faceUnit * 0.042) {
              continue;
            }
            const bZ = semantics.getFaceSkinBarrierZ(s.px, s.py);
            const isUpperRoofOrSideShelf = s.ny > 0.22 && s.pnz > 0.14 || Number.isFinite(bZ) && s.pz > bZ + ledgeProtrudeEps && Math.abs(s.nx) > 0.42;
            if (isUpperRoofOrSideShelf) {
              ringHits.push(t);
            }
          }
          if (ringHits.length === 0) break;
          for (let k = 0; k < ringHits.length; k++) {
            mannequinFacialBevelMask[ringHits[k]] = 1;
            registerTriEdges(ringHits[k]);
          }
        }
      }
    }
    if (modifiedOralOrMustache) {
      activeList.length = 0;
      rawGroupList.length = 0;
      keyedSkinList = [];
      zoneCounts.headHair = 0;
      zoneCounts.mustache = 0;
      zoneCounts.beard = 0;
      zoneCounts.stubble = 0;
      zoneCounts.eyebrows = 0;
      zoneCounts.excludedSkin = 0;
      zoneCounts.accessory = 0;
      for (let t = 0; t < totalTriangles; t++) {
        if (samples[t].area < 1e-9) continue;
        const zId = triangleZoneIds[t];
        if (zId === -2) {
          zoneCounts.accessory = (zoneCounts.accessory ?? 0) + 1;
        } else if (zId < 0) {
          keyedSkinList.push(t);
          zoneCounts.excludedSkin++;
        } else {
          activeList.push(t);
          rawGroupList.push(zId);
          if (zId === 0) zoneCounts.headHair++;
          else if (zId === 1) zoneCounts.mustache++;
          else if (zId === 2) zoneCounts.beard++;
          else if (zId === 3) zoneCounts.stubble++;
          else if (zId === 4) zoneCounts.eyebrows++;
        }
      }
    }
  }
  if (chromaActive && ((semantics.hasExposedRightEar ?? false) || (semantics.hasExposedLeftEar ?? false))) {
    const WN_EAR = weldedPositions.length / 3;
    const earSkinVertSide = new Uint8Array(WN_EAR);
    let rightGreenMaxX = earCx + earRx;
    let rightGreenMaxY = earCy + earRy;
    let leftGreenMaxX = earCx + earRx;
    let leftGreenMaxY = earCy + earRy;
    for (let t = 0; t < totalTriangles; t++) {
      if (triangleZoneIds[t] !== -1) continue;
      const s = samples[t];
      const sideBit = s.px >= noseX ? 1 : 2;
      const sideEnabled = sideBit === 1 ? semantics.hasExposedRightEar ?? false : semantics.hasExposedLeftEar ?? false;
      if (!sideEnabled) continue;
      const absDx = Math.abs(s.px - noseX);
      if (absDx >= earCx - earRx * 0.55 && absDx <= earCx + earRx * 2.15 && s.py >= earCy - earRy * 1.35 && s.py <= earCy + earRy * 1.55 && s.pz >= earCz - earRz * 1.45 && s.pz <= earCz + earRz * 1.45) {
        earSkinVertSide[triWeldedIndices[t * 3]] |= sideBit;
        earSkinVertSide[triWeldedIndices[t * 3 + 1]] |= sideBit;
        earSkinVertSide[triWeldedIndices[t * 3 + 2]] |= sideBit;
        if (s.greenScore > config.chromaThreshold * 0.75) {
          if (sideBit === 1) {
            if (absDx > rightGreenMaxX) rightGreenMaxX = absDx;
            if (s.py > rightGreenMaxY) rightGreenMaxY = s.py;
          } else {
            if (absDx > leftGreenMaxX) leftGreenMaxX = absDx;
            if (s.py > leftGreenMaxY) leftGreenMaxY = s.py;
          }
        }
      }
    }
    let recoveredAny = false;
    for (let ring = 0; ring < 3; ring++) {
      let ringAdded = false;
      for (let t = 0; t < totalTriangles; t++) {
        if (triangleZoneIds[t] !== 0) continue;
        if (manualOverrides && manualOverrides[t] !== -1) continue;
        const s = samples[t];
        const sideBit = s.px >= noseX ? 1 : 2;
        const w0 = triWeldedIndices[t * 3];
        const w1 = triWeldedIndices[t * 3 + 1];
        const w2 = triWeldedIndices[t * 3 + 2];
        if (((earSkinVertSide[w0] | earSkinVertSide[w1] | earSkinVertSide[w2]) & sideBit) === 0) {
          continue;
        }
        const absDx = Math.abs(s.px - noseX);
        const sideMaxX = sideBit === 1 ? rightGreenMaxX : leftGreenMaxX;
        const sideMaxY = sideBit === 1 ? rightGreenMaxY : leftGreenMaxY;
        const inEarHelixCap = absDx >= earCx - earRx * 0.4 && absDx <= Math.max(earCx + earRx * 1.68, sideMaxX + 0.012) && s.py >= earCy - earRy * 0.65 && s.py <= Math.min(foreheadHairlineY - faceUnit * 0.08, sideMaxY + 0.023) && s.pz >= earCz - earRz * 1.38 && s.pz <= earCz + earRz * 1.38;
        if (!inEarHelixCap) continue;
        const isShadedHelixCartilage = s.ny < 0.07 && s.greenScore > 0.024 || s.ny < -0.09 && absDx <= sideMaxX + 9e-3;
        if (isShadedHelixCartilage) {
          triangleZoneIds[t] = -1;
          activeMask[t] = 0;
          earSkinVertSide[w0] |= sideBit;
          earSkinVertSide[w1] |= sideBit;
          earSkinVertSide[w2] |= sideBit;
          ringAdded = true;
          recoveredAny = true;
        }
      }
      if (!ringAdded) break;
    }
    if (recoveredAny) {
      activeList.length = 0;
      rawGroupList.length = 0;
      keyedSkinList = [];
      zoneCounts.headHair = 0;
      zoneCounts.mustache = 0;
      zoneCounts.beard = 0;
      zoneCounts.stubble = 0;
      zoneCounts.eyebrows = 0;
      zoneCounts.excludedSkin = 0;
      zoneCounts.accessory = 0;
      for (let t = 0; t < totalTriangles; t++) {
        if (samples[t].area < 1e-9) continue;
        const zId = triangleZoneIds[t];
        if (zId === -2) {
          zoneCounts.accessory = (zoneCounts.accessory ?? 0) + 1;
        } else if (zId < 0) {
          keyedSkinList.push(t);
          zoneCounts.excludedSkin++;
        } else {
          activeList.push(t);
          rawGroupList.push(zId);
          if (zId === 0) zoneCounts.headHair++;
          else if (zId === 1) zoneCounts.mustache++;
          else if (zId === 2) zoneCounts.beard++;
          else if (zId === 3) zoneCounts.stubble++;
          else if (zId === 4) zoneCounts.eyebrows++;
        }
      }
    }
  }
  const cuffAnchors = [];
  if (accessoryKeyActive && (zoneCounts.accessory ?? 0) > 0) {
    const WN_ACC = weldedPositions.length / 3;
    const accVertFlag = new Uint8Array(WN_ACC);
    for (let t = 0; t < totalTriangles; t++) {
      if (accessoryTriangleMask[t] === 0) continue;
      accVertFlag[triWeldedIndices[t * 3]] = 1;
      accVertFlag[triWeldedIndices[t * 3 + 1]] = 1;
      accVertFlag[triWeldedIndices[t * 3 + 2]] = 1;
    }
    let modifiedAccessory = false;
    for (let t = 0; t < totalTriangles; t++) {
      if (triangleZoneIds[t] !== 0) continue;
      if (manualOverrides && manualOverrides[t] !== -1) continue;
      const s = samples[t];
      if ((s.accessoryScore ?? 0) < accThreshold * 0.58) continue;
      const hits = accVertFlag[triWeldedIndices[t * 3]] + accVertFlag[triWeldedIndices[t * 3 + 1]] + accVertFlag[triWeldedIndices[t * 3 + 2]];
      if (hits >= 2) {
        accessoryTriangleMask[t] = 1;
        triangleZoneIds[t] = -2;
        activeMask[t] = 0;
        modifiedAccessory = true;
      }
    }
    const vAccCounts = new Uint32Array(WN_ACC);
    for (let t = 0; t < totalTriangles; t++) {
      if (accessoryTriangleMask[t] === 0) continue;
      vAccCounts[triWeldedIndices[t * 3]]++;
      vAccCounts[triWeldedIndices[t * 3 + 1]]++;
      vAccCounts[triWeldedIndices[t * 3 + 2]]++;
    }
    const vAccOffsets = new Uint32Array(WN_ACC + 1);
    for (let w = 0; w < WN_ACC; w++) {
      vAccOffsets[w + 1] = vAccOffsets[w] + vAccCounts[w];
    }
    const vAccTris = new Uint32Array(vAccOffsets[WN_ACC]);
    vAccCounts.fill(0);
    for (let t = 0; t < totalTriangles; t++) {
      if (accessoryTriangleMask[t] === 0) continue;
      for (let k = 0; k < 3; k++) {
        const w = triWeldedIndices[t * 3 + k];
        vAccTris[vAccOffsets[w] + vAccCounts[w]++] = t;
      }
    }
    const visitedAcc = new Uint8Array(totalTriangles);
    const rawCuffs = [];
    for (let t = 0; t < totalTriangles; t++) {
      if (accessoryTriangleMask[t] === 0 || visitedAcc[t]) continue;
      const comp = [];
      const queue = [t];
      visitedAcc[t] = 1;
      while (queue.length > 0) {
        const cur = queue.pop();
        comp.push(cur);
        for (let k = 0; k < 3; k++) {
          const w = triWeldedIndices[cur * 3 + k];
          for (let ptr = vAccOffsets[w]; ptr < vAccOffsets[w + 1]; ptr++) {
            const nb = vAccTris[ptr];
            if (!visitedAcc[nb]) {
              visitedAcc[nb] = 1;
              queue.push(nb);
            }
          }
        }
      }
      if (comp.length < 3) {
        for (let i = 0; i < comp.length; i++) {
          const ct = comp[i];
          if (manualOverrides && manualOverrides[ct] !== -1) continue;
          accessoryTriangleMask[ct] = 0;
          if (resolvedZones.headHair) {
            triangleZoneIds[ct] = 0;
            activeMask[ct] = 1;
          } else {
            triangleZoneIds[ct] = -1;
            activeMask[ct] = 0;
          }
          modifiedAccessory = true;
        }
        continue;
      }
      let areaSum = 0;
      let cx = 0, cy = 0, cz = 0;
      let colR = 0, colG = 0, colB = 0;
      let minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < comp.length; i++) {
        const s = samples[comp[i]];
        areaSum += s.area;
        cx += s.px * s.area;
        cy += s.py * s.area;
        cz += s.pz * s.area;
        colR += s.cr * s.area;
        colG += s.cg * s.area;
        colB += s.cb * s.area;
        const tMinY = Math.min(s.ay, s.by, s.cy);
        const tMaxY = Math.max(s.ay, s.by, s.cy);
        if (tMinY < minY) minY = tMinY;
        if (tMaxY > maxY) maxY = tMaxY;
      }
      if (areaSum < 1e-8) continue;
      cx /= areaSum;
      cy /= areaSum;
      cz /= areaSum;
      colR /= areaSum;
      colG /= areaSum;
      colB /= areaSum;
      const searchR = Math.max(0.045, (maxY - minY) * 1.8);
      const searchRSq = searchR * searchR;
      let axSum = 0, aySum = -0.35, azSum = 0;
      for (let h = 0; h < totalTriangles; h++) {
        if (triangleZoneIds[h] !== 0) continue;
        const sh = samples[h];
        const d2 = (sh.px - cx) * (sh.px - cx) + (sh.py - cy) * (sh.py - cy) + (sh.pz - cz) * (sh.pz - cz);
        if (d2 > searchRSq) continue;
        let fx = sh.fgx;
        let fy = sh.fgy;
        let fz = sh.fgz;
        if (fy > 0) {
          fx = -fx;
          fy = -fy;
          fz = -fz;
        }
        axSum += fx * sh.area;
        aySum += fy * sh.area;
        azSum += fz * sh.area;
      }
      const axLen = Math.hypot(axSum, aySum, azSum) || 1;
      let axisX = axSum / axLen;
      let axisY = aySum / axLen;
      let axisZ = azSum / axLen;
      if (axisY > 0) {
        axisX = -axisX;
        axisY = -axisY;
        axisZ = -axisZ;
      }
      const perpRadii = [];
      for (let i = 0; i < comp.length; i++) {
        const s = samples[comp[i]];
        const pts3 = [
          [s.ax, s.ay, s.az],
          [s.bx, s.by, s.bz],
          [s.cx, s.cy, s.cz],
          [s.px, s.py, s.pz]
        ];
        for (let p = 0; p < 4; p++) {
          const vx = pts3[p][0] - cx;
          const vy = pts3[p][1] - cy;
          const vz = pts3[p][2] - cz;
          const along = vx * axisX + vy * axisY + vz * axisZ;
          const rx = vx - along * axisX;
          const ry = vy - along * axisY;
          const rz = vz - along * axisZ;
          perpRadii.push(Math.hypot(rx, ry, rz));
        }
      }
      perpRadii.sort((a, b) => a - b);
      const outerRadius = Math.max(
        8e-3,
        perpRadii[Math.min(perpRadii.length - 1, Math.floor(perpRadii.length * 0.9))] ?? 0.02
      );
      const p15Radius = perpRadii[Math.floor(perpRadii.length * 0.15)] ?? outerRadius * 0.65;
      const innerRadius = THREE8.MathUtils.clamp(
        Math.min(p15Radius * 0.92, outerRadius * 0.74),
        45e-4,
        outerRadius * 0.84
      );
      rawCuffs.push({
        center: [cx, cy, cz],
        axis: [axisX, axisY, axisZ],
        minY,
        maxY,
        innerRadius,
        outerRadius,
        color: [colR, colG, colB],
        triangleCount: comp.length,
        surfaceArea: areaSum
      });
    }
    rawCuffs.sort((a, b) => b.center[1] - a.center[1]);
    for (let i = 0; i < rawCuffs.length; i++) {
      cuffAnchors.push({ id: i, ...rawCuffs[i] });
    }
    if (cuffAnchors.length > 0) {
      for (let t = 0; t < totalTriangles; t++) {
        if (triangleZoneIds[t] !== -1) continue;
        if (manualOverrides && manualOverrides[t] !== -1) continue;
        const s = samples[t];
        const adjAcc = accVertFlag[triWeldedIndices[t * 3]] + accVertFlag[triWeldedIndices[t * 3 + 1]] + accVertFlag[triWeldedIndices[t * 3 + 2]];
        let inCuffSeam = false;
        for (let ci = 0; ci < cuffAnchors.length; ci++) {
          const cuff = cuffAnchors[ci];
          const seamPadY = Math.max(0.018, (cuff.maxY - cuff.minY) * 0.65);
          if (s.py < cuff.minY - seamPadY || s.py > cuff.maxY + seamPadY) {
            continue;
          }
          const rcx = s.px - cuff.center[0];
          const rcy = s.py - cuff.center[1];
          const rcz = s.pz - cuff.center[2];
          const axProj = rcx * cuff.axis[0] + rcy * cuff.axis[1] + rcz * cuff.axis[2];
          const halfSpan = Math.max(0.01, (cuff.maxY - cuff.minY) * 0.78) + seamPadY;
          if (Math.abs(axProj) > halfSpan) continue;
          const radX = rcx - axProj * cuff.axis[0];
          const radY = rcy - axProj * cuff.axis[1];
          const radZ = rcz - axProj * cuff.axis[2];
          const radDist = Math.hypot(radX, radY, radZ);
          if (radDist <= cuff.outerRadius * 1.48 + 0.014 || adjAcc >= 1 && radDist <= cuff.outerRadius * 1.85 + 0.02) {
            inCuffSeam = true;
            break;
          }
        }
        if (inCuffSeam) {
          accessoryTriangleMask[t] = 1;
          triangleZoneIds[t] = -2;
          activeMask[t] = 0;
          modifiedAccessory = true;
        }
      }
    }
    if (modifiedAccessory) {
      activeList.length = 0;
      rawGroupList.length = 0;
      keyedSkinList = [];
      zoneCounts.headHair = 0;
      zoneCounts.mustache = 0;
      zoneCounts.beard = 0;
      zoneCounts.stubble = 0;
      zoneCounts.eyebrows = 0;
      zoneCounts.excludedSkin = 0;
      zoneCounts.accessory = 0;
      for (let t = 0; t < totalTriangles; t++) {
        if (samples[t].area < 1e-9) continue;
        const zId = triangleZoneIds[t];
        if (zId === -2) {
          zoneCounts.accessory = (zoneCounts.accessory ?? 0) + 1;
        } else if (zId < 0) {
          keyedSkinList.push(t);
          zoneCounts.excludedSkin++;
        } else {
          activeList.push(t);
          rawGroupList.push(zId);
          if (zId === 0) zoneCounts.headHair++;
          else if (zId === 1) zoneCounts.mustache++;
          else if (zId === 2) zoneCounts.beard++;
          else if (zId === 3) zoneCounts.stubble++;
          else if (zId === 4) zoneCounts.eyebrows++;
        }
      }
    }
  }
  if (chromaActive && resolvedZones.headHair && keyedSkinList.length > 0) {
    const WN_SP = weldedPositions.length / 3;
    const vSkinCnt = new Uint32Array(WN_SP);
    const vHairTouch = new Uint8Array(WN_SP);
    let totalSkinArea = 0;
    for (let t = 0; t < totalTriangles; t++) {
      const zId = triangleZoneIds[t];
      if (zId === -1) {
        totalSkinArea += samples[t].area;
        vSkinCnt[triWeldedIndices[t * 3]]++;
        vSkinCnt[triWeldedIndices[t * 3 + 1]]++;
        vSkinCnt[triWeldedIndices[t * 3 + 2]]++;
      } else if (zId === 0 || zId === -2) {
        vHairTouch[triWeldedIndices[t * 3]] = 1;
        vHairTouch[triWeldedIndices[t * 3 + 1]] = 1;
        vHairTouch[triWeldedIndices[t * 3 + 2]] = 1;
      }
    }
    const vSkinOff = new Uint32Array(WN_SP + 1);
    for (let w = 0; w < WN_SP; w++) vSkinOff[w + 1] = vSkinOff[w] + vSkinCnt[w];
    const vSkinAdj = new Uint32Array(vSkinOff[WN_SP]);
    vSkinCnt.fill(0);
    for (let t = 0; t < totalTriangles; t++) {
      if (triangleZoneIds[t] !== -1) continue;
      for (let k = 0; k < 3; k++) {
        const w = triWeldedIndices[t * 3 + k];
        vSkinAdj[vSkinOff[w] + vSkinCnt[w]++] = t;
      }
    }
    const visSkin = new Uint8Array(totalTriangles);
    const maxSpillIslandArea = Math.min(45e-4, totalSkinArea * 0.014);
    let reclaimedSpill = false;
    for (let t = 0; t < totalTriangles; t++) {
      if (triangleZoneIds[t] !== -1 || visSkin[t]) continue;
      const comp = [];
      const q = [t];
      visSkin[t] = 1;
      let compArea = 0;
      let meanZ = 0;
      let meanY = 0;
      let hairBorderVerts = 0;
      let hasManual = false;
      while (q.length > 0) {
        const cur = q.pop();
        comp.push(cur);
        const sc = samples[cur];
        compArea += sc.area;
        meanZ += sc.pz * sc.area;
        meanY += sc.py * sc.area;
        if (manualOverrides && manualOverrides[cur] !== -1) hasManual = true;
        for (let k = 0; k < 3; k++) {
          const w = triWeldedIndices[cur * 3 + k];
          if (vHairTouch[w]) hairBorderVerts++;
          for (let ptr = vSkinOff[w]; ptr < vSkinOff[w + 1]; ptr++) {
            const nb = vSkinAdj[ptr];
            if (!visSkin[nb]) {
              visSkin[nb] = 1;
              q.push(nb);
            }
          }
        }
      }
      if (hasManual || compArea <= 0 || compArea > maxSpillIslandArea) continue;
      meanZ /= compArea;
      meanY /= compArea;
      const isEarOrFrontFace = meanZ > cranCz - cranRz * 0.12 && meanY >= chinY - faceUnit * 0.05 && meanY <= earCy + earRy * 1.45;
      if (!isEarOrFrontFace && hairBorderVerts >= Math.max(2, comp.length)) {
        for (let i = 0; i < comp.length; i++) {
          const ct = comp[i];
          triangleZoneIds[ct] = 0;
          activeMask[ct] = 1;
        }
        reclaimedSpill = true;
      }
    }
    if (reclaimedSpill) {
      activeList.length = 0;
      rawGroupList.length = 0;
      keyedSkinList = [];
      zoneCounts.headHair = 0;
      zoneCounts.mustache = 0;
      zoneCounts.beard = 0;
      zoneCounts.stubble = 0;
      zoneCounts.eyebrows = 0;
      zoneCounts.excludedSkin = 0;
      zoneCounts.accessory = 0;
      for (let t = 0; t < totalTriangles; t++) {
        if (samples[t].area < 1e-9) continue;
        const zId = triangleZoneIds[t];
        if (zId === -2) {
          zoneCounts.accessory = (zoneCounts.accessory ?? 0) + 1;
        } else if (zId < 0) {
          keyedSkinList.push(t);
          zoneCounts.excludedSkin++;
        } else {
          activeList.push(t);
          rawGroupList.push(zId);
          if (zId === 0) zoneCounts.headHair++;
          else if (zId === 1) zoneCounts.mustache++;
          else if (zId === 2) zoneCounts.beard++;
          else if (zId === 3) zoneCounts.stubble++;
          else if (zId === 4) zoneCounts.eyebrows++;
        }
      }
    }
  }
  const buildEarPinnaProfile = (sideSign) => {
    const BINS = 24;
    const zMin = earCz - earRz * 1.65;
    const zMax = earCz + earRz * 1.65;
    const zSpan = Math.max(1e-4, zMax - zMin);
    const invZSpan = 1 / zSpan;
    const rawTopY = new Float32Array(BINS).fill(-Infinity);
    const rawBotY = new Float32Array(BINS).fill(Infinity);
    const rawMaxX = new Float32Array(BINS).fill(-Infinity);
    const rawSulcusX = new Float32Array(BINS).fill(-Infinity);
    const binHits = new Uint16Array(BINS);
    let rearZ = earCz - earRz * 1.05;
    let frontZ = earCz + earRz * 1.05;
    let minMeasuredZ = Infinity;
    let maxMeasuredZ = -Infinity;
    let peakTopY = earCy + earRy;
    let totalEarSkinTris = 0;
    for (let t = 0; t < totalTriangles; t++) {
      if (triangleZoneIds[t] !== -1) continue;
      const s = samples[t];
      if ((s.px >= noseX ? 1 : -1) !== sideSign) continue;
      const absDx = Math.abs(s.px - noseX);
      if (absDx < earCx - earRx * 0.6 || absDx > earCx + earRx * 2.25 || s.py < earCy - earRy * 1.45 || s.py > earCy + earRy * 1.75 || s.pz < zMin || s.pz > zMax) {
        continue;
      }
      totalEarSkinTris++;
      const vxArr = [s.ax, s.bx, s.cx, s.px];
      const vyArr = [s.ay, s.by, s.cy, s.py];
      const vzArr = [s.az, s.bz, s.cz, s.pz];
      for (let k = 0; k < 4; k++) {
        const vz = vzArr[k];
        if (vz < zMin || vz > zMax) continue;
        const vy = vyArr[k];
        const vxAbs = Math.abs(vxArr[k] - noseX);
        const b = Math.min(
          BINS - 1,
          Math.max(0, Math.floor((vz - zMin) * invZSpan * BINS))
        );
        if (vy > rawTopY[b]) rawTopY[b] = vy;
        if (vy < rawBotY[b]) rawBotY[b] = vy;
        if (vxAbs > rawMaxX[b]) rawMaxX[b] = vxAbs;
        binHits[b]++;
        if (vz < minMeasuredZ) minMeasuredZ = vz;
        if (vz > maxMeasuredZ) maxMeasuredZ = vz;
        if (vy > peakTopY) peakTopY = vy;
      }
    }
    if (totalEarSkinTris < 6) {
      return {
        valid: false,
        zMin,
        zMax,
        invZSpan,
        bins: BINS,
        rearZ,
        frontZ,
        peakTopY,
        topY: new Float32Array(BINS),
        botY: new Float32Array(BINS),
        maxX: new Float32Array(BINS),
        sulcusX: new Float32Array(BINS)
      };
    }
    rearZ = minMeasuredZ;
    frontZ = maxMeasuredZ;
    let firstValid = 0;
    while (firstValid < BINS && binHits[firstValid] === 0) firstValid++;
    let lastValid = BINS - 1;
    while (lastValid >= 0 && binHits[lastValid] === 0) lastValid--;
    for (let b = 0; b < BINS; b++) {
      if (binHits[b] > 0) continue;
      const bz = zMin + (b + 0.5) / BINS * zSpan;
      const eqz = THREE8.MathUtils.clamp((bz - earCz) / Math.max(1e-4, earRz * 1.15), -1, 1);
      const arch = Math.sqrt(Math.max(0.04, 1 - eqz * eqz));
      const nearB = b < firstValid ? firstValid : b > lastValid ? lastValid : Math.max(0, b - 1);
      rawTopY[b] = Math.min(
        rawTopY[nearB],
        earCy + (peakTopY - earCy) * arch
      );
      rawBotY[b] = Math.max(rawBotY[nearB], earCy - earRy * arch);
      rawMaxX[b] = Math.min(rawMaxX[nearB], earCx + earRx * arch);
    }
    for (let t = 0; t < totalTriangles; t++) {
      if (triangleZoneIds[t] !== 0) continue;
      const s = samples[t];
      if ((s.px >= noseX ? 1 : -1) !== sideSign) continue;
      if (s.pz < zMin || s.pz > zMax) continue;
      const b = Math.min(
        BINS - 1,
        Math.max(0, Math.floor((s.pz - zMin) * invZSpan * BINS))
      );
      const absDx = Math.abs(s.px - noseX);
      if (s.py >= rawBotY[b] - 0.01 && s.py <= rawTopY[b] - 4e-3 && absDx < rawMaxX[b] - 0.016) {
        if (absDx > rawSulcusX[b]) rawSulcusX[b] = absDx;
      }
    }
    for (let b = 0; b < BINS; b++) {
      const defaultSulcus = Math.min(cranRx * 0.77, rawMaxX[b] - 0.026);
      if (rawSulcusX[b] < 0) {
        rawSulcusX[b] = defaultSulcus;
      } else {
        rawSulcusX[b] = THREE8.MathUtils.clamp(
          rawSulcusX[b] + 4e-3,
          cranRx * 0.62,
          rawMaxX[b] - 0.016
        );
      }
    }
    const topY = new Float32Array(rawTopY);
    const botY = new Float32Array(rawBotY);
    const maxX = new Float32Array(rawMaxX);
    const sulcusX = new Float32Array(rawSulcusX);
    const scratch = new Float32Array(BINS);
    for (let pass = 0; pass < 2; pass++) {
      for (let b = 0; b < BINS; b++) {
        const bp = Math.max(0, b - 1);
        const bn = Math.min(BINS - 1, b + 1);
        scratch[b] = Math.max(
          rawTopY[b] - 12e-4,
          topY[bp] * 0.25 + topY[b] * 0.5 + topY[bn] * 0.25
        );
      }
      topY.set(scratch);
      for (let b = 0; b < BINS; b++) {
        const bp = Math.max(0, b - 1);
        const bn = Math.min(BINS - 1, b + 1);
        scratch[b] = botY[bp] * 0.25 + botY[b] * 0.5 + botY[bn] * 0.25;
      }
      botY.set(scratch);
      for (let b = 0; b < BINS; b++) {
        const bp = Math.max(0, b - 1);
        const bn = Math.min(BINS - 1, b + 1);
        scratch[b] = Math.max(
          rawMaxX[b] - 15e-4,
          maxX[bp] * 0.25 + maxX[b] * 0.5 + maxX[bn] * 0.25
        );
      }
      maxX.set(scratch);
      for (let b = 0; b < BINS; b++) {
        const bp = Math.max(0, b - 1);
        const bn = Math.min(BINS - 1, b + 1);
        scratch[b] = sulcusX[bp] * 0.25 + sulcusX[b] * 0.5 + sulcusX[bn] * 0.25;
      }
      sulcusX.set(scratch);
    }
    return {
      valid: true,
      zMin,
      zMax,
      invZSpan,
      bins: BINS,
      rearZ,
      frontZ,
      peakTopY,
      topY,
      botY,
      maxX,
      sulcusX
    };
  };
  const rightEarProfile = semantics.hasExposedRightEar ?? false ? buildEarPinnaProfile(1) : null;
  const leftEarProfile = semantics.hasExposedLeftEar ?? false ? buildEarPinnaProfile(-1) : null;
  const templeFill = THREE8.MathUtils.clamp(
    config.templeUnderlayerFill ?? 0.85,
    0,
    1
  );
  if (activeList.length === 0 && (resolvedZones.headHair || resolvedZones.mustache || resolvedZones.beard || resolvedZones.stubble || resolvedZones.eyebrows)) {
    for (let t = 0; t < totalTriangles; t++) {
      const s = samples[t];
      if (s.area >= 1e-9 && accessoryTriangleMask[t] === 0 && (!chromaActive || s.greenScore <= config.chromaThreshold)) {
        activeMask[t] = 1;
        triangleZoneIds[t] = 0;
        activeList.push(t);
        rawGroupList.push(0);
        zoneCounts.headHair++;
      }
    }
  }
  const activeSampleIndices = new Uint32Array(activeList);
  const N = activeSampleIndices.length;
  const BIT_HAIR_SURF = 1;
  const BIT_SKIN_SURF = 2;
  const BIT_EXTERIOR_AIR = 4;
  const occSpanX = Math.max(0.08, surface.boundsMax.x - surface.boundsMin.x);
  const occSpanY = Math.max(0.08, surface.boundsMax.y - surface.boundsMin.y);
  const occSpanZ = Math.max(0.08, surface.boundsMax.z - surface.boundsMin.z);
  const occVoxelSize = Math.max(
    0.01,
    Math.min(
      0.015,
      Math.max(faceUnit * 0.036, Math.max(occSpanX, occSpanY, occSpanZ) / 140)
    )
  );
  const occPad = occVoxelSize * 2.5;
  const occMinX = surface.boundsMin.x - occPad;
  const occMinY = surface.boundsMin.y - occPad;
  const occMinZ = surface.boundsMin.z - occPad;
  const occNx = Math.max(
    8,
    Math.min(156, Math.ceil((occSpanX + occPad * 2) / occVoxelSize) + 1)
  );
  const occNy = Math.max(
    8,
    Math.min(164, Math.ceil((occSpanY + occPad * 2) / occVoxelSize) + 1)
  );
  const occNz = Math.max(
    8,
    Math.min(156, Math.ceil((occSpanZ + occPad * 2) / occVoxelSize) + 1)
  );
  const occSlice = occNx * occNy;
  const occTotal = occSlice * occNz;
  const occGrid = new Uint8Array(occTotal);
  const shellRadius = occVoxelSize * 0.72;
  const shellRadiusSq = shellRadius * shellRadius;
  for (let t = 0; t < totalTriangles; t++) {
    const s = samples[t];
    if (s.area < 1e-9) continue;
    const zId = triangleZoneIds[t];
    const isHairOrCuff = (zId === 0 || zId === 1 || zId === 2 || zId === -2) && dermalUnderlayerMask[t] === 0;
    const bit = isHairOrCuff ? BIT_HAIR_SURF : BIT_SKIN_SURF;
    const minTx = Math.min(s.ax, s.bx, s.cx) - shellRadius;
    const maxTx = Math.max(s.ax, s.bx, s.cx) + shellRadius;
    const minTy = Math.min(s.ay, s.by, s.cy) - shellRadius;
    const maxTy = Math.max(s.ay, s.by, s.cy) + shellRadius;
    const minTz = Math.min(s.az, s.bz, s.cz) - shellRadius;
    const maxTz = Math.max(s.az, s.bz, s.cz) + shellRadius;
    const ix0 = Math.max(0, Math.floor((minTx - occMinX) / occVoxelSize));
    const ix1 = Math.min(occNx - 1, Math.floor((maxTx - occMinX) / occVoxelSize));
    const iy0 = Math.max(0, Math.floor((minTy - occMinY) / occVoxelSize));
    const iy1 = Math.min(occNy - 1, Math.floor((maxTy - occMinY) / occVoxelSize));
    const iz0 = Math.max(0, Math.floor((minTz - occMinZ) / occVoxelSize));
    const iz1 = Math.min(occNz - 1, Math.floor((maxTz - occMinZ) / occVoxelSize));
    const abx = s.bx - s.ax, aby = s.by - s.ay, abz = s.bz - s.az;
    const acx = s.cx - s.ax, acy = s.cy - s.ay, acz = s.cz - s.az;
    for (let iz = iz0; iz <= iz1; iz++) {
      const vz = occMinZ + (iz + 0.5) * occVoxelSize;
      const zOff = iz * occSlice;
      for (let iy = iy0; iy <= iy1; iy++) {
        const vy = occMinY + (iy + 0.5) * occVoxelSize;
        const yzOff = zOff + iy * occNx;
        for (let ix = ix0; ix <= ix1; ix++) {
          const cellIdx = yzOff + ix;
          if ((occGrid[cellIdx] & bit) !== 0) continue;
          const vx = occMinX + (ix + 0.5) * occVoxelSize;
          const apx = vx - s.ax, apy = vy - s.ay, apz = vz - s.az;
          const d1 = abx * apx + aby * apy + abz * apz;
          const d2 = acx * apx + acy * apy + acz * apz;
          let qx, qy, qz;
          if (d1 <= 0 && d2 <= 0) {
            qx = s.ax;
            qy = s.ay;
            qz = s.az;
          } else {
            const bpx = vx - s.bx, bpy = vy - s.by, bpz = vz - s.bz;
            const d3 = abx * bpx + aby * bpy + abz * bpz;
            const d4 = acx * bpx + acy * bpy + acz * bpz;
            if (d3 >= 0 && d4 <= d3) {
              qx = s.bx;
              qy = s.by;
              qz = s.bz;
            } else {
              const vc = d1 * d4 - d3 * d2;
              if (vc <= 0 && d1 >= 0 && d3 <= 0) {
                const v = d1 / (d1 - d3 || 1);
                qx = s.ax + v * abx;
                qy = s.ay + v * aby;
                qz = s.az + v * abz;
              } else {
                const cpx = vx - s.cx, cpy = vy - s.cy, cpz = vz - s.cz;
                const d5 = abx * cpx + aby * cpy + abz * cpz;
                const d6 = acx * cpx + acy * cpy + acz * cpz;
                if (d6 >= 0 && d5 <= d6) {
                  qx = s.cx;
                  qy = s.cy;
                  qz = s.cz;
                } else {
                  const vb = d5 * d2 - d1 * d6;
                  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
                    const w = d2 / (d2 - d6 || 1);
                    qx = s.ax + w * acx;
                    qy = s.ay + w * acy;
                    qz = s.az + w * acz;
                  } else {
                    const va = d3 * d6 - d5 * d4;
                    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
                      const w = (d4 - d3) / (d4 - d3 + (d5 - d6) || 1);
                      qx = s.bx + w * (s.cx - s.bx);
                      qy = s.by + w * (s.cy - s.by);
                      qz = s.bz + w * (s.cz - s.bz);
                    } else {
                      const denom = 1 / (va + vb + vc || 1);
                      const v = vb * denom;
                      const w = vc * denom;
                      qx = s.ax + abx * v + acx * w;
                      qy = s.ay + aby * v + acy * w;
                      qz = s.az + abz * v + acz * w;
                    }
                  }
                }
              }
            }
          }
          const dx = vx - qx, dy = vy - qy, dz = vz - qz;
          if (dx * dx + dy * dy + dz * dz <= shellRadiusSq) {
            occGrid[cellIdx] |= bit;
          }
        }
      }
    }
  }
  {
    const bfsQueue = new Int32Array(occTotal);
    let qHead = 0;
    let qTail = 0;
    const trySeedAir = (ix, iy, iz) => {
      const idx = iz * occSlice + iy * occNx + ix;
      if (occGrid[idx] === 0) {
        occGrid[idx] = BIT_EXTERIOR_AIR;
        bfsQueue[qTail++] = idx;
      }
    };
    for (let iz = 0; iz < occNz; iz++) {
      for (let iy = 0; iy < occNy; iy++) {
        trySeedAir(0, iy, iz);
        trySeedAir(occNx - 1, iy, iz);
      }
    }
    for (let iz = 0; iz < occNz; iz++) {
      for (let ix = 0; ix < occNx; ix++) {
        trySeedAir(ix, 0, iz);
        trySeedAir(ix, occNy - 1, iz);
      }
    }
    for (let iy = 0; iy < occNy; iy++) {
      for (let ix = 0; ix < occNx; ix++) {
        trySeedAir(ix, iy, 0);
        trySeedAir(ix, iy, occNz - 1);
      }
    }
    while (qHead < qTail) {
      const cur = bfsQueue[qHead++];
      const iz = cur / occSlice | 0;
      const rem = cur - iz * occSlice;
      const iy = rem / occNx | 0;
      const ix = rem - iy * occNx;
      if (ix > 0 && occGrid[cur - 1] === 0) {
        occGrid[cur - 1] = BIT_EXTERIOR_AIR;
        bfsQueue[qTail++] = cur - 1;
      }
      if (ix + 1 < occNx && occGrid[cur + 1] === 0) {
        occGrid[cur + 1] = BIT_EXTERIOR_AIR;
        bfsQueue[qTail++] = cur + 1;
      }
      if (iy > 0 && occGrid[cur - occNx] === 0) {
        occGrid[cur - occNx] = BIT_EXTERIOR_AIR;
        bfsQueue[qTail++] = cur - occNx;
      }
      if (iy + 1 < occNy && occGrid[cur + occNx] === 0) {
        occGrid[cur + occNx] = BIT_EXTERIOR_AIR;
        bfsQueue[qTail++] = cur + occNx;
      }
      if (iz > 0 && occGrid[cur - occSlice] === 0) {
        occGrid[cur - occSlice] = BIT_EXTERIOR_AIR;
        bfsQueue[qTail++] = cur - occSlice;
      }
      if (iz + 1 < occNz && occGrid[cur + occSlice] === 0) {
        occGrid[cur + occSlice] = BIT_EXTERIOR_AIR;
        bfsQueue[qTail++] = cur + occSlice;
      }
    }
  }
  const sampleOccAt = (x, y, z) => {
    const ix = Math.floor((x - occMinX) / occVoxelSize);
    const iy = Math.floor((y - occMinY) / occVoxelSize);
    const iz = Math.floor((z - occMinZ) / occVoxelSize);
    if (ix < 0 || ix >= occNx || iy < 0 || iy >= occNy || iz < 0 || iz >= occNz) {
      return BIT_EXTERIOR_AIR;
    }
    return occGrid[iz * occSlice + iy * occNx + ix];
  };
  const isExteriorOpenAirPoint = (x, y, z) => (sampleOccAt(x, y, z) & BIT_EXTERIOR_AIR) !== 0;
  const defaultMinAirGap = Math.max(occVoxelSize * 1.25, faceUnit * 0.13);
  const isEmptyExteriorAirBetween = (ax, ay, az, bx, by, bz, minAirGap = defaultMinAirGap) => {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const dist = Math.hypot(dx, dy, dz);
    if (dist <= minAirGap) return false;
    const step = occVoxelSize * 0.52;
    const invDist = 1 / dist;
    const ux = dx * invDist;
    const uy = dy * invDist;
    const uz = dz * invDist;
    const startD = Math.min(dist * 0.25, occVoxelSize * 0.6);
    const endD = Math.max(startD, dist - Math.min(dist * 0.25, occVoxelSize * 0.6));
    let curAirRun = 0;
    let maxAirRun = 0;
    for (let d = startD; d <= endD; d += step) {
      const cell = sampleOccAt(ax + ux * d, ay + uy * d, az + uz * d);
      if ((cell & BIT_EXTERIOR_AIR) !== 0) {
        curAirRun += step;
        if (curAirRun > maxAirRun) maxAirRun = curAirRun;
        if (maxAirRun >= minAirGap) return true;
      } else {
        curAirRun = 0;
      }
    }
    return false;
  };
  const probeLocalHairThickness = (px, py, pz, inDx, inDy, inDz, maxProbeDist = 0.14) => {
    const step = occVoxelSize * 0.45;
    let lastValidD = Math.min(8e-3, maxProbeDist);
    let hitInteriorOrHair = false;
    for (let d = step; d <= maxProbeDist; d += step) {
      const cell = sampleOccAt(px + inDx * d, py + inDy * d, pz + inDz * d);
      if ((cell & BIT_EXTERIOR_AIR) !== 0) {
        if (hitInteriorOrHair || d > occVoxelSize * 1.1) {
          break;
        }
      } else if ((cell & BIT_SKIN_SURF) !== 0 && (cell & BIT_HAIR_SURF) === 0) {
        lastValidD = d;
        break;
      } else {
        hitInteriorOrHair = true;
        lastValidD = d;
      }
    }
    return Math.max(6e-3, Math.min(maxProbeDist, lastValidD));
  };
  const detachedHairMask = new Uint8Array(totalTriangles);
  const upperGatherCuff = cuffAnchors.length > 0 ? cuffAnchors[0] : null;
  const detSkinTris = [];
  let skinMinY = Infinity;
  for (let t = 0; t < totalTriangles; t++) {
    const zId = triangleZoneIds[t];
    if (zId === -1 && oralCavityMask[t] === 0 || zId === 3 || zId === 4 || dermalUnderlayerMask[t] === 1) {
      detSkinTris.push(t);
      const syMin = Math.min(samples[t].ay, samples[t].by, samples[t].cy);
      if (syMin < skinMinY) skinMinY = syMin;
    }
  }
  const hasSkinOrCuffDomain = detSkinTris.length > 0 || cuffAnchors.length > 0;
  if (hasSkinOrCuffDomain) {
    const DET_SKIN_BUCKETS = 2048;
    const DET_SKIN_MASK = DET_SKIN_BUCKETS - 1;
    const detSkinCell = Math.max(0.036, faceUnit * 0.14);
    const hashDetSkin = (ix, iy, iz) => (Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791)) & DET_SKIN_MASK;
    const detSkinHead = new Int32Array(DET_SKIN_BUCKETS).fill(-1);
    const detSkinNext = new Int32Array(detSkinTris.length).fill(-1);
    for (let si = 0; si < detSkinTris.length; si++) {
      const st = samples[detSkinTris[si]];
      const h = hashDetSkin(
        Math.floor(st.px / detSkinCell),
        Math.floor(st.py / detSkinCell),
        Math.floor(st.pz / detSkinCell)
      );
      detSkinNext[si] = detSkinHead[h];
      detSkinHead[h] = si;
    }
    const minDetachedSkinDist = Math.max(occVoxelSize * 1.65, faceUnit * 0.16);
    const minDetachedSkinDistSq = minDetachedSkinDist * minDetachedSkinDist;
    const minDetachedAirRun = Math.max(occVoxelSize * 1.2, faceUnit * 0.12);
    for (let i = 0; i < N; i++) {
      if (rawGroupList[i] !== 0) continue;
      const t = activeSampleIndices[i];
      if (dermalUnderlayerMask[t] === 1) continue;
      const s = samples[t];
      if (Number.isFinite(skinMinY) && s.py < skinMinY - faceUnit * 0.035) {
        detachedHairMask[t] = 1;
        continue;
      }
      if (upperGatherCuff && upperGatherCuff.center[2] < cranCz - cranRz * 0.12 && s.pz < cranCz - cranRz * 0.1 && s.py <= upperGatherCuff.minY + (upperGatherCuff.maxY - upperGatherCuff.minY) * 0.35) {
        detachedHairMask[t] = 1;
        continue;
      }
      if (s.py >= earCy + earRy * 0.62) {
        continue;
      }
      if (detSkinTris.length > 0) {
        const gx = Math.floor(s.px / detSkinCell);
        const gy = Math.floor(s.py / detSkinCell);
        const gz = Math.floor(s.pz / detSkinCell);
        let bestSkinD2 = Infinity;
        let bestSkinX = cranCx;
        let bestSkinY = THREE8.MathUtils.clamp(s.py, chinY, cranCy);
        let bestSkinZ = cranCz;
        for (let r = 1; r <= 3; r++) {
          for (let dz = -r; dz <= r; dz++) {
            for (let dy = -r; dy <= r; dy++) {
              for (let dx = -r; dx <= r; dx++) {
                if (r > 1 && Math.abs(dx) < r && Math.abs(dy) < r && Math.abs(dz) < r) {
                  continue;
                }
                let si = detSkinHead[hashDetSkin(gx + dx, gy + dy, gz + dz)];
                while (si !== -1) {
                  const st = samples[detSkinTris[si]];
                  const ddx = s.px - st.px;
                  const ddy = s.py - st.py;
                  const ddz = s.pz - st.pz;
                  const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
                  if (d2 < bestSkinD2) {
                    bestSkinD2 = d2;
                    bestSkinX = st.px;
                    bestSkinY = st.py;
                    bestSkinZ = st.pz;
                  }
                  si = detSkinNext[si];
                }
              }
            }
          }
          if (bestSkinD2 < minDetachedSkinDistSq || r >= 2 && Number.isFinite(bestSkinD2)) {
            break;
          }
        }
        if (!Number.isFinite(bestSkinD2)) {
          for (let si = 0; si < detSkinTris.length; si += 3) {
            const st = samples[detSkinTris[si]];
            const ddx = s.px - st.px;
            const ddy = s.py - st.py;
            const ddz = s.pz - st.pz;
            const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
            if (d2 < bestSkinD2) {
              bestSkinD2 = d2;
              bestSkinX = st.px;
              bestSkinY = st.py;
              bestSkinZ = st.pz;
            }
          }
        }
        if (bestSkinD2 > minDetachedSkinDistSq && isEmptyExteriorAirBetween(
          s.px,
          s.py,
          s.pz,
          bestSkinX,
          bestSkinY,
          bestSkinZ,
          minDetachedAirRun
        )) {
          detachedHairMask[t] = 1;
        }
      }
    }
  }
  {
    const WN_DET = weldedPositions.length / 3;
    const vDetHit = new Uint16Array(WN_DET);
    const vTotHit = new Uint16Array(WN_DET);
    for (let i = 0; i < N; i++) {
      if (rawGroupList[i] !== 0) continue;
      const t = activeSampleIndices[i];
      if (dermalUnderlayerMask[t] === 1) continue;
      const isDet = detachedHairMask[t];
      for (let k = 0; k < 3; k++) {
        const w = triWeldedIndices[t * 3 + k];
        vTotHit[w]++;
        if (isDet) vDetHit[w]++;
      }
    }
    const cleanedDet = new Uint8Array(detachedHairMask);
    for (let i = 0; i < N; i++) {
      if (rawGroupList[i] !== 0) continue;
      const t = activeSampleIndices[i];
      if (dermalUnderlayerMask[t] === 1 || samples[t].py < chinY - faceUnit * 0.03) {
        continue;
      }
      let detSum = 0;
      let totSum = 0;
      for (let k = 0; k < 3; k++) {
        const w = triWeldedIndices[t * 3 + k];
        detSum += vDetHit[w];
        totSum += vTotHit[w];
      }
      if (totSum >= 4) {
        if (detachedHairMask[t] === 1 && detSum * 4 < totSum) {
          cleanedDet[t] = 0;
        } else if (detachedHairMask[t] === 0 && detSum * 4 > totSum * 3) {
          cleanedDet[t] = 1;
        }
      }
    }
    detachedHairMask.set(cleanedDet);
  }
  const seamCellSize = 0.065;
  const keyedGrid = /* @__PURE__ */ new Map();
  if (keyedSkinList.length > 0) {
    const kStride = Math.max(1, Math.floor(keyedSkinList.length / 5500));
    for (let i = 0; i < keyedSkinList.length; i += kStride) {
      const sIdx = keyedSkinList[i];
      const s = samples[sIdx];
      const key = hashCell(
        Math.floor(s.px / seamCellSize),
        Math.floor(s.py / seamCellSize),
        Math.floor(s.pz / seamCellSize)
      );
      let bucket = keyedGrid.get(key);
      if (!bucket) {
        bucket = [];
        keyedGrid.set(key, bucket);
      }
      if (bucket.length < 16) bucket.push(sIdx);
    }
  }
  const queryKeyedSeamDistance = (x, y, z) => {
    if (keyedGrid.size === 0) return Infinity;
    const cx = Math.floor(x / seamCellSize);
    const cy = Math.floor(y / seamCellSize);
    const cz = Math.floor(z / seamCellSize);
    let minD2 = Infinity;
    for (let dz = -2; dz <= 2; dz++) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const bucket = keyedGrid.get(hashCell(cx + dx, cy + dy, cz + dz));
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            const ks = samples[bucket[i]];
            const ddx = x - ks.px;
            const ddy = y - ks.py;
            const ddz = z - ks.pz;
            const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
            if (d2 < minD2) minD2 = d2;
          }
        }
      }
    }
    return Math.sqrt(minD2);
  };
  const inferredRootPositions = new Float32Array(N * 3);
  const inferredRootNormals = new Float32Array(N * 3);
  const inferredRootDepths = new Float32Array(N);
  const sampleGroupIds = new Uint8Array(N);
  const sampleLengthScales = new Float32Array(N);
  const sampleFlowDirections = new Float32Array(N * 3);
  const cranialPolarityDirections = new Float32Array(N * 3);
  const sampleCleanColors = new Float32Array(N * 3);
  const cumulativeArea = new Float64Array(N);
  let runningArea = 0;
  const mustacheHeight = Math.max(0.014, mustacheMaxY - mustacheMinY);
  const facialWeldedCount = surface.weldedPositions.length / 3;
  const dermalFacialWeldedPos = new Float32Array(surface.weldedPositions);
  const dermalFacialWeldedNorm = new Float32Array(facialWeldedCount * 3);
  const vertRole = new Uint8Array(facialWeldedCount);
  let hasFacialSculptTris = false;
  for (let t = 0; t < totalTriangles; t++) {
    const zId = triangleZoneIds[t];
    const isFacialSculpt = (zId === 1 || zId === 2 || mannequinFacialBevelMask[t] === 1) && dermalUnderlayerMask[t] === 0;
    if (isFacialSculpt) {
      hasFacialSculptTris = true;
      for (let k = 0; k < 3; k++) {
        const w = surface.triWeldedIndices[t * 3 + k];
        if (vertRole[w] === 0) vertRole[w] = 1;
      }
    } else {
      for (let k = 0; k < 3; k++) {
        const w = surface.triWeldedIndices[t * 3 + k];
        vertRole[w] = 2;
      }
    }
  }
  if (hasFacialSculptTris) {
    const freeVerts = [];
    const freeMap = new Int32Array(facialWeldedCount).fill(-1);
    for (let w = 0; w < facialWeldedCount; w++) {
      if (vertRole[w] === 1) {
        freeMap[w] = freeVerts.length;
        freeVerts.push(w);
      }
    }
    if (freeVerts.length > 0) {
      const adj = Array.from({ length: freeVerts.length }, () => []);
      let hasPinnedNeighbor = false;
      const addEdge = (u, v) => {
        const fu = freeMap[u];
        if (fu === -1 || vertRole[v] === 0) return;
        if (vertRole[v] === 2) hasPinnedNeighbor = true;
        const list = adj[fu];
        for (let m = 0; m < list.length; m++) {
          if (list[m] === v) return;
        }
        list.push(v);
      };
      for (let t = 0; t < totalTriangles; t++) {
        const zId = triangleZoneIds[t];
        if (zId !== 1 && zId !== 2 && mannequinFacialBevelMask[t] !== 1 || dermalUnderlayerMask[t] !== 0) {
          continue;
        }
        const w0 = surface.triWeldedIndices[t * 3];
        const w1 = surface.triWeldedIndices[t * 3 + 1];
        const w2 = surface.triWeldedIndices[t * 3 + 2];
        addEdge(w0, w1);
        addEdge(w0, w2);
        addEdge(w1, w0);
        addEdge(w1, w2);
        addEdge(w2, w0);
        addEdge(w2, w1);
      }
      if (hasPinnedNeighbor) {
        const nextPos = new Float32Array(freeVerts.length * 3);
        const RELAX_ITERS = 32;
        for (let iter = 0; iter < RELAX_ITERS; iter++) {
          for (let fi = 0; fi < freeVerts.length; fi++) {
            const list = adj[fi];
            const deg = list.length;
            const w = freeVerts[fi];
            if (deg === 0) {
              nextPos[fi * 3] = dermalFacialWeldedPos[w * 3];
              nextPos[fi * 3 + 1] = dermalFacialWeldedPos[w * 3 + 1];
              nextPos[fi * 3 + 2] = dermalFacialWeldedPos[w * 3 + 2];
              continue;
            }
            let sx = 0, sy = 0, sz = 0;
            for (let m = 0; m < deg; m++) {
              const nb = list[m] * 3;
              sx += dermalFacialWeldedPos[nb];
              sy += dermalFacialWeldedPos[nb + 1];
              sz += dermalFacialWeldedPos[nb + 2];
            }
            const invDeg = 1 / deg;
            nextPos[fi * 3] = sx * invDeg;
            nextPos[fi * 3 + 1] = sy * invDeg;
            nextPos[fi * 3 + 2] = sz * invDeg;
          }
          for (let fi = 0; fi < freeVerts.length; fi++) {
            const w3 = freeVerts[fi] * 3;
            dermalFacialWeldedPos[w3] = nextPos[fi * 3];
            dermalFacialWeldedPos[w3 + 1] = nextPos[fi * 3 + 1];
            dermalFacialWeldedPos[w3 + 2] = nextPos[fi * 3 + 2];
          }
        }
        const maxChordDip = Math.max(3e-3, faceUnit * 0.028);
        const maxArchLift = Math.max(8e-4, faceUnit * 35e-4);
        for (let fi = 0; fi < freeVerts.length; fi++) {
          const w = freeVerts[fi];
          const w3 = w * 3;
          const origZ = surface.weldedPositions[w3 + 2];
          const curX = dermalFacialWeldedPos[w3];
          const curY = dermalFacialWeldedPos[w3 + 1];
          let curZ = dermalFacialWeldedPos[w3 + 2];
          const bZ = semantics.getFaceSkinBarrierZ(curX, curY);
          if (Number.isFinite(bZ) && curZ < bZ - maxChordDip) {
            curZ = Math.min(origZ, bZ - maxChordDip);
            dermalFacialWeldedPos[w3 + 2] = curZ;
          }
          const recess = Math.max(0, origZ - curZ);
          if (recess > 1e-4) {
            const uArch = THREE8.MathUtils.clamp(
              (curX - noseX) / (faceUnit * 0.48),
              -1,
              1
            );
            const archLift = Math.min(recess * 0.14, maxArchLift);
            dermalFacialWeldedPos[w3] += Math.sin(uArch * 0.65) * archLift;
            dermalFacialWeldedPos[w3 + 2] = Math.min(
              origZ,
              dermalFacialWeldedPos[w3 + 2] + Math.cos(uArch * 0.65) * archLift
            );
          }
        }
      }
    }
    for (let t = 0; t < totalTriangles; t++) {
      const zId = triangleZoneIds[t];
      if (zId === 0 && dermalUnderlayerMask[t] === 0) continue;
      const w0 = surface.triWeldedIndices[t * 3] * 3;
      const w1 = surface.triWeldedIndices[t * 3 + 1] * 3;
      const w2 = surface.triWeldedIndices[t * 3 + 2] * 3;
      const e1x = dermalFacialWeldedPos[w1] - dermalFacialWeldedPos[w0];
      const e1y = dermalFacialWeldedPos[w1 + 1] - dermalFacialWeldedPos[w0 + 1];
      const e1z = dermalFacialWeldedPos[w1 + 2] - dermalFacialWeldedPos[w0 + 2];
      const e2x = dermalFacialWeldedPos[w2] - dermalFacialWeldedPos[w0];
      const e2y = dermalFacialWeldedPos[w2 + 1] - dermalFacialWeldedPos[w0 + 1];
      const e2z = dermalFacialWeldedPos[w2 + 2] - dermalFacialWeldedPos[w0 + 2];
      const fnx = e1y * e2z - e1z * e2y;
      const fny = e1z * e2x - e1x * e2z;
      const fnz = e1x * e2y - e1y * e2x;
      dermalFacialWeldedNorm[w0] += fnx;
      dermalFacialWeldedNorm[w0 + 1] += fny;
      dermalFacialWeldedNorm[w0 + 2] += fnz;
      dermalFacialWeldedNorm[w1] += fnx;
      dermalFacialWeldedNorm[w1 + 1] += fny;
      dermalFacialWeldedNorm[w1 + 2] += fnz;
      dermalFacialWeldedNorm[w2] += fnx;
      dermalFacialWeldedNorm[w2 + 1] += fny;
      dermalFacialWeldedNorm[w2 + 2] += fnz;
    }
    for (let w = 0; w < facialWeldedCount; w++) {
      const w3 = w * 3;
      const nl = Math.hypot(
        dermalFacialWeldedNorm[w3],
        dermalFacialWeldedNorm[w3 + 1],
        dermalFacialWeldedNorm[w3 + 2]
      );
      if (nl > 1e-9) {
        dermalFacialWeldedNorm[w3] /= nl;
        dermalFacialWeldedNorm[w3 + 1] /= nl;
        dermalFacialWeldedNorm[w3 + 2] /= nl;
      }
    }
  }
  const facialDermPatchTris = [];
  if (hasFacialSculptTris) {
    const lipBoxHalfW = faceUnit * 0.52;
    const lipBoxMinY = chinY - faceUnit * 0.14;
    const lipBoxMaxY = noseY + faceUnit * 0.04;
    for (let t = 0; t < totalTriangles; t++) {
      if (oralCavityMask[t] === 1) continue;
      const zId = triangleZoneIds[t];
      if (zId === 0 && dermalUnderlayerMask[t] === 0) continue;
      const w0 = surface.triWeldedIndices[t * 3] * 3;
      const w1 = surface.triWeldedIndices[t * 3 + 1] * 3;
      const w2 = surface.triWeldedIndices[t * 3 + 2] * 3;
      const cx = (dermalFacialWeldedPos[w0] + dermalFacialWeldedPos[w1] + dermalFacialWeldedPos[w2]) / 3;
      const cy = (dermalFacialWeldedPos[w0 + 1] + dermalFacialWeldedPos[w1 + 1] + dermalFacialWeldedPos[w2 + 1]) / 3;
      const cz = (dermalFacialWeldedPos[w0 + 2] + dermalFacialWeldedPos[w1 + 2] + dermalFacialWeldedPos[w2 + 2]) / 3;
      if (Math.abs(cx - noseX) > lipBoxHalfW || cy < lipBoxMinY || cy > lipBoxMaxY || cz < cranCz) {
        continue;
      }
      const ax = dermalFacialWeldedPos[w0], ay = dermalFacialWeldedPos[w0 + 1];
      const bx = dermalFacialWeldedPos[w1], by = dermalFacialWeldedPos[w1 + 1];
      const dx = dermalFacialWeldedPos[w2], dy = dermalFacialWeldedPos[w2 + 1];
      const area2D = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
      const avgNz = (dermalFacialWeldedNorm[w0 + 2] + dermalFacialWeldedNorm[w1 + 2] + dermalFacialWeldedNorm[w2 + 2]) / 3;
      if (Math.abs(area2D) > 1e-8 && avgNz > 0.12) {
        facialDermPatchTris.push(t);
      }
    }
  }
  const evaluateFacialDermisAt = (x, y, out) => {
    if (facialDermPatchTris.length === 0) return false;
    let bestInsideZ = -Infinity;
    let foundInside = false;
    let bestDist2 = Infinity;
    let bestT = -1;
    let bestW0 = 1, bestW1 = 0, bestW2 = 0;
    for (let idx = 0; idx < facialDermPatchTris.length; idx++) {
      const t = facialDermPatchTris[idx];
      const i02 = surface.triWeldedIndices[t * 3] * 3;
      const i12 = surface.triWeldedIndices[t * 3 + 1] * 3;
      const i22 = surface.triWeldedIndices[t * 3 + 2] * 3;
      const ax = dermalFacialWeldedPos[i02], ay = dermalFacialWeldedPos[i02 + 1], az = dermalFacialWeldedPos[i02 + 2];
      const bx = dermalFacialWeldedPos[i12], by = dermalFacialWeldedPos[i12 + 1], bz = dermalFacialWeldedPos[i12 + 2];
      const cx = dermalFacialWeldedPos[i22], cy = dermalFacialWeldedPos[i22 + 1], cz = dermalFacialWeldedPos[i22 + 2];
      const minTx = Math.min(ax, bx, cx) - 0.025;
      const maxTx = Math.max(ax, bx, cx) + 0.025;
      const minTy = Math.min(ay, by, cy) - 0.025;
      const maxTy = Math.max(ay, by, cy) + 0.025;
      if (x < minTx || x > maxTx || y < minTy || y > maxTy) continue;
      const v0x = bx - ax, v0y = by - ay;
      const v1x = cx - ax, v1y = cy - ay;
      const v2x = x - ax, v2y = y - ay;
      const denom = v0x * v1y - v1x * v0y;
      if (Math.abs(denom) < 1e-10) continue;
      const invD = 1 / denom;
      const u = (v2x * v1y - v1x * v2y) * invD;
      const v = (v0x * v2y - v2x * v0y) * invD;
      const w = 1 - u - v;
      if (u >= -1e-4 && v >= -1e-4 && w >= -1e-4) {
        const zInterp = az * w + bz * u + cz * v;
        if (!foundInside || zInterp > bestInsideZ) {
          foundInside = true;
          bestInsideZ = zInterp;
          bestT = t;
          bestW0 = w;
          bestW1 = u;
          bestW2 = v;
        }
      } else if (!foundInside) {
        const cw = Math.max(0, w);
        const cu = Math.max(0, u);
        const cv = Math.max(0, v);
        const sum = cw + cu + cv || 1;
        const nw0 = cw / sum;
        const nw1 = cu / sum;
        const nw2 = cv / sum;
        const qx2 = ax * nw0 + bx * nw1 + cx * nw2;
        const qy2 = ay * nw0 + by * nw1 + cy * nw2;
        const d2 = (x - qx2) * (x - qx2) + (y - qy2) * (y - qy2);
        if (d2 < bestDist2) {
          bestDist2 = d2;
          bestT = t;
          bestW0 = nw0;
          bestW1 = nw1;
          bestW2 = nw2;
        }
      }
    }
    if (bestT === -1) return false;
    const i0 = surface.triWeldedIndices[bestT * 3] * 3;
    const i1 = surface.triWeldedIndices[bestT * 3 + 1] * 3;
    const i2 = surface.triWeldedIndices[bestT * 3 + 2] * 3;
    const qx = dermalFacialWeldedPos[i0] * bestW0 + dermalFacialWeldedPos[i1] * bestW1 + dermalFacialWeldedPos[i2] * bestW2;
    const qy = dermalFacialWeldedPos[i0 + 1] * bestW0 + dermalFacialWeldedPos[i1 + 1] * bestW1 + dermalFacialWeldedPos[i2 + 1] * bestW2;
    const qz = dermalFacialWeldedPos[i0 + 2] * bestW0 + dermalFacialWeldedPos[i1 + 2] * bestW1 + dermalFacialWeldedPos[i2 + 2] * bestW2;
    let nx = dermalFacialWeldedNorm[i0] * bestW0 + dermalFacialWeldedNorm[i1] * bestW1 + dermalFacialWeldedNorm[i2] * bestW2;
    let ny = dermalFacialWeldedNorm[i0 + 1] * bestW0 + dermalFacialWeldedNorm[i1 + 1] * bestW1 + dermalFacialWeldedNorm[i2 + 1] * bestW2;
    let nz = dermalFacialWeldedNorm[i0 + 2] * bestW0 + dermalFacialWeldedNorm[i1 + 2] * bestW1 + dermalFacialWeldedNorm[i2 + 2] * bestW2;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;
    if (nz < 0.22) {
      nz = 0.28;
      const nl2 = Math.hypot(nx, ny, nz) || 1;
      nx /= nl2;
      ny /= nl2;
      nz /= nl2;
    }
    out[0] = qz;
    out[1] = nx;
    out[2] = ny;
    out[3] = nz;
    if (out.length >= 6) {
      out[4] = qx;
      out[5] = qy;
    }
    return true;
  };
  const despillStrength = chromaActive ? THREE8.MathUtils.clamp(config.chromaSpillSuppression ?? 0.92, 0, 1) : 0;
  const skinKeyCol = semantics.skinChromaColor ?? [0.055, 0.66, 0.032];
  const refR = referenceHairPigment[0];
  const refG = referenceHairPigment[1];
  const refB = referenceHairPigment[2];
  const refLuma = Math.max(0.022, 0.34 * refR + 0.48 * refG + 0.18 * refB);
  const refNaturalBaselineG = Math.max(1e-4, 0.52 * refR + 0.48 * refB);
  const refMelaninGRatio = THREE8.MathUtils.clamp(
    refG / refNaturalBaselineG * 1.06,
    0.58,
    1.02
  );
  const seamDespillRadius = Math.max(0.032, faceUnit * 0.16);
  const rawActiveColors = new Float32Array(N * 3);
  const sampleColorConf = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const triIdx = activeSampleIndices[i];
    const s = samples[triIdx];
    const groupId = rawGroupList[i];
    const isDermalUnderlayer = dermalUnderlayerMask[triIdx] === 1;
    sampleGroupIds[i] = groupId;
    const origR = s.cr;
    const origG = s.cg;
    const origB = s.cb;
    rawActiveColors[i * 3] = origR;
    rawActiveColors[i * 3 + 1] = origG;
    rawActiveColors[i * 3 + 2] = origB;
    let cr = origR;
    let cg = origG;
    let cb = origB;
    let conf = 1;
    if (isDermalUnderlayer || groupId === 3 || groupId === 4 || chromaActive && s.greenScore > 0.1) {
      const darkness = THREE8.MathUtils.clamp(
        1 - s.greenScore / Math.max(0.18, skinGreenBaseline),
        0.15,
        1
      );
      const toneScale = isDermalUnderlayer ? 0.68 + 0.26 * darkness : groupId === 3 ? 0.62 + 0.45 * darkness : 0.72 + 0.35 * darkness;
      cr = refR * toneScale;
      cg = refG * toneScale;
      cb = refB * toneScale;
      conf = 0.92;
    } else if (despillStrength > 1e-3) {
      const spill = Math.max(s.greenSpill ?? 0, s.greenScore * 1.4);
      const dSeam = queryKeyedSeamDistance(s.px, s.py, s.pz);
      const seamProx = Number.isFinite(dSeam) && dSeam < seamDespillRadius ? 1 - dSeam / seamDespillRadius : 0;
      const uvBlend = THREE8.MathUtils.clamp(
        Math.max(spill * 0.92, seamProx * 0.65) * despillStrength,
        0,
        0.92
      );
      if (uvBlend > 0.01 && s.cleanCr !== void 0) {
        cr = cr * (1 - uvBlend) + s.cleanCr * uvBlend;
        cg = cg * (1 - uvBlend) + (s.cleanCg ?? cg) * uvBlend;
        cb = cb * (1 - uvBlend) + (s.cleanCb ?? cb) * uvBlend;
      }
      const targetMaxG = (0.52 * cr + 0.48 * cb) * refMelaninGRatio;
      if (cg > targetMaxG) {
        const denom = Math.max(0.045, skinKeyCol[1] - targetMaxG);
        const alphaRaw = THREE8.MathUtils.clamp(
          (cg - targetMaxG) / denom,
          0,
          0.86
        );
        const alpha = alphaRaw * despillStrength;
        const invOneMinusA = 1 / Math.max(0.14, 1 - alpha);
        const preWarmLuma = Math.max(
          0.012,
          0.62 * cr + 0.16 * Math.min(cg, targetMaxG) + 0.22 * cb
        );
        let unmixR = Math.max(3e-3, (cr - alpha * skinKeyCol[0]) * invOneMinusA);
        let unmixG = Math.max(2e-3, (cg - alpha * skinKeyCol[1]) * invOneMinusA);
        let unmixB = Math.max(2e-3, (cb - alpha * skinKeyCol[2]) * invOneMinusA);
        const capG = (0.52 * unmixR + 0.48 * unmixB) * refMelaninGRatio;
        if (unmixG > capG) {
          unmixG = unmixG * (1 - despillStrength) + capG * despillStrength;
        }
        const postWarmLuma = Math.max(
          8e-3,
          0.62 * unmixR + 0.16 * unmixG + 0.22 * unmixB
        );
        const energyRestore = THREE8.MathUtils.clamp(
          preWarmLuma / postWarmLuma,
          0.72,
          1.28
        );
        cr = unmixR * energyRestore;
        cg = unmixG * energyRestore;
        cb = unmixB * energyRestore;
      }
      const rawExpectedG = (0.52 * origR + 0.48 * origB) * refMelaninGRatio;
      const rawRelExcess = origG > rawExpectedG ? (origG - rawExpectedG) / Math.max(0.025, origG + 0.2 * origR) : 0;
      const contamination = THREE8.MathUtils.clamp(
        Math.max(spill * 1.15, rawRelExcess * 1.35, seamProx * 0.78),
        0,
        1
      );
      conf = THREE8.MathUtils.clamp(
        (1 - contamination) * (1 - contamination),
        0.03,
        1
      );
    }
    sampleCleanColors[i * 3] = cr;
    sampleCleanColors[i * 3 + 1] = cg;
    sampleCleanColors[i * 3 + 2] = cb;
    sampleColorConf[i] = conf;
    let rx = s.px;
    let ry = s.py;
    let rz = s.pz;
    let enx = s.pnx;
    let eny = s.pny;
    let enz = s.pnz;
    let fx = s.fgx;
    let fy = s.fgy;
    let fz = s.fgz;
    let lengthScale = 1;
    let spawnWeight = 1;
    if (groupId === 1) {
      const uLip = THREE8.MathUtils.clamp(
        (s.px - noseX) / (faceUnit * 0.42),
        -1,
        1
      );
      const hMust = THREE8.MathUtils.clamp(
        (s.py - mustacheMinY) / mustacheHeight,
        0,
        1
      );
      const archAngle = uLip * 0.72;
      let lipNx = Math.sin(archAngle);
      let lipNy = -0.08;
      let lipNz = Math.cos(archAngle);
      const lipNl = Math.hypot(lipNx, lipNy, lipNz) || 1;
      lipNx /= lipNl;
      lipNy /= lipNl;
      lipNz /= lipNl;
      const w0 = surface.triWeldedIndices[triIdx * 3] * 3;
      const w1 = surface.triWeldedIndices[triIdx * 3 + 1] * 3;
      const w2 = surface.triWeldedIndices[triIdx * 3 + 2] * 3;
      const dermCx = (dermalFacialWeldedPos[w0] + dermalFacialWeldedPos[w1] + dermalFacialWeldedPos[w2]) / 3;
      const dermCy = (dermalFacialWeldedPos[w0 + 1] + dermalFacialWeldedPos[w1 + 1] + dermalFacialWeldedPos[w2 + 1]) / 3;
      const dermCz = (dermalFacialWeldedPos[w0 + 2] + dermalFacialWeldedPos[w1 + 2] + dermalFacialWeldedPos[w2 + 2]) / 3;
      let dnx = dermalFacialWeldedNorm[w0] + dermalFacialWeldedNorm[w1] + dermalFacialWeldedNorm[w2];
      let dny = dermalFacialWeldedNorm[w0 + 1] + dermalFacialWeldedNorm[w1 + 1] + dermalFacialWeldedNorm[w2 + 1];
      let dnz = dermalFacialWeldedNorm[w0 + 2] + dermalFacialWeldedNorm[w1 + 2] + dermalFacialWeldedNorm[w2 + 2];
      const dnl = Math.hypot(dnx, dny, dnz);
      if (dnl > 1e-6) {
        dnx = dnx / dnl * 0.65 + lipNx * 0.35;
        dny = dny / dnl * 0.65 + lipNy * 0.35;
        dnz = dnz / dnl * 0.65 + lipNz * 0.35;
        const nl2 = Math.hypot(dnx, dny, dnz) || 1;
        lipNx = dnx / nl2;
        lipNy = dny / nl2;
        lipNz = dnz / nl2;
      }
      const mmScale = Math.max(1e-3, faceUnit / 76);
      const sculptOffset = Math.hypot(
        s.px - dermCx,
        s.py - dermCy,
        s.pz - dermCz
      );
      if (sculptOffset > 0.25 * mmScale) {
        const mustSeat = 0.4 * mmScale;
        rx = dermCx - lipNx * mustSeat;
        ry = dermCy - lipNy * mustSeat;
        rz = dermCz - lipNz * mustSeat;
      } else {
        const fallbackDepth = (1.2 + 2.2 * Math.sin(hMust * Math.PI)) * mmScale;
        rx = s.px - lipNx * fallbackDepth;
        ry = s.py - lipNy * fallbackDepth;
        rz = s.pz - lipNz * fallbackDepth;
      }
      const absU = Math.abs(uLip);
      const sweepLateral = uLip * (0.15 + 0.44 * smoothstep3(0.08, 0.88, absU));
      let anatFx = sweepLateral;
      let anatFy = -(0.96 - 0.16 * absU);
      let anatFz = 0.08 * (1 - absU * 1.1);
      const afl = Math.hypot(anatFx, anatFy, anatFz) || 1;
      anatFx /= afl;
      anatFy /= afl;
      anatFz /= afl;
      let uvx = s.ftx;
      let uvy = s.fty;
      let uvz = s.ftz;
      if (uvx * anatFx + uvy * anatFy + uvz * anatFz < 0) {
        uvx = -uvx;
        uvy = -uvy;
        uvz = -uvz;
      }
      if (uvy > -0.25) uvy = -0.25;
      fx = anatFx * 0.78 + uvx * 0.22;
      fy = anatFy * 0.78 + uvy * 0.22;
      fz = anatFz * 0.78 + uvz * 0.22;
      const fl = Math.hypot(fx, fy, fz) || 1;
      fx /= fl;
      fy /= fl;
      fz /= fl;
      enx = lipNx;
      eny = lipNy;
      enz = lipNz;
      const remainingToVermilion = THREE8.MathUtils.clamp(
        Math.max(4e-3, ry - mustacheMinY) * 1.04,
        5e-3,
        mustacheHeight * 1.05
      );
      lengthScale = remainingToVermilion / 0.215;
      if (s.ny < -0.36 && hMust < 0.35) {
        spawnWeight = 0.01;
      } else {
        spawnWeight = 1.6 + 0.85 * hMust;
      }
      cranialPolarityDirections[i * 3] = fx;
      cranialPolarityDirections[i * 3 + 1] = fy;
      cranialPolarityDirections[i * 3 + 2] = fz;
    } else if (groupId === 2) {
      const uJaw = THREE8.MathUtils.clamp(
        (s.px - noseX) / (faceUnit * 0.62),
        -1,
        1
      );
      const jawAxisZ = noseZ - faceUnit * 0.55;
      let jawNx = s.px - noseX;
      let jawNy = -0.2 * faceUnit;
      let jawNz = Math.max(0.08 * faceUnit, s.pz - jawAxisZ);
      const jnl = Math.hypot(jawNx, jawNy, jawNz) || 1;
      jawNx /= jnl;
      jawNy /= jnl;
      jawNz /= jnl;
      const w0 = surface.triWeldedIndices[triIdx * 3] * 3;
      const w1 = surface.triWeldedIndices[triIdx * 3 + 1] * 3;
      const w2 = surface.triWeldedIndices[triIdx * 3 + 2] * 3;
      const dermCx = (dermalFacialWeldedPos[w0] + dermalFacialWeldedPos[w1] + dermalFacialWeldedPos[w2]) / 3;
      const dermCy = (dermalFacialWeldedPos[w0 + 1] + dermalFacialWeldedPos[w1 + 1] + dermalFacialWeldedPos[w2 + 1]) / 3;
      const dermCz = (dermalFacialWeldedPos[w0 + 2] + dermalFacialWeldedPos[w1 + 2] + dermalFacialWeldedPos[w2 + 2]) / 3;
      const sculptOffset = Math.hypot(
        s.px - dermCx,
        s.py - dermCy,
        s.pz - dermCz
      );
      if (sculptOffset > 5e-4) {
        rx = dermCx - jawNx * 15e-4;
        ry = dermCy - jawNy * 15e-4;
        rz = dermCz - jawNz * 15e-4;
      } else {
        const dSeam = queryKeyedSeamDistance(s.px, s.py, s.pz);
        const seamFactor = Number.isFinite(dSeam) ? smoothstep3(0.01, 0.11, dSeam) : 1;
        const beardDepth = 4e-3 + 0.024 * seamFactor;
        rx = s.px - jawNx * beardDepth;
        ry = s.py - jawNy * beardDepth;
        rz = s.pz - jawNz * beardDepth;
      }
      let anatFx = -uJaw * 0.2;
      let anatFy = -0.93;
      let anatFz = 0.18 * (1 - Math.abs(uJaw) * 0.45);
      const afl = Math.hypot(anatFx, anatFy, anatFz) || 1;
      anatFx /= afl;
      anatFy /= afl;
      anatFz /= afl;
      let uvx = s.ftx;
      let uvy = s.fty;
      let uvz = s.ftz;
      if (uvx * anatFx + uvy * anatFy + uvz * anatFz < 0) {
        uvx = -uvx;
        uvy = -uvy;
        uvz = -uvz;
      }
      if (uvy > -0.2) uvy = -0.2;
      fx = anatFx * 0.6 + uvx * 0.4;
      fy = anatFy * 0.6 + uvy * 0.4;
      fz = anatFz * 0.6 + uvz * 0.4;
      const fl = Math.hypot(fx, fy, fz) || 1;
      fx /= fl;
      fy /= fl;
      fz /= fl;
      enx = jawNx;
      eny = jawNy;
      enz = jawNz;
      lengthScale = 0.72;
      spawnWeight = 1.15;
      cranialPolarityDirections[i * 3] = fx;
      cranialPolarityDirections[i * 3 + 1] = fy;
      cranialPolarityDirections[i * 3 + 2] = fz;
    } else if (groupId === 3) {
      const uJaw = THREE8.MathUtils.clamp(
        (s.px - noseX) / (faceUnit * 0.62),
        -1,
        1
      );
      const stubbleSeat = 14e-4;
      rx = s.px - s.pnx * stubbleSeat;
      ry = s.py - s.pny * stubbleSeat;
      rz = s.pz - s.pnz * stubbleSeat;
      let downX = -uJaw * 0.16;
      let downY = -0.88;
      let downZ = 0.24;
      const dl = Math.hypot(downX, downY, downZ) || 1;
      downX /= dl;
      downY /= dl;
      downZ /= dl;
      fx = s.pnx * 0.48 + downX * 0.52;
      fy = s.pny * 0.48 + downY * 0.52;
      fz = s.pnz * 0.48 + downZ * 0.52;
      const fl = Math.hypot(fx, fy, fz) || 1;
      fx /= fl;
      fy /= fl;
      fz /= fl;
      enx = s.pnx * 0.72 + fx * 0.28;
      eny = s.pny * 0.72 + fy * 0.28;
      enz = s.pnz * 0.72 + fz * 0.28;
      const el = Math.hypot(enx, eny, enz) || 1;
      enx /= el;
      eny /= el;
      enz /= el;
      lengthScale = 0.028;
      const streakIntensity = synthesizeCleanJawStubble ? 0.85 : THREE8.MathUtils.clamp(
        1 - s.greenScore / Math.max(0.15, skinGreenBaseline * 0.76),
        0.18,
        1
      );
      spawnWeight = 1.35 * streakIntensity;
      cranialPolarityDirections[i * 3] = fx;
      cranialPolarityDirections[i * 3 + 1] = fy;
      cranialPolarityDirections[i * 3 + 2] = fz;
    } else if (groupId === 4) {
      const sideSign = s.px >= noseX ? 1 : -1;
      const browU = THREE8.MathUtils.clamp(
        (Math.abs(s.px - noseX) - faceUnit * 0.095) / (faceUnit * 0.31),
        0,
        1
      );
      const browSeat = 14e-4;
      rx = s.px - s.pnx * browSeat;
      ry = s.py - s.pny * browSeat;
      rz = s.pz - s.pnz * browSeat;
      const verticalAngle = THREE8.MathUtils.lerp(0.62, -0.34, browU);
      let browFx = sideSign * Math.cos(verticalAngle);
      let browFy = Math.sin(verticalAngle);
      let browFz = 0.14 * (1 - browU);
      const fDotN = browFx * s.pnx + browFy * s.pny + browFz * s.pnz;
      browFx = browFx - fDotN * s.pnx * 0.75;
      browFy = browFy - fDotN * s.pny * 0.75;
      browFz = browFz - fDotN * s.pnz * 0.75;
      const bfl = Math.hypot(browFx, browFy, browFz) || 1;
      fx = browFx / bfl;
      fy = browFy / bfl;
      fz = browFz / bfl;
      enx = s.pnx * 0.45 + fx * 0.55;
      eny = s.pny * 0.45 + fy * 0.55;
      enz = s.pnz * 0.45 + fz * 0.55;
      const el = Math.hypot(enx, eny, enz) || 1;
      enx /= el;
      eny /= el;
      enz /= el;
      lengthScale = 0.046 * (1.05 - 0.22 * browU);
      spawnWeight = 1.9;
      cranialPolarityDirections[i * 3] = fx;
      cranialPolarityDirections[i * 3 + 1] = fy;
      cranialPolarityDirections[i * 3 + 2] = fz;
    } else {
      const sideProf = s.px >= noseX ? rightEarProfile : leftEarProfile;
      evaluateCranialPolarityAt(
        s.px,
        s.py,
        s.pz,
        s.pnx,
        s.pny,
        s.pnz,
        semantics,
        cranialPolarityDirections,
        i * 3,
        sideProf && sideProf.valid ? sideProf.peakTopY : void 0
      );
      const pcx = cranialPolarityDirections[i * 3];
      const pcy = cranialPolarityDirections[i * 3 + 1];
      const pcz = cranialPolarityDirections[i * 3 + 2];
      if (isDermalUnderlayer) {
        const dermalBulbDepth = 2e-3;
        rx = s.px - s.pnx * dermalBulbDepth;
        ry = s.py - s.pny * dermalBulbDepth;
        rz = s.pz - s.pnz * dermalBulbDepth;
        enx = s.pnx * 0.31 + pcx * 0.69;
        eny = s.pny * 0.31 + pcy * 0.69;
        enz = s.pnz * 0.31 + pcz * 0.69;
        const enl = Math.hypot(enx, eny, enz) || 1;
        enx /= enl;
        eny /= enl;
        enz /= enl;
        fx = pcx;
        fy = pcy;
        fz = pcz;
        lengthScale = resolvedHairstyle === "longFemale" ? 0.62 : 0.34;
        spawnWeight = 1.55 * templeFill;
      } else {
        const dSeam = queryKeyedSeamDistance(s.px, s.py, s.pz);
        const seamFactor = Number.isFinite(dSeam) ? smoothstep3(0.014, 0.145, dSeam) : 1;
        const isAnteriorFreeTendril = resolvedHairstyle === "longFemale" && s.pz > noseZ - faceUnit * 0.42 && s.py < foreheadHairlineY - faceUnit * 0.08;
        const isDrapedLowerLock = detachedHairMask[triIdx] === 1 || s.py < chinY || isAnteriorFreeTendril;
        if (detachedHairMask[triIdx] === 1) {
          const localChord = probeLocalHairThickness(
            s.px,
            s.py,
            s.pz,
            -s.pnx,
            -s.pny,
            -s.pnz,
            0.13
          );
          const lockSpineDepth = THREE8.MathUtils.clamp(
            localChord * 0.48,
            45e-4,
            0.055
          );
          rx = s.px - s.pnx * lockSpineDepth;
          ry = s.py - s.pny * lockSpineDepth;
          rz = s.pz - s.pnz * lockSpineDepth;
        } else if (isDrapedLowerLock) {
          const lockSpineDepth = 8e-3 + 0.015 * seamFactor;
          rx = s.px - s.pnx * lockSpineDepth;
          ry = s.py - s.pny * lockSpineDepth;
          rz = s.pz - s.pnz * lockSpineDepth;
        } else {
          const dx = s.px - cranCx;
          const dy = s.py - cranCy;
          const dz = s.pz - cranCz;
          const q = Math.hypot(dx / cranRx, dy / cranRy, dz / cranRz) || 1;
          if (q > 1) {
            const coreX = cranCx + dx / q;
            const coreY = cranCy + dy / q;
            const coreZ = cranCz + dz / q;
            const dCore = Math.hypot(
              s.px - coreX,
              s.py - coreY,
              s.pz - coreZ
            );
            const maxDepth = resolvedHairstyle === "longFemale" ? 0.095 : 0.135;
            const clampedDepth = Math.min(maxDepth, dCore);
            const dirCoreX = (coreX - s.px) / (dCore || 1);
            const dirCoreY = (coreY - s.py) / (dCore || 1);
            const dirCoreZ = (coreZ - s.pz) / (dCore || 1);
            let inX = dirCoreX * 0.72 - s.pnx * 0.28;
            let inY = dirCoreY * 0.72 - s.pny * 0.28;
            let inZ = dirCoreZ * 0.72 - s.pnz * 0.28;
            const inLen = Math.hypot(inX, inY, inZ) || 1;
            inX /= inLen;
            inY /= inLen;
            inZ /= inLen;
            const finalDepth = 35e-4 + clampedDepth * seamFactor;
            rx = s.px + inX * finalDepth;
            ry = s.py + inY * finalDepth;
            rz = s.pz + inZ * finalDepth;
          } else {
            const shallowDepth = 4e-3 + 75e-4 * seamFactor;
            rx = s.px - s.pnx * shallowDepth;
            ry = s.py - s.pny * shallowDepth;
            rz = s.pz - s.pnz * shallowDepth;
          }
        }
        const ex = s.px - rx;
        const ey = s.py - ry;
        const ez = s.pz - rz;
        const eDist = Math.hypot(ex, ey, ez);
        if (eDist > 1e-5) {
          enx = ex / eDist;
          eny = ey / eDist;
          enz = ez / eDist;
        }
        let rfx = s.fgx;
        let rfy = s.fgy;
        let rfz = s.fgz;
        if (rfx * pcx + rfy * pcy + rfz * pcz < 0) {
          rfx = -rfx;
          rfy = -rfy;
          rfz = -rfz;
        }
        let uvx = s.ftx;
        let uvy = s.fty;
        let uvz = s.ftz;
        if (uvx * pcx + uvy * pcy + uvz * pcz < 0) {
          uvx = -uvx;
          uvy = -uvy;
          uvz = -uvz;
        }
        const sideSign = s.px >= noseX ? 1 : -1;
        const absDx = Math.abs(s.px - noseX);
        const hasSideEar = sideSign >= 0 ? semantics.hasExposedRightEar ?? true : semantics.hasExposedLeftEar ?? true;
        const earTuckZoneAlpha = hasSideEar && !isDrapedLowerLock ? smoothstep3(cranRx * 0.44, cranRx * 0.68, absDx) * smoothstep3(earCy - faceUnit * 0.1, earCy + faceUnit * 0.05, s.py) * (1 - smoothstep3(
          foreheadHairlineY + faceUnit * 0.02,
          foreheadHairlineY + faceUnit * 0.2,
          s.py
        )) * (1 - smoothstep3(
          noseZ - faceUnit * 0.48,
          noseZ - faceUnit * 0.34,
          s.pz
        )) * smoothstep3(earCz - earRz * 2, earCz - earRz * 0.45, s.pz) : 0;
        let polarityBlend;
        if (semantics.isCustomRootPoints && semantics.hairRootPoints.length > 0) {
          polarityBlend = 0.78;
          const roots = semantics.hairRootPoints;
          let minDist = Infinity;
          let nearRx = roots[0][0];
          let nearRy = roots[0][1];
          let nearRz = roots[0][2];
          for (let k = 0; k < roots.length; k++) {
            const rpt = roots[k];
            const d = Math.hypot(
              s.px - rpt[0],
              s.py - rpt[1],
              s.pz - rpt[2]
            );
            if (d < minDist) {
              minDist = d;
              nearRx = rpt[0];
              nearRy = rpt[1];
              nearRz = rpt[2];
            }
          }
          const rootBias = (1 - smoothstep3(0.02, 0.22, minDist)) * 0.45;
          if (rootBias > 5e-3) {
            rx = rx * (1 - rootBias) + nearRx * rootBias;
            ry = ry * (1 - rootBias) + nearRy * rootBias;
            rz = rz * (1 - rootBias) + nearRz * rootBias;
          }
        } else if (resolvedHairstyle === "shortMedium") {
          const baseShortPol = 0.18 + 0.48 * earTuckZoneAlpha * templeFill;
          let frontalAntiBangs = 0;
          if (s.pz > cranCz + cranRz * 0.3 && s.py < foreheadHairlineY + faceUnit * 0.08 && absDx < cranRx * 0.68 && rfy < -0.06 && rfz > 0.1) {
            const frontRim = smoothstep3(cranCz + cranRz * 0.3, cranCz + cranRz * 0.72, s.pz) * (1 - smoothstep3(
              foreheadHairlineY - faceUnit * 0.02,
              foreheadHairlineY + faceUnit * 0.08,
              s.py
            )) * (1 - smoothstep3(cranRx * 0.48, cranRx * 0.68, absDx));
            const droopSeverity = smoothstep3(0.06, 0.38, -rfy * 0.6 + rfz * 0.5);
            frontalAntiBangs = frontRim * droopSeverity * 0.62;
          }
          polarityBlend = Math.min(0.84, baseShortPol + frontalAntiBangs);
        } else {
          const basePol = isDrapedLowerLock ? 0.06 : 0.18;
          polarityBlend = Math.min(
            0.86,
            basePol + 0.66 * earTuckZoneAlpha * templeFill
          );
        }
        const uvStreakAssist = earTuckZoneAlpha * 0.34 * templeFill;
        const surfX = rfx * (1 - uvStreakAssist) + uvx * uvStreakAssist;
        const surfY = rfy * (1 - uvStreakAssist) + uvy * uvStreakAssist;
        const surfZ = rfz * (1 - uvStreakAssist) + uvz * uvStreakAssist;
        let combX = pcx * polarityBlend + surfX * (1 - polarityBlend);
        let combY = pcy * polarityBlend + surfY * (1 - polarityBlend);
        let combZ = pcz * polarityBlend + surfZ * (1 - polarityBlend);
        const cDotN = combX * s.pnx + combY * s.pny + combZ * s.pnz;
        combX -= cDotN * s.pnx;
        combY -= cDotN * s.pny;
        combZ -= cDotN * s.pnz;
        const cLen = Math.hypot(combX, combY, combZ);
        if (cLen > 1e-5) {
          fx = combX / cLen;
          fy = combY / cLen;
          fz = combZ / cLen;
        } else {
          fx = pcx;
          fy = pcy;
          fz = pcz;
        }
        lengthScale = 1;
        spawnWeight = 1;
      }
    }
    const depth = Math.hypot(s.px - rx, s.py - ry, s.pz - rz);
    inferredRootPositions[i * 3] = rx;
    inferredRootPositions[i * 3 + 1] = ry;
    inferredRootPositions[i * 3 + 2] = rz;
    inferredRootNormals[i * 3] = enx;
    inferredRootNormals[i * 3 + 1] = eny;
    inferredRootNormals[i * 3 + 2] = enz;
    inferredRootDepths[i] = depth;
    sampleLengthScales[i] = lengthScale;
    sampleFlowDirections[i * 3] = fx;
    sampleFlowDirections[i * 3 + 1] = fy;
    sampleFlowDirections[i * 3 + 2] = fz;
    runningArea += s.area * spawnWeight;
    cumulativeArea[i] = runningArea;
  }
  const WN = weldedPositions.length / 3;
  if (WN > 0 && N > 0) {
    const vCounts = new Uint32Array(WN);
    for (let i = 0; i < N; i++) {
      if (sampleGroupIds[i] !== 0) continue;
      const t = activeSampleIndices[i];
      if (samples[t].py < chinY) continue;
      vCounts[triWeldedIndices[t * 3]]++;
      vCounts[triWeldedIndices[t * 3 + 1]]++;
      vCounts[triWeldedIndices[t * 3 + 2]]++;
    }
    const vOffsets = new Uint32Array(WN + 1);
    for (let w = 0; w < WN; w++) vOffsets[w + 1] = vOffsets[w] + vCounts[w];
    if (vOffsets[WN] > 0) {
      const vActivePos = new Uint32Array(vOffsets[WN]);
      vCounts.fill(0);
      for (let i = 0; i < N; i++) {
        if (sampleGroupIds[i] !== 0) continue;
        const t = activeSampleIndices[i];
        if (samples[t].py < chinY) continue;
        for (let k = 0; k < 3; k++) {
          const w = triWeldedIndices[t * 3 + k];
          vActivePos[vOffsets[w] + vCounts[w]++] = i;
        }
      }
      const smoothPasses = 2;
      const scratchFlow = new Float32Array(N * 3);
      for (let pass = 0; pass < smoothPasses; pass++) {
        scratchFlow.set(sampleFlowDirections);
        for (let i = 0; i < N; i++) {
          if (sampleGroupIds[i] !== 0) continue;
          const t = activeSampleIndices[i];
          const s = samples[t];
          if (s.py < chinY) continue;
          const pcx = cranialPolarityDirections[i * 3];
          const pcy = cranialPolarityDirections[i * 3 + 1];
          const pcz = cranialPolarityDirections[i * 3 + 2];
          let sx = sampleFlowDirections[i * 3] * 2;
          let sy = sampleFlowDirections[i * 3 + 1] * 2;
          let sz = sampleFlowDirections[i * 3 + 2] * 2;
          for (let k = 0; k < 3; k++) {
            const w = triWeldedIndices[t * 3 + k];
            for (let ptr = vOffsets[w]; ptr < vOffsets[w + 1]; ptr++) {
              const nb = vActivePos[ptr];
              if (nb === i) continue;
              const snb = samples[activeSampleIndices[nb]];
              const nDot = s.pnx * snb.pnx + s.pny * snb.pny + s.pnz * snb.pnz;
              if (nDot < 0.42) continue;
              const npcDot = pcx * cranialPolarityDirections[nb * 3] + pcy * cranialPolarityDirections[nb * 3 + 1] + pcz * cranialPolarityDirections[nb * 3 + 2];
              if (npcDot < 0.15) continue;
              const wNb = npcDot * nDot;
              sx += sampleFlowDirections[nb * 3] * wNb;
              sy += sampleFlowDirections[nb * 3 + 1] * wNb;
              sz += sampleFlowDirections[nb * 3 + 2] * wNb;
            }
          }
          const sdn = sx * s.pnx + sy * s.pny + sz * s.pnz;
          sx -= sdn * s.pnx;
          sy -= sdn * s.pny;
          sz -= sdn * s.pnz;
          const sl = Math.hypot(sx, sy, sz);
          if (sl > 1e-5) {
            let nfx = sx / sl;
            let nfy = sy / sl;
            let nfz = sz / sl;
            if (nfx * pcx + nfy * pcy + nfz * pcz < 0) {
              nfx = -nfx;
              nfy = -nfy;
              nfz = -nfz;
            }
            scratchFlow[i * 3] = nfx;
            scratchFlow[i * 3 + 1] = nfy;
            scratchFlow[i * 3 + 2] = nfz;
          }
        }
        sampleFlowDirections.set(scratchFlow);
      }
    }
  }
  if (despillStrength > 1e-3 && N > 0) {
    const WN_COL = surface.weldedPositions.length / 3;
    const vCounts = new Uint32Array(WN_COL);
    for (let i = 0; i < N; i++) {
      const t = activeSampleIndices[i];
      vCounts[surface.triWeldedIndices[t * 3]]++;
      vCounts[surface.triWeldedIndices[t * 3 + 1]]++;
      vCounts[surface.triWeldedIndices[t * 3 + 2]]++;
    }
    const vOffsets = new Uint32Array(WN_COL + 1);
    for (let w = 0; w < WN_COL; w++) {
      vOffsets[w + 1] = vOffsets[w] + vCounts[w];
    }
    const vActiveList = new Uint32Array(vOffsets[WN_COL]);
    vCounts.fill(0);
    for (let i = 0; i < N; i++) {
      const t = activeSampleIndices[i];
      for (let k = 0; k < 3; k++) {
        const w = surface.triWeldedIndices[t * 3 + k];
        vActiveList[vOffsets[w] + vCounts[w]++] = i;
      }
    }
    const baseLuma = new Float32Array(N);
    let chromCur = new Float32Array(N * 3);
    let chromNext = new Float32Array(N * 3);
    let confCur = new Float32Array(sampleColorConf);
    let confNext = new Float32Array(N);
    const refChromaR = refR / refLuma;
    const refChromaG = refG / refLuma;
    const refChromaB = refB / refLuma;
    for (let i = 0; i < N; i++) {
      const r = sampleCleanColors[i * 3];
      const g = sampleCleanColors[i * 3 + 1];
      const b = sampleCleanColors[i * 3 + 2];
      let L = Math.max(8e-3, 0.34 * r + 0.48 * g + 0.18 * b);
      if (confCur[i] < 0.35) {
        const clampedL = THREE8.MathUtils.clamp(L, refLuma * 0.42, refLuma * 1.42);
        L = L * confCur[i] + clampedL * (1 - confCur[i]);
      }
      baseLuma[i] = L;
      chromCur[i * 3] = r / L;
      chromCur[i * 3 + 1] = g / L;
      chromCur[i * 3 + 2] = b / L;
    }
    for (let pass = 0; pass < 5; pass++) {
      for (let i = 0; i < N; i++) {
        const cSelf = confCur[i];
        const gid = sampleGroupIds[i];
        if (cSelf >= 0.88 || gid === 3 || gid === 4) {
          chromNext[i * 3] = chromCur[i * 3];
          chromNext[i * 3 + 1] = chromCur[i * 3 + 1];
          chromNext[i * 3 + 2] = chromCur[i * 3 + 2];
          confNext[i] = cSelf;
          continue;
        }
        const selfW = cSelf * 1.6 + 0.02;
        let sr = chromCur[i * 3] * selfW;
        let sg = chromCur[i * 3 + 1] * selfW;
        let sb = chromCur[i * 3 + 2] * selfW;
        let sw = selfW;
        let maxNbConf = cSelf;
        const t = activeSampleIndices[i];
        for (let k = 0; k < 3; k++) {
          const w = surface.triWeldedIndices[t * 3 + k];
          const start = vOffsets[w];
          const end = vOffsets[w + 1];
          for (let p = start; p < end; p++) {
            const nb = vActiveList[p];
            if (nb === i || sampleGroupIds[nb] !== gid) continue;
            const cNb = confCur[nb];
            const nw = cNb * cNb + 0.015;
            sr += chromCur[nb * 3] * nw;
            sg += chromCur[nb * 3 + 1] * nw;
            sb += chromCur[nb * 3 + 2] * nw;
            sw += nw;
            if (cNb > maxNbConf) maxNbConf = cNb;
          }
        }
        chromNext[i * 3] = sr / sw;
        chromNext[i * 3 + 1] = sg / sw;
        chromNext[i * 3 + 2] = sb / sw;
        confNext[i] = Math.min(0.95, cSelf * 0.35 + maxNbConf * 0.65);
      }
      const tmpC = chromCur;
      chromCur = chromNext;
      chromNext = tmpC;
      const tmpConf = confCur;
      confCur = confNext;
      confNext = tmpConf;
    }
    for (let i = 0; i < N; i++) {
      const gid = sampleGroupIds[i];
      if (gid === 3 || gid === 4) continue;
      let chrR = chromCur[i * 3];
      let chrG = chromCur[i * 3 + 1];
      let chrB = chromCur[i * 3 + 2];
      const residFallback = THREE8.MathUtils.clamp(1 - confCur[i] * 1.25, 0, 0.85) * despillStrength;
      if (residFallback > 0.01) {
        chrR = chrR * (1 - residFallback) + refChromaR * residFallback;
        chrG = chrG * (1 - residFallback) + refChromaG * residFallback;
        chrB = chrB * (1 - residFallback) + refChromaB * residFallback;
      }
      const maxChrG = (0.52 * chrR + 0.48 * chrB) * refMelaninGRatio;
      if (chrG > maxChrG) {
        chrG = chrG * (1 - despillStrength) + maxChrG * despillStrength;
      }
      const normL = Math.max(1e-4, 0.34 * chrR + 0.48 * chrG + 0.18 * chrB);
      const scale = baseLuma[i] / normL;
      const cleanR = chrR * scale;
      const cleanG = chrG * scale;
      const cleanB = chrB * scale;
      const rawR = rawActiveColors[i * 3];
      const rawG = rawActiveColors[i * 3 + 1];
      const rawB = rawActiveColors[i * 3 + 2];
      const applyMix = sampleColorConf[i] < 0.96 ? despillStrength : despillStrength * 0.5;
      sampleCleanColors[i * 3] = rawR * (1 - applyMix) + cleanR * applyMix;
      sampleCleanColors[i * 3 + 1] = rawG * (1 - applyMix) + cleanG * applyMix;
      sampleCleanColors[i * 3 + 2] = rawB * (1 - applyMix) + cleanB * applyMix;
    }
  }
  const scalpOnlyMask = new Uint8Array(totalTriangles);
  for (let t = 0; t < totalTriangles; t++) {
    if (triangleZoneIds[t] === 0 && dermalUnderlayerMask[t] === 0) {
      scalpOnlyMask[t] = 1;
    }
  }
  const macroLocks = extractMacroLocks(
    surface,
    semantics,
    activeSampleIndices,
    sampleGroupIds,
    inferredRootPositions,
    sampleCleanColors,
    sampleFlowDirections,
    scalpOnlyMask,
    cranialPolarityDirections,
    dermalUnderlayerMask,
    templeFill,
    cuffAnchors,
    detachedHairMask,
    isEmptyExteriorAirBetween
  );
  const skinTriIndices = [];
  for (let t = 0; t < totalTriangles; t++) {
    const zId = triangleZoneIds[t];
    if (zId === -1 || zId === 3 || zId === 4) {
      skinTriIndices.push(t);
    }
  }
  const skinTriArr = new Uint32Array(skinTriIndices);
  const skinCount = skinTriArr.length;
  const skinCellSize = 0.042;
  const SKIN_BUCKETS = 8192;
  const SKIN_MASK = SKIN_BUCKETS - 1;
  const hashSkinCell = (ix, iy, iz) => (Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791)) & SKIN_MASK;
  const skinCellHead = new Int32Array(SKIN_BUCKETS).fill(-1);
  const skinCellNext = new Int32Array(skinCount).fill(-1);
  for (let si = 0; si < skinCount; si++) {
    const s = samples[skinTriArr[si]];
    const h = hashSkinCell(
      Math.floor(s.px / skinCellSize),
      Math.floor(s.py / skinCellSize),
      Math.floor(s.pz / skinCellSize)
    );
    skinCellNext[si] = skinCellHead[h];
    skinCellHead[h] = si;
  }
  const projectOutsideMannequinSkin = (x, y, z, clearance, outPt, isAboveEarRoot = false) => {
    let px = x;
    let py = y;
    let pz = z;
    let adjusted = false;
    const sideSign = px >= noseX ? 1 : -1;
    const hasSideEar = sideSign >= 0 ? semantics.hasExposedRightEar ?? true : semantics.hasExposedLeftEar ?? true;
    if (hasSideEar) {
      const prof = sideSign >= 0 ? rightEarProfile : leftEarProfile;
      const absDx = Math.abs(px - noseX);
      if (prof && prof.valid) {
        const rearLimit = prof.rearZ - clearance - 3e-3;
        const frontLimit = prof.frontZ + clearance + 3e-3;
        if (pz >= rearLimit && pz <= frontLimit) {
          const bf = THREE8.MathUtils.clamp(
            (pz - prof.zMin) * prof.invZSpan * prof.bins - 0.5,
            0,
            prof.bins - 1
          );
          const b0 = Math.floor(bf);
          const b1 = Math.min(prof.bins - 1, b0 + 1);
          const tB = bf - b0;
          const invB = 1 - tB;
          const pTopY = prof.topY[b0] * invB + prof.topY[b1] * tB;
          const pBotY = prof.botY[b0] * invB + prof.botY[b1] * tB;
          const pMaxX = prof.maxX[b0] * invB + prof.maxX[b1] * tB;
          const pSulcusX = prof.sulcusX[b0] * invB + prof.sulcusX[b1] * tB;
          const inRetroGrooveZ = pz < earCz + earRz * 0.36;
          const isTuckedInRetroGroove = inRetroGrooveZ && absDx <= pSulcusX;
          if (!isTuckedInRetroGroove && absDx > pSulcusX && absDx <= pMaxX + clearance + 0.012) {
            const reqTopY = pTopY + clearance + 24e-4;
            const reqBotY = pBotY - clearance - 2e-3;
            if (py < reqTopY && py > reqBotY) {
              const lateralGate = 1 - smoothstep3(
                pMaxX + clearance,
                pMaxX + clearance + 0.012,
                absDx
              );
              if (lateralGate > 5e-3) {
                const dUp = reqTopY - py;
                const dBack = pz - rearLimit;
                const dFront = frontLimit - pz;
                const dTuckMedial = absDx - (pSulcusX - 6e-4);
                if (inRetroGrooveZ && dTuckMedial <= 0.012 && dTuckMedial < dUp * 0.65) {
                  px = noseX + sideSign * (absDx - dTuckMedial * lateralGate);
                  adjusted = true;
                } else if (pz > earCz + earRz * 0.24 && dFront < dUp * 0.95 && dFront <= 0.022) {
                  pz += dFront * lateralGate;
                  adjusted = true;
                } else if ((isAboveEarRoot || py >= earCy - earRy * 0.24) && !(pz < earCz - earRz * 0.24 && dBack < dUp * 1.18)) {
                  const medialRamp = inRetroGrooveZ ? smoothstep3(pSulcusX, pSulcusX + 7e-3, absDx) : 1;
                  const g = lateralGate * medialRamp;
                  py += dUp * g;
                  pz -= Math.min(45e-4, dUp * 0.24) * g;
                  adjusted = true;
                } else {
                  pz -= dBack * lateralGate;
                  if (absDx > pSulcusX + 6e-3) {
                    const tuckIn = Math.min(9e-3, (absDx - (pSulcusX + 4e-3)) * 0.4) * lateralGate;
                    px = noseX + sideSign * (absDx - tuckIn);
                  }
                  adjusted = true;
                }
              }
            }
          }
        }
      } else {
        const rxE = earRx * 1.15 + clearance;
        const ryE = earRy * 1.08 + clearance;
        const rzE = earRz * 1.06 + clearance;
        const eqx = (absDx - earCx) / rxE;
        const eqy = (py - earCy) / ryE;
        const eqz = (pz - earCz) / rzE;
        const isInGroove = pz < earCz + earRz * 0.35 && eqx < -0.42;
        const qEar = Math.hypot(Math.max(0, eqx), eqy, eqz);
        if (!isInGroove && eqx > -0.45 && qEar < 1) {
          let dyDir = eqy;
          let dzDir = eqz;
          if (isAboveEarRoot || dyDir >= -0.22) {
            if (dzDir > -0.18) {
              dyDir = Math.max(0.52, dyDir);
              dzDir -= 0.38;
            } else {
              dzDir = Math.min(-0.52, dzDir);
            }
          } else if (Math.hypot(dyDir, dzDir) < 0.15) {
            dzDir = -0.88;
            dyDir = 0.45;
          }
          const yzLen = Math.hypot(dyDir, dzDir) || 1;
          const push = 1.03 / yzLen;
          py = earCy + dyDir * push * ryE;
          pz = earCz + dzDir * push * rzE;
          adjusted = true;
        }
      }
    }
    if (skinCount > 0) {
      const gx = Math.floor(px / skinCellSize);
      const gy = Math.floor(py / skinCellSize);
      const gz = Math.floor(pz / skinCellSize);
      let bestSi = -1;
      let bestD2 = 0.038 * 0.038;
      let bestQx = 0;
      let bestQy = 0;
      let bestQz = 0;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            let si = skinCellHead[hashSkinCell(gx + dx, gy + dy, gz + dz)];
            while (si !== -1) {
              const s = samples[skinTriArr[si]];
              const abx = s.bx - s.ax, aby = s.by - s.ay, abz = s.bz - s.az;
              const acx = s.cx - s.ax, acy = s.cy - s.ay, acz = s.cz - s.az;
              const apx = px - s.ax, apy = py - s.ay, apz = pz - s.az;
              const d1 = abx * apx + aby * apy + abz * apz;
              const d2 = acx * apx + acy * apy + acz * apz;
              let qx, qy, qz;
              if (d1 <= 0 && d2 <= 0) {
                qx = s.ax;
                qy = s.ay;
                qz = s.az;
              } else {
                const bpx = px - s.bx, bpy = py - s.by, bpz = pz - s.bz;
                const d3 = abx * bpx + aby * bpy + abz * bpz;
                const d4 = acx * bpx + acy * bpy + acz * bpz;
                if (d3 >= 0 && d4 <= d3) {
                  qx = s.bx;
                  qy = s.by;
                  qz = s.bz;
                } else {
                  const vc = d1 * d4 - d3 * d2;
                  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
                    const v = d1 / (d1 - d3 || 1);
                    qx = s.ax + v * abx;
                    qy = s.ay + v * aby;
                    qz = s.az + v * abz;
                  } else {
                    const cpx = px - s.cx, cpy = py - s.cy, cpz = pz - s.cz;
                    const d5 = abx * cpx + aby * cpy + abz * cpz;
                    const d6 = acx * cpx + acy * cpy + acz * cpz;
                    if (d6 >= 0 && d5 <= d6) {
                      qx = s.cx;
                      qy = s.cy;
                      qz = s.cz;
                    } else {
                      const vb = d5 * d2 - d1 * d6;
                      if (vb <= 0 && d2 >= 0 && d6 <= 0) {
                        const w = d2 / (d2 - d6 || 1);
                        qx = s.ax + w * acx;
                        qy = s.ay + w * acy;
                        qz = s.az + w * acz;
                      } else {
                        const va = d3 * d6 - d5 * d4;
                        if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
                          const w = (d4 - d3) / (d4 - d3 + (d5 - d6) || 1);
                          qx = s.bx + w * (s.cx - s.bx);
                          qy = s.by + w * (s.cy - s.by);
                          qz = s.bz + w * (s.cz - s.bz);
                        } else {
                          const denom = 1 / (va + vb + vc || 1);
                          const v = vb * denom;
                          const w = vc * denom;
                          qx = s.ax + abx * v + acx * w;
                          qy = s.ay + aby * v + acy * w;
                          qz = s.az + abz * v + acz * w;
                        }
                      }
                    }
                  }
                }
              }
              const rdx = px - qx;
              const rdy = py - qy;
              const rdz = pz - qz;
              const dist2 = rdx * rdx + rdy * rdy + rdz * rdz;
              if (dist2 < bestD2) {
                bestD2 = dist2;
                bestSi = si;
                bestQx = qx;
                bestQy = qy;
                bestQz = qz;
              }
              si = skinCellNext[si];
            }
          }
        }
      }
      if (bestSi !== -1) {
        const sSkin = samples[skinTriArr[bestSi]];
        const rdx = px - bestQx;
        const rdy = py - bestQy;
        const rdz = pz - bestQz;
        const signed = rdx * sSkin.pnx + rdy * sSkin.pny + rdz * sSkin.pnz;
        const tangSq = Math.max(0, bestD2 - signed * signed);
        const maxTang = py < browY ? 0.022 : 48e-4;
        if (tangSq <= maxTang * maxTang && signed < clearance && signed > -0.038) {
          const edgeFade = 1 - Math.sqrt(tangSq) / maxTang;
          const minPushFactor = py < browY ? 0.85 : 0.35;
          const push = (clearance - signed) * Math.min(1, minPushFactor + (1 - minPushFactor + 0.2) * edgeFade);
          px += sSkin.pnx * push;
          py += sSkin.pny * push;
          pz += sSkin.pnz * push;
          adjusted = true;
        }
      }
    }
    outPt[0] = px;
    outPt[1] = py;
    outPt[2] = pz;
    return adjusted;
  };
  const cellSize = 0.055;
  const spatialGrid = /* @__PURE__ */ new Map();
  const stride = Math.max(1, Math.floor(N / 16e3));
  for (let i = 0; i < N; i += stride) {
    const s = samples[activeSampleIndices[i]];
    const key = hashCell(
      Math.floor(s.px / cellSize),
      Math.floor(s.py / cellSize),
      Math.floor(s.pz / cellSize)
    );
    let bucket = spatialGrid.get(key);
    if (!bucket) {
      bucket = [];
      spatialGrid.set(key, bucket);
    }
    if (bucket.length < 28 || sampleGroupIds[i] !== 0) {
      bucket.push(i);
    }
  }
  if (stride > 1) {
    for (let i = 0; i < N; i++) {
      if (sampleGroupIds[i] === 0 || i % stride === 0) continue;
      const s = samples[activeSampleIndices[i]];
      const key = hashCell(
        Math.floor(s.px / cellSize),
        Math.floor(s.py / cellSize),
        Math.floor(s.pz / cellSize)
      );
      let bucket = spatialGrid.get(key);
      if (!bucket) {
        bucket = [];
        spatialGrid.set(key, bucket);
      }
      if (bucket.length < 36) bucket.push(i);
    }
  }
  const queryNearestSurface = (x, y, z, out, preferredGroupId) => {
    const cx = Math.floor(x / cellSize);
    const cy = Math.floor(y / cellSize);
    const cz = Math.floor(z / cellSize);
    let bestActivePos = -1;
    let bestDistSq = Infinity;
    const filterGroup = preferredGroupId !== void 0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const bucket = spatialGrid.get(hashCell(cx + dx, cy + dy, cz + dz));
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            const aPos = bucket[i];
            if (filterGroup && sampleGroupIds[aPos] !== preferredGroupId) {
              continue;
            }
            const s = samples[activeSampleIndices[aPos]];
            const ddx = x - s.px;
            const ddy = y - s.py;
            const ddz = z - s.pz;
            const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
            if (d2 < bestDistSq) {
              bestDistSq = d2;
              bestActivePos = aPos;
            }
          }
        }
      }
    }
    if (bestActivePos === -1) {
      for (let dz = -2; dz <= 2; dz += 2) {
        for (let dy = -2; dy <= 2; dy += 2) {
          for (let dx = -2; dx <= 2; dx += 2) {
            const bucket = spatialGrid.get(hashCell(cx + dx, cy + dy, cz + dz));
            if (!bucket) continue;
            for (let i = 0; i < bucket.length; i++) {
              const aPos = bucket[i];
              if (filterGroup && sampleGroupIds[aPos] !== preferredGroupId) {
                continue;
              }
              const s = samples[activeSampleIndices[aPos]];
              const ddx = x - s.px;
              const ddy = y - s.py;
              const ddz = z - s.pz;
              const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
              if (d2 < bestDistSq) {
                bestDistSq = d2;
                bestActivePos = aPos;
              }
            }
          }
        }
      }
    }
    if (bestActivePos === -1) return false;
    const hitTriIdx = activeSampleIndices[bestActivePos];
    const hit = samples[hitTriIdx];
    const sfx = sampleFlowDirections[bestActivePos * 3];
    const sfy = sampleFlowDirections[bestActivePos * 3 + 1];
    const sfz = sampleFlowDirections[bestActivePos * 3 + 2];
    out.px = hit.px;
    out.py = hit.py;
    out.pz = hit.pz;
    out.pnx = hit.pnx;
    out.pny = hit.pny;
    out.pnz = hit.pnz;
    out.fgx = sfx;
    out.fgy = sfy;
    out.fgz = sfz;
    if (sampleGroupIds[bestActivePos] === 0 && dermalUnderlayerMask[hitTriIdx] === 0) {
      const uvSign = hit.ftx * sfx + hit.fty * sfy + hit.ftz * sfz < 0 ? -1 : 1;
      out.ftx = hit.ftx * uvSign;
      out.fty = hit.fty * uvSign;
      out.ftz = hit.ftz * uvSign;
    } else {
      out.ftx = sfx;
      out.fty = sfy;
      out.ftz = sfz;
    }
    out.cr = sampleCleanColors[bestActivePos * 3];
    out.cg = sampleCleanColors[bestActivePos * 3 + 1];
    out.cb = sampleCleanColors[bestActivePos * 3 + 2];
    out.cavity = hit.cavity;
    out.distSq = bestDistSq;
    out.groupId = sampleGroupIds[bestActivePos];
    return true;
  };
  const buildBaseMannequinGeometry = (options) => {
    const includeFullHairCap = options?.includeHairUnderCap ?? true;
    const triToActivePos = includeFullHairCap ? new Int32Array(totalTriangles).fill(-1) : null;
    if (triToActivePos) {
      for (let i = 0; i < N; i++) {
        triToActivePos[activeSampleIndices[i]] = i;
      }
    }
    const isRigidAccessoryTriangle = (t) => triangleZoneIds[t] === -2 || accessoryTriangleMask[t] === 1;
    const isSkinSurfaceTriangle = (t) => {
      const zId = triangleZoneIds[t];
      return zId === -1 && mannequinFacialBevelMask[t] === 0 || zId === 3 || zId === 4 || dermalUnderlayerMask[t] === 1;
    };
    const isReconstructedFacialDermisTriangle = (t) => {
      if (!hasFacialSculptTris) return false;
      const zId = triangleZoneIds[t];
      return (zId === 1 || zId === 2 || mannequinFacialBevelMask[t] === 1) && dermalUnderlayerMask[t] === 0;
    };
    const shouldEmitTriangle = (t) => {
      if (isRigidAccessoryTriangle(t) || isSkinSurfaceTriangle(t) || isReconstructedFacialDermisTriangle(t)) {
        return true;
      }
      return includeFullHairCap;
    };
    let emittedTris = 0;
    for (let t = 0; t < totalTriangles; t++) {
      if (shouldEmitTriangle(t)) emittedTris++;
    }
    const posOut = new Float32Array(emittedTris * 9);
    const normOut = new Float32Array(emittedTris * 9);
    const colOut = new Float32Array(emittedTris * 9);
    const clayR = 0.026, clayG = 0.029, clayB = 0.035;
    let ptr = 0;
    for (let t = 0; t < totalTriangles; t++) {
      if (!shouldEmitTriangle(t)) continue;
      const isRigidAccessory = isRigidAccessoryTriangle(t);
      const isReconstructedFacial = !isRigidAccessory && isReconstructedFacialDermisTriangle(t);
      const isSculptedHairBlock = !isRigidAccessory && !isSkinSurfaceTriangle(t) && !isReconstructedFacial;
      const s = samples[t];
      let offX = 0, offY = 0, offZ = 0;
      if (isSculptedHairBlock && triToActivePos) {
        const aPos = triToActivePos[t];
        if (aPos >= 0) {
          offX = (inferredRootPositions[aPos * 3] - s.px) * 0.98 - s.pnx * 6e-3;
          offY = (inferredRootPositions[aPos * 3 + 1] - s.py) * 0.98 - s.pny * 6e-3;
          offZ = (inferredRootPositions[aPos * 3 + 2] - s.pz) * 0.98 - s.pnz * 6e-3;
        }
      }
      for (let k = 0; k < 3; k++) {
        const rIdx = surface.triRawIndices[t * 3 + k];
        if (isReconstructedFacial) {
          const w3 = surface.triWeldedIndices[t * 3 + k] * 3;
          posOut[ptr] = dermalFacialWeldedPos[w3];
          posOut[ptr + 1] = dermalFacialWeldedPos[w3 + 1];
          posOut[ptr + 2] = dermalFacialWeldedPos[w3 + 2];
          const dnx = dermalFacialWeldedNorm[w3];
          const dny = dermalFacialWeldedNorm[w3 + 1];
          const dnz = dermalFacialWeldedNorm[w3 + 2];
          if (dnx * dnx + dny * dny + dnz * dnz > 1e-6) {
            normOut[ptr] = dnx;
            normOut[ptr + 1] = dny;
            normOut[ptr + 2] = dnz;
          } else {
            normOut[ptr] = surface.rawNormals[rIdx * 3];
            normOut[ptr + 1] = surface.rawNormals[rIdx * 3 + 1];
            normOut[ptr + 2] = surface.rawNormals[rIdx * 3 + 2];
          }
          colOut[ptr] = clayR;
          colOut[ptr + 1] = clayG;
          colOut[ptr + 2] = clayB;
        } else {
          const nx = surface.rawNormals[rIdx * 3];
          const ny = surface.rawNormals[rIdx * 3 + 1];
          const nz = surface.rawNormals[rIdx * 3 + 2];
          if (!isRigidAccessory && !isSculptedHairBlock && hasFacialSculptTris) {
            const w3 = surface.triWeldedIndices[t * 3 + k] * 3;
            posOut[ptr] = dermalFacialWeldedPos[w3];
            posOut[ptr + 1] = dermalFacialWeldedPos[w3 + 1];
            posOut[ptr + 2] = dermalFacialWeldedPos[w3 + 2];
          } else {
            posOut[ptr] = surface.rawPositions[rIdx * 3] + offX;
            posOut[ptr + 1] = surface.rawPositions[rIdx * 3 + 1] + offY;
            posOut[ptr + 2] = surface.rawPositions[rIdx * 3 + 2] + offZ;
          }
          normOut[ptr] = nx;
          normOut[ptr + 1] = ny;
          normOut[ptr + 2] = nz;
          if (isRigidAccessory) {
            colOut[ptr] = s.cr;
            colOut[ptr + 1] = s.cg;
            colOut[ptr + 2] = s.cb;
          } else if (isSculptedHairBlock) {
            const aPos = triToActivePos ? triToActivePos[t] : -1;
            const ucR = aPos >= 0 ? sampleCleanColors[aPos * 3] : refR;
            const ucG = aPos >= 0 ? sampleCleanColors[aPos * 3 + 1] : refG;
            const ucB = aPos >= 0 ? sampleCleanColors[aPos * 3 + 2] : refB;
            colOut[ptr] = ucR * 0.24;
            colOut[ptr + 1] = ucG * 0.24;
            colOut[ptr + 2] = ucB * 0.24;
          } else {
            colOut[ptr] = clayR;
            colOut[ptr + 1] = clayG;
            colOut[ptr + 2] = clayB;
          }
        }
        ptr += 3;
      }
    }
    const geo = new THREE8.BufferGeometry();
    geo.setAttribute("position", new THREE8.BufferAttribute(posOut, 3));
    geo.setAttribute("normal", new THREE8.BufferAttribute(normOut, 3));
    geo.setAttribute("color", new THREE8.BufferAttribute(colOut, 3));
    return geo;
  };
  const buildKeyedPreviewGeometry = () => {
    const posOut = new Float32Array(totalTriangles * 9);
    const normOut = new Float32Array(totalTriangles * 9);
    const colOut = new Float32Array(totalTriangles * 9);
    const triToActivePos = new Int32Array(totalTriangles).fill(-1);
    for (let i = 0; i < N; i++) {
      triToActivePos[activeSampleIndices[i]] = i;
    }
    const clayR = 0.032, clayG = 0.036, clayB = 0.043;
    let ptr = 0;
    for (let t = 0; t < totalTriangles; t++) {
      const zId = triangleZoneIds[t];
      const isDermal = dermalUnderlayerMask[t] === 1;
      const aPos = triToActivePos[t];
      let triR = clayR;
      let triG = clayG;
      let triB = clayB;
      if (zId === -2 || accessoryTriangleMask[t] === 1) {
        triR = 0.046;
        triG = 0.058;
        triB = 0.072;
      } else if (aPos >= 0 && !isDermal) {
        if (zId === 3 || zId === 4) {
          const s = samples[t];
          const dark = THREE8.MathUtils.clamp(
            1 - s.greenScore / Math.max(0.18, skinGreenBaseline),
            0,
            0.75
          );
          const mixF = dark * 0.55;
          triR = clayR * (1 - mixF) + sampleCleanColors[aPos * 3] * 0.5 * mixF;
          triG = clayG * (1 - mixF) + sampleCleanColors[aPos * 3 + 1] * 0.5 * mixF;
          triB = clayB * (1 - mixF) + sampleCleanColors[aPos * 3 + 2] * 0.5 * mixF;
        } else {
          triR = sampleCleanColors[aPos * 3];
          triG = sampleCleanColors[aPos * 3 + 1];
          triB = sampleCleanColors[aPos * 3 + 2];
        }
      }
      for (let k = 0; k < 3; k++) {
        const rIdx = surface.triRawIndices[t * 3 + k];
        posOut[ptr] = surface.rawPositions[rIdx * 3];
        posOut[ptr + 1] = surface.rawPositions[rIdx * 3 + 1];
        posOut[ptr + 2] = surface.rawPositions[rIdx * 3 + 2];
        normOut[ptr] = surface.rawNormals[rIdx * 3];
        normOut[ptr + 1] = surface.rawNormals[rIdx * 3 + 1];
        normOut[ptr + 2] = surface.rawNormals[rIdx * 3 + 2];
        colOut[ptr] = triR;
        colOut[ptr + 1] = triG;
        colOut[ptr + 2] = triB;
        ptr += 3;
      }
    }
    const geo = new THREE8.BufferGeometry();
    geo.setAttribute("position", new THREE8.BufferAttribute(posOut, 3));
    geo.setAttribute("normal", new THREE8.BufferAttribute(normOut, 3));
    geo.setAttribute("color", new THREE8.BufferAttribute(colOut, 3));
    return geo;
  };
  const buildSemanticZonesPreviewGeometry = () => {
    const posOut = new Float32Array(totalTriangles * 9);
    const normOut = new Float32Array(totalTriangles * 9);
    const colOut = new Float32Array(totalTriangles * 9);
    const palette = {
      [-2]: [0.06, 0.78, 0.92],
      [-1]: [0.026, 0.031, 0.04],
      [0]: [0.85, 0.23, 0.02],
      [1]: [0.95, 0.62, 0.02],
      [2]: [0.84, 0.11, 0.05],
      [3]: [0.04, 0.66, 0.52],
      [4]: [0.39, 0.26, 0.92]
    };
    let ptr = 0;
    for (let t = 0; t < totalTriangles; t++) {
      const zId = triangleZoneIds[t];
      const isDermal = dermalUnderlayerMask[t] === 1;
      const baseCol = isDermal ? [0.96, 0.44, 0.08] : palette[zId] ?? palette[-1];
      const isManual = manualOverrides && manualOverrides[t] !== -1;
      const boost = isManual ? 1.18 : 1;
      for (let k = 0; k < 3; k++) {
        const rIdx = surface.triRawIndices[t * 3 + k];
        posOut[ptr] = surface.rawPositions[rIdx * 3];
        posOut[ptr + 1] = surface.rawPositions[rIdx * 3 + 1];
        posOut[ptr + 2] = surface.rawPositions[rIdx * 3 + 2];
        normOut[ptr] = surface.rawNormals[rIdx * 3];
        normOut[ptr + 1] = surface.rawNormals[rIdx * 3 + 1];
        normOut[ptr + 2] = surface.rawNormals[rIdx * 3 + 2];
        colOut[ptr] = Math.min(1, baseCol[0] * boost);
        colOut[ptr + 1] = Math.min(1, baseCol[1] * boost);
        colOut[ptr + 2] = Math.min(1, baseCol[2] * boost);
        ptr += 3;
      }
    }
    const geo = new THREE8.BufferGeometry();
    geo.setAttribute("position", new THREE8.BufferAttribute(posOut, 3));
    geo.setAttribute("normal", new THREE8.BufferAttribute(normOut, 3));
    geo.setAttribute("color", new THREE8.BufferAttribute(colOut, 3));
    return geo;
  };
  const buildGrowthZonePreviewGeometry = (rootDepth = 0.88, maxStems = 1600) => {
    const count = Math.min(maxStems, N);
    const step = Math.max(1, Math.floor(N / Math.max(1, count)));
    const positions = [];
    const colors = [];
    for (let i = 0; i < N; i += step) {
      const s = samples[activeSampleIndices[i]];
      const rx = s.px + (inferredRootPositions[i * 3] - s.px) * rootDepth;
      const ry = s.py + (inferredRootPositions[i * 3 + 1] - s.py) * rootDepth;
      const rz = s.pz + (inferredRootPositions[i * 3 + 2] - s.pz) * rootDepth;
      const gid = sampleGroupIds[i];
      positions.push(rx, ry, rz, s.px, s.py, s.pz);
      if (gid === 1) {
        colors.push(1, 0.78, 0.18, 1, 0.92, 0.62);
      } else if (gid === 2) {
        colors.push(0.98, 0.42, 0.24, 0.95, 0.72, 0.44);
      } else if (gid === 3) {
        colors.push(0.18, 0.85, 0.74, 0.55, 0.96, 0.88);
      } else if (gid === 4) {
        colors.push(0.65, 0.54, 0.98, 0.85, 0.78, 1);
      } else {
        colors.push(0.22, 0.92, 0.68, 0.96, 0.65, 0.2);
      }
    }
    const geo = new THREE8.BufferGeometry();
    geo.setAttribute(
      "position",
      new THREE8.Float32BufferAttribute(positions, 3)
    );
    geo.setAttribute("color", new THREE8.Float32BufferAttribute(colors, 3));
    return geo;
  };
  const buildMacroLocksPreviewGeometry = () => buildMacroLockDiagnosticGeometries(surface, macroLocks);
  return {
    semantics,
    macroLocks,
    zoneTriangleCounts: zoneCounts,
    triangleZoneIds,
    dermalUnderlayerMask,
    accessoryTriangleMask,
    detachedHairMask,
    cuffAnchors,
    isEmptyExteriorAirBetween,
    isExteriorOpenAirPoint,
    probeLocalHairThickness,
    activeSampleIndices,
    activeTriangleMask: activeMask,
    cumulativeArea,
    totalActiveArea: runningArea,
    inferredRootPositions,
    inferredRootNormals,
    inferredRootDepths,
    sampleGroupIds,
    sampleLengthScales,
    sampleFlowDirections,
    cranialPolarityDirections,
    sampleCleanColors,
    queryNearestSurface,
    projectOutsideMannequinSkin,
    evaluateFacialDermisAt,
    buildBaseMannequinGeometry,
    buildKeyedPreviewGeometry,
    buildSemanticZonesPreviewGeometry,
    buildGrowthZonePreviewGeometry,
    buildMacroLocksPreviewGeometry
  };
}

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/strandFrameMath.ts
function computeCurvePointTangent(positions, strandBase, pointsPerStrand, p, outTan, fallbackTx = 0, fallbackTy = -1, fallbackTz = 0) {
  const last = pointsPerStrand - 1;
  const idx = strandBase + p * 3;
  const iPrev = p <= 0 ? idx : idx - 3;
  const iNext = p >= last ? idx : idx + 3;
  let tx = positions[iNext] - positions[iPrev];
  let ty = positions[iNext + 1] - positions[iPrev + 1];
  let tz = positions[iNext + 2] - positions[iPrev + 2];
  let tl = Math.hypot(tx, ty, tz);
  if (tl > 1e-6) {
    outTan[0] = tx / tl;
    outTan[1] = ty / tl;
    outTan[2] = tz / tl;
    return;
  }
  for (let step = 2; step <= last; step++) {
    const kPrev = Math.max(0, p - step);
    const kNext = Math.min(last, p + step);
    if (kNext === kPrev) continue;
    const bPrev = strandBase + kPrev * 3;
    const bNext = strandBase + kNext * 3;
    tx = positions[bNext] - positions[bPrev];
    ty = positions[bNext + 1] - positions[bPrev + 1];
    tz = positions[bNext + 2] - positions[bPrev + 2];
    tl = Math.hypot(tx, ty, tz);
    if (tl > 1e-6) {
      outTan[0] = tx / tl;
      outTan[1] = ty / tl;
      outTan[2] = tz / tl;
      return;
    }
  }
  const fl = Math.hypot(fallbackTx, fallbackTy, fallbackTz);
  if (fl > 1e-6) {
    outTan[0] = fallbackTx / fl;
    outTan[1] = fallbackTy / fl;
    outTan[2] = fallbackTz / fl;
  } else {
    outTan[0] = 0;
    outTan[1] = -1;
    outTan[2] = 0;
  }
}
function stepNormalBishopFrame(tx, ty, tz, prevNx, prevNy, prevNz, initNx, initNy, initNz, outFrame) {
  const nDotT = prevNx * tx + prevNy * ty + prevNz * tz;
  let fnx = prevNx - nDotT * tx;
  let fny = prevNy - nDotT * ty;
  let fnz = prevNz - nDotT * tz;
  let fnLen = Math.hypot(fnx, fny, fnz);
  if (fnLen > 1e-5) {
    fnx /= fnLen;
    fny /= fnLen;
    fnz /= fnLen;
  } else {
    const iDotT = initNx * tx + initNy * ty + initNz * tz;
    fnx = initNx - iDotT * tx;
    fny = initNy - iDotT * ty;
    fnz = initNz - iDotT * tz;
    fnLen = Math.hypot(fnx, fny, fnz);
    if (fnLen > 1e-5) {
      fnx /= fnLen;
      fny /= fnLen;
      fnz /= fnLen;
    } else {
      if (Math.abs(tz) < 0.9) {
        fnx = -tz * tx;
        fny = -tz * ty;
        fnz = 1 - tz * tz;
      } else {
        fnx = -ty * tx;
        fny = 1 - ty * ty;
        fnz = -ty * tz;
      }
      fnLen = Math.hypot(fnx, fny, fnz) || 1;
      fnx /= fnLen;
      fny /= fnLen;
      fnz /= fnLen;
    }
  }
  let sx = ty * fnz - tz * fny;
  let sy = tz * fnx - tx * fnz;
  let sz = tx * fny - ty * fnx;
  const sLen = Math.hypot(sx, sy, sz) || 1;
  sx /= sLen;
  sy /= sLen;
  sz /= sLen;
  outFrame[0] = sx;
  outFrame[1] = sy;
  outFrame[2] = sz;
  outFrame[3] = fnx;
  outFrame[4] = fny;
  outFrame[5] = fnz;
}
function stepSideBishopFrame(tx, ty, tz, refSx, refSy, refSz, outFrame) {
  const dotST = refSx * tx + refSy * ty + refSz * tz;
  let sx = refSx - tx * dotST;
  let sy = refSy - ty * dotST;
  let sz = refSz - tz * dotST;
  let sl = Math.hypot(sx, sy, sz);
  if (sl < 1e-5) {
    if (Math.abs(ty) < 0.9) {
      sx = -tz;
      sy = 0;
      sz = tx;
    } else {
      sx = ty;
      sy = -tx;
      sz = 0;
    }
    sl = Math.hypot(sx, sy, sz) || 1;
  }
  sx /= sl;
  sy /= sl;
  sz /= sl;
  const fnx = sy * tz - sz * ty;
  const fny = sz * tx - sx * tz;
  const fnz = sx * ty - sy * tx;
  const fnl = Math.hypot(fnx, fny, fnz) || 1;
  outFrame[0] = sx;
  outFrame[1] = sy;
  outFrame[2] = sz;
  outFrame[3] = fnx / fnl;
  outFrame[4] = fny / fnl;
  outFrame[5] = fnz / fnl;
}

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/stages/4b_interiorCleanup.ts
var _cleanupTanScratch = new Float64Array(3);
var _cleanupFrameScratch = new Float64Array(6);
function clamp3(v, min, max) {
  return v < min ? min : v > max ? max : v;
}
var HASH_BUCKETS = 8192;
var HASH_MASK = HASH_BUCKETS - 1;
function hashCell3D(ix, iy, iz) {
  return (Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791)) & HASH_MASK;
}
function closestPointOnTriangleBary(px, py, pz, s, outBary) {
  const abx = s.bx - s.ax;
  const aby = s.by - s.ay;
  const abz = s.bz - s.az;
  const acx = s.cx - s.ax;
  const acy = s.cy - s.ay;
  const acz = s.cz - s.az;
  const apx = px - s.ax;
  const apy = py - s.ay;
  const apz = pz - s.az;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) {
    outBary[0] = 1;
    outBary[1] = 0;
    outBary[2] = 0;
    outBary[3] = s.ax;
    outBary[4] = s.ay;
    outBary[5] = s.az;
    return apx * apx + apy * apy + apz * apz;
  }
  const bpx = px - s.bx;
  const bpy = py - s.by;
  const bpz = pz - s.bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) {
    outBary[0] = 0;
    outBary[1] = 1;
    outBary[2] = 0;
    outBary[3] = s.bx;
    outBary[4] = s.by;
    outBary[5] = s.bz;
    return bpx * bpx + bpy * bpy + bpz * bpz;
  }
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v2 = d1 / (d1 - d3 || 1);
    const qx2 = s.ax + v2 * abx;
    const qy2 = s.ay + v2 * aby;
    const qz2 = s.az + v2 * abz;
    outBary[0] = 1 - v2;
    outBary[1] = v2;
    outBary[2] = 0;
    outBary[3] = qx2;
    outBary[4] = qy2;
    outBary[5] = qz2;
    const dx2 = px - qx2;
    const dy2 = py - qy2;
    const dz2 = pz - qz2;
    return dx2 * dx2 + dy2 * dy2 + dz2 * dz2;
  }
  const cpx = px - s.cx;
  const cpy = py - s.cy;
  const cpz = pz - s.cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) {
    outBary[0] = 0;
    outBary[1] = 0;
    outBary[2] = 1;
    outBary[3] = s.cx;
    outBary[4] = s.cy;
    outBary[5] = s.cz;
    return cpx * cpx + cpy * cpy + cpz * cpz;
  }
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w2 = d2 / (d2 - d6 || 1);
    const qx2 = s.ax + w2 * acx;
    const qy2 = s.ay + w2 * acy;
    const qz2 = s.az + w2 * acz;
    outBary[0] = 1 - w2;
    outBary[1] = 0;
    outBary[2] = w2;
    outBary[3] = qx2;
    outBary[4] = qy2;
    outBary[5] = qz2;
    const dx2 = px - qx2;
    const dy2 = py - qy2;
    const dz2 = pz - qz2;
    return dx2 * dx2 + dy2 * dy2 + dz2 * dz2;
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w2 = (d4 - d3) / (d4 - d3 + (d5 - d6) || 1);
    const qx2 = s.bx + w2 * (s.cx - s.bx);
    const qy2 = s.by + w2 * (s.cy - s.by);
    const qz2 = s.bz + w2 * (s.cz - s.bz);
    outBary[0] = 0;
    outBary[1] = 1 - w2;
    outBary[2] = w2;
    outBary[3] = qx2;
    outBary[4] = qy2;
    outBary[5] = qz2;
    const dx2 = px - qx2;
    const dy2 = py - qy2;
    const dz2 = pz - qz2;
    return dx2 * dx2 + dy2 * dy2 + dz2 * dz2;
  }
  const denom = 1 / (va + vb + vc || 1);
  const v = vb * denom;
  const w = vc * denom;
  const u = 1 - v - w;
  const qx = s.ax + abx * v + acx * w;
  const qy = s.ay + aby * v + acy * w;
  const qz = s.az + abz * v + acz * w;
  outBary[0] = u;
  outBary[1] = v;
  outBary[2] = w;
  outBary[3] = qx;
  outBary[4] = qy;
  outBary[5] = qz;
  const dx = px - qx;
  const dy = py - qy;
  const dz = pz - qz;
  return dx * dx + dy * dy + dz * dz;
}
function recomputeStrandBishopFrame(cloud, sIdx) {
  const P = cloud.pointsPerStrand;
  const base = sIdx * P * 3;
  const pos = cloud.positions;
  const tan = cloud.tangents;
  const side = cloud.sideVectors;
  const fNorm = cloud.fiberNormals;
  let prevNx = fNorm[base];
  let prevNy = fNorm[base + 1];
  let prevNz = fNorm[base + 2];
  const initLen = Math.hypot(prevNx, prevNy, prevNz);
  if (initLen < 1e-5) {
    prevNx = cloud.proxyNormals[base];
    prevNy = cloud.proxyNormals[base + 1];
    prevNz = cloud.proxyNormals[base + 2];
    const pLen = Math.hypot(prevNx, prevNy, prevNz);
    if (pLen > 1e-5) {
      prevNx /= pLen;
      prevNy /= pLen;
      prevNz /= pLen;
    }
  } else {
    prevNx /= initLen;
    prevNy /= initLen;
    prevNz /= initLen;
  }
  const initNx = prevNx;
  const initNy = prevNy;
  const initNz = prevNz;
  let prevTx = 0;
  let prevTy = -1;
  let prevTz = 0;
  for (let p = 0; p < P; p++) {
    const idx = base + p * 3;
    computeCurvePointTangent(
      pos,
      base,
      P,
      p,
      _cleanupTanScratch,
      prevTx,
      prevTy,
      prevTz
    );
    const tx = _cleanupTanScratch[0];
    const ty = _cleanupTanScratch[1];
    const tz = _cleanupTanScratch[2];
    prevTx = tx;
    prevTy = ty;
    prevTz = tz;
    stepNormalBishopFrame(
      tx,
      ty,
      tz,
      prevNx,
      prevNy,
      prevNz,
      initNx,
      initNy,
      initNz,
      _cleanupFrameScratch
    );
    const sx = _cleanupFrameScratch[0];
    const sy = _cleanupFrameScratch[1];
    const sz = _cleanupFrameScratch[2];
    const fnx = _cleanupFrameScratch[3];
    const fny = _cleanupFrameScratch[4];
    const fnz = _cleanupFrameScratch[5];
    prevNx = fnx;
    prevNy = fny;
    prevNz = fnz;
    tan[idx] = tx;
    tan[idx + 1] = ty;
    tan[idx + 2] = tz;
    side[idx] = sx;
    side[idx + 1] = sy;
    side[idx + 2] = sz;
    fNorm[idx] = fnx;
    fNorm[idx + 1] = fny;
    fNorm[idx + 2] = fnz;
  }
}
function buildChamferDepthGrid(insideGrid, G, stepX, stepY, stepZ) {
  const G2 = G * G;
  const G3 = G * G * G;
  const depthGrid = new Float32Array(G3);
  const INF = 10;
  for (let i = 0; i < G3; i++) {
    depthGrid[i] = insideGrid[i] ? INF : 0;
  }
  const diagXY = Math.hypot(stepX, stepY);
  const diagXZ = Math.hypot(stepX, stepZ);
  const diagYZ = Math.hypot(stepY, stepZ);
  for (let iz = 0; iz < G; iz++) {
    for (let iy = 0; iy < G; iy++) {
      for (let ix = 0; ix < G; ix++) {
        const idx = iz * G2 + iy * G + ix;
        let d = depthGrid[idx];
        if (d === 0) continue;
        if (ix > 0) d = Math.min(d, depthGrid[idx - 1] + stepX);
        if (iy > 0) d = Math.min(d, depthGrid[idx - G] + stepY);
        if (iz > 0) d = Math.min(d, depthGrid[idx - G2] + stepZ);
        if (ix > 0 && iy > 0)
          d = Math.min(d, depthGrid[idx - G - 1] + diagXY);
        if (ix < G - 1 && iy > 0)
          d = Math.min(d, depthGrid[idx - G + 1] + diagXY);
        if (ix > 0 && iz > 0)
          d = Math.min(d, depthGrid[idx - G2 - 1] + diagXZ);
        if (iy > 0 && iz > 0)
          d = Math.min(d, depthGrid[idx - G2 - G] + diagYZ);
        depthGrid[idx] = d;
      }
    }
  }
  for (let iz = G - 1; iz >= 0; iz--) {
    for (let iy = G - 1; iy >= 0; iy--) {
      for (let ix = G - 1; ix >= 0; ix--) {
        const idx = iz * G2 + iy * G + ix;
        let d = depthGrid[idx];
        if (d === 0) continue;
        if (ix < G - 1) d = Math.min(d, depthGrid[idx + 1] + stepX);
        if (iy < G - 1) d = Math.min(d, depthGrid[idx + G] + stepY);
        if (iz < G - 1) d = Math.min(d, depthGrid[idx + G2] + stepZ);
        if (ix < G - 1 && iy < G - 1)
          d = Math.min(d, depthGrid[idx + G + 1] + diagXY);
        if (ix > 0 && iy < G - 1)
          d = Math.min(d, depthGrid[idx + G - 1] + diagXY);
        if (ix < G - 1 && iz < G - 1)
          d = Math.min(d, depthGrid[idx + G2 + 1] + diagXZ);
        if (iy < G - 1 && iz < G - 1)
          d = Math.min(d, depthGrid[idx + G2 + G] + diagYZ);
        depthGrid[idx] = d;
      }
    }
  }
  return depthGrid;
}
var WALL_SKIN = 1;
var WALL_HAIR_OR_CUFF = 2;
function cleanInteriorMeshStrands(surface, volume, cloud) {
  const S = cloud.strandCount;
  const P = cloud.pointsPerStrand;
  if (S <= 0 || P < 2 || surface.samples.length === 0) {
    return cloud;
  }
  const samples = surface.samples;
  const totalTris = samples.length;
  const { triWeldedIndices, weldedPositions } = surface;
  const {
    triangleZoneIds,
    semantics,
    inferredRootPositions,
    inferredRootNormals,
    activeSampleIndices,
    sampleGroupIds,
    dermalUnderlayerMask,
    detachedHairMask
  } = volume;
  const [noseX, noseY] = semantics.noseTip;
  const [cranCx, cranCy, cranCz] = semantics.craniumCenter;
  const [cranRxRaw, cranRyRaw, cranRzRaw] = semantics.craniumRadii;
  const cranRx = Math.max(0.035, cranRxRaw);
  const cranRy = Math.max(0.035, cranRyRaw);
  const cranRz = Math.max(0.035, cranRzRaw);
  const { chinY, faceUnit } = semantics;
  const WN = weldedPositions.length / 3;
  const skinVertNormals = new Float32Array(WN * 3);
  const skinTriList = [];
  const supportHairTriList = [];
  const mmFacial = Math.max(1e-3, faceUnit / 76);
  const oralSkinExcludeMargin = Math.max(45e-4, faceUnit * 0.046);
  const cuffs = volume.cuffAnchors ?? [];
  const isNearCuffSeamCollar = (px, py, pz) => {
    const collarPad = Math.max(0.036, faceUnit * 0.075);
    for (let ci = 0; ci < cuffs.length; ci++) {
      const cuff = cuffs[ci];
      if (py < cuff.minY - collarPad || py > cuff.maxY + collarPad) continue;
      const rcx = px - cuff.center[0];
      const rcy = py - cuff.center[1];
      const rcz = pz - cuff.center[2];
      const axProj = rcx * cuff.axis[0] + rcy * cuff.axis[1] + rcz * cuff.axis[2];
      const halfSpan = Math.max(0.014, (cuff.maxY - cuff.minY) * 0.78) + collarPad;
      if (Math.abs(axProj) > halfSpan) continue;
      const radX = rcx - axProj * cuff.axis[0];
      const radY = rcy - axProj * cuff.axis[1];
      const radZ = rcz - axProj * cuff.axis[2];
      if (Math.hypot(radX, radY, radZ) <= cuff.outerRadius * 1.38 + 0.012) {
        return true;
      }
    }
    return false;
  };
  const falseSpillSkinMask = new Uint8Array(totalTris);
  {
    const vSkinCnt = new Uint32Array(WN);
    const vHairTouch = new Uint8Array(WN);
    let totalRawSkinArea = 0;
    for (let t = 0; t < totalTris; t++) {
      const zId = triangleZoneIds[t];
      if (zId === -1) {
        const s = samples[t];
        if (cuffs.length > 0 && (isNearCuffSeamCollar(s.px, s.py, s.pz) || isNearCuffSeamCollar(s.ax, s.ay, s.az) || isNearCuffSeamCollar(s.bx, s.by, s.bz) || isNearCuffSeamCollar(s.cx, s.cy, s.cz))) {
          falseSpillSkinMask[t] = 1;
          continue;
        }
        totalRawSkinArea += s.area;
        vSkinCnt[triWeldedIndices[t * 3]]++;
        vSkinCnt[triWeldedIndices[t * 3 + 1]]++;
        vSkinCnt[triWeldedIndices[t * 3 + 2]]++;
      } else if (zId === 0 || zId === -2) {
        vHairTouch[triWeldedIndices[t * 3]] = 1;
        vHairTouch[triWeldedIndices[t * 3 + 1]] = 1;
        vHairTouch[triWeldedIndices[t * 3 + 2]] = 1;
      }
    }
    if (totalRawSkinArea > 0) {
      const vSkinOff = new Uint32Array(WN + 1);
      for (let w = 0; w < WN; w++) {
        vSkinOff[w + 1] = vSkinOff[w] + vSkinCnt[w];
      }
      const vSkinAdj = new Uint32Array(vSkinOff[WN]);
      vSkinCnt.fill(0);
      for (let t = 0; t < totalTris; t++) {
        if (triangleZoneIds[t] !== -1 || falseSpillSkinMask[t]) continue;
        for (let k = 0; k < 3; k++) {
          const w = triWeldedIndices[t * 3 + k];
          vSkinAdj[vSkinOff[w] + vSkinCnt[w]++] = t;
        }
      }
      const visSpill = new Uint8Array(totalTris);
      const maxSpillArea = Math.min(0.024, totalRawSkinArea * 0.03);
      const [earCxVal, earCyVal] = [
        semantics.earCenter[0],
        semantics.earCenter[1]
      ];
      const earRyVal = semantics.earRadii[1];
      void earCxVal;
      for (let t = 0; t < totalTris; t++) {
        if (triangleZoneIds[t] !== -1 || falseSpillSkinMask[t] || visSpill[t]) {
          continue;
        }
        const comp = [];
        const q = [t];
        visSpill[t] = 1;
        let compArea = 0;
        let meanY = 0;
        let meanZ = 0;
        let hairContacts = 0;
        while (q.length > 0) {
          const cur = q.pop();
          comp.push(cur);
          const sc = samples[cur];
          compArea += sc.area;
          meanY += sc.py * sc.area;
          meanZ += sc.pz * sc.area;
          for (let k = 0; k < 3; k++) {
            const w = triWeldedIndices[cur * 3 + k];
            if (vHairTouch[w]) hairContacts++;
            for (let ptr = vSkinOff[w]; ptr < vSkinOff[w + 1]; ptr++) {
              const nb = vSkinAdj[ptr];
              if (!visSpill[nb]) {
                visSpill[nb] = 1;
                q.push(nb);
              }
            }
          }
        }
        if (compArea <= 0 || compArea > maxSpillArea) continue;
        meanY /= compArea;
        meanZ /= compArea;
        const isFrontFaceOrEar = meanZ > cranCz - cranRz * 0.12 && meanY >= chinY - faceUnit * 0.05 && meanY <= earCyVal + earRyVal * 1.45;
        if (!isFrontFaceOrEar && hairContacts >= Math.max(2, comp.length)) {
          for (let i = 0; i < comp.length; i++) {
            falseSpillSkinMask[comp[i]] = 1;
          }
        }
      }
    }
  }
  const buriedInternalSkinMask = new Uint8Array(totalTris);
  if (volume.isExteriorOpenAirPoint) {
    const d1 = Math.max(0.016, faceUnit * 0.038);
    const d2 = Math.max(0.034, faceUnit * 0.075);
    for (let t = 0; t < totalTris; t++) {
      if (triangleZoneIds[t] !== -1 || falseSpillSkinMask[t] === 1) continue;
      if (dermalUnderlayerMask && dermalUnderlayerMask[t] === 1) continue;
      const s = samples[t];
      const isFrontFaceOrForehead = s.pz > cranCz + cranRz * 0.12 && Math.abs(s.px - cranCx) < cranRx * 0.85 && s.py >= chinY - faceUnit * 0.05;
      if (!isFrontFaceOrForehead) {
        if (!volume.isExteriorOpenAirPoint(
          s.px + s.nx * d1,
          s.py + s.ny * d1,
          s.pz + s.nz * d1
        ) && !volume.isExteriorOpenAirPoint(
          s.px + s.nx * d2,
          s.py + s.ny * d2,
          s.pz + s.nz * d2
        )) {
          buriedInternalSkinMask[t] = 1;
        }
      }
    }
  }
  for (let t = 0; t < totalTris; t++) {
    const zId = triangleZoneIds[t];
    const isFalseSpill = falseSpillSkinMask[t] === 1;
    const isDermUnder = Boolean(
      !isFalseSpill && dermalUnderlayerMask && dermalUnderlayerMask[t] === 1
    );
    if (zId === 0 || zId === -2 || isFalseSpill) {
      if (!isDermUnder) {
        supportHairTriList.push(t);
      }
    }
    if (!isFalseSpill && !buriedInternalSkinMask[t] && (zId === -1 || zId === 3 || zId === 4 || isDermUnder)) {
      const s = samples[t];
      if (!isDermUnder && Math.abs(s.px - cranCx) <= faceUnit * 0.42 && s.py >= chinY - faceUnit * 0.04 && s.py <= noseY + faceUnit * 0.06 && s.pz > cranCz - cranRz * 0.32) {
        const bZ = semantics.getFaceSkinBarrierZ(s.px, s.py);
        if (Number.isFinite(bZ) && s.pz < bZ - oralSkinExcludeMargin) {
          continue;
        }
      }
      skinTriList.push(t);
      const wA = triWeldedIndices[t * 3] * 3;
      const wB = triWeldedIndices[t * 3 + 1] * 3;
      const wC = triWeldedIndices[t * 3 + 2] * 3;
      const wt = Math.max(1e-8, s.area);
      skinVertNormals[wA] += s.nx * wt;
      skinVertNormals[wA + 1] += s.ny * wt;
      skinVertNormals[wA + 2] += s.nz * wt;
      skinVertNormals[wB] += s.nx * wt;
      skinVertNormals[wB + 1] += s.ny * wt;
      skinVertNormals[wB + 2] += s.nz * wt;
      skinVertNormals[wC] += s.nx * wt;
      skinVertNormals[wC + 1] += s.ny * wt;
      skinVertNormals[wC + 2] += s.nz * wt;
    }
  }
  for (let w = 0; w < WN; w++) {
    const w3 = w * 3;
    const nl = Math.hypot(
      skinVertNormals[w3],
      skinVertNormals[w3 + 1],
      skinVertNormals[w3 + 2]
    );
    if (nl > 1e-8) {
      skinVertNormals[w3] /= nl;
      skinVertNormals[w3 + 1] /= nl;
      skinVertNormals[w3 + 2] /= nl;
    }
  }
  const skinTris = new Uint32Array(skinTriList);
  const skinCount = skinTris.length;
  const skinCell = 0.048;
  const invSkinCell = 1 / skinCell;
  const skinHead = new Int32Array(HASH_BUCKETS).fill(-1);
  const skinNext = new Int32Array(skinCount).fill(-1);
  for (let i = 0; i < skinCount; i++) {
    const s = samples[skinTris[i]];
    const h = hashCell3D(
      Math.floor(s.px * invSkinCell),
      Math.floor(s.py * invSkinCell),
      Math.floor(s.pz * invSkinCell)
    );
    skinNext[i] = skinHead[h];
    skinHead[h] = i;
  }
  const supportTris = new Uint32Array(supportHairTriList);
  const supportCount = supportTris.length;
  const supportCell = 0.042;
  const invSupportCell = 1 / supportCell;
  const supportHead = new Int32Array(HASH_BUCKETS).fill(-1);
  const supportNodeTriList = [];
  const supportNodeNextList = [];
  for (let i = 0; i < supportCount; i++) {
    const t = supportTris[i];
    const s = samples[t];
    const cx = Math.floor(s.px * invSupportCell);
    const cy = Math.floor(s.py * invSupportCell);
    const cz = Math.floor(s.pz * invSupportCell);
    const ix0 = Math.max(
      cx - 2,
      Math.floor(Math.min(s.ax, s.bx, s.cx) * invSupportCell)
    );
    const ix1 = Math.min(
      cx + 2,
      Math.floor(Math.max(s.ax, s.bx, s.cx) * invSupportCell)
    );
    const iy0 = Math.max(
      cy - 2,
      Math.floor(Math.min(s.ay, s.by, s.cy) * invSupportCell)
    );
    const iy1 = Math.min(
      cy + 2,
      Math.floor(Math.max(s.ay, s.by, s.cy) * invSupportCell)
    );
    const iz0 = Math.max(
      cz - 2,
      Math.floor(Math.min(s.az, s.bz, s.cz) * invSupportCell)
    );
    const iz1 = Math.min(
      cz + 2,
      Math.floor(Math.max(s.az, s.bz, s.cz) * invSupportCell)
    );
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let iy = iy0; iy <= iy1; iy++) {
        for (let ix = ix0; ix <= ix1; ix++) {
          const h = hashCell3D(ix, iy, iz);
          const nodeIdx = supportNodeTriList.length;
          supportNodeTriList.push(t);
          supportNodeNextList.push(supportHead[h]);
          supportHead[h] = nodeIdx;
        }
      }
    }
  }
  const supportNodeTri = new Uint32Array(supportNodeTriList);
  const supportNodeNext = new Int32Array(supportNodeNextList);
  const BODY_Y_BINS = 26;
  const BODY_AZ_BINS = 24;
  const bodyMinY = surface.boundsMin.y;
  const bodyTopY = chinY + faceUnit * 0.06;
  const bodySpanY = Math.max(0.06, bodyTopY - bodyMinY);
  const invBodySpanY = 1 / bodySpanY;
  const sliceZSum = new Float64Array(BODY_Y_BINS);
  const sliceZWeight = new Float64Array(BODY_Y_BINS);
  const sliceMaxAbsX = new Float32Array(BODY_Y_BINS);
  for (let i = 0; i < skinCount; i++) {
    const s = samples[skinTris[i]];
    if (s.py < bodyMinY || s.py > bodyTopY) continue;
    const yb = clamp3(
      Math.floor((s.py - bodyMinY) * invBodySpanY * BODY_Y_BINS),
      0,
      BODY_Y_BINS - 1
    );
    sliceZSum[yb] += s.pz * s.area;
    sliceZWeight[yb] += s.area;
    const absDx = Math.abs(s.px - noseX);
    if (absDx > sliceMaxAbsX[yb]) {
      sliceMaxAbsX[yb] = absDx;
    }
  }
  const sliceCenterZ = new Float32Array(BODY_Y_BINS);
  const anatNeckCenterZ = cranCz - cranRz * 0.08;
  let lastValidCz = anatNeckCenterZ;
  for (let yb = BODY_Y_BINS - 1; yb >= 0; yb--) {
    if (sliceZWeight[yb] > 1e-8) {
      const rawCz = sliceZSum[yb] / sliceZWeight[yb];
      lastValidCz = Math.min(rawCz, rawCz * 0.65 + anatNeckCenterZ * 0.35);
    }
    sliceCenterZ[yb] = lastValidCz;
  }
  const bodyCoreRad = new Float32Array(BODY_Y_BINS * BODY_AZ_BINS).fill(-1);
  const bodyBinMeasured = new Uint8Array(BODY_Y_BINS * BODY_AZ_BINS);
  const recordBodyPolar = (yb, dxFromNose, dz) => {
    const r = Math.hypot(dxFromNose, dz);
    if (r < 8e-3) return;
    const az = Math.atan2(dxFromNose, dz);
    const azIdx = clamp3(
      Math.floor((az + Math.PI) / (Math.PI * 2) * BODY_AZ_BINS),
      0,
      BODY_AZ_BINS - 1
    );
    const cell = yb * BODY_AZ_BINS + azIdx;
    if (bodyCoreRad[cell] < 0 || r < bodyCoreRad[cell]) {
      bodyCoreRad[cell] = r;
    } else {
      bodyCoreRad[cell] = bodyCoreRad[cell] * 0.65 + r * 0.35;
    }
    bodyBinMeasured[cell] = 1;
  };
  for (let i = 0; i < skinCount; i++) {
    const s = samples[skinTris[i]];
    const recordPt = (px, py, pz) => {
      if (py < bodyMinY || py > bodyTopY) return;
      const yb = clamp3(
        Math.floor((py - bodyMinY) * invBodySpanY * BODY_Y_BINS),
        0,
        BODY_Y_BINS - 1
      );
      const cz = sliceCenterZ[yb];
      const dx = px - noseX;
      const dz = pz - cz;
      recordBodyPolar(yb, dx, dz);
      recordBodyPolar(yb, -dx, dz);
    };
    recordPt(s.px, s.py, s.pz);
    recordPt(s.ax, s.ay, s.az);
    recordPt(s.bx, s.by, s.bz);
    recordPt(s.cx, s.cy, s.cz);
    recordPt(0.5 * (s.ax + s.bx), 0.5 * (s.ay + s.by), 0.5 * (s.az + s.bz));
    recordPt(0.5 * (s.bx + s.cx), 0.5 * (s.by + s.cy), 0.5 * (s.bz + s.cz));
    recordPt(0.5 * (s.cx + s.ax), 0.5 * (s.cy + s.ay), 0.5 * (s.cz + s.az));
  }
  const anatNeckHalfW = Math.min(cranRx * 0.62, faceUnit * 0.36);
  const anatNeckBackHalfD = Math.min(cranRz * 0.56, faceUnit * 0.34);
  for (let yb = 0; yb < BODY_Y_BINS; yb++) {
    const rowOff = yb * BODY_AZ_BINS;
    let validCount = 0;
    for (let a = 0; a < BODY_AZ_BINS; a++) {
      if (bodyBinMeasured[rowOff + a]) validCount++;
    }
    if (validCount === 0) continue;
    const sliceY = bodyMinY + (yb + 0.5) / BODY_Y_BINS * bodySpanY;
    const isNeckColumn = sliceY > chinY - faceUnit * 0.32;
    const maxLatA = isNeckColumn ? anatNeckHalfW : Math.max(anatNeckHalfW, sliceMaxAbsX[yb] * 0.92);
    const maxBackB = isNeckColumn ? anatNeckBackHalfD : Math.min(cranRz * 0.72, faceUnit * 0.44);
    for (let a = 0; a < BODY_AZ_BINS; a++) {
      if (bodyBinMeasured[rowOff + a]) continue;
      let leftD = 1;
      while (leftD < BODY_AZ_BINS && !bodyBinMeasured[rowOff + (a - leftD + BODY_AZ_BINS) % BODY_AZ_BINS]) {
        leftD++;
      }
      let rightD = 1;
      while (rightD < BODY_AZ_BINS && !bodyBinMeasured[rowOff + (a + rightD) % BODY_AZ_BINS]) {
        rightD++;
      }
      if (leftD < BODY_AZ_BINS && rightD < BODY_AZ_BINS) {
        const rL = bodyCoreRad[rowOff + (a - leftD + BODY_AZ_BINS) % BODY_AZ_BINS];
        const rR = bodyCoreRad[rowOff + (a + rightD) % BODY_AZ_BINS];
        const t = leftD / (leftD + rightD);
        let rEst = rL * (1 - t) + rR * t;
        const theta = (a + 0.5) / BODY_AZ_BINS * Math.PI * 2 - Math.PI;
        if (Math.cos(theta) < 0.15) {
          const denom = Math.hypot(
            maxBackB * Math.sin(theta),
            maxLatA * Math.cos(theta)
          );
          if (denom > 1e-6) {
            const rEllipse = maxLatA * maxBackB / denom;
            rEst = Math.min(rEst, rEllipse);
          }
        }
        bodyCoreRad[rowOff + a] = Math.max(0, rEst - 8e-3);
      }
    }
  }
  for (let a = 0; a < BODY_AZ_BINS; a++) {
    for (let yb = 0; yb < BODY_Y_BINS; yb++) {
      if (bodyCoreRad[yb * BODY_AZ_BINS + a] > 0) continue;
      let prevY = yb - 1;
      while (prevY >= 0 && bodyCoreRad[prevY * BODY_AZ_BINS + a] <= 0) prevY--;
      let nextY = yb + 1;
      while (nextY < BODY_Y_BINS && bodyCoreRad[nextY * BODY_AZ_BINS + a] <= 0) {
        nextY++;
      }
      if (prevY >= 0 && nextY < BODY_Y_BINS) {
        const t = (yb - prevY) / (nextY - prevY);
        bodyCoreRad[yb * BODY_AZ_BINS + a] = bodyCoreRad[prevY * BODY_AZ_BINS + a] * (1 - t) + bodyCoreRad[nextY * BODY_AZ_BINS + a] * t;
      }
    }
  }
  const queryBodyCoreRadiusAt = (x, y, z, outRadInfo) => {
    if (y < bodyMinY || y > bodyTopY) return -1;
    const yb = clamp3(
      Math.floor((y - bodyMinY) * invBodySpanY * BODY_Y_BINS),
      0,
      BODY_Y_BINS - 1
    );
    const cz = sliceCenterZ[yb];
    const dx = x - noseX;
    const dz = z - cz;
    const r = Math.hypot(dx, dz);
    const az = Math.atan2(dx, dz);
    const azF = clamp3((az + Math.PI) / (Math.PI * 2), 0, 0.999999) * BODY_AZ_BINS;
    const a0 = Math.floor(azF);
    const a1 = (a0 + 1) % BODY_AZ_BINS;
    const tA = azF - a0;
    const r0 = bodyCoreRad[yb * BODY_AZ_BINS + a0];
    const r1 = bodyCoreRad[yb * BODY_AZ_BINS + a1];
    if (outRadInfo) {
      outRadInfo[0] = dx;
      outRadInfo[1] = dz;
      outRadInfo[2] = r;
    }
    if (r0 <= 5e-3 || r1 <= 5e-3) return -1;
    return r0 * (1 - tA) + r1 * tA - 3e-3;
  };
  const G = 64;
  const G2 = G * G;
  const G3 = G * G * G;
  const pad = 0.035;
  const minX = surface.boundsMin.x - pad;
  const minY = surface.boundsMin.y - pad;
  const minZ = surface.boundsMin.z - pad;
  const spanX = Math.max(0.12, surface.boundsMax.x - surface.boundsMin.x + pad * 2);
  const spanY = Math.max(0.12, surface.boundsMax.y - surface.boundsMin.y + pad * 2);
  const spanZ = Math.max(0.12, surface.boundsMax.z - surface.boundsMin.z + pad * 2);
  const stepX = spanX / G;
  const stepY = spanY / G;
  const stepZ = spanZ / G;
  const invStepX = 1 / stepX;
  const invStepY = 1 / stepY;
  const invStepZ = 1 / stepZ;
  const meanStep = (stepX + stepY + stepZ) / 3;
  const hitsXCoord = Array.from({ length: G2 }, () => []);
  const hitsXSign = Array.from({ length: G2 }, () => []);
  const hitsXKind = Array.from({ length: G2 }, () => []);
  const hitsZCoord = Array.from({ length: G2 }, () => []);
  const hitsZSign = Array.from({ length: G2 }, () => []);
  const hitsZKind = Array.from({ length: G2 }, () => []);
  const hitsYCoord = Array.from({ length: G2 }, () => []);
  const hitsYSign = Array.from({ length: G2 }, () => []);
  const hitsYKind = Array.from({ length: G2 }, () => []);
  for (let t = 0; t < totalTris; t++) {
    if (buriedInternalSkinMask[t]) continue;
    const s = samples[t];
    if (s.area < 1e-10) continue;
    const zId = triangleZoneIds[t];
    const isFalseSpill = falseSpillSkinMask[t] === 1;
    const isDermUnder = Boolean(
      !isFalseSpill && dermalUnderlayerMask && dermalUnderlayerMask[t] === 1
    );
    const wallKind = !isFalseSpill && (zId === -1 || zId === 3 || zId === 4 || isDermUnder) ? WALL_SKIN : WALL_HAIR_OR_CUFF;
    if (Math.abs(s.nx) > 1e-4) {
      const detX = (s.by - s.ay) * (s.cz - s.az) - (s.bz - s.az) * (s.cy - s.ay);
      if (Math.abs(detX) > 1e-10) {
        const invDet = 1 / detX;
        const tMinY = Math.min(s.ay, s.by, s.cy);
        const tMaxY = Math.max(s.ay, s.by, s.cy);
        const tMinZ = Math.min(s.az, s.bz, s.cz);
        const tMaxZ = Math.max(s.az, s.bz, s.cz);
        const iy0 = clamp3(Math.floor((tMinY - minY) * invStepY - 0.5), 0, G - 1);
        const iy1 = clamp3(Math.ceil((tMaxY - minY) * invStepY - 0.5), 0, G - 1);
        const iz0 = clamp3(Math.floor((tMinZ - minZ) * invStepZ - 0.5), 0, G - 1);
        const iz1 = clamp3(Math.ceil((tMaxZ - minZ) * invStepZ - 0.5), 0, G - 1);
        const sign = s.nx >= 0 ? 1 : -1;
        for (let iz = iz0; iz <= iz1; iz++) {
          const rz = minZ + (iz + 0.5) * stepZ;
          const dAz = rz - s.az;
          for (let iy = iy0; iy <= iy1; iy++) {
            const ry = minY + (iy + 0.5) * stepY;
            const dAy = ry - s.ay;
            const u = (dAy * (s.cz - s.az) - dAz * (s.cy - s.ay)) * invDet;
            if (u < -1e-5 || u > 1.00001) continue;
            const v = ((s.by - s.ay) * dAz - (s.bz - s.az) * dAy) * invDet;
            if (v < -1e-5 || u + v > 1.00001) continue;
            const xHit = s.ax + u * (s.bx - s.ax) + v * (s.cx - s.ax);
            const rIdx = iz * G + iy;
            hitsXCoord[rIdx].push(xHit);
            hitsXSign[rIdx].push(sign);
            hitsXKind[rIdx].push(wallKind);
          }
        }
      }
    }
    if (Math.abs(s.nz) > 1e-4) {
      const detZ = (s.bx - s.ax) * (s.cy - s.ay) - (s.by - s.ay) * (s.cx - s.ax);
      if (Math.abs(detZ) > 1e-10) {
        const invDet = 1 / detZ;
        const tMinX = Math.min(s.ax, s.bx, s.cx);
        const tMaxX = Math.max(s.ax, s.bx, s.cx);
        const tMinY = Math.min(s.ay, s.by, s.cy);
        const tMaxY = Math.max(s.ay, s.by, s.cy);
        const ix0 = clamp3(Math.floor((tMinX - minX) * invStepX - 0.5), 0, G - 1);
        const ix1 = clamp3(Math.ceil((tMaxX - minX) * invStepX - 0.5), 0, G - 1);
        const iy0 = clamp3(Math.floor((tMinY - minY) * invStepY - 0.5), 0, G - 1);
        const iy1 = clamp3(Math.ceil((tMaxY - minY) * invStepY - 0.5), 0, G - 1);
        const sign = s.nz >= 0 ? 1 : -1;
        for (let iy = iy0; iy <= iy1; iy++) {
          const ry = minY + (iy + 0.5) * stepY;
          const dAy = ry - s.ay;
          for (let ix = ix0; ix <= ix1; ix++) {
            const rx = minX + (ix + 0.5) * stepX;
            const dAx = rx - s.ax;
            const u = (dAx * (s.cy - s.ay) - dAy * (s.cx - s.ax)) * invDet;
            if (u < -1e-5 || u > 1.00001) continue;
            const v = ((s.bx - s.ax) * dAy - (s.by - s.ay) * dAx) * invDet;
            if (v < -1e-5 || u + v > 1.00001) continue;
            const zHit = s.az + u * (s.bz - s.az) + v * (s.cz - s.az);
            const rIdx = iy * G + ix;
            hitsZCoord[rIdx].push(zHit);
            hitsZSign[rIdx].push(sign);
            hitsZKind[rIdx].push(wallKind);
          }
        }
      }
    }
    if (Math.abs(s.ny) > 1e-4) {
      const detY = (s.bx - s.ax) * (s.cz - s.az) - (s.bz - s.az) * (s.cx - s.ax);
      if (Math.abs(detY) > 1e-10) {
        const invDet = 1 / detY;
        const tMinX = Math.min(s.ax, s.bx, s.cx);
        const tMaxX = Math.max(s.ax, s.bx, s.cx);
        const tMinZ = Math.min(s.az, s.bz, s.cz);
        const tMaxZ = Math.max(s.az, s.bz, s.cz);
        const ix0 = clamp3(Math.floor((tMinX - minX) * invStepX - 0.5), 0, G - 1);
        const ix1 = clamp3(Math.ceil((tMaxX - minX) * invStepX - 0.5), 0, G - 1);
        const iz0 = clamp3(Math.floor((tMinZ - minZ) * invStepZ - 0.5), 0, G - 1);
        const iz1 = clamp3(Math.ceil((tMaxZ - minZ) * invStepZ - 0.5), 0, G - 1);
        const sign = s.ny >= 0 ? 1 : -1;
        for (let iz = iz0; iz <= iz1; iz++) {
          const rz = minZ + (iz + 0.5) * stepZ;
          const dAz = rz - s.az;
          for (let ix = ix0; ix <= ix1; ix++) {
            const rx = minX + (ix + 0.5) * stepX;
            const dAx = rx - s.ax;
            const u = (dAx * (s.cz - s.az) - dAz * (s.cx - s.ax)) * invDet;
            if (u < -1e-5 || u > 1.00001) continue;
            const v = ((s.bx - s.ax) * dAz - (s.bz - s.az) * dAx) * invDet;
            if (v < -1e-5 || u + v > 1.00001) continue;
            const yHit = s.ay + u * (s.by - s.ay) + v * (s.cy - s.ay);
            const rIdx = iz * G + ix;
            hitsYCoord[rIdx].push(yHit);
            hitsYSign[rIdx].push(sign);
            hitsYKind[rIdx].push(wallKind);
          }
        }
      }
    }
  }
  const sortAndDedupRay = (coords, signs, kinds) => {
    const n = coords.length;
    if (n <= 1) return;
    for (let i = 1; i < n; i++) {
      const c = coords[i];
      const sg = signs[i];
      const kd = kinds[i];
      let j = i - 1;
      while (j >= 0 && coords[j] > c) {
        coords[j + 1] = coords[j];
        signs[j + 1] = signs[j];
        kinds[j + 1] = kinds[j];
        j--;
      }
      coords[j + 1] = c;
      signs[j + 1] = sg;
      kinds[j + 1] = kd;
    }
    let write = 1;
    for (let i = 1; i < n; i++) {
      if (coords[i] - coords[write - 1] < 18e-4 && signs[i] === signs[write - 1]) {
        if (kinds[i] === WALL_SKIN) {
          kinds[write - 1] = WALL_SKIN;
        }
        continue;
      }
      coords[write] = coords[i];
      signs[write] = signs[i];
      kinds[write] = kinds[i];
      write++;
    }
    coords.length = write;
    signs.length = write;
    kinds.length = write;
  };
  for (let r = 0; r < G2; r++) {
    sortAndDedupRay(hitsXCoord[r], hitsXSign[r], hitsXKind[r]);
    sortAndDedupRay(hitsZCoord[r], hitsZSign[r], hitsZKind[r]);
    sortAndDedupRay(hitsYCoord[r], hitsYSign[r], hitsYKind[r]);
  }
  const fullInsideGrid = new Uint8Array(G3);
  const bodyInsideGrid = new Uint8Array(G3);
  const hairInsideGrid = new Uint8Array(G3);
  const coreInfoScratch = new Float32Array(3);
  for (let iz = 0; iz < G; iz++) {
    for (let iy = 0; iy < G; iy++) {
      const cy = minY + (iy + 0.5) * stepY;
      const cz = minZ + (iz + 0.5) * stepZ;
      const rxIdx = iz * G + iy;
      const xCoords = hitsXCoord[rxIdx];
      const xSigns = hitsXSign[rxIdx];
      const xKinds = hitsXKind[rxIdx];
      const xLen = xCoords.length;
      for (let ix = 0; ix < G; ix++) {
        const cx = minX + (ix + 0.5) * stepX;
        let backVotes = 0;
        let frontVotes = 0;
        let skinBackVotes = 0;
        let hairBackVotes = 0;
        let frontSkinVotes = 0;
        let negXBack = false;
        let posXBack = false;
        let negXSkinBack = false;
        let posXSkinBack = false;
        let negXHairBack = false;
        let posXHairBack = false;
        if (xLen > 0) {
          let split = 0;
          while (split < xLen && xCoords[split] < cx) split++;
          if (split > 0) {
            const kd = xKinds[split - 1];
            if (xSigns[split - 1] < 0) {
              negXBack = true;
              backVotes++;
              if (kd === WALL_SKIN) {
                skinBackVotes++;
                negXSkinBack = true;
              } else {
                hairBackVotes++;
                negXHairBack = true;
              }
            } else {
              frontVotes++;
              if (kd === WALL_SKIN) frontSkinVotes++;
            }
          }
          if (split < xLen) {
            const kd = xKinds[split];
            if (xSigns[split] > 0) {
              posXBack = true;
              backVotes++;
              if (kd === WALL_SKIN) {
                skinBackVotes++;
                posXSkinBack = true;
              } else {
                hairBackVotes++;
                posXHairBack = true;
              }
            } else {
              frontVotes++;
              if (kd === WALL_SKIN) frontSkinVotes++;
            }
          }
        }
        let negZBack = false;
        let posZBack = false;
        let negZSkinBack = false;
        let posZSkinBack = false;
        let negZHairBack = false;
        let posZHairBack = false;
        const rzIdx = iy * G + ix;
        const zCoords = hitsZCoord[rzIdx];
        const zSigns = hitsZSign[rzIdx];
        const zKinds = hitsZKind[rzIdx];
        const zLen = zCoords.length;
        if (zLen > 0) {
          let split = 0;
          while (split < zLen && zCoords[split] < cz) split++;
          if (split > 0) {
            const kd = zKinds[split - 1];
            if (zSigns[split - 1] < 0) {
              negZBack = true;
              backVotes++;
              if (kd === WALL_SKIN) {
                skinBackVotes++;
                negZSkinBack = true;
              } else {
                hairBackVotes++;
                negZHairBack = true;
              }
            } else {
              frontVotes++;
              if (kd === WALL_SKIN) frontSkinVotes++;
            }
          }
          if (split < zLen) {
            const kd = zKinds[split];
            if (zSigns[split] > 0) {
              posZBack = true;
              backVotes++;
              if (kd === WALL_SKIN) {
                skinBackVotes++;
                posZSkinBack = true;
              } else {
                hairBackVotes++;
                posZHairBack = true;
              }
            } else {
              frontVotes++;
              if (kd === WALL_SKIN) frontSkinVotes++;
            }
          }
        }
        const ryIdx = iz * G + ix;
        const yCoords = hitsYCoord[ryIdx];
        const ySigns = hitsYSign[ryIdx];
        const yKinds = hitsYKind[ryIdx];
        const yLen = yCoords.length;
        if (yLen > 0) {
          let split = 0;
          while (split < yLen && yCoords[split] <= cy) split++;
          if (split < yLen) {
            const kd = yKinds[split];
            if (ySigns[split] > 0) {
              backVotes++;
              if (kd === WALL_SKIN) skinBackVotes++;
              else hairBackVotes++;
            } else {
              frontVotes++;
              if (kd === WALL_SKIN) frontSkinVotes++;
            }
          }
        }
        const enclosedHoriz = negXBack && posXBack || negZBack && posZBack;
        const enclosedSkinHoriz = negXSkinBack && posXSkinBack || negZSkinBack && posZSkinBack;
        const enclosedHairHoriz = negXHairBack && posXHairBack || negZHairBack && posZHairBack;
        if (backVotes >= 3 && backVotes > frontVotes && enclosedHoriz) {
          const vIdx = iz * G2 + iy * G + ix;
          fullInsideGrid[vIdx] = 1;
          let isBodyInterior = false;
          if (enclosedSkinHoriz && skinBackVotes > frontSkinVotes || frontSkinVotes === 0 && skinBackVotes >= 2) {
            isBodyInterior = true;
          } else if (frontSkinVotes === 0 && cy > chinY) {
            const cdx = (cx - cranCx) / cranRx;
            const cdy = (cy - cranCy) / cranRy;
            const cdz = (cz - cranCz) / cranRz;
            if (cdx * cdx + cdy * cdy + cdz * cdz < 0.84 * 0.84) {
              isBodyInterior = true;
            }
          } else if (frontSkinVotes === 0 && skinBackVotes >= 1) {
            const coreR = queryBodyCoreRadiusAt(
              cx,
              cy,
              cz,
              coreInfoScratch
            );
            if (coreR > 8e-3 && coreInfoScratch[2] < coreR - 3e-3) {
              isBodyInterior = true;
            }
          }
          if (isBodyInterior) {
            bodyInsideGrid[vIdx] = 1;
          }
          if (enclosedHairHoriz || !isBodyInterior && hairBackVotes >= 2) {
            hairInsideGrid[vIdx] = 1;
          }
        }
      }
    }
  }
  const fullMeshDepthGrid = buildChamferDepthGrid(
    fullInsideGrid,
    G,
    stepX,
    stepY,
    stepZ
  );
  const bodyDepthGrid = buildChamferDepthGrid(
    bodyInsideGrid,
    G,
    stepX,
    stepY,
    stepZ
  );
  const hairDepthGrid = buildChamferDepthGrid(
    hairInsideGrid,
    G,
    stepX,
    stepY,
    stepZ
  );
  const sampleDepthGridTrilinear = (grid, x, y, z, outGrad) => {
    const fx = (x - minX) * invStepX - 0.5;
    const fy = (y - minY) * invStepY - 0.5;
    const fz = (z - minZ) * invStepZ - 0.5;
    if (fx < 0 || fy < 0 || fz < 0 || fx >= G - 1 || fy >= G - 1 || fz >= G - 1) {
      if (outGrad) {
        outGrad[0] = 0;
        outGrad[1] = 1;
        outGrad[2] = 0;
      }
      return 0;
    }
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const iz = Math.floor(fz);
    const tx = fx - ix;
    const ty = fy - iy;
    const tz = fz - iz;
    const c000 = grid[iz * G2 + iy * G + ix];
    const c100 = grid[iz * G2 + iy * G + ix + 1];
    const c010 = grid[iz * G2 + (iy + 1) * G + ix];
    const c110 = grid[iz * G2 + (iy + 1) * G + ix + 1];
    const c001 = grid[(iz + 1) * G2 + iy * G + ix];
    const c101 = grid[(iz + 1) * G2 + iy * G + ix + 1];
    const c011 = grid[(iz + 1) * G2 + (iy + 1) * G + ix];
    const c111 = grid[(iz + 1) * G2 + (iy + 1) * G + ix + 1];
    const c00 = c000 * (1 - tx) + c100 * tx;
    const c10 = c010 * (1 - tx) + c110 * tx;
    const c01 = c001 * (1 - tx) + c101 * tx;
    const c11 = c011 * (1 - tx) + c111 * tx;
    const c0 = c00 * (1 - ty) + c10 * ty;
    const c1 = c01 * (1 - ty) + c11 * ty;
    const depth = c0 * (1 - tz) + c1 * tz;
    if (outGrad && depth > 1e-5) {
      const ixM = Math.max(0, ix - 1);
      const ixP = Math.min(G - 1, ix + 2);
      const iyM = Math.max(0, iy - 1);
      const iyP = Math.min(G - 1, iy + 2);
      const izM = Math.max(0, iz - 1);
      const izP = Math.min(G - 1, iz + 2);
      const gx = grid[iz * G2 + iy * G + ixM] - grid[iz * G2 + iy * G + ixP];
      const gy = grid[iz * G2 + iyM * G + ix] - grid[iz * G2 + iyP * G + ix];
      const gz = grid[izM * G2 + iy * G + ix] - grid[izP * G2 + iy * G + ix];
      const gl = Math.hypot(gx, gy, gz);
      if (gl > 1e-6) {
        outGrad[0] = gx / gl;
        outGrad[1] = gy / gl;
        outGrad[2] = gz / gl;
      } else {
        const rdx = x - noseX;
        const rdz = z - surface.center.z;
        const rl = Math.hypot(rdx, rdz) || 1;
        outGrad[0] = rdx / rl;
        outGrad[1] = 0;
        outGrad[2] = rdz / rl;
      }
    }
    return depth;
  };
  const dermCell = 0.055;
  const invDermCell = 1 / dermCell;
  const dermHead = new Int32Array(HASH_BUCKETS).fill(-1);
  const dermNext = new Int32Array(activeSampleIndices.length).fill(-1);
  let hasDermCap = false;
  for (let i = 0; i < activeSampleIndices.length; i++) {
    if (sampleGroupIds[i] !== 0) continue;
    const triIdx = activeSampleIndices[i];
    if (detachedHairMask && detachedHairMask[triIdx] === 1) continue;
    const ry = inferredRootPositions[i * 3 + 1];
    if (ry < chinY) continue;
    const rx = inferredRootPositions[i * 3];
    const rz = inferredRootPositions[i * 3 + 2];
    const cdx = (rx - cranCx) / cranRx;
    const cdy = (ry - cranCy) / cranRy;
    const cdz = (rz - cranCz) / cranRz;
    if (cdx * cdx + cdy * cdy + cdz * cdz > 1.22 * 1.22) continue;
    const h = hashCell3D(
      Math.floor(rx * invDermCell),
      Math.floor(ry * invDermCell),
      Math.floor(rz * invDermCell)
    );
    dermNext[i] = dermHead[h];
    dermHead[h] = i;
    hasDermCap = true;
  }
  const baryScratch = new Float32Array(6);
  const gradScratch = new Float32Array(3);
  const fullGradScratch = new Float32Array(3);
  const isNearHairOrCuffMesh = (px, py, pz, maxDist) => {
    const maxD2 = maxDist * maxDist;
    const gx = Math.floor(px * invSupportCell);
    const gy = Math.floor(py * invSupportCell);
    const gz = Math.floor(pz * invSupportCell);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          let ni = supportHead[hashCell3D(gx + dx, gy + dy, gz + dz)];
          while (ni !== -1) {
            const t = supportNodeTri[ni];
            if (closestPointOnTriangleBary(
              px,
              py,
              pz,
              samples[t],
              baryScratch
            ) <= maxD2) {
              return true;
            }
            ni = supportNodeNext[ni];
          }
        }
      }
    }
    return false;
  };
  const queryInteriorPenetration = (x, y, z, pIdx, tNorm, groupId, outPushDir) => {
    const bodyDepth = sampleDepthGridTrilinear(
      bodyDepthGrid,
      x,
      y,
      z,
      gradScratch
    );
    const hairDepth = sampleDepthGridTrilinear(hairDepthGrid, x, y, z);
    let maxPen = 0;
    let pushX = gradScratch[0];
    let pushY = gradScratch[1];
    let pushZ = gradScratch[2];
    const isRootZone = pIdx <= 1 || tNorm < 0.16;
    const inFrontFaceSkinBox = Math.abs(x - cranCx) <= faceUnit * 0.42 && y >= chinY - faceUnit * 0.02 && z > cranCz - cranRz * 0.25;
    const inSculptedHairLock = groupId === 0 && !inFrontFaceSkinBox && (hairDepth > 1e-3 || y < chinY + faceUnit * 0.03 && (!volume.isExteriorOpenAirPoint || !volume.isExteriorOpenAirPoint(x, y, z)) && isNearHairOrCuffMesh(x, y, z, Math.max(0.02, meanStep * 0.7)));
    if (skinCount > 0 && (groupId === 0 || !isRootZone) && !inSculptedHairLock) {
      const gx = Math.floor(x * invSkinCell);
      const gy = Math.floor(y * invSkinCell);
      const gz = Math.floor(z * invSkinCell);
      let bestIdx = -1;
      let bestD2 = groupId === 0 ? 0.042 * 0.042 : 0.016 * 0.016;
      let bestU = 1;
      let bestV = 0;
      let bestW = 0;
      let bestQx = 0;
      let bestQy = 0;
      let bestQz = 0;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            let si = skinHead[hashCell3D(gx + dx, gy + dy, gz + dz)];
            while (si !== -1) {
              const t = skinTris[si];
              if (groupId !== 0 && triangleZoneIds[t] !== -1) {
                si = skinNext[si];
                continue;
              }
              const d2 = closestPointOnTriangleBary(
                x,
                y,
                z,
                samples[t],
                baryScratch
              );
              if (d2 < bestD2) {
                bestD2 = d2;
                bestIdx = t;
                bestU = baryScratch[0];
                bestV = baryScratch[1];
                bestW = baryScratch[2];
                bestQx = baryScratch[3];
                bestQy = baryScratch[4];
                bestQz = baryScratch[5];
              }
              si = skinNext[si];
            }
          }
        }
      }
      if (bestIdx !== -1) {
        const wA = triWeldedIndices[bestIdx * 3] * 3;
        const wB = triWeldedIndices[bestIdx * 3 + 1] * 3;
        const wC = triWeldedIndices[bestIdx * 3 + 2] * 3;
        let pnx = skinVertNormals[wA] * bestU + skinVertNormals[wB] * bestV + skinVertNormals[wC] * bestW;
        let pny = skinVertNormals[wA + 1] * bestU + skinVertNormals[wB + 1] * bestV + skinVertNormals[wC + 1] * bestW;
        let pnz = skinVertNormals[wA + 2] * bestU + skinVertNormals[wB + 2] * bestV + skinVertNormals[wC + 2] * bestW;
        const pnl = Math.hypot(pnx, pny, pnz);
        if (pnl > 1e-6) {
          pnx /= pnl;
          pny /= pnl;
          pnz /= pnl;
        } else {
          const st = samples[bestIdx];
          pnx = st.pnx;
          pny = st.pny;
          pnz = st.pnz;
        }
        const rdx = x - bestQx;
        const rdy = y - bestQy;
        const rdz = z - bestQz;
        const signed = rdx * pnx + rdy * pny + rdz * pnz;
        const tangSq = Math.max(0, bestD2 - signed * signed);
        const maxTang = groupId !== 0 ? Math.max(45e-4, 2.2 * mmFacial) : hairDepth > meanStep * 0.18 ? 45e-4 : bodyDepth > meanStep * 0.35 ? 0.032 : y < chinY + faceUnit * 0.04 ? 0.011 : 55e-4;
        const allow = groupId === 0 ? isRootZone && y >= chinY - faceUnit * 0.02 ? 45e-4 : 14e-4 : Math.max(22e-4, 1.5 * mmFacial);
        if (tangSq <= maxTang * maxTang && signed < -allow) {
          const skinPen = -signed - allow;
          if (skinPen > maxPen) {
            maxPen = skinPen;
            pushX = pnx;
            pushY = pny;
            pushZ = pnz;
          }
        }
      }
    }
    if ((groupId === 0 || groupId === 2 && !isRootZone) && bodyDepth > 1e-3 && !inSculptedHairLock && hairDepth <= 1e-3 && y >= bodyMinY && y <= bodyTopY) {
      const coreR = queryBodyCoreRadiusAt(x, y, z, coreInfoScratch);
      const r = coreInfoScratch[2];
      if (coreR > 5e-3 && r < coreR) {
        const bodyPen = Math.min(coreR - r, Math.max(bodyDepth, coreR - r));
        if (bodyPen > maxPen) {
          maxPen = bodyPen;
          if (r > 1e-5) {
            pushX = coreInfoScratch[0] / r;
            pushY = 0;
            pushZ = coreInfoScratch[1] / r;
          }
        }
      }
    }
    const deepCavityThresh = groupId === 0 ? 0.024 : Math.max(0.035, faceUnit * 0.145);
    if ((groupId === 0 ? y < chinY + faceUnit * 0.03 && !inSculptedHairLock && hairDepth <= 1e-3 : groupId !== 1 && !isRootZone) && bodyDepth > deepCavityThresh) {
      const deepCavityPen = bodyDepth - (deepCavityThresh - 4e-3);
      if (deepCavityPen > maxPen) {
        maxPen = deepCavityPen;
        pushX = gradScratch[0];
        pushY = gradScratch[1];
        pushZ = gradScratch[2];
      }
    }
    if (hasDermCap && groupId === 0 && pIdx >= 2 && tNorm >= 0.14 && y >= chinY) {
      const cdx = (x - cranCx) / cranRx;
      const cdy = (y - cranCy) / cranRy;
      const cdz = (z - cranCz) / cranRz;
      if (cdx * cdx + cdy * cdy + cdz * cdz < 0.84 * 0.84) {
        const fullDepth = sampleDepthGridTrilinear(
          fullMeshDepthGrid,
          x,
          y,
          z,
          fullGradScratch
        );
        const dermPenFloor = Math.max(0.024, faceUnit * 0.055);
        if (fullDepth > dermPenFloor) {
          const gx = Math.floor(x * invDermCell);
          const gy = Math.floor(y * invDermCell);
          const gz = Math.floor(z * invDermCell);
          let bestI = -1;
          let bestD2 = 0.056 * 0.056;
          for (let dz = -1; dz <= 1; dz++) {
            for (let dy = -1; dy <= 1; dy++) {
              for (let dx = -1; dx <= 1; dx++) {
                let ai = dermHead[hashCell3D(gx + dx, gy + dy, gz + dz)];
                while (ai !== -1) {
                  const rx = x - inferredRootPositions[ai * 3];
                  const ry = y - inferredRootPositions[ai * 3 + 1];
                  const rz = z - inferredRootPositions[ai * 3 + 2];
                  const d2 = rx * rx + ry * ry + rz * rz;
                  if (d2 < bestD2) {
                    bestD2 = d2;
                    bestI = ai;
                  }
                  ai = dermNext[ai];
                }
              }
            }
          }
          if (bestI !== -1) {
            const enx = inferredRootNormals[bestI * 3];
            const eny = inferredRootNormals[bestI * 3 + 1];
            const enz = inferredRootNormals[bestI * 3 + 2];
            const signedDerm = (x - inferredRootPositions[bestI * 3]) * enx + (y - inferredRootPositions[bestI * 3 + 1]) * eny + (z - inferredRootPositions[bestI * 3 + 2]) * enz;
            if (signedDerm < -dermPenFloor) {
              const skullPen = -signedDerm - dermPenFloor * 0.85;
              if (skullPen > maxPen) {
                maxPen = skullPen;
                pushX = enx;
                pushY = eny;
                pushZ = enz;
              }
            }
          }
        }
      }
    }
    if (Math.abs(x - cranCx) <= faceUnit * 0.38 && y >= chinY + faceUnit * 0.02 && y <= noseY + faceUnit * 0.04 && z > cranCz - cranRz * 0.28) {
      const faceBarrierZ = semantics.getFaceSkinBarrierZ(x, y);
      if (Number.isFinite(faceBarrierZ)) {
        const oralAllowance = groupId !== 0 && isRootZone ? Math.max(45e-4, 3.6 * mmFacial) : Math.max(3e-3, 2.6 * mmFacial);
        if (z < faceBarrierZ - oralAllowance) {
          const oralPen = faceBarrierZ - oralAllowance - z;
          if (oralPen > maxPen) {
            maxPen = oralPen;
            pushX = 0;
            pushY = 0;
            pushZ = 1;
          }
        }
      }
    }
    outPushDir[0] = pushX;
    outPushDir[1] = pushY;
    outPushDir[2] = pushZ;
    return maxPen;
  };
  const defaultCuffAxialPad = Math.max(0.032, faceUnit * 0.068);
  const isInsideCuffChannel = (px, py, pz, axialPad = defaultCuffAxialPad, radialScale = 1.25) => {
    for (let ci = 0; ci < cuffs.length; ci++) {
      const cuff = cuffs[ci];
      if (py < cuff.minY - axialPad || py > cuff.maxY + axialPad) continue;
      const rcx = px - cuff.center[0];
      const rcy = py - cuff.center[1];
      const rcz = pz - cuff.center[2];
      const axProj = rcx * cuff.axis[0] + rcy * cuff.axis[1] + rcz * cuff.axis[2];
      const halfSpan = Math.max(0.012, (cuff.maxY - cuff.minY) * 0.82) + axialPad;
      if (Math.abs(axProj) > halfSpan) continue;
      const radX = rcx - axProj * cuff.axis[0];
      const radY = rcy - axProj * cuff.axis[1];
      const radZ = rcz - axProj * cuff.axis[2];
      const radDist = Math.hypot(radX, radY, radZ);
      if (radDist <= cuff.outerRadius * radialScale + 6e-3) {
        return true;
      }
    }
    return false;
  };
  const doesSegmentPassCuff = (ax, ay, az, bx, by, bz) => {
    if (cuffs.length === 0) return false;
    const segMinY = Math.min(ay, by) - defaultCuffAxialPad;
    const segMaxY = Math.max(ay, by) + defaultCuffAxialPad;
    const dy = by - ay;
    for (let ci = 0; ci < cuffs.length; ci++) {
      const cuff = cuffs[ci];
      if (segMaxY < cuff.minY || segMinY > cuff.maxY) continue;
      const tY = Math.abs(dy) > 1e-6 ? clamp3((cuff.center[1] - ay) / dy, 0, 1) : 0.5;
      for (let s = 0; s < 5; s++) {
        const t = s === 0 ? tY : s * 0.2 - 0.05;
        const tc = clamp3(t, 0, 1);
        const qx = ax + (bx - ax) * tc;
        const qy = ay + (by - ay) * tc;
        const qz = az + (bz - az) * tc;
        if (isInsideCuffChannel(qx, qy, qz, defaultCuffAxialPad, 1.3)) {
          return true;
        }
      }
    }
    return false;
  };
  const supportHitInfo = new Float32Array(2);
  const queryNearestHairOrCuffSupport = (px, py, pz, maxDist) => {
    let bestD2 = maxDist * maxDist;
    let bestTri = -1;
    const gx = Math.floor(px * invSupportCell);
    const gy = Math.floor(py * invSupportCell);
    const gz = Math.floor(pz * invSupportCell);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          let ni = supportHead[hashCell3D(gx + dx, gy + dy, gz + dz)];
          while (ni !== -1) {
            const t = supportNodeTri[ni];
            const d2 = closestPointOnTriangleBary(
              px,
              py,
              pz,
              samples[t],
              baryScratch
            );
            if (d2 < bestD2) {
              bestD2 = d2;
              bestTri = t;
            }
            ni = supportNodeNext[ni];
          }
        }
      }
    }
    supportHitInfo[0] = bestD2;
    if (bestTri === -1) {
      supportHitInfo[1] = -1;
    } else if (triangleZoneIds[bestTri] === -2 || falseSpillSkinMask[bestTri] === 1 && isInsideCuffChannel(px, py, pz, 0.02, 1.6)) {
      supportHitInfo[1] = 2;
    } else if (detachedHairMask && detachedHairMask[bestTri] === 1) {
      supportHitInfo[1] = 1;
    } else {
      supportHitInfo[1] = 0;
    }
  };
  const maxSupportSurfDist = Math.max(0.022, faceUnit * 0.088);
  const maxSupportSurfSq = maxSupportSurfDist * maxSupportSurfDist;
  const minTrueBridgeAirRun = Math.max(0.024, faceUnit * 0.095);
  const minBridgeChordDist = Math.max(0.032, faceUnit * 0.13);
  const minBridgeChordSq = minBridgeChordDist * minBridgeChordDist;
  const longSingleSegJumpDist = Math.max(0.075, faceUnit * 0.24);
  const longSingleSegJumpSq = longSingleSegJumpDist * longSingleSegJumpDist;
  const minTrimmedPrefixArc = Math.max(0.028, faceUnit * 0.12);
  const keepMask = new Uint8Array(S).fill(1);
  const pos = cloud.positions;
  const segments = P - 1;
  const pushDir = new Float32Array(3);
  const segLengths = new Float32Array(segments);
  const vertAdjusted = new Uint8Array(P);
  const ptSupported = new Uint8Array(P);
  const ptCuff = new Uint8Array(P);
  const ptDomain = new Int8Array(P);
  const segCuffPass = new Uint8Array(segments);
  let culledCount = 0;
  for (let sIdx = 0; sIdx < S; sIdx++) {
    const groupId = cloud.strandGroupIds[sIdx];
    const base = sIdx * P * 3;
    const rx = pos[base];
    const ry = pos[base + 1];
    const rz = pos[base + 2];
    const rootPen = queryInteriorPenetration(rx, ry, rz, 0, 0, groupId, pushDir);
    const facialRootCullThresh = Math.max(4e-3, 2.6 * mmFacial);
    const inAnteriorOralRootBox = Math.abs(rx - cranCx) <= faceUnit * 0.38 && ry >= chinY + faceUnit * 0.02 && ry <= noseY + faceUnit * 0.04 && rz > cranCz - cranRz * 0.28;
    const cranialRootCullThresh = Math.max(0.028, faceUnit * 0.062);
    if (groupId === 0 && ry < chinY - faceUnit * 0.02 && rootPen > 3e-3 || groupId === 0 && inAnteriorOralRootBox && rootPen > 45e-4 || groupId === 0 && rootPen > cranialRootCullThresh || groupId !== 0 && rootPen > facialRootCullThresh) {
      keepMask[sIdx] = 0;
      culledCount++;
      continue;
    }
    if (groupId === 0 && rootPen > 1e-3 && ry >= chinY - faceUnit * 0.02 && !inAnteriorOralRootBox) {
      pos[base] += pushDir[0] * (rootPen + 8e-4);
      pos[base + 1] += pushDir[1] * (rootPen + 8e-4);
      pos[base + 2] += pushDir[2] * (rootPen + 8e-4);
    }
    if (groupId === 0) {
      let cuffAdjusted = false;
      if (cuffs.length > 0) {
        for (let p = 1; p < P; p++) {
          const idx = base + p * 3;
          const px = pos[idx];
          const py = pos[idx + 1];
          const pz = pos[idx + 2];
          for (let ci = 0; ci < cuffs.length; ci++) {
            const cuff = cuffs[ci];
            if (py < cuff.minY - 15e-4 || py > cuff.maxY + 15e-4) continue;
            const rcx = px - cuff.center[0];
            const rcy = py - cuff.center[1];
            const rcz = pz - cuff.center[2];
            const axProj = rcx * cuff.axis[0] + rcy * cuff.axis[1] + rcz * cuff.axis[2];
            const radX = rcx - axProj * cuff.axis[0];
            const radY = rcy - axProj * cuff.axis[1];
            const radZ = rcz - axProj * cuff.axis[2];
            const radDist = Math.hypot(radX, radY, radZ);
            if (radDist > cuff.outerRadius * 1.02 && radDist <= cuff.outerRadius * 1.38 + 8e-3) {
              const maxR = Math.max(35e-4, cuff.outerRadius * 0.96);
              const sClamp = maxR / radDist;
              pos[idx] = cuff.center[0] + axProj * cuff.axis[0] + radX * sClamp;
              pos[idx + 1] = cuff.center[1] + axProj * cuff.axis[1] + radY * sClamp;
              pos[idx + 2] = cuff.center[2] + axProj * cuff.axis[2] + radZ * sClamp;
              cuffAdjusted = true;
            }
          }
        }
      }
      if (volume.isEmptyExteriorAirBetween) {
        const checkExtOpenAir = volume.isExteriorOpenAirPoint;
        const clearAirSurfDist = Math.max(0.028, faceUnit * 0.115);
        const clearAirSurfSq = clearAirSurfDist * clearAirSurfDist;
        for (let p2 = 0; p2 < P; p2++) {
          const idx = base + p2 * 3;
          const px = pos[idx];
          const py = pos[idx + 1];
          const pz = pos[idx + 2];
          if (p2 < segments) {
            segCuffPass[p2] = doesSegmentPassCuff(
              px,
              py,
              pz,
              pos[idx + 3],
              pos[idx + 4],
              pos[idx + 5]
            ) ? 1 : 0;
          }
          const inCuff = isInsideCuffChannel(px, py, pz);
          ptCuff[p2] = inCuff ? 1 : 0;
          if (inCuff) {
            ptSupported[p2] = 1;
            ptDomain[p2] = 2;
          } else {
            const insideWatertightHairShell = checkExtOpenAir !== void 0 && !checkExtOpenAir(px, py, pz) && sampleDepthGridTrilinear(bodyDepthGrid, px, py, pz) <= 2e-3;
            const hDepth = sampleDepthGridTrilinear(hairDepthGrid, px, py, pz);
            queryNearestHairOrCuffSupport(
              px,
              py,
              pz,
              Math.max(0.036, maxSupportSurfDist * 1.9)
            );
            ptDomain[p2] = supportHitInfo[1];
            ptSupported[p2] = insideWatertightHairShell || hDepth > 5e-4 || supportHitInfo[1] >= 0 && supportHitInfo[0] <= maxSupportSurfSq ? 1 : 0;
          }
        }
        const isPointInClearOpenAir = (px, py, pz) => {
          if (isInsideCuffChannel(px, py, pz)) return false;
          if (checkExtOpenAir !== void 0 && !checkExtOpenAir(px, py, pz)) {
            return false;
          }
          if (sampleDepthGridTrilinear(hairDepthGrid, px, py, pz) > 4e-4) {
            return false;
          }
          queryNearestHairOrCuffSupport(px, py, pz, clearAirSurfDist);
          return supportHitInfo[1] < 0 || supportHitInfo[0] > clearAirSurfSq;
        };
        const measureSegmentOpenAirRun = (ax, ay, az, bx, by, bz) => {
          const segLen = Math.hypot(bx - ax, by - ay, bz - az);
          if (segLen <= 1e-6) return 0;
          let airHits = 0;
          const SAMPLES = 4;
          for (let s = 1; s <= SAMPLES; s++) {
            const t = s / (SAMPLES + 1);
            if (isPointInClearOpenAir(
              ax + (bx - ax) * t,
              ay + (by - ay) * t,
              az + (bz - az) * t
            )) {
              airHits++;
            }
          }
          return segLen * (airHits / SAMPLES);
        };
        let bridgeCutP = -1;
        let bridgeAirLen = 0;
        let p = 1;
        while (p < P) {
          if (!ptSupported[p]) {
            const pLeave = p - 1;
            let pEndAir = p;
            while (pEndAir + 1 < P && !ptSupported[pEndAir + 1]) {
              pEndAir++;
            }
            const pLand = pEndAir + 1;
            if (pLand < P && (ptSupported[pLeave] || pLeave === 0) && ptSupported[pLand]) {
              let passedCuff = Boolean(ptCuff[pLeave] || ptCuff[pLand]);
              let polyOpenAirLen = 0;
              for (let k = pLeave; k < pLand; k++) {
                if (segCuffPass[k] || ptCuff[k]) {
                  passedCuff = true;
                  break;
                }
                const k0 = base + k * 3;
                const k1 = k0 + 3;
                polyOpenAirLen += measureSegmentOpenAirRun(
                  pos[k0],
                  pos[k0 + 1],
                  pos[k0 + 2],
                  pos[k1],
                  pos[k1 + 1],
                  pos[k1 + 2]
                );
              }
              if (!passedCuff && polyOpenAirLen >= minTrueBridgeAirRun) {
                const sx0 = pos[base + pLeave * 3];
                const sy0 = pos[base + pLeave * 3 + 1];
                const sz0 = pos[base + pLeave * 3 + 2];
                const lx = pos[base + pLand * 3];
                const ly = pos[base + pLand * 3 + 1];
                const lz = pos[base + pLand * 3 + 2];
                const horizJump = Math.hypot(lx - sx0, lz - sz0);
                const vertDrop = sy0 - ly;
                const domA = ptDomain[pLeave];
                const domB = ptDomain[pLand];
                const domainChanged = domA === 0 && domB === 1 || domA === 1 && domB === 0;
                const crossedMidlineGap = (sx0 - noseX) * (lx - noseX) < -4e-4 && Math.abs(lx - sx0) > faceUnit * 0.16;
                const isCrossGapBridge = vertDrop <= 15e-4 || crossedMidlineGap || (domainChanged ? horizJump > 0.52 * vertDrop : horizJump > 0.65 * vertDrop);
                const chordD2 = (lx - sx0) * (lx - sx0) + (ly - sy0) * (ly - sy0) + (lz - sz0) * (lz - sz0);
                if (isCrossGapBridge && chordD2 >= minBridgeChordSq && volume.isEmptyExteriorAirBetween(
                  sx0,
                  sy0,
                  sz0,
                  lx,
                  ly,
                  lz,
                  minTrueBridgeAirRun
                )) {
                  bridgeCutP = p;
                  bridgeAirLen = polyOpenAirLen;
                  break;
                }
              }
            }
            p = pEndAir + 1;
            continue;
          }
          if (ptSupported[p - 1] && !segCuffPass[p - 1] && !ptCuff[p - 1] && !ptCuff[p]) {
            const i0 = base + (p - 1) * 3;
            const i1 = base + p * 3;
            const ax = pos[i0];
            const ay = pos[i0 + 1];
            const az = pos[i0 + 2];
            const bx = pos[i1];
            const by = pos[i1 + 1];
            const bz = pos[i1 + 2];
            const segD2 = (bx - ax) * (bx - ax) + (by - ay) * (by - ay) + (bz - az) * (bz - az);
            const domA = ptDomain[p - 1];
            const domB = ptDomain[p];
            const domainChanged = domA === 0 && domB === 1 || domA === 1 && domB === 0;
            const crossedMidlineGap = (ax - noseX) * (bx - noseX) < -4e-4 && Math.abs(bx - ax) > faceUnit * 0.18;
            if (segD2 >= minBridgeChordSq && (domainChanged || crossedMidlineGap || segD2 >= longSingleSegJumpSq)) {
              const horizJump = Math.hypot(bx - ax, bz - az);
              const vertDrop = ay - by;
              const isCrossGapBridge = vertDrop <= 15e-4 || crossedMidlineGap || (domainChanged ? horizJump > 0.52 * vertDrop : horizJump > 0.95 * vertDrop);
              const segAirRun = measureSegmentOpenAirRun(ax, ay, az, bx, by, bz);
              if (isCrossGapBridge && segAirRun >= minTrueBridgeAirRun * 0.75 && volume.isEmptyExteriorAirBetween(
                ax,
                ay,
                az,
                bx,
                by,
                bz,
                minTrueBridgeAirRun
              )) {
                bridgeCutP = p;
                bridgeAirLen = segAirRun;
                break;
              }
            }
          }
          p++;
        }
        if (bridgeCutP > 0) {
          let prefixArc = 0;
          for (let k = 1; k < bridgeCutP; k++) {
            const k0 = base + (k - 1) * 3;
            const k1 = base + k * 3;
            prefixArc += Math.hypot(
              pos[k1] - pos[k0],
              pos[k1 + 1] - pos[k0 + 1],
              pos[k1 + 2] - pos[k0 + 2]
            );
          }
          if (bridgeCutP <= Math.max(5, Math.floor(P * 0.25)) || prefixArc < minTrimmedPrefixArc || bridgeAirLen > prefixArc * 1.1) {
            keepMask[sIdx] = 0;
            culledCount++;
            continue;
          }
          const validCount = bridgeCutP;
          const prefixCopy = new Float32Array(validCount * 3);
          prefixCopy.set(pos.subarray(base, base + validCount * 3));
          for (let q = 1; q < P; q++) {
            const u = q / segments * (validCount - 1);
            const k0 = Math.min(validCount - 1, Math.floor(u));
            const k1 = Math.min(validCount - 1, k0 + 1);
            const f = u - k0;
            const inv = 1 - f;
            pos[base + q * 3] = prefixCopy[k0 * 3] * inv + prefixCopy[k1 * 3] * f;
            pos[base + q * 3 + 1] = prefixCopy[k0 * 3 + 1] * inv + prefixCopy[k1 * 3 + 1] * f;
            pos[base + q * 3 + 2] = prefixCopy[k0 * 3 + 2] * inv + prefixCopy[k1 * 3 + 2] * f;
          }
          cuffAdjusted = true;
        }
      }
      if (cuffAdjusted) {
        recomputeStrandBishopFrame(cloud, sIdx);
      }
    }
    let maxShaftPen = 0;
    let penVertCount = 0;
    vertAdjusted.fill(0);
    for (let p = 1; p < P; p++) {
      const idx = base + p * 3;
      const tNorm = p / segments;
      const px = pos[idx];
      const py = pos[idx + 1];
      const pz = pos[idx + 2];
      const pen = queryInteriorPenetration(
        px,
        py,
        pz,
        p,
        tNorm,
        groupId,
        pushDir
      );
      if (pen > maxShaftPen) maxShaftPen = pen;
      if (p >= 2 && pen > 75e-4) penVertCount++;
      const mx = 0.5 * (pos[idx - 3] + px);
      const my = 0.5 * (pos[idx - 2] + py);
      const mz = 0.5 * (pos[idx - 1] + pz);
      const midPen = queryInteriorPenetration(
        mx,
        my,
        mz,
        p,
        (p - 0.5) / segments,
        groupId,
        pushDir
      );
      if (midPen > maxShaftPen) maxShaftPen = midPen;
      if (p >= 2 && midPen > 85e-4 && pen <= 75e-4) penVertCount++;
    }
    if (maxShaftPen <= 5e-4) {
      continue;
    }
    const shaftVerts = Math.max(1, P - 2);
    const penFraction = penVertCount / shaftVerts;
    if (groupId === 0 ? maxShaftPen > 0.0185 || penFraction >= 0.25 : maxShaftPen > Math.max(0.024, 5.5 * mmFacial)) {
      keepMask[sIdx] = 0;
      culledCount++;
      continue;
    }
    for (let p = 0; p < segments; p++) {
      const i0 = base + p * 3;
      const i1 = i0 + 3;
      segLengths[p] = Math.hypot(
        pos[i1] - pos[i0],
        pos[i1 + 1] - pos[i0 + 1],
        pos[i1 + 2] - pos[i0 + 2]
      );
    }
    const projectSkin = groupId === 0 ? volume.projectOutsideMannequinSkin : void 0;
    const isAboveEarRoot = ry >= semantics.earCenter[1] - semantics.earRadii[1] * 0.16;
    const clearPad = groupId === 0 ? 18e-4 : Math.min(12e-4, 0.22 * mmFacial);
    for (let pass = 0; pass < 2; pass++) {
      for (let p = 1; p < P; p++) {
        const idx = base + p * 3;
        const tNorm = p / segments;
        let px = pos[idx];
        let py = pos[idx + 1];
        let pz = pos[idx + 2];
        const pen = queryInteriorPenetration(
          px,
          py,
          pz,
          p,
          tNorm,
          groupId,
          pushDir
        );
        if (pen > 0) {
          const rootEase = groupId === 0 ? 1 : p === 1 ? 0.45 : p === 2 ? 0.78 : 1;
          const lift = (pen + clearPad) * rootEase;
          px += pushDir[0] * lift;
          py += pushDir[1] * lift;
          pz += pushDir[2] * lift;
          if (projectSkin && projectSkin(px, py, pz, 18e-4, baryScratch, isAboveEarRoot)) {
            px = baryScratch[0];
            py = baryScratch[1];
            pz = baryScratch[2];
          }
          pos[idx] = px;
          pos[idx + 1] = py;
          pos[idx + 2] = pz;
          vertAdjusted[p] = 1;
        }
        const mx = 0.5 * (pos[idx - 3] + pos[idx]);
        const my = 0.5 * (pos[idx - 2] + pos[idx + 1]);
        const mz = 0.5 * (pos[idx - 1] + pos[idx + 2]);
        const midPen = queryInteriorPenetration(
          mx,
          my,
          mz,
          p,
          (p - 0.5) / segments,
          groupId,
          pushDir
        );
        if (midPen > 5e-4) {
          const lift = midPen + clearPad;
          const p1Gain = groupId === 0 ? 1.25 : 0.48;
          if (p > 1) {
            pos[idx - 3] += pushDir[0] * lift * 0.65;
            pos[idx - 2] += pushDir[1] * lift * 0.65;
            pos[idx - 1] += pushDir[2] * lift * 0.65;
            vertAdjusted[p - 1] = 1;
          }
          pos[idx] += pushDir[0] * lift * (p === 1 ? p1Gain : 0.85);
          pos[idx + 1] += pushDir[1] * lift * (p === 1 ? p1Gain : 0.85);
          pos[idx + 2] += pushDir[2] * lift * (p === 1 ? p1Gain : 0.85);
          vertAdjusted[p] = 1;
        }
      }
      for (let p = 1; p < P; p++) {
        if (!vertAdjusted[p] && !vertAdjusted[p - 1]) continue;
        const i0 = base + (p - 1) * 3;
        const i1 = base + p * 3;
        const dx = pos[i1] - pos[i0];
        const dy = pos[i1 + 1] - pos[i0 + 1];
        const dz = pos[i1 + 2] - pos[i0 + 2];
        const curLen = Math.hypot(dx, dy, dz);
        const targetLen = segLengths[p - 1];
        if (curLen > 1e-6 && targetLen > 1e-6) {
          const blendLen = curLen * 0.35 + targetLen * 0.65;
          const scale = blendLen / curLen;
          pos[i1] = pos[i0] + dx * scale;
          pos[i1 + 1] = pos[i0 + 1] + dy * scale;
          pos[i1 + 2] = pos[i0 + 2] + dz * scale;
        }
      }
    }
    if (groupId !== 0) {
      let anyDeflected = false;
      for (let p = 1; p < P; p++) {
        if (vertAdjusted[p]) {
          anyDeflected = true;
          break;
        }
      }
      if (anyDeflected) {
        for (let sp = 0; sp < 2; sp++) {
          for (let p = 1; p < segments; p++) {
            const im = base + (p - 1) * 3;
            const ic = base + p * 3;
            const ip = base + (p + 1) * 3;
            pos[ic] = 0.22 * pos[im] + 0.56 * pos[ic] + 0.22 * pos[ip];
            pos[ic + 1] = 0.22 * pos[im + 1] + 0.56 * pos[ic + 1] + 0.22 * pos[ip + 1];
            pos[ic + 2] = 0.22 * pos[im + 2] + 0.56 * pos[ic + 2] + 0.22 * pos[ip + 2];
          }
        }
      }
    }
    let residualPen = 0;
    for (let p = 1; p < P; p++) {
      const idx = base + p * 3;
      const pen = queryInteriorPenetration(
        pos[idx],
        pos[idx + 1],
        pos[idx + 2],
        p,
        p / segments,
        groupId,
        pushDir
      );
      if (pen > residualPen) residualPen = pen;
    }
    const maxResidual = groupId === 0 ? 35e-4 : 85e-4;
    if (residualPen > maxResidual) {
      keepMask[sIdx] = 0;
      culledCount++;
    } else {
      recomputeStrandBishopFrame(cloud, sIdx);
    }
  }
  if (culledCount === 0) {
    return cloud;
  }
  const keptCount = S - culledCount;
  if (keptCount <= 0) {
    return {
      strandCount: 0,
      pointsPerStrand: P,
      resolvedGenerationMethod: cloud.resolvedGenerationMethod,
      positions: new Float32Array(0),
      tangents: new Float32Array(0),
      sideVectors: new Float32Array(0),
      fiberNormals: new Float32Array(0),
      proxyNormals: new Float32Array(0),
      colors: new Float32Array(0),
      pointMeta: new Float32Array(0),
      strandGroupIds: new Uint8Array(0),
      strandGuideFlags: new Uint8Array(0),
      strandWidthScales: cloud.strandWidthScales ? new Float32Array(0) : void 0
    };
  }
  const stride = P * 3;
  const totalFloats = keptCount * stride;
  const newPositions = new Float32Array(totalFloats);
  const newTangents = new Float32Array(totalFloats);
  const newSideVectors = new Float32Array(totalFloats);
  const newFiberNormals = new Float32Array(totalFloats);
  const newProxyNormals = new Float32Array(totalFloats);
  const newColors = new Float32Array(totalFloats);
  const newPointMeta = new Float32Array(totalFloats);
  const newGroupIds = new Uint8Array(keptCount);
  const newGuideFlags = new Uint8Array(keptCount);
  const newWidthScales = cloud.strandWidthScales ? new Float32Array(keptCount) : void 0;
  const groupHasGuide = new Uint8Array(8);
  const groupFirstIdx = new Int32Array(8).fill(-1);
  let dst = 0;
  for (let sIdx = 0; sIdx < S; sIdx++) {
    if (!keepMask[sIdx]) continue;
    const srcOff = sIdx * stride;
    const dstOff = dst * stride;
    newPositions.set(cloud.positions.subarray(srcOff, srcOff + stride), dstOff);
    newTangents.set(cloud.tangents.subarray(srcOff, srcOff + stride), dstOff);
    newSideVectors.set(
      cloud.sideVectors.subarray(srcOff, srcOff + stride),
      dstOff
    );
    newFiberNormals.set(
      cloud.fiberNormals.subarray(srcOff, srcOff + stride),
      dstOff
    );
    newProxyNormals.set(
      cloud.proxyNormals.subarray(srcOff, srcOff + stride),
      dstOff
    );
    newColors.set(cloud.colors.subarray(srcOff, srcOff + stride), dstOff);
    newPointMeta.set(cloud.pointMeta.subarray(srcOff, srcOff + stride), dstOff);
    const gid = cloud.strandGroupIds[sIdx];
    const gFlag = cloud.strandGuideFlags[sIdx];
    newGroupIds[dst] = gid;
    newGuideFlags[dst] = gFlag;
    if (newWidthScales && cloud.strandWidthScales) {
      newWidthScales[dst] = cloud.strandWidthScales[sIdx];
    }
    if (gid < 8) {
      if (groupFirstIdx[gid] === -1) groupFirstIdx[gid] = dst;
      if (gFlag === 1) groupHasGuide[gid] = 1;
    }
    dst++;
  }
  for (let g = 0; g < 8; g++) {
    if (groupFirstIdx[g] !== -1 && !groupHasGuide[g]) {
      newGuideFlags[groupFirstIdx[g]] = 1;
    }
  }
  return {
    strandCount: keptCount,
    pointsPerStrand: P,
    resolvedGenerationMethod: cloud.resolvedGenerationMethod,
    positions: newPositions,
    tangents: newTangents,
    sideVectors: newSideVectors,
    fiberNormals: newFiberNormals,
    proxyNormals: newProxyNormals,
    colors: newColors,
    pointMeta: newPointMeta,
    strandGroupIds: newGroupIds,
    strandGuideFlags: newGuideFlags,
    strandWidthScales: newWidthScales
  };
}

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/stages/4c_facialHairModel.ts
var _facialTanScratch = new Float64Array(3);
var _facialFrameScratch = new Float64Array(6);
function clamp4(v, min, max) {
  return v < min ? min : v > max ? max : v;
}
function smoothstep4(edge0, edge1, x) {
  const t = clamp4((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}
function createZoneRng(baseSeed, zoneSalt) {
  let a = (baseSeed ^ zoneSalt) >>> 0 || 2654435769;
  return () => {
    a |= 0;
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function radicalInverse(index, base) {
  let result = 0;
  let f = 1 / base;
  let i = index;
  while (i > 0) {
    result += f * (i % base);
    i = Math.floor(i / base);
    f /= base;
  }
  return result;
}
function binarySearchCumulative(arr, target) {
  let lo = 0;
  let hi = arr.length - 1;
  while (lo < hi) {
    const mid = lo + hi >>> 1;
    if (arr[mid] < target) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}
function writeFacialStrandAttributes(outIdx, pointsPerStrand, groupId, isGuide, widthScale, strandRandId, microBundleId, baseCavity, rootSkinNx, rootSkinNy, rootSkinNz, baseCr, baseCg, baseCb, proxyNx, proxyNy, proxyNz, ptsScratch, volume, sampleAlongSurface, hitScratch, out) {
  const segments = pointsPerStrand - 1;
  const sBase = outIdx * pointsPerStrand * 3;
  out.strandGroupIds[outIdx] = groupId;
  out.strandGuideFlags[outIdx] = isGuide ? 1 : 0;
  out.strandWidthScales[outIdx] = widthScale;
  let prevNx = rootSkinNx;
  let prevNy = rootSkinNy;
  let prevNz = rootSkinNz;
  const rnl = Math.hypot(prevNx, prevNy, prevNz) || 1;
  prevNx /= rnl;
  prevNy /= rnl;
  prevNz /= rnl;
  const initNx = prevNx;
  const initNy = prevNy;
  const initNz = prevNz;
  let prevTx = 0;
  let prevTy = -1;
  let prevTz = 0;
  const follTone = 0.91 + strandRandId * 0.18;
  for (let p = 0; p < pointsPerStrand; p++) {
    const idx = sBase + p * 3;
    const px = ptsScratch[p * 3];
    const py = ptsScratch[p * 3 + 1];
    const pz = ptsScratch[p * 3 + 2];
    out.positions[idx] = px;
    out.positions[idx + 1] = py;
    out.positions[idx + 2] = pz;
    computeCurvePointTangent(
      ptsScratch,
      0,
      pointsPerStrand,
      p,
      _facialTanScratch,
      prevTx,
      prevTy,
      prevTz
    );
    const tx = _facialTanScratch[0];
    const ty = _facialTanScratch[1];
    const tz = _facialTanScratch[2];
    prevTx = tx;
    prevTy = ty;
    prevTz = tz;
    stepNormalBishopFrame(
      tx,
      ty,
      tz,
      prevNx,
      prevNy,
      prevNz,
      initNx,
      initNy,
      initNz,
      _facialFrameScratch
    );
    const sx = _facialFrameScratch[0];
    const sy = _facialFrameScratch[1];
    const sz = _facialFrameScratch[2];
    const fnx = _facialFrameScratch[3];
    const fny = _facialFrameScratch[4];
    const fnz = _facialFrameScratch[5];
    prevNx = fnx;
    prevNy = fny;
    prevNz = fnz;
    out.tangents[idx] = tx;
    out.tangents[idx + 1] = ty;
    out.tangents[idx + 2] = tz;
    out.sideVectors[idx] = sx;
    out.sideVectors[idx + 1] = sy;
    out.sideVectors[idx + 2] = sz;
    out.fiberNormals[idx] = fnx;
    out.fiberNormals[idx + 1] = fny;
    out.fiberNormals[idx + 2] = fnz;
    const tNorm = p / segments;
    const rootDepthShade = 0.78 + 0.22 * smoothstep4(0, 0.32, tNorm);
    const tipWarmth = (0.96 + 0.08 * tNorm) * rootDepthShade;
    let cr = baseCr * follTone * tipWarmth;
    let cg = baseCg * follTone * tipWarmth;
    let cb = baseCb * follTone * tipWarmth;
    let pnx = proxyNx;
    let pny = proxyNy;
    let pnz = proxyNz;
    let cav = baseCavity * (1 - 0.5 * tNorm);
    if (sampleAlongSurface && p > 0 && volume.queryNearestSurface(px, py, pz, hitScratch, groupId)) {
      const validShade = hitScratch.pny > -0.45 ? 0.55 : 0.18;
      cr = cr * (1 - validShade) + hitScratch.cr * follTone * validShade;
      cg = cg * (1 - validShade) + hitScratch.cg * follTone * validShade;
      cb = cb * (1 - validShade) + hitScratch.cb * follTone * validShade;
      pnx = hitScratch.pnx;
      pny = Math.max(-0.35, hitScratch.pny);
      pnz = hitScratch.pnz;
      const pnl = Math.hypot(pnx, pny, pnz) || 1;
      pnx /= pnl;
      pny /= pnl;
      pnz /= pnl;
      cav = Math.min(cav, hitScratch.cavity * 0.65);
    }
    out.proxyNormals[idx] = pnx;
    out.proxyNormals[idx + 1] = pny;
    out.proxyNormals[idx + 2] = pnz;
    out.colors[idx] = cr;
    out.colors[idx + 1] = cg;
    out.colors[idx + 2] = cb;
    out.pointMeta[idx] = strandRandId;
    out.pointMeta[idx + 1] = microBundleId;
    out.pointMeta[idx + 2] = cav;
  }
}
function generateMustacheZoneStrands(mustActiveList, quota, startOffset, pointsPerStrand, surface, volume, config, rng, hitScratch, ptsScratch, out) {
  if (quota <= 0 || mustActiveList.length === 0) return 0;
  const { samples } = surface;
  const {
    activeSampleIndices,
    inferredRootPositions,
    inferredRootNormals,
    sampleFlowDirections,
    sampleCleanColors,
    semantics
  } = volume;
  const [noseX, noseY] = semantics.noseTip;
  const { mouthCleftY, mustacheMinY, mustacheMaxY, faceUnit } = semantics;
  const mm = Math.max(1e-3, faceUnit / 76);
  const evalDermis = volume.evaluateFacialDermisAt;
  const dermHit = new Float32Array(6);
  const stepDermHit = new Float32Array(6);
  const exteriorMustList = [];
  for (let i = 0; i < mustActiveList.length; i++) {
    const aPos = mustActiveList[i];
    const s = samples[activeSampleIndices[aPos]];
    if (s.pnz < 0.14 || s.ny < -0.58) continue;
    exteriorMustList.push(aPos);
  }
  const profileSourceList = exteriorMustList.length >= 6 ? exteriorMustList : mustActiveList;
  let rawMinX = Infinity;
  let rawMaxX = -Infinity;
  for (let i = 0; i < profileSourceList.length; i++) {
    const s = samples[activeSampleIndices[profileSourceList[i]]];
    const eMinX = Math.min(
      s.px,
      0.5 * (s.ax + s.px),
      0.5 * (s.bx + s.px),
      0.5 * (s.cx + s.px)
    );
    const eMaxX = Math.max(
      s.px,
      0.5 * (s.ax + s.px),
      0.5 * (s.bx + s.px),
      0.5 * (s.cx + s.px)
    );
    if (eMinX < rawMinX) rawMinX = eMinX;
    if (eMaxX > rawMaxX) rawMaxX = eMaxX;
  }
  if (!(rawMinX < rawMaxX)) {
    rawMinX = noseX - faceUnit * 0.22;
    rawMaxX = noseX + faceUnit * 0.22;
  }
  const leftHalfSpan = Math.abs(rawMinX - noseX);
  const rightHalfSpan = Math.abs(rawMaxX - noseX);
  const halfSpanSym = Math.max(
    8e-3,
    Math.min(leftHalfSpan, rightHalfSpan) * 0.72 + Math.max(leftHalfSpan, rightHalfSpan) * 0.28
  );
  const minX = Math.max(rawMinX, noseX - halfSpanSym * 1.02);
  const maxX = Math.min(rawMaxX, noseX + halfSpanSym * 1.02);
  const spanX = Math.max(0.016, maxX - minX);
  const invSpanX = 1 / spanX;
  const NBINS = 32;
  const binYs = Array.from({ length: NBINS }, () => []);
  const binThicks = Array.from({ length: NBINS }, () => []);
  const pigmentCandidates = [];
  for (let i = 0; i < profileSourceList.length; i++) {
    const aPos = profileSourceList[i];
    const s = samples[activeSampleIndices[aPos]];
    const fallbackRootZ = inferredRootPositions[aPos * 3 + 2];
    const subX = [
      s.px,
      0.35 * s.px + 0.65 * s.ax,
      0.35 * s.px + 0.65 * s.bx,
      0.35 * s.px + 0.65 * s.cx,
      0.5 * (s.ax + s.bx),
      0.5 * (s.bx + s.cx),
      0.5 * (s.cx + s.ax)
    ];
    const subY = [
      s.py,
      0.35 * s.py + 0.65 * s.ay,
      0.35 * s.py + 0.65 * s.by,
      0.35 * s.py + 0.65 * s.cy,
      0.5 * (s.ay + s.by),
      0.5 * (s.by + s.cy),
      0.5 * (s.cy + s.ay)
    ];
    const subZ = [
      s.pz,
      0.35 * s.pz + 0.65 * s.az,
      0.35 * s.pz + 0.65 * s.bz,
      0.35 * s.pz + 0.65 * s.cz,
      0.5 * (s.az + s.bz),
      0.5 * (s.bz + s.cz),
      0.5 * (s.cz + s.az)
    ];
    for (let q = 0; q < 7; q++) {
      const sx = subX[q];
      const sy = subY[q];
      const sz = subZ[q];
      if (sx < minX - 1.5 * mm || sx > maxX + 1.5 * mm) continue;
      const b = clamp4(Math.floor((sx - minX) * invSpanX * NBINS), 0, NBINS - 1);
      binYs[b].push(sy);
      let localThick = sz - fallbackRootZ;
      if (evalDermis && evalDermis(sx, sy, dermHit)) {
        localThick = (sx - dermHit[4]) * dermHit[1] + (sy - dermHit[5]) * dermHit[2] + (sz - dermHit[0]) * dermHit[3];
      }
      if (Number.isFinite(localThick) && localThick > 0.2 * mm) {
        binThicks[b].push(localThick);
      }
    }
    if (s.pnz > 0.14 && s.ny > -0.35 && s.greenScore < 0.07) {
      const cr = sampleCleanColors[aPos * 3];
      const cg = sampleCleanColors[aPos * 3 + 1];
      const cb = sampleCleanColors[aPos * 3 + 2];
      const luma = 0.34 * cr + 0.48 * cg + 0.18 * cb;
      const cleanWeight = s.area * (1 / (0.04 + (s.greenSpill ?? 0) * 3.5 + s.greenScore * 4));
      pigmentCandidates.push({ luma, r: cr, g: cg, b: cb, w: cleanWeight });
    }
  }
  const refPig = semantics.referenceHairPigment;
  const refNatBaseG = Math.max(1e-4, 0.52 * refPig[0] + 0.48 * refPig[2]);
  const refMustGRatio = clamp4(refPig[1] / refNatBaseG * 1.06, 0.58, 1.02);
  let mustBaseR = refPig[0];
  let mustBaseG = refPig[1];
  let mustBaseB = refPig[2];
  if (pigmentCandidates.length >= 4) {
    pigmentCandidates.sort((a, b) => a.luma - b.luma);
    const i0 = Math.floor(pigmentCandidates.length * 0.18);
    const i1 = Math.max(i0 + 1, Math.ceil(pigmentCandidates.length * 0.72));
    let sr = 0, sg = 0, sb = 0, sw = 0;
    for (let idx = i0; idx < i1; idx++) {
      const c = pigmentCandidates[idx];
      sr += c.r * c.w;
      sg += c.g * c.w;
      sb += c.b * c.w;
      sw += c.w;
    }
    if (sw > 1e-10) {
      const iqrR = sr / sw;
      const iqrB = sb / sw;
      const maxLinearMelaninG = (0.52 * iqrR + 0.48 * iqrB) * refMustGRatio;
      const iqrG = Math.min(sg / sw, maxLinearMelaninG);
      mustBaseR = iqrR * 0.66 + refPig[0] * 0.34;
      mustBaseG = iqrG * 0.66 + refPig[1] * 0.34;
      mustBaseB = iqrB * 0.66 + refPig[2] * 0.34;
    }
  }
  const mustBaseLuma = Math.max(
    0.025,
    0.34 * mustBaseR + 0.48 * mustBaseG + 0.18 * mustBaseB
  );
  const binTopY = new Float32Array(NBINS).fill(NaN);
  const binBotY = new Float32Array(NBINS).fill(NaN);
  const binSculptThick = new Float32Array(NBINS).fill(NaN);
  const pickPercentile = (sorted, p) => {
    if (sorted.length === 0) return NaN;
    const f = clamp4(p * (sorted.length - 1), 0, sorted.length - 1);
    const lo = Math.floor(f);
    const hi = Math.min(sorted.length - 1, lo + 1);
    const t = f - lo;
    return sorted[lo] * (1 - t) + sorted[hi] * t;
  };
  for (let b = 0; b < NBINS; b++) {
    const ys = binYs[b];
    const ts = binThicks[b];
    if (ys.length > 0) {
      ys.sort((a, c) => a - c);
      binBotY[b] = pickPercentile(ys, 0.08);
      binTopY[b] = pickPercentile(ys, 0.94);
    }
    if (ts.length > 0) {
      ts.sort((a, c) => a - c);
      binSculptThick[b] = pickPercentile(ts, 0.92);
    }
  }
  for (let b = 0; b < NBINS; b++) {
    if (Number.isFinite(binTopY[b]) && Number.isFinite(binBotY[b])) continue;
    let bestD = NBINS + 1;
    let src = -1;
    for (let k = 0; k < NBINS; k++) {
      if (Number.isFinite(binTopY[k]) && Number.isFinite(binBotY[k]) && Math.abs(k - b) < bestD) {
        bestD = Math.abs(k - b);
        src = k;
      }
    }
    if (src !== -1) {
      binTopY[b] = binTopY[src];
      binBotY[b] = binBotY[src];
      binSculptThick[b] = Number.isFinite(binSculptThick[src]) ? binSculptThick[src] : 3.2 * mm;
    } else {
      binTopY[b] = Math.min(noseY - faceUnit * 0.06, mustacheMaxY);
      binBotY[b] = Math.max(mouthCleftY + faceUnit * 0.015, mustacheMinY);
      binSculptThick[b] = 3.2 * mm;
    }
  }
  for (let b = 0; b < NBINS; b++) {
    if (!Number.isFinite(binSculptThick[b])) {
      binSculptThick[b] = 3.2 * mm;
    }
  }
  const tmpArr = new Float32Array(NBINS);
  const smoothProfile = (arr, passes) => {
    for (let pass = 0; pass < passes; pass++) {
      tmpArr[0] = arr[0] * 0.72 + arr[1] * 0.28;
      tmpArr[NBINS - 1] = arr[NBINS - 1] * 0.72 + arr[NBINS - 2] * 0.28;
      for (let b = 1; b < NBINS - 1; b++) {
        tmpArr[b] = 0.24 * arr[b - 1] + 0.52 * arr[b] + 0.24 * arr[b + 1];
      }
      arr.set(tmpArr);
    }
  };
  smoothProfile(binTopY, 2);
  smoothProfile(binBotY, 2);
  smoothProfile(binSculptThick, 3);
  const supravermilionFloorY = mouthCleftY + 2.4 * mm;
  for (let b = 0; b < NBINS; b++) {
    const bx = minX + (b + 0.5) / NBINS * spanX;
    const uNorm = Math.abs((bx - noseX) / (0.5 * spanX));
    if (uNorm < 0.78) {
      const centralBlend = 1 - smoothstep4(0.52, 0.78, uNorm);
      const cupidsBowLift = 0.55 * mm * (1 - smoothstep4(0, 0.22, uNorm));
      const minCentralY = supravermilionFloorY + cupidsBowLift;
      binBotY[b] = binBotY[b] * (1 - centralBlend) + Math.max(binBotY[b], minCentralY) * centralBlend;
    }
    if (uNorm > 0.68) {
      const wingT = smoothstep4(0.68, 1, uNorm);
      const targetWingTop = binBotY[b] + Math.max(2.6 * mm, (binTopY[b] - binBotY[b]) * (1 - 0.52 * wingT));
      binTopY[b] = Math.min(binTopY[b], targetWingTop);
    }
    const minLocalH = 2.6 * mm * (1 - 0.35 * smoothstep4(0.72, 1, uNorm));
    if (binTopY[b] < binBotY[b] + minLocalH) {
      binTopY[b] = binBotY[b] + minLocalH;
    }
    const wingThickTaper = 1 - 0.6 * smoothstep4(0.6, 1, uNorm);
    binSculptThick[b] = clamp4(binSculptThick[b] * 1.12, 3.4 * mm, 7 * mm) * wingThickTaper;
  }
  const sampleProfileLinear = (arr, x) => {
    const bf = clamp4((x - minX) * invSpanX * NBINS - 0.5, 0, NBINS - 1.0001);
    const b0 = Math.floor(bf);
    const b1 = Math.min(NBINS - 1, b0 + 1);
    const t = bf - b0;
    return arr[b0] * (1 - t) + arr[b1] * t;
  };
  const NLAT = 64;
  const latCumWeights = new Float64Array(NLAT);
  let totalLatWeight = 0;
  for (let i = 0; i < NLAT; i++) {
    const lx = minX + (i + 0.5) / NLAT * spanX;
    const uNorm = (lx - noseX) / (0.5 * spanX);
    const absUNorm = Math.abs(uNorm);
    const locH = Math.max(
      2 * mm,
      sampleProfileLinear(binTopY, lx) - sampleProfileLinear(binBotY, lx)
    );
    const philtrumMod = 1 - 0.12 * Math.exp(-(uNorm * uNorm) / 65e-4);
    const wingTipMod = 1 - 0.58 * smoothstep4(0.74, 1, absUNorm);
    totalLatWeight += locH * philtrumMod * wingTipMod;
    latCumWeights[i] = totalLatWeight;
  }
  const sortedMustSamples = profileSourceList.map((aPos) => ({ aPos, px: samples[activeSampleIndices[aPos]].px })).sort((a, b) => a.px - b.px);
  const findNearestMustSample = (targetX) => {
    let lo = 0;
    let hi = sortedMustSamples.length - 1;
    while (lo < hi) {
      const mid = lo + hi >>> 1;
      if (sortedMustSamples[mid].px < targetX) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0 && Math.abs(sortedMustSamples[lo - 1].px - targetX) < Math.abs(sortedMustSamples[lo].px - targetX)) {
      return sortedMustSamples[lo - 1].aPos;
    }
    return sortedMustSamples[lo].aPos;
  };
  const mustLenScale = clamp4(config.mustacheLengthScale ?? 1, 0.4, 2.2);
  const mustWidthScale = clamp4(config.mustacheWidthScale ?? 1, 0.35, 2.4);
  const exitAngleDeg = clamp4(config.mustacheExitAngleDeg ?? 14.5, 7, 28);
  const exitAngleRadBase = exitAngleDeg * Math.PI / 180;
  const wingSweep = clamp4(config.mustacheWingSweep ?? 0.52, 0, 1);
  const layerFillRatio = clamp4(config.mustacheLayerFill ?? 0.82, 0, 1);
  const mustCenterHeight = Math.max(
    8.5 * mm,
    Math.max(
      sampleProfileLinear(binTopY, noseX - spanX * 0.12) - sampleProfileLinear(binBotY, noseX - spanX * 0.12),
      sampleProfileLinear(binTopY, noseX + spanX * 0.12) - sampleProfileLinear(binBotY, noseX + spanX * 0.12)
    )
  );
  const segments = pointsPerStrand - 1;
  const guideStride = Math.max(6, Math.round(quota / 96));
  const rootMinX = minX + spanX * 0.032;
  const rootMaxX = maxX - spanX * 0.032;
  const smoothBuf = new Float32Array(pointsPerStrand * 3);
  let written = 0;
  for (let k = 0; k < quota; k++) {
    const stratT = (k + 0.14 + 0.72 * rng()) / quota;
    const latBin = binarySearchCumulative(
      latCumWeights,
      stratT * totalLatWeight
    );
    const binJitter = (radicalInverse(k + 19, 2) * 0.65 + rng() * 0.35) % 1;
    let dermX = clamp4(
      minX + (latBin + binJitter) / NLAT * spanX,
      rootMinX,
      rootMaxX
    );
    const aPos = findNearestMustSample(dermX);
    const tri = samples[activeSampleIndices[aPos]];
    const uPrelim = clamp4((dermX - noseX) / (0.5 * spanX), -1, 1);
    const absUPrelim = Math.abs(uPrelim);
    const locBotAtRoot = sampleProfileLinear(binBotY, dermX);
    const locTopAtRoot = sampleProfileLinear(binTopY, dermX);
    const locSpanY = Math.max(2.6 * mm, locTopAtRoot - locBotAtRoot);
    const vRow = clamp4(
      (radicalInverse(k + 41, 3) + (rng() - 0.5) * 0.22 + 1) % 1,
      0,
      1
    );
    const wingCornerFocus = smoothstep4(0.64, 1, absUPrelim);
    const vDermLow = 0.04 + 0.18 * wingCornerFocus;
    const vDermHigh = 0.9 - 0.34 * wingCornerFocus;
    const stratDermV = vDermLow + (vDermHigh - vDermLow) * vRow;
    let dermY = locBotAtRoot + stratDermV * locSpanY;
    let dermZ;
    let rawLipNx;
    let rawLipNy;
    let rawLipNz;
    if (evalDermis && evalDermis(dermX, dermY, dermHit)) {
      dermZ = dermHit[0];
      rawLipNx = dermHit[1];
      rawLipNy = dermHit[2];
      rawLipNz = dermHit[3];
      if (Math.hypot(dermHit[4] - dermX, dermHit[5] - dermY) <= 1.5 * mm) {
        dermX = dermHit[4];
        dermY = dermHit[5];
      }
    } else {
      dermZ = inferredRootPositions[aPos * 3 + 2];
      rawLipNx = inferredRootNormals[aPos * 3];
      rawLipNy = inferredRootNormals[aPos * 3 + 1];
      rawLipNz = inferredRootNormals[aPos * 3 + 2];
    }
    const uLip = clamp4((dermX - noseX) / (0.5 * spanX), -1, 1);
    const absU = Math.abs(uLip);
    const signU = uLip >= 0 ? 1 : -1;
    const archPhi = uLip * 0.62;
    let archNx = Math.sin(archPhi);
    let archNy = -0.34 - 0.08 * (1 - vRow);
    let archNz = Math.cos(archPhi);
    const anl = Math.hypot(archNx, archNy, archNz) || 1;
    archNx /= anl;
    archNy /= anl;
    archNz /= anl;
    const rnl = Math.hypot(rawLipNx, rawLipNy, rawLipNz) || 1;
    rawLipNx /= rnl;
    rawLipNy /= rnl;
    rawLipNz /= rnl;
    const archBlend = 0.34 + 0.24 * smoothstep4(0.72, 1, vRow);
    let lipNx = rawLipNx * (1 - archBlend) + archNx * archBlend;
    let lipNy = clamp4(
      rawLipNy * (1 - archBlend) + archNy * archBlend,
      -0.46,
      0.04
    );
    let lipNz = Math.max(
      0.38,
      rawLipNz * (1 - archBlend) + archNz * archBlend
    );
    const lnl = Math.hypot(lipNx, lipNy, lipNz) || 1;
    lipNx /= lnl;
    lipNy /= lnl;
    lipNz /= lnl;
    const hRoot = 0.08 * mm;
    const p0x = dermX - lipNx * hRoot;
    const p0y = dermY - lipNy * hRoot;
    const p0z = dermZ - lipNz * hRoot;
    const tuftCellX = Math.floor((uLip + 1) * 0.5 * 38);
    const tuftCellY = Math.floor(vRow * 5);
    const tuftHash = Math.sin(
      tuftCellX * 12.9898 + tuftCellY * 78.233 + (config.seed & 1023)
    ) * 43758.5453;
    const tuftRand = tuftHash - Math.floor(tuftHash);
    let eDownX = lipNy * lipNx;
    let eDownY = -1 + lipNy * lipNy;
    let eDownZ = lipNy * lipNz;
    const edl = Math.hypot(eDownX, eDownY, eDownZ) || 1;
    eDownX /= edl;
    eDownY /= edl;
    eDownZ /= edl;
    let eLatX = lipNy * eDownZ - lipNz * eDownY;
    let eLatY = lipNz * eDownX - lipNx * eDownZ;
    let eLatZ = lipNx * eDownY - lipNy * eDownX;
    const ell = Math.hypot(eLatX, eLatY, eLatZ) || 1;
    eLatX = eLatX / ell * signU;
    eLatY = eLatY / ell * signU;
    eLatZ = eLatZ / ell * signU;
    if (eLatX * signU < 0) {
      eLatX = -eLatX;
      eLatY = -eLatY;
      eLatZ = -eLatZ;
    }
    const philtrumBase = 0.05 + 0.055 * wingSweep;
    const wingBodySweep = (0.16 + 0.32 * wingSweep) * smoothstep4(0.06, 0.72, absU) * (1 - 0.28 * smoothstep4(0.74, 1, absU));
    const lowerLipLineSweep = (1 - smoothstep4(0.04, 0.44, vRow)) * (0.14 + 0.16 * wingSweep) * smoothstep4(0.05, 0.55, absU);
    let lateralAngleRad = philtrumBase * smoothstep4(0, 0.14, absU) + wingBodySweep + lowerLipLineSweep + (tuftRand - 0.5) * 0.05 + (rng() - 0.5) * 0.075;
    lateralAngleRad = clamp4(lateralAngleRad, -0.04, 0.64);
    const lateralWingTaper = 1 - 0.4 * smoothstep4(0.56, 1, absU);
    const philtrumNotchTaper = 1 - 0.08 * Math.exp(-(uLip * uLip) / 0.012);
    const refHeight = (locSpanY * 0.48 + mustCenterHeight * 0.64 * lateralWingTaper) * philtrumNotchTaper;
    const upperShortBase = 0.28 + 0.05 * (1 - layerFillRatio);
    const lowerTerminalGain = 0.82 + 0.08 * layerFillRatio;
    const physioRowRatio = upperShortBase + lowerTerminalGain * Math.pow(1 - vRow, 0.95);
    const isMidAnagenRegen = radicalInverse(k + 89, 7) < 0.14;
    const anagenJitter = (0.88 + 0.16 * radicalInverse(k + 53, 3) + 0.11 * rng()) * (isMidAnagenRegen ? 0.72 + 0.14 * rng() : 1);
    let totalArcLen = clamp4(
      refHeight * physioRowRatio * anagenJitter * mustLenScale,
      2.8 * mm,
      mustCenterHeight * 2.4
    );
    const prelimSin = Math.sin(lateralAngleRad);
    const prelimEstTipX = clamp4(
      p0x + eLatX * prelimSin * totalArcLen * 0.8,
      minX,
      maxX
    );
    const sculptBotAtTipY = sampleProfileLinear(binBotY, prelimEstTipX);
    if (mustLenScale <= 1.08) {
      const featherJitter = (radicalInverse(k + 71, 11) - 0.52 + (rng() - 0.5) * 0.36) * (locSpanY * 0.15);
      const overhangAllowance = Math.max(0, mustLenScale - 1) * mustCenterHeight * 0.9;
      const lowerRowMarginOffset = (0.7 + 1.95 * (1 - vRow)) * mm;
      const targetMinTipY = Math.max(
        mouthCleftY + 1.25 * mm,
        sculptBotAtTipY - lowerRowMarginOffset + featherJitter - overhangAllowance
      );
      const minPhysioDrop = (3.1 + 2.3 * (1 - vRow)) * mm;
      const availVerticalDrop = Math.max(minPhysioDrop, dermY - targetMinTipY);
      const projDrop = Math.abs(eDownY) * Math.cos(lateralAngleRad) * totalArcLen * 0.84;
      if (projDrop > availVerticalDrop) {
        const maxNaturalSweep = Math.min(
          0.92 - 0.26 * smoothstep4(0.72, 1, absU),
          lateralAngleRad + 0.24 + 0.38 * (1 - vRow)
        );
        const neededCos = clamp4(
          availVerticalDrop / Math.max(1e-4, Math.abs(eDownY) * totalArcLen * 0.84),
          Math.cos(maxNaturalSweep),
          0.99
        );
        lateralAngleRad = Math.min(
          maxNaturalSweep,
          Math.max(lateralAngleRad, Math.acos(neededCos))
        );
        const newProjDrop = Math.abs(eDownY) * Math.cos(lateralAngleRad) * totalArcLen * 0.84;
        if (newProjDrop > availVerticalDrop * 1.06) {
          totalArcLen *= availVerticalDrop * 1.06 / newProjDrop;
        }
      }
    }
    const measuredSculptThick = sampleProfileLinear(binSculptThick, p0x);
    const loftScale = clamp4(0.45 + 0.55 * (exitAngleDeg / 14.5), 0.5, 1.65);
    const layerRoll = radicalInverse(k + 7, 5);
    const deepTierCut = 0.22 * layerFillRatio;
    const midTierCut = 0.64 * layerFillRatio;
    let depthTierT;
    if (layerRoll < deepTierCut) {
      depthTierT = 0.22 + 0.24 * rng();
    } else if (layerRoll < midTierCut) {
      depthTierT = 0.48 + 0.34 * rng();
    } else {
      depthTierT = 0.84 + 0.28 * rng();
    }
    const tuftCols = 38;
    const tuftCoordX = (uLip + 1) * 0.5 * tuftCols + (tuftCellY & 1 ? 0.5 : 0);
    const tuftIdxX = Math.floor(tuftCoordX);
    const tuftLocalOffsetU = (tuftCoordX - (tuftIdxX + 0.5)) * 2 / tuftCols;
    const tuftLoftHash = Math.sin(tuftIdxX * 31.4159 + tuftCellY * 53.71 + (config.seed & 511)) * 15731.743;
    const tuftLoftMod = 0.88 + 0.24 * (tuftLoftHash - Math.floor(tuftLoftHash));
    const rowBellyEnvelope = 0.46 + 0.54 * Math.pow(clamp4(1.06 - vRow * 0.86, 0.08, 1), 0.55);
    const rawTargetArchH = measuredSculptThick * loftScale * rowBellyEnvelope * depthTierT * tuftLoftMod;
    const maxHookFreeArchH = totalArcLen * (0.38 + 0.11 * depthTierT);
    const hArch = clamp4(
      Math.min(rawTargetArchH, maxHookFreeArchH),
      0.75 * mm,
      6.4 * mm
    );
    const inPlaneDownCurl = (0.08 + 0.1 * rng()) * (0.65 + 0.4 * (1 - vRow));
    const tuftPullLat = -tuftLocalOffsetU * (0.5 * spanX) * (0.16 + 0.14 * depthTierT);
    const baseChordScale = totalArcLen / Math.hypot(totalArcLen, 1.45 * hArch);
    const dsBase = totalArcLen * baseChordScale / segments;
    let baseX = p0x;
    let baseY = p0y;
    let baseZ = p0z;
    ptsScratch[0] = p0x;
    ptsScratch[1] = p0y;
    ptsScratch[2] = p0z;
    for (let p = 1; p < pointsPerStrand; p++) {
      const sMid = (p - 0.5) / segments;
      const s = p / segments;
      const curLat = lateralAngleRad * (1 - inPlaneDownCurl * sMid);
      const cLat = Math.cos(curLat);
      const sLat = Math.sin(curLat);
      const surfTanX = eDownX * cLat + eLatX * sLat;
      const surfTanY = eDownY * cLat + eLatY * sLat;
      const surfTanZ = eDownZ * cLat + eLatZ * sLat;
      baseX += surfTanX * dsBase;
      baseY += surfTanY * dsBase;
      baseZ += surfTanZ * dsBase;
      const archPhase = Math.PI * (0.53 * s + 0.32 * s * s);
      const hBarrel = hArch * Math.sin(archPhase);
      const clumpAlpha = smoothstep4(0.14, 0.88, s) * (1 - 0.18 * s * s);
      const latClumpShift = tuftPullLat * clumpAlpha;
      let cx = baseX + lipNx * hBarrel + eLatX * latClumpShift;
      let cy = baseY + lipNy * hBarrel + eLatY * latClumpShift;
      let cz = baseZ + lipNz * hBarrel + eLatZ * latClumpShift;
      if (evalDermis && evalDermis(cx, cy, stepDermHit)) {
        const xyDist = Math.hypot(stepDermHit[4] - cx, stepDermHit[5] - cy);
        if (xyDist <= 0.65 * mm) {
          const signedDermH = (cx - stepDermHit[4]) * lipNx + (cy - stepDermHit[5]) * lipNy + (cz - stepDermHit[0]) * lipNz;
          const minClearH = -hRoot * Math.pow(1 - s, 4) + (0.24 + 0.35 * depthTierT) * mm * smoothstep4(0.04, 0.3, s);
          if (signedDermH < minClearH) {
            const lift = (minClearH - signedDermH) * 0.72;
            cx += lipNx * lift;
            cy += lipNy * lift;
            cz += lipNz * lift;
          }
        }
      }
      ptsScratch[p * 3] = cx;
      ptsScratch[p * 3 + 1] = cy;
      ptsScratch[p * 3 + 2] = cz;
    }
    for (let pass = 0; pass < 2; pass++) {
      smoothBuf.set(ptsScratch);
      for (let p = 1; p < segments; p++) {
        const wSide = p === 1 ? 0.14 : 0.18;
        const wMid = 1 - 2 * wSide;
        ptsScratch[p * 3] = wSide * smoothBuf[(p - 1) * 3] + wMid * smoothBuf[p * 3] + wSide * smoothBuf[(p + 1) * 3];
        ptsScratch[p * 3 + 1] = wSide * smoothBuf[(p - 1) * 3 + 1] + wMid * smoothBuf[p * 3 + 1] + wSide * smoothBuf[(p + 1) * 3 + 1];
        ptsScratch[p * 3 + 2] = wSide * smoothBuf[(p - 1) * 3 + 2] + wMid * smoothBuf[p * 3 + 2] + wSide * smoothBuf[(p + 1) * 3 + 2];
      }
    }
    const rawR = sampleCleanColors[aPos * 3];
    const rawG = sampleCleanColors[aPos * 3 + 1];
    const rawB = sampleCleanColors[aPos * 3 + 2];
    const rawLuma = Math.max(1e-4, 0.34 * rawR + 0.48 * rawG + 0.18 * rawB);
    const clampedLumaRatio = clamp4(rawLuma / mustBaseLuma, 0.78, 1.2);
    const localModR = mustBaseR * clampedLumaRatio;
    const localModG = mustBaseG * clampedLumaRatio;
    const localModB = mustBaseB * clampedLumaRatio;
    const depthShade = 0.78 + 0.26 * clamp4(depthTierT, 0, 1);
    const warmJitter = (rng() - 0.5) * 0.08;
    const baseCr = (mustBaseR * 0.76 + localModR * 0.24) * (1 + warmJitter) * depthShade;
    const baseCg = (mustBaseG * 0.76 + localModG * 0.24) * (1 + warmJitter * 0.7) * depthShade;
    const baseCb = (mustBaseB * 0.76 + localModB * 0.24) * (1 + warmJitter * 0.35) * depthShade;
    const barrelNormalY = (vRow - 0.44) * 0.42 + (depthTierT - 0.55) * 0.24;
    let pnx = lipNx * 0.8 + tri.pnx * 0.2;
    let pny = clamp4(
      lipNy * 0.55 + tri.pny * 0.15 + barrelNormalY,
      -0.36,
      0.34
    );
    let pnz = Math.max(0.38, lipNz * 0.8 + tri.pnz * 0.2);
    const pnl = Math.hypot(pnx, pny, pnz) || 1;
    pnx /= pnl;
    pny /= pnl;
    pnz /= pnl;
    const rowCaliber = 0.74 + 0.34 * (1 - vRow);
    const lateralCaliber = 1 - 0.28 * smoothstep4(0.65, 1, absU);
    const tierCaliber = 0.9 + 0.16 * (1 - Math.abs(depthTierT - 0.65));
    const widthScale = mustWidthScale * rowCaliber * lateralCaliber * tierCaliber * (0.88 + rng() * 0.25);
    const depthCavityAO = clamp4(
      (1 - clamp4(depthTierT, 0, 1.05)) * 0.38 + tri.cavity * 0.16,
      0.04,
      0.48
    );
    const outIdx = startOffset + written;
    const isGuide = k % guideStride === 0;
    const microBundleId = clamp4((tuftIdxX + 0.5) / tuftCols, 0, 1);
    writeFacialStrandAttributes(
      outIdx,
      pointsPerStrand,
      1,
      isGuide,
      widthScale,
      rng(),
      microBundleId,
      depthCavityAO,
      lipNx,
      lipNy,
      lipNz,
      baseCr,
      baseCg,
      baseCb,
      pnx,
      pny,
      pnz,
      ptsScratch,
      volume,
      false,
      hitScratch,
      out
    );
    written++;
  }
  return written;
}
function generateStubbleZoneStrands(stubbleActiveList, quota, startOffset, pointsPerStrand, surface, volume, config, rng, hitScratch, ptsScratch, out) {
  if (quota <= 0 || stubbleActiveList.length === 0) return 0;
  const { samples } = surface;
  const {
    activeSampleIndices,
    inferredRootPositions,
    sampleFlowDirections,
    sampleCleanColors,
    semantics
  } = volume;
  const [noseX] = semantics.noseTip;
  const { chinY, faceUnit } = semantics;
  const cand = stubbleActiveList.map((aPos) => {
    const s = samples[activeSampleIndices[aPos]];
    const chinBoost = 1 + 0.42 * (1 - smoothstep4(chinY, chinY + faceUnit * 0.45, s.py));
    return {
      aPos,
      sortKey: s.px - noseX + s.py * 0.35,
      weight: Math.max(1e-10, s.area * chinBoost)
    };
  });
  cand.sort((a, b) => a.sortKey - b.sortKey);
  const cum = new Float64Array(cand.length);
  let totalW = 0;
  for (let i = 0; i < cand.length; i++) {
    totalW += cand[i].weight;
    cum[i] = totalW;
  }
  const mm = Math.max(1e-3, faceUnit / 76);
  const userScale = clamp4(config.stubbleLengthScale ?? 1, 0.3, 2.4);
  const stubbleWidthScale = clamp4(config.stubbleWidthScale ?? 1, 0.35, 2.4);
  const baseStubbleLen = 3.8 * mm * userScale;
  const segments = pointsPerStrand - 1;
  const guideStride = Math.max(12, Math.round(quota / 64));
  let written = 0;
  for (let k = 0; k < quota; k++) {
    const stratT = (k + 0.15 + 0.7 * rng()) / quota;
    const pick = binarySearchCumulative(cum, stratT * totalW);
    const aPos = cand[pick].aPos;
    const tri = samples[activeSampleIndices[aPos]];
    let u = (radicalInverse(k + 11, 2) + rng() * 0.2) % 1;
    let v = (radicalInverse(k + 11, 3) + rng() * 0.2) % 1;
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const w = 1 - u - v;
    const sx = tri.ax * w + tri.bx * u + tri.cx * v;
    const sy = tri.ay * w + tri.by * u + tri.cy * v;
    const sz = tri.az * w + tri.bz * u + tri.cz * v;
    const p0x = sx + (inferredRootPositions[aPos * 3] - tri.px) * 0.85;
    const p0y = sy + (inferredRootPositions[aPos * 3 + 1] - tri.py) * 0.85;
    const p0z = sz + (inferredRootPositions[aPos * 3 + 2] - tri.pz) * 0.85;
    let nx = tri.pnx;
    let ny = tri.pny;
    let nz = tri.pnz;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;
    let fx = sampleFlowDirections[aPos * 3] + (rng() - 0.5) * 0.12;
    let fy = sampleFlowDirections[aPos * 3 + 1] + (rng() - 0.5) * 0.08;
    let fz = sampleFlowDirections[aPos * 3 + 2] + (rng() - 0.5) * 0.12;
    const fl = Math.hypot(fx, fy, fz) || 1;
    fx /= fl;
    fy /= fl;
    fz /= fl;
    let dirX = fx * 0.88 + nx * 0.38;
    let dirY = fy * 0.88 + ny * 0.38;
    let dirZ = fz * 0.88 + nz * 0.38;
    const dl = Math.hypot(dirX, dirY, dirZ) || 1;
    dirX /= dl;
    dirY /= dl;
    dirZ /= dl;
    const bristleLen = baseStubbleLen * (0.78 + 0.44 * rng());
    ptsScratch[0] = p0x;
    ptsScratch[1] = p0y;
    ptsScratch[2] = p0z;
    for (let p = 1; p < pointsPerStrand; p++) {
      const s = p / segments;
      const d = s * bristleLen;
      const bend = 0.08 * s * s * bristleLen;
      ptsScratch[p * 3] = p0x + dirX * d;
      ptsScratch[p * 3 + 1] = p0y + dirY * d - bend;
      ptsScratch[p * 3 + 2] = p0z + dirZ * d;
    }
    writeFacialStrandAttributes(
      startOffset + written,
      pointsPerStrand,
      3,
      k % guideStride === 0,
      stubbleWidthScale * (0.9 + rng() * 0.3),
      rng(),
      rng(),
      tri.cavity * 0.4,
      nx,
      ny,
      nz,
      sampleCleanColors[aPos * 3],
      sampleCleanColors[aPos * 3 + 1],
      sampleCleanColors[aPos * 3 + 2],
      nx,
      ny,
      nz,
      ptsScratch,
      volume,
      false,
      hitScratch,
      out
    );
    written++;
  }
  return written;
}
function generateEyebrowZoneStrands(browActiveList, quota, startOffset, pointsPerStrand, surface, volume, config, rng, hitScratch, ptsScratch, out) {
  if (quota <= 0 || browActiveList.length === 0) return 0;
  const { samples } = surface;
  const {
    activeSampleIndices,
    inferredRootPositions,
    sampleCleanColors,
    semantics
  } = volume;
  const [noseX] = semantics.noseTip;
  const { browY, faceUnit } = semantics;
  let leftSumY = 0, leftW = 0, rightSumY = 0, rightW = 0;
  for (let i = 0; i < browActiveList.length; i++) {
    const s = samples[activeSampleIndices[browActiveList[i]]];
    if (s.px >= noseX) {
      rightSumY += s.py * s.area;
      rightW += s.area;
    } else {
      leftSumY += s.py * s.area;
      leftW += s.area;
    }
  }
  const rightMidY = rightW > 1e-10 ? rightSumY / rightW : browY;
  const leftMidY = leftW > 1e-10 ? leftSumY / leftW : browY;
  const cand = browActiveList.map((aPos) => {
    const s = samples[activeSampleIndices[aPos]];
    return {
      aPos,
      sortX: s.px,
      weight: Math.max(1e-10, s.area)
    };
  });
  cand.sort((a, b) => a.sortX - b.sortX);
  const cum = new Float64Array(cand.length);
  let totalW = 0;
  for (let i = 0; i < cand.length; i++) {
    totalW += cand[i].weight;
    cum[i] = totalW;
  }
  const mm = Math.max(1e-3, faceUnit / 76);
  const userScale = clamp4(config.eyebrowLengthScale ?? 1, 0.35, 2.2);
  const browWidthScale = clamp4(config.eyebrowWidthScale ?? 1, 0.35, 2.4);
  const baseBrowLen = 8.2 * mm * userScale;
  const segments = pointsPerStrand - 1;
  const guideStride = Math.max(8, Math.round(quota / 48));
  let written = 0;
  for (let k = 0; k < quota; k++) {
    const stratT = (k + 0.15 + 0.7 * rng()) / quota;
    const pick = binarySearchCumulative(cum, stratT * totalW);
    const aPos = cand[pick].aPos;
    const tri = samples[activeSampleIndices[aPos]];
    let u = (radicalInverse(k + 23, 2) + rng() * 0.18) % 1;
    let v = (radicalInverse(k + 23, 3) + rng() * 0.18) % 1;
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const w = 1 - u - v;
    const sx = tri.ax * w + tri.bx * u + tri.cx * v;
    const sy = tri.ay * w + tri.by * u + tri.cy * v;
    const sz = tri.az * w + tri.bz * u + tri.cz * v;
    const p0x = sx + (inferredRootPositions[aPos * 3] - tri.px) * 0.85;
    const p0y = sy + (inferredRootPositions[aPos * 3 + 1] - tri.py) * 0.85;
    const p0z = sz + (inferredRootPositions[aPos * 3 + 2] - tri.pz) * 0.85;
    let nx = tri.pnx;
    let ny = tri.pny;
    let nz = tri.pnz;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;
    const sideSign = p0x >= noseX ? 1 : -1;
    const midY = sideSign > 0 ? rightMidY : leftMidY;
    const uBrow = clamp4(
      (Math.abs(p0x - noseX) - faceUnit * 0.09) / (faceUnit * 0.34),
      0,
      1
    );
    const vRel = clamp4((p0y - midY) / (faceUnit * 0.055), -1, 1);
    const medialUp = 0.62 * (1 - smoothstep4(0, 0.34, uBrow));
    const herringboneBody = -vRel * 0.26 * smoothstep4(0.14, 0.4, uBrow) * (1 - smoothstep4(0.75, 1, uBrow));
    const tailDrop = -0.34 * smoothstep4(0.58, 1, uBrow);
    const pitchAngle = medialUp + herringboneBody + tailDrop + (rng() - 0.5) * 0.07;
    const rawTx = sideSign * Math.cos(pitchAngle);
    const rawTy = Math.sin(pitchAngle);
    const rawTz = -0.18 * smoothstep4(0.25, 1, uBrow);
    const tDotN = rawTx * nx + rawTy * ny + rawTz * nz;
    let tx = rawTx - tDotN * nx;
    let ty = rawTy - tDotN * ny;
    let tz = rawTz - tDotN * nz;
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl;
    ty /= tl;
    tz /= tl;
    const tailLenMod = 1 - 0.28 * smoothstep4(0.72, 1, uBrow);
    const browLen = baseBrowLen * tailLenMod * (0.84 + 0.3 * rng());
    ptsScratch[0] = p0x;
    ptsScratch[1] = p0y;
    ptsScratch[2] = p0z;
    for (let p = 1; p < pointsPerStrand; p++) {
      const s = p / segments;
      const d = s * browLen;
      const skinArch = Math.sin(s * Math.PI) * browLen * 0.14 + 5e-4 * s;
      const archCurveY = -0.12 * s * s * browLen;
      ptsScratch[p * 3] = p0x + tx * d + nx * skinArch;
      ptsScratch[p * 3 + 1] = p0y + ty * d + ny * skinArch + archCurveY;
      ptsScratch[p * 3 + 2] = p0z + tz * d + nz * skinArch;
    }
    writeFacialStrandAttributes(
      startOffset + written,
      pointsPerStrand,
      4,
      k % guideStride === 0,
      browWidthScale * (0.85 + rng() * 0.3),
      rng(),
      uBrow,
      tri.cavity * 0.35,
      nx,
      ny,
      nz,
      sampleCleanColors[aPos * 3],
      sampleCleanColors[aPos * 3 + 1],
      sampleCleanColors[aPos * 3 + 2],
      nx,
      ny,
      nz,
      ptsScratch,
      volume,
      false,
      hitScratch,
      out
    );
    written++;
  }
  return written;
}
function generateBeardZoneStrands(beardActiveList, quota, startOffset, pointsPerStrand, surface, volume, config, rng, hitScratch, ptsScratch, out) {
  if (quota <= 0 || beardActiveList.length === 0) return 0;
  const { samples } = surface;
  const {
    activeSampleIndices,
    inferredRootPositions,
    inferredRootNormals,
    inferredRootDepths,
    sampleFlowDirections,
    sampleCleanColors,
    semantics
  } = volume;
  let minBeardY = Infinity;
  let maxBeardY = -Infinity;
  for (let i = 0; i < beardActiveList.length; i++) {
    const s = samples[activeSampleIndices[beardActiveList[i]]];
    if (s.py < minBeardY) minBeardY = s.py;
    if (s.py > maxBeardY) maxBeardY = s.py;
  }
  const beardSpanY = Math.max(0.025, maxBeardY - minBeardY);
  const cand = beardActiveList.map((aPos) => {
    const s = samples[activeSampleIndices[aPos]];
    return {
      aPos,
      sortKey: s.px - semantics.noseTip[0],
      weight: Math.max(1e-10, s.area * (s.ny < -0.55 ? 0.35 : 1.15))
    };
  });
  cand.sort((a, b) => a.sortKey - b.sortKey);
  const cum = new Float64Array(cand.length);
  let totalW = 0;
  for (let i = 0; i < cand.length; i++) {
    totalW += cand[i].weight;
    cum[i] = totalW;
  }
  const rootDepthRatio = 0.88;
  const volumeFillRatio = 0.78;
  const beardLenScale = clamp4(config.beardLengthScale ?? 1, 0.4, 2.2);
  const beardWidthScale = clamp4(config.beardWidthScale ?? 1, 0.35, 2.4);
  const beardWave = clamp4(config.beardWaveAmount ?? 0.22, 0, 1);
  const silLock = clamp4(config.beardSilhouetteLock ?? 0.8, 0, 1);
  const segments = pointsPerStrand - 1;
  const guideStride = Math.max(10, Math.round(quota / 84));
  let written = 0;
  for (let k = 0; k < quota; k++) {
    const stratT = (k + 0.15 + 0.7 * rng()) / quota;
    const pick = binarySearchCumulative(cum, stratT * totalW);
    const aPos = cand[pick].aPos;
    const tri = samples[activeSampleIndices[aPos]];
    let u = (radicalInverse(k + 29, 2) + rng() * 0.2) % 1;
    let v = (radicalInverse(k + 29, 3) + rng() * 0.2) % 1;
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const w = 1 - u - v;
    const surfX = tri.ax * w + tri.bx * u + tri.cx * v;
    const surfY = tri.ay * w + tri.by * u + tri.cy * v;
    const surfZ = tri.az * w + tri.bz * u + tri.cz * v;
    const p0x = surfX + (inferredRootPositions[aPos * 3] - tri.px) * rootDepthRatio;
    const p0y = surfY + (inferredRootPositions[aPos * 3 + 1] - tri.py) * rootDepthRatio;
    const p0z = surfZ + (inferredRootPositions[aPos * 3 + 2] - tri.pz) * rootDepthRatio;
    let enx = inferredRootNormals[aPos * 3];
    let eny = inferredRootNormals[aPos * 3 + 1];
    let enz = inferredRootNormals[aPos * 3 + 2];
    const enl = Math.hypot(enx, eny, enz) || 1;
    enx /= enl;
    eny /= enl;
    enz /= enl;
    const recess = Math.max(25e-4, inferredRootDepths[aPos] * rootDepthRatio);
    const layerRoll = radicalInverse(k + 5, 3);
    const targetShellDepth = layerRoll < 0.35 * volumeFillRatio ? recess * (0.3 + 0.35 * rng()) : recess * (0.68 + 0.34 * rng());
    const remainingBeardDrop = clamp4(
      (p0y - minBeardY) * 0.92 + 0.012,
      0.016,
      beardSpanY * 1.12
    );
    const arcLen = remainingBeardDrop * beardLenScale * (0.78 + 0.34 * rng());
    const stepLen = arcLen / segments;
    let dx = sampleFlowDirections[aPos * 3] + (rng() - 0.5) * 0.11;
    let dy = sampleFlowDirections[aPos * 3 + 1];
    let dz = sampleFlowDirections[aPos * 3 + 2] + (rng() - 0.5) * 0.11;
    const dl = Math.hypot(dx, dy, dz) || 1;
    dx /= dl;
    dy /= dl;
    dz /= dl;
    const wavePhase = rng() * Math.PI * 2;
    const waveAmp = 2e-3 * (0.25 + beardWave * 1.15);
    ptsScratch[0] = p0x;
    ptsScratch[1] = p0y;
    ptsScratch[2] = p0z;
    let cx = p0x;
    let cy = p0y;
    let cz = p0z;
    for (let p = 1; p < pointsPerStrand; p++) {
      const s = p / segments;
      const emergence = 1 - Math.exp(-s * 5);
      if (p > 1 && volume.queryNearestSurface(cx, cy, cz, hitScratch, 2) && hitScratch.distSq < 0.045 * 0.045) {
        let hfx = hitScratch.fgx;
        let hfy = hitScratch.fgy;
        let hfz = hitScratch.fgz;
        if (hfx * dx + hfy * dy + hfz * dz < 0) {
          hfx = -hfx;
          hfy = -hfy;
          hfz = -hfz;
        }
        dx = dx * 0.65 + hfx * 0.35;
        dy = dy * 0.65 + hfy * 0.35 - 0.04 * s;
        dz = dz * 0.65 + hfz * 0.35;
        const ndl = Math.hypot(dx, dy, dz) || 1;
        dx /= ndl;
        dy /= ndl;
        dz /= ndl;
      }
      const lift = s < 0.28 ? targetShellDepth / (0.28 * segments) * (1 - s * 2.2) : 0;
      const wave = Math.sin(s * 7.5 + wavePhase) * waveAmp * emergence;
      cx += dx * stepLen + enx * Math.max(0, lift) + wave * enz;
      cy += dy * stepLen + eny * Math.max(0, lift);
      cz += dz * stepLen + enz * Math.max(0, lift) - wave * enx;
      if (s > 0.25 && silLock > 0.2 && volume.queryNearestSurface(cx, cy, cz, hitScratch, 2) && hitScratch.distSq < 0.04 * 0.04) {
        const signed = (cx - hitScratch.px) * hitScratch.pnx + (cy - hitScratch.py) * hitScratch.pny + (cz - hitScratch.pz) * hitScratch.pnz;
        if (signed > 25e-4) {
          const pull = (signed - 25e-4) * silLock * 0.65;
          cx -= hitScratch.pnx * pull;
          cy -= hitScratch.pny * pull;
          cz -= hitScratch.pnz * pull;
        }
      }
      ptsScratch[p * 3] = cx;
      ptsScratch[p * 3 + 1] = cy;
      ptsScratch[p * 3 + 2] = cz;
    }
    writeFacialStrandAttributes(
      startOffset + written,
      pointsPerStrand,
      2,
      k % guideStride === 0,
      beardWidthScale * (0.95 + rng() * 0.3),
      rng(),
      rng(),
      tri.cavity * 0.55,
      enx,
      eny,
      enz,
      sampleCleanColors[aPos * 3],
      sampleCleanColors[aPos * 3 + 1],
      sampleCleanColors[aPos * 3 + 2],
      tri.pnx,
      tri.pny,
      tri.pnz,
      ptsScratch,
      volume,
      config.textureMode === "alongStrand",
      hitScratch,
      out
    );
    written++;
  }
  return written;
}
function computeFacialHairBudget(facialActivePositions, volume, config) {
  const { sampleGroupIds } = volume;
  let hasMust = false;
  let hasBeard = false;
  let hasStubble = false;
  let hasBrow = false;
  for (let i = 0; i < facialActivePositions.length; i++) {
    const gid = sampleGroupIds[facialActivePositions[i]];
    if (gid === 1) hasMust = true;
    else if (gid === 2) hasBeard = true;
    else if (gid === 3) hasStubble = true;
    else if (gid === 4) hasBrow = true;
  }
  const legacyMustScale = clamp4(config.mustacheDensityScale ?? 1, 0.35, 2.5);
  const mustache = hasMust ? clamp4(
    Math.round(
      config.mustacheStrandCount !== void 0 ? config.mustacheStrandCount : 3800 * legacyMustScale
    ),
    120,
    12e3
  ) : 0;
  const beard = hasBeard ? clamp4(Math.round(config.beardStrandCount ?? 2600), 150, 14e3) : 0;
  const stubble = hasStubble ? clamp4(Math.round(config.stubbleStrandCount ?? 3200), 150, 16e3) : 0;
  const eyebrows = hasBrow ? clamp4(Math.round(config.eyebrowStrandCount ?? 950), 80, 6e3) : 0;
  return {
    mustache,
    beard,
    stubble,
    eyebrows,
    total: mustache + beard + stubble + eyebrows
  };
}
function generateFacialHairStrands(facialActivePositions, quotas, startStrandOffset, pointsPerStrand, surface, volume, config, hitScratch, out) {
  if (quotas.total <= 0 || facialActivePositions.length === 0) return 0;
  const { sampleGroupIds } = volume;
  const mustList = [];
  const beardList = [];
  const stubbleList = [];
  const browList = [];
  for (let i = 0; i < facialActivePositions.length; i++) {
    const aPos = facialActivePositions[i];
    const gid = sampleGroupIds[aPos];
    if (gid === 1) mustList.push(aPos);
    else if (gid === 2) beardList.push(aPos);
    else if (gid === 3) stubbleList.push(aPos);
    else if (gid === 4) browList.push(aPos);
  }
  const ptsScratch = new Float32Array(pointsPerStrand * 3);
  const baseSeed = config.seed >>> 0;
  let written = 0;
  if (quotas.mustache > 0 && mustList.length > 0) {
    written += generateMustacheZoneStrands(
      mustList,
      quotas.mustache,
      startStrandOffset + written,
      pointsPerStrand,
      surface,
      volume,
      config,
      createZoneRng(baseSeed, 1369949153),
      hitScratch,
      ptsScratch,
      out
    );
  }
  if (quotas.beard > 0 && beardList.length > 0) {
    written += generateBeardZoneStrands(
      beardList,
      quotas.beard,
      startStrandOffset + written,
      pointsPerStrand,
      surface,
      volume,
      config,
      createZoneRng(baseSeed, 731175155),
      hitScratch,
      ptsScratch,
      out
    );
  }
  if (quotas.stubble > 0 && stubbleList.length > 0) {
    written += generateStubbleZoneStrands(
      stubbleList,
      quotas.stubble,
      startStrandOffset + written,
      pointsPerStrand,
      surface,
      volume,
      config,
      createZoneRng(baseSeed, 1944164939),
      hitScratch,
      ptsScratch,
      out
    );
  }
  if (quotas.eyebrows > 0 && browList.length > 0) {
    written += generateEyebrowZoneStrands(
      browList,
      quotas.eyebrows,
      startStrandOffset + written,
      pointsPerStrand,
      surface,
      volume,
      config,
      createZoneRng(baseSeed, 2495770397),
      hitScratch,
      ptsScratch,
      out
    );
  }
  return written;
}

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/stages/4_strandTracer.ts
function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function clamp5(v, min, max) {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}
function smoothstep5(edge0, edge1, x) {
  const t = clamp5((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}
function pickByCumulativeWeight(cumWeights, target) {
  let lo = 0;
  let hi = cumWeights.length - 1;
  while (lo < hi) {
    const mid = lo + hi >>> 1;
    if (cumWeights[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
function hashClumpCell(ix, iy, iz) {
  return ix + 256 & 511 | (iy + 256 & 511) << 9 | (iz + 256 & 511) << 18;
}
var _skinProjScratch = new Float32Array(3);
var _finalPosScratch = new Float32Array(128 * 3);
var _tracerTanScratch = new Float64Array(3);
var _tracerFrameScratch = new Float64Array(6);
function resolveGenerationMethod(volume, config) {
  const requested = config.generationMethod ?? "macroLocks";
  const hasLocks = volume.macroLocks.locks.length > 0;
  if (requested === "macroLocks") {
    return hasLocks ? "macroLocks" : "flowField";
  }
  if (requested === "flowField") {
    return "flowField";
  }
  if (hasLocks) {
    return "macroLocks";
  }
  return "flowField";
}
function finalizeStrandGeometryAndAttributes(strandIndex, groupId, isGuide, strandIdRand, clumpId, curlPhase, curlAmount, curlFrequency, isInnerFillLayer, isAboveEarRoot, pointsPerStrand, rawPts, initNormalX, initNormalY, initNormalZ, pointColors, pointProxyNormals, pointCavities, rootCr, rootCg, rootCb, rootCavity, textureMode, volume, hitScratch, cloudOut) {
  const segments = pointsPerStrand - 1;
  const requiredFloats = pointsPerStrand * 3;
  if (_finalPosScratch.length < requiredFloats) {
    _finalPosScratch = new Float32Array(requiredFloats);
  }
  const baseOut = strandIndex * requiredFloats;
  cloudOut.strandGroupIds[strandIndex] = groupId;
  cloudOut.strandGuideFlags[strandIndex] = isGuide ? 1 : 0;
  const initNl = Math.hypot(initNormalX, initNormalY, initNormalZ) || 1;
  const unitInitNx = initNormalX / initNl;
  const unitInitNy = initNormalY / initNl;
  const unitInitNz = initNormalZ / initNl;
  let prevNx = unitInitNx;
  let prevNy = unitInitNy;
  let prevNz = unitInitNz;
  let prevTx = 0;
  let prevTy = -1;
  let prevTz = 0;
  const zoneCurlScale = groupId === 3 ? 0.03 : groupId === 4 ? 0.05 : groupId === 1 ? 0.18 : groupId === 2 ? 0.55 : 1;
  const projectSkin = groupId === 0 ? volume.projectOutsideMannequinSkin : void 0;
  for (let p = 0; p < pointsPerStrand; p++) {
    const t = p / segments;
    computeCurvePointTangent(
      rawPts,
      0,
      pointsPerStrand,
      p,
      _tracerTanScratch,
      prevTx,
      prevTy,
      prevTz
    );
    const tx = _tracerTanScratch[0];
    const ty = _tracerTanScratch[1];
    const tz = _tracerTanScratch[2];
    prevTx = tx;
    prevTy = ty;
    prevTz = tz;
    stepNormalBishopFrame(
      tx,
      ty,
      tz,
      prevNx,
      prevNy,
      prevNz,
      unitInitNx,
      unitInitNy,
      unitInitNz,
      _tracerFrameScratch
    );
    const sx = _tracerFrameScratch[0];
    const sy = _tracerFrameScratch[1];
    const sz = _tracerFrameScratch[2];
    const fnx = _tracerFrameScratch[3];
    const fny = _tracerFrameScratch[4];
    const fnz = _tracerFrameScratch[5];
    prevNx = fnx;
    prevNy = fny;
    prevNz = fnz;
    let px = rawPts[p * 3];
    let py = rawPts[p * 3 + 1];
    let pz = rawPts[p * 3 + 2];
    if (curlAmount > 5e-3 && p > 0) {
      const angle = curlPhase + t * Math.PI * 2 * curlFrequency;
      const env = smoothstep5(0.12, 0.45, t) * Math.sin(Math.min(1, t * 1.1) * Math.PI * 0.72);
      const radius = curlAmount * 0.0165 * zoneCurlScale * (isInnerFillLayer ? 0.55 : 1) * env;
      const cCos = Math.cos(angle) * radius;
      const cSin = Math.sin(angle) * radius * 0.52;
      px += sx * cCos + fnx * cSin;
      py += sy * cCos + fny * cSin;
      pz += sz * cCos + fnz * cSin;
      if (projectSkin) {
        const clear = 8e-4 + 2e-3 * smoothstep5(0, 0.16, t);
        if (projectSkin(px, py, pz, clear, _skinProjScratch, isAboveEarRoot)) {
          px = _skinProjScratch[0];
          py = _skinProjScratch[1];
          pz = _skinProjScratch[2];
        }
      }
    }
    _finalPosScratch[p * 3] = px;
    _finalPosScratch[p * 3 + 1] = py;
    _finalPosScratch[p * 3 + 2] = pz;
  }
  if (groupId === 0) {
    const { chinY, earCenter, craniumRadii } = volume.semantics;
    const earCy = earCenter[1];
    const cranR = Math.max(0.075, (craniumRadii[0] + craniumRadii[1] + craniumRadii[2]) / 3);
    for (let p = 0; p < segments; p++) {
      const i0 = p * 3;
      const i1 = (p + 1) * 3;
      const p0x = _finalPosScratch[i0];
      const p0y = _finalPosScratch[i0 + 1];
      const p0z = _finalPosScratch[i0 + 2];
      const p1x = _finalPosScratch[i1];
      const p1y = _finalPosScratch[i1 + 1];
      const p1z = _finalPosScratch[i1 + 2];
      const mx = 0.5 * (p0x + p1x);
      const my = 0.5 * (p0y + p1y);
      const mz = 0.5 * (p0z + p1z);
      if (my < chinY) continue;
      if (pointProxyNormals && my >= earCy) {
        const cdx = p1x - p0x;
        const cdy = p1y - p0y;
        const cdz = p1z - p0z;
        const chordLenSq = cdx * cdx + cdy * cdy + cdz * cdz;
        if (chordLenSq > 0.026 * 0.026) {
          const sagitta = Math.min(
            8e-3,
            (chordLenSq - 0.026 * 0.026) / (6.8 * cranR)
          );
          let onx = pointProxyNormals[i0] + pointProxyNormals[i1];
          let ony = pointProxyNormals[i0 + 1] + pointProxyNormals[i1 + 1];
          let onz = pointProxyNormals[i0 + 2] + pointProxyNormals[i1 + 2];
          const onl = Math.hypot(onx, ony, onz) || 1;
          onx /= onl;
          ony /= onl;
          onz /= onl;
          if (p > 0) {
            _finalPosScratch[i0] += onx * sagitta * 0.55;
            _finalPosScratch[i0 + 1] += ony * sagitta * 0.55;
            _finalPosScratch[i0 + 2] += onz * sagitta * 0.55;
          }
          _finalPosScratch[i1] += onx * sagitta * (p === 0 ? 0.95 : 0.55);
          _finalPosScratch[i1 + 1] += ony * sagitta * (p === 0 ? 0.95 : 0.55);
          _finalPosScratch[i1 + 2] += onz * sagitta * (p === 0 ? 0.95 : 0.55);
        }
      }
      if (projectSkin) {
        for (const alpha of [0.5, 0.25, 0.75]) {
          const umx = _finalPosScratch[i0] + (_finalPosScratch[i1] - _finalPosScratch[i0]) * alpha;
          const umy = _finalPosScratch[i0 + 1] + (_finalPosScratch[i1 + 1] - _finalPosScratch[i0 + 1]) * alpha;
          const umz = _finalPosScratch[i0 + 2] + (_finalPosScratch[i1 + 2] - _finalPosScratch[i0 + 2]) * alpha;
          const clearMid = 16e-4 + 14e-4 * smoothstep5(0, 0.2, (p + alpha) / segments);
          if (projectSkin(
            umx,
            umy,
            umz,
            clearMid,
            _skinProjScratch,
            isAboveEarRoot
          )) {
            let dMx = _skinProjScratch[0] - umx;
            let dMy = _skinProjScratch[1] - umy;
            let dMz = _skinProjScratch[2] - umz;
            const dMLen = Math.hypot(dMx, dMy, dMz);
            if (dMLen > 0.032) {
              const sCap = 0.032 / dMLen;
              dMx *= sCap;
              dMy *= sCap;
              dMz *= sCap;
            }
            if (p === 0) {
              const invA = Math.min(1.65, 1 / Math.max(0.35, alpha));
              _finalPosScratch[i1] += dMx * invA;
              _finalPosScratch[i1 + 1] += dMy * invA;
              _finalPosScratch[i1 + 2] += dMz * invA;
            } else {
              _finalPosScratch[i0] += dMx * 1.05;
              _finalPosScratch[i0 + 1] += dMy * 1.05;
              _finalPosScratch[i0 + 2] += dMz * 1.05;
              _finalPosScratch[i1] += dMx * 1.05;
              _finalPosScratch[i1 + 1] += dMy * 1.05;
              _finalPosScratch[i1 + 2] += dMz * 1.05;
              if (projectSkin(
                _finalPosScratch[i0],
                _finalPosScratch[i0 + 1],
                _finalPosScratch[i0 + 2],
                clearMid,
                _skinProjScratch,
                isAboveEarRoot
              )) {
                _finalPosScratch[i0] = _skinProjScratch[0];
                _finalPosScratch[i0 + 1] = _skinProjScratch[1];
                _finalPosScratch[i0 + 2] = _skinProjScratch[2];
              }
            }
            if (projectSkin(
              _finalPosScratch[i1],
              _finalPosScratch[i1 + 1],
              _finalPosScratch[i1 + 2],
              clearMid,
              _skinProjScratch,
              isAboveEarRoot
            )) {
              _finalPosScratch[i1] = _skinProjScratch[0];
              _finalPosScratch[i1 + 1] = _skinProjScratch[1];
              _finalPosScratch[i1 + 2] = _skinProjScratch[2];
            }
          }
        }
      }
    }
  }
  prevNx = unitInitNx;
  prevNy = unitInitNy;
  prevNz = unitInitNz;
  prevTx = 0;
  prevTy = -1;
  prevTz = 0;
  for (let p = 0; p < pointsPerStrand; p++) {
    const t = p / segments;
    const outIdx = baseOut + p * 3;
    const px = _finalPosScratch[p * 3];
    const py = _finalPosScratch[p * 3 + 1];
    const pz = _finalPosScratch[p * 3 + 2];
    computeCurvePointTangent(
      _finalPosScratch,
      0,
      pointsPerStrand,
      p,
      _tracerTanScratch,
      prevTx,
      prevTy,
      prevTz
    );
    const tx = _tracerTanScratch[0];
    const ty = _tracerTanScratch[1];
    const tz = _tracerTanScratch[2];
    prevTx = tx;
    prevTy = ty;
    prevTz = tz;
    stepNormalBishopFrame(
      tx,
      ty,
      tz,
      prevNx,
      prevNy,
      prevNz,
      unitInitNx,
      unitInitNy,
      unitInitNz,
      _tracerFrameScratch
    );
    const sx = _tracerFrameScratch[0];
    const sy = _tracerFrameScratch[1];
    const sz = _tracerFrameScratch[2];
    const fnx = _tracerFrameScratch[3];
    const fny = _tracerFrameScratch[4];
    const fnz = _tracerFrameScratch[5];
    prevNx = fnx;
    prevNy = fny;
    prevNz = fnz;
    let cr = rootCr;
    let cg = rootCg;
    let cb = rootCb;
    let pnx = initNormalX;
    let pny = initNormalY;
    let pnz = initNormalZ;
    const deepRootOcclusion = isInnerFillLayer ? 0.44 : 0.26 * (1 - t);
    let cavity = Math.min(1, rootCavity + deepRootOcclusion);
    if (pointColors && pointProxyNormals && pointCavities) {
      pnx = pointProxyNormals[p * 3];
      pny = pointProxyNormals[p * 3 + 1];
      pnz = pointProxyNormals[p * 3 + 2];
      cavity = Math.min(
        1,
        pointCavities[p] * (1 - t * 0.45) + deepRootOcclusion * (1 - t)
      );
      if (textureMode === "alongStrand") {
        cr = pointColors[p * 3];
        cg = pointColors[p * 3 + 1];
        cb = pointColors[p * 3 + 2];
      }
    } else if (p > 1 && volume.queryNearestSurface(px, py, pz, hitScratch, groupId)) {
      pnx = hitScratch.pnx;
      pny = hitScratch.pny;
      pnz = hitScratch.pnz;
      cavity = Math.min(
        1,
        hitScratch.cavity * (1 - t * 0.55) + deepRootOcclusion * (1 - t)
      );
      if (textureMode === "alongStrand") {
        cr = hitScratch.cr;
        cg = hitScratch.cg;
        cb = hitScratch.cb;
      }
    }
    cloudOut.positions[outIdx] = px;
    cloudOut.positions[outIdx + 1] = py;
    cloudOut.positions[outIdx + 2] = pz;
    cloudOut.tangents[outIdx] = tx;
    cloudOut.tangents[outIdx + 1] = ty;
    cloudOut.tangents[outIdx + 2] = tz;
    cloudOut.sideVectors[outIdx] = sx;
    cloudOut.sideVectors[outIdx + 1] = sy;
    cloudOut.sideVectors[outIdx + 2] = sz;
    cloudOut.fiberNormals[outIdx] = fnx;
    cloudOut.fiberNormals[outIdx + 1] = fny;
    cloudOut.fiberNormals[outIdx + 2] = fnz;
    cloudOut.proxyNormals[outIdx] = pnx;
    cloudOut.proxyNormals[outIdx + 1] = pny;
    cloudOut.proxyNormals[outIdx + 2] = pnz;
    cloudOut.colors[outIdx] = cr;
    cloudOut.colors[outIdx + 1] = cg;
    cloudOut.colors[outIdx + 2] = cb;
    cloudOut.pointMeta[outIdx] = strandIdRand;
    cloudOut.pointMeta[outIdx + 1] = clumpId;
    cloudOut.pointMeta[outIdx + 2] = cavity;
  }
}
function expandMacroLockStrands(locks, macroStrandBudget, startStrandOffset, pointsPerStrand, config, surface, volume, rng, hitScratch, strandWidthScales, cloudOut) {
  if (locks.length === 0 || macroStrandBudget <= 0) return 0;
  const lockCount = locks.length;
  const segments = pointsPerStrand - 1;
  const rootDepthRatio = config.rootDepth ?? 0.88;
  const volumeFillRatio = config.volumeFill ?? 0.78;
  const silLock = config.silhouetteLock;
  const lockRoundness = clamp5(config.lockRoundness ?? 0.64, 0, 1);
  const lockDisarray = clamp5(config.lockInternalDisarray ?? 0.52, 0, 1);
  const lockRootLift = clamp5(config.lockRootLift ?? 0.45, 0, 1);
  const rootShingling = clamp5(config.rootShingling ?? 0.82, 0, 1);
  const basalRatioConfig = 0.3;
  const userLengthMod = clamp5(config.strandLength / 0.215, 0.45, 1.32);
  const {
    resolvedHairstyle,
    noseTip,
    foreheadHairlineY,
    chinY,
    faceUnit,
    craniumCenter,
    craniumRadii,
    earCenter,
    earRadii,
    isCustomRootPoints
  } = volume.semantics;
  const [noseX, , noseZ] = noseTip;
  const [cranCx, cranCy, cranCz] = craniumCenter;
  const [cranRx, cranRy, cranRz] = craniumRadii;
  const [, earCy, earCz] = earCenter;
  const [, earRy, earRz] = earRadii;
  const isShortHaircut = resolvedHairstyle === "shortMedium";
  const projectSkin = volume.projectOutsideMannequinSkin;
  const maxStCount = locks[0].stationCount;
  const allScalpSupport = new Float32Array(lockCount * maxStCount);
  const supportScratch = new Float32Array(maxStCount);
  const lockSupportedCount = new Int32Array(lockCount);
  const lockSubClumps = new Array(lockCount);
  const lockTwistDirs = new Int8Array(lockCount);
  for (let l = 0; l < lockCount; l++) {
    const lk = locks[l];
    const M = lk.stationCount;
    const maxSt = M - 1;
    const baseOff = l * maxStCount;
    let supported = 0;
    for (let s = 0; s < M; s++) {
      const sw = Math.max(0, lk.stationScalpWeights[s]);
      if (s > 0 && sw > 0) supported++;
      allScalpSupport[baseOff + s] = sw > 0 ? 1 : 0;
    }
    for (let pass = 0; pass < 3; pass++) {
      for (let s = 0; s < M; s++) {
        const sp = Math.max(0, s - 1);
        const sn = Math.min(maxSt, s + 1);
        supportScratch[s] = allScalpSupport[baseOff + sp] * 0.25 + allScalpSupport[baseOff + s] * 0.5 + allScalpSupport[baseOff + sn] * 0.25;
      }
      for (let s = 0; s < M; s++) {
        allScalpSupport[baseOff + s] = supportScratch[s];
      }
    }
    lockSupportedCount[l] = supported;
    const subClumpCount = 5;
    const subClumps = [];
    const baseLockPhase = rng() * Math.PI * 2;
    lockTwistDirs[l] = rng() < 0.5 ? -1 : 1;
    for (let sc = 0; sc < subClumpCount; sc++) {
      if (sc === 0) {
        subClumps.push({
          id: (l * 7 + 1) % 997 / 997,
          cu: 0,
          cv: 0.12 * lockRoundness,
          phase: baseLockPhase
        });
      } else {
        const goldenAngle = sc * 2.399963 + baseLockPhase;
        const radial = (0.32 + 0.58 * Math.sqrt(sc / subClumpCount)) * (0.85 + rng() * 0.25);
        subClumps.push({
          id: (l * 7 + sc + 1) % 997 / 997,
          cu: clamp5(Math.cos(goldenAngle) * radial, -0.94, 0.94),
          cv: clamp5(
            Math.sin(goldenAngle) * radial * (0.28 + 0.72 * lockRoundness) + 0.08 * lockRoundness,
            -0.78,
            0.96
          ),
          phase: baseLockPhase + (rng() - 0.5) * 0.75
        });
      }
    }
    lockSubClumps[l] = subClumps;
  }
  const { samples } = surface;
  const {
    activeSampleIndices,
    sampleGroupIds,
    inferredRootPositions,
    inferredRootNormals,
    sampleFlowDirections
  } = volume;
  const triangleLockIds = volume.macroLocks.triangleLockIds;
  const lowerHairlineFloorY = chinY + faceUnit * 0.035;
  const domeTopY = cranCy + cranRy * 1.18;
  const domeSpanY = Math.max(0.08, domeTopY - lowerHairlineFloorY);
  const AZ_BINS = 36;
  const EL_BINS = 18;
  const SCALP_CELLS = AZ_BINS * EL_BINS;
  const scalpBedPos = [];
  const scalpBedRawW = [];
  const scalpBedCell = [];
  const scalpBedBoost = [];
  const cellSumRawW = new Float64Array(SCALP_CELLS);
  let totalGroup0Area = 0;
  let detachedGroup0Area = 0;
  for (let i = 0; i < activeSampleIndices.length; i++) {
    if (sampleGroupIds[i] !== 0) continue;
    const tIdx = activeSampleIndices[i];
    const a = samples[tIdx].area;
    totalGroup0Area += a;
    if (volume.detachedHairMask && volume.detachedHairMask[tIdx] === 1) {
      detachedGroup0Area += a;
    }
  }
  const detachedScalpAreaShare = totalGroup0Area > 1e-9 ? detachedGroup0Area / totalGroup0Area : 0;
  if (!isCustomRootPoints) {
    for (let i = 0; i < activeSampleIndices.length; i++) {
      if (sampleGroupIds[i] !== 0) continue;
      const tIdx = activeSampleIndices[i];
      if (volume.detachedHairMask && volume.detachedHairMask[tIdx] === 1) {
        continue;
      }
      const tri = samples[tIdx];
      if (tri.area < 1e-9 || tri.py < lowerHairlineFloorY) continue;
      const irx = inferredRootPositions[i * 3];
      const iry = inferredRootPositions[i * 3 + 1];
      const irz = inferredRootPositions[i * 3 + 2];
      if (iry < chinY + faceUnit * 0.02) continue;
      if (tri.py < earCy) {
        const cdx = tri.px - cranCx;
        const cdy = tri.py - cranCy;
        const cdz = tri.pz - cranCz;
        if (tri.pnx * cdx + tri.pny * cdy + tri.pnz * cdz < -0.01) {
          continue;
        }
      }
      if (!isShortHaircut && Math.abs(irx - noseX) < cranRx * 0.64 && tri.pz > noseZ - faceUnit * 0.28 && iry < foreheadHairlineY - faceUnit * 0.08) {
        continue;
      }
      const qCran = Math.hypot(
        (irx - cranCx) / cranRx,
        (iry - cranCy) / cranRy,
        (irz - cranCz) / cranRz
      );
      if (qCran > 1.48) continue;
      const rnx = inferredRootNormals[i * 3];
      const rny = inferredRootNormals[i * 3 + 1];
      const rnz = inferredRootNormals[i * 3 + 2];
      const cosTilt = Math.max(
        0.14,
        Math.abs(tri.nx * rnx + tri.ny * rny + tri.nz * rnz)
      );
      const rOuter = Math.max(
        0.04,
        Math.hypot(tri.px - cranCx, tri.py - cranCy, tri.pz - cranCz)
      );
      const rInner = Math.max(
        0.035,
        Math.hypot(irx - cranCx, iry - cranCy, irz - cranCz)
      );
      const sphereShrink = clamp5(rInner / rOuter * (rInner / rOuter), 0.3, 1.15);
      const rawProjArea = tri.area * cosTilt * sphereShrink;
      let regBoost = 1;
      if (iry >= foreheadHairlineY - faceUnit * 0.06) {
        regBoost = 1.32;
      } else if (Math.abs(irx - noseX) >= cranRx * 0.46 && iry >= earCy - earRy * 0.45 && irz >= earCz - earRz * 1.65) {
        regBoost = isShortHaircut ? 1.58 : 1.28;
      }
      const az = Math.atan2(irx - cranCx, irz - cranCz);
      const azNorm = clamp5((az + Math.PI) / (Math.PI * 2), 0, 0.999999);
      const elNorm = clamp5(
        (iry - lowerHairlineFloorY) / domeSpanY,
        0,
        0.999999
      );
      const azIdx = Math.floor(azNorm * AZ_BINS);
      const elIdx = Math.floor(elNorm * EL_BINS);
      const cellIdx = elIdx * AZ_BINS + azIdx;
      scalpBedPos.push(i);
      scalpBedRawW.push(rawProjArea);
      scalpBedCell.push(cellIdx);
      scalpBedBoost.push(regBoost);
      cellSumRawW[cellIdx] += rawProjArea;
    }
  }
  let occupiedCells = 0;
  let totalRawProjArea = 0;
  for (let c = 0; c < SCALP_CELLS; c++) {
    if (cellSumRawW[c] > 1e-10) {
      occupiedCells++;
      totalRawProjArea += cellSumRawW[c];
    }
  }
  const avgCellRawArea = occupiedCells > 0 ? totalRawProjArea / occupiedCells : 1e-4;
  const scalpBedCumArr = new Float64Array(scalpBedPos.length);
  let scalpBedTotalW = 0;
  for (let idx = 0; idx < scalpBedPos.length; idx++) {
    const c = scalpBedCell[idx];
    const elIdx = c / AZ_BINS | 0;
    const lat = (elIdx + 0.5) / EL_BINS * 1.35 - 0.35;
    const sphereBandArea = Math.max(0.28, Math.cos(clamp5(lat, -1.2, 1.35)));
    const targetCellArea = avgCellRawArea * sphereBandArea;
    const cellNormShare = scalpBedRawW[idx] / Math.max(1e-10, cellSumRawW[c]) * targetCellArea;
    const uniBlend = isShortHaircut ? 0.52 : 0.78;
    const w = (uniBlend * cellNormShare + (1 - uniBlend) * scalpBedRawW[idx]) * scalpBedBoost[idx];
    scalpBedTotalW += w;
    scalpBedCumArr[idx] = scalpBedTotalW;
  }
  const hasFullScalpBed = scalpBedPos.length > 0 && scalpBedTotalW > 1e-8;
  const baseLongHeroShare = clamp5(
    0.25 + detachedScalpAreaShare * 0.74,
    0.25,
    0.68
  );
  const heroShare = hasFullScalpBed ? isShortHaircut ? 0.52 : baseLongHeroShare : 1;
  const heroBudget = hasFullScalpBed ? clamp5(
    Math.round(macroStrandBudget * heroShare),
    Math.min(macroStrandBudget, lockCount),
    macroStrandBudget
  ) : macroStrandBudget;
  const scalpBedBudget = macroStrandBudget - heroBudget;
  const heroWeights = new Float64Array(lockCount);
  let heroWeightSum = 0;
  for (let i = 0; i < lockCount; i++) {
    const lk = locks[i];
    const lenBoost = 0.78 + 0.22 * Math.min(1.45, lk.arcLength / 0.42);
    const isDetachedLock = detachedScalpAreaShare > 0.02 && lk.stationScalpWeights[0] <= 0 && lockSupportedCount[i] === 0;
    const freeRibbonBoost = isDetachedLock ? 3.35 : hasFullScalpBed && lockSupportedCount[i] <= 4 ? 2.8 : 1;
    let protrusionBoost = 1;
    if (isShortHaircut) {
      let sumProt = 0;
      const stN = lk.stationCount;
      for (let s = 0; s < stN; s++) {
        const s3 = s * 3;
        sumProt += Math.hypot(
          lk.spinePositions[s3] - lk.stationRootPositions[s3],
          lk.spinePositions[s3 + 1] - lk.stationRootPositions[s3 + 1],
          lk.spinePositions[s3 + 2] - lk.stationRootPositions[s3 + 2]
        );
      }
      const meanProt = stN > 0 ? sumProt / stN : 0;
      protrusionBoost = 0.85 + Math.min(1.65, meanProt * 13.5);
    }
    const w = Math.pow(Math.max(1e-5, lk.surfaceArea), 0.7) * lenBoost * freeRibbonBoost * protrusionBoost;
    heroWeights[i] = w;
    heroWeightSum += w;
  }
  const heroCounts = new Int32Array(lockCount);
  const remainders = new Float64Array(lockCount);
  let assignedHero = 0;
  if (heroBudget >= lockCount) {
    heroCounts.fill(1);
    assignedHero = lockCount;
    const extraHero = heroBudget - lockCount;
    for (let i = 0; i < lockCount; i++) {
      const exact = heroWeights[i] / Math.max(1e-9, heroWeightSum) * extraHero;
      const base = Math.floor(exact);
      heroCounts[i] += base;
      remainders[i] = exact - base;
      assignedHero += base;
    }
  } else {
    for (let i = 0; i < lockCount; i++) {
      remainders[i] = heroWeights[i];
    }
  }
  while (assignedHero < heroBudget) {
    let bestIdx = 0;
    let bestRem = -1;
    for (let i = 0; i < lockCount; i++) {
      if (remainders[i] > bestRem) {
        bestRem = remainders[i];
        bestIdx = i;
      }
    }
    heroCounts[bestIdx]++;
    remainders[bestIdx] = -1;
    assignedHero++;
  }
  const ST_BUCKETS = 4096;
  const ST_MASK = ST_BUCKETS - 1;
  const stCellSize = 0.065;
  const hashStGrid = (ix, iy, iz) => (Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791)) & ST_MASK;
  const totalStations = lockCount * maxStCount;
  const stCellHead = new Int32Array(ST_BUCKETS).fill(-1);
  const stCellNext = new Int32Array(totalStations).fill(-1);
  if (scalpBedBudget > 0) {
    for (let lid = 0; lid < lockCount; lid++) {
      const lk = locks[lid];
      const rPos = lk.stationRootPositions;
      for (let s = 0; s < lk.stationCount; s++) {
        if (lk.stationScalpWeights[s] <= 0) {
          continue;
        }
        const gIdx = lid * maxStCount + s;
        const h = hashStGrid(
          Math.floor(rPos[s * 3] / stCellSize),
          Math.floor(rPos[s * 3 + 1] / stCellSize),
          Math.floor(rPos[s * 3 + 2] / stCellSize)
        );
        stCellNext[gIdx] = stCellHead[h];
        stCellHead[h] = gIdx;
      }
    }
  }
  const rawPts = new Float32Array(pointsPerStrand * 3);
  const ptColors = new Float32Array(pointsPerStrand * 3);
  const ptProxyNormals = new Float32Array(pointsPerStrand * 3);
  const ptCavities = new Float32Array(pointsPerStrand);
  let outIdx = startStrandOffset;
  const emitMacroLockFiber = (l, sc, isMasterGuide, isBasalCushion, sStart, sEnd, hasExactDermalRoot, exactRootX, exactRootY, exactRootZ) => {
    const lk = locks[l];
    const M = lk.stationCount;
    const maxStation = M - 1;
    const supportBase = l * maxStCount;
    const lockTwistDir = lockTwistDirs[l];
    const strandIdRand = rng();
    const layerRoll = rng();
    let uBase;
    let vBase;
    let isInnerFill = false;
    const isDetachedTubularLock = detachedScalpAreaShare > 0.02 && lockSupportedCount[l] <= 2;
    let isCoreVolumeFiber = false;
    const diskTheta = rng() * Math.PI * 2;
    const diskRad = Math.sqrt(rng()) * (0.56 + 0.66 * lockDisarray);
    const clumpPull = 1 - 0.48 * lockDisarray;
    if (isMasterGuide) {
      uBase = 0;
      vBase = 0.14 * lockRoundness;
    } else if (isBasalCushion) {
      isInnerFill = true;
      const lateralSpread = isShortHaircut ? 1.38 : 1.15;
      uBase = (rng() - 0.5) * 2 * lateralSpread;
      vBase = -0.3 + rng() * 0.58;
      strandWidthScales[outIdx] = 0.9 + rng() * 0.14;
    } else if (isDetachedTubularLock && volumeFillRatio > 0.04 && layerRoll < 0.42 * volumeFillRatio) {
      isInnerFill = true;
      isCoreVolumeFiber = true;
      const coreR = Math.sqrt(rng()) * 0.92;
      uBase = Math.cos(diskTheta) * coreR;
      vBase = Math.sin(diskTheta) * coreR;
    } else if (volumeFillRatio > 0.02 && layerRoll < 0.28 * volumeFillRatio) {
      isInnerFill = true;
      uBase = (rng() - 0.5) * 1.72;
      vBase = -(0.14 + rng() * 0.58) * volumeFillRatio;
    } else {
      uBase = clamp5(
        sc.cu * clumpPull + Math.cos(diskTheta) * diskRad,
        -1.22,
        1.22
      );
      vBase = clamp5(
        sc.cv * clumpPull + Math.sin(diskTheta) * diskRad * ((isShortHaircut ? 0.54 : 0.35) + (isShortHaircut ? 0.46 : 0.65) * lockRoundness),
        -0.78,
        1.16
      );
    }
    const stStartF = clamp5(sStart, 0, 1) * maxStation;
    const st0 = Math.min(maxStation, Math.floor(stStartF));
    const st1 = Math.min(maxStation, st0 + 1);
    const stFrac = stStartF - st0;
    const stInv = 1 - stFrac;
    const r03 = st0 * 3;
    const r13 = st1 * 3;
    let stTx = lk.spineTangents[r03] * stInv + lk.spineTangents[r13] * stFrac;
    let stTy = lk.spineTangents[r03 + 1] * stInv + lk.spineTangents[r13 + 1] * stFrac;
    let stTz = lk.spineTangents[r03 + 2] * stInv + lk.spineTangents[r13 + 2] * stFrac;
    const stTl = Math.hypot(stTx, stTy, stTz) || 1;
    stTx /= stTl;
    stTy /= stTl;
    stTz /= stTl;
    let stWx = lk.widthAxes[r03] * stInv + lk.widthAxes[r13] * stFrac;
    let stWy = lk.widthAxes[r03 + 1] * stInv + lk.widthAxes[r13 + 1] * stFrac;
    let stWz = lk.widthAxes[r03 + 2] * stInv + lk.widthAxes[r13 + 2] * stFrac;
    const stWl = Math.hypot(stWx, stWy, stWz) || 1;
    stWx /= stWl;
    stWy /= stWl;
    stWz /= stWl;
    let stNx = lk.normalAxes[r03] * stInv + lk.normalAxes[r13] * stFrac;
    let stNy = lk.normalAxes[r03 + 1] * stInv + lk.normalAxes[r13 + 1] * stFrac;
    let stNz = lk.normalAxes[r03 + 2] * stInv + lk.normalAxes[r13 + 2] * stFrac;
    const stNl = Math.hypot(stNx, stNy, stNz) || 1;
    stNx /= stNl;
    stNy /= stNl;
    stNz /= stNl;
    const wDotT = stWx * stTx + stWy * stTy + stWz * stTz;
    stWx -= wDotT * stTx;
    stWy -= wDotT * stTy;
    stWz -= wDotT * stTz;
    const stWl2 = Math.hypot(stWx, stWy, stWz) || 1;
    stWx /= stWl2;
    stWy /= stWl2;
    stWz /= stWl2;
    let orthoNx = stTy * stWz - stTz * stWy;
    let orthoNy = stTz * stWx - stTx * stWz;
    let orthoNz = stTx * stWy - stTy * stWx;
    if (orthoNx * stNx + orthoNy * stNy + orthoNz * stNz < 0) {
      orthoNx = -orthoNx;
      orthoNy = -orthoNy;
      orthoNz = -orthoNz;
    }
    stNx = orthoNx;
    stNy = orthoNy;
    stNz = orthoNz;
    const heroEmergeEnd = 0.2 + 0.18 * rootShingling;
    const cushionEmergeEnd = (isShortHaircut ? 0.68 : 0.52) + 0.18 * rootShingling;
    let anchorT0 = 0;
    let anchorW0 = 0;
    let anchorN0 = 0;
    let effRootX = exactRootX;
    let effRootY = exactRootY;
    let effRootZ = exactRootZ;
    if (hasExactDermalRoot) {
      const oC0x = lk.spinePositions[r03] * stInv + lk.spinePositions[r13] * stFrac;
      const oC0y = lk.spinePositions[r03 + 1] * stInv + lk.spinePositions[r13 + 1] * stFrac;
      const oC0z = lk.spinePositions[r03 + 2] * stInv + lk.spinePositions[r13 + 2] * stFrac;
      const dR0x = lk.stationRootPositions[r03] * stInv + lk.stationRootPositions[r13] * stFrac;
      const dR0y = lk.stationRootPositions[r03 + 1] * stInv + lk.stationRootPositions[r13 + 1] * stFrac;
      const dR0z = lk.stationRootPositions[r03 + 2] * stInv + lk.stationRootPositions[r13 + 2] * stFrac;
      const dBlend0 = rootDepthRatio;
      const baseC0x = oC0x * (1 - dBlend0) + dR0x * dBlend0;
      const baseC0y = oC0y * (1 - dBlend0) + dR0y * dBlend0;
      const baseC0z = oC0z * (1 - dBlend0) + dR0z * dBlend0;
      const rx = effRootX - baseC0x;
      const ry = effRootY - baseC0y;
      const rz = effRootZ - baseC0z;
      anchorT0 = clamp5(rx * stTx + ry * stTy + rz * stTz, -0.028, 0.028);
      anchorW0 = rx * stWx + ry * stWy + rz * stWz;
      anchorN0 = rx * stNx + ry * stNy + rz * stNz;
      const transDist = Math.hypot(anchorW0, anchorN0);
      const maxTransDist = isShortHaircut ? 0.022 : 0.038;
      if (transDist > maxTransDist) {
        const sClamp = maxTransDist / transDist;
        anchorW0 *= sClamp;
        anchorN0 *= sClamp;
      }
    }
    const rootXAtStart = hasExactDermalRoot ? effRootX : lk.stationRootPositions[r03] * stInv + lk.stationRootPositions[r13] * stFrac;
    const rootYAtStart = hasExactDermalRoot ? effRootY : lk.stationRootPositions[r03 + 1] * stInv + lk.stationRootPositions[r13 + 1] * stFrac;
    const rootZAtStart = hasExactDermalRoot ? effRootZ : lk.stationRootPositions[r03 + 2] * stInv + lk.stationRootPositions[r13 + 2] * stFrac;
    const isAboveEarRoot = rootYAtStart >= earCy - earRy * 0.16;
    const isLateralTempleFiber = detachedScalpAreaShare > 0.02 && Math.abs(rootXAtStart - noseX) >= cranRx * 0.52 && rootYAtStart <= foreheadHairlineY + faceUnit * 0.04 && rootZAtStart >= earCz - earRz * 0.35;
    const spanArc = Math.max(0.04, (sEnd - sStart) * lk.arcLength);
    const warpStrength = clamp5((spanArc - 0.28) / 0.85, 0, 0.48);
    const arcLiftScale = clamp5(spanArc / 0.34, 0.36, 1.15);
    const wanderCycles = clamp5(spanArc / 0.42, 0.7, 2.35) * Math.PI * 2;
    const wFreq = wanderCycles * (0.75 + rng() * 0.85);
    const wPhaseU = rng() * Math.PI * 2;
    const wPhaseV = rng() * Math.PI * 2;
    const strandTwistTotal = lockTwistDir * (isBasalCushion ? 0.16 : 0.28 + 0.54 * lockRoundness) * (0.65 + rng() * 0.65) * clamp5(spanArc / 0.55, 0.35, 1.35);
    const flyU = (rng() - 0.5) * 2;
    const flyV = (rng() - 0.2) * 1.8;
    const effectiveClumping = config.clumping * (1 - 0.52 * lockDisarray);
    for (let p = 0; p < pointsPerStrand; p++) {
      const t = p / segments;
      const uParam = t * (1 - warpStrength + warpStrength * t);
      const sRaw = sStart + (sEnd - sStart) * uParam;
      const sClamped = clamp5(sRaw, 0, 1);
      const sFloat = sClamped * maxStation;
      const idx0 = Math.min(maxStation, Math.floor(sFloat));
      const idx1 = Math.min(maxStation, idx0 + 1);
      const frac = sFloat - idx0;
      const inv = 1 - frac;
      const i03 = idx0 * 3;
      const i13 = idx1 * 3;
      let outerCx = lk.spinePositions[i03] * inv + lk.spinePositions[i13] * frac;
      let outerCy = lk.spinePositions[i03 + 1] * inv + lk.spinePositions[i13 + 1] * frac;
      let outerCz = lk.spinePositions[i03 + 2] * inv + lk.spinePositions[i13 + 2] * frac;
      let dermRx = lk.stationRootPositions[i03] * inv + lk.stationRootPositions[i13] * frac;
      let dermRy = lk.stationRootPositions[i03 + 1] * inv + lk.stationRootPositions[i13 + 1] * frac;
      let dermRz = lk.stationRootPositions[i03 + 2] * inv + lk.stationRootPositions[i13 + 2] * frac;
      if (sRaw > 1) {
        const extraLen = (sRaw - 1) * lk.arcLength;
        const tEndIdx = maxStation * 3;
        outerCx += lk.spineTangents[tEndIdx] * extraLen;
        outerCy += lk.spineTangents[tEndIdx + 1] * extraLen;
        outerCz += lk.spineTangents[tEndIdx + 2] * extraLen;
        dermRx += lk.spineTangents[tEndIdx] * extraLen;
        dermRy += lk.spineTangents[tEndIdx + 1] * extraLen;
        dermRz += lk.spineTangents[tEndIdx + 2] * extraLen;
      }
      const localSupport = allScalpSupport[supportBase + idx0] * inv + allScalpSupport[supportBase + idx1] * frac;
      let dermBlend;
      if (isBasalCushion) {
        const cushionFloor = (isShortHaircut ? 0.34 : 0.16) * localSupport * (1 - smoothstep5(0.55, 0.95, uParam));
        const cushionCurve = Math.max(
          cushionFloor,
          1 - smoothstep5(0.04, cushionEmergeEnd, uParam)
        );
        const supportGate = Math.max(
          localSupport,
          1 - smoothstep5(0, 0.18, uParam)
        );
        dermBlend = cushionCurve * rootDepthRatio * supportGate;
      } else {
        const heroCurve = 1 - smoothstep5(0, heroEmergeEnd, uParam);
        const supportGate = Math.max(
          localSupport,
          hasExactDermalRoot ? 1 - smoothstep5(0, 0.18, uParam) : 1 - smoothstep5(0, 0.2, sClamped)
        );
        dermBlend = heroCurve * rootDepthRatio * supportGate;
      }
      const isTubularDetachedStation = detachedScalpAreaShare > 0.02 && localSupport < 0.25;
      if (isTubularDetachedStation && (isCoreVolumeFiber || volumeFillRatio > 0.05 && layerRoll < 0.36 * volumeFillRatio)) {
        const coreCenterPull = (0.38 + 0.5 * (1 - Math.min(1, Math.hypot(uBase, vBase)))) * volumeFillRatio;
        dermBlend = Math.max(dermBlend, coreCenterPull);
      }
      const cx = outerCx * (1 - dermBlend) + dermRx * dermBlend;
      const cy = outerCy * (1 - dermBlend) + dermRy * dermBlend;
      const cz = outerCz * (1 - dermBlend) + dermRz * dermBlend;
      const txS = lk.spineTangents[i03] * inv + lk.spineTangents[i13] * frac;
      const tyS = lk.spineTangents[i03 + 1] * inv + lk.spineTangents[i13 + 1] * frac;
      const tzS = lk.spineTangents[i03 + 2] * inv + lk.spineTangents[i13 + 2] * frac;
      const wx = lk.widthAxes[i03] * inv + lk.widthAxes[i13] * frac;
      const wy = lk.widthAxes[i03 + 1] * inv + lk.widthAxes[i13 + 1] * frac;
      const wz = lk.widthAxes[i03 + 2] * inv + lk.widthAxes[i13 + 2] * frac;
      const nx = lk.normalAxes[i03] * inv + lk.normalAxes[i13] * frac;
      const ny = lk.normalAxes[i03 + 1] * inv + lk.normalAxes[i13 + 1] * frac;
      const nz = lk.normalAxes[i03 + 2] * inv + lk.normalAxes[i13 + 2] * frac;
      const hw = Math.max(
        isShortHaircut && isBasalCushion ? 0.011 : 85e-4,
        lk.halfWidths[idx0] * inv + lk.halfWidths[idx1] * frac
      );
      const rawHt = lk.halfThicknesses[idx0] * inv + lk.halfThicknesses[idx1] * frac;
      let effHtOut;
      let effHtIn;
      const localMedialDepth = Math.hypot(
        outerCx - dermRx,
        outerCy - dermRy,
        outerCz - dermRz
      );
      if (isShortHaircut) {
        effHtOut = Math.max(
          32e-4,
          rawHt * (0.72 + 0.28 * (1 - silLock)) * (0.55 + 0.45 * lockRoundness),
          hw * (0.2 + 0.26 * lockRoundness)
        );
        effHtIn = Math.max(
          rawHt * 0.96,
          Math.min(0.024, localMedialDepth * 0.64)
        );
      } else {
        effHtOut = Math.max(rawHt, hw * (0.15 + 0.65 * lockRoundness));
        effHtIn = isTubularDetachedStation ? Math.max(effHtOut * 0.86, Math.min(0.046, localMedialDepth * 1.02)) : effHtOut * (localSupport > 0.2 ? 0.68 : 0.34);
      }
      const rawClumpAlpha = isBasalCushion ? smoothstep5(0.32, 0.96, uParam) * (0.45 + 0.45 * effectiveClumping) : smoothstep5(0.16, 0.88, uParam) * effectiveClumping * (isInnerFill ? 0.42 : 0.76);
      const clumpAlpha = isTubularDetachedStation ? rawClumpAlpha * 0.46 : rawClumpAlpha;
      const uClump = uBase * (1 - clumpAlpha) + sc.cu * clumpAlpha;
      const vClump = vBase * (1 - clumpAlpha) + sc.cv * clumpAlpha;
      const twAngle = uParam * strandTwistTotal;
      const cosTw = Math.cos(twAngle);
      const sinTw = Math.sin(twAngle);
      const uTw = uClump * cosTw - vClump * sinTw;
      const vTw = uClump * sinTw + vClump * cosTw;
      const wanderScale = isBasalCushion ? 0.45 : 1;
      const wanderEnv = smoothstep5(0.05, 0.45, uParam) * (0.65 + 0.35 * uParam) * wanderScale;
      const uWander = Math.sin(uParam * wFreq + wPhaseU) * 0.38 * lockDisarray * wanderEnv;
      const vWander = Math.cos(uParam * wFreq * 0.86 + wPhaseV) * 0.42 * lockDisarray * wanderEnv;
      const uCur = uTw + uWander;
      const vCur = vTw + vWander;
      const crownOverlapBoost = isShortHaircut ? 1 + 0.08 * (1 - silLock) * (1 - smoothstep5(0, 0.42, sClamped)) : 1 + (isBasalCushion ? 0.28 : 0.2) * (1 - smoothstep5(0, 0.42, sClamped));
      const pinchStrength = (0.32 + 0.56 * silLock) * (1 - 0.38 * lockDisarray);
      const tipPinch = isTubularDetachedStation ? 1 - (0.22 * Math.pow(sClamped, 2.6) + 0.22 * smoothstep5(0.9, 1, sClamped)) * pinchStrength : 1 - 0.54 * Math.pow(sClamped, 2.4) * pinchStrength;
      const envelopeScale = (isShortHaircut ? 1.08 - 0.1 * silLock : 1.16 - 0.2 * silLock) * crownOverlapBoost * tipPinch;
      const activeHt = vCur >= 0 ? effHtOut : effHtIn;
      const liftProfile = Math.sin(Math.pow(uParam, 0.58) * Math.PI * 0.94) * 0.0145 + smoothstep5(0.02, 0.26, uParam) * (1 - uParam * 0.55) * 75e-4;
      const layerLiftWeight = isBasalCushion ? 0.14 : isInnerFill ? 0.24 : clamp5(0.58 + 0.42 * vCur, 0.18, 1.32);
      const shortLiftDamp = isShortHaircut ? 0.46 * (1.15 - 0.72 * silLock) : 1.12 - 0.32 * silLock;
      const outwardLift = lockRootLift * arcLiftScale * liftProfile * layerLiftWeight * shortLiftDamp * (isTubularDetachedStation ? 0.35 : 1);
      const normalEmergeScale = isCoreVolumeFiber ? 1 - 0.25 * dermBlend : 1 - 0.72 * dermBlend;
      const lateralOffset = uCur * hw * envelopeScale * (1 - 0.16 * dermBlend);
      const dermalSeatLift = p > 0 && !isTubularDetachedStation ? 22e-4 * dermBlend * smoothstep5(0, 0.1, uParam) : 0;
      const normalOffset = (vCur * activeHt * envelopeScale + outwardLift) * normalEmergeScale + dermalSeatLift;
      let px;
      let py;
      let pz;
      if (hasExactDermalRoot) {
        if (p === 0) {
          px = effRootX;
          py = effRootY;
          pz = effRootZ;
        } else {
          const anchorTDecay = 1 - smoothstep5(0, 0.22, uParam);
          const anchorTransDecay = 1 - smoothstep5(0.03, isShortHaircut ? 0.28 : 0.44, uParam);
          const clumpGather = smoothstep5(
            0,
            isShortHaircut ? 0.24 : 0.26,
            uParam
          );
          const totT = anchorT0 * anchorTDecay;
          const totW = anchorW0 * anchorTransDecay + lateralOffset * clumpGather;
          const totN = anchorN0 * anchorTransDecay + normalOffset * clumpGather;
          px = cx + txS * totT + wx * totW + nx * totN;
          py = cy + tyS * totT + wy * totW + ny * totN;
          pz = cz + tzS * totT + wz * totW + nz * totN;
        }
      } else {
        px = cx + wx * lateralOffset + nx * normalOffset;
        py = cy + wy * lateralOffset + ny * normalOffset;
        pz = cz + wz * lateralOffset + nz * normalOffset;
      }
      if (p > 0 && localSupport > 0.3 && py >= chinY + faceUnit * 0.08) {
        const relDermN = (px - dermRx) * nx + (py - dermRy) * ny + (pz - dermRz) * nz;
        const minCapClear = -14e-4 + 34e-4 * smoothstep5(0, 0.14, uParam);
        if (relDermN < minCapClear) {
          const lift = minCapClear - relDermN;
          px += nx * lift;
          py += ny * lift;
          pz += nz * lift;
        }
      }
      let inRigidCuff = false;
      if (volume.cuffAnchors && volume.cuffAnchors.length > 0) {
        for (let ci = 0; ci < volume.cuffAnchors.length; ci++) {
          const cuff = volume.cuffAnchors[ci];
          if (py < cuff.minY - 2e-3 || py > cuff.maxY + 2e-3) continue;
          const rcx = px - cuff.center[0];
          const rcy = py - cuff.center[1];
          const rcz = pz - cuff.center[2];
          const axProj = rcx * cuff.axis[0] + rcy * cuff.axis[1] + rcz * cuff.axis[2];
          let radX = rcx - axProj * cuff.axis[0];
          let radY = rcy - axProj * cuff.axis[1];
          let radZ = rcz - axProj * cuff.axis[2];
          const radDist = Math.hypot(radX, radY, radZ);
          if (radDist <= cuff.outerRadius * 1.35 + 8e-3) {
            inRigidCuff = true;
            const maxCuffFiberR = Math.max(28e-4, cuff.innerRadius * 0.84);
            if (radDist > maxCuffFiberR) {
              const sClamp = maxCuffFiberR / radDist;
              radX *= sClamp;
              radY *= sClamp;
              radZ *= sClamp;
              px = cuff.center[0] + axProj * cuff.axis[0] + radX;
              py = cuff.center[1] + axProj * cuff.axis[1] + radY;
              pz = cuff.center[2] + axProj * cuff.axis[2] + radZ;
            }
            break;
          }
        }
      }
      if (!inRigidCuff && !isInnerFill && config.tipFlyaways > 5e-3 && uParam > 0.52) {
        const flyEnv = smoothstep5(0.52, 1, uParam);
        const templeFlyDamp = isLateralTempleFiber ? 0.25 : 1;
        const flyAmp = config.tipFlyaways * 0.021 * templeFlyDamp * flyEnv * flyEnv * (strandIdRand > 0.8 ? 1.7 : 0.45);
        px += (wx * flyU + nx * flyV) * flyAmp;
        py += (wy * flyU + ny * flyV - 0.16) * flyAmp;
        pz += (wz * flyU + nz * flyV) * flyAmp;
      }
      if (projectSkin) {
        const skinClear = 6e-4 + 22e-4 * smoothstep5(0, 0.14, uParam);
        if (projectSkin(
          px,
          py,
          pz,
          skinClear,
          _skinProjScratch,
          isAboveEarRoot
        )) {
          px = _skinProjScratch[0];
          py = _skinProjScratch[1];
          pz = _skinProjScratch[2];
        }
      }
      rawPts[p * 3] = px;
      rawPts[p * 3 + 1] = py;
      rawPts[p * 3 + 2] = pz;
      const cushionShade = isBasalCushion ? 0.9 + 0.1 * uParam : 1;
      ptColors[p * 3] = (lk.spineColors[i03] * inv + lk.spineColors[i13] * frac) * cushionShade;
      ptColors[p * 3 + 1] = (lk.spineColors[i03 + 1] * inv + lk.spineColors[i13 + 1] * frac) * cushionShade;
      ptColors[p * 3 + 2] = (lk.spineColors[i03 + 2] * inv + lk.spineColors[i13 + 2] * frac) * cushionShade;
      const radialTiltU = clamp5(uCur, -1.1, 1.1) * 0.36 * lockRoundness;
      const radialTiltV = clamp5(vCur, -0.5, 1) * 0.22 * lockRoundness;
      let pnx = lk.spineProxyNormals[i03] * inv + lk.spineProxyNormals[i13] * frac + wx * radialTiltU + nx * radialTiltV;
      let pny = lk.spineProxyNormals[i03 + 1] * inv + lk.spineProxyNormals[i13 + 1] * frac + wy * radialTiltU + ny * radialTiltV;
      let pnz = lk.spineProxyNormals[i03 + 2] * inv + lk.spineProxyNormals[i13 + 2] * frac + wz * radialTiltU + nz * radialTiltV;
      const pnLen = Math.hypot(pnx, pny, pnz) || 1;
      pnx /= pnLen;
      pny /= pnLen;
      pnz /= pnLen;
      ptProxyNormals[p * 3] = pnx;
      ptProxyNormals[p * 3 + 1] = pny;
      ptProxyNormals[p * 3 + 2] = pnz;
      const depthSelfAO = clamp5(-vCur * 0.22 * lockRoundness, 0, 0.24) + (isBasalCushion ? 0.14 * (1 - uParam) : 0);
      ptCavities[p] = Math.min(
        1,
        lk.spineCavities[idx0] * inv + lk.spineCavities[idx1] * frac + depthSelfAO
      );
    }
    const radialFanAngle = isBasalCushion ? Math.atan2(uBase * 0.25, 1) * 0.35 : Math.atan2(uBase, Math.max(0.28, vBase + 0.72)) * 0.68 * lockRoundness;
    const rollJitter = (rng() - 0.5) * (isBasalCushion ? 0.45 : 1.45) * (0.2 + 0.8 * lockDisarray);
    const initRoll = radialFanAngle + rollJitter;
    const cosR = Math.cos(initRoll);
    const sinR = Math.sin(initRoll);
    let initNx = stNx * cosR + stWx * sinR;
    let initNy = stNy * cosR + stWy * sinR;
    let initNz = stNz * cosR + stWz * sinR;
    const initNl = Math.hypot(initNx, initNy, initNz) || 1;
    initNx /= initNl;
    initNy /= initNl;
    initNz /= initNl;
    const effectiveCurl = config.curlAmount * (1 - silLock * 0.42) * (isBasalCushion ? 0.52 : 1) * (isLateralTempleFiber ? 0.38 : 1);
    finalizeStrandGeometryAndAttributes(
      outIdx,
      0,
      isMasterGuide,
      strandIdRand,
      sc.id,
      sc.phase + (rng() - 0.5) * (0.45 + 0.75 * lockDisarray),
      effectiveCurl,
      config.curlFrequency * Math.max(0.8, spanArc / 0.35),
      isInnerFill,
      isAboveEarRoot,
      pointsPerStrand,
      rawPts,
      initNx,
      initNy,
      initNz,
      ptColors,
      ptProxyNormals,
      ptCavities,
      ptColors[0],
      ptColors[1],
      ptColors[2],
      ptCavities[0],
      config.textureMode,
      volume,
      hitScratch,
      cloudOut
    );
    outIdx++;
  };
  for (let l = 0; l < lockCount; l++) {
    const budget = heroCounts[l];
    if (budget <= 0) continue;
    const lk = locks[l];
    const subClumps = lockSubClumps[l];
    const subClumpCount = subClumps.length;
    const supported = lockSupportedCount[l];
    const lockBasalRatio = !hasFullScalpBed && supported >= 2 && lk.spinePositions[1] >= chinY + faceUnit * 0.08 ? basalRatioConfig : 0;
    for (let f = 0; f < budget; f++) {
      const isMasterGuide = f === 0;
      const sc = subClumps[f % subClumpCount];
      const isBasalCushion = !isMasterGuide && lockBasalRatio > 0.01 && rng() < lockBasalRatio;
      let sStart = 0;
      if (!isMasterGuide && supported >= 2 && rng() < (isShortHaircut ? 0.52 : 0.35)) {
        sStart = rng() * (isShortHaircut ? 0.42 : 0.24);
      }
      let sEnd;
      if (isMasterGuide) {
        sEnd = 1 * userLengthMod;
      } else if (rng() < 0.3) {
        sEnd = (1 - (0.06 + rng() * (0.16 + 0.26 * lockDisarray))) * userLengthMod;
      } else {
        sEnd = (1.03 - Math.pow(rng(), 1.5) * (0.06 + 0.2 * lockDisarray)) * userLengthMod;
      }
      const isTempleOriginLock = detachedScalpAreaShare > 0.02 && Math.abs(lk.stationRootPositions[0] - noseX) >= cranRx * 0.52 && lk.stationRootPositions[1] <= foreheadHairlineY + faceUnit * 0.04 && lk.stationRootPositions[2] >= earCz - earRz * 0.35;
      const maxSEnd = isTempleOriginLock ? Math.min(1, userLengthMod) : 1.05 * userLengthMod;
      sEnd = clamp5(sEnd, Math.min(0.95, sStart + 0.28), maxSEnd);
      emitMacroLockFiber(
        l,
        sc,
        isMasterGuide,
        isBasalCushion,
        sStart,
        sEnd,
        false,
        0,
        0,
        0
      );
    }
  }
  if (scalpBedBudget > 0 && hasFullScalpBed) {
    const maxStartStationRatio = isShortHaircut ? 0.64 : 0.48;
    const dermalSeatRatio = rootDepthRatio >= 0.45 ? clamp5(0.955 + 0.045 * rootDepthRatio, 0, 1) : rootDepthRatio * 2.1;
    for (let k = 0; k < scalpBedBudget; k++) {
      const targetW = (k + rng()) / scalpBedBudget * scalpBedTotalW;
      const bedIdx = pickByCumulativeWeight(scalpBedCumArr, targetW);
      const activePos = scalpBedPos[bedIdx];
      const triIdx = activeSampleIndices[activePos];
      const tri = samples[triIdx];
      let u = rng();
      let v = rng();
      if (u + v > 1) {
        u = 1 - u;
        v = 1 - v;
      }
      const w = 1 - u - v;
      const surfX = tri.ax * w + tri.bx * u + tri.cx * v;
      const surfY = tri.ay * w + tri.by * u + tri.cy * v;
      const surfZ = tri.az * w + tri.bz * u + tri.cz * v;
      const irx = inferredRootPositions[activePos * 3];
      const iry = inferredRootPositions[activePos * 3 + 1];
      const irz = inferredRootPositions[activePos * 3 + 2];
      const rnx = inferredRootNormals[activePos * 3];
      const rny = inferredRootNormals[activePos * 3 + 1];
      const rnz = inferredRootNormals[activePos * 3 + 2];
      const dsx = surfX - tri.px;
      const dsy = surfY - tri.py;
      const dsz = surfZ - tri.pz;
      const dsDotN = dsx * rnx + dsy * rny + dsz * rnz;
      const rOuter = Math.max(
        0.04,
        Math.hypot(tri.px - cranCx, tri.py - cranCy, tri.pz - cranCz)
      );
      const rInner = Math.max(
        0.035,
        Math.hypot(irx - cranCx, iry - cranCy, irz - cranCz)
      );
      const tangScale = clamp5(rInner / rOuter, 0.55, 1) * 0.96;
      const fullRx = irx + (dsx - dsDotN * rnx) * tangScale;
      const fullRy = iry + (dsy - dsDotN * rny) * tangScale;
      const fullRz = irz + (dsz - dsDotN * rnz) * tangScale;
      let rootX = surfX + (fullRx - surfX) * dermalSeatRatio;
      let rootY = surfY + (fullRy - surfY) * dermalSeatRatio;
      let rootZ = surfZ + (fullRz - surfZ) * dermalSeatRatio;
      const isAboveEar = rootY >= earCy - earRy * 0.16;
      if (projectSkin && projectSkin(rootX, rootY, rootZ, 5e-4, _skinProjScratch, isAboveEar)) {
        rootX = _skinProjScratch[0];
        rootY = _skinProjScratch[1];
        rootZ = _skinProjScratch[2];
      }
      const fx = sampleFlowDirections[activePos * 3];
      const fy = sampleFlowDirections[activePos * 3 + 1];
      const fz = sampleFlowDirections[activePos * 3 + 2];
      const gx = Math.floor(rootX / stCellSize);
      const gy = Math.floor(rootY / stCellSize);
      const gz = Math.floor(rootZ / stCellSize);
      let bestLid = -1;
      let bestSt = 0;
      let bestCost = Infinity;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            let gIdx = stCellHead[hashStGrid(gx + dx, gy + dy, gz + dz)];
            while (gIdx !== -1) {
              const lid = gIdx / maxStCount | 0;
              const st = gIdx - lid * maxStCount;
              const lk2 = locks[lid];
              const maxSt2 = lk2.stationCount - 1;
              const sNorm = st / maxSt2;
              if (sNorm <= maxStartStationRatio + 0.12) {
                const st32 = st * 3;
                const dxR = rootX - lk2.stationRootPositions[st32];
                const dyR = rootY - lk2.stationRootPositions[st32 + 1];
                const dzR = rootZ - lk2.stationRootPositions[st32 + 2];
                const dRoot2 = dxR * dxR + dyR * dyR + dzR * dzR;
                if (dRoot2 <= 0.072 * 0.072) {
                  const fDot = fx * lk2.spineTangents[st32] + fy * lk2.spineTangents[st32 + 1] + fz * lk2.spineTangents[st32 + 2];
                  if (fDot > 0.05 && !(detachedScalpAreaShare > 0 && volume.isEmptyExteriorAirBetween && volume.isEmptyExteriorAirBetween(
                    rootX,
                    rootY,
                    rootZ,
                    lk2.spinePositions[st32],
                    lk2.spinePositions[st32 + 1],
                    lk2.spinePositions[st32 + 2]
                  ))) {
                    const dxS = surfX - lk2.spinePositions[st32];
                    const dyS = surfY - lk2.spinePositions[st32 + 1];
                    const dzS = surfZ - lk2.spinePositions[st32 + 2];
                    const dSurf2 = dxS * dxS + dyS * dyS + dzS * dzS;
                    const dMix2 = dRoot2 * 0.75 + dSurf2 * 0.25;
                    const flowFactor = 1.65 - 0.65 * fDot;
                    const stationPenalty = 1 + (isShortHaircut ? 0.85 : 0.45) * sNorm * sNorm;
                    const cost = (dMix2 + 5e-5) * flowFactor * stationPenalty;
                    if (cost < bestCost) {
                      bestCost = cost;
                      bestLid = lid;
                      bestSt = st;
                    }
                  }
                }
              }
              gIdx = stCellNext[gIdx];
            }
          }
        }
      }
      if (bestLid < 0) {
        const hintLid = triangleLockIds[triIdx];
        for (let lid = 0; lid < lockCount; lid++) {
          const lk2 = locks[lid];
          const maxSt2 = lk2.stationCount - 1;
          const capSt = Math.max(
            1,
            Math.round(maxSt2 * (maxStartStationRatio + 0.14))
          );
          const hintBonus = lid === hintLid ? 0.72 : 1;
          for (let st = 0; st <= capSt; st += 2) {
            const st32 = st * 3;
            if (lk2.stationScalpWeights[st] <= 0) {
              continue;
            }
            if (detachedScalpAreaShare > 0 && volume.isEmptyExteriorAirBetween && volume.isEmptyExteriorAirBetween(
              rootX,
              rootY,
              rootZ,
              lk2.spinePositions[st32],
              lk2.spinePositions[st32 + 1],
              lk2.spinePositions[st32 + 2]
            )) {
              continue;
            }
            const dxR = rootX - lk2.stationRootPositions[st32];
            const dyR = rootY - lk2.stationRootPositions[st32 + 1];
            const dzR = rootZ - lk2.stationRootPositions[st32 + 2];
            const dRoot2 = dxR * dxR + dyR * dyR + dzR * dzR;
            const fDot = fx * lk2.spineTangents[st32] + fy * lk2.spineTangents[st32 + 1] + fz * lk2.spineTangents[st32 + 2];
            const flowPen = fDot > 0 ? 1.5 - 0.5 * fDot : 2.6 - fDot;
            const cost = (dRoot2 + 1e-4) * flowPen * hintBonus;
            if (cost < bestCost) {
              bestCost = cost;
              bestLid = lid;
              bestSt = st;
            }
          }
        }
        if (bestLid < 0) {
          let nearD2 = Infinity;
          for (let lid = 0; lid < lockCount; lid++) {
            const lk2 = locks[lid];
            if (lk2.stationScalpWeights[0] <= 0) continue;
            if (detachedScalpAreaShare > 0 && volume.isEmptyExteriorAirBetween && volume.isEmptyExteriorAirBetween(
              rootX,
              rootY,
              rootZ,
              lk2.spinePositions[0],
              lk2.spinePositions[1],
              lk2.spinePositions[2]
            )) {
              continue;
            }
            const dx0 = rootX - lk2.stationRootPositions[0];
            const dy0 = rootY - lk2.stationRootPositions[1];
            const dz0 = rootZ - lk2.stationRootPositions[2];
            const d2 = dx0 * dx0 + dy0 * dy0 + dz0 * dz0;
            if (d2 < nearD2) {
              nearD2 = d2;
              bestLid = lid;
              bestSt = 0;
            }
          }
          if (bestLid < 0) continue;
        }
      }
      const lk = locks[bestLid];
      const maxSt = lk.stationCount - 1;
      const st3 = bestSt * 3;
      const tangProj = (rootX - lk.stationRootPositions[st3]) * lk.spineTangents[st3] + (rootY - lk.stationRootPositions[st3 + 1]) * lk.spineTangents[st3 + 1] + (rootZ - lk.stationRootPositions[st3 + 2]) * lk.spineTangents[st3 + 2];
      const sStart = clamp5(
        bestSt / maxSt + tangProj / Math.max(0.04, lk.arcLength),
        0,
        maxStartStationRatio
      );
      const isBasalCushion = basalRatioConfig > 0.01 && rng() < basalRatioConfig * 1.15;
      let sEnd;
      if (isBasalCushion) {
        sEnd = (isShortHaircut ? 0.98 - rng() * 0.18 : 0.94 - rng() * 0.22) * userLengthMod;
      } else {
        sEnd = (1.03 - Math.pow(rng(), 1.55) * (0.06 + 0.2 * lockDisarray)) * userLengthMod;
      }
      const isTempleFollicle = detachedScalpAreaShare > 0.02 && Math.abs(rootX - noseX) >= cranRx * 0.52 && rootY <= foreheadHairlineY + faceUnit * 0.04 && rootZ >= earCz - earRz * 0.35;
      const maxFollicleSEnd = isTempleFollicle ? Math.min(1, userLengthMod) : 1.05 * userLengthMod;
      sEnd = clamp5(sEnd, Math.min(0.96, sStart + 0.3), maxFollicleSEnd);
      const subClumps = lockSubClumps[bestLid];
      const sc = subClumps[k % subClumps.length];
      emitMacroLockFiber(
        bestLid,
        sc,
        false,
        isBasalCushion,
        sStart,
        sEnd,
        true,
        rootX,
        rootY,
        rootZ
      );
    }
  }
  return outIdx - startStrandOffset;
}
function traceVolumetricGuidePath(groupId, surfStartX, surfStartY, surfStartZ, startX, startY, startZ, emergeNx, emergeNy, emergeNz, initFlowX, initFlowY, initFlowZ, rootRecessDepth, targetLayerOffset, pointsPerStrand, outerArcLength, silhouetteLock, texFlowWeight, minBoundY, volume, hitScratch, outPts, isDetachedStart = false, hasAnyDetachedHair = false) {
  const {
    noseTip,
    faceUnit,
    mustacheMinY,
    chinY,
    earCenter,
    earRadii,
    craniumCenter,
    resolvedHairstyle
  } = volume.semantics;
  const noseX = noseTip[0];
  const cranCz = craniumCenter[2];
  const isShortHaircut = resolvedHairstyle === "shortMedium";
  const projectSkin = groupId === 0 ? volume.projectOutsideMannequinSkin : void 0;
  const hasDetachedDomain = hasAnyDetachedHair || Boolean(volume.cuffAnchors && volume.cuffAnchors.length > 0) || isDetachedStart;
  const segments = pointsPerStrand - 1;
  if (groupId === 3 || groupId === 4) {
    let px = startX;
    let py = startY;
    let pz = startZ;
    outPts[0] = px;
    outPts[1] = py;
    outPts[2] = pz;
    const stepLen = (outerArcLength + rootRecessDepth * 0.65) / segments;
    let bx = emergeNx * 0.58 + initFlowX * 0.42;
    let by = emergeNy * 0.58 + initFlowY * 0.42;
    let bz = emergeNz * 0.58 + initFlowZ * 0.42;
    const bl = Math.hypot(bx, by, bz) || 1;
    bx /= bl;
    by /= bl;
    bz /= bl;
    for (let s = 1; s <= segments; s++) {
      const t = s / segments;
      const stepDx = bx * (1 - t * 0.48) + initFlowX * (t * 0.48);
      const stepDy = by * (1 - t * 0.48) + initFlowY * (t * 0.48);
      const stepDz = bz * (1 - t * 0.48) + initFlowZ * (t * 0.48);
      const sl = Math.hypot(stepDx, stepDy, stepDz) || 1;
      px += stepDx / sl * stepLen;
      py += stepDy / sl * stepLen;
      pz += stepDz / sl * stepLen;
      outPts[s * 3] = px;
      outPts[s * 3 + 1] = py;
      outPts[s * 3 + 2] = pz;
    }
    return;
  }
  const effectiveTexWeight = groupId === 1 ? texFlowWeight * 0.16 : groupId === 2 ? texFlowWeight * 0.34 : texFlowWeight;
  let sx = groupId === 1 ? startX : surfStartX;
  let sy = groupId === 1 ? startY : surfStartY;
  let sz = groupId === 1 ? startZ : surfStartZ;
  let effStartX = startX;
  let effStartY = startY;
  let effStartZ = startZ;
  let dx = initFlowX;
  let dy = initFlowY;
  let dz = initFlowZ;
  if (groupId === 0 && !isDetachedStart && surfStartY >= chinY && rootRecessDepth > 0.016) {
    const upArc = Math.min(
      outerArcLength * 0.38,
      Math.max(0, rootRecessDepth - 0.012) * 1.15
    );
    const upSteps = 3;
    const upStep = upArc / upSteps;
    let ux = sx;
    let uy = sy;
    let uz = sz;
    let udx = -initFlowX;
    let udy = -initFlowY;
    let udz = -initFlowZ;
    for (let u = 0; u < upSteps; u++) {
      const nux = ux + udx * upStep;
      const nuy = uy + udy * upStep;
      const nuz = uz + udz * upStep;
      if (nuy >= chinY && volume.queryNearestSurface(nux, nuy, nuz, hitScratch, 0) && hitScratch.distSq <= 0.022 * 0.022 && !(hasDetachedDomain && volume.isEmptyExteriorAirBetween && volume.isEmptyExteriorAirBetween(
        ux,
        uy,
        uz,
        hitScratch.px,
        hitScratch.py,
        hitScratch.pz
      ))) {
        ux = nux * 0.35 + hitScratch.px * 0.65;
        uy = nuy * 0.35 + hitScratch.py * 0.65;
        uz = nuz * 0.35 + hitScratch.pz * 0.65;
        let hfx = hitScratch.fgx * (1 - effectiveTexWeight) + hitScratch.ftx * effectiveTexWeight;
        let hfy = hitScratch.fgy * (1 - effectiveTexWeight) + hitScratch.fty * effectiveTexWeight;
        let hfz = hitScratch.fgz * (1 - effectiveTexWeight) + hitScratch.ftz * effectiveTexWeight;
        const hfl = Math.hypot(hfx, hfy, hfz) || 1;
        hfx /= hfl;
        hfy /= hfl;
        hfz /= hfl;
        if (-hfx * udx - hfy * udy - hfz * udz > 0.15) {
          udx = udx * 0.4 - hfx * 0.6;
          udy = udy * 0.4 - hfy * 0.6;
          udz = udz * 0.4 - hfz * 0.6;
          const udl = Math.hypot(udx, udy, udz) || 1;
          udx /= udl;
          udy /= udl;
          udz /= udl;
        }
      } else {
        break;
      }
    }
    sx = ux;
    sy = uy;
    sz = uz;
    dx = -udx;
    dy = -udy;
    dz = -udz;
    const fDotN = initFlowX * emergeNx + initFlowY * emergeNy + initFlowZ * emergeNz;
    let tfx = initFlowX - fDotN * emergeNx;
    let tfy = initFlowY - fDotN * emergeNy;
    let tfz = initFlowZ - fDotN * emergeNz;
    const tfl = Math.hypot(tfx, tfy, tfz);
    if (tfl > 1e-5) {
      tfx /= tfl;
      tfy /= tfl;
      tfz /= tfl;
      const rootShift = upArc * 0.68;
      effStartX -= tfx * rootShift;
      effStartY -= tfy * rootShift;
      effStartZ -= tfz * rootShift;
    }
  }
  const isAboveEarRoot = effStartY >= earCenter[1] - earRadii[1] * 0.16;
  if (projectSkin && projectSkin(effStartX, effStartY, effStartZ, 5e-4, _skinProjScratch, isAboveEarRoot)) {
    effStartX = _skinProjScratch[0];
    effStartY = _skinProjScratch[1];
    effStartZ = _skinProjScratch[2];
  }
  outPts[0] = effStartX;
  outPts[1] = effStartY;
  outPts[2] = effStartZ;
  if (groupId === 1) {
    const initOutWeight = 0.28;
    dx = emergeNx * initOutWeight + initFlowX * (1 - initOutWeight);
    dy = Math.min(
      emergeNy * initOutWeight + initFlowY * (1 - initOutWeight),
      -0.2
    );
    dz = Math.max(
      emergeNz * initOutWeight + initFlowZ * (1 - initOutWeight),
      -0.04
    );
  }
  const initLen = Math.hypot(dx, dy, dz) || 1;
  dx /= initLen;
  dy /= initLen;
  dz /= initLen;
  const baseStepLen = (groupId === 1 ? outerArcLength + rootRecessDepth * 0.65 : outerArcLength) / segments;
  let prevPx = effStartX;
  let prevPy = effStartY;
  let prevPz = effStartZ;
  for (let s = 1; s <= segments; s++) {
    const t = s / segments;
    const emergeAlpha = groupId === 1 ? smoothstep5(0, 0.34, t) : smoothstep5(0, 0.28, t);
    let stepScale = 1;
    let candSx = sx + dx * baseStepLen;
    let candSy = sy + dy * baseStepLen;
    let candSz = sz + dz * baseStepLen;
    if (groupId === 1) {
      const wingAlpha = smoothstep5(
        faceUnit * 0.18,
        faceUnit * 0.42,
        Math.abs(candSx - noseX)
      );
      const mustacheFloorY = mustacheMinY - faceUnit * (0.02 + 0.08 * wingAlpha);
      if (candSy < mustacheFloorY) {
        candSy = mustacheFloorY + (candSy - mustacheFloorY) * 0.18;
      }
    } else if (candSy < minBoundY - 0.025) {
      candSy = minBoundY - 0.025 + (candSy - (minBoundY - 0.025)) * 0.25;
    }
    let surfNx = emergeNx;
    let surfNy = emergeNy;
    let surfNz = emergeNz;
    let insideCuffTunnel = false;
    if (groupId === 0 && volume.cuffAnchors && volume.cuffAnchors.length > 0) {
      for (let ci = 0; ci < volume.cuffAnchors.length; ci++) {
        const cuff = volume.cuffAnchors[ci];
        if (candSy < cuff.minY - 8e-3 || candSy > cuff.maxY + 8e-3) continue;
        let axX = cuff.axis[0];
        let axY = cuff.axis[1];
        let axZ = cuff.axis[2];
        if (axY > 0) {
          axX = -axX;
          axY = -axY;
          axZ = -axZ;
        }
        const rcx = candSx - cuff.center[0];
        const rcy = candSy - cuff.center[1];
        const rcz = candSz - cuff.center[2];
        const axProj = rcx * axX + rcy * axY + rcz * axZ;
        let radX = rcx - axProj * axX;
        let radY = rcy - axProj * axY;
        let radZ = rcz - axProj * axZ;
        const radDist = Math.hypot(radX, radY, radZ);
        if (radDist <= cuff.outerRadius * 1.38 + 8e-3) {
          insideCuffTunnel = true;
          const maxWaistR = Math.max(28e-4, cuff.innerRadius * 0.65);
          if (radDist > maxWaistR) {
            const sClamp = maxWaistR / radDist;
            radX *= sClamp;
            radY *= sClamp;
            radZ *= sClamp;
          }
          candSx = cuff.center[0] + axProj * axX + radX;
          candSy = cuff.center[1] + axProj * axY + radY;
          candSz = cuff.center[2] + axProj * axZ + radZ;
          dx = dx * 0.45 + axX * 0.55;
          dy = dy * 0.45 + axY * 0.55;
          dz = dz * 0.45 + axZ * 0.55;
          const dl = Math.hypot(dx, dy, dz) || 1;
          dx /= dl;
          dy /= dl;
          dz /= dl;
          break;
        }
      }
    }
    if (!insideCuffTunnel && volume.queryNearestSurface(candSx, candSy, candSz, hitScratch, groupId)) {
      const dist = Math.sqrt(hitScratch.distSq);
      const airBlocked = hasDetachedDomain && groupId === 0 && dist > 0.013 && volume.isEmptyExteriorAirBetween ? volume.isEmptyExteriorAirBetween(
        sx,
        sy,
        sz,
        hitScratch.px,
        hitScratch.py,
        hitScratch.pz
      ) : false;
      if (airBlocked) {
        stepScale = 0.04;
      } else {
        surfNx = hitScratch.pnx;
        surfNy = hitScratch.pny;
        surfNz = hitScratch.pnz;
        if (groupId === 1 && surfNz < 0.25) {
          surfNz = Math.max(0.48, surfNz);
          surfNy = Math.max(-0.3, surfNy);
          const snL = Math.hypot(surfNx, surfNy, surfNz) || 1;
          surfNx /= snL;
          surfNy /= snL;
          surfNz /= snL;
        }
        if (groupId === 1) {
          const lockArch = 2e-3 * Math.sin(t * Math.PI * 0.85);
          const desiredSignedOffset = -rootRecessDepth * (1 - emergeAlpha) + (targetLayerOffset + lockArch) * emergeAlpha;
          const currentSignedOffset = (candSx - hitScratch.px) * surfNx + (candSy - hitScratch.py) * surfNy + (candSz - hitScratch.pz) * surfNz;
          const lockStrength = silhouetteLock * (0.55 + 0.45 * emergeAlpha) * (1 - t * 0.22);
          const minAllowedOffset = -rootRecessDepth * (1 - emergeAlpha) - 15e-4;
          const blendedOffset = Math.max(
            minAllowedOffset,
            currentSignedOffset * (1 - lockStrength) + desiredSignedOffset * lockStrength
          );
          const offsetDelta = blendedOffset - currentSignedOffset;
          candSx += surfNx * offsetDelta;
          candSy += surfNy * offsetDelta;
          candSz += surfNz * offsetDelta;
        } else {
          const napeBorderTol = Math.max(0.011, faceUnit * 0.065);
          const detachedBorderTol = Math.max(0.016, faceUnit * 0.095);
          const isAttachedOccipitalNape = groupId === 0 && !isDetachedStart && !isShortHaircut && hasDetachedDomain && sy < earCenter[1] + earRadii[1] * 0.28 && sz < cranCz;
          if (isAttachedOccipitalNape && dist > napeBorderTol) {
            stepScale = clamp5(
              1 - (dist - napeBorderTol) / Math.max(0.01, faceUnit * 0.12),
              0.04,
              1
            );
          } else if (groupId === 0 && isDetachedStart && dist > detachedBorderTol) {
            stepScale = clamp5(
              1 - (dist - detachedBorderTol) / Math.max(0.015, faceUnit * 0.16),
              0.14,
              1
            );
          } else if (isShortHaircut && groupId === 0 && dist > 0.017) {
            stepScale = clamp5(1 - (dist - 0.017) * 26, 0.36, 1);
          }
          const nearGate = 1 - smoothstep5(0.016, 0.048, dist);
          const lockStrength = silhouetteLock * nearGate * (0.72 + 0.28 * (1 - t * 0.35));
          const currentNormalOff = (candSx - hitScratch.px) * surfNx + (candSy - hitScratch.py) * surfNy + (candSz - hitScratch.pz) * surfNz;
          candSx -= surfNx * currentNormalOff * lockStrength;
          candSy -= surfNy * currentNormalOff * lockStrength;
          candSz -= surfNz * currentNormalOff * lockStrength;
          if (dist > 4e-3 && lockStrength > 0.1) {
            const tangPull = lockStrength * 0.38;
            candSx += (hitScratch.px - candSx) * tangPull;
            candSy += (hitScratch.py - candSy) * tangPull;
            candSz += (hitScratch.pz - candSz) * tangPull;
          }
        }
        let nfx = hitScratch.fgx * (1 - effectiveTexWeight) + hitScratch.ftx * effectiveTexWeight;
        let nfy = hitScratch.fgy * (1 - effectiveTexWeight) + hitScratch.fty * effectiveTexWeight;
        let nfz = hitScratch.fgz * (1 - effectiveTexWeight) + hitScratch.ftz * effectiveTexWeight;
        const nfLen = Math.hypot(nfx, nfy, nfz) || 1;
        nfx /= nfLen;
        nfy /= nfLen;
        nfz /= nfLen;
        if (groupId === 0 && nfx * dx + nfy * dy + nfz * dz < -0.2) {
          nfx = -nfx;
          nfy = -nfy;
          nfz = -nfz;
        }
        if (groupId === 1 && nfy > -0.1) {
          nfy = -0.26;
          const mLen = Math.hypot(nfx, nfy, nfz) || 1;
          nfx /= mLen;
          nfy /= mLen;
          nfz /= mLen;
        }
        const outBoost = groupId === 1 && rootRecessDepth > 0.01 ? (1 - emergeAlpha) * 0.34 : 0;
        const gravityDroop = (groupId === 1 ? 0.12 : (1 - silhouetteLock) * (isShortHaircut ? 0.14 : 0.26)) * t;
        dx = dx * 0.34 + nfx * 0.66 + surfNx * outBoost;
        dy = dy * 0.34 + nfy * 0.66 + surfNy * outBoost - gravityDroop;
        dz = dz * 0.34 + nfz * 0.66 + surfNz * outBoost;
        if (groupId === 1) {
          dy = Math.min(dy, -0.12);
        }
        const dLen = Math.hypot(dx, dy, dz) || 1;
        dx /= dLen;
        dy /= dLen;
        dz /= dLen;
      }
    }
    const effStep = baseStepLen * stepScale;
    const stepDx = candSx - sx;
    const stepDy = candSy - sy;
    const stepDz = candSz - sz;
    const actualLen = Math.hypot(stepDx, stepDy, stepDz);
    if (actualLen > 1e-6) {
      const sFactor = effStep / actualLen;
      sx += stepDx * sFactor;
      sy += stepDy * sFactor;
      sz += stepDz * sFactor;
    } else {
      sx += dx * effStep;
      sy += dy * effStep;
      sz += dz * effStep;
    }
    let px;
    let py;
    let pz;
    if (groupId === 1) {
      px = sx;
      py = sy;
      pz = sz;
    } else {
      const lockArch = (isShortHaircut ? 18e-4 : 35e-4) * Math.sin(t * Math.PI * 0.85);
      const layerOff = insideCuffTunnel ? 0 : targetLayerOffset + lockArch;
      const targetX = sx + surfNx * layerOff;
      const targetY = sy + surfNy * layerOff;
      const targetZ = sz + surfNz * layerOff;
      const rootTrailX = effStartX + (sx - surfStartX) * 0.25;
      const rootTrailY = effStartY + (sy - surfStartY) * 0.25;
      const rootTrailZ = effStartZ + (sz - surfStartZ) * 0.25;
      px = rootTrailX * (1 - emergeAlpha) + targetX * emergeAlpha;
      py = rootTrailY * (1 - emergeAlpha) + targetY * emergeAlpha;
      pz = rootTrailZ * (1 - emergeAlpha) + targetZ * emergeAlpha;
    }
    if (projectSkin) {
      const clear = 6e-4 + 22e-4 * smoothstep5(0, 0.16, t);
      if (projectSkin(px, py, pz, clear, _skinProjScratch, isAboveEarRoot)) {
        px = _skinProjScratch[0];
        py = _skinProjScratch[1];
        pz = _skinProjScratch[2];
      }
    }
    const segDx = px - prevPx;
    const segDy = py - prevPy;
    const segDz = pz - prevPz;
    const segLen = Math.hypot(segDx, segDy, segDz);
    const maxSeg = baseStepLen * 2.35;
    if (segLen > maxSeg) {
      const cap = maxSeg / segLen;
      px = prevPx + segDx * cap;
      py = prevPy + segDy * cap;
      pz = prevPz + segDz * cap;
    }
    prevPx = px;
    prevPy = py;
    prevPz = pz;
    outPts[s * 3] = px;
    outPts[s * 3 + 1] = py;
    outPts[s * 3 + 2] = pz;
  }
}
function traceFlowFieldSubset(subsetActivePositions, subsetCumWeights, subsetTotalWeight, strandBudget, startStrandOffset, pointsPerStrand, surface, volume, config, rng, hitScratch, cloudOut) {
  if (subsetActivePositions.length === 0 || subsetTotalWeight <= 0 || strandBudget <= 0) {
    return 0;
  }
  const { samples } = surface;
  const {
    activeSampleIndices,
    inferredRootPositions,
    inferredRootNormals,
    inferredRootDepths,
    sampleGroupIds,
    sampleLengthScales,
    sampleFlowDirections,
    sampleCleanColors,
    semantics
  } = volume;
  const segments = pointsPerStrand - 1;
  const rootDepthRatio = config.rootDepth ?? 0.88;
  const volumeFillRatio = config.volumeFill ?? 0.78;
  const minBoundY = surface.boundsMin.y;
  const earCy = semantics.earCenter[1];
  const earRy = semantics.earRadii[1];
  const projectSkin = volume.projectOutsideMannequinSkin;
  let hasAnyDetachedHair = Boolean(
    volume.cuffAnchors && volume.cuffAnchors.length > 0
  );
  if (!hasAnyDetachedHair && volume.detachedHairMask) {
    for (let t = 0; t < volume.detachedHairMask.length; t++) {
      if (volume.detachedHairMask[t] === 1) {
        hasAnyDetachedHair = true;
        break;
      }
    }
  }
  const clumpCount = clamp5(Math.round(strandBudget / 12), 52, 760);
  const clumpCellSize = 0.046;
  const clumpGrid = /* @__PURE__ */ new Map();
  for (let c = 0; c < clumpCount; c++) {
    const targetW = (c + rng()) / clumpCount * subsetTotalWeight;
    const subIdx = pickByCumulativeWeight(subsetCumWeights, targetW);
    const activePos = subsetActivePositions[subIdx];
    const tIdx = activeSampleIndices[activePos];
    const tri = samples[tIdx];
    const groupId = sampleGroupIds[activePos];
    const isDetached = groupId === 0 && volume.detachedHairMask ? volume.detachedHairMask[tIdx] === 1 : false;
    let u = rng();
    let v = rng();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const w = 1 - u - v;
    const surfX = tri.ax * w + tri.bx * u + tri.cx * v;
    const surfY = tri.ay * w + tri.by * u + tri.cy * v;
    const surfZ = tri.az * w + tri.bz * u + tri.cz * v;
    const jx = (surfX - tri.px) * 0.68;
    const jy = (surfY - tri.py) * 0.68;
    const jz = (surfZ - tri.pz) * 0.68;
    const fullRx = inferredRootPositions[activePos * 3] + jx;
    const fullRy = inferredRootPositions[activePos * 3 + 1] + jy;
    const fullRz = inferredRootPositions[activePos * 3 + 2] + jz;
    const startX = surfX + (fullRx - surfX) * rootDepthRatio;
    const startY = surfY + (fullRy - surfY) * rootDepthRatio;
    const startZ = surfZ + (fullRz - surfZ) * rootDepthRatio;
    const recessDepth = inferredRootDepths[activePos] * rootDepthRatio;
    const enx = inferredRootNormals[activePos * 3];
    const eny = inferredRootNormals[activePos * 3 + 1];
    const enz = inferredRootNormals[activePos * 3 + 2];
    const solvedFx = sampleFlowDirections[activePos * 3];
    const solvedFy = sampleFlowDirections[activePos * 3 + 1];
    const solvedFz = sampleFlowDirections[activePos * 3 + 2];
    const effTexW = groupId === 1 ? config.textureFlowWeight * 0.16 : groupId === 2 ? config.textureFlowWeight * 0.34 : config.textureFlowWeight;
    let uvTx = tri.ftx;
    let uvTy = tri.fty;
    let uvTz = tri.ftz;
    if (uvTx * solvedFx + uvTy * solvedFy + uvTz * solvedFz < 0) {
      uvTx = -uvTx;
      uvTy = -uvTy;
      uvTz = -uvTz;
    }
    let initDx = solvedFx * (1 - effTexW) + uvTx * effTexW;
    let initDy = solvedFy * (1 - effTexW) + uvTy * effTexW;
    let initDz = solvedFz * (1 - effTexW) + uvTz * effTexW;
    const dLen = Math.hypot(initDx, initDy, initDz) || 1;
    initDx /= dLen;
    initDy /= dLen;
    initDz /= dLen;
    const zoneUserLenMult = groupId === 3 ? config.stubbleLengthScale ?? 1 : groupId === 4 ? config.eyebrowLengthScale ?? 1 : 1;
    const guideArcLen = config.strandLength * sampleLengthScales[activePos] * zoneUserLenMult;
    const pts = new Float32Array(pointsPerStrand * 3);
    traceVolumetricGuidePath(
      groupId,
      surfX,
      surfY,
      surfZ,
      startX,
      startY,
      startZ,
      enx,
      eny,
      enz,
      initDx,
      initDy,
      initDz,
      recessDepth,
      8e-4,
      pointsPerStrand,
      guideArcLen,
      config.silhouetteLock,
      config.textureFlowWeight,
      minBoundY,
      volume,
      hitScratch,
      pts,
      isDetached,
      hasAnyDetachedHair
    );
    const guide = {
      id: (c + 1) / clumpCount,
      groupId,
      surfRootX: surfX,
      surfRootY: surfY,
      surfRootZ: surfZ,
      rootPnx: tri.pnx,
      rootPny: tri.pny,
      rootPnz: tri.pnz,
      initFlowX: initDx,
      initFlowY: initDy,
      initFlowZ: initDz,
      isDetached,
      pts,
      phase: rng() * Math.PI * 2,
      hasAssignedGuideStrand: false
    };
    const key = hashClumpCell(
      Math.floor(surfX / clumpCellSize),
      Math.floor(surfY / clumpCellSize),
      Math.floor(surfZ / clumpCellSize)
    );
    let bucket = clumpGrid.get(key);
    if (!bucket) {
      bucket = [];
      clumpGrid.set(key, bucket);
    }
    bucket.push(guide);
  }
  const findNearestClumpGuide = (sx, sy, sz, groupId, pnx, pny, pnz, fx, fy, fz, isDetached) => {
    const cx = Math.floor(sx / clumpCellSize);
    const cy = Math.floor(sy / clumpCellSize);
    const cz = Math.floor(sz / clumpCellSize);
    const maxDetClumpR = Math.max(0.036, volume.semantics.faceUnit * 0.15);
    let best = null;
    let bestD2 = groupId === 1 ? 25e-4 : isDetached ? maxDetClumpR * maxDetClumpR : Infinity;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const bucket = clumpGrid.get(
            hashClumpCell(cx + dx, cy + dy, cz + dz)
          );
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            const g = bucket[i];
            if (g.groupId !== groupId) continue;
            if (groupId === 0) {
              if (g.isDetached !== isDetached) continue;
              const nDot = pnx * g.rootPnx + pny * g.rootPny + pnz * g.rootPnz;
              if (nDot < (isDetached ? 0.36 : 0.12)) continue;
              const fDot = fx * g.initFlowX + fy * g.initFlowY + fz * g.initFlowZ;
              if (fDot < (isDetached ? 0.32 : 0.04)) continue;
            }
            const ddx = sx - g.surfRootX;
            const ddy = sy - g.surfRootY;
            const ddz = sz - g.surfRootZ;
            const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
            if (d2 < bestD2) {
              if (hasAnyDetachedHair && groupId === 0 && d2 > 0.014 * 0.014 && volume.isEmptyExteriorAirBetween && volume.isEmptyExteriorAirBetween(
                sx,
                sy,
                sz,
                g.surfRootX,
                g.surfRootY,
                g.surfRootZ
              )) {
                continue;
              }
              bestD2 = d2;
              best = g;
            }
          }
        }
      }
    }
    return best;
  };
  const rawPts = new Float32Array(pointsPerStrand * 3);
  for (let i = 0; i < strandBudget; i++) {
    const outStrandIdx = startStrandOffset + i;
    const strandIdRand = rng();
    const layerRoll = rng();
    const targetW = (i + rng()) / strandBudget * subsetTotalWeight;
    const subIdx = pickByCumulativeWeight(subsetCumWeights, targetW);
    const activePos = subsetActivePositions[subIdx];
    const tIdx = activeSampleIndices[activePos];
    const tri = samples[tIdx];
    const groupId = sampleGroupIds[activePos];
    const isDetached = groupId === 0 && volume.detachedHairMask ? volume.detachedHairMask[tIdx] === 1 : false;
    let u = rng();
    let v = rng();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const w = 1 - u - v;
    const surfX = tri.ax * w + tri.bx * u + tri.cx * v;
    const surfY = tri.ay * w + tri.by * u + tri.cy * v;
    const surfZ = tri.az * w + tri.bz * u + tri.cz * v;
    const jx = (surfX - tri.px) * 0.68;
    const jy = (surfY - tri.py) * 0.68;
    const jz = (surfZ - tri.pz) * 0.68;
    const fullRx = inferredRootPositions[activePos * 3] + jx;
    const fullRy = inferredRootPositions[activePos * 3 + 1] + jy;
    const fullRz = inferredRootPositions[activePos * 3 + 2] + jz;
    const startX = surfX + (fullRx - surfX) * rootDepthRatio;
    const startY = surfY + (fullRy - surfY) * rootDepthRatio;
    const startZ = surfZ + (fullRz - surfZ) * rootDepthRatio;
    const recessDepth = inferredRootDepths[activePos] * rootDepthRatio;
    const isAboveEarRoot = startY >= earCy - earRy * 0.16;
    const enx = inferredRootNormals[activePos * 3];
    const eny = inferredRootNormals[activePos * 3 + 1];
    const enz = inferredRootNormals[activePos * 3 + 2];
    let targetLayerOffset;
    let isInnerFillLayer = false;
    if (groupId === 1) {
      if (volumeFillRatio > 0.02 && layerRoll < 0.3 * volumeFillRatio) {
        isInnerFillLayer = true;
        targetLayerOffset = -12e-4 * volumeFillRatio;
      } else {
        targetLayerOffset = 5e-4 + rng() * 38e-4;
      }
    } else if (isDetached && volumeFillRatio > 0.02 && layerRoll < 0.42 * volumeFillRatio) {
      isInnerFillLayer = true;
      targetLayerOffset = -Math.min(0.044, Math.max(5e-3, recessDepth * (0.28 + rng() * 0.68))) * volumeFillRatio;
    } else if (volumeFillRatio > 0.02 && layerRoll < 0.34 * volumeFillRatio) {
      isInnerFillLayer = true;
      targetLayerOffset = -Math.min(0.032, Math.max(5e-3, recessDepth * (0.22 + rng() * 0.44))) * volumeFillRatio;
    } else if (layerRoll < 0.85) {
      targetLayerOffset = -28e-4 * volumeFillRatio + rng() * 46e-4;
    } else {
      targetLayerOffset = 8e-4 + rng() * 32e-4;
    }
    const zoneUserLenMult = groupId === 3 ? config.stubbleLengthScale ?? 1 : groupId === 4 ? config.eyebrowLengthScale ?? 1 : 1;
    const lengthJitter = groupId === 3 || groupId === 4 ? 0.82 + rng() * 0.36 : groupId === 1 ? 0.9 + rng() * 0.18 : 0.84 + rng() * 0.32;
    const outerArcLen = config.strandLength * sampleLengthScales[activePos] * zoneUserLenMult * lengthJitter;
    const solvedFx = sampleFlowDirections[activePos * 3];
    const solvedFy = sampleFlowDirections[activePos * 3 + 1];
    const solvedFz = sampleFlowDirections[activePos * 3 + 2];
    const effTexW = groupId === 1 ? config.textureFlowWeight * 0.16 : groupId === 2 ? config.textureFlowWeight * 0.34 : config.textureFlowWeight;
    let uvTx = tri.ftx;
    let uvTy = tri.fty;
    let uvTz = tri.ftz;
    if (uvTx * solvedFx + uvTy * solvedFy + uvTz * solvedFz < 0) {
      uvTx = -uvTx;
      uvTy = -uvTy;
      uvTz = -uvTz;
    }
    let initDx = solvedFx * (1 - effTexW) + uvTx * effTexW;
    let initDy = solvedFy * (1 - effTexW) + uvTy * effTexW;
    let initDz = solvedFz * (1 - effTexW) + uvTz * effTexW;
    const dLen = Math.hypot(initDx, initDy, initDz) || 1;
    initDx /= dLen;
    initDy /= dLen;
    initDz /= dLen;
    traceVolumetricGuidePath(
      groupId,
      surfX,
      surfY,
      surfZ,
      startX,
      startY,
      startZ,
      enx,
      eny,
      enz,
      initDx,
      initDy,
      initDz,
      recessDepth,
      targetLayerOffset,
      pointsPerStrand,
      outerArcLen,
      config.silhouetteLock,
      config.textureFlowWeight,
      minBoundY,
      volume,
      hitScratch,
      rawPts,
      isDetached,
      hasAnyDetachedHair
    );
    const clumpGuide = config.clumping > 0.01 ? findNearestClumpGuide(
      surfX,
      surfY,
      surfZ,
      groupId,
      tri.pnx,
      tri.pny,
      tri.pnz,
      initDx,
      initDy,
      initDz,
      isDetached
    ) : null;
    let isGuide = false;
    if (clumpGuide && !clumpGuide.hasAssignedGuideStrand) {
      clumpGuide.hasAssignedGuideStrand = true;
      isGuide = true;
    }
    const clumpId = clumpGuide ? clumpGuide.id : strandIdRand;
    const curlPhase = clumpGuide ? clumpGuide.phase + (rng() - 0.5) * 0.65 : rng() * Math.PI * 2;
    const flyX = (rng() - 0.5) * 2;
    const flyY = groupId === 1 ? -Math.abs(rng() * 0.7) : (rng() - 0.35) * 2;
    const flyZ = groupId === 1 ? Math.abs(rng() * 0.6) : (rng() - 0.5) * 2;
    const zoneClumpScale = groupId === 3 ? 0.06 : groupId === 4 ? 0.28 : groupId === 1 ? isInnerFillLayer ? 0.35 : 0.55 : isDetached ? isInnerFillLayer ? 0.28 : 0.54 : isInnerFillLayer ? 0.52 : 0.82;
    const maxClumpDist = groupId === 3 || groupId === 4 ? 0.018 : groupId === 1 ? 0.05 : isDetached ? 0.036 : 0.145;
    const flyZoneScale = groupId === 3 ? 0.04 : groupId === 4 ? 0.08 : groupId === 1 ? 0.22 : groupId === 2 ? 0.6 : 1;
    for (let p = 1; p < pointsPerStrand; p++) {
      const t = p / segments;
      let x = rawPts[p * 3];
      let y = rawPts[p * 3 + 1];
      let z = rawPts[p * 3 + 2];
      if (clumpGuide) {
        const gx = clumpGuide.pts[p * 3];
        const gy = clumpGuide.pts[p * 3 + 1];
        const gz = clumpGuide.pts[p * 3 + 2];
        const distToClump = Math.hypot(gx - x, gy - y, gz - z);
        if (distToClump < maxClumpDist) {
          const clumpProfile = Math.pow(t, 0.78) * config.clumping * zoneClumpScale;
          x += (gx - x) * clumpProfile;
          y += (gy - y) * clumpProfile;
          z += (gz - z) * clumpProfile;
        }
      }
      if (!isInnerFillLayer && config.tipFlyaways > 5e-3 && p > 1) {
        const flyAmp = config.tipFlyaways * 0.024 * flyZoneScale * t * t * (strandIdRand > 0.82 ? 1.85 : 0.45);
        x += flyX * flyAmp;
        y += flyY * flyAmp;
        z += flyZ * flyAmp;
      }
      if (groupId === 0 && projectSkin) {
        const clear = 6e-4 + 22e-4 * smoothstep5(0, 0.16, t);
        if (projectSkin(x, y, z, clear, _skinProjScratch, isAboveEarRoot)) {
          x = _skinProjScratch[0];
          y = _skinProjScratch[1];
          z = _skinProjScratch[2];
        }
      }
      rawPts[p * 3] = x;
      rawPts[p * 3 + 1] = y;
      rawPts[p * 3 + 2] = z;
    }
    const rootCr = sampleCleanColors[activePos * 3];
    const rootCg = sampleCleanColors[activePos * 3 + 1];
    const rootCb = sampleCleanColors[activePos * 3 + 2];
    const initNx = groupId === 1 && tri.pnz < 0.25 ? enx : tri.pnx;
    const initNy = groupId === 1 && tri.pnz < 0.25 ? eny : tri.pny;
    const initNz = groupId === 1 && tri.pnz < 0.25 ? enz : tri.pnz;
    finalizeStrandGeometryAndAttributes(
      outStrandIdx,
      groupId,
      isGuide,
      strandIdRand,
      clumpId,
      curlPhase,
      config.curlAmount,
      config.curlFrequency,
      isInnerFillLayer,
      isAboveEarRoot,
      pointsPerStrand,
      rawPts,
      initNx,
      initNy,
      initNz,
      null,
      null,
      null,
      rootCr,
      rootCg,
      rootCb,
      tri.cavity,
      config.textureMode,
      volume,
      hitScratch,
      cloudOut
    );
  }
  return strandBudget;
}
function traceScalpShortCoverageLayer(shortBudget, startStrandOffset, pointsPerStrand, surface, volume, config, hitScratch, strandWidthScales, cloudOut) {
  if (shortBudget <= 0) return 0;
  const {
    activeSampleIndices,
    sampleGroupIds,
    inferredRootPositions,
    inferredRootNormals,
    sampleFlowDirections,
    sampleCleanColors,
    semantics,
    macroLocks,
    projectOutsideMannequinSkin
  } = volume;
  const { samples } = surface;
  const triangleLockIds = macroLocks.triangleLockIds;
  const locks = macroLocks.locks;
  const [noseX] = semantics.noseTip;
  const [cranCx, cranCy, cranCz] = semantics.craniumCenter;
  const [rawCranRx, rawCranRy, rawCranRz] = semantics.craniumRadii;
  const cranRx = Math.max(0.06, rawCranRx);
  const cranRy = Math.max(0.06, rawCranRy);
  const cranRz = Math.max(0.06, rawCranRz);
  const cranMeanR = (cranRx + cranRy + cranRz) / 3;
  const [earCx, earCy, earCz] = semantics.earCenter;
  const [rawEarRx, rawEarRy, rawEarRz] = semantics.earRadii;
  const earRx = Math.max(0.018, rawEarRx);
  const earRy = Math.max(0.026, rawEarRy);
  const earRz = Math.max(0.02, rawEarRz);
  const faceUnit = Math.max(0.14, semantics.faceUnit);
  const foreheadHairlineY = semantics.foreheadHairlineY;
  const browY = semantics.browY;
  const chinY = semantics.chinY;
  const oneMmNorm = faceUnit / 74;
  const AZ_BINS = 36;
  const EL_BINS = 18;
  const SCALP_CELLS = AZ_BINS * EL_BINS;
  const lowerDomeFloorY = chinY + faceUnit * 0.055;
  const domeTopY = cranCy + cranRy * 1.22;
  const domeSpanY = Math.max(0.08, domeTopY - lowerDomeFloorY);
  const evaluateFrontalHairlineFloorY = (x) => {
    const uLat = Math.abs(x - noseX) / cranRx;
    return foreheadHairlineY + faceUnit * (0.028 * Math.max(0, 1 - uLat * uLat) - 0.045 * smoothstep5(0.62, 0.92, uLat));
  };
  const evaluateEarNormalizedDist = (x, y, z, padScale) => {
    const sideEarX = x >= noseX ? noseX + earCx : noseX - earCx;
    return Math.hypot(
      (x - sideEarX) / (earRx * padScale),
      (y - earCy) / (earRy * padScale),
      (z - earCz) / (earRz * padScale)
    );
  };
  const isExcludedForeheadEarOrFace = (rx, ry, rz, triX, triY, triZ) => {
    if (ry < lowerDomeFloorY || triY < chinY + faceUnit * 0.035) {
      return true;
    }
    const uLat = Math.abs(rx - noseX) / cranRx;
    const isLateralTempleDermis = uLat >= 0.74 && rz <= cranCz + cranRz * 0.54 && rz >= earCz + earRz * 0.22;
    if (isLateralTempleDermis) {
      const templeFwdT = smoothstep5(
        earCz + earRz * 0.22,
        cranCz + cranRz * 0.54,
        rz
      );
      const minTempleY = Math.max(earCy - earRy * 0.12, browY - faceUnit * 0.04) * (1 - templeFwdT) + (foreheadHairlineY - faceUnit * 0.035) * templeFwdT;
      if (ry < minTempleY) return true;
    } else {
      if (rz > cranCz + cranRz * 0.06 && uLat < 0.92) {
        const frontalFloorY = evaluateFrontalHairlineFloorY(rx);
        if (ry < frontalFloorY) return true;
        if (uLat < 0.74 && triY < foreheadHairlineY - faceUnit * 0.012) {
          return true;
        }
      }
      if (rz > cranCz - cranRz * 0.04 && ry < browY + faceUnit * 0.09 && uLat < 0.76) {
        return true;
      }
      if (rz > cranCz && ry < foreheadHairlineY && uLat < 0.78) {
        const barrierZ = semantics.getFaceSkinBarrierZ(rx, ry);
        if (Number.isFinite(barrierZ) && rz >= barrierZ - faceUnit * 0.065) {
          return true;
        }
      }
    }
    const dEarRoot = evaluateEarNormalizedDist(rx, ry, rz, 1.18);
    const dEarTri = evaluateEarNormalizedDist(triX, triY, triZ, 1.12);
    if (Math.min(dEarRoot, dEarTri) < 1.04) {
      return true;
    }
    if (uLat > 0.76 && Math.abs(rz - earCz) < earRz * 1.18 && ry < earCy + earRy * 0.72) {
      return true;
    }
    return false;
  };
  const candActivePos = [];
  const candAzBin = [];
  const candCellIdx = [];
  const candProjArea = [];
  const candEarDist = [];
  const azMinY = new Float32Array(AZ_BINS).fill(Number.POSITIVE_INFINITY);
  for (let i = 0; i < activeSampleIndices.length; i++) {
    if (sampleGroupIds[i] !== 0) continue;
    const tIdx = activeSampleIndices[i];
    if (volume.triangleZoneIds[tIdx] !== 0) continue;
    if (volume.detachedHairMask && volume.detachedHairMask[tIdx] === 1) {
      continue;
    }
    const tri = samples[tIdx];
    if (tri.area < 1e-9 || tri.cavity > 0.78) continue;
    const irx = inferredRootPositions[i * 3];
    const iry = inferredRootPositions[i * 3 + 1];
    const irz = inferredRootPositions[i * 3 + 2];
    if (isExcludedForeheadEarOrFace(irx, iry, irz, tri.px, tri.py, tri.pz)) {
      continue;
    }
    const qCran = Math.hypot(
      (irx - cranCx) / cranRx,
      (iry - cranCy) / cranRy,
      (irz - cranCz) / cranRz
    );
    if (qCran > 1.34 || qCran < 0.56) continue;
    const rnx = inferredRootNormals[i * 3];
    const rny = inferredRootNormals[i * 3 + 1];
    const rnz = inferredRootNormals[i * 3 + 2];
    const rInner = Math.max(
      0.035,
      Math.hypot(irx - cranCx, iry - cranCy, irz - cranCz)
    );
    const radDot = ((irx - cranCx) * rnx + (iry - cranCy) * rny + (irz - cranCz) * rnz) / rInner;
    if (radDot < 0.16) continue;
    const outerDot = (tri.px - cranCx) * tri.pnx + (tri.py - cranCy) * tri.pny + (tri.pz - cranCz) * tri.pnz;
    if (tri.py < earCy + earRy * 0.5 && outerDot < -0.015) continue;
    const cosTilt = Math.max(
      0.16,
      Math.abs(tri.nx * rnx + tri.ny * rny + tri.nz * rnz)
    );
    const rOuter = Math.max(
      0.04,
      Math.hypot(tri.px - cranCx, tri.py - cranCy, tri.pz - cranCz)
    );
    const sphereShrink = clamp5(
      rInner / rOuter * (rInner / rOuter),
      0.28,
      1.15
    );
    const projArea = tri.area * cosTilt * sphereShrink;
    if (projArea <= 1e-11) continue;
    const az = Math.atan2(irx - cranCx, irz - cranCz);
    const azNorm = clamp5((az + Math.PI) / (Math.PI * 2), 0, 0.999999);
    const elNorm = clamp5((iry - lowerDomeFloorY) / domeSpanY, 0, 0.999999);
    const azIdx = Math.floor(azNorm * AZ_BINS);
    const elIdx = Math.floor(elNorm * EL_BINS);
    const cellIdx = elIdx * AZ_BINS + azIdx;
    const dEar = Math.min(
      evaluateEarNormalizedDist(irx, iry, irz, 1.18),
      evaluateEarNormalizedDist(tri.px, tri.py, tri.pz, 1.12)
    );
    if (iry < azMinY[azIdx]) {
      azMinY[azIdx] = iry;
    }
    candActivePos.push(i);
    candAzBin.push(azIdx);
    candCellIdx.push(cellIdx);
    candProjArea.push(projArea);
    candEarDist.push(dEar);
  }
  if (candActivePos.length === 0) return 0;
  let fallbackNapeY = chinY + faceUnit * 0.14;
  let sumMinY = 0;
  let cntMinY = 0;
  for (let a = 0; a < AZ_BINS; a++) {
    if (Number.isFinite(azMinY[a])) {
      sumMinY += azMinY[a];
      cntMinY++;
    }
  }
  if (cntMinY > 0) fallbackNapeY = sumMinY / cntMinY;
  const smoothNapeFloorY = new Float32Array(AZ_BINS);
  const smoothScratch = new Float32Array(AZ_BINS);
  for (let a = 0; a < AZ_BINS; a++) {
    smoothNapeFloorY[a] = Number.isFinite(azMinY[a]) ? azMinY[a] : fallbackNapeY;
  }
  for (let pass = 0; pass < 3; pass++) {
    for (let a = 0; a < AZ_BINS; a++) {
      const prev = smoothNapeFloorY[(a - 1 + AZ_BINS) % AZ_BINS];
      const curr = smoothNapeFloorY[a];
      const next = smoothNapeFloorY[(a + 1) % AZ_BINS];
      smoothScratch[a] = prev * 0.25 + curr * 0.5 + next * 0.25;
    }
    smoothNapeFloorY.set(smoothScratch);
  }
  const candCount = candActivePos.length;
  const candFade = new Float32Array(candCount);
  const cellAreaSum = new Float64Array(SCALP_CELLS);
  for (let k = 0; k < candCount; k++) {
    const i = candActivePos[k];
    const irx = inferredRootPositions[i * 3];
    const iry = inferredRootPositions[i * 3 + 1];
    const irz = inferredRootPositions[i * 3 + 2];
    const azIdx = candAzBin[k];
    const dEar = candEarDist[k];
    const uLat = Math.abs(irx - noseX) / cranRx;
    let earFade = smoothstep5(1.04, 1.72, dEar);
    if (uLat > 0.72 && Math.abs(irz - earCz) < earRz * 1.42) {
      const aboveEarNorm = (iry - (earCy + earRy * 0.76)) / faceUnit;
      earFade = Math.min(earFade, smoothstep5(0, 0.25, aboveEarNorm));
    }
    let napeFade = 1;
    if (irz < earCz + earRz * 0.6) {
      const postWeight = smoothstep5(
        earCz + earRz * 0.6,
        cranCz - cranRz * 0.14,
        irz
      );
      const localNapeFloor = Math.max(lowerDomeFloorY, smoothNapeFloorY[azIdx]);
      const rawNape = smoothstep5(
        localNapeFloor,
        localNapeFloor + faceUnit * 0.3,
        iry
      );
      napeFade = 1 - postWeight * (1 - rawNape);
    }
    let antFade = 1;
    const isLatTempleCand = uLat >= 0.74 && irz <= cranCz + cranRz * 0.54 && irz >= earCz + earRz * 0.22;
    if (!isLatTempleCand && irz > cranCz + cranRz * 0.06 && uLat < 0.92) {
      const frontalFloor = evaluateFrontalHairlineFloorY(irx);
      antFade = smoothstep5(frontalFloor, frontalFloor + faceUnit * 0.13, iry);
    }
    const fade = clamp5(Math.min(earFade, napeFade, antFade), 0, 1);
    candFade[k] = fade;
    if (fade > 0.015) {
      cellAreaSum[candCellIdx[k]] += candProjArea[k];
    }
  }
  let occupiedCells = 0;
  let sumOccupiedArea = 0;
  for (let c = 0; c < SCALP_CELLS; c++) {
    if (cellAreaSum[c] > 1e-11) {
      occupiedCells++;
      sumOccupiedArea += cellAreaSum[c];
    }
  }
  if (occupiedCells === 0 || sumOccupiedArea <= 1e-11) return 0;
  const meanCellArea = sumOccupiedArea / occupiedCells;
  const cumWeights = new Float64Array(candCount);
  let weightTotal = 0;
  for (let k = 0; k < candCount; k++) {
    const fade = candFade[k];
    if (fade <= 0.015) {
      cumWeights[k] = weightTotal;
      continue;
    }
    const iPos = candActivePos[k];
    const irx = inferredRootPositions[iPos * 3];
    const irz = inferredRootPositions[iPos * 3 + 2];
    const uLat = Math.abs(irx - noseX) / cranRx;
    const templeDensityBoost = uLat >= 0.7 && irz >= earCz - earRz * 0.35 ? 1.42 : 1;
    const cellIdx = candCellIdx[k];
    const elIdx = cellIdx / AZ_BINS | 0;
    const lat = (elIdx + 0.5) / EL_BINS * 1.35 - 0.35;
    const bandCos = Math.max(0.28, Math.cos(clamp5(lat, -1.2, 1.35)));
    const targetCellArea = meanCellArea * bandCos;
    const cellShare = candProjArea[k] / Math.max(1e-11, cellAreaSum[cellIdx]) * targetCellArea;
    const densityFade = 0.16 + 0.84 * fade;
    const w = (0.8 * cellShare + 0.2 * candProjArea[k]) * densityFade * templeDensityBoost;
    weightTotal += w;
    cumWeights[k] = weightTotal;
  }
  if (weightTotal <= 1e-11) return 0;
  const shortRng = createRng((config.seed ^ 1554095085) >>> 0);
  const segments = pointsPerStrand - 1;
  const rawPts = new Float32Array(pointsPerStrand * 3);
  const texW = clamp5(config.textureFlowWeight ?? 0.35, 0, 1) * 0.55;
  const targetShortGuides = Math.min(
    180,
    Math.max(24, Math.round(shortBudget * 8e-3))
  );
  const guideStride = Math.max(1, Math.floor(shortBudget / targetShortGuides));
  let emitted = 0;
  const maxAttempts = shortBudget * 3;
  let attempts = 0;
  while (emitted < shortBudget && attempts < maxAttempts) {
    attempts++;
    const pick = pickByCumulativeWeight(cumWeights, shortRng() * weightTotal);
    const fade = candFade[pick];
    if (fade <= 0.015) continue;
    const activePos = candActivePos[pick];
    const tIdx = activeSampleIndices[activePos];
    const tri = samples[tIdx];
    const irx = inferredRootPositions[activePos * 3];
    const iry = inferredRootPositions[activePos * 3 + 1];
    const irz = inferredRootPositions[activePos * 3 + 2];
    let rnx = inferredRootNormals[activePos * 3];
    let rny = inferredRootNormals[activePos * 3 + 1];
    let rnz = inferredRootNormals[activePos * 3 + 2];
    const rnl = Math.hypot(rnx, rny, rnz) || 1;
    rnx /= rnl;
    rny /= rnl;
    rnz /= rnl;
    let refX = 0;
    let refY = 1;
    let refZ = 0;
    if (Math.abs(rny) > 0.9) {
      refX = 1;
      refY = 0;
    }
    let e1x = refY * rnz - refZ * rny;
    let e1y = refZ * rnx - refX * rnz;
    let e1z = refX * rny - refY * rnx;
    const e1l = Math.hypot(e1x, e1y, e1z) || 1;
    e1x /= e1l;
    e1y /= e1l;
    e1z /= e1l;
    const e2x = rny * e1z - rnz * e1y;
    const e2y = rnz * e1x - rnx * e1z;
    const e2z = rnx * e1y - rny * e1x;
    const jitterMaxR = Math.min(
      faceUnit * 0.052,
      Math.max(oneMmNorm * 1.6, Math.sqrt(tri.area) * 0.68)
    );
    const jr = Math.sqrt(shortRng()) * jitterMaxR;
    const jTheta = shortRng() * Math.PI * 2;
    const du = Math.cos(jTheta) * jr;
    const dv = Math.sin(jTheta) * jr;
    const domePull = jr * jr / (2 * Math.max(0.06, cranMeanR));
    let rx0 = irx + e1x * du + e2x * dv - rnx * domePull + rnx * (0.2 * oneMmNorm);
    let ry0 = iry + e1y * du + e2y * dv - rny * domePull + rny * (0.2 * oneMmNorm);
    let rz0 = irz + e1z * du + e2z * dv - rnz * domePull + rnz * (0.2 * oneMmNorm);
    const isAboveEarRoot = ry0 >= earCy + earRy * 0.72;
    if (projectOutsideMannequinSkin && projectOutsideMannequinSkin(
      rx0,
      ry0,
      rz0,
      11e-4,
      _skinProjScratch,
      isAboveEarRoot
    )) {
      rx0 = _skinProjScratch[0];
      ry0 = _skinProjScratch[1];
      rz0 = _skinProjScratch[2];
    }
    if (isExcludedForeheadEarOrFace(rx0, ry0, rz0, tri.px, tri.py, tri.pz)) {
      continue;
    }
    let lnx = rnx * 0.72 + (rx0 - cranCx) / cranRx * 0.28;
    let lny = rny * 0.72 + (ry0 - cranCy) / cranRy * 0.28;
    let lnz = rnz * 0.72 + (rz0 - cranCz) / cranRz * 0.28;
    const lnl = Math.hypot(lnx, lny, lnz) || 1;
    lnx /= lnl;
    lny /= lnl;
    lnz /= lnl;
    const sfx = sampleFlowDirections[activePos * 3];
    const sfy = sampleFlowDirections[activePos * 3 + 1];
    const sfz = sampleFlowDirections[activePos * 3 + 2];
    let fx = sfx * (1 - texW) + tri.ftx * texW;
    let fy = sfy * (1 - texW) + tri.fty * texW;
    let fz = sfz * (1 - texW) + tri.ftz * texW;
    const lockId = triangleLockIds.length > tIdx ? triangleLockIds[tIdx] : -1;
    if (lockId >= 0 && lockId < locks.length) {
      const lk = locks[lockId];
      let ltx = lk.spineTangents[0];
      let lty = lk.spineTangents[1];
      let ltz = lk.spineTangents[2];
      if (fx * ltx + fy * lty + fz * ltz < 0) {
        ltx = -ltx;
        lty = -lty;
        ltz = -ltz;
      }
      fx = fx * 0.56 + ltx * 0.44;
      fy = fy * 0.56 + lty * 0.44;
      fz = fz * 0.56 + ltz * 0.44;
    }
    const fDotN = fx * lnx + fy * lny + fz * lnz;
    fx -= fDotN * lnx;
    fy -= fDotN * lny;
    fz -= fDotN * lnz;
    let fl = Math.hypot(fx, fy, fz);
    if (fl < 1e-5) {
      fx = e1x;
      fy = e1y;
      fz = e1z;
      fl = 1;
    } else {
      fx /= fl;
      fy /= fl;
      fz /= fl;
    }
    const bx = lny * fz - lnz * fy;
    const by = lnz * fx - lnx * fz;
    const bz = lnx * fy - lny * fx;
    const yawJitter = (shortRng() - 0.5) * 0.26;
    const cosY = Math.cos(yawJitter);
    const sinY = Math.sin(yawJitter);
    let tx = fx * cosY + bx * sinY;
    let ty = fy * cosY + by * sinY;
    let tz = fz * cosY + bz * sinY;
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl;
    ty /= tl;
    tz /= tl;
    const lengthMm = (4.3 + 4.5 * shortRng()) * (0.54 + 0.46 * fade);
    const totalArcLen = lengthMm * oneMmNorm;
    const segStep = totalArcLen / segments;
    const elevRoot = 0.28 + 0.1 * shortRng();
    const elevTip = 0.065;
    rawPts[0] = rx0;
    rawPts[1] = ry0;
    rawPts[2] = rz0;
    let curX = rx0;
    let curY = ry0;
    let curZ = rz0;
    let curNx = lnx;
    let curNy = lny;
    let curNz = lnz;
    let curTx = tx;
    let curTy = ty;
    let curTz = tz;
    for (let p = 1; p < pointsPerStrand; p++) {
      const t = p / segments;
      const elev = elevRoot * (1 - smoothstep5(0, 0.85, t)) + elevTip;
      const cosE = Math.cos(elev);
      const sinE = Math.sin(elev);
      let stepDx = curTx * cosE + curNx * sinE;
      let stepDy = curTy * cosE + curNy * sinE - 0.045 * t;
      let stepDz = curTz * cosE + curNz * sinE;
      const sdl = Math.hypot(stepDx, stepDy, stepDz) || 1;
      stepDx /= sdl;
      stepDy /= sdl;
      stepDz /= sdl;
      curX += stepDx * segStep;
      curY += stepDy * segStep;
      curZ += stepDz * segStep;
      if (projectOutsideMannequinSkin && projectOutsideMannequinSkin(
        curX,
        curY,
        curZ,
        13e-4 + 5e-4 * t,
        _skinProjScratch,
        isAboveEarRoot
      )) {
        curX = _skinProjScratch[0];
        curY = _skinProjScratch[1];
        curZ = _skinProjScratch[2];
      }
      rawPts[p * 3] = curX;
      rawPts[p * 3 + 1] = curY;
      rawPts[p * 3 + 2] = curZ;
      let nnx = lnx * 0.55 + (curX - cranCx) / cranRx * 0.45;
      let nny = lny * 0.55 + (curY - cranCy) / cranRy * 0.45;
      let nnz = lnz * 0.55 + (curZ - cranCz) / cranRz * 0.45;
      const nnl = Math.hypot(nnx, nny, nnz) || 1;
      curNx = nnx / nnl;
      curNy = nny / nnl;
      curNz = nnz / nnl;
      const td = curTx * curNx + curTy * curNy + curTz * curNz;
      let ntx = curTx - td * curNx;
      let nty = curTy - td * curNy;
      let ntz = curTz - td * curNz;
      const ntl = Math.hypot(ntx, nty, ntz);
      if (ntl > 1e-5) {
        curTx = ntx / ntl;
        curTy = nty / ntl;
        curTz = ntz / ntl;
      }
    }
    const outStrandIdx = startStrandOffset + emitted;
    strandWidthScales[outStrandIdx] = 0.66 + 0.12 * fade;
    const shadeJitter = 0.95 + 0.09 * shortRng();
    const rootCr = clamp5(sampleCleanColors[activePos * 3] * shadeJitter, 0, 1);
    const rootCg = clamp5(
      sampleCleanColors[activePos * 3 + 1] * shadeJitter,
      0,
      1
    );
    const rootCb = clamp5(
      sampleCleanColors[activePos * 3 + 2] * shadeJitter,
      0,
      1
    );
    const isGuide = emitted % guideStride === 0;
    const strandIdRand = shortRng();
    const clumpId = lockId >= 0 ? (lockId * 7 + 1) % 997 / 997 : (candCellIdx[pick] * 13 + 3) % 997 / 997;
    finalizeStrandGeometryAndAttributes(
      outStrandIdx,
      0,
      isGuide,
      strandIdRand,
      clumpId,
      0,
      0,
      config.curlFrequency,
      false,
      isAboveEarRoot,
      pointsPerStrand,
      rawPts,
      lnx,
      lny,
      lnz,
      null,
      null,
      null,
      rootCr,
      rootCg,
      rootCb,
      Math.min(0.28, tri.cavity * 0.6),
      "rootOnly",
      volume,
      hitScratch,
      cloudOut
    );
    emitted++;
  }
  return emitted;
}
function traceStrandCloud(surface, volume, config) {
  const rng = createRng(config.seed);
  const resolvedMethod = resolveGenerationMethod(volume, config);
  const safeRawCount = Number.isFinite(config.strandCount) ? config.strandCount : 6e3;
  const requestedScalpCount = clamp5(Math.round(safeRawCount), 10, 2e5);
  const safeRawSegments = Number.isFinite(config.segments) ? config.segments : 18;
  const baseSegments = clamp5(Math.round(safeRawSegments), 8, 256);
  const minMacroSegments = volume.semantics.resolvedHairstyle === "shortMedium" ? 20 : 26;
  const segments = resolvedMethod === "macroLocks" ? Math.max(baseSegments, minMacroSegments) : baseSegments;
  const pointsPerStrand = segments + 1;
  const {
    activeSampleIndices,
    cumulativeArea,
    totalActiveArea,
    sampleGroupIds
  } = volume;
  if (activeSampleIndices.length === 0 || totalActiveArea <= 0) {
    return {
      strandCount: 0,
      pointsPerStrand,
      resolvedGenerationMethod: resolvedMethod,
      positions: new Float32Array(0),
      tangents: new Float32Array(0),
      sideVectors: new Float32Array(0),
      fiberNormals: new Float32Array(0),
      proxyNormals: new Float32Array(0),
      colors: new Float32Array(0),
      pointMeta: new Float32Array(0),
      strandGroupIds: new Uint8Array(0),
      strandGuideFlags: new Uint8Array(0),
      strandWidthScales: new Float32Array(0)
    };
  }
  const scalpPosList = [];
  const scalpWeights = [];
  let scalpWeightSum = 0;
  const facialPosList = [];
  for (let i = 0; i < activeSampleIndices.length; i++) {
    const w = i === 0 ? cumulativeArea[0] : cumulativeArea[i] - cumulativeArea[i - 1];
    if (w <= 0) continue;
    const gid = sampleGroupIds[i];
    if (gid === 0) {
      scalpPosList.push(i);
      scalpWeightSum += w;
      scalpWeights.push(scalpWeightSum);
    } else {
      facialPosList.push(i);
    }
  }
  const scalpBudget = scalpWeightSum > 0 ? requestedScalpCount : 0;
  const shortUnderlayerRatio = clamp5(
    config.scalpUnderlayerRatio ?? 0.3,
    0,
    0.55
  );
  const shortScalpBudget = scalpBudget > 0 && shortUnderlayerRatio > 5e-3 && !volume.semantics.isCustomRootPoints && volume.zoneTriangleCounts.excludedSkin > 0 ? Math.round(scalpBudget * clamp5(shortUnderlayerRatio * 3.4, 0, 1.35)) : 0;
  const facialQuotas = computeFacialHairBudget(facialPosList, volume, config);
  const strandCount = scalpBudget + shortScalpBudget + facialQuotas.total;
  if (strandCount <= 0) {
    return {
      strandCount: 0,
      pointsPerStrand,
      resolvedGenerationMethod: resolvedMethod,
      positions: new Float32Array(0),
      tangents: new Float32Array(0),
      sideVectors: new Float32Array(0),
      fiberNormals: new Float32Array(0),
      proxyNormals: new Float32Array(0),
      colors: new Float32Array(0),
      pointMeta: new Float32Array(0),
      strandGroupIds: new Uint8Array(0),
      strandGuideFlags: new Uint8Array(0),
      strandWidthScales: new Float32Array(0)
    };
  }
  const totalPoints = strandCount * pointsPerStrand;
  const positions = new Float32Array(totalPoints * 3);
  const tangents = new Float32Array(totalPoints * 3);
  const sideVectors = new Float32Array(totalPoints * 3);
  const fiberNormals = new Float32Array(totalPoints * 3);
  const proxyNormals = new Float32Array(totalPoints * 3);
  const colors = new Float32Array(totalPoints * 3);
  const pointMeta = new Float32Array(totalPoints * 3);
  const strandGroupIds = new Uint8Array(strandCount);
  const strandGuideFlags = new Uint8Array(strandCount);
  const strandWidthScales = new Float32Array(strandCount).fill(1);
  const cloudOut = {
    positions,
    tangents,
    sideVectors,
    fiberNormals,
    proxyNormals,
    colors,
    pointMeta,
    strandGroupIds,
    strandGuideFlags,
    strandWidthScales
  };
  const hitScratch = {
    px: 0,
    py: 0,
    pz: 0,
    pnx: 0,
    pny: 1,
    pnz: 0,
    fgx: 0,
    fgy: -1,
    fgz: 0,
    ftx: 0,
    fty: -1,
    ftz: 0,
    cr: 0.3,
    cg: 0.2,
    cb: 0.15,
    cavity: 0,
    distSq: 0,
    groupId: 0
  };
  let written = 0;
  if (scalpBudget > 0) {
    const underfillRatio = clamp5(config.underfillRefinement ?? 0, 0, 1);
    const refillTarget = underfillRatio > 5e-3 && scalpBudget > 32 && scalpPosList.length > 0 ? Math.min(Math.round(scalpBudget * 0.24 * underfillRatio), 3200) : 0;
    const primaryScalpBudget = refillTarget > 0 ? Math.max(16, scalpBudget - refillTarget) : scalpBudget;
    if (resolvedMethod === "macroLocks" && volume.macroLocks.locks.length > 0) {
      written += expandMacroLockStrands(
        volume.macroLocks.locks,
        primaryScalpBudget,
        written,
        pointsPerStrand,
        config,
        surface,
        volume,
        rng,
        hitScratch,
        strandWidthScales,
        cloudOut
      );
    } else {
      written += traceFlowFieldSubset(
        new Uint32Array(scalpPosList),
        new Float64Array(scalpWeights),
        scalpWeightSum,
        primaryScalpBudget,
        written,
        pointsPerStrand,
        surface,
        volume,
        config,
        rng,
        hitScratch,
        cloudOut
      );
    }
    const refillBudget = scalpBudget - written;
    if (refillTarget > 0 && refillBudget > 0 && scalpPosList.length > 0) {
      const cellSize = Math.max(0.018, volume.semantics.faceUnit * 0.062);
      const invCell = 1 / cellSize;
      const voxelDensity = /* @__PURE__ */ new Map();
      for (let s = 0; s < written; s++) {
        const sBase = s * pointsPerStrand * 3;
        for (let p = 1; p < pointsPerStrand; p++) {
          const idx = sBase + p * 3;
          const hk = hashClumpCell(
            Math.floor(positions[idx] * invCell),
            Math.floor(positions[idx + 1] * invCell),
            Math.floor(positions[idx + 2] * invCell)
          );
          voxelDensity.set(hk, (voxelDensity.get(hk) ?? 0) + 1);
        }
      }
      const [cranCx, cranCy, cranCz] = volume.semantics.craniumCenter;
      const [noseX] = volume.semantics.noseTip;
      const [earCx] = volume.semantics.earCenter;
      const chinY = volume.semantics.chinY;
      const samples = surface.samples;
      const refillPosList = [];
      const refillCumWeights = [];
      let refillWeightSum = 0;
      for (let k = 0; k < scalpPosList.length; k++) {
        const activePos = scalpPosList[k];
        const tri = samples[activeSampleIndices[activePos]];
        if (tri.cavity > 0.66) continue;
        if (tri.py > chinY) {
          const rx = tri.px - cranCx;
          const ry = tri.py - cranCy;
          const rz = tri.pz - cranCz;
          const rLen = Math.hypot(rx, ry, rz) || 1;
          const radialDot = (tri.pnx * rx + tri.pny * ry + tri.pnz * rz) / rLen;
          if (radialDot < -0.22) continue;
        }
        const cx = Math.floor(tri.px * invCell);
        const cy = Math.floor(tri.py * invCell);
        const cz = Math.floor(tri.pz * invCell);
        let localCount = 0;
        for (let dz = -1; dz <= 1; dz++) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const cnt = voxelDensity.get(
                hashClumpCell(cx + dx, cy + dy, cz + dz)
              );
              if (cnt !== void 0) {
                localCount += dx === 0 && dy === 0 && dz === 0 ? cnt : cnt * 0.35;
              }
            }
          }
        }
        if (localCount >= 18) continue;
        const underfillFactor = Math.pow(1 / (1 + localCount * 0.48), 2.1);
        const isLateralSilhouette = Math.abs(tri.px - noseX) > earCx * 0.62 && tri.py > chinY;
        const w = tri.area * (1 - tri.cavity * 0.72) * underfillFactor * (isLateralSilhouette ? 1.45 : 1);
        if (w <= 1e-10) continue;
        refillPosList.push(activePos);
        refillWeightSum += w;
        refillCumWeights.push(refillWeightSum);
      }
      const refillConfig = {
        ...config,
        silhouetteLock: Math.min(0.96, config.silhouetteLock + 0.14)
      };
      if (refillWeightSum > 1e-9 && refillPosList.length > 0) {
        written += traceFlowFieldSubset(
          new Uint32Array(refillPosList),
          new Float64Array(refillCumWeights),
          refillWeightSum,
          refillBudget,
          written,
          pointsPerStrand,
          surface,
          volume,
          refillConfig,
          rng,
          hitScratch,
          cloudOut
        );
      } else {
        written += traceFlowFieldSubset(
          new Uint32Array(scalpPosList),
          new Float64Array(scalpWeights),
          scalpWeightSum,
          refillBudget,
          written,
          pointsPerStrand,
          surface,
          volume,
          config,
          rng,
          hitScratch,
          cloudOut
        );
      }
    }
    if (shortScalpBudget > 0) {
      written += traceScalpShortCoverageLayer(
        shortScalpBudget,
        written,
        pointsPerStrand,
        surface,
        volume,
        config,
        hitScratch,
        strandWidthScales,
        cloudOut
      );
    }
  }
  if (facialQuotas.total > 0 && facialPosList.length > 0) {
    written += generateFacialHairStrands(
      new Uint32Array(facialPosList),
      facialQuotas,
      written,
      pointsPerStrand,
      surface,
      volume,
      config,
      hitScratch,
      cloudOut
    );
  }
  const rawCloud = {
    strandCount: written,
    pointsPerStrand,
    resolvedGenerationMethod: resolvedMethod,
    positions: written === strandCount ? positions : positions.subarray(0, written * pointsPerStrand * 3),
    tangents: written === strandCount ? tangents : tangents.subarray(0, written * pointsPerStrand * 3),
    sideVectors: written === strandCount ? sideVectors : sideVectors.subarray(0, written * pointsPerStrand * 3),
    fiberNormals: written === strandCount ? fiberNormals : fiberNormals.subarray(0, written * pointsPerStrand * 3),
    proxyNormals: written === strandCount ? proxyNormals : proxyNormals.subarray(0, written * pointsPerStrand * 3),
    colors: written === strandCount ? colors : colors.subarray(0, written * pointsPerStrand * 3),
    pointMeta: written === strandCount ? pointMeta : pointMeta.subarray(0, written * pointsPerStrand * 3),
    strandGroupIds: written === strandCount ? strandGroupIds : strandGroupIds.subarray(0, written),
    strandGuideFlags: written === strandCount ? strandGuideFlags : strandGuideFlags.subarray(0, written),
    strandWidthScales: written === strandCount ? strandWidthScales : strandWidthScales.subarray(0, written)
  };
  if (config.autoCleanInterior ?? true) {
    return cleanInteriorMeshStrands(surface, volume, rawCloud);
  }
  return rawCloud;
}

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/groom/StrandSculptEngine.ts
import * as THREE9 from "three";
var _sculptTanScratch = new Float64Array(3);
var _sculptFrameScratch = new Float64Array(6);
var _localCamPos = new THREE9.Vector3();
var _localCamFwd = new THREE9.Vector3();
var _localCamRight = new THREE9.Vector3();
var _localCamUp = new THREE9.Vector3();
var _rotMat = new THREE9.Matrix3();
function ensureStrandActiveMask(cloud) {
  if (!cloud.strandActive || cloud.strandActive.length !== cloud.strandCount) {
    cloud.strandActive = new Uint8Array(cloud.strandCount);
    cloud.strandActive.fill(1);
  }
  return cloud.strandActive;
}
function captureStrandSculptSnapshot(cloud) {
  const active = ensureStrandActiveMask(cloud);
  return {
    strandCount: cloud.strandCount,
    pointsPerStrand: cloud.pointsPerStrand,
    positions: new Float32Array(cloud.positions),
    colors: new Float32Array(cloud.colors),
    proxyNormals: new Float32Array(cloud.proxyNormals),
    pointMeta: new Float32Array(cloud.pointMeta),
    strandActive: new Uint8Array(active)
  };
}
function restoreStrandSculptSnapshot(cloud, snapshot) {
  if (cloud.strandCount !== snapshot.strandCount || cloud.pointsPerStrand !== snapshot.pointsPerStrand) {
    return false;
  }
  cloud.positions.set(snapshot.positions);
  cloud.colors.set(snapshot.colors);
  cloud.proxyNormals.set(snapshot.proxyNormals);
  cloud.pointMeta.set(snapshot.pointMeta);
  const active = ensureStrandActiveMask(cloud);
  active.set(snapshot.strandActive);
  for (let s = 0; s < cloud.strandCount; s++) {
    recomputeSingleStrandFrames(cloud, s);
  }
  return true;
}
function recomputeSingleStrandFrames(cloud, s) {
  const P = cloud.pointsPerStrand;
  if (P <= 0) return;
  const base = s * P * 3;
  const pos = cloud.positions;
  const tan = cloud.tangents;
  const side = cloud.sideVectors;
  const fNorm = cloud.fiberNormals;
  let prevSx = side[base];
  let prevSy = side[base + 1];
  let prevSz = side[base + 2];
  if (Math.hypot(prevSx, prevSy, prevSz) < 1e-4) {
    prevSx = 1;
    prevSy = 0;
    prevSz = 0;
  }
  let prevTx = tan[base];
  let prevTy = tan[base + 1];
  let prevTz = tan[base + 2];
  if (Math.hypot(prevTx, prevTy, prevTz) < 1e-4) {
    prevTx = 0;
    prevTy = -1;
    prevTz = 0;
  }
  for (let p = 0; p < P; p++) {
    const idx = base + p * 3;
    computeCurvePointTangent(
      pos,
      base,
      P,
      p,
      _sculptTanScratch,
      prevTx,
      prevTy,
      prevTz
    );
    const tx = _sculptTanScratch[0];
    const ty = _sculptTanScratch[1];
    const tz = _sculptTanScratch[2];
    prevTx = tx;
    prevTy = ty;
    prevTz = tz;
    tan[idx] = tx;
    tan[idx + 1] = ty;
    tan[idx + 2] = tz;
    stepSideBishopFrame(
      tx,
      ty,
      tz,
      prevSx,
      prevSy,
      prevSz,
      _sculptFrameScratch
    );
    const sx = _sculptFrameScratch[0];
    const sy = _sculptFrameScratch[1];
    const sz = _sculptFrameScratch[2];
    side[idx] = sx;
    side[idx + 1] = sy;
    side[idx + 2] = sz;
    prevSx = sx;
    prevSy = sy;
    prevSz = sz;
    fNorm[idx] = _sculptFrameScratch[3];
    fNorm[idx + 1] = _sculptFrameScratch[4];
    fNorm[idx + 2] = _sculptFrameScratch[5];
  }
}

// ../../../../TOOLS/asset-pipeline/mesh-2-hair/packages/plugin-mesh2hair/src/mesh2hair/Mesh2HairPipeline.ts
function buildSegmentationCacheKey(cfg) {
  return [
    cfg.characterArchetype ?? "auto",
    cfg.hairstyleType ?? "auto",
    cfg.facialHairMode ?? "auto",
    cfg.enableScalpHair ?? "auto",
    cfg.enableMustache ?? "auto",
    cfg.enableBeard ?? "auto",
    cfg.enableStubble ?? "auto",
    cfg.enableEyebrows ?? "auto",
    (cfg.templeUnderlayerFill ?? 0.85).toFixed(4),
    cfg.useChromaKey ?? true ? "ck1" : "ck0",
    cfg.regionMode ?? "",
    cfg.chromaThreshold.toFixed(4),
    (cfg.chromaSpillSuppression ?? 0.92).toFixed(4),
    cfg.useAccessoryKey ?? true ? "ak1" : "ak0",
    (cfg.accessoryThreshold ?? 0.16).toFixed(4),
    cfg.customRootPoints && cfg.customRootPoints.length > 0 ? cfg.customRootPoints.map((p) => `${p[0].toFixed(4)},${p[1].toFixed(4)},${p[2].toFixed(4)}`).join(";") : "autoRoots",
    cfg.manualOverrideVersion ?? 0,
    cfg.customFilter ? "custom" : "std"
  ].join("|");
}
function buildTraceCacheKey(cfg) {
  return [
    cfg.generationMethod ?? "auto",
    cfg.seed,
    Math.round(cfg.strandCount),
    cfg.strandLength.toFixed(4),
    Math.round(cfg.segments),
    (cfg.rootDepth ?? 0.88).toFixed(4),
    (cfg.volumeFill ?? 0.78).toFixed(4),
    cfg.autoCleanInterior ?? true ? "ic1" : "ic0",
    (cfg.underfillRefinement ?? 0).toFixed(4),
    (cfg.scalpUnderlayerRatio ?? 0.3).toFixed(4),
    (cfg.rootShingling ?? 0.82).toFixed(4),
    cfg.silhouetteLock.toFixed(4),
    cfg.clumping.toFixed(4),
    (cfg.lockRoundness ?? 0.64).toFixed(4),
    (cfg.lockInternalDisarray ?? 0.52).toFixed(4),
    (cfg.lockRootLift ?? 0.45).toFixed(4),
    Math.round(cfg.mustacheStrandCount ?? 3800),
    (cfg.mustacheLengthScale ?? 1).toFixed(4),
    (cfg.mustacheWidthScale ?? 1).toFixed(4),
    (cfg.mustacheExitAngleDeg ?? 14.5).toFixed(2),
    (cfg.mustacheWingSweep ?? 0.55).toFixed(4),
    (cfg.mustacheLayerFill ?? 0.82).toFixed(4),
    (cfg.mustacheDensityScale ?? 1).toFixed(4),
    Math.round(cfg.beardStrandCount ?? 2600),
    (cfg.beardLengthScale ?? 1).toFixed(4),
    (cfg.beardWidthScale ?? 1).toFixed(4),
    (cfg.beardWaveAmount ?? 0.22).toFixed(4),
    (cfg.beardSilhouetteLock ?? 0.8).toFixed(4),
    Math.round(cfg.stubbleStrandCount ?? 3200),
    (cfg.stubbleLengthScale ?? 1).toFixed(4),
    (cfg.stubbleWidthScale ?? 1).toFixed(4),
    Math.round(cfg.eyebrowStrandCount ?? 950),
    (cfg.eyebrowLengthScale ?? 1).toFixed(4),
    (cfg.eyebrowWidthScale ?? 1).toFixed(4),
    cfg.curlAmount.toFixed(4),
    cfg.curlFrequency.toFixed(4),
    cfg.tipFlyaways.toFixed(4),
    cfg.textureMode,
    cfg.textureFlowWeight.toFixed(4)
  ].join("|");
}
var Mesh2HairPipeline = class {
  constructor() {
    this.surface = null;
    this.volume = null;
    this.strands = null;
    this.untouchedSculptSnapshot = null;
    this.mannequinGeometry = null;
    this.targetHead = null;
    this.targetImportFrame = DEFAULT_TARGET_IMPORT_FRAME;
    this.unfittedExportFrame = "metaHumanApprox";
    this.referenceHead = null;
    this.referenceOverlayAdjustment = createDefaultReferenceOverlayAdjustment();
    this.referenceAlignment = null;
    this.referenceAnchors = null;
    this.lastSegKey = "";
    this.lastTraceKey = "";
    this.lastAnalyzeMs = 0;
    this.lastSegmentMs = 0;
    this.lastTraceMs = 0;
  }
  /**
   * Loads & analyzes a Three.js Object3D (Stages 1 & 2):
   * normalizes scale, extracts & despills embedded UV textures, welds topology,
   * and solves smoothed proxy normals + 3D ridge & 2D painted texture flow fields.
   */
  setSource(rawRoot, name = "model", targetHeight = 1.8) {
    const t0 = performance.now();
    const intermediate = extractIntermediateSurface(rawRoot, name, targetHeight);
    const analyzed = solveSurfaceFlowField(intermediate);
    this.lastAnalyzeMs = performance.now() - t0;
    this.disposeMannequin();
    this.surface = analyzed;
    this.volume = null;
    this.strands = null;
    this.untouchedSculptSnapshot = null;
    this.referenceAlignment = this.referenceHead ? computeReferenceToSourceAlignment(
      this.referenceHead,
      analyzed,
      null,
      this.referenceOverlayAdjustment
    ) : null;
    this.referenceAnchors = null;
    this.lastSegKey = "";
    this.lastTraceKey = "";
    return analyzed;
  }
  hasSource() {
    return this.surface !== null;
  }
  getSurface() {
    return this.surface;
  }
  getVolume() {
    return this.volume;
  }
  getStrandCloud() {
    return this.strands;
  }
  getUntouchedSculptSnapshot() {
    return this.untouchedSculptSnapshot;
  }
  restoreSculptSnapshot(snapshot) {
    if (!this.strands) return false;
    const target = snapshot ?? this.untouchedSculptSnapshot;
    if (!target) return false;
    const ok = restoreStrandSculptSnapshot(this.strands, target);
    if (ok) {
      if (this.referenceHead && this.surface) {
        this.rebakeReferenceAnchors();
      } else if (this.referenceAnchors && this.referenceAnchors.strandCount !== this.strands.strandCount) {
        this.referenceAnchors = null;
      }
    }
    return ok;
  }
  /**
   * Attaches or clears a custom Reference MetaHuman `LOD0` Head `.GLB` (`metahuman-head.glb`),
   * aligns it to the SOURCE mannequin via bilateral ear centres and crown, and bakes per-root
   * `(LOD0 triangleIndex, barycentricWeights)` anchors whenever traced strands exist.
   */
  setReferenceHead(rawRoot, name = "metahuman-head.glb", adjustment) {
    if (adjustment !== void 0) {
      this.referenceOverlayAdjustment = sanitizeReferenceOverlayAdjustment(adjustment);
    }
    if (!rawRoot) {
      this.referenceHead = null;
      this.referenceAlignment = null;
      this.referenceAnchors = null;
      return null;
    }
    this.referenceHead = extractCanonicalLod0HeadMesh(rawRoot, name);
    this.refreshReferenceAlignmentAndAnchors();
    return this.referenceHead;
  }
  getReferenceHead() {
    return this.referenceHead;
  }
  setReferenceOverlayAdjustment(adjustment) {
    this.referenceOverlayAdjustment = sanitizeReferenceOverlayAdjustment(adjustment);
    this.refreshReferenceAlignmentAndAnchors();
    return this.referenceAlignment;
  }
  getReferenceOverlayAdjustment() {
    return { ...this.referenceOverlayAdjustment };
  }
  getReferenceAlignment() {
    return this.referenceAlignment;
  }
  rebakeReferenceAnchors() {
    this.refreshReferenceAlignmentAndAnchors();
    return this.referenceAnchors;
  }
  getReferenceAnchors() {
    return this.referenceAnchors;
  }
  setSerializedReferenceAnchors(doc) {
    if (!doc) {
      if (!this.referenceHead) {
        this.referenceAnchors = null;
        this.referenceAlignment = null;
      }
      return null;
    }
    const restored = deserializeReferenceRootAnchorSet(doc);
    if (this.strands && restored.strandCount !== this.strands.strandCount) {
      if (this.referenceHead && this.surface) {
        this.referenceOverlayAdjustment = sanitizeReferenceOverlayAdjustment(
          restored.alignment.adjustment
        );
        this.refreshReferenceAlignmentAndAnchors();
        return this.referenceAnchors;
      }
      return null;
    }
    this.referenceAnchors = restored;
    this.referenceAlignment = restored.alignment;
    this.referenceOverlayAdjustment = sanitizeReferenceOverlayAdjustment(
      restored.alignment.adjustment
    );
    return restored;
  }
  getSerializedReferenceAnchors() {
    if (!this.referenceAnchors) return null;
    return serializeReferenceRootAnchorSet(this.referenceAnchors);
  }
  verifyCurrentTargetTopology() {
    if (!this.targetHead) return null;
    const anchorOrRef = this.referenceAnchors ?? (this.referenceHead && this.referenceAlignment ? {
      referenceName: this.referenceHead.name,
      referenceMeshName: this.referenceHead.meshName,
      referenceTriangleCount: this.referenceHead.triangleCount,
      referenceVertexCount: this.referenceHead.vertexCount,
      referenceTopologyHash: this.referenceHead.indexBufferHash,
      referenceEdgeAdjacencyHash: this.referenceHead.edgeAdjacencyHash,
      referenceUnitToCm: this.referenceHead.unitToCm,
      referenceLandmarks: this.referenceHead.landmarks,
      alignment: this.referenceAlignment,
      strandCount: 0,
      pointsPerStrand: 0,
      triIndices: new Uint32Array(0),
      baryUV: new Float32Array(0),
      refAnchorPositions: new Float32Array(0),
      refAnchorNormals: new Float32Array(0),
      anchoredScalpCount: 0,
      createdAt: ""
    } : null);
    return verifyTargetHeadTopology(anchorOrRef, this.targetHead.canonicalLod0);
  }
  refreshReferenceAlignmentAndAnchors() {
    if (!this.referenceHead || !this.surface) {
      if (!this.referenceHead && !this.referenceAnchors) {
        this.referenceAlignment = null;
      }
      return;
    }
    this.referenceAlignment = computeReferenceToSourceAlignment(
      this.referenceHead,
      this.surface,
      this.volume,
      this.referenceOverlayAdjustment
    );
    if (this.strands) {
      this.referenceAnchors = bakeReferenceLod0RootAnchors(
        this.strands,
        this.referenceHead,
        this.referenceAlignment
      );
    } else {
      this.referenceAnchors = null;
    }
  }
  /**
   * Attaches or clears a lightweight MetaHuman / custom Target Head `.GLB` (`Object3D`)
   * in its untouched native coordinates (zero re-centering or re-normalization) for scalp root
   * snapping, `FLOAT2` `groom_root_uv` interpolation, preview, and unified `.ABC` / Blender Bundle export.
   */
  setTargetHead(rawRoot, name = "target-head.glb", targetImportFrame) {
    if (targetImportFrame) {
      this.targetImportFrame = targetImportFrame;
    }
    if (!rawRoot) {
      this.targetHead = null;
      return null;
    }
    this.targetHead = extractTargetHeadSurface(rawRoot, name);
    return this.targetHead;
  }
  getTargetHead() {
    return this.targetHead;
  }
  setTargetImportFrame(frame) {
    this.targetImportFrame = frame;
  }
  getTargetImportFrame() {
    return this.targetImportFrame;
  }
  /**
   * Chooses where unfitted exports (no Target `.GLB`) are placed: the heuristic MetaHuman calibration
   * (`'metaHumanApprox'`, default) or the source `.GLB` frame (`'sourceMesh'`: inverse of the import normalization).
   */
  setUnfittedExportFrame(frame) {
    this.unfittedExportFrame = sanitizeUnfittedExportFrame(frame);
  }
  getUnfittedExportFrame() {
    return this.unfittedExportFrame;
  }
  /** Source normalization to invert for unfitted exports, or `null` for the MetaHuman heuristic. */
  getUnfittedSourceMeshFrame() {
    if (this.unfittedExportFrame !== "sourceMesh" || !this.surface) return null;
    return {
      normalizationScale: this.surface.normalizationScale,
      normalizationOffset: [
        this.surface.normalizationOffset[0],
        this.surface.normalizationOffset[1],
        this.surface.normalizationOffset[2]
      ]
    };
  }
  buildUnifiedExportPayload(geoConfig, allowedGroups, exportTransform, targetImportFrame) {
    if (!this.strands) return null;
    return buildUnifiedGroomExportPayload(this.strands, {
      volume: this.volume,
      targetHead: this.targetHead,
      referenceAnchors: this.referenceAnchors,
      targetImportFrame: targetImportFrame ?? this.targetImportFrame,
      sourceMeshFrame: this.getUnfittedSourceMeshFrame(),
      allowedGroups,
      exportTransform,
      baseStrandWidth: geoConfig.strandWidth,
      facialStrandWidth: geoConfig.facialStrandWidth,
      physicalFiberDiameterMm: geoConfig.physicalFiberDiameterMm,
      tipTaperPower: geoConfig.tipTaperPower ?? 0.68
    });
  }
  buildPhysicalExportPreviewGeometries(geoConfig, allowedGroups, exportTransform, targetImportFrame) {
    const payload = this.buildUnifiedExportPayload(
      geoConfig,
      allowedGroups,
      exportTransform,
      targetImportFrame
    );
    if (!payload) return null;
    return {
      hairGeometry: buildPhysicalExportPreviewHairGeometry(payload),
      guidesGeometry: buildPhysicalExportPreviewGuidesGeometry(payload),
      payload
    };
  }
  getPhysicalExportMetrics(geoConfig, allowedGroups, exportTransform, targetImportFrame) {
    if (!this.strands) return null;
    return computeGroomPhysicalExportMetrics(this.strands, {
      volume: this.volume,
      targetHead: this.targetHead,
      referenceAnchors: this.referenceAnchors,
      targetImportFrame: targetImportFrame ?? this.targetImportFrame,
      sourceMeshFrame: this.getUnfittedSourceMeshFrame(),
      allowedGroups,
      exportTransform,
      baseStrandWidth: geoConfig.strandWidth,
      facialStrandWidth: geoConfig.facialStrandWidth,
      physicalFiberDiameterMm: geoConfig.physicalFiberDiameterMm,
      tipTaperPower: geoConfig.tipTaperPower ?? 0.68
    });
  }
  buildCleanExportGeometry(geoConfig, allowedGroups) {
    if (!this.strands) return new THREE10.BufferGeometry();
    return buildHairBufferGeometry(this.strands, geoConfig, {
      skipInactive: true,
      allowedGroupIds: resolveExportAllowedGroupIds(allowedGroups)
    });
  }
  /**
   * Builds a `THREE.LineSegments` geometry for the exported simulation guide curves (`groom_guide = 1`)
   * matching the active `allowedGroups` filter so render strands and guides can be previewed together
   * under the shared UE5 Export Transform.
   */
  buildExportGuideLinesGeometry(allowedGroups) {
    const geo = new THREE10.BufferGeometry();
    if (!this.strands) return geo;
    const allowedSet = resolveExportAllowedGroupIds(allowedGroups);
    const { guideIndices } = collectRenderAndGuideStrands(
      this.strands,
      allowedSet
    );
    const P = this.strands.pointsPerStrand;
    if (guideIndices.length === 0 || P < 2) return geo;
    const segsPerGuide = P - 1;
    const totalVerts = guideIndices.length * segsPerGuide * 2;
    const positions = new Float32Array(totalVerts * 3);
    const colors = new Float32Array(totalVerts * 3);
    const srcPos = this.strands.positions;
    let dst = 0;
    for (let g = 0; g < guideIndices.length; g++) {
      const s = guideIndices[g];
      const sBase = s * P * 3;
      for (let p = 0; p < segsPerGuide; p++) {
        const t0 = p / segsPerGuide;
        const t1 = (p + 1) / segsPerGuide;
        const i0 = sBase + p * 3;
        const i1 = sBase + (p + 1) * 3;
        positions[dst] = srcPos[i0];
        positions[dst + 1] = srcPos[i0 + 1];
        positions[dst + 2] = srcPos[i0 + 2];
        colors[dst] = 0.16 + t0 * 0.82;
        colors[dst + 1] = 0.86 - t0 * 0.18;
        colors[dst + 2] = 0.96 - t0 * 0.74;
        dst += 3;
        positions[dst] = srcPos[i1];
        positions[dst + 1] = srcPos[i1 + 1];
        positions[dst + 2] = srcPos[i1 + 2];
        colors[dst] = 0.16 + t1 * 0.82;
        colors[dst + 1] = 0.86 - t1 * 0.18;
        colors[dst + 2] = 0.96 - t1 * 0.74;
        dst += 3;
      }
    }
    geo.setAttribute("position", new THREE10.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE10.BufferAttribute(colors, 3));
    return geo;
  }
  /**
   * Computes live UE5 Z-Up (`cm`) bounding box of the filtered exported strands & guides.
   */
  computeUE5ExportBoundsCm(allowedGroups, exportTransform, targetImportFrame) {
    if (!this.strands) return null;
    return computeGroomExportBoundsInUE5Cm(
      this.strands,
      this.volume,
      allowedGroups,
      exportTransform,
      this.targetHead,
      targetImportFrame ?? this.targetImportFrame,
      this.referenceAnchors,
      this.getUnfittedSourceMeshFrame()
    );
  }
  /**
   * Runs ONLY Stage 3 (Semantic Zone & Volume Segmentation + Base Mannequin shell)
   * without tracing any 3D hair strands or building hair ribbon geometry (used on Steps 1 & 2).
   */
  runSegmentation(segConfig, options = {}) {
    if (!this.surface) {
      throw new Error(
        "Mesh2HairPipeline.runSegmentation() called before setSource(object3d)."
      );
    }
    const totalStart = performance.now();
    const segKey = buildSegmentationCacheKey(segConfig);
    const needsSegment = Boolean(options.forceSegment) || !this.volume || !this.mannequinGeometry || segKey !== this.lastSegKey || Boolean(segConfig.customFilter);
    let segmentMs = 0;
    if (needsSegment) {
      const tSeg = performance.now();
      this.volume = segmentHairVolume(this.surface, segConfig);
      this.disposeMannequin();
      this.mannequinGeometry = this.volume.buildBaseMannequinGeometry();
      segmentMs = performance.now() - tSeg;
      this.lastSegmentMs = segmentMs;
      this.lastSegKey = segKey;
      this.strands = null;
      this.untouchedSculptSnapshot = null;
      this.lastTraceKey = "";
      if (this.referenceHead) {
        this.referenceAlignment = computeReferenceToSourceAlignment(
          this.referenceHead,
          this.surface,
          this.volume,
          this.referenceOverlayAdjustment
        );
        this.referenceAnchors = null;
      }
    }
    const totalMs = performance.now() - totalStart;
    return {
      surface: this.surface,
      volume: this.volume,
      mannequinGeometry: this.mannequinGeometry,
      didResegment: needsSegment,
      timings: {
        analyzeMs: this.lastAnalyzeMs,
        segmentMs: segmentMs || this.lastSegmentMs,
        traceMs: 0,
        geometryMs: 0,
        totalMs
      }
    };
  }
  /**
   * Runs Stages 3–5 incrementally, reusing cached segmentation and traced curves whenever valid.
   */
  run(config, options = {}) {
    if (!this.surface) {
      throw new Error(
        "Mesh2HairPipeline.run() called before setSource(object3d)."
      );
    }
    const totalStart = performance.now();
    const segOut = this.runSegmentation(config.segmentation, {
      forceSegment: options.forceSegment
    });
    const needsSegment = segOut.didResegment;
    const traceKey = buildTraceCacheKey(config.trace);
    const needsTrace = options.forceTrace || needsSegment || !this.strands || traceKey !== this.lastTraceKey;
    let traceMs = 0;
    if (needsTrace) {
      const tTrace = performance.now();
      this.strands = traceStrandCloud(
        this.surface,
        this.volume,
        config.trace
      );
      this.untouchedSculptSnapshot = captureStrandSculptSnapshot(this.strands);
      traceMs = performance.now() - tTrace;
      this.lastTraceMs = traceMs;
      this.lastTraceKey = traceKey;
      if (this.referenceHead) {
        this.refreshReferenceAlignmentAndAnchors();
      } else if (this.referenceAnchors && this.referenceAnchors.strandCount !== this.strands.strandCount) {
        this.referenceAnchors = null;
      }
    }
    const tGeo = performance.now();
    const hairGeometry = buildHairBufferGeometry(this.strands, config.geometry);
    const geometryMs = performance.now() - tGeo;
    const totalMs = performance.now() - totalStart;
    return {
      surface: this.surface,
      volume: this.volume,
      strands: this.strands,
      hairGeometry,
      mannequinGeometry: this.mannequinGeometry,
      timings: {
        analyzeMs: this.lastAnalyzeMs,
        segmentMs: segOut.timings.segmentMs,
        traceMs: traceMs || this.lastTraceMs,
        geometryMs,
        totalMs
      }
    };
  }
  /**
   * Builds diagnostic vector lines showing the solved tangent flow field over the active hair region.
   */
  buildFlowGuides(textureFlowWeight = 0.55, maxArrows = 1400) {
    if (!this.surface || !this.volume) {
      return new THREE10.BufferGeometry();
    }
    return buildFlowGuideLinesGeometry(
      this.surface,
      this.volume,
      textureFlowWeight,
      maxArrows
    );
  }
  /**
   * Builds diagnostic stems visualizing the inferred inner growth origins (`место начала роста`)
   * emerging outward to the sculpted hair volume.
   */
  buildGrowthZoneGuides(rootDepth = 0.88, maxStems = 1600) {
    if (!this.volume) {
      return new THREE10.BufferGeometry();
    }
    return this.volume.buildGrowthZonePreviewGeometry(rootDepth, maxStems);
  }
  /**
   * Builds @uni15g-style colored Macro-Lock mesh + full-length spine preview geometries
   * for inspecting Stage 3b Geodesic Lock Decomposition (`Пряди -> Длина -> Детали`).
   */
  buildMacroLocksPreview() {
    if (!this.volume) {
      return {
        coloredLocksMeshGeometry: new THREE10.BufferGeometry(),
        lockSpinesLineGeometry: new THREE10.BufferGeometry()
      };
    }
    return this.volume.buildMacroLocksPreviewGeometry();
  }
  /**
   * Builds color-coded 5-zone semantic mesh geometry for Wizard Step 2 (`Разметка объёмов`)
   * and interactive 3D brush painting.
   */
  buildSemanticZonesPreview() {
    if (!this.volume) {
      return new THREE10.BufferGeometry();
    }
    return this.volume.buildSemanticZonesPreviewGeometry();
  }
  /**
   * Builds live chroma-keyed bust + despilled remaining hair mesh geometry for Step 01 (`01. Модель`).
   */
  buildKeyedPreviewGeometry() {
    if (!this.volume || !this.volume.buildKeyedPreviewGeometry) {
      return new THREE10.BufferGeometry();
    }
    return this.volume.buildKeyedPreviewGeometry();
  }
  /**
   * Paints source mesh triangles within `radius` around `(x, y, z)` (and optionally X-mirrored
   * across `semantics.noseTip[0]`) into `targetZoneCode` (`0 = exclude/skin`, `1..5 = groupId 0..4`, `-1 = restore auto`).
   * Returns the number of triangles modified.
   */
  paintTrianglesAtSphere(overridesBuffer, x, y, z, hitNormalX, hitNormalY, hitNormalZ, radius, targetZoneCode, mirrorX = true) {
    if (!this.surface || overridesBuffer.length !== this.surface.totalTriangles) {
      return 0;
    }
    const { samples, totalTriangles } = this.surface;
    const r2 = radius * radius;
    const noseX = this.volume ? this.volume.semantics.noseTip[0] : 0;
    const mx = 2 * noseX - x;
    const mnx = -hitNormalX;
    let changed = 0;
    for (let t = 0; t < totalTriangles; t++) {
      const s = samples[t];
      const dx = s.px - x;
      const dy = s.py - y;
      const dz = s.pz - z;
      let hit = dx * dx + dy * dy + dz * dz <= r2 && s.pnx * hitNormalX + s.pny * hitNormalY + s.pnz * hitNormalZ > -0.15;
      if (!hit && mirrorX) {
        const mdx = s.px - mx;
        hit = mdx * mdx + dy * dy + dz * dz <= r2 && s.pnx * mnx + s.pny * hitNormalY + s.pnz * hitNormalZ > -0.15;
      }
      if (hit && overridesBuffer[t] !== targetZoneCode) {
        overridesBuffer[t] = targetZoneCode;
        changed++;
      }
    }
    return changed;
  }
  /**
   * Builds a mannequin shell containing ONLY the non-hair triangles (e.g. face/neck),
   * completely removing the original mesh's hair/beard polygons.
   */
  buildFaceOnlyMannequinGeometry() {
    if (!this.volume) {
      return new THREE10.BufferGeometry();
    }
    return this.volume.buildBaseMannequinGeometry({
      includeHairUnderCap: false
    });
  }
  /**
   * Exports the headless 3D strand curve cloud to a portable `mesh2hair.curves.v3` JSON structure,
   * respecting both `allowedGroups` and the shared `exportTransform` without modifying the scene groom.
   */
  exportCurvesJSON(maxStrands = 1e5, coordinateSpace = "blenderZUpMeters", baseStrandWidth = 0.0165, allowedGroups, exportTransform, facialStrandWidth, tipTaperPower = 0.68, targetImportFrame, physicalFiberDiameterMm) {
    if (!this.strands) {
      throw new Error(
        "Mesh2HairPipeline.exportCurvesJSON() requires at least one pipeline run."
      );
    }
    return serializeStrandCloudToJSON(
      this.strands,
      this.surface,
      maxStrands,
      this.volume,
      coordinateSpace,
      baseStrandWidth,
      allowedGroups,
      exportTransform,
      {
        targetHead: this.targetHead,
        referenceAnchors: this.referenceAnchors,
        targetImportFrame: targetImportFrame ?? this.targetImportFrame,
        sourceMeshFrame: this.getUnfittedSourceMeshFrame(),
        facialStrandWidth,
        physicalFiberDiameterMm,
        tipTaperPower
      }
    );
  }
  /**
   * Exports native Wavefront `.OBJ` polyline hair curves (`v` + `l`) separated by
   * `groom_group_id` and `groom_guide` for direct plugin-free import into Blender, Houdini, or Maya.
   */
  exportBlenderCurvesOBJ(coordinateSpace = "blenderZUpMeters", allowedGroups, exportTransform, targetImportFrame) {
    if (!this.strands) {
      throw new Error(
        "Mesh2HairPipeline.exportBlenderCurvesOBJ() requires at least one pipeline run."
      );
    }
    return serializeStrandCloudToBlenderOBJ(
      this.strands,
      this.volume,
      coordinateSpace,
      this.surface?.name ?? "model",
      allowedGroups,
      exportTransform,
      this.targetHead,
      targetImportFrame ?? this.targetImportFrame,
      this.referenceAnchors,
      this.getUnfittedSourceMeshFrame()
    );
  }
  /**
   * Generates a ready-to-run Blender 3.6 / 4.x+ Python script (`bpy.data.hair_curves`)
   * that stamps UE5 MetaHuman Groom attributes (`groom_root_uv` as FLOAT2, `groom_width` in UE5 cm),
   * enforces `allowedGroups`, documents the baked UE5 Export Transform & metadata-only `surface` reference,
   * and exports a curves-only `.abc` matching Direct `.ABC`.
   */
  exportBlenderMetaHumanScript(jsonFilename, abcFilename, locale = "en", allowedGroups, exportTransform) {
    return buildBlenderMetaHumanPythonScript(
      jsonFilename,
      abcFilename,
      locale,
      allowedGroups,
      exportTransform,
      this.targetHead ? null : this.unfittedExportFrame
    );
  }
  /**
   * Packages matched `<base>-groom-curves.json` (`ue5MetaHumanCentimeters`) + `import_<base>_to_metahuman.py`
   * into ONE `.zip` archive so browsers never block a second automatic file download.
   */
  exportBlenderMetaHumanZipBytes(options = {}) {
    if (!this.strands) {
      throw new Error(
        "Mesh2HairPipeline.exportBlenderMetaHumanZipBytes() requires at least one pipeline run."
      );
    }
    const modelName = options.rawModelName ?? this.surface?.name ?? "model";
    const isUnfitted = options.unfittedLabel ?? this.targetHead === null;
    const filenames = resolveBlenderBundleFilenames(
      modelName,
      options.allowedGroups,
      isUnfitted
    );
    const curvesDoc = this.exportCurvesJSON(
      1e5,
      options.coordinateSpace ?? "ue5MetaHumanCentimeters",
      options.baseStrandWidth ?? 0.0165,
      options.allowedGroups,
      options.exportTransform,
      options.facialStrandWidth,
      options.tipTaperPower ?? 0.68,
      options.targetImportFrame,
      options.physicalFiberDiameterMm
    );
    const jsonText = JSON.stringify(curvesDoc, null, 2);
    const pythonScript = this.exportBlenderMetaHumanScript(
      filenames.jsonFilename,
      filenames.abcFilename,
      options.locale ?? "en",
      options.allowedGroups,
      options.exportTransform
    );
    const zipBytes = buildZipArchive([
      { filename: filenames.jsonFilename, content: jsonText },
      { filename: filenames.pyFilename, content: pythonScript }
    ]);
    return {
      zipBytes,
      filenames,
      curvesDoc,
      pythonScript
    };
  }
  /**
   * Exports a binary Ogawa v1 `.abc` Alembic Groom directly in the browser (zero Blender/Python intermediate step)
   * conforming to Epic Games' Unreal Engine 5 Groom Spec v1.5 and applying the shared `exportTransform`
   * identically across `/Groom/Guides` and `/Groom/RenderStrands`.
   */
  exportGroomAlembic(coordinateSpace = "ue5MetaHumanCentimeters", baseStrandWidth = 0.0165, tipTaperPower = 0.68, allowedGroups, exportTransform, facialStrandWidth, targetImportFrame, physicalFiberDiameterMm) {
    if (!this.strands) {
      throw new Error(
        "Mesh2HairPipeline.exportGroomAlembic() requires at least one pipeline run."
      );
    }
    return serializeStrandCloudToAlembicBlob(this.strands, {
      coordinateSpace,
      volume: this.volume,
      targetHead: this.targetHead,
      referenceAnchors: this.referenceAnchors,
      targetImportFrame: targetImportFrame ?? this.targetImportFrame,
      sourceMeshFrame: this.getUnfittedSourceMeshFrame(),
      sourceName: this.surface?.name ?? "model",
      baseStrandWidth,
      facialStrandWidth,
      physicalFiberDiameterMm,
      tipTaperPower,
      allowedGroups,
      exportTransform
    });
  }
  /**
   * Clusters final exported strands by lock and flow into tapered V-cambered strips,
   * bakes `Color+Alpha`, `Alpha`, `Flow`, and `Depth` PNG atlases, and emits a binary
   * glTF 2.0 `.GLB` (`alphaMode: "MASK"`) preserving 1:1 fitted Target `.GLB` scale.
   */
  exportHairCardsGlbBytes(options) {
    if (!this.strands) {
      throw new Error(
        "Mesh2HairPipeline.exportHairCardsGlbBytes() requires at least one pipeline run."
      );
    }
    const payload = this.buildUnifiedExportPayload(
      options.geoConfig,
      options.allowedGroups,
      options.exportTransform,
      options.targetImportFrame
    );
    if (!payload) {
      throw new Error(
        "Mesh2HairPipeline.exportHairCardsGlbBytes() could not build export payload."
      );
    }
    const modelName = options.rawModelName ?? this.surface?.name ?? "model";
    const result = exportHairCardsGlb(this.strands, payload, {
      sourceName: modelName,
      config: options.hairCardsConfig,
      sourceMeshFrame: this.getUnfittedSourceMeshFrame()
    });
    const isUnfitted = options.unfittedLabel ?? this.targetHead === null;
    const filterObj = options.allowedGroups && !Array.isArray(options.allowedGroups) && typeof options.allowedGroups === "object" ? options.allowedGroups : null;
    const groupTag = filterObj?.preset === "scalpOnly" ? "-scalp-only" : filterObj?.preset === "facialOnly" ? "-facial-only" : filterObj?.preset === "custom" ? "-filtered" : "";
    const modelStem = modelName.replace(/\.(glb|gltf|obj|fbx|abc)$/i, "");
    return {
      ...result,
      filename: resolveHairCardsFilename(`${modelStem}${groupTag}`, isUnfitted)
    };
  }
  disposeMannequin() {
    if (this.mannequinGeometry) {
      this.mannequinGeometry.dispose();
      this.mannequinGeometry = null;
    }
  }
  dispose() {
    this.disposeMannequin();
    this.surface = null;
    this.volume = null;
    this.strands = null;
    this.targetHead = null;
    this.referenceHead = null;
    this.referenceAlignment = null;
    this.referenceAnchors = null;
    this.lastSegKey = "";
    this.lastTraceKey = "";
  }
};

// scripts/qa/_hair_fit_browser.ts
var toB64 = (bytes) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
};
window.__hairResult = null;
try {
  const q = new URLSearchParams(location.search);
  const loader = new GLTFLoader();
  const source = await loader.loadAsync(q.get("source") ?? "/source.glb", "");
  const target = await loader.loadAsync(q.get("target") ?? "/target.glb", "");
  const group = q.get("group") ?? "scalpOnly";
  target.scene.updateMatrixWorld(true);
  const t0 = performance.now();
  const pipeline = new Mesh2HairPipeline();
  pipeline.setSource(source.scene, "source");
  const config = createDefaultPipelineConfig();
  const num = (k) => {
    const v = Number(q.get(k));
    return Number.isFinite(v) && q.get(k) !== null && v > 0 ? v : void 0;
  };
  const sc = num("strandCount"), seg = num("segments");
  if (sc) config.trace.strandCount = sc;
  if (seg) config.trace.segments = seg;
  const out = pipeline.run(config);
  const tRun = performance.now() - t0;
  const targetSurface = pipeline.setTargetHead(target.scene, "target");
  const tTarget = performance.now() - t0;
  const filter = createGroomExportFilter(group === "allHair" ? "allHair" : group === "facialOnly" ? "facialOnly" : "scalpOnly");
  const preview = pipeline.buildPhysicalExportPreviewGeometries(config.geometry, filter, null, "ue5InterchangeXZY");
  if (!preview) throw new Error("No fitted hair geometry");
  const tFit = performance.now() - t0;
  const raw = preview.hairGeometry;
  const geo = new THREE11.BufferGeometry();
  geo.setAttribute("position", raw.getAttribute("position"));
  if (raw.getAttribute("normal")) geo.setAttribute("normal", raw.getAttribute("normal"));
  else geo.computeVertexNormals();
  if (raw.getIndex()) geo.setIndex(raw.getIndex());
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  const fitted = preview.payload.fittedTarget;
  const exporter = new GLTFExporter();
  const glb = await exporter.parseAsync(new THREE11.Mesh(geo, new THREE11.MeshStandardMaterial({ color: 3811874, roughness: 0.62, metalness: 0, side: THREE11.DoubleSide })), { binary: true, animations: [] });
  let cards = null;
  try {
    const cardResult = pipeline.exportHairCardsGlbBytes({ geoConfig: config.geometry, allowedGroups: filter, hairCardsConfig: { targetCardCount: 180, atlasSize: 1024, lengthSegments: 12, crossSegments: 2, alphaCutoff: 0.38, widthScale: 1 }, targetImportFrame: "ue5InterchangeXZY" });
    cards = { bytes: cardResult.glbBytes.byteLength, filename: cardResult.filename, config: cardResult.config, metrics: cardResult.metrics, previewTransform: cardResult.previewTransform, atlases: Object.keys(cardResult.atlases ?? {}), cards: cardResult.cards.length };
    window.__hairCards = toB64(cardResult.glbBytes);
  } catch (e) {
    cards = { error: String(e?.message ?? e), stack: String(e?.stack ?? "") };
  }
  window.__hairResult = {
    ms: Math.round(performance.now() - t0),
    timings: { ...out.timings, runMs: Math.round(tRun), targetMs: Math.round(tTarget), fitMs: Math.round(tFit) },
    strandCount: out.strands.strandCount,
    pointsPerStrand: out.strands.pointsPerStrand,
    groups: preview.payload.exportedGroupIds,
    target: { triangles: targetSurface.triangles.length, scalp: targetSurface.triangles.filter((t) => t.isScalp).length },
    bbox: { min: box.min.toArray(), max: box.max.toArray() },
    hairVertices: geo.attributes.position.count,
    hairTriangles: (geo.index ? geo.index.count : 0) / 3,
    fitted: fitted ? { fittedScalpRootCount: fitted.fittedScalpRootCount, totalScalpRootCount: fitted.totalScalpRootCount, cmToNative: fitted.cmToNative, nativeToCm: fitted.nativeToCm, residuals: fitted.residuals } : null,
    metrics: preview.payload.metrics,
    cards,
    files: { "hair_fitted.glb": toB64(new Uint8Array(glb)) }
  };
} catch (e) {
  window.__hairResult = { error: String(e?.message ?? e), stack: String(e?.stack ?? "") };
}
