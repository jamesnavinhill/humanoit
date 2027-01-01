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

## Kernel provider and CharacterEngine contract (Phase 2B)

- **Kernel provider `mhr`** (`src/kernel/providers/mhr-provider.js`, registered in
  the default registry next to `gnm-v4` and `humanoit-alive`): kind `body`,
  MHR v1.2.2, Apache-2.0, capabilities `body.mhr`, `body.parametric`,
  `body.correctives`, `rig.mhr`, `rig.canon`, `rig.adapters`,
  `face.expressions`, `face.gaze`, `alive.mhr`, `motion.handcraft`.
  Methods: `faceExpressions()` (the 72 native blendshape names),
  `adapterCoverage()` (6 adapters, every required bone mapped or explicitly
  unsupported), `aliveTarget(document, time)`, and
  `resolveFace(document, {aliveTime})` which returns the 72-blendshape weight
  map from `document.expressions.weights` plus the deterministic alive overlay
  and joint deltas. The provider is pure kernel code (no imports outside
  `src/kernel`; `tests/kernel/architecture.test.mjs` passes).
- **CharacterEngine contract** (`src/character/engine-contract.js`): the
  lightweight registry from `docs/character-engines.md` — one entry per editor
  engine (`epic`, `momentum`, `genesis`, `daz`, `glb`) with `support(op)`
  answers (`available`, `requires-package`, `unsupported`, `incompatible`),
  per-operation requirements and copy/icon. `dialogs.js` builds the
  `Change body engine` copy from the registry and `models.js getEngine()`
  rejects unregistered engines. Momentum advertises the Phase 2 native MHR
  stack (`body.parametric`, `body.pose`, `body.correctives`,
  `face.expressions`, `rig.canon`, `rig.handcraft`, `alive.mhr`) and marks
  the unresolved optional studio maps (`Addons/studio/momentum.skin`,
  `momentum.ao`) as `requires-package` with their requirements; wardrobe/hair
  stay `unsupported`.
- **Hand lab MHR target** (`apps/gnm-web`): `sync-handcraft.mjs` now also
  produces `handcraft_mhr.glb` (64 takes × 2 sides, locked
  `thumb_01..03 → thumb1..3` map), `bone-maps/mhr.json`, `fit/mhr.glb` and
  copies `mhr_body_lod1.glb` to `site/public/models/mhr/`; the Hand lab body
  picker gained an `MHR native (Momentum Human Rig)` group. `verify-hand-lab`
  is 75/75 (MHR play + Fit a rig + exported wrist layer).
- **SOMA-X motion proof** (`apps/body-lab/scripts/mhr/phase2b_soma_motion_proof.py`):
  the two helper assets SOMA-X's `MHRPoseInversion` expects
  (`MHR_base_rig.npz`, `parameter_transform.npz`) are rebuilt from the
  official MHR `rig.npz` + `lod1.npz` (main-joint skeleton, `*_proc` twist
  weights folded onto their main ancestors). Results and limits are in
  `_ops/proof/mhr-v1/phase2b/phase2b_summary.md`.

## v1 face donor layer (Phase 3, body-lab proof)

Native MHR is a watertight mask head: the eye apertures are zippered shut by thin
triangles between the lid margins and the lips meet along a seam strip, so donor
eyes/teeth/tongue need two small derived face edits (native vertices, rig, weights,
117 shape vectors and 72 blendshapes are untouched):

- **eye aperture** — remove the zipper faces inside the eyeball equator (LOD1: 44
  faces per eye; LOD1 body faces 36,874 -> 36,786; the corner faces beyond the eyeball
  equator stay to close the canthus).  The native rim loop (37 verts) is
  recovered from the sharp-dihedral loop; `upperLidRaiser`, `eyesClosed`,
  `lidTightener` and the cheek blends drive the lids over the opening as authored.
