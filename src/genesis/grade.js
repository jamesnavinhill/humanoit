// Shared with gnm-web/site/src/river/grade.js (Genesis 9 engine copy).
// Runtime albedo grading for the creator's PBR materials. Skins, garments
// and eyes keep their authored maps; these patches grade the sampled albedo
// in linear space without touching the 4K textures.
import * as THREE from 'three';

const LUM = 'vec3(0.2126, 0.7152, 0.0722)';

const SKIN_GLSL = `
  {
    vec3 gc = max(diffuseColor.rgb, vec3(0.0));
    float gl = dot(gc, ${LUM});
    gc = mix(vec3(gl), gc, uGrade.z);
    float gp = max(uGrade.x, 0.0);
    float gn = max(-uGrade.x, 0.0);
    gc = pow(gc, vec3(1.0 + gp * 0.9)) * exp2(-gn * 0.9);
    gc *= vec3(1.0 + uGrade.y, 1.0 + uGrade.y * 0.25, 1.0 - uGrade.y);
    diffuseColor.rgb = max(gc, vec3(0.0));
  }
`;

const DYE_GLSL = `
  if (uDye.a > 0.001) {
    vec3 dc = max(diffuseColor.rgb, vec3(0.0));
    float dl = dot(dc, ${LUM});
    vec3 dyed = uDye.rgb * (0.20 + 1.85 * dl);
    diffuseColor.rgb = mix(dc, dyed, clamp(uDye.a, 0.0, 1.0));
  }
`;

const TINT_GLSL = `
  {
    diffuseColor.rgb = uTint.rgb;
  }
`;

const WHITEN_GLSL = `
  {
    float wl = dot(max(diffuseColor.rgb, vec3(0.0)), ${LUM});
    vec3 wh = vec3(clamp(wl + 0.10, 0.0, 1.0)) * vec3(1.0, 0.985, 0.95);
    diffuseColor.rgb = mix(diffuseColor.rgb, wh, clamp(uFeature.x, 0.0, 1.0));
  }
`;

const EYE_COMMON = `
  uniform vec4 uEye;
  uniform vec4 uEyeMap;
  uniform vec2 uEyePupil;
  vec3 toYiq(vec3 c) { return vec3(dot(c, vec3(0.299, 0.587, 0.114)), dot(c, vec3(0.596, -0.274, -0.322)), dot(c, vec3(0.211, -0.523, 0.312))); }
  vec3 toRgb(vec3 y) { return vec3(dot(y, vec3(1.0, 0.956, 0.621)), dot(y, vec3(1.0, -0.272, -0.647)), dot(y, vec3(1.0, -1.106, 1.703))); }
`;

const EYE_GLSL = `
  #ifdef USE_MAP
  {
    vec3 ec = max(diffuseColor.rgb, vec3(0.0));
    float emx = max(max(ec.r, ec.g), ec.b);
    float emn = min(min(ec.r, ec.g), ec.b);
    float esat = (emx - emn) / max(emx, 1e-4);
    float irisMask = smoothstep(0.10, 0.32, esat);
    if (abs(uEye.x) > 0.0005 && uEye.y > 0.0001) {
      // Hue rotation restricted to saturated iris pixels (the sclera stays white).
      vec3 yiq = toYiq(ec);
      float ang = uEye.x * 6.2831853;
      float ca = cos(ang), sa = sin(ang);
      yiq.yz = mat2(ca, sa, -sa, ca) * yiq.yz;
      vec3 rot = toRgb(yiq);
      ec = mix(ec, rot, irisMask * clamp(uEye.y, 0.0, 1.0));
    }
    if (uEyePupil.y > 1.001) {
      float r = min(length(vMapUv - uEyeMap.xy), length(vMapUv - uEyeMap.zw));
      float edge = uEyePupil.x * uEyePupil.y;
      float dark = 1.0 - smoothstep(edge * 0.84, edge, r);
      dark *= smoothstep(uEyePupil.x * 0.70, uEyePupil.x * 0.95, r);
      ec = mix(ec, vec3(0.006, 0.004, 0.004), dark * smoothstep(1.001, 1.08, uEyePupil.y));
    }
    diffuseColor.rgb = max(ec, vec3(0.0));
  }
  #endif
`;

