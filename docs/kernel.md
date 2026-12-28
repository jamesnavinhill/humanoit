# Character Kernel — `human.character/1`

The Character Kernel is the portable core of the Humanoit unification buildout (U2). It lives in `src/kernel/` and is pure JavaScript (ES modules + zod 4): **no React, no three.js, no DOM and no legacy engine ids**. At Stage C it moves into Cosmalia as `cosmalia.character/1` with a schema wrapper, a renderer adapter (`StageAdapter`) and slice registration; the document, providers, operations, assets, jobs and standards are unchanged.

- Schema snapshot: [`docs/schema/human.character.v1.schema.json`](schema/human.character.v1.schema.json) (JSON Schema draft 2020-12, generated from the zod schema)
- Tests: `tests/kernel/*.test.mjs` (`npm run test:kernel`, also part of `npm run test:public`)
- Evidence tool: `node scripts/qa/unification-kernel.mjs --check-schema --liminara`
- Legacy adapter (the only module that knows legacy engine ids): `src/legacy/humanoit-project.js`

## Modules

| Module | Path | Content |
| --- | --- | --- |
| document | `src/kernel/document/` | `CharacterDocument` v1 (zod), JSON Schema emission, canonical JSON + SHA-256, versioned document migrations, capability derivation |
| providers | `src/kernel/providers/` | Provider manifest schema, capability registry, active providers (`gltf`, `vrm`, `humanoit-studio`, `gnm-v4`, `humanoit-alive`) and the U1 winner/fallback catalog (15 planned/fallback manifests; 20 providers total) |
| operations | `src/kernel/operations/` | `defineOperation`, typed operation registry, structured `OperationError`, 8 core + 10 character operations (`character.js`) + 8 delivery/speech/fit operations (`delivery.js`: delivery reports, Spark, OTIO, VRM injection, utterance build/sample, look, fit records) |
| assets | `src/kernel/assets/` | `AssetRef` records, content-addressed `ContentStore`, restricted-asset publish gate |
| jobs | `src/kernel/jobs/` | `human.job/1` manifests + content-addressed job keys, LRU job cache, Companion request/reply envelope, `human.loss/1` and `human.budget/1` reports, telemetry names |
| standards | `src/kernel/standards/` | glTF 2.0/GLB reader, VRM 1.0/0.x humanoid + expression vocabulary, ARKit 52, Oculus 15 / VRM 5 visemes, Spark contract validator, delivery profiles, GNM v4 provider data (`gnm.js`, `gnm-body-presets.js`, `gnm-body-face-shape.js`, `gnm-face-shape.js`), Liminara 55-bone VRM humanoid map (`liminara-rig.js`), deterministic alive layers (`alive.js`), preview viseme tracks (`viseme-track.js`), GLB optimizer (`gltf-optimize.js`: prune + sparse morphs), VRM 1.0 exporter (`vrm-export.js`), OTIO (`otio.js`), BVH (`bvh.js`), utterance assets (`utterance.js`), Spark export (`spark-export.js`), GMR photo-fit records (`gmr-fit.js`) |
| runtime | `src/kernel/runtime/` | Pure `StageAdapter` port contract and deterministic `characterParts(document)` tree (the three.js implementation lives outside the kernel) |
| legacy adapter | `src/legacy/` | `.humanoit` v3 project state ↔ `CharacterDocument` dual-run adapter with lossless round-trip |

## CharacterDocument v1

```js
import {createCharacterDocument, parseDocument, documentHash} from './src/kernel/index.js'

const doc = createCharacterDocument({id: 'liminara', name: 'Liminara'})
doc.body.morphs.Body_height = 0.2
const valid = parseDocument(doc)              // zod validation, canonical defaults filled
const hash = await documentHash(valid)         // SHA-256 of canonical JSON
```

Top-level fields (all validated; unknown keys are rejected):