- **mouth pocket** — no faces are cut: the 38 verts of the 36 seam-spanning faces
  (between the `c_jaw`-weighted lower lip ring and the `c_head`-weighted upper lip ring)
  are shifted 2.8 cm back in rest space, so the native `jawDrop` bowl becomes a deep
  pocket behind the donor arches/tongue while the native lips, vermilion and mouth
  corners keep their authored shapes (smooth oval opening).

Donors (GNM v4 published head `gnm_head.npz`, Apache-2.0) are aligned to MHR by the
eye-joint frame (scale 1.03975, midpoint translation; donor eye centre 0.006 cm from
`l_eye`, cornea front 0.16 cm from `l_eye_null`):

| Part | Vertices / tris | Attach | Motion |
| --- | --- | --- | --- |
| eyeballs L/R | 335 sclera (636 tris) + 162 iris (288 tris) + 29-vertex round pupil disc | `l_eye` / `r_eye` centre | gaze: rigid rotation about the eye centre; per-blendshape angle fitted to the native `eyesLook*` socket-dome displacement (`eyesLookUp` 21.3 deg, `eyesLookDown` 28.2 deg, `eyesLookLeft/Right` 8.3 / 5.1 deg) |
| upper teeth+gums | 934 teeth + 702 gum | `c_head` | rigid with the head |
| lower teeth+gums | 934 teeth + 702 gum | `c_jaw` | calibrated rigid `c_jaw` transform per jaw blendshape (`jawDrop` 15.84 deg about +X, `jawSidewaysLeft/Right` ~2.3 deg, `jawThrust` 1.23 deg) — the `jawDrop` blendshape vs `c_jaw` joint resolution |
| tongue | 933 / 1,824 | `c_tongue0..4` FK chain + jaw share 1.0 root -> 0.8 tip; rest pitch +6 deg cumulative, 1-2 mm down/back so the lower incisors show in front when the jaw opens | tongue joints pose directly (no MHR pose channels); tongue-out adds a tip-weighted forward translation, width taper and base-flange tuck (no lip crossing) |
| mouth lining bag | 406 / 752 | GNM `mouth_sock`, mucosa material; narrowed and pushed 16 mm back behind the native lips/teeth; floor blended to the calibrated `c_jaw` transform (y smoothstep) | jaw blendshape rigid transform |
| brows L/R | 132 ribbon strands per brow (0.34 mm -> 0.07 mm, 4 steps) | native MHR brow ridge; each hair copies its root skin vertex's 72 face-blendshape deltas | brow raise/lower blends follow the native skin |
| lashes L/R | 52 ribbon strands, 564 v / 460 tris each | lid-margin root (rim vertex or edge midpoint) | each strand copies its root's 72 face-blendshape deltas, so it follows blink / lid raise / squint |

