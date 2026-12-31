// Canon rig frame recorder: records every animation frame as a screenshot
// plus the full rig state (all bone transforms, jiggle state, physics
// output) for frame-by-frame visual inspection.
//
// Usage:
//   import {createFrameRecorder} from './canon-record.js';
//   const recorder = createFrameRecorder({renderer, scene, camera, outputDir});
//   recorder.begin(sessionName);
//   recorder.frame(rig, time);  // call each frame
//   recorder.end(); // produces a reviewable index of all frames

import * as T from 'three';

export function createFrameRecorder({
  renderer,
  scene,
  camera,
  outputDir = 'canon-frames',
  maxFrames = 10000,
  jpegQuality = 0.92,
} = {}) {
  let session = null;
  let frameIndex = 0;
  let recording = false;
  const frames = [];
  const canvas = renderer.domElement;

  // Create a hidden offscreen canvas for capture if the main canvas isn't
  // suitable (e.g. it's being presented). We reuse the renderer canvas.
  function capture() {
    if (!canvas) return null;
    try {
      const dataURL = canvas.toDataURL('image/jpeg', jpegQuality);
      return dataURL;
    } catch (e) {
      console.warn('[Canon recorder] Canvas capture failed:', e.message);
      return null;
    }
  }

  // Serialize the full rig state for this frame
  function snapshotRig(rig) {
    const snap = {
      time: rig.controls ? rig.controls.snapshot ? null : 0 : 0,
      bones: {},
      jiggle: null,
    };
    if (rig.controls && rig.controls.snapshot) {
      snap.bones = rig.controls.snapshot();
    }
    if (rig.jiggle && rig.jiggle.state) {
      snap.jiggle = {};
      for (const name of Object.keys(rig.jiggle.state)) {
        const q = rig.jiggle.state[name];
        snap.jiggle[name] = [q.x, q.y, q.z, q.w];
      }
    }
    return snap;
  }

  function begin(name) {
    session = {
      name,
      startedAt: Date.now(),
      frames: [],
      settings: {outputDir, maxFrames, jpegQuality},
    };
    frameIndex = 0;
    recording = true;
    frames.length = 0;
    console.log('[Canon recorder] Session started:', name);
  }

  function frame(rig, time = 0) {
    if (!recording) return;
    if (frameIndex >= maxFrames) {
      console.warn('[Canon recorder] Max frames reached:', maxFrames);
      return;
    }

    const image = capture();
    const state = snapshotRig(rig);
    const entry = {
      index: frameIndex,
      time,
      image,
      state,
      timestamp: Date.now(),
    };
    frames.push(entry);
    session.frames.push(entry);
    frameIndex++;

    if (frameIndex % 60 === 0) {
      console.log('[Canon recorder] Recorded', frameIndex, 'frames');
    }
  }

  function end() {
    recording = false;
    const report = {
      session,
      frameCount: frames.length,
      durationMs: session ? Date.now() - session.startedAt : 0,
      frames: frames.map(f => ({index: f.index, time: f.time, timestamp: f.timestamp})),
    };
    console.log('[Canon recorder] Session ended:', report.frameCount, 'frames in', report.durationMs, 'ms');
    return report;
  }

  function getFrame(index) {
    return frames[index] ?? null;
  }

  function getReport() {
    return {
      session,
      frameCount: frames.length,
      durationMs: session ? Date.now() - session.startedAt : 0,
      isRecording: recording,
    };
  }

  // Export all frames as a JSON blob (without image data) for review
  function exportManifest() {
    return JSON.stringify({
      session,
      frameCount: frames.length,
      frames: frames.map(f => ({index: f.index, time: f.time, timestamp: f.timestamp, state: f.state})),
    }, null, 2);
  }

  return {begin, frame, end, getFrame, getReport, exportManifest, isRecording: () => recording};
}