| Field | Meaning |
| --- | --- |
| `schema`, `version`, `id`, `name` | `human.character/1`, `1`, stable id, display name |
| `access` | `public` \| `local-only` \| `restricted` — drives the publish gate |
| `licence` | optional SPDX id/name/url/notes |
| `provenance` | generators (`provider`, `operation`, `version`), source, note |
| `units` | metric, metres, degrees, +Y up, right-handed (glTF/VRM convention) |
| `identity` | provider, base, preset, family, tags, credits |
| `body` | provider, base, morph weights, proportions, measurements (m), height, pose (preset/angles/translations), gaze, optional mesh (asset hash, vertex/triangle counts, morph target names) |
| `expressions` | provider, active expression, preset, weights, gaze, features, optional morph dictionary |
| `rig` | provider, skeleton, joint count, humanoid source (`vrm-1.0`/`vrm-0.x`/…), VRM humanoid map (bone → node name), clips (id, name, source, duration, fps, loop, inPlace, grounded, asset) |
| `grooms` | groom records: id, provider, name, style, zones, physics (rateHz/gravity/stiffness/damping), asset, state |
| `garments` | garment records: id, provider, name, kind, asset, state |
| `look` | provider (`humanoit-studio`), preset, settings |
| `physics` | provider, settings |
| `speech` | provider, aligner, voice, language, utterances (text, audio/track hashes, duration, fps, viseme set), settings |
| `alive` | provider, seed, layers (enabled, weight, settings) |
| `budgets` | triangles, vertices, bones, morphTargets, textures, textureBytes, drawCalls, fileBytes |
| `assets` | content-addressed `AssetRef` list (hash, mediaType, bytes, role, source, licence, access, provenance) |
| `extensions` | namespaced provider state (for example `extensions.legacy.state`) |

### Canonical hashing and JSON Schema

- `canonicalJson(value)` sorts object keys recursively, drops `undefined` keys, maps `-0` to `0` and rejects non-finite numbers.
- `documentHash(doc)` returns the SHA-256 hex digest of `canonicalJson(doc)`. `assetHash(bytes)` returns `sha256:<hex>`.
- Hashing uses the standard Web Crypto API (`crypto.subtle`), available in browsers and Node — the kernel has no `node:` imports.
- `characterJsonSchema({target})` emits draft 2020-12 or draft 7 JSON Schema. Regenerate the committed snapshot with `node scripts/qa/unification-kernel.mjs --write-schema`; the test suite fails when the file is stale.
- `migrateDocument(input)` applies registered `human.character/N → N+1` migrations and validates the result (`registerMigration`). Legacy `.humanoit` projects use the legacy adapter through `document.migrate` and `ctx.legacy`.

## Providers

A provider is a manifest plus optional methods:

```js
import {defineProvider, createProviderRegistry} from './src/kernel/index.js'

const provider = defineProvider({
  id: 'my-provider', name: 'My provider', kind: 'body', version: '1.0',
  source: {project: 'upstream', commit: 'abc1234'},
  licence: 'MIT', access: 'public', runtime: 'browser',
  inputs: ['mesh'], outputs: ['morphs'],
  capabilities: ['body.morphs'],
  lossNotes: ['what changes or is dropped'],
}, {run(input) { /* ... */ }})
```

Manifest fields: `id`, `name`, `kind` (`body`, `face`, `rig`, `hair`, `cloth`, `animation`, `retarget`, `speech`, `look`, `deliver`), `version`, `status` (`active`, `fallback`, `planned`, `deprecated`, `excluded`), `source` (project, commit, url), `licence`, `access` (`public`, `local-only`, `restricted`), `weightsSha256[]`, `runtime` (`browser`, `worker`, `hybrid`, `offline`), `inputs[]`, `outputs[]`, `capabilities[]`, `lossNotes[]`.

