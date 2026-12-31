// The Canon rig: one skeleton combining face, body, hands, feet and jiggle
// into a single hierarchy. Face bones are first-class controllers that drive
// both bone transforms and the Humanoit 263-channel expression system.
// Wires to code-driven motion controls and physics. Drops into Humanoit with
// thin adapters for Mixamo / Godot / UE5 / Humanoit bone maps.
//
// Usage:
//   import {createCanonRig} from './canon.js';
//   const rig = createCanonRig({profile:'humanoit', jiggle:true});
//   rig.controls.set('head', {euler:[0, 15, 0]});   // degrees
//   rig.controls.set('jaw', {euler:[25, 0, 0]});    // opens jaw, sets jawOpen channel
//   rig.controls.set('eye_l', {euler:[0, -10, 0]}); // look left, sets lookX channel
//   rig.jiggle.step(parentRots, parentPos, dt, intensity);
//   rig.apply(); // updates Three.js skeleton matrices
//
// Face integration:
//   rig.face.applyBoneChannels(boneName)  // sets expression channels from bone
//   rig.face.applyChannels(raw, channelMap) // applies channels to raw[263]
//   rig.face.channelMap                   // built from face db when loaded
//   rig.face.loadFaceDB(db)               // attach a loaded face database

import * as T from 'three';
import {canonBones, canonBoneCount, canonBoneNames, canonBoneParents, canonBoneIndex, CANON_ROOT, canonGroups} from './canon-bones.js';
import {adapters, canonToExternal, externalToCanon, adapterCoverage, unmappedBones} from './canon-adapters.js';
import {createJiggle, jiggleBones, applyJiggleToSkeleton} from './canon-jiggle.js';
import {faceBoneToChannels, applyFaceChannels, applyViseme, buildChannelMap, channelsToFaceBone, signedChannels, setAffect, smoothExpression} from './canon-face.js';

const rad = Math.PI / 180;

// ------------------------------------------------------------
// Canon rig builder
// ------------------------------------------------------------

