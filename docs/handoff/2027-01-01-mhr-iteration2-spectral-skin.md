# Handoff — MHR iteration 2 + official Humanoit spectral skin (2027-01-01)

**State:** implementation and visual verification are done for this pass; **nothing is committed yet** in
`apps/humanoit` or `apps/body-lab`. Test/QA expectation updates, temp-script cleanup, and local commits
remain. The locked route is unchanged and is not up for re-litigation in the next session:

- **Native MHR** body mesh, rig, skinning, rest pose and correctives stay native.
- **Official Humanoit spectral skin** (`createSurface` / `skinMaterial` / `complexion` / `vermilion`)
  renders the MHR body in both the official Humanoit Momentum editor and Canon Lab.
- **SOMA-X** is retarget/control only; never the render wrap. **Handcraft** stays the hand motion/contact
  library; do not graft its hand mesh or hand-roll fingers/retarget math. **Canon** stays an
  alias/extension/role/adapter layer over native MHR.
- Do **not** pivot/restart or ask the owner to choose a route. Do not hand-roll UI; the official Humanoit
  editor is the target and Canon Lab is the proof surface. Do not add throwaway files to the repo.
- MHR assets, GLBs, `_ops/`, and `apps/body-lab/models/` are ignored/unrelated. Preserve
  `apps/body-lab/models/` (HF LLM2Vec/llama files) — do not commit or delete it. Commits stay local; no push.

---

## 1. Verified outcomes

### Official Humanoit editor (raw native MHR + official Momentum engine)
- Built the official Momentum package at `C:/Users/james/Humanoit/PrivateAssets/Epic/Addons/body/momentum.fmr`
  (**42,592,437 bytes**, matches the pack-files pin) from `apps/humanoit/scripts/body/pack.py`. The official
  editor inventory now lists `Addons/body/momentum.fmr`.
- Authored the required Momentum optics/AO from that package via the new
  `apps/humanoit/scripts/body/pack_mhr_optics.py`:
  - `_ops/proof/mhr-v1/phase1/skin/momentum_editor.skin` — **151,332 bytes**, 75,666 expanded UV vertices
  - `_ops/proof/mhr-v1/phase1/skin/momentum_editor.ao` — **151,332 bytes**, neutral (visible/unoccluded)
- Vite serves both at `/studio/momentum.skin` and `/studio/momentum.ao` (both return 200).
- Official editor `http://127.0.0.1:5848/editor.html` → Project menu → Change body engine → Momentum:
  - Initial editor load shows raw MHR with the engine's default **Clay** material. Click toolbar **Full**
    to switch to the official spectral material. `lookFor` setting `shade:'clay'` is official default
    behavior, not a regression.
  - After switching to Full, raw MHR renders with the official spectral skin, warm tan tone, no grey
    cheek/neck blobs, no page/console errors. Screenshots captured and inspected:
    - `_ops/proof/mhr-v1/phase1/plates/official_editor_momentum_full.png`
    - `_ops/proof/mhr-v1/phase1/plates/official_editor_momentum_head.png`
    (source copies: `C:/tmp/editor_probe/09_momentum_full.png`, `10_momentum_head.png`).
  - Raw MHR in the official editor still has **no donor eyes/brows/lashes/lips** (engine has no donor
    layer): head crop shows closed eyelids, no lip/brow masks, bald head, and the one-piece suit remains.
    Only the skin optics/spectral material is supplied there; do not describe the editor result as a
    finished face.

### Canon Lab (native MHR + donors/eyes/brows/lashes + official spectral skin)
- `window.__canon.skin` is active (spectral material on the native GLB body) and `window.__canon.light`
  is the official `makeLight(scene)` rig. `NoToneMapping`, exposure 1.0.
- Playwright capture script `scripts/qa/_cap_iter.mjs` (currently an untracked temp script) captured all
  **17 plates** with **ERRORS 0**:
  `i2_face_front, i2_eyes_brows, i2_eye_l, i2_mouth, i2_face_34, i2_profile, i2_bust, i2_mouth_jaw10,
  i2_face_jaw10, i2_mouth_tongue, i2_eye_blink, i2_browraise, i2_face_smile, i2_body_front, i2_body_34,
  i2_body_side, i2_body_back`.
  Plates are in `_ops/proof/mhr-v1/phase3/plates/_inspect/i2_*.png`.