const controllers = new Set();

export function installGrade(material, kind) {
  if (!material || material.userData.__riverGrade) return material.userData.__riverGrade;
  const uniforms = {
    uGrade: { value: new THREE.Vector4(0, 0, 1, 0) },     // tone, warmth, saturation
    uDye: { value: new THREE.Vector4(1, 1, 1, 0) },       // rgb, strength
    uEye: { value: new THREE.Vector4(0, 1, 0, 0) },       // hue turns, amount, spare
    uEyeMap: { value: new THREE.Vector4(0.249, 0.252, 0.748, 0.250) },
    uEyePupil: { value: new THREE.Vector2(0.046, 1) },    // base radius, dilation
    uTint: { value: new THREE.Vector3(1, 1, 1) },         // flat albedo tint (lashes)
    uFeature: { value: new THREE.Vector4(0, 0, 0, 0) },    // feature amounts (teeth whiten)
  };
  let common = '';
  let body = '';
  if (kind === 'skin') { common = 'uniform vec4 uGrade;'; body = SKIN_GLSL; }
  else if (kind === 'dye') { common = 'uniform vec4 uDye;'; body = DYE_GLSL; }
  else if (kind === 'eye') { common = EYE_COMMON; body = EYE_GLSL; }
  else if (kind === 'tint') { common = 'uniform vec3 uTint;'; body = TINT_GLSL; }
  else if (kind === 'whiten') { common = 'uniform vec4 uFeature;'; body = WHITEN_GLSL; }
  else return null;
  const previousCompile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    if (previousCompile && previousCompile !== THREE.Material.prototype.onBeforeCompile) previousCompile(shader, renderer);
    for (const [key, uniform] of Object.entries(uniforms)) shader.uniforms[key] = uniform;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + common)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + body);
  };
  const prevKey = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|river-grade|' + kind;
  material.needsUpdate = true;
  const controller = { kind, material, uniforms };
  material.userData.__riverGrade = controller;
  controllers.add(controller);
  return controller;
}

export function gradeOf(material) {
  return material?.userData?.__riverGrade || null;
}

export function resetGradeMaterials() {
  for (const c of controllers) c.material.userData.__riverGrade = null;
  controllers.clear();
}

// Estimate the two pupil centres and pupil radius (UV space, image top-left
// origin matching GLTFLoader's flipY=false UVs) from an iris map image.

// Estimate the iris/pupil centre of a single-eye map (GNM eye tiles hold one
// eye each, so the two-halves heuristic in measureEyeMap does not apply).
export function measureSingleEyeMap(image) {
  try {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d', {willReadFrequently:true});
    ctx.drawImage(image, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data;
    let sx = 0, sy = 0, n = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const r = data[i], g2 = data[i + 1], b = data[i + 2];
        const mx = Math.max(r, g2, b), mn = Math.min(r, g2, b);
        const sat = (mx - mn) / Math.max(mx, 1);
        const lum = (r + g2 + b) / 3;
        if (sat > 0.28 && b > r && lum < 175) { sx += x; sy += y; n++; }
      }
    }
    if (n < 60) return null;
    return {center: [(sx / n + 0.5) / size, (sy / n + 0.5) / size], radius: 0.055};
  } catch { return null; }
}

export function measureEyeMap(image) {
  try {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data;
    const halves = [[0, size / 2], [size / 2, size]];
    const out = [0.249, 0.252, 0.748, 0.250];
    let radius = 0.046;
    let found = 0;
    halves.forEach(([x0, x1], index) => {
      let sx = 0, sy = 0, n = 0;
      for (let y = 0; y < size; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * size + x) * 4;
          const lum = (data[i] + data[i + 1] + data[i + 2]) / 3;
          if (lum < 36) { sx += x; sy += y; n++; }
        }
      }
      if (n > 40) {
        found++;
        out[index * 2] = (sx / n + 0.5) / size;
        out[index * 2 + 1] = (sy / n + 0.5) / size;
        radius = Math.max(0.02, Math.min(0.09, Math.sqrt(n / Math.PI) / size));
      }
    });
    return { centers: out, radius, found };
  } catch { return { centers: [0.249, 0.252, 0.748, 0.250], radius: 0.046, found: 0 }; }
}