`createProviderRegistry()` resolves by id, kind or capability; lists are sorted by status rank (active → fallback → planned → …) then id. `capabilityIndex({implementedOnly})` maps capability names to provider ids. The default registry (`createDefaultProviderRegistry()`) has **20 providers**, 5 implemented:

| Provider | Kind | Status | Licence | Access | Implemented capabilities |
| --- | --- | --- | --- | --- | --- |
| `gltf` | body | active | Apache-2.0 (Khronos glTF 2.0 spec) | public | `import.gltf`, `import.glb`, `body.morphs`, `rig.skin`, `anim.clips`, `deliver.glb` |
| `vrm` | rig | active | MIT (VRM 1.0 + three-vrm types) | public | `import.vrm`, `rig.humanoid.vrm`, `face.expressions.vrm`, `lookat.vrm`, `springbones.vrm`, `deliver.vrm` |
| `humanoit-studio` | look | active | MIT | public | `look.studio`, `look.skin`, `look.eyes`, `look.lashes`, `look.brows`, `look.nails`, `look.lighting`, `look.camera` |
| `gnm-v4` | body | active (U3) | Apache-2.0 + CC-BY-4.0 | public | `body.identity.gnm`, `body.morphs`, `body.proportions`, `face.identity.gnm`, `face.expressions`, `face.gaze`, `face.tongue`, `face.facs`, `face.arkit`, `face.vrm`, `face.photofit` |
| `humanoit-alive` | animation | active (U3) | MIT | public | `alive.breathe`, `alive.blink`, `alive.sway`, `alive.layers`, `alive.deterministic` |
| `anny` | body | fallback | Apache-2.0 | public | `body.morphs`, `rig.humanoid` |
| `mesh-2-hair`, `humanoit-hair-studio` | hair | planned (U4) | MIT | public | groom, brushes, locks, dye, physics, LOD, export |
| `humanoit-clothing-atelier`, `fashioncraft` | cloth | planned / fallback (U4) | MIT | public | pattern, sewing, sim, fit, fabric, accessories, export |
| `make-it-animatable`, `unirig` | rig | planned (U3/U5) | MIT | public | auto-rig humanoid / arbitrary, weights |
| `three-mixer`, `kimodo`, `motionbricks` | animation | planned / fallback (U5) | MIT / Apache-2.0 / NVIDIA (review) | public / local-only | clips, retarget, layers, contacts, generate, Spark |
| `kokoro-onnx`, `sherpa-onnx`, `openfacefx`, `headaudio` | speech | planned / fallback (U5) | MIT / Apache-2.0 | public | TTS, voices, languages, ASR, align, visemes, realtime |
| `usd-delivery` | deliver | planned (U6) | Apache-2.0 / MIT | public | `deliver.usd`, `deliver.usdz`, `deliver.materialx` |

### Generic glTF / VRM import

`gltfProvider.inspect(bytes)` reads the GLB header/chunks (or `.gltf` JSON) and returns asset info, counts, meshes with morph target names (from `mesh.extras.targetNames`, index-based fallback), skins/joint counts, animations with channel counts and durations (from accessor bounds), VRM summary and a `human.loss/1` report.

`await gltfProvider.importDocument(bytes, {name, id, access, licence})` builds a canonical document draft: morph weights zeroed from the discovered target names, asset recorded by content hash, clips mapped to `rig.clips`, budgets filled, and — when a VRM extension is present — the VRM humanoid map (`rig.humanoid`, `humanoidSource`), `identity.provider = 'vrm'` and `expressions.provider = 'vrm'`.

`vrmProvider.inspect(jsonOrBytes)` parses `VRMC_vrm` (VRM 1.0) and `VRM` (VRM 0.x; thumb bones renamed to the VRM 1.0 metacarpal/proximal names) into one 55-bone vocabulary, lists preset/custom expressions and visemes, look-at and spring-bone flags, the VRM meta/licence block, and missing required bones.

### GNM v4 provider (U3)