- Visual state verified from those plates: warm tan spectral skin; crisp lips with lip-fold/specular relief;
  cheek flush; readable pores/fine crease lines in close-ups; brows, eyes, lashes, smile, blink and
  brow-raise retained; full-body plates coherent. Not 10/10 yet — see gaps.

### Tests actually run at handoff time
- `node --test --test-concurrency=1 tests/kernel/*.test.mjs` → **79/79 pass**.
- `node --test tests/rig/canon-mhr-donors.test.mjs` → **10/11 pass**; the failure is a stale test
  expectation (see §6), not a runtime regression.

---

## 2. Working state / environment

| Repo | Branch | State |
|---|---|---|
| `apps/humanoit` | `unification-1.4` | 13 tracked files modified + new `src/canon-lab/mhr-skin.js`, `scripts/body/pack_mhr_optics.py`, temp `scripts/qa/_*.mjs`; mostly uncommitted spectral/iteration-2 work. Also edited `docs/canon-v2.md` for this handoff. |
| `apps/body-lab` | `main` | 4 tracked MHR scripts modified (iteration-2 identity/face/donor pipeline), uncommitted; unrelated untracked `models/` preserved. |
| `projects/human` (root folder) | — | **Not its own git repo.** It lives inside the parent `game-dev` git repo (branch `main`, clean at handoff), which tracks existing human docs but ignores `projects/` and `_ops/` for new files. This handoff therefore lives in `apps/humanoit/docs/handoff/`, not in the ignored root docs folder. |

- Vite dev server is running at `http://127.0.0.1:5848` (`/canon-lab.html`, `/editor.html`) through
  persistent shell `sh_2d09604d7001chu1ppNRPhKmLU` (node PIDs observed 17076/22312 at last restart).
  Equivalent restart: `npx vite --port 5848 --strictPort` in `apps/humanoit`.
- `vite.config.js` edits require a Vite restart; current server was restarted after the `mhrProofAssets`
  change.
- Private packages outside the repos:
  - `C:/Users/james/Humanoit/PrivateAssets/Epic/Addons/body/momentum.fmr` (42,592,437 bytes)
  - Staging for `pack.py`: `C:/tmp/mhr_pack/assets` junction → `apps/body-lab/assets/mhr`
    (build used `MHR_ASSETS_DEST=C:/tmp/mhr_pack`).

---

## 3. Complete change inventory

### 3.1 `apps/body-lab` — iteration-2 shape/face + donor pipeline

| File | Change |
|---|---|
| `scripts/mhr/mhr_look.py` | `LOOK_NAME = "first-look-2"`; retuned `LOOK_IDENTITY` (29 nonzero identity targets; body + face). Adds static face-expression rest `LOOK_FACE` (16 native MHR FACS lip blends: corner pullers 0.38, dimplers 0.17, stretchers 0.10, funnelers LT/RT 0.26 & LB/RB 0.08, pressors 0.16, tighteners 0.06, lipsToward LB/RB 0.06). Adds rest-space `face_warp(pts)` with `NOSE_SLIM = 0.18` for lower-nose slimming; mouth widening/fullness/bow/projection knobs exist but are currently neutral (`MOUTH_KX=1.0, LIP_FULL=0, BOW_LIFT=0, LIP_FWD=0`). Adds `face_dict()`. |
| `scripts/mhr/phase3_donors.py` | Evaluates identity with `mhr_forward(..., face=LOOK_FACE, correctives=False)` then `face_warp`; rebuilds expression shape vectors at the warped look rest (`W(look+d)-W(look)`); adds Torch `_look_rest_mod` hook for linear GLB morph parity. Eye look-layer refit: anatomical globe **radius 12.2 mm** (24.4 mm diameter) and **+1.6 mm forward** (`EYE_LOOK_RADIUS_M`, `EYE_LOOK_FORWARD_M`), scaling cornea cap/pupil geometry with the refit (`eye_parts(..., scale)`). Eye aperture cuts the **whole zipper fan** instead of only the inner circle (removes closed-eye shelf/dark corner pockets). |
| `scripts/mhr/phase3_glb.py` | Bakes `face_warp` into the GLB body base and all 117 morph targets: identity deltas `W(base+d_k)-W(base)`, expression deltas `W(look+d_k)-W(look)`; folds residual into active identity targets so default weights produce exactly `W(look)`. Writes `bodyEdits.lookFace`, `bodyEdits.lookFaceWarp=true`, accessor min/max and recomputed body normals. |
| `scripts/mhr/export_mhr_face_anchors.py` | Adds `mouth.curve`: `[|x|mm, ymm, zmm]` sampled every 2 mm from the lip-seam strip (0..24 mm), interpolated/fill for missing bins. This lets the lip mask follow the seam curve (~12 mm z falloff from centre to corner) instead of a fixed z. |

