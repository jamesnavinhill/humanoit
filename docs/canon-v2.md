# Canon v2 over native MHR

Canon v2 is an alias / role / adapter layer over the native Meta Momentum Human
Rig (MHR v1.2.2, Apache-2.0). The render skeleton stays the native **127-joint
MHR skeleton**; Canon never replaces it with a T-pose skeleton.

Source of truth for the MHR joint table: `src/rig/canon-mhr-data.js` (generated
by `apps/body-lab/scripts/mhr/gen_canon_mhr_data.py` from the git-ignored
`apps/body-lab/assets/mhr/rig.npz`). Rest pose is **A-pose**, metres, +Y up,
**+X = character left**, +Z front.

## Modules

| File | Role |
|---|---|
| `src/rig/canon-mhr-data.js` | Generated: 127 joint names / parents / active flags / rest local TRS, 72 face blends, 204 pose parameter names |
| `src/rig/canon-mhr.js` | Canon v2: VRM 1.0 humanoid aliases, native/legacy/Handcraft aliases, roles, disjoint groups, declared extensions (jiggle, toes), face controls, `createCanonMhrRig()` |
| `src/rig/canon-mhr-adapters.js` | Thin adapters: `vrm`, `mixamo`, `ue5`, `godot`, `handcraft`, `soma` with required sets, explicit unsupported entries, folding/loss notes and coverage |
| `src/kernel/standards/alive-mhr.js` | Pure alive -> MHR target for **all 8** alive layers (kernel-side, imported by `alive-provider.js`); `src/rig/canon-alive-mhr.js` re-exports it |
| `src/rig/canon-bones.js` + `canon.js` | Legacy Canon 91-bone skeleton shim, fixed (counts 25/40/15/11, `thumb_04_l/r`, null-face safe, `createFaceLife` retired) |
| `src/canon-lab/main.js` | Canon v2 Rig Lab: loads the real native MHR LOD1 GLB, skeleton overlay, body clip, Handcraft take, alive layers, face presets |
| `scripts/body/handcraft-mhr-proof.mjs` | Runs Handcraft's own adapter over all 64 takes × both hands against the native MHR GLB; emits the report and `public/body/mhr/handcraft_sample.json` |
| `scripts/qa/canon-mhr.mjs` | Playwright browser QA + proof screenshots for Canon Lab |

## Names, roles, groups

- **Canonical v2 names** are VRM 1.0 humanoid ids (lowerCamel: `hips`, `spine`,
  `chest`, `upperChest`, `neck`, `head`, `jaw`, `leftEye`, `leftUpperArm`,
  `leftHand`, `leftIndexProximal`, ...). Non-humanoid helpers keep native MHR
  names (`l_wrist_twist`, `_null` tips, `c_tongue0..4`, `*_proc` twist joints).
- **Aliases**: native MHR names always work; legacy snake_case names
  (`hand_l`, `upperarm_l`, `thigh_l`, ...) and Handcraft track names
  (`index_01_l`, `thumb_03_r`, ...) resolve through `resolveCanonMhrName()`.
- **VRM 1.0 map**: 55/55 humanoid bones map to distinct native MHR joints.
  MHR `thumb0..2` -> ThumbMetacarpal/Proximal/Distal; `thumb3` (beyond VRM
  distal) and `pinky0` stay non-humanoid helpers. `leftToes` -> `l_ball`.
- **Groups (disjoint, sum 127)**: `body 28`, `hands 46`, `face 13`, `twist 40`.
- **Declared extensions (not native joints)**:
  - jiggle 11 (`jiggle_breast_l/r`, `jiggle_glute_l/r`, optional belly/thigh/calf/arm) — Phase 4 bones, parents are canonical v2 names;
  - 5-toe donor 10 (`toe_01..05_l/r`) — Phase 3 gated, parent `leftToes`/`rightToes` (`l_ball`/`r_ball`).
- **Face controls are semantic, not skin joints**: `CANON_FACE_CONTROLS` maps
  `jawOpen`, `blinkL/R`, `lookLeft/Right/Up/Down`, `browRaise`, `browLower`,
  `cheekRaise`, `lipPress`, `jawSet`, `smile`, `frown`, `surprise`, `neutral`
  to the 72 native MHR blendshapes.