`gnmProvider` (`gnm-v4`) resolves GNM v4 morph weights across the two Liminara GNM variants. Table data lives in `src/kernel/standards/gnm*.js` (also re-exported by the legacy `src/glb/` modules, one source) and the legacy engine delegates body proportion weights to it.

| Variant | Targets | Contents |
| --- | --- | --- |
| `gnm-body` | 783 | 48 `Body_*` morphs (+ `BodyX_*` / `BodyH_*` cross and higher-order terms), 352 `GNM_Identity_*` (skel 61, body 100, face 100, teeth 80, hand 8, eyes 3), 383-dim PCA expression space (left/right eye region 100+100, lower face 150, tongue 31 + `tongue_mean`, pupils 1), 11 PCA expression presets |
| `gnm-head` | 390 | 48 `Body_*`, 170 `GNM_Identity_head` identity morphs, 3 eye, 80 teeth, 63 FACS + 5 tongue morphs, 21 PCA expression targets (`GNM_HEAD_PCA`: 5 left-eye + 5 right-eye + 5 lower-face region PCs, `GNM_tongue_mean` + 4 tongue PCs, `GNM_pupils_000`), 11 FACS presets |

Provider methods: `variant(morphNames)` (autodetect from a GLB's target names; head identity `GNM_Identity_head_*` / `GNM_eyes_closed_l` is checked first so the GNM Head fixture's `GNM_*_region_*` PCA targets never read as gnm-body, then body identity `GNM_Identity_skel_|body_|hand_` and region names select gnm-body), `dictionary(variant)` (includes `pcaExpression` = the 21 `GNM_HEAD_PCA` names on gnm-head and `baselineMorphs` = `GNM_BODY_BASELINE_MORPHS` on gnm-body), `presetWeights(variant, preset, intensity)`, `resolveMorphs(document, {variant, morphNames, aliveTime})` (body proportions -> `gnmBodyMorphWeights`; face shape -> `gnmFaceShapeWeights`; expressions -> `resolveGnmExpression`; ARKit 52 and VRM presets map to the 63 GNM FACS controls on `gnm-head`; Oculus 15 visemes map directly on `gnm-head` and blend the 11 PCA presets on `gnm-body` as a documented loss), `isKnownMorph(variant, name)`, `canonicalPreset(variant, name)`.

GNM Body fixtures are inverse-baked relative to the GNM v4 widget defaults (`extras.gnmBodyDefaultsBaked = 1`, `gnm-web/site/src/gnm-defaults.js`): `resolveMorphs` adds `GNM_BODY_BASELINE_MORPHS` (99 weights: 42 body identity PCs expanded to the 352-dim identity basis + 16 expression PCs) on `gnm-body` only, so zero user edits show the clean Liminara-fitted GNM Body and shape/expression edits compose on top (with a 1-weight edit the total is 100). GNM Head rests at zero: `GNM_HEAD_DEFAULTS_MORPHS` (20 weights) is exported as a named preset only (applying it made the eyes bulge on the fitted fixture). The GNM Body fixture's hand is warped by the identity fit (fused/web hand, no nail beds), so the primary visual variant is `gnm-head` (Liminara body with authored hands/nails/feet + GNM head); Liminara's nail meshes never fit the GNM Body hand and stay hidden on `gnm-body` even with Details on (eye moisture still shows).

`resolveGnmExpression` composes preset + intensity + ARKit + VRM preset + GNM features + tongue + gaze + alive blink. `gnmBlinkWeights` drives eyelids. On `gnm-body` the 63 FACS controls collapse to the PCA expression basis (preview approximation; `gnm-head` carries the exact 63 + 5 controls). `liminaraHumanoidFor(jointNames)` returns the validated 55-bone VRM 1.0 humanoid map for the Liminara rig (hips `hip_03`, spine `abdomenLower_037`, head `head_091`, jaw `lowerJaw_093`, full finger chains through the middle joints that drive the weighted distal bones).