Regenerated tracked outputs in `apps/humanoit` (do not hand-edit; produced by the body-lab scripts):
- `src/canon-lab/mhr-face-anchors.js` — new identity, refit, eyes and `mouth.curve`.
- `src/kernel/standards/mhr-donors-data.js` — new `glbBytes` **30,758,420**, identity (e.g. `identity_00
  -0.85`, `identity_20 -1.5`, `identity_39 1.4`), refit (mouth sx 1.179671, ty 0.0092315, tz 0.0034349,
  seam width 47.95 mm; eye scale ~0.80874, centres x ±0.031364, y 1.623634/1.623583, z 0.106449/0.106544),
  eye part counts (e.g. `eye_r_sclera` 636 faces).
- Current GLB: `_ops/proof/mhr-v1/phase3/glb/mhr_face_lod1.glb` (30,758,420 bytes, git-ignored); validator
  `mhr_face_lod1_report.json` = **25/25 PASS** (parity rest 0.0004 mm, jaw 0.0042, look-left 0.0004,
  blink 0.0005, brow-up 0.0004, tongue-out 0.0167 mm; body 1 primitive, 16 donor nodes, 127 joints).

Rebuild order (from `apps/body-lab`):
```powershell
.venv-soma/Scripts/python.exe scripts/mhr/phase3_donors.py
.venv-soma/Scripts/python.exe scripts/mhr/phase3_glb.py
.venv-soma/Scripts/python.exe scripts/mhr/export_mhr_face_anchors.py
.venv-soma/Scripts/python.exe scripts/mhr/gen_canon_mhr_donor_data.py
```
(about 60–90 s; 25/25 GLB checks). Then capture Canon Lab from `apps/humanoit`: `node scripts/qa/_cap_iter.mjs`.

### 3.2 `apps/humanoit` — new official MHR spectral skin adapter

**New file `src/canon-lab/mhr-skin.js`:**
- `mhrOptics(anchor, index)`: computes per-vertex curvature and thickness on the identity-baked MHR rest
  mesh graph. Welds vertices (1e-5 grid), area-weighted normals, unique edges,
  `k = 2·(n·d)/|d|²`, two smoothing passes. **Important unit fix:** positions are metres while the optics
  contract is curvature in **1/mm**, so curvature is multiplied by `0.001`. Output is clamped to
  `k ∈ [0.004, 1.0]` per mm. Thickness is **32 mm** for flat face/torso and blends toward `2/k` only for
  tight curvature (`k > 0.045`, full blend by `0.08`), clamped 1–32 mm. Without the metres→mm factor
  every vertex saturated (`k=1, thickness=1`) and the shader produced grey cheek/neck transmission blobs.
- `MHR_SKIN_LOOK` final tuned look (overrides + `studioLook`):
  ```js
  skin:'#b37f63', skinMelanin:4, skinBlood:36, skinOxygen:73, skinFlush:76, skinMottle:40,
  skinFreckles:8, skinFreckleSize:80, skinFreckleDark:36, skinSpots:4, skinBodySpots:3,
  skinWarmth:0, skinSaturation:95,
  skinTexture:105, skinNormal:185, skinPoreScale:82, skinRoughness:50, skinLines:14, skinDry:12,
  skinCrevice:68, skinGrain:8, skinSpecular:50, skinOil:26, skinZone:36, skinCheekOil:22, skinOilBreak:22,
  skinPatchTone:16, skinPatchFlush:18, skinPatchSize:12,
  lipColor:'#784143', lipLowerColor:'#814947', lipLowerMix:42, lipTint:28, lipGloss:24,
  lipWetness:38, lipFeather:12, lipCorners:60, lipFine:36, lipDefinition:15, lipBounce:0,
  nailColor:'#e6c1b2', nailTint:16
  ```