## Adapter coverage

`adapterCoverageReport()` — every required target bone is mapped or explicitly
listed as unsupported; nothing is silently dropped.

| Adapter | Required | Mapped | Unsupported | Notes |
|---|---|---|---|---|
| `vrm` | 55 | 55 | 0 | primary game-facing humanoid map |
| `mixamo` | 64 | 62 | 2 | `mixamorigLeftToe_End`, `mixamorigRightToe_End` (MHR has no toe joints) |
| `ue5` | 55 | 53 | 2 | `spine_05`, `neck_02` (no separate MHR counterpart) |
| `godot` | 56 | 56 | 0 | SkeletonProfileHumanoid names + Jaw |
| `handcraft` | 32 | 32 | 0 | 15 finger tracks + wrist per hand |
| `soma` | 78 | 78 | 0 | 4-segment fingers/End, Neck1/2, ToeEnd fold onto MHR joints (recorded) |

### Handcraft native MHR map (locked)

`hand_l/r -> l/r_wrist`; `index|middle|ring|pinky_01..03 -> *1..*3`;
`thumb_01..03 -> thumb1..3` (geometric match, Phase 1); **`thumb0` and
`pinky0` stay at rest**; `wrist_twist` stays native; null tips untouched.
Handcraft's own adapter resolves **128/128** take-side combinations (64 takes ×
both hands) with 16 keys each. Skeleton tracks do not carry pad flattening;
MHR LBS + pose correctives supply hand deformation.

## Alive -> MHR crosswalk (all 8 layers)

| Layer | MHR target |
|---|---|
| `breath` | `c_spine0`, `c_spine1`, `c_spine3` pitch + `l_clavicle`/`r_clavicle` roll |
| `blink` | blendshapes `eyesClosed_L`, `eyesClosed_R` (seeded L/R lag) |
| `sway` | `c_spine0`, `c_spine2`, `c_neck`, `c_head` |
| `saccade` + `lookAt` | `eyesLookLeft/Right/Up/Down_L/R` blendshapes (combined gaze) |
| `microExpression` | `browRaise` -> inner/outerBrowRaiser; `browLower` -> browLowerer; `cheekRaise` -> cheekRaiser; `lipPress` -> lipPressor; `jawSet` -> chinRaiser_T + upperLipRaiser |
| `idle` | `c_spine0`, `c_spine2`, `c_neck`, `c_head` |
| `speech` | nod added to `c_neck` + `c_head` pitch (layer off by default, consumed when enabled) |

`aliveMhrTarget(document, time)` is pure and deterministic; `aliveProvider`
(`humanoit-alive` 1.1) advertises `alive.mhr` and exposes `mhrTarget()`.
MHR has no tongue blendshape (tongue is a Phase 3 donor joint chain).

## Canon v2 Rig Lab

```powershell
# from apps/humanoit (Vite dev server on any allowed port; 5872 is convenient)
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5872
# open http://127.0.0.1:5872/canon-lab.html
node scripts/qa/canon-mhr.mjs        # Playwright QA + plates -> _ops/proof/mhr-v1/phase2/
```

The dev/preview server's `humanoit-mhr-proof-assets` middleware serves
`/body/mhr/mhr_body_lod1.glb` and `/body/mhr/mhr_body_lod1_probe.glb` from
`projects/human/_ops/proof/mhr-v1/phase1/glb/` (git-ignored 29 MB assets).
`public/body/mhr/handcraft_sample.json` (Line take, both hands, 193 frames)
is committed so the Handcraft layer loads without an external checkout.

## Tests

```powershell
node --test tests/rig/canon-v2.test.mjs tests/rig/canon-alive.test.mjs tests/rig/canon-handcraft-sample.test.mjs
```

## Legacy Canon shim

`src/rig/canon.js` + `canon-bones.js` remain for older callers, fixed:
`createCanonRig({jiggle:true}).apply({dt:1/60})` no longer crashes without a
face DB; counts are 25 body / 40 hands (incl. `thumb_04_l/r`) / 15 face / 11
jiggle = 91; `canonGroups` is derived from names, not wrong slice indices;
`createFaceLife` (Math.random + setTimeout) is removed and `face.life` is
null. The deterministic alive layer is the only face-life path.