`aliveFrame(document, time)` is deterministic (seeded, no clock): breathing (spine/chest scale/rotation), blinks (morph weights), sway (yaw/pitch/roll); `normalizeAliveLayers` clamps layer records and `ALIVE_DEFAULT_LAYERS` holds defaults. `textToVisemeTrack(text, options)` and `sampleVisemeTrack(track, time)` are an explicit **preview** heuristic (grapheme-to-viseme, 15 Oculus visemes, no audio); real TTS + forced alignment arrives in U5.

## Operations

```js
const op = defineOperation({
  id: 'document.inspect', description: '…', capability: 'document',
  kind: 'query', readOnly: true,                     // queries must be readOnly
  input: z.strictObject({document: z.unknown()}),
  output: z.strictObject({/* … */}),
  async handler(input, ctx) { return {/* … */} },
})
```

`createOperationRegistry({telemetry})` validates input and output with the operation's zod schemas, wraps handler failures in `OperationError` (`operation_not_found`, `invalid_input`, `invalid_output`, `adapter_missing`, `forbidden`, `internal`), and emits `character.operation` telemetry. Read-only operations cannot be destructive or undoable. `describe(id)` returns JSON Schemas and MCP-style annotations (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`).

Core operations:

| Operation | Kind | Input | Purpose |
| --- | --- | --- | --- |
| `document.validate` | query | `{document}` | schema validation without throwing, returns issue paths |
| `document.inspect` | query | `{document}` | summary (providers, counts, capabilities) + canonical SHA-256 |
| `document.hash` | query | `{document}` | canonical JSON SHA-256 |
| `document.create` | command | `{id, name, access?}` | canonical blank document |
| `document.migrate` | command | `{input}` | versioned document migration, or legacy project through `ctx.legacy` |
| `providers.list` | query | `{kind?, capability?, status?}` | registered provider manifests |
| `providers.describe` | query | `{id}` | manifest + implemented flag |
| `character.capabilities` | query | `{document}` | document capabilities + offered/available provider index |

Character operations (`src/kernel/operations/character.js`):

| Operation | Kind | Input | Purpose |
| --- | --- | --- | --- |
| `character.morphs.resolve` | query | `{document, variant?, morphNames?, aliveTime?}` | Resolve GLB morph weights for the document through the GNM/alive providers (returns `{variant, weights, count, alive}`) |
| `character.shape.set` | command | `{document, proportions?, faceShape?, morphs?, replaceProportions?, replaceMorphs?}` | Set body proportions / face shape dials / raw GNM morphs |
| `character.expression.set` | command | `{document, preset?, intensity?, arkit?, vrm?, features?, tongue?, gaze?, reset?}` | Set expression preset, ARKit 52, VRM preset, GNM features, tongue, gaze |
| `character.pose.set` | command | `{document, fingers?, toes?, handVolume?, ...}` | Hand/foot pose controls |
| `character.alive.set` | command | `{document, seed?, layers?}` | Configure deterministic alive layers |
| `character.alive.frame` | command | `{document, time}` | Sample breathing/blink/sway at `time` |
| `character.speech.viseme.track` | query | `{text, options?}` | Build a preview viseme track (Oculus 15) |
| `character.speech.viseme.sample` | query | `{track, time}` | Blend viseme weights at `time` |
| `rig.humanoid.map` | query | `{jointNames}` | Validate/produce the 55-bone VRM humanoid map for a rig |
| `rig.humanoid.apply` | command | `{document, bones?}` | Write the humanoid map + source onto `document.rig` |

### MCP / automation exposure

Six read-only kernel operations are registered as automation commands (and therefore MCP tools through `toolCatalog()`) in `src/automation/kernel-protocol.js`. They require only `inspect` access and project the active editor state with the legacy adapter:

| Automation / MCP tool | Operation |
| --- | --- |
| `humanoit_character_inspect` | `document.inspect` |
| `humanoit_character_providers` | `providers.list` |
| `humanoit_character_capabilities` | `character.capabilities` |
| `humanoit_character_morphs` | `character.morphs.resolve` (injects the active document and figure morph names) |
| `humanoit_character_rig_humanoid` | `rig.humanoid.map` (injects live joint names when available) |
| `humanoit_character_alive` | `character.alive.frame` (injects the active document and optional time) |

`src/automation/kernel.js` runs them through the operation registry with the default provider registry and the legacy adapter; `src/automation/editor.js` routes `handler: 'kernel'` commands to it.

## Assets, provenance and the restricted-asset gate

- `AssetRefSchema`: `hash` (`sha256:<64hex>`), `mediaType`, `bytes`, optional `role`, `source` (uri/label/provider), `licence`, `access`, `provenance`.
- `ContentStore`: in-memory content-addressed store (`put(bytes, meta)`, `get`, `has`, `list`, `delete`, `verify`); identical bytes dedupe by hash and returned buffers are copies.
- `isRestrictedLabel` / `isPublicAsset` / `assertPublishable` / `publishableAssets`: public outputs may only carry `access: 'public'` assets whose source labels do not name restricted sources (Genesis 9/G9, DAZ, MetaHuman, Momentum, Mixamo, CC-BY-NC, non-commercial, AI4Animation, PrivateAssets, Epic add-ons, Bridge/Daz). `assertPublishable` throws `RestrictedAssetError` with the offending hashes. `local-only` and `restricted` both fail the public gate.

## Jobs, loss/budget reports and telemetry

- `createJobManifest({provider, operation, params, inputs, access})` → `human.job/1` with `key = sha256(canonicalJson({provider, operation, params, sorted input hashes}))`, status `queued`.
- `createJobCache({limit})`: LRU cache keyed by job key.
- `toCompanionJobRequest(manifest)` → `{api: 1, id, key, provider, operation, params, inputs, access}`; replies validate through `CompanionJobReplySchema`; `assertCompanionReplyMatches` checks id/key; `verifyJobOutput(bytes, asset)` checks hash and byte length.
- `lossReport({operation, provider, dropped, notes, preservedIn})` → `human.loss/1`; `budgetReport(metrics, limits)` → `human.budget/1` with computed `exceeded`.
- Telemetry event names: `character.operation`, `character.job.queued`, `character.job.done`, `character.job.failed`, `character.job.cached`.

## Standards helpers

| Vocabulary | Content |
| --- | --- |
| glTF 2.0 / GLB | `parseGltfContainer` (GLB header/chunks or JSON text), `inspectGltf`, `inspectGltfBytes`, `GltfParseError`, `isVrmaDocument` |
| VRM | 55 VRM 1.0 bones, 55 VRM 0.x bones, VRM 0→1 mapping (thumb metacarpal/proximal), 15 required bones, 18 expression presets, 5 viseme presets, VRM 0 expression mapping, `parseVrmJson`, `validateVrmHumanoid` |
| ARKit | `ARKIT_52` blendshape names, `emptyArkitWeights()`, `isArkitBlendshape` |
| Visemes | `OCULUS_VISEMES` (15), `VRM_VISEMES` (5), `convertVisemeWeights` with reported drops |
| Spark | `SPARK_CONTRACT` (30 fps, LINEAR, in-place), `checkSparkClip`, `validateSparkManifest` |
| Delivery | `DELIVERY_PROFILES`: `glb`, `vrm`, `usd` (UsdSkel + MaterialX/OpenPBR), `otio`, `fbx`, `bvh`, `spark` with standards, capabilities and loss notes |
| GNM v4 | `GNM_BODY_DIALS` (28), `GNM_FACE_SHAPE` (10), `gnmBodyMorphWeights`, `gnmFaceShapeWeights`, `GNM_BODY_EXPRESSION_PRESETS`, 63 FACS + 5 tongue, `GNM_HEAD_PCA` (21), `GNM_BODY_BASELINE_MORPHS` (99), `GNM_HEAD_DEFAULTS_MORPHS` (20), `GNM_HEAD_EXPRESSION_PRESETS`, `ARKIT_TO_GNM`, `VRM_PRESET_TO_GNM`, `OCULUS_VISEME_TO_GNM` / `OCULUS_VISEME_TO_BODY_PRESET`, `gnmVariantFromMorphNames`, `resolveGnmExpression`, `gnmBlinkWeights`, `isKnownGnmMorphName` |
| Liminara rig | `LIMINARA_HUMANOID` (55 bones), `liminaraHumanoidFor(jointNames)` |
| Alive | `ALIVE_DEFAULT_LAYERS`, `normalizeAliveLayers`, `aliveFrame` (seeded deterministic breath/blink/sway) |
| Preview speech | `textToVisemeTrack`, `sampleVisemeTrack` (grapheme-to-viseme preview, no audio) |