- `MHR_FACE_MAP = {src:[1.5650,1.5840,1.6236,1.6600], dst:[1.5350,1.5840,1.5980,1.6410], dz:-0.019}`: maps
  the official template face landmark rows onto MHR rows (template eye y=1.598, nose 1.584, mouth 1.535 vs
  MHR eye 1.6236, nose 1.584, mouth 1.565; MHR sits ~19 mm further forward in z).
- `createMhrSkin({portrait, look})`: builds a momentum `body` adapter (`anchor=skin.world`,
  `regions.arms=0`, `regions.shirt=1`, `optics` BufferAttribute), awaits
  `createSurface(body,{studio:true})`, overwrites surface `features` (vec4: lip, inner occlusion, flush,
  nail) and `lipBand` (vec3: mm inside rim, across-lip coordinate, exterior access) from the MHR portrait
  masks. Sets `surface.material.defines.MHR_SKIN = 1`, copies all surface attributes except the four foot
  detail attrs (`footRelief/footField/footVein/footStyle`) onto the GLB geometry, deletes `color`, and
  replaces `mesh.material`. Look sets `shade:'studio', clothing:false, hair:'none', showHair:false,
  stockings:0, light:'nocturne', details:74, faceFidelity:false, mhrFaceMap:MHR_FACE_MAP,
  realisticShading:{portrait:true}`. `apply()` calls `surface.update(look, null, false, undefined,
  undefined)`, forces `studioOpacity=0`, `meshTop=true`, `meshShorts=true` (bare MHR body under skin).
  Returns `{surface, look, apply, mesh, optics}`.

**Official shader/module patches (identity defaults preserve Epic behavior):**
- `src/studio/fabric.js`: `body.optics ?? opticsAttribute(...)`; `MHR_SKIN` preprocessor guards around
  `footRelief` attribute/varying and foot field attrs; conditioned varying assignment block.
- `src/extremities/foot-skin.js`: `#ifndef MHR_SKIN` for foot varyings; under `MHR_SKIN` they are
  `const vec4=0` so foot/hand passes compile to neutral early-outs without extra vertex attributes.
- `src/portrait/complexion.js`: new uniforms `skinFaceSrc`, `skinFaceDst`, `skinFaceZ`;
  `skinFaceY(y)` piecewise landmark remap; `skinFacePoint(p)`; `skinFaceCheekY()` (2.0 when mapped,
  -16.0 default); `complexionRoughness` uses mapped `fp`, disables duct and wet-margin when mapped.
- `src/portrait/periocular.js`: `lidColour` returns `vec3(1.)` when mapped.
- `src/portrait/vermilion.js`: `lipBorder` uses mapped branch with tighter base width `.26` and shorter
  feather ramp; skips high-softness bow diffusion when mapped.
- `src/skin/material.js`: `skinMaterial` owns `skinFaceSrc`/`skinFaceDst`/`skinFaceZ` uniforms;
  `update(look)` reads `look.mhrFaceMap`; `sampleSkin` computes `fp=skinFacePoint(p)`, mapped `q` and
  front in z, and cheek centre via `skinFaceCheekY()`.
- `vite.config.js`: `mhrProofAssets` adds `/studio/momentum.skin` →
  `_ops/proof/mhr-v1/phase1/skin/momentum_editor.skin` and `/studio/momentum.ao` → `momentum_editor.ao`;
  content type `model/gltf-binary` only for `.glb`, otherwise `application/octet-stream`.

