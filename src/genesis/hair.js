// Shared with gnm-web/site/src/river/hair.js (Genesis 9 engine copy).
// Camera-facing hair ribbons for exported Diffeomorphic dForce strand
// centerlines (HSTR). The ribbon expansion and shading follow Humanoit's
// Hair Studio renderer (MIT, A. Zakharyan): every fiber is a pair of
// screen-space-expanded edges around its centerline with a subpixel coverage
// kernel, root-to-tip taper and view-dependent fiber highlights.
import * as THREE from 'three';

export const N = 48;
const ROW_SIZE = 64;
const COPIES = 3;

export function parseHairStrands(buffer) {
  const view = new DataView(buffer);
  const magic = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  if (magic !== 'HSTR') throw new Error('Not an HSTR hair file');
  const version = view.getUint32(4, true);
  if (version !== 1) throw new Error('Unsupported HSTR version ' + version);
  const count = view.getUint32(8, true);
  const knots = view.getUint32(12, true);
  if (knots !== N) throw new Error('Expected ' + N + ' knots, got ' + knots);
  const points = new Float32Array(buffer, 16, count * knots * 3);
  return { count, knots, points };
}

function makeCenters(count, points) {
  const rows = Math.ceil(count / ROW_SIZE);
  const width = ROW_SIZE * N;
  const data = new Float32Array(width * rows * 4);
  for (let i = 0; i < count; i++) {
    const col = i % ROW_SIZE;
    const row = (i / ROW_SIZE) | 0;
    for (let j = 0; j < N; j++) {
      const src = (i * N + j) * 3;
      const dst = ((row * width) + col * N + j) * 4;
      data[dst] = points[src];
      data[dst + 1] = points[src + 1];
      data[dst + 2] = points[src + 2];
      data[dst + 3] = 1.0;
    }
  }
  const tex = new THREE.DataTexture(data, width, rows, THREE.RGBAFormat, THREE.FloatType);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function makeGeometry(count) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.instanceCount = count * COPIES;
  const indices = new Uint16Array((N - 1) * 6);
  for (let j = 0; j < N - 1; j++) {
    const a = 2 * j;
    indices.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], j * 6);
  }
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  return geometry;
}