## Runtime port

`characterParts(document)` turns a document into a deterministic part tree (`body`, `head`, sorted `groom:<id>`, sorted `garment:<id>`; asset hashes, morph target lists, visibility, provider). `assertStageAdapter(candidate)` checks the runtime contract: `loadDocument`, `applyDocument`, `setMorph`, `renderFrame`, `capture`, `dispose`. The three.js (now) and WebGPU/TSL (Stage C) implementations live outside `src/kernel/`.

## Dual-run legacy adapter (`.humanoit` v3 ↔ document)

`src/legacy/humanoit-project.js` is the only module that maps legacy engine ids:

| Legacy engine | Document provider | Document access |
| --- | --- | --- |
| `glb` (Local GLB) | `gltf` | `public` |
| `epic` (MetaHuman local) | `metahuman-local` | `local-only` |
| `momentum` | `momentum-local` | `local-only` |
| `genesis` (Genesis 9 local) | `genesis9-local` | `restricted` |
| `daz` (DAZ Studio bridge) | `daz-local` | `restricted` |

- `fromLegacyProject(state, {id, access})` → `CharacterDocument`. The verbatim legacy state is preserved at `extensions.legacy.state`; canonical fields mirror the portable subset (name, access, identity, body morphs/proportions/pose, expressions active/gaze/features for the Local GLB engine, look settings and preset, dynamics, voice, garment and clip summaries).
- `toLegacyState(document)` → clones the snapshot and overlays canonical edits (name, morph weights, pose, expression active/features/gaze, look settings). Untouched fields stay byte-for-byte identical, so `state → document → state` is lossless for every engine.
- `migrateLegacyProject(state)` → `{document, loss, steps}`; the loss report records `preservedIn: 'extensions.legacy.state'` and notes that garment ids and clip summaries are read-only mirrors until the clothing (U4) and animation (U5) providers move onto the document.
- The adapter is not imported by `src/kernel/`; callers inject it (for example `document.migrate` receives `ctx.legacy`). The architecture test allows legacy engine ids only outside `src/kernel/`.

## Character Lab arena (U3)

`arena.html` + `src/arena/` is the mesh-first Character Lab: a vanilla-JS, kernel-driven page (no React) with a full-viewport Local GLB stage (clay look, hair/clothing off; the default character is `base_female_2k_gnm` when installed) and a 364 px rail with six tabs in user order: **Shape** (28 body dials, 10 face-shape dials, raw identity morphs), **Expression** (presets, intensity, gaze, ARKit 52, tongue, VRM presets on the GNM head variant), **Speech** (preview viseme track with highlighted viseme), **Alive** (breathing, blink, sway toggles + live readout), **Hands** (finger/toe curl, hand volume, wave), **Motion** (27-clip library grouped idle/locomotion/gesture/action/transition/pose, play/pause/loop/speed/time scrub). Each edit calls the same typed kernel operations exposed to MCP/automation; the runtime resolves morphs synchronously through `gnm-v4` and drives clip playback with its own clock (freeze API for QA). `?qa=1` exposes `window.arena`; the `human.character/1` document and view persist in localStorage (`humanoit.arena.document.v1`, `humanoit.arena.view.v1`) and reload to the same canonical hash.

