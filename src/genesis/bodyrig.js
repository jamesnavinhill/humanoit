// Shared with gnm-web/site/src/river/bodyrig.js (Genesis 9 engine copy).
// Official DAZ Genesis 9 body-morph skeleton rig for the web runtime.
//
// Evaluates the official body-morph + scale-controller DSF formula graph
// (body-lab/scripts/export_body_rig.py -> out/g9_body_rig.json) and applies:
//   - center_point deltas as the rest skeleton aligned with the shape-key mesh
//   - translation deltas (root hip) as figure placement / ground contact
//   - scale/general deltas on the figure root and bones as DSON node scales
//   - inverse bind matrices from the unscaled rest-aligned skeleton so the
//     official mesh shape keys deform through the scaled skeleton exactly as
//     in DAZ Studio (fixed bind, bone scales applied around rest joints)
//   - ground contact solved over body + footwear rest samples with the floor
//     plane at y = 0
// The exported 'end' (bone tail) terms are provenance only: the official G9
// body-morph graph has zero orientation channels, so rest quaternions and
// rotations are unchanged by the formulas. Post-mixer animation correction
// applies the baked clip deltas on top of the current rest transform.
import * as THREE from 'three';

const _matA = new THREE.Matrix4();
const _offset = new THREE.Vector3();
const _dOffset = new THREE.Vector3();
const _parentInvQuat = new THREE.Quaternion();
const _localDelta = new THREE.Vector3();
const _tmp = new THREE.Vector3();
const _v = new THREE.Vector3();
const _scaleOne = new THREE.Vector3(1, 1, 1);
const _scaleTmp = new THREE.Vector3();
const _posePos = new THREE.Vector3();
const _poseScale = new THREE.Vector3();
const _poseQuat = new THREE.Quaternion();

function compileTerms(terms, varIndex) {
  if (!terms) return null;
  const out = [];
  for (const name of Object.keys(terms)) {
    const idx = varIndex.get(name);
    if (idx === undefined) continue;
    const coef = Number(terms[name]);
    if (Number.isFinite(coef) && Math.abs(coef) > 1e-12) out.push(idx, coef);
  }
  return out.length ? out : null;
}

function evalTerms(terms, vars) {
  if (!terms) return 0;
  let sum = 0;
  for (let i = 0; i < terms.length; i += 2) sum += vars[terms[i]] * terms[i + 1];
  return sum;
}