**New tooling `scripts/body/pack_mhr_optics.py`:**
- Reads `momentum.fmr` (FMR1 gzip: base cm→mm, UV expansion indices, faces), welds through UV expansion,
  drops degenerate triangles, computes curvature/thickness with the same algorithm, and writes
  `momentum_editor.skin` + neutral `momentum_editor.ao` to
  `_ops/proof/mhr-v1/phase1/skin/`. Verified output line:
  `momentum_editor.skin 75,666 verts, k p50 0.013/mm, thickness p50 32.0 mm`.
- Run from `apps/humanoit`:
  `C:/Users/james/projects/game-dev/projects/human/apps/body-lab/.venv-soma/Scripts/python.exe scripts/body/pack_mhr_optics.py`

### 3.3 `apps/humanoit` — Canon Lab portrait iteration 2 + spectral masks

**`src/canon-lab/mhr-portrait.js`:**
- Iris/eye look retuned: muted gray-green/hazel `eyeColor:'#666a5c'`, `eyeInnerColor:'#876745'`,
  `eyeInnerMix:28`, **`eyeIris:50`** (6.04 mm radius; old 96 drew a 14.6 mm iris that hid sclera),
  `eyePupil:22`, `eyeRing:58`, `eyeVeins:5`, `eyeVesselReach:40`, `eyeFibres:34`, `eyeFractal:44`,
  `eyeCrypts:26`, `eyeFurrows:46`, `eyeRelief:48`, `eyeWetness:72`, `eyeIrisDepth:58`.
- Brow groom: `BROW_LOOK browSoftness:20`; `BROW_ANATOMY_SIDE` changed to thick, low, softly arched
  (`hairGauge:66, hairSpread:50, hairInnerWidth:68, hairMidWidth:50, hairOuterWidth:18, hairHead:-30,
  hairPeak:14, hairApex:0, hairBend:0, hairFan:6, hairStart:-55, hairEnd:-12, hairTail:18, hairBrush:8`);
  `BROW_SHIFT = [0, 0.0126, 0]` (was 0.0252, which floated brows high); brow material colour
  `[0.050, 0.030, 0.019]`; brow mesh `castShadow=false`. Adds `buildBrowTintSamples()` using official
  `browSection` for a soft brow powder fill under the fibres.
- Lashes: material opacity `0.83 → 0.74`; lash mesh `castShadow/receiveShadow=false`.
- Eye socket lining + caruncle: new convex-hull 5-row funnel `MHR_Portrait_Socket_<side>` bridging the
  MHR almond rim to the anatomical globe; row colours go lid line → wet conjunctiva → lighter pink
  caruncle at the inner canthus; mesh follows face morphs via nearest-skin-vertex bindings and is fixed
  to the head (does not rotate with gaze). `createMhrEyes` now takes `headMatrixInverse` and `skin`;
  donor eye and lash meshes no longer cast/receive shadows.
- `decorateSkin` now produces official spectral masks in addition to legacy clay vertex tints:
  - `features = (lip, inner occlusion, vascular flush, nail)`, `lipBand = (mm inside outer lip rim,
    signed across-lip, exterior access)`.
  - Lip mask follows `anchors.mouth.curve`; centre heights upper 9.6 mm / lower 12.6 mm, tapers
    `u^1.70` / `u^1.85`; continuous `lipBand` in a generous neighbourhood (initialized -24, edge clamped
    to -14 instead of a -24 cliff) so LOD1 3–5 mm triangles do not get stair-step colour blocks.
  - Vascular flush remapped to MHR midface: cheek (38,2) weight .84, nose (5,-17) .61, tear trough (18,18)
    .40, summed/clamped in `features.z`.
  - Brow powder tint sampled along official brow spine (`browTintVerts`).
  - Nail mask from official nail formula goes to `features.w` (and still tints legacy vertex colour).
  - Clay fallback skin colour changed to `0.50/0.265/0.135` (warm tan); legacy lip/nail vertex tints
    kept only for the clay fallback path.
  - Intra-oral materials retuned for NoToneMapping to avoid clipping: `DonorTeeth 0.66/0.61/0.52` rough
    0.30, emissive 0.010/0.009/0.007; `DonorGum 0.30/0.09/0.10` rough 0.55; `DonorTongue
    0.42/0.155/0.15` rough 0.48; `DonorMucosa 0.10/0.028/0.03` rough 0.75; low emissives as in file.
  - Returns `{lipVerts, nailVerts, browTintVerts, nailMask:null, features, lipBand, world, count}`;
    `createMhrPortrait` now also returns `skin`.