`node scripts/qa/arena.mjs --preset base_female_1k_gnm --alt-preset base_female_1k_gnmbody --tag arena-u3-foundation` drives every layer in headless Chrome on the primary GNM Head character plus the GNM Body variant: 34 checks (library 188 bones / 390 morphs / 27 clips / variant gnm-head, rig humanoid map, shape/face/identity, expression/intensity/gaze, ARKit/tongue/VRM presets, preview visemes, alive blink/breath/sway/toggle, finger curl, hands-rest/hands-curl with Details on and nails hidden on gnm-body, motion library/play/pause/seek/non-loop finish, document persistence + canonical hash, GLB export structure/integrity/morph edits, and gnm-body 783 targets / 99 baseline weights / PCA expression), 19 captured plates (17 clay plates + 2 UI captures), and records findings. `--scale 2 --no-export` produces the 2k hero set (31 checks); `--curate <dir>` copies the curated subset. Export finding at U3: 243.4 MiB GLB (255,202,644 bytes) for the 1k GNM Head character because 5 head meshes carry all 390 morph targets and 18 attachment meshes carry 48 `Body_*` targets, plus 64 embedded textures, 23 skins (188 joints) and 27 animations, 238,575 triangles; morph edits (identity 1.5 resolves 1.3858) survive in the export. No VRM 1.0 exporter exists in the repo yet (three-vrm is import-only); both go to U6 delivery.

**Grounding clamp.** `src/glb/figure.js` (`captureGroundData` / `applyGrounding`) samples the lowest sole vertices of every visible skinned mesh in the bind pose (one marker per 3 cm cell within ~6.5 cm of the rest floor, ~150 markers), deforms them with the live skeleton after all bone edits in `applyState` and `step`, and lifts `model.position.y` only when the lowest marker would cut below the rest floor (0.5 mm tolerance; never pulls a clip down). It opts out with `motion.ground === false` and exposes `figure.groundLift` (snapshot `figure.groundLift`). `node scripts/qa/motion-audit.mjs --preset base_female_1k_gnm` plays all 27 clips at 5 key poses each (135 frames, fixed clay front camera, per-kind contact sheets) and measures vertex grounding, hip root drift and bounds: 0 flagged, worst sink 1.6 mm, max float 0.8 mm, sit/stand in-place drift 0.47–0.48 m (accepted). Proof lives in `_ops/proof/u3/foundation/`, `_ops/proof/u3/foundation-hero/` and `_ops/proof/u3/motion-audit/` (full private sets under `Humanoit/PrivateAssets/Proof/`).

## Architecture tests and evidence

`tests/kernel/architecture.test.mjs` enforces:

1. `src/kernel/**` imports only `zod` and files inside `src/kernel/` (no relative escape).
2. No React, three.js, `node:` imports, DOM/browser runtime APIs in `src/kernel/`.
3. No legacy engine id literals (`epic`, `momentum`, `genesis`, `daz`), no `.engine` access and no `'glb'` engine switch in `src/kernel/`, nor in `src/automation/kernel*.js`.

Real-fixture evidence (`node scripts/qa/unification-kernel.mjs --check-schema --liminara --out-json <file>`): the pure glTF provider parses all six installed Liminara GLBs and matches every `record.json` (SHA-256, morph target names and order, clip names and order, triangle counts from index accessors, 188 joints, 16 meshes, 23 materials), imports each as a canonical document and round-trips a Local GLB legacy state. U2 evidence lives in `_ops/audits/2026-12-28-u2-character-kernel.md` and `2026-12-28-u2-kernel-evidence.json`.