export function createCanonRig({
  profile = 'humanoit',
  jiggle = true,
  restPose = null, // optional {name:{position:[x,y,z], quaternion:[x,y,z,w], scale:[x,y,z]}}
  faceDB = null,   // optional loaded face database {raw:[263], ...}
} = {}) {
  const bones = [];
  const boneMap = {};
  const root = new T.Bone();
  root.name = CANON_ROOT;

  // Build hierarchy from canon bone definitions
  for (let i = 0; i < canonBoneCount; i++) {
    const def = canonBones[i];
    const bone = new T.Bone();
    bone.name = def.name;
    // Default local position from the bone definition (T-pose bind pose)
    if (def.position) bone.position.fromArray(def.position);
    bones.push(bone);
    boneMap[def.name] = bone;
  }

  // Wire parent links
  for (let i = 0; i < canonBoneCount; i++) {
    const def = canonBones[i];
    const bone = bones[i];
    if (def.parent < 0) {
      root.add(bone);
    } else {
      bones[def.parent].add(bone);
    }
  }

  // Apply rest pose if provided
  if (restPose) {
    for (const [name, pose] of Object.entries(restPose)) {
      const bone = boneMap[name];
      if (!bone) continue;
      if (pose.position) bone.position.fromArray(pose.position);
      if (pose.quaternion) bone.quaternion.fromArray(pose.quaternion);
      if (pose.scale) bone.scale.fromArray(pose.scale);
    }
  }

  root.updateMatrixWorld(true);
  const skeleton = new T.Skeleton(bones);
  const bind = bones.map(b => ({
    position: b.position.clone(),
    quaternion: b.quaternion.clone(),
    scale: b.scale.clone(),
  }));

  // Jiggle subsystem
  let jiggleSystem = null;
  if (jiggle) {
    jiggleSystem = createJiggle();
    jiggleSystem.init(boneMap);
  }

  // ------------------------------------------------------------
  // Face integration
  // ------------------------------------------------------------
  // channelMap: {channelName: index} built from faceDB.raw when available.
  // raw: working copy of the 263-channel expression array.
  let channelMap = {};
  let raw = null;
  let prevRaw = null; // persistent previous buffer for exponential smoothing
  if (faceDB) {
    channelMap = buildChannelMap(faceDB);
    raw = new Float32Array(263);
    prevRaw = new Float32Array(263);
    if (faceDB.raw) raw.set(faceDB.raw);
  }

  // Affect state - current emotion preset and intensity (additive layer on top
  // of manual expression channels and viseme targets).
  let affectEmotion = null;
  let affectIntensity = 0;

  // Talk timeline state (viseme/lipsync pipeline).
  // Build with face.buildTalkTimeline([{t, phoneme}, ...]) and it is
  // automatically applied by rig.apply() before face channels are evaluated.
  let talkTimeline = [];
  let talkIndex = 0;
  let talkStartTime = 0;
  let life = null;

  const face = {
    // Attach a loaded face database (from head/archive.js readHead / readEpic).
    // After calling this, face bone moves feed expression channels and
    // applyChannels can drive the face mesh vertex deformation.
    loadFaceDB(db) {
      channelMap = buildChannelMap(db);
      raw = new Float32Array(263);
      if (faceDB.raw) raw.set(faceDB.raw);
      return this;
    },
    // Set expression channel(s) directly by name (0-1, or -1..1 for signed).
    setChannel(name, value) {
      if (!raw) return this;
      const idx = channelMap[name];
      if (idx === undefined) return this;
      if (signedChannels.includes(name)) {
        raw[idx] = clamp((value + 1) / 2, 0, 1);
      } else {
        raw[idx] = clamp01(value);
      }
      return this;
    },
    // Get a channel's current value.
    getChannel(name) {
      if (!raw) return null;
      const idx = channelMap[name];
      if (idx === undefined) return null;
      return raw[idx];
    },
    // Apply face bone expression channels from a bone's current local rotation.
    // Call after rig.controls.set('jaw', ...) etc.
    applyBoneChannels(boneName) {
      if (!raw) return this;
      const bone = boneMap[boneName];
      if (!bone) return this;
      const e = new T.Euler().setFromQuaternion(bone.quaternion, 'ZYX');
      const channels = faceBoneToChannels(boneName, [e.x / rad, e.y / rad, e.z / rad]);
      applyFaceChannels(raw, channels, channelMap);
      return this;
    },
    // Apply all face bones' channels from their current transforms.
    applyAllBoneChannels() {
      for (const name of canonGroups.face) {
        this.applyBoneChannels(name);
      }
      return this;
    },
    // Apply the current raw expression array to a face mesh via a face rig
    // pose function (from head/rig.js createRig). Returns the deformed vertex
    // array. Pose signature: pose(native, delta, raw, out, calibrated, anatomy).
    applyToFace(pose, native, delta = null, calibrated = null, anatomy = null, out = null) {
      if (!raw) return out ?? native;
      return pose(native, delta, raw, out, calibrated, anatomy);
    },
    // Read the current face bone transforms from expression channel values.
    channelsToBone() {
      return channelsToFaceBone(raw, channelMap);
    },
    // Reset expression channels to neutral and stop any talk timeline.
    reset() {
      if (raw) raw.fill(0);
      talkTimeline = [];
      talkIndex = 0;
      talkStartTime = 0;
      return this;
    },
    // Build a viseme talk timeline from grapheme-to-viseme events.
    // events: [{t: seconds, phoneme: string}, ...] sorted by t.
    buildTalkTimeline(events) {
      talkTimeline = buildTalkTimeline(events);
      talkIndex = 0;
      talkStartTime = time;
      return this;
    },
    // Advance the talk timeline by dt seconds and apply viseme channels to raw.
    // Call once per frame before applyBoneChannels so visemes compose with manual
    // expression channels. Returns {activePhoneme, completed}.
    stepTalkTimeline(dt) {
      if (talkTimeline.length === 0 || talkIndex >= talkTimeline.length) {
        return {activePhoneme: null, completed: true};
      }
      const now = time - talkStartTime;
      // Advance through timeline entries whose time has passed.
      while (talkIndex < talkTimeline.length - 1 && talkTimeline[talkIndex + 1].t <= now) {
        talkIndex++;
      }
      const entry = talkTimeline[talkIndex];
      if (entry) {
        applyViseme(raw, entry.channels, channelMap, 0.15);
      }
      const completed = talkIndex >= talkTimeline.length - 1 && now >= talkTimeline[talkTimeline.length - 1].t;
      return {activePhoneme: entry?.t ?? null, completed};
    },
    channelMap,
    raw,
    get channels() { return raw; },
    get talk() { return {active: talkIndex < talkTimeline.length, index: talkIndex, total: talkTimeline.length}; },
    // Legacy autonomous face life was retired: the deterministic alive layer
    // (src/kernel/standards/alive.js -> canon-alive-mhr.js) is the only face
    // life path. Kept as a null field so older callers do not crash.
    life: null,
    // Public API: set an emotion preset additively on raw[263].
    setAffect(emotion, intensity = 1) {
      affectEmotion = emotion;
      affectIntensity = Math.max(0, Math.min(1, intensity));
      return this;
    },
  };

  // ------------------------------------------------------------
  // Code-driven motion controls
  // ------------------------------------------------------------
  const controls = {
    set(name, {position, euler, quaternion} = {}) {
      const bone = boneMap[name];
      if (!bone) throw new Error('Unknown canon bone: ' + name);
      if (position) bone.position.fromArray(position);
      if (euler) bone.quaternion.setFromEuler(new T.Euler(euler[0] * rad, euler[1] * rad, euler[2] * rad, 'ZYX'));
      if (quaternion) bone.quaternion.fromArray(quaternion);
      bone.quaternion.normalize();
      // Face bones: propagate to expression channels
      if (canonGroups.face.includes(name)) face.applyBoneChannels(name);
      return this;
    },
    setMany(poseMap) {
      for (const [name, transform] of Object.entries(poseMap)) this.set(name, transform);
      return this;
    },
    get(name) {
      const bone = boneMap[name];
      if (!bone) return null;
      const e = new T.Euler().setFromQuaternion(bone.quaternion, 'ZYX');
      return {name, position: bone.position.toArray(), euler: [e.x / rad, e.y / rad, e.z / rad], quaternion: bone.quaternion.toArray()};
    },
    reset() {
      for (let i = 0; i < canonBoneCount; i++) {
        const bone = bones[i];
        bone.position.copy(bind[i].position);
        bone.quaternion.copy(bind[i].quaternion);
        bone.scale.copy(bind[i].scale);
      }
      if (jiggleSystem) jiggleSystem.reset();
      face.reset();
      return this;
    },
    snapshot() {
      const out = {};
      for (let i = 0; i < canonBoneCount; i++) {
        const b = bones[i];
        const e = new T.Euler().setFromQuaternion(b.quaternion, 'ZYX');
        out[b.name] = {position: b.position.toArray(), euler: [e.x / rad, e.y / rad, e.z / rad], quaternion: b.quaternion.toArray()};
      }
      out.face = face.raw ? Array.from(face.raw) : null;
      return out;
    },
    applySnapshot(snap) {
      for (const [name, transform] of Object.entries(snap)) {
        if (name === 'face' && Array.isArray(transform)) {
          face.raw.set(transform);
          continue;
        }
        this.set(name, transform);
      }
      return this;
    },
    boneMap,
    bones,
    root,
  };

  // ------------------------------------------------------------
  // Animation application
  // ------------------------------------------------------------
  let lastTime = 0;
  let time = 0;

  function apply({dt = 0, jiggleIntensity = 1} = {}) {
    // Step viseme/lipsync talk timeline - writes jaw/ lip channels into raw[263]
    // before face bone channels are evaluated, so visemes compose with manual
    // expression channels and recorded speech.
    if (face.talk && face.talk.active && face.stepTalkTimeline) {
      face.stepTalkTimeline(dt);
    }

    // Optional face database: when absent the rig is body/hands only and all
    // face channel steps below are skipped (no null-face crash).
    if (raw) {
      // Affect/emotion preset layer - additive channel weights over the 263
      // channel db, layered on top of viseme targets and manual expression
      // channels. Applied before smoothing.
      if (affectEmotion && affectIntensity > 0) {
        setAffect(raw, affectEmotion, affectIntensity, channelMap);
      }

      // Exponential smoothing on the raw expression buffer (τ = 30 ms).
      // Called after talk timeline and affect so all channels are smoothed
      // together before the poser evaluates the face mesh.
      if (dt > 0) {
        raw = smoothExpression(raw, dt, prevRaw);
        prevRaw.set(raw);
      }

      // Apply all face bone channels before the skeleton update
      face.applyAllBoneChannels();
    }

    // Update world matrices
    root.updateMatrixWorld(true);

    // Step jiggle physics if enabled
    if (jiggle && dt > 0) {
      const parentRots = new Map();
      const parentPos = new Map();
      for (const def of Object.values(jiggleBones)) {
        const parentBone = boneMap[def.parent];
        if (parentBone) {
          parentRots.set(def.parent, parentBone.quaternion);
          parentPos.set(def.parent, parentBone.position);
        }
      }
      jiggleSystem.step(parentRots, parentPos, dt, jiggleIntensity);
      applyJiggleToSkeleton(skeleton, jiggleSystem, boneMap, jiggleIntensity);
      // Refresh world matrices after jiggle modifies bone rotations
      root.updateMatrixWorld(true);
    }

    skeleton.bones.forEach(b => b.matrixWorld.needsUpdate = true);
    lastTime += dt;
    time = lastTime;
    return {skeleton, root, bones, boneMap, time, face: {raw, channelMap}};
  }

  // ------------------------------------------------------------
  // Adapter / retargeting helpers
  // ------------------------------------------------------------
  function retargetFromExternal(adapterId, options = {}) {
    const {resolveExternal, time = 0} = options;
    const adapter = adapters[adapterId];
    if (!adapter) throw new Error('Unknown adapter: ' + adapterId);
    const poseMap = {};
    for (const [canon, external] of Object.entries(adapter)) {
      const bone = boneMap[canon];
      if (!bone) continue;
      const resolver = resolveExternal;
      if (resolver) {
        const t = resolver(external, time);
        if (t) poseMap[canon] = t;
      }
    }
    controls.applySnapshot(poseMap);
    return controls;
  }

  function validateAdapter(adapterId) {
    return adapterCoverage(adapterId);
  }

  const rig = {
    // Three.js objects
    skeleton,
    root,
    bones,
    boneMap,
    bind,
    // Sub-systems
    controls,
    face,
    jiggle: jiggleSystem,
    // Read-only current animation time (seconds)
    get time(){ return time; },
    // Lifecycle
    apply,
    reset: () => controls.reset(),
    // Adapters
    retargetFromExternal,
    validateAdapter,
    adapters,
    canonToExternal,
    externalToCanon,
    // Stats
    stats: {
      joints: canonBoneCount,
      mesh: 'legacy skeleton-only shim — Canon v2 over MHR is canon-mhr.js',
      body: canonGroups.body.length,
      hands: canonGroups.hands.length,
      face: canonGroups.face.length,
      jiggle: canonGroups.jiggle.length,
    },
  };
  return rig;
}