**`src/canon-lab/main.js`:**
- Imports `createMhrSkin` and `makeLight`; renderer `NoToneMapping`, exposure `1.0` (was ACES 1.05).
- Replaces the hand-rolled hemisphere/key/fill/rim lights with official `makeLight(scene)`; removes the
  `GridHelper`.
- After `createMhrPortrait`, tries `mhrSkin = await createMhrSkin({portrait: portraitRuntime})` and
  `light.setMood(mhrSkin.look.light, mhrSkin.look)`; on throw logs
  `official spectral skin unavailable; keeping clay proof material` and keeps the clay fallback.
- Exposes `skin` and `light` on `window.__canon`.

### 3.4 Docs / proof artifacts
- This handoff: `apps/humanoit/docs/handoff/2027-01-01-mhr-iteration2-spectral-skin.md`
  (untracked in the `apps/humanoit` repo; visible to git and intended to be committed there).
- `apps/humanoit/docs/canon-v2.md`: added current Iteration 2 + spectral-skin section; earlier First Look
  section is retained as history and marked superseded.
- Local ignored roadmaps/proofs (not committed): `_ops/roadmaps/mhr-gnm-canon-stack.md` §16,
  `_ops/proof/mhr-v1/phase3/phase3_summary.md` final section, official editor proof screenshots above.

---

## 4. Known issues / not verified

1. **Jaw-open mouth artifact (pre-existing, still open):** at `setJaw(1)`, a small stray lip-coloured
   blob + white chip appears on the chin-left; `jaw 0.8 + tongue-out` shows a smaller version. Likely a
   lip mask / body vertex hidden behind the lower lip at rest, or a donor strip, now more obvious with the
   spectral lip shading. Not fixed. See `_ops/proof/mhr-v1/phase3/plates/_inspect/i2_mouth_jaw10.png` and
   `i2_mouth_tongue.png`.
2. **Official editor Momentum is raw MHR only:** no lips/eyes/brows/lashes donor masks; closed eyelids and
   one-piece suit. Only skin optics/spectral material is wired there. Editor defaults to Clay until
   **Full** is clicked.
3. **Full-face skin still somewhat smooth/mannequin-ish at distance:** MHR LOD1 body is 19,455 verts,
   36,736 tris, 117 morphs; no hair/outfit/material layer yet. Close-ups show pores/fine lines/lip film.
   Do not overclaim 10/10.
4. **Simple donor materials:** teeth/tongue/gums are plain tuned MeshStandard materials, not high-end
   anatomical shaders. Eye caruncle/sclera remain polish items.
5. **Stale tests/QA (must update before commit):**
   - `tests/rig/canon-mhr-donors.test.mjs:202-203` currently expects `identity_20 === -0.8` and
     `identity_39 === 0.8`; actual data is **-1.5** and **1.4** (`identity_00 -0.85` passes). This is the
     one failing test (10/11).
   - `scripts/qa/canon-mhr-face.mjs:103` has the same wrong `-0.8 / 0.8` identity check. Line 106
     `lookSkinVertexColors` still requires `bodyMaterial === 'MHR_Clay_Proof'` and body vertex colours;
     the body material is now the official spectral surface (and `color` attribute is deleted by
     `createMhrSkin`), so this check is stale. Replace with spectral assertions: `window.__canon.skin`
     exists, material has `defines.MHR_SKIN`, material name is not `MHR_Clay_Proof`, body has no
     `color` attribute, `skin.look.shade === 'studio'`, `skin.look.realisticShading.portrait === true`,
     `skin.look.mhrFaceMap` present; update plate notes/count if needed.
   - `scripts/qa/canon-mhr-face.mjs` and `scripts/qa/canon-mhr.mjs` were **not** re-run after the
     spectral switch; treat old 21/21 / 12/12 claims as pre-spectral history until rerun.
   - Possibly other identity/refit expectations in test files — grep for `-2.1`, `2.2`, `0.947`, `30.94`.