Proof plates and numbers: `_ops/proof/mhr-v1/phase3/phase3_summary.md`,
`_ops/proof/mhr-v1/phase3/calibration.json`, `_ops/proof/mhr-v1/phase3/layer/`,
`_ops/proof/mhr-v1/visual/phase3_face_probe/`.  Not attached in this slice:
fingernails/toenails (GNM/PR #150 plates need MHR fingertip fit), 5-toe foot graft
(gated).  Brows are procedural ribbon hairs (132 strands per brow) on the native MHR
brow ridge, not GNM hair fibres; lashes are 52 ribbon strands per eye — both are clay-proof
level, a look-slice pass can upgrade them to fibre cards.

## Donor GLB, runtime and kernel provider (Phase 3 wiring)

**Export** (body-lab `scripts/mhr/phase3_glb.py` -> `_ops/proof/mhr-v1/phase3/glb/mhr_face_lod1.glb`,
30.7 MB): the Phase 1 native MHR GLB (127 joints, 117 morphs, `probe_action` clip) plus the
Phase 3 donor layer, with a numpy LBS validator (`mhr_face_lod1_report.json`, **25/25 checks**):

- **Body edits:** eye-zipper faces removed (88; skin primitive 36,750 faces); the 36 lip-seam
  faces are a second primitive with the `DonorMucosa` material and the 38 strip verts are
  recessed 2.8 cm in the rest POSITION (mouth pocket); the body skin's 1,693
  `c_jaw`-weighted verts move to `c_head` (c_jaw is the donor-jaw handle in the GLB; native
  jaw motion is blendshape-driven, so rotating c_jaw for the donors does not double-move the
  body).
- **16 donor nodes** (skin 0, same 127 native joints, materials `Donor*`): eyes
  (sclera/iris/pupil -> `l_eye`/`r_eye`), upper teeth+gums -> `c_head`, lower teeth+gums ->
  `c_jaw`, `mouth_sock` -> `c_jaw`/`c_head` by `sock_jaw_w`, tongue -> `c_tongue0..4`
  arc-length weights (rest = default placement; morph target `tongueOut` authored for the
  `jawDrop` 0.8 preset: `inv_jaw(plate) - rest` so `jaw(rest + delta)` equals the native
  plate), lashes/brows -> `c_head` + morph targets for the face blends that affect them
  (`lash_l` 18, `lash_r` 17, `brow_l`/`brow_r` 20 targets; names = native face blendshapes).
- **`asset.extras.mhrDonors`:** calibration (jaw rigid transforms per jaw blendshape,
  eyesLook* rotvecs per eye), tongue defaults + tongueOut preset, part table, licences.
- **Parity vs the Python builder (max abs, LBS read back from the GLB):** rest 0.0005 mm,
  jawDrop 1.0 0.0042 mm (body, arches, sock, lashes, brows), eyesLookLeft 0.0005 mm, blink
  0.0004 mm, browRaise 0.0005 mm, tongue-out (jawDrop 0.8 + tongueOut) 0.024 mm.  The tongue
  at jawDrop 1.0 without the morph differs by design by 4.0 mm (GLB inherits the full c_jaw
  rotation; the native builder blends 1.0 -> 0.8).

**Runtime** (`src/rig/canon-mhr-donors.js`): pure quaternion math + `createMhrDonorRuntime`
(no three import).  `apply(face, {tongueOut})` rotates `c_jaw` by the summed calibrated
rigid transform (`jawDrop` 15.844 deg), rotates `l_eye`/`r_eye` by the fitted `eyesLook*`
rotvecs in the `c_head` frame, and sets the tongue mesh `tongueOut` target; lash/brow morph
targets ride `rig.face.set()` because their names are native blendshapes.  Canon Lab
(`src/canon-lab/main.js`) now loads `mhr_face_lod1.glb` by default (Vite middleware route
`/body/mhr/mhr_face_lod1.glb`), exposes a "Tongue out (jaw 0.8)" toggle (paired with
jaw = 0.8), shows jaw/gaze/tongueOut in the readout, and leaves authored gloss on `Donor*`
materials.

**Kernel provider** (`src/kernel/providers/mhr-provider.js`): new capability `face.donors`
and op `donorLayer()` returning the 16-part table (material, verts, faces, joints, targets,
attach, motion), jaw blendshape order, gaze tables, tongueOut preset, licences and GLB check
counts.  Data lives in `src/kernel/standards/mhr-donors-data.js` (generated from the GLB
extras by `scripts/mhr/gen_canon_mhr_donor_data.py`; kernel modules may only import inside
`src/kernel`).  Loss notes updated for the donor GLB.

**Browser QA** (`scripts/qa/canon-mhr-face.mjs`): `_ops/proof/mhr-v1/phase3/plates/*_web.png`
+ `reports/canon_face_qa.json` — 17/17 checks, 0 errors / 0 console errors: 16 donor meshes,
9 donor materials, 117 body morphs, lash/brow/tongue morph dictionaries, jaw 15.84 deg at
jawDrop 1.0, tongue-out preset (jaw 12.68 deg + tongueOut 1), lookLeft 7.05/4.32 deg,
lookUp 18.10/17.85 deg (`*0.85` lab preset scale), blinkL drives lash_l `eyesClosed_L`,
browRaise drives `innerBrowRaiser_L`, surprise couples jaw 7.41 deg.  The earlier Canon Lab QA
(`scripts/qa/canon-mhr.mjs`, 12 checks) still passes on the donor GLB (alive saccade/lookAt
now also rotate the donor eyes).


## First Look identity + official portrait look layer (2027-01-01)

> **Historical (iteration 1).** The current iteration-2 shape, donor refit, eye/brow look, official
> spectral skin and Momentum editor wiring are documented in the **Iteration 2** section at the end of
> this file. Identity weights, refit scales, eye/lip numbers and QA counts in this section are superseded.
>
> Supersedes the mouth-recess / four-part notes in the v1 face section above for the iteration-1 GLB.

- **Identity:** MHR native 45-dim identity blendshapes at `scripts/mhr/mhr_look.py`
  (`LOOK_IDENTITY`, body + face weights) are the single source for the donor layer, anchors and
  GLB.  The body mesh's default morph weights carry the identity, so `mhr_face_lod1.glb` opens on
  the "first look" avatar.  Shape deltas (vs identity-0): waist 363 -> 288 mm, shoulder 516 -> 491,
  jaw 130 -> 96 mm, lower face shortened 33 mm, nose slightly projected.
- **Donor refit:** the mouth seam affine (width x0.947, +9.3 mm Y, +2.9 mm Z) carries teeth/gums,
  tongue, mouth_sock and the tongue FK chain; lower arch pulled back 3.5 mm to clear the chin at
  jawDrop 1.0.  Eyeballs follow the socket rim centroid (centres 32.08 -> 30.94 mm x) and scale
  0.9825 to the refitted rim.  Lashes/brows/rim arcs are rebuilt on the morphed skin.
- **Mouth seam cut:** 36 lip-seam faces removed (body is 1 primitive, no recess, no mucosa
  pocket primitive); cavity reads dark via the mucosa/tongue/gum materials.
- **Official portrait look (`src/canon-lab/mhr-portrait.js`):** official `portrait/cornea.js` +
  `iris.js` eyes (hazel: `#6b735d` outer, `#9a7a4a` inner mix 36, iris 96, pupil 34, ring 86),
  official lashes (108 upper + 68 lower/eye), official `createBrows`/`browWarp`/`browStyle`
  groom (anatomy-tuned, density 100, softness 18, dark colour), official `complexion.js` lip-mask
  formula and `extremities/nails.js` nail-bed proportions as vertex-colour tints on the body
  (warm tan base).  `createSkinSource` evaluates the default identity morphs on the CPU so brow /
  lash / lip / nail positions follow the look; expression morphs only are applied to the strands.
- **Runtime:** `canon-mhr-donors.js` adds `tongueDrop` (jawDrop tongue pitch without tongue-out);
  donor mouth/eye parts no longer cast shadows in Canon Lab (shadow-acne fix); internal mucosa,
  tongue, gum and skin materials overridden in the look layer.
- **Verification:** GLB validator 25/25 PASS; browser QA `scripts/qa/canon-mhr-face.mjs`
  **21/21 checks** (adds look layer, hidden stand-ins, default identity, skin vertex colours);
  kernel 79/79; canon rig suites 25/25 (donor suite 11 tests).  Proof plates live under
  `_ops/proof/mhr-v1/phase3/plates/` (`*_web.png`, `_inspect/sheet_look3_*.png`).
- **Open:** hair/clothing deliberately not started; nose width/neck thickness, seat depth/bust
  projection; runtime identity switching; fibre-card lashes/brows; nail gloss/plate geometry;
  5-toe foot graft.

---

## Iteration 2 face + official Humanoit spectral skin (2027-01-01)

Full handoff (locked route, file inventory, gaps, next steps):
`handoff/2027-01-01-mhr-iteration2-spectral-skin.md`.

**Locked route:** native MHR mesh/rig/skinning/rest pose stays native; official Humanoit spectral skin
(`createSurface` / `skinMaterial` / `complexion` / `vermilion`) renders it in both the official
Momentum editor (raw MHR) and Canon Lab (MHR + donors). SOMA-X remains retarget/control only; Handcraft
remains hand motion; clay is fallback only if spectral setup throws. No route changes or restarts.

### Shape, face and donors (`apps/body-lab`, uncommitted)
- `scripts/mhr/mhr_look.py`: `LOOK_NAME = "first-look-2"`; retuned `LOOK_IDENTITY` (29 nonzero
  MHR identity targets; e.g. `identity_00 -0.85`, `identity_20 -1.5`, `identity_39 1.4`). Adds
  `LOOK_FACE` static MHR FACS lip blend (16 weights) and `face_warp()` with `NOSE_SLIM = 0.18`
  (mouth warp knobs exist but are neutral).
- `scripts/mhr/phase3_glb.py`: bakes `face_warp` into body base + all 117 morph targets (identity
  deltas around `W(base)`, expression deltas around `W(look)`, residual folded into active identity
  targets). GLB is **30,758,420 bytes**; validator **25/25 PASS** (rest 0.0004 mm, jaw 0.0042,
  look-left 0.0004, blink 0.0005, brow-up 0.0004, tongue-out 0.0167 mm).
- `scripts/mhr/phase3_donors.py`: evaluates identity + `LOOK_FACE` then `face_warp`; rebuilds
  expression shape vectors at the warped rest and adds Torch `_look_rest_mod` for linear GLB parity.
  Eye refit uses an anatomical **12.2 mm globe radius** and **+1.6 mm forward** (`EYE_LOOK_RADIUS_M`,
  `EYE_LOOK_FORWARD_M`), scaling cornea cap/pupil with the refit; eye aperture cuts the whole zipper
  fan. Current refit: mouth width x1.1797, +9.23 mm Y, +3.43 mm Z (seam width 47.95 mm); eye scale
  ~0.80874 at x ±0.031364, y 1.623634/1.623583, z 0.106449/0.106544.
- `scripts/mhr/export_mhr_face_anchors.py`: adds `mouth.curve` `[|x|mm, ymm, zmm]` every 2 mm
  from the lip-seam strip so lip masks follow the curved seam.
- Regenerated: `src/canon-lab/mhr-face-anchors.js`,
  `src/kernel/standards/mhr-donors-data.js`.

### Canon Lab look + spectral masks (`src/canon-lab/mhr-portrait.js`, `main.js`)
- **Eyes:** muted gray-green/hazel iris, `eyeIris 50` (6.04 mm radius; old 96 hid sclera), small
  pupil 22, soft ring 58; new convex-hull 5-row socket lining + pink caruncle at inner canthus
  (`MHR_Portrait_Socket_<side>`), morph-bound to the head; donor eye/lash meshes cast no shadows.
- **Brows:** thicker, lower, softly arched groom (`BROW_SHIFT [0, 0.0126, 0]`; gauge 66, inner 68,
  mid 50, outer 18, head -30, start -55, tail 18), warm dark colour 0.050/0.030/0.019, plus soft
  powder fill (`browTintVerts`) under the fibres. **Lashes:** opacity 0.74.
- **Spectral masks in `decorateSkin`:** `features = (lip, inner, vascular flush, nail)` and
  `lipBand = (mm inside rim, signed across-lip, exterior access)`; lip mask follows `mouth.curve`
  (upper 9.6 mm / lower 12.6 mm centre heights, tapers u^1.70/u^1.85); continuous `lipBand`
  neighbourhood (init -24, edge clamp -14) avoids LOD1 stair-step blocks. Flush spots: cheek (38,2)
  .84, nose (5,-17) .61, tear trough (18,18) .40. Nail mask goes to `features.w`. Legacy clay
  vertex tints remain only for the fallback material.
- **Renderer:** `NoToneMapping` exposure 1.0; official `makeLight(scene)` rig replaces hand lights;
  grid removed; intra-oral donor materials retuned for NoToneMapping (teeth 0.66/0.61/0.52, tongue
  0.42/0.155/0.15, gum 0.30/0.09/0.10, mucosa 0.10/0.028/0.03). `window.__canon` exposes
  `skin` and `light`.

### Official spectral skin on MHR (`src/canon-lab/mhr-skin.js` + shader patches)
- `mhrOptics()` computes curvature (1/mm; **vertices are metres, so ×0.001**) and tissue thickness
  (32 mm flat face/torso; only `k > 0.045` thins toward `2/k`) from the identity-baked rest mesh.
  Missing the unit conversion saturated optics and produced grey cheek/neck transmission blobs.
- `createMhrSkin({portrait})` builds momentum body adapter, awaits `createSurface(body,{studio:true})`,
  overwrites `features`/`lipBand` with MHR masks, sets `material.defines.MHR_SKIN=1`, replaces the
  GLB body material with the official spectral surface, uses `realisticShading:{portrait:true}`,
  `shade:'studio'`, and hides the studio suit. Clay fallback stays if setup throws.
- `MHR_SKIN_LOOK`: warm tan `#b37f63` (melanin 4, blood 36, oxygen 73, flush 76, mottle 40, freckles 8,
  texture 105, normal 185, pore scale 82, crevice 68, grain 8, lip `#784143`/`#814947`, feather 12,
  definition 15, gloss 24; full table in `mhr-skin.js`).
- `MHR_FACE_MAP`: `src [1.5650,1.5840,1.6236,1.6600]`, `dst [1.5350,1.5840,1.5980,1.6410]`,
  `dz -0.019` — remaps official template face zones onto MHR landmark rows inside `material.js`,
  `complexion.js`, `periocular.js`, `vermilion.js`; identity defaults keep Epic behavior intact.
- `MHR_SKIN` guards remove foot/hand detail vertex attributes in `studio/fabric.js` and
  `extremities/foot-skin.js` (skinned 117-morph MHR mesh must stay under the 16-attribute WebGL limit).
- `vite.config.js` serves `/studio/momentum.skin` and `/studio/momentum.ao`.

### Official Momentum editor proof (raw MHR)
- Built `~/Humanoit/PrivateAssets/Epic/Addons/body/momentum.fmr` (**42,592,437 bytes**, matches pin).
- `scripts/body/pack_mhr_optics.py` generates `momentum_editor.skin` and neutral `momentum_editor.ao`
  (151,332 bytes each, 75,666 expanded UV vertices; k p50 0.013/mm, thickness p50 32.0 mm) under
  `_ops/proof/mhr-v1/phase1/skin/`.
- Editor `/editor.html` → Project → Change body engine → Momentum loads without errors; default is
  official **Clay**, clicking **Full** shows the official spectral skin. Screenshots:
  `_ops/proof/mhr-v1/phase1/plates/official_editor_momentum_full.png` and `..._head.png`.
- Raw editor MHR has **no lips/eyes/brows/lashes donor layer** (closed eyelids, no lip/brow mask, one-piece
  suit remains); it proves native MHR + official engine + spectral optics only.

### Verification and open items
- Canon Lab Playwright capture (`scripts/qa/_cap_iter.mjs`, temp): **17 plates, ERRORS 0**; plates
  `_ops/proof/mhr-v1/phase3/plates/_inspect/i2_*.png`. Skin is warm tan with readable pores/lip
  film/fine lines in close-ups; brows, eyes, lashes, smile, blink, brow-raise intact.
- Kernel tests **79/79**; donor rig tests **10/11** (one stale expectation: test line 202 expects
  `identity_20 -0.8`, actual **-1.5**; line 203 expects 0.8, actual **1.4**).
  `scripts/qa/canon-mhr-face.mjs` is stale (same identity values + still expects `MHR_Clay_Proof` body
  material/vertex colors); face QA and `canon-mhr.mjs` were not rerun after the spectral switch.
- **Open:** `jaw 1.0` still shows a small stray lip-coloured blob + white chip on chin-left (tongue-out
  smaller) — pre-existing, not fixed; full-face skin still somewhat smooth at MHR LOD1 density; teeth/tongue
  materials are simple; temp `scripts/qa/_*.mjs` must be deleted before commit; stale ignored
  `mhr_lab_lod1.skin` should be removed; local commits only (no push).

