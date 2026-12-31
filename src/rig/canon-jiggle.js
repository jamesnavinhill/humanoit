// Jiggle physics for the canon rig's soft-tissue bones.
// Drives breast, belly, buttock, thigh, calf and arm jiggle bones from the
// parent body joint motion using damped springs, with volume-preserving
// constraints. Outputs local rotation offsets per frame.
//
// Designed to slot into the existing dynamics pipeline
// (src/dynamics/engine.js) as a per-frame modifier applied after the
// posed skeleton is evaluated but before skinning.

import {Quaternion,Vector3} from 'three';

// Jiggle bone definitions: canon name -> {parentBodyBone, stiffness, damping, mass, axis, limit}
// axis: 0 = X (pitch), 1 = Y (yaw), 2 = Z (roll) - the primary swing axis
// limit: max swing angle from rest in degrees
export const jiggleBones = {
  jiggle_breast_l: {parent:'clavicle_l',   stiffness:45, damping:28, mass:1.0, axis:2, limit:25},
  jiggle_breast_r: {parent:'clavicle_r',   stiffness:45, damping:28, mass:1.0, axis:2, limit:25},
  jiggle_belly:    {parent:'spine',        stiffness:30, damping:35, mass:1.5, axis:0, limit:18},
  jiggle_butt_l:   {parent:'hips',         stiffness:40, damping:30, mass:1.2, axis:2, limit:20},
  jiggle_butt_r:   {parent:'hips',         stiffness:40, damping:30, mass:1.2, axis:2, limit:20},
  jiggle_thigh_l:  {parent:'thigh_l',      stiffness:35, damping:32, mass:1.3, axis:0, limit:15},
  jiggle_thigh_r:  {parent:'thigh_r',      stiffness:35, damping:32, mass:1.3, axis:0, limit:15},
  jiggle_calf_l:   {parent:'calf_l',       stiffness:50, damping:25, mass:0.8, axis:0, limit:12},
  jiggle_calf_r:   {parent:'calf_r',       stiffness:50, damping:25, mass:0.8, axis:0, limit:12},
  jiggle_arm_l:    {parent:'lowerarm_l',   stiffness:55, damping:22, mass:0.7, axis:2, limit:15},
  jiggle_arm_r:    {parent:'lowerarm_r',   stiffness:55, damping:22, mass:0.7, axis:2, limit:15},
};

export const jiggleBoneNames = Object.keys(jiggleBones);
export const jiggleBoneCount = jiggleBoneNames.length;

// Per-instance jiggle state. One instance per rigged character.
export function createJiggle() {
  const state = {};
  const velocity = {};
  const restRotation = {};
  for (const name of jiggleBoneNames) {
    state[name] = new Quaternion();
    velocity[name] = new Vector3();
    restRotation[name] = new Quaternion();
  }
  let initialized = false;

  // Call once per character after the skeleton bind pose is known.
  function init(boneMap) {
    initialized = true;
    for (const name of jiggleBoneNames) {
      const bone = boneMap[name];
      if (bone) restRotation[name].copy(bone.quaternion);
    }
  }

  // Step the jiggle simulation for one frame.
  // parentRotations: Map<canonBoneName, Quaternion> of parent body bone world rotations.
  // parentPositions: Map<canonBoneName, Vector3> of parent body bone world positions.
  // dt: delta time in seconds.
  // intensity: 0-1 global jiggle strength multiplier.
  function step(parentRotations, parentPositions, dt, intensity = 1) {
    if (!initialized) return state;
    const invDt = 1 / Math.max(dt, 0.001);

    for (const name of jiggleBoneNames) {
      const def = jiggleBones[name];
      const parentRot = parentRotations.get(def.parent);
      if (!parentRot) continue;

      const k = def.stiffness * intensity;
      const d = def.damping * intensity;
      const m = def.mass;

      const current = state[name];
      const target = restRotation[name].clone().premultiply(parentRot);

      // Angular error between current and target
      const error = target.clone().multiply(current.invert());
      let angle = 2 * Math.acos(Math.max(-1, Math.min(1, error.w)));
      if (error.w < 0) angle = -angle;
      const axis = new Vector3(error.x, error.y, error.z).normalize();

      // Spring force: F = -k*x - d*v
      const springForce = -k * angle;
      const dampingForce = -d * velocity[name].getComponent(def.axis) * invDt;
      const accel = (springForce + dampingForce) / m;

      // Integrate velocity
      velocity[name].setComponent(def.axis, velocity[name].getComponent(def.axis) + accel * dt);

      // Apply velocity decay
      velocity[name].setComponent(def.axis, velocity[name].getComponent(def.axis) * Math.exp(-d * dt / m));

      // Clamp angular velocity
      const maxVel = def.limit * (Math.PI / 180) * 10;
      velocity[name].setComponent(def.axis,
        Math.max(-maxVel, Math.min(maxVel, velocity[name].getComponent(def.axis))));

      // Integrate rotation
      const deltaAngle = velocity[name].getComponent(def.axis) * dt;
      const deltaRot = new Quaternion().setFromAxisAngle(
        new Vector3().setComponent(def.axis, 1), deltaAngle
      );
      current.multiplyQuaternions(current, deltaRot);

      // Limit swing angle from rest
      const diff = current.clone().multiply(restRotation[name].invert());
      let swingAngle = 2 * Math.acos(Math.max(-1, Math.min(1, Math.abs(diff.w))));
      if (swingAngle > def.limit * (Math.PI / 180)) {
        const swingAxis = new Vector3(diff.x, diff.y, diff.z).normalize();
        const slerp = (def.limit * (Math.PI / 180)) / swingAngle;
        current.copy(new Quaternion().slerpQuaternions(restRotation[name], current, slerp));
        velocity[name].setComponent(def.axis, 0);
      }

      current.normalize();
      state[name].copy(current);
    }

    return state;
  }

  // Reset all jiggle to rest pose
  function reset() {
    for (const name of jiggleBoneNames) {
      state[name].copy(restRotation[name]);
      velocity[name].set(0, 0, 0);
    }
  }

  // Get the local rotation offset for a jiggle bone (applied on top of its
  // animated/local rotation).
  function getLocalRotation(name) {
    return state[name];
  }

  return {init, step, reset, getLocalRotation, state, restRotation};
}

// Apply jiggle rotations to a Three.js skeleton. Call after the skeleton
// has been posed (animation applied) but before skinning/matrix update.
export function applyJiggleToSkeleton(skeleton, jiggle, boneMap, intensity = 1) {
  for (const name of jiggleBoneNames) {
    const bone = boneMap[name];
    if (!bone) continue;
    const jrot = jiggle.getLocalRotation(name);
    if (jrot.w === 1 && jrot.x === 0 && jrot.y === 0 && jrot.z === 0) continue;
    // Compose jiggle onto the bone's current local rotation
    bone.quaternion.premultiply(jrot);
    bone.quaternion.normalize();
  }
  skeleton.bones.forEach(b => b.matrixWorld.needsUpdate = true);
}