// ------------------------------------------------------------
// Convenience: build a canon rig from an existing Three.js SkinnedMesh
// (e.g. a loaded GLB) by matching bone names via an adapter.
// ------------------------------------------------------------
export function attachCanonToMesh(mesh, adapterId = 'humanoit', options = {}) {
  const adapter = adapters[adapterId];
  if (!adapter) throw new Error('Unknown adapter: ' + adapterId);

  const boneMap = {};
  const inverseAdapter = {};
  for (const [canon, external] of Object.entries(adapter)) inverseAdapter[external] = canon;

  mesh.traverse(obj => {
    if (obj.isBone) {
      const canon = inverseAdapter[obj.name];
      if (canon) boneMap[canon] = obj;
    }
  });

  const missing = Object.keys(adapter).filter(canon => !boneMap[canon]);
  if (missing.length) {
    console.warn('[Canon rig] Unmapped bones for adapter "' + adapterId + '":', missing);
  }

  const skeleton = mesh.skeleton;
  let channelMap = {};
  let raw = null;
  const face = {
    loadFaceDB(db) {
      channelMap = buildChannelMap(db);
      raw = new Float32Array(263);
      if (db.raw) raw.set(db.raw);
      return this;
    },
    setChannel(name, value) {
      if (!raw) return this;
      const idx = channelMap[name];
      if (idx === undefined) return this;
      if (signedChannels.includes(name)) raw[idx] = clamp((value + 1) / 2, 0, 1);
      else raw[idx] = clamp01(value);
      return this;
    },
    getChannel(name) {
      if (!raw) return null;
      const idx = channelMap[name];
      if (idx === undefined) return null;
      return raw[idx];
    },
    reset() {
      if (raw) raw.fill(0);
      return this;
    },
    channelMap,
    raw,
    get channels() { return raw; },
  };

  const radLocal = Math.PI / 180;
  const rig = {
    skeleton,
    boneMap,
    bones: skeleton.bones,
    root: mesh,
    face,
    jiggle: null,
    adapterId,
    controls: {
      set(name, {position, euler, quaternion} = {}) {
        const bone = boneMap[name];
        if (!bone) throw new Error('Unknown canon bone: ' + name);
        if (position) bone.position.fromArray(position);
        if (euler) bone.quaternion.setFromEuler(new T.Euler(euler[0] * radLocal, euler[1] * radLocal, euler[2] * radLocal, 'ZYX'));
        if (quaternion) bone.quaternion.fromArray(quaternion);
        bone.quaternion.normalize();
        if (canonGroups.face.includes(name)) {
          const e = new T.Euler().setFromQuaternion(bone.quaternion, 'ZYX');
          const channels = faceBoneToChannels(name, [e.x / radLocal, e.y / radLocal, e.z / radLocal]);
          applyFaceChannels(raw, channels, channelMap);
        }
        return this;
      },
      setMany(poseMap) {
        for (const [name, t] of Object.entries(poseMap)) this.set(name, t);
        return this;
      },
      snapshot() {
        const out = {};
        for (const [name, bone] of Object.entries(boneMap)) {
          const e = new T.Euler().setFromQuaternion(bone.quaternion, 'ZYX');
          out[name] = {position: bone.position.toArray(), euler: [e.x / radLocal, e.y / radLocal, e.z / radLocal], quaternion: bone.quaternion.toArray()};
        }
        if (raw) out.face = Array.from(raw);
        return out;
      },
      boneMap,
    },
    apply() {
      mesh.updateMatrixWorld(true);
      return {skeleton, bones: skeleton.bones, boneMap, face: {raw, channelMap}};
    },
    stats: {joints: skeleton.bones.length},
  };
  return rig;
}

export {canonBoneNames, canonBoneCount, CANON_ROOT, canonGroups, adapters, canonToExternal, externalToCanon, adapterCoverage, unmappedBones, faceBoneToChannels, applyFaceChannels, buildChannelMap, channelsToFaceBone, signedChannels};

function clamp(v, a = 0, b = 1) {
  return Math.max(a, Math.min(b, v));
}
function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}