6. **Docs still stale in places:** old `canon-v2.md` First Look section contains pre-iteration-2 identity,
   donor refit, eye and lip-mask numbers (now historical). `_ops` roadmap/phase summary were updated for
   this handoff, but any README/architecture references to old first-look numbers should be checked.

---

## 5. Next steps (in order)

1. **Cleanup (before committing):**
   - Delete temp scripts in `apps/humanoit/scripts/qa/`: `_cap_iter.mjs`, `_dbg_lip.mjs`,
     `_dbg_mouth.mjs`, `_dbg_mouth2.mjs`, `_editor_probe.mjs` … `_editor_probe7.mjs`,
     `_skin_optics.mjs`, `_skin_probe.mjs`, `_skin_tune.mjs`, `_skin_tune2.mjs`,
     `_skin_tune3.mjs`. Decide whether the working 17-plate capture belongs in a tracked QA script
     (e.g. extend `canon-mhr-face.mjs`) or is dropped; do not commit `_cap_iter.mjs` as-is.
   - Delete stale ignored `_ops/proof/mhr-v1/phase1/skin/mhr_lab_lod1.skin` (38,910 bytes); keep
     `momentum_editor.skin`/`.ao`.
   - Do not delete/commit `apps/body-lab/models/` (HF LLM2Vec/llama files).
2. **Fix stale test/QA expectations** from §4.5 and rerun:
   ```powershell
   # from apps/humanoit
   node --test --test-concurrency=1 tests/kernel/*.test.mjs
   node --test tests/rig/canon-mhr-donors.test.mjs
   node --test tests/rig/*.test.mjs
   node scripts/qa/canon-mhr-face.mjs
   node scripts/qa/canon-mhr.mjs http://127.0.0.1:5848/canon-lab.html
   ```
   (QA default port is 5872; active server is 5848 — pass the URL explicitly. Running face QA rewrites
   `_ops/proof/mhr-v1/phase3/reports/canon_face_qa.json` and plates; review the regenerated plates.)
3. **Diagnose/fix jaw-open stray chin blob** if pursuing mouth polish: isolate body-only vs donor layer,
   inspect `features`/`lipBand` on vertices behind lower lip at rest and under jaw morph; compare clay
   fallback vs spectral. Record plate proof after any fix. Do not hand-roll new retarget math; keep it
   within the existing MHR mask/donor pipeline.
4. **Optional visual polish (do not restart shape route):** eye socket/caruncle/sclera, intra-oral
   materials, brow fill, high-frequency skin detail given LOD1 density. Every close-up change needs a new
   Playwright capture.
5. **Commit locally only (no push):**
   - `apps/body-lab`: 4 MHR scripts (`mhr_look.py`, `phase3_donors.py`, `phase3_glb.py`,
     `export_mhr_face_anchors.py`). Exclude `models/`.
   - `apps/humanoit`: 13 tracked modified files + new `src/canon-lab/mhr-skin.js`,
     `scripts/body/pack_mhr_optics.py`, revised `docs/canon-v2.md`, and this handoff doc under
     `docs/handoff/`; exclude all `scripts/qa/_*.mjs` and proof/GLB artifacts.
   - Do **not** force-add new files under `projects/human/` to the parent `game-dev` repo (new files there
     are ignored by its `.gitignore`; existing human docs are tracked only historically). Keep the handoff
     in `apps/humanoit/docs/handoff/`.
   - Verify `git status` after commit has no `_ops`, `*.glb`, `models/`, temp scripts, or private
     `~/Humanoit` packages.
6. **Update any remaining stale docs** (README/architecture references) to point at this handoff and the
   current `canon-v2.md` section.

---

## 6. Reproduce / operate

### Start server
```powershell
cd C:/Users/james/projects/game-dev/projects/human/apps/humanoit
npx vite --port 5848 --strictPort
```
`http://127.0.0.1:5848/canon-lab.html` (Canon Lab proof), `http://127.0.0.1:5848/editor.html` (official editor).