export function createBodyRig(model, data, characterName = null) {
  if (!data || !data.nodes) throw new Error('Invalid G9 body rig data');
  const character = (data.characters && characterName && data.characters[characterName]) || null;
  const characterNodes = character?.nodes || {};
  const characterOffsets = character?.offsets || {};

  // Capture the base skeleton in model-local space with the model transform reset.
  model.position.set(0, 0, 0);
  model.quaternion.identity();
  model.scale.set(1, 1, 1);
  model.updateMatrixWorld(true);
  const modelToLocal = new THREE.Matrix4().copy(_matA.copy(model.matrixWorld).invert());

  const morphKeys = (data.morphOrder || []).slice();
  const varNames = morphKeys.slice();
  const varIndex = new Map(morphKeys.map((key, i) => [key, i]));
  const baseOffset = morphKeys.map((key) => Number(characterOffsets[key]) || 0);
  const controllers = [];
  for (const spec of data.controllers || []) {
    const idx = varNames.length;
    varNames.push('@' + spec.id);
    varIndex.set('@' + spec.id, idx);
    controllers.push({
      id: spec.id,
      index: idx,
      min: Number(spec.min) || 0,
      max: Number.isFinite(Number(spec.max)) ? Number(spec.max) : 2,
      terms: compileTerms(spec.terms, varIndex),
    });
  }
  const varCount = varNames.length;
  const inheritsScale = new Set(data.inheritsScale || []);
  const figureScaleTerms = compileTerms(data.nodes[data.figureRoot]?.scale, varIndex);
  const figureCharScale = Number(characterNodes[data.figureRoot]?.scale) || 0;
  const rootBoneName = data.rootBone || 'hip';

  const bones = [];
  const byName = new Map();
  model.traverse((node) => {
    if (!node.isBone) return;
    const name = node.name;
    if (byName.has(name)) return;
    const localWorld = new THREE.Matrix4().multiplyMatrices(modelToLocal, node.matrixWorld);
    const baseWorldPos = new THREE.Vector3();
    const baseWorldQuat = new THREE.Quaternion();
    localWorld.decompose(baseWorldPos, baseWorldQuat, _scaleTmp);
    const parentNode = node.parent;
    const parentBone = parentNode && parentNode.isBone ? byName.get(parentNode.name) || null : null;
    let parentWorldPos = new THREE.Vector3();
    let parentWorldQuat = new THREE.Quaternion();
    if (!parentBone && parentNode) {
      const pWorld = new THREE.Matrix4().multiplyMatrices(modelToLocal, parentNode.matrixWorld);
      pWorld.decompose(parentWorldPos, parentWorldQuat, _scaleTmp);
    }
    const spec = data.nodes[name] || {};
    node.matrixAutoUpdate = false;
    const charSpec = characterNodes[name] || {};
    const charCenter = ['x', 'y', 'z'].map((axis) => Number(charSpec.center?.[axis]) || 0);
    const charTranslation = ['x', 'y', 'z'].map((axis) => Number(charSpec.translation?.[axis]) || 0);
    const charScale = Number(charSpec.scale) || 0;
    const entry = {
      name,
      node,
      charCenter,
      charTranslation,
      charScale,
      parent: parentBone,
      index: bones.length,
      baseLocalPos: node.position.clone(),
      baseLocalQuat: node.quaternion.clone(),
      baseWorldPos,
      baseWorldQuat,
      parentWorldPos,
      parentWorldQuat,
      center: ['x', 'y', 'z'].map((axis) => compileTerms(spec.center?.[axis], varIndex)),
      translation: ['x', 'y', 'z'].map((axis) => compileTerms(spec.translation?.[axis], varIndex)),
      scaleTerms: compileTerms(spec.scale, varIndex),
      // Runtime state (updated by update()).
      restLocalPos: node.position.clone(),
      restLocalQuat: node.quaternion.clone(),
      restLocalScale: 1,
      restWorldPos: baseWorldPos.clone(),
      restWorldScale: 1,
      centerDelta: new THREE.Vector3(),
      translationDelta: new THREE.Vector3(),
      scaleDelta: 0,
      gScale: 1,
      currentWorldPos: baseWorldPos.clone(),
      currentWorldScale: 1,
      restAlignedMat: new THREE.Matrix4(),
      restInverse: new THREE.Matrix4(),
    };
    bones.push(entry);
    byName.set(name, entry);
  });
  if (!bones.length) throw new Error('No bones found for G9 body rig');

  // Keep parents before children for the transform recursion.
  const ordered = [];
  const seen = new Set();
  const visit = (entry) => {
    if (seen.has(entry.name)) return;
    if (entry.parent) visit(entry.parent);
    seen.add(entry.name);
    ordered.push(entry);
  };
  for (const entry of bones) visit(entry);

  // Unique skeletons and skinned meshes.
  const skeletons = [];
  const skeletonSeen = new Set();
  const skinnedMeshes = [];
  model.traverse((node) => {
    if (!node.isSkinnedMesh || !node.skeleton) return;
    skinnedMeshes.push(node);
    if (!skeletonSeen.has(node.skeleton)) {
      skeletonSeen.add(node.skeleton);
      skeletons.push(node.skeleton);
    }
  });
  for (const skeleton of skeletons) {
    for (const bone of skeleton.bones) {
      if (!byName.has(bone.name)) throw new Error('Unknown skeleton bone ' + bone.name);
    }
  }

  // Per-skin model-space quantization transform. Quantized GLBs
  // (KHR_mesh_quantization / EXT_meshopt_compression) store normalized vertex
  // data; each skin's inverse bind matrices carry an affine A mapping
  // quantized vertex coordinates back to model space. Original float GLBs
  // produce identity.
  const skeletonQuant = new Map();
  for (const skeleton of skeletons) {
    const A = new THREE.Matrix4();
    for (let i = 0; i < skeleton.bones.length; i++) {
      const entry = byName.get(skeleton.bones[i].name);
      const ibm = skeleton.boneInverses[i];
      if (!entry || !ibm) continue;
      const bind = new THREE.Matrix4().compose(entry.baseWorldPos, entry.baseWorldQuat, _scaleOne);
      A.multiplyMatrices(bind, ibm);
      break;
    }
    const ident = new THREE.Matrix4();
    let dev = 0;
    for (let k = 0; k < 16; k++) dev = Math.max(dev, Math.abs(A.elements[k] - ident.elements[k]));
    skeletonQuant.set(skeleton, { matrix: A, quantized: dev > 1e-4 });
  }
  const _expectedInv = new THREE.Matrix4();

  // Ground-contact samples from the body skin primitives (Genesis9[_N]).
  const samples = [];
  // Ground-contact samples come from the body skin plus closed footwear
  // (Shoes / Boots) so soles rest on the floor plane at y = 0.
  const bodyMeshes = skinnedMeshes.filter((mesh) =>
    /^(Genesis9|Shoes|Boots)($|_)/.test(mesh.name || '') && mesh.morphTargetDictionary && 'Body_Height' in mesh.morphTargetDictionary
  );
  const sampleLimit = 72;
  for (const mesh of bodyMeshes) {
    const geometry = mesh.geometry;
    const posAttr = geometry.attributes.position;
    if (!posAttr) continue;
    // Quantized meshes store normalized vertex data; select near-ground
    // samples in model space and keep the sample base in stored space so
    // applyBoneTransform (restInverse * quantization) resolves it correctly.
    const quant = skeletonQuant.get(mesh.skeleton);
    const qA = quant && quant.quantized ? quant.matrix : null;
    const qV = new THREE.Vector3();
    const modelY = (i) => {
      if (!qA) return posAttr.getY(i);
      qV.fromBufferAttribute(posAttr, i).applyMatrix4(qA);
      return qV.y;
    };
    let minY = Infinity;
    for (let i = 0; i < posAttr.count; i++) {
      const y = modelY(i);
      if (y < minY) minY = y;
    }
    if (minY > 0.35) continue; // near-ground body primitives only
    const left = [];
    const right = [];
    const all = [];
    for (let i = 0; i < posAttr.count; i++) {
      const y = modelY(i);
      if (y > minY + 0.08) continue;
      const item = [y, i];
      const mx = qA ? qV.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(qA).x : posAttr.getX(i);
      if (mx >= 0) left.push(item); else right.push(item);
      all.push(item);
    }
    const pick = new Set();
    const cmp = (a, b) => a[0] - b[0];
    left.sort(cmp); right.sort(cmp); all.sort(cmp);
    for (let i = 0; i < Math.min(sampleLimit, left.length); i++) pick.add(left[i][1]);
    for (let i = 0; i < Math.min(sampleLimit, right.length); i++) pick.add(right[i][1]);
    for (let i = 0; i < Math.min(24, all.length); i++) pick.add(all[i][1]);
    const dict = mesh.morphTargetDictionary || {};
    const relative = geometry.morphTargetsRelative !== false;
    const targetAttrs = {};
    for (const key of morphKeys) {
      const ti = dict[key];
      const attr = ti !== undefined ? geometry.morphAttributes?.position?.[ti] : null;
      if (attr) targetAttrs[key] = attr;
    }
    for (const index of pick) {
      const base = new THREE.Vector3(posAttr.getX(index), posAttr.getY(index), posAttr.getZ(index));
      const deltas = [];
      for (let ki = 0; ki < morphKeys.length; ki++) {
        const attr = targetAttrs[morphKeys[ki]];
        if (!attr) continue;
        let dx = attr.getX(index); let dy = attr.getY(index); let dz = attr.getZ(index);
        if (!relative) { dx -= base.x; dy -= base.y; dz -= base.z; }
        if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 1e-9) deltas.push([ki, dx, dy, dz]);
      }
      samples.push({ mesh, index, base, deltas });
    }
  }

  const vars = new Array(varCount).fill(0);
  const morphValues = new Array(morphKeys.length).fill(0);
  let baseGroundLocalY = null;
  let currentRootScale = 1;
  let currentGroundY = 0;
  let currentLocalMinY = 0;
  const controllerValues = {};
  for (const ctrl of controllers) controllerValues[ctrl.id] = 0;

  function computeChannels(state) {
    // Character body/head DSF offsets (e.g. River Body_Height -0.1) are part
    // of the official base; slider state is an offset on top of them.
    for (let i = 0; i < morphKeys.length; i++) vars[i] = (Number(state[morphKeys[i]]) || 0) + baseOffset[i];
    for (const ctrl of controllers) {
      let value = evalTerms(ctrl.terms, vars);
      if (value < ctrl.min) value = ctrl.min;
      else if (value > ctrl.max) value = ctrl.max;
      vars[ctrl.index] = value;
      controllerValues[ctrl.id] = value;
    }
    for (const b of ordered) {
      b.centerDelta.set(
        evalTerms(b.center[0], vars) + b.charCenter[0],
        evalTerms(b.center[1], vars) + b.charCenter[1],
        evalTerms(b.center[2], vars) + b.charCenter[2],
      );
      b.translationDelta.set(
        evalTerms(b.translation[0], vars) + b.charTranslation[0],
        evalTerms(b.translation[1], vars) + b.charTranslation[1],
        evalTerms(b.translation[2], vars) + b.charTranslation[2],
      );
      b.scaleDelta = evalTerms(b.scaleTerms, vars) + b.charScale;
      b.gScale = 1 + b.scaleDelta;
      if (!(b.gScale > 1e-4)) b.gScale = 1e-4;
    }
    currentRootScale = 1 + evalTerms(figureScaleTerms, vars) + figureCharScale;
    if (!(currentRootScale > 1e-4)) currentRootScale = 1e-4;
  }

  function buildRestTransform(entry) {
    const parent = entry.parent;
    if (!parent) {
      _offset.copy(entry.baseWorldPos).sub(entry.parentWorldPos);
      // Root hip translation is figure placement, not local rest deformation.
      _dOffset.copy(entry.centerDelta);
      entry.restWorldPos.copy(entry.baseWorldPos).add(entry.centerDelta);
    } else {
      _offset.copy(entry.baseWorldPos).sub(parent.baseWorldPos);
      _dOffset.copy(entry.centerDelta).sub(parent.centerDelta).add(entry.translationDelta);
      entry.restWorldPos.copy(parent.restWorldPos).add(_offset).add(_dOffset);
    }
    const parentWorldQuat = parent ? parent.baseWorldQuat : entry.parentWorldQuat;
    _parentInvQuat.copy(parentWorldQuat).invert();
    _localDelta.copy(_dOffset).applyQuaternion(_parentInvQuat);
    entry.restLocalPos.copy(entry.baseLocalPos).add(_localDelta);
    entry.restLocalQuat.copy(entry.baseLocalQuat);
    entry.restAlignedMat.compose(entry.restWorldPos, entry.baseWorldQuat, _scaleOne);
    entry.restInverse.copy(entry.restAlignedMat).invert();

    if (!parent) {
      entry.currentWorldPos.copy(entry.baseWorldPos).add(entry.centerDelta);
      entry.currentWorldScale = entry.gScale;
    } else {
      _tmp.copy(_offset).add(_dOffset).multiplyScalar(parent.currentWorldScale);
      entry.currentWorldPos.copy(parent.currentWorldPos).add(_tmp);
      entry.currentWorldScale = inheritsScale.has(entry.name)
        ? parent.currentWorldScale * entry.gScale
        : parent.currentWorldScale * (entry.gScale / parent.gScale);
    }
    entry.restLocalScale = parent ? entry.currentWorldScale / parent.currentWorldScale : entry.currentWorldScale;
  }

  function evalGroundLocalY() {
    if (!samples.length) return 0;
    for (let i = 0; i < morphKeys.length; i++) morphValues[i] = vars[i];
    let minY = Infinity;
    for (const sample of samples) {
      _v.copy(sample.base);
      for (let d = 0; d < sample.deltas.length; d++) {
        const item = sample.deltas[d];
        const w = morphValues[item[0]];
        if (w) { _v.x += w * item[1]; _v.y += w * item[2]; _v.z += w * item[3]; }
      }
      sample.mesh.applyBoneTransform(sample.index, _v);
      if (_v.y < minY) minY = _v.y;
    }
    return minY;
  }

  function applyRestMatrices() {
    for (const entry of ordered) {
      const node = entry.node;
      _poseScale.setScalar(entry.restLocalScale);
      node.matrix.compose(entry.restLocalPos, entry.restLocalQuat, _poseScale);
      node.matrixWorldNeedsUpdate = true;
    }
  }

  function update(state) {
    computeChannels(state);
    for (const entry of ordered) buildRestTransform(entry);
    for (const skeleton of skeletons) {
      const bonesArr = skeleton.bones;
      const inv = skeleton.boneInverses;
      const q = skeletonQuant.get(skeleton);
      for (let i = 0; i < bonesArr.length; i++) {
        const entry = byName.get(bonesArr[i].name);
        if (!inv[i]) inv[i] = new THREE.Matrix4();
        inv[i].copy(entry.restInverse);
        if (q && q.quantized) inv[i].multiply(q.matrix);
      }
    }
    const rootEntry = byName.get(rootBoneName);
    const rootT = rootEntry ? rootEntry.translationDelta : null;
    // Ground contact is solved in the rest pose (shape-key mesh + scale
    // controllers + footwear) so the lowest sole vertex sits exactly on the
    // floor plane (y = 0) and animation never bobs the model.
    applyRestMatrices();
    model.scale.setScalar(currentRootScale);
    model.position.set(0, 0, 0);
    model.updateMatrixWorld(true);
    const localMinY = evalGroundLocalY();
    if (baseGroundLocalY === null) baseGroundLocalY = localMinY;
    currentLocalMinY = localMinY;
    currentGroundY = -currentRootScale * localMinY;
    model.position.set(
      rootT ? currentRootScale * rootT.x : 0,
      currentGroundY,
      rootT ? currentRootScale * rootT.z : 0,
    );
    model.updateMatrixWorld(true);
    applyPose();
    model.updateMatrixWorld(true);
  }

  // Compose each bone's local matrix from the animation-owned local TRS
  // (.position/.quaternion/.scale, updated by AnimationMixer) on top of the
  // current rest transform.  We deliberately leave the animation properties
  // untouched: PropertyMixer only writes them when values change, so writing
  // them here would accumulate offsets on static tracks.
  function applyPose() {
    for (const entry of ordered) {
      const node = entry.node;
      const s = entry.restLocalScale;
      _posePos.set(
        entry.restLocalPos.x + s * (node.position.x - entry.baseLocalPos.x),
        entry.restLocalPos.y + s * (node.position.y - entry.baseLocalPos.y),
        entry.restLocalPos.z + s * (node.position.z - entry.baseLocalPos.z),
      );
      _poseScale.set(node.scale.x * s, node.scale.y * s, node.scale.z * s);
      _poseQuat.copy(node.quaternion);
      node.matrix.compose(_posePos, _poseQuat, _poseScale);
      node.matrixWorldNeedsUpdate = true;
    }
  }

  function boneInfo(name) {
    const entry = byName.get(name);
    if (!entry) return null;
    let inverseError = null;
    let actualLocal = null;
    for (const skeleton of skeletons) {
      const i = skeleton.bones.findIndex((b) => b.name === name);
      if (i < 0) continue;
      const actual = skeleton.boneInverses[i];
      const q = skeletonQuant.get(skeleton);
      _expectedInv.copy(entry.restInverse);
      if (q && q.quantized) _expectedInv.multiply(q.matrix);
      let err = 0;
      for (let k = 0; k < 16; k++) err = Math.max(err, Math.abs(actual.elements[k] - _expectedInv.elements[k]));
      inverseError = err;
      break;
    }
    return {
      baseLocalPos: entry.baseLocalPos.toArray(),
      baseWorldPos: entry.baseWorldPos.toArray(),
      restLocalPos: entry.restLocalPos.toArray(),
      restLocalScale: entry.restLocalScale,
      restWorldPos: entry.restWorldPos.toArray(),
      currentWorldPos: entry.currentWorldPos.toArray(),
      currentWorldScale: entry.currentWorldScale,
      gScale: entry.gScale,
      inverseError,
    };
  }

  function restError() {
    let maxPos = 0;
    let maxScale = 0;
    let maxInv = 0;
    for (const entry of ordered) {
      maxPos = Math.max(maxPos, entry.restLocalPos.distanceTo(entry.baseLocalPos));
      maxScale = Math.max(maxScale, Math.abs(entry.restLocalScale - 1));
    }
    for (const skeleton of skeletons) {
      const q = skeletonQuant.get(skeleton);
      for (let i = 0; i < skeleton.bones.length; i++) {
        const entry = byName.get(skeleton.bones[i].name);
        const actual = skeleton.boneInverses[i];
        _expectedInv.copy(entry.restInverse);
        if (q && q.quantized) _expectedInv.multiply(q.matrix);
        for (let k = 0; k < 16; k++) maxInv = Math.max(maxInv, Math.abs(actual.elements[k] - _expectedInv.elements[k]));
      }
    }
    return { maxRestPosError: maxPos, maxRestScaleError: maxScale, maxInverseError: maxInv };
  }

  const headEntry = byName.get('head') || byName.get(rootBoneName);
  const baseHeadPos = headEntry ? headEntry.baseWorldPos.toArray() : [0, 1.53, 0];

  function headAnchor() {
    if (!headEntry) return null;
    return {
      pos: [
        model.position.x + model.scale.x * headEntry.currentWorldPos.x,
        model.position.y + model.scale.y * headEntry.currentWorldPos.y,
        model.position.z + model.scale.z * headEntry.currentWorldPos.z,
      ],
      scale: model.scale.x * headEntry.currentWorldScale,
    };
  }

  // Affine transform from a skinned mesh's stored vertex space (normalized
  // when quantized) to model space. Identity for float GLBs.
  function quantizationFor(mesh) {
    const q = mesh && mesh.skeleton ? skeletonQuant.get(mesh.skeleton) : null;
    return q ? { matrix: q.matrix.clone(), quantized: q.quantized } : { matrix: new THREE.Matrix4(), quantized: false };
  }

  return {
    update,
    applyPose,
    boneInfo,
    restError,
    quantizationFor,
    character: characterName,
    characterOffsets: () => ({ ...characterOffsets }),
    headAnchor,
    baseHeadAnchor: () => ({ pos: baseHeadPos.slice(), scale: 1 }),
    rootScale: () => currentRootScale,
    groundY: () => currentGroundY,
    groundInfo: () => ({
      localMinY: currentLocalMinY,
      baseLocalMinY: baseGroundLocalY,
      groundY: currentGroundY,
      rootScale: currentRootScale,
      worldMinY: currentGroundY + currentRootScale * currentLocalMinY,
    }),
    controllerValues: () => ({ ...controllerValues }),
    sampleCount: samples.length,
    boneNames: ordered.map((b) => b.name),
  };
}