export function createHairStrands(parsed, { name = 'Hair', color = 0x2a160c, colorLabel = 'Dark brown' } = {}) {
  const { count, points } = parsed;
  if (!count) throw new Error('Empty hair strand file');
  const centers = makeCenters(count, points);
  const geometry = makeGeometry(count);
  const uniforms = {
    centers: { value: centers },
    tint: { value: new THREE.Color(color) },
    accent: { value: new THREE.Color(color) },
    finish: { value: new THREE.Vector4(0.00072, 0.55, 0.46, 0.16) },
    sun: { value: new THREE.Vector3(0.45, 0.65, 0.61).normalize() },
    power: { value: 1.0 },
    viewportHeight: { value: 900 },
    sway: { value: new THREE.Vector2(0, 1.6) },
    time: { value: 0 },
    trim: { value: new THREE.Vector2(1, 1) },
  };
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    vertexShader: /* glsl */`
      uniform highp sampler2D centers;
      uniform vec4 finish;
      uniform vec3 tint, accent, sun;
      uniform float power, viewportHeight, time;
      uniform vec2 sway, trim;
      varying vec4 fiberColor;
      varying vec2 hair;
      const int STRANDS = ${count};
      const int COPIES = ${COPIES};
      const int ROW = ${ROW_SIZE};
      float hairStrandTaper(float t){ return 1.0 - 0.95 * smoothstep(0.69, 1.0, t); }
      vec3 hairLighting(vec3 tint, vec3 tangentVS, vec3 normalVS, vec3 viewVS, vec3 lightVS,
                        float gloss, float rootDark, float tipLight, float t, float seed,
                        float coherence, float depth, float visibility) {
        float l = clamp(dot(tangentVS, lightVS), -1.0, 1.0);
        float v = clamp(dot(tangentVS, viewVS), -1.0, 1.0);
        float cosL = sqrt(max(0.0, 1.0 - l * l));
        float cosV = sqrt(max(0.0, 1.0 - v * v));
        float azimuth = clamp((dot(viewVS, lightVS) - v * l) / max(0.14, cosL * cosV), -1.0, 1.0);
        float front = 0.5 + 0.5 * azimuth;
        float facing = clamp(0.52 + 0.56 * dot(normalVS, lightVS), 0.07, 1.0);
        float nv = dot(normalVS, viewVS);
        float outer = smoothstep(-0.29, 0.62, nv);
        float root = 1.0 - min(0.88, 1.33 * rootDark) * (1.0 - smoothstep(0.0, 0.22, t));
        float lengthGain = (1.0 + 2.5 * tipLight * t) * mix(1.0, mix(0.23, 0.35, outer), smoothstep(0.32, 0.73, t));
        vec3 dye = max(tint, vec3(0.0));
        vec3 color = dye * root * lengthGain * (1.0 + 0.07 * (seed - 0.5));
        float pale = smoothstep(0.02, 0.55, dot(dye, vec3(0.2126, 0.7152, 0.0722)));
        float light = mix(0.55, 1.0, visibility) * mix(0.90, 1.0, depth);
        float local = 0.16 + 0.25 * visibility + 0.11 * outer;
        float incident = cosL * light * 1.18 * facing;
        vec3 bounce = color * sqrt(dye) * (0.065 + 0.18 * (1.0 - visibility)) * (0.68 + 0.32 * cosL);
        vec3 body = color * (local + incident) + bounce;
        float h = 0.5 * (v + l);
        float width = 0.245 - 0.095 * gloss + 0.16 * (1.0 - coherence);
        float r = (h - 0.042) / width;
        float trt = (h + 0.109) / (width + 0.095);
        float tt = h / (width + 0.072);
        float sheen = gloss * light * cosL * (0.64 + 0.36 * coherence) * (0.23 + 0.77 * facing);
        float neutralScale = mix(0.14, 1.0, pale);
        vec3 reflection = 0.231 * exp2(-r * r) * vec3(1.0, 0.988, 0.966) * neutralScale;
        vec3 internal = 0.285 * exp2(-trt * trt) * sqrt(color);
        float forward = (1.0 - front) * (1.0 - front);
        float escape = mix(0.11, 0.54, visibility) * (1.0 - 0.68 * abs(nv));
        vec3 transmission = color * (0.26 + 0.72 * exp2(-tt * tt)) * forward * escape * cosL * (0.68 + 0.45 * pale);
        body *= 1.0 - 0.29 * forward;
        float sky = dot(tangentVS, normalize(viewVS + vec3(0.32, 0.58, 0.30)));
        vec3 softbox = vec3(0.216, 0.231, 0.248) * exp2(-20.0 * sky * sky) * mix(0.16, 1.0, pale);
        return 0.86 * (body + transmission + (reflection + internal) * (0.22 + 0.78 * front) * sheen +
            softbox * gloss * light * (0.22 + 0.78 * outer) * (0.4 + 0.6 * front));
      }      void main() {
        int j = gl_VertexID / 2;
        bool right = (gl_VertexID % 2) == 0;
        int base = gl_InstanceID % STRANDS;
        int copy = gl_InstanceID / STRANDS;
        int gcol = base % ROW;
        int jc = int(floor(clamp(trim.x, 0.05, 1.0) * ${N - 1}.0 + 0.5));
        int jj = min(j, jc);
        ivec2 at = ivec2(gcol * ${N} + jj, base / ROW);
        vec4 center = texelFetch(centers, at, 0);
        float t = float(jj) / ${N - 1}.0;
        vec3 position = center.xyz;
        // Light strand sway: tips move, roots stay pinned to the scalp.
        float swPhase = float(base) * 0.173 + center.y * 5.0;
        float swW = time * sway.y;
        position.x += sin(swW + swPhase) * sway.x * t * t;
        position.z += cos(swW * 0.83 + swPhase * 1.37) * sway.x * 0.65 * t * t;
        vec3 prev = texelFetch(centers, ivec2(gcol * ${N} + max(jj - 1, 0), base / ROW), 0).xyz;
        vec3 next = texelFetch(centers, ivec2(gcol * ${N} + min(jj + 1, ${N - 1}), base / ROW), 0).xyz;
        vec3 axis = next - prev;
        // Three offset followers per guide strand, like the authored companion
        // fibers in a groom, add fine density without changing the silhouette.
        float c = float(copy) - 0.5 * float(COPIES - 1);
        float rnd = fract(sin(float(base) * 12.9898 + float(copy) * 78.233) * 43758.5453);
        vec3 jitter = vec3(c * 0.82, (rnd - 0.5) * 0.7, (c * -0.6 + (rnd - 0.5) * 0.5)) * 0.00105;
        position += jitter * (0.35 + 0.65 * t);
        float shade = (copy == 0 ? 1.0 : 0.88) * (0.82 + 0.18 * rnd);
        float side = right ? -1.0 : 1.0;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 T = normalize(mat3(modelViewMatrix) * (axis + vec3(1.e-8)));
        vec3 V = normalize(-mv.xyz);
        vec3 lateral = normalize(cross(T, V) + vec3(1.e-8));
        float width = finish.x * trim.y * mix(0.62, 1.0, smoothstep(0.0, 0.16, t));
        // Root stays full, tips taper softly; beyond a trimmed end, collapse.
        width *= (1.0 - 0.58 * smoothstep(0.60, 1.0, t));
        float jf = float(j) / ${N - 1}.0;
        float cutLen = clamp(trim.x, 0.05, 1.0);
        float cutSoft = smoothstep(cutLen - 0.045, cutLen, jf);
        width *= (1.0 - 0.72 * cutSoft);
        if (j > jc) width = 0.0;
        float px = 0.5 * viewportHeight * projectionMatrix[1][1] / max(0.001, -mv.z);
        float radius = width * px;
        float edge = sign(side) * (radius + 0.72);
        mv.xyz += lateral * (edge / px);
        vec3 F = normalize(mat3(modelViewMatrix) * vec3(position.x, max(0.0, position.y - 1.61), position.z - 0.01) + vec3(1.e-8));
        hair = vec2(edge, radius);
        gl_Position = projectionMatrix * mv;
        vec3 l = normalize(mat3(viewMatrix) * sun);
        // Reflection / transmission / internal-reflection hair lighting
        // ported verbatim from Humanoit Hair Studio (MIT, optics.js hairLighting).
        float facingView = dot(F, V);
        float visibility = mix(0.34, 1.0, smoothstep(-0.45, 0.3, facingView));
        visibility *= mix(smoothstep(-0.08, 0.2, facingView), 1.0, smoothstep(0.15, 0.42, t));
        float seed = fract(rnd * 7.31 + c * 0.37);
        vec3 col = hairLighting(tint, T, F, V, l, finish.y, finish.z, finish.w, t, seed, 0.86, 1.0, visibility);
        fiberColor = vec4(col * shade * power, mix(visibility, 1.0, smoothstep(0.53, 0.84, t)));
      }
    `,
    fragmentShader: /* glsl */`
      varying vec4 fiberColor;
      varying vec2 hair;
      void main() {
        float r = hair.y;
        float coverage = clamp(min(2.0 * r, r + 0.72 - abs(hair.x)) / 1.44, 0.0, 1.0);
        if (coverage <= 0.004) discard;
        gl_FragColor = vec4(fiberColor.rgb, coverage * fiberColor.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.userData.strandCount = count * COPIES;
  mesh.userData.guideStrands = count;
  mesh.userData.activeFibers = count * COPIES;
  mesh.userData.isStrandHair = true;
  // Distance LOD: draw fewer companion copies per guide when the hair covers
  // few pixels (full-body views), all copies for bust/face close-ups.
  mesh.setDetail = (copies) => {
    const n = Math.max(1, Math.min(COPIES, Math.round(copies) || 1));
    geometry.instanceCount = count * n;
    mesh.userData.activeFibers = count * n;
  };
  mesh.userData.colorLabel = colorLabel;
  mesh.setTint = (hex) => {
    uniforms.tint.value.set(hex);
    uniforms.accent.value.set(hex);
  };
  mesh.setViewportHeight = (h) => { uniforms.viewportHeight.value = h; };
  mesh.setSway = (amplitude) => { uniforms.sway.value.x = Math.max(0, Number(amplitude) || 0); };
  mesh.setTime = (t) => { uniforms.time.value = t; };
  mesh.setTrim = (length, thickness) => {
    uniforms.trim.value.set(Math.max(0.08, Math.min(1, Number(length) || 1)), Math.max(0.3, Math.min(2.5, Number(thickness) || 1)));
  };
  // Rebuild the guide centers texture from the exported centerlines plus a
  // per-guide model-space delta (used for head-morph follow). The texture
  // layout matches makeCenters: one guide = N contiguous RGBA texels.
  mesh.applyGuideDeltas = (deltas) => {
    const data = centers.image.data;
    const width = centers.image.width;
    if (!deltas || deltas.length < count * 3) return;
    for (let i = 0; i < count; i++) {
      const col = i % ROW_SIZE;
      const row = (i / ROW_SIZE) | 0;
      const dst = (row * width + col * N) * 4;
      const src = i * N * 3;
      const dx = deltas[i * 3], dy = deltas[i * 3 + 1], dz = deltas[i * 3 + 2];
      for (let j = 0; j < N; j++) {
        const d = dst + j * 4;
        const s = src + j * 3;
        data[d] = points[s] + dx;
        data[d + 1] = points[s + 1] + dy;
        data[d + 2] = points[s + 2] + dz;
      }
    }
    centers.needsUpdate = true;
  };
  mesh.guideCount = count;
  mesh.knots = N;
  mesh.basePoints = points;
  mesh.disposeStrands = () => {
    geometry.dispose();
    material.dispose();
    centers.dispose();
  };
  return mesh;
}

export async function loadHairStrands(url, options) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Hair asset HTTP ' + response.status + ': ' + url);
  const buffer = await response.arrayBuffer();
  return createHairStrands(parseHairStrands(buffer), options);
}