### Official editor Momentum verification
1. Open `/editor.html`; wait for `.pg-project-tab-name`.
2. Click `button.file-menu` → text **Change body engine** → `dialog[open] button` containing
   **Momentum**; wait ~10–15 s for load.
3. Click toolbar button with exact text **Full** (not Clay). Project tab label stays `Petite 01` while
   title becomes `Untitled`; controls show `Global / Torso`.
4. Optional: crop `<select>` containing option value `head` → Head view.
5. Requires `momentum_editor.skin/.ao` present and Vite serving `/studio/momentum.skin` + `.ao`; if Vite
   config changed, restart server. First Momentum attempt failed with
   `Skin optics data does not match momentum mesh` when `.skin` length/size was wrong; current
   151,332-byte pair loads cleanly.

### Canon Lab Playwright capture conventions
- `chromium.launch({channel:'chrome', headless:true, args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})`
- hide `.cl-panel,.cl-readout,.cl-load`; uncheck `#cl-skel/#cl-alive/#cl-body` via DOM `.click()`;
  set `#cl-take` to `off` and dispatch `change`; `orbit.enableDamping=false`; camera helper targets/scene
  coordinates in metres as in `_cap_iter.mjs` (currently the only working copy of the 17-plate script).
- Current scripts use `http://127.0.0.1:5848/canon-lab.html`; QA script defaults to 5872.

### Key paths
- MHR spectral adapter: `apps/humanoit/src/canon-lab/mhr-skin.js`
- MHR masks/donors runtime: `apps/humanoit/src/canon-lab/mhr-portrait.js`, `src/rig/canon-mhr-donors.js`
- Lab wiring/lights: `apps/humanoit/src/canon-lab/main.js`, `src/studio/rig-light.js`
- Official shader surface: `apps/humanoit/src/studio/fabric.js`, `src/skin/material.js`,
  `src/portrait/complexion.js`, `src/portrait/periocular.js`, `src/portrait/vermilion.js`,
  `src/extremities/foot-skin.js`
- Momentum optics generator: `apps/humanoit/scripts/body/pack_mhr_optics.py`
- Momentum package: `apps/humanoit/scripts/body/pack.py`; output
  `~/Humanoit/PrivateAssets/Epic/Addons/body/momentum.fmr`
- Identity/look/warp: `apps/body-lab/scripts/mhr/mhr_look.py`
- Donor/GLB/anchor builders: `apps/body-lab/scripts/mhr/phase3_donors.py`, `phase3_glb.py`,
  `export_mhr_face_anchors.py`, `gen_canon_mhr_donor_data.py`
- Proof plates: `_ops/proof/mhr-v1/phase3/plates/_inspect/i2_*.png`; official editor:
  `_ops/proof/mhr-v1/phase1/plates/official_editor_momentum_*.png`
- Reports: `_ops/proof/mhr-v1/phase3/glb/mhr_face_lod1_report.json` (25/25),
  `_ops/proof/mhr-v1/phase3/glb/mhr_face_lod1_donors.json`
- Tuning scratch outside repo: `C:/tmp/skin_tune/`, `C:/tmp/editor_probe/`.

---

## 7. Critical contract reminders for the next session

- `mhrOptics` curvature is **1/mm**; `anchor` is metres. Keep the `* 0.001` conversion. Thickness is mm
  (max 32) and must stay flat/thick on broad cheeks/torso; only high curvature thins tissue.
- Skinned MHR body needs 5 base attrs + skinning and must stay within the 16-attribute WebGL limit, hence
  the `MHR_SKIN` define removing foot/hand detail attrs. Do not add another custom attribute without
  dropping one.
- The GLB body morph convention is linear: identity targets were re-baked around `W(look)` and
  expression targets around `W(look)+d`; keep Python `_look_rest_mod` and `phase3_glb.py` in sync if
  changing `face_warp` or `LOOK_FACE`.
- `mhrFaceMap` defaults to identity for non-MHR/Epic shader paths; do not break identity defaults when
  editing `complexion.js`/`material.js`/`vermilion.js`.
- `MHR_SKIN_LOOK` final values above were selected after inspecting tuning plates `T*/L*/M*` in
  `C:/tmp/skin_tune/`; do not casually revert to the earlier paler/pinker values.
