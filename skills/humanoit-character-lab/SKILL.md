---
name: humanoit-character-lab
description: Drive the Character Lab (arena) and the Character Kernel operations to build, shape, pose, animate, speak and export a character. Use for Character Lab / arena work, kernel operations, delivery exports (GLB/VRM/OTIO/Spark), speech utterances and photo-fit records. For garment work use humanoit-clothing; for likeness fitting use humanoit-fitting.
---

# Character Lab operations

Every capability is one typed operation in `src/kernel/operations/` (zod input/output, `readOnly`/`destructive` annotations). The arena UI, the MCP tools (`humanoit_character_*`), the automation bridge and headless jobs call the same registry - never bypass it with ad-hoc DOM or file edits.

## Inspect first

1. `document.inspect` / `document.hash` - canonical document, providers, counts, SHA-256.
2. `providers.list` - which providers implement which capabilities.
3. `character.morphs.resolve` - flat morph weights for a document (GNM variant, proportions, expression, visemes, alive at a time).
4. `rig.humanoid.map` - validate the VRM humanoid map before export.

## Act (all `character.*` commands take the current document)

- `character.shape.set` - body proportions (GNM dials), semantic face shape, raw morphs, height. `reset` clears.
- `character.expression.set` - preset, intensity, ARKit 52, VRM presets, tongue, visemes, gaze.
- `character.pose.set` - pose preset, finger/toe curl.
- `character.alive.set` - seed + layers (breath, blink, sway, saccade, microExpression, lookAt, idle, speech) with weights/settings. `character.alive.frame` samples deterministically.
- `character.speech.viseme.track` / `.sample` - preview grapheme track (labelled preview-only).
- `rig.humanoid.apply` - persist the 55-bone VRM humanoid map from skeleton bone names.
- `character.look.set` - studio look preset/settings.
- `character.fit.record` - record a GMR photo-fit (253 identity + 383 expression vectors); identity[0:170] becomes morph weights, the rest is reported baked-only.
- Remote fit (hosted `cpuai/GNM-Studio` MCP, provider `gnm-studio`): `node scripts/workers/gnm-studio-fit.mjs --image <portrait> --out <dir> [--preset fast|balanced|official] [--refine] [--record fit.json]` - runs the hosted fit, converts `gnm_params.npz` to kernel shape, and records a `human.fit/1` record. The MCP tools (`GNM_Studio__run_single_image`, `run_multi_image`, `run_video`) are also available directly in OpenCode (`gnm-studio`) and VS Code (`.vscode/mcp.json`); local files need the `upload-files-to-gradio` tool first. Skill: `cpuai-GNM-Studio`.

## Speak (real)

1. `scripts/workers/speech-worker.mjs --text ... --voices af_sarah,am_adam` - local Kokoro-ONNX TTS + OpenFaceFX alignment, writes `human.utterance/1` assets (private proof root).
2. `character.speech.utterance.build` - package an aligned track. `character.speech.utterance.sample` - viseme weights at a time.
3. In the arena, `window.arena.talkUtterance(asset)` plays a real utterance (visemes + expression); `startTalk` is the preview heuristic.

## Deliver

- `character.delivery.report` - glTF inspection vs. budget (loss/budget/provenance).
- `character.delivery.vrm` - inject `VRMC_vrm` (55-bone humanoid + preset expression binds).
- `character.delivery.otio` - OTIO timeline from clips + utterances.
- `character.delivery.spark` - Spark manifest (30 fps LINEAR in-place; root-motion clips excluded with a loss note).
- GLB size: use `figure.exportRiggedGlb({optimize: true})` (prune zero targets + sparse morph accessors; 255.2 -> 100.7 MiB on the 1k GNM Head) and `{optimize: true, bake: {weights}, imageQuality: 0.85}` for the under-budget baked variant (18.3 MiB).
- USD/FBX/BVH: `scripts/workers/blender-deliver.py` (Blender headless; USD with UsdSkel + MaterialX, FBX baked, BVH per action).

## Verify

- `node scripts/qa/arena.mjs --preset base_female_1k_gnm --alt-preset base_female_1k_gnmbody` - 41 checks + plates.
- `node scripts/qa/delivery-roundtrip.mjs` - optimizer/VRM round-trip.
- `node scripts/qa/agent-run.mjs` - recorded end-to-end run on a fresh character.
- `npm run test:kernel`, `npm run test:public`, `npm run build`, `npm run packages:audit -- --source-only`, `npm run licenses:check`.

## Rules

- Restricted assets (DAZ/G9, MetaHuman/Momentum, Mixamo, NC/unclear weights) never enter git, web builds or installers; proof plates use the open Liminara/GNM fixtures only.
- Capture plates are evidence: a green test alone does not pass a gate.
- One primary per layer; no hand-rolled solvers - integrate upstream behind the kernel seams.
