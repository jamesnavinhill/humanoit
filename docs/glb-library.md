# Local GLB character library

The **Local GLB** body engine (engine id `glb`) is an additional Humanoit
runtime for standalone rigged GLB characters stored in a private local
library. It sits beside MetaHuman, Momentum, Genesis 9 and DAZ Studio and does
not use a Companion package: each character keeps its own skeleton, authored
materials and textures, embedded morph targets and animation clips.

Nothing in the library is committed to source, bundled in web builds or
included in Companion installers. Keep only characters you are authorized to
use; the character records carry their own credits and terms.

## Requirements

- The local editor backend (`npm run dev:backend`) serving `/api/humanoit/glb`.
- A character pack folder with `record.json`, `character.glb` and an optional
  `thumb.png` (384 × 384 preset preview).

`HUMANOIT_GLB_ROOT` overrides the library folder for development and tests.

## Library layout

```
~/Humanoit/PrivateAssets/Bridge/Glb/
  characters/<id>/
    character.glb     rigged model, embedded textures, morph targets and clips
    record.json       verified metadata and morph/clip catalog
    thumb.png         optional preset card image
```

`<id>` must match `^[a-z0-9][a-z0-9._-]{0,63}$`. The library validates every
record on each read:

- `version` is `1`, `id` matches the folder name and `name` is 1–80 characters.
- `glb` names `character.glb` with its exact byte count and SHA-256. The GLB is
  re-hashed on every served request and symlinks are rejected.
- `morphs` lists up to 1024 entries. Each entry has a safe target name
  (`^[A-Za-z0-9_]{1,90}$`), `group`, display `label`, and finite
  `min`/`max`/`step` with `min < max` and `step > 0`. Groups drive the UI:
  `Body`, `Identity`, `Expression` and `Tongue`.
- `clips` optionally lists up to 64 embedded animation clips
  (`{ name, duration?, loop? }`).
- `description` (600 characters max), `variant`, `stats` and `credits` are
  optional metadata displayed or carried in the manifest.

Only `character.glb` and `thumb.png` are served; `record.json` is available
through the manifest.

## Install a character pack

```sh
node scripts/glb-library.mjs list
node scripts/glb-library.mjs install <character-dir> [--replace]
```

`install` validates `record.json`, checks that `character.glb` matches its
recorded bytes and SHA-256, then copies the pack into the library. Installing
an existing id requires `--replace`; replacement is staged and swapped in only
after every file is copied. `list` prints the install location and each safe id.

For the local Liminara lineup, `../gnm-web` stages the packs under
`../body-lab/out/liminara/pack/`:

```sh
cd ../gnm-web
npm run optimize:liminara
cd ../humanoit
node scripts/glb-library.mjs install ../body-lab/out/liminara/pack/base_female_1k --replace
node scripts/glb-library.mjs install ../body-lab/out/liminara/pack/base_female_1k_gnm --replace
```

## Using the Local GLB engine

Choose **Humanoit menu → Change body engine → Local GLB**, or open
`editor.html?engine=glb&preset=<id>`.

- **Presets** lists the library characters with their thumbnails. **Refresh
  library** rereads the library without discarding the open character.
- **Body** shows the record's `Body` morphs and **Reset body**.
- **Face → Identity** groups the `Identity` morphs (Head, Eyes, Teeth, Other)
  with a parameter chooser, strength slider, active chips and **Reset
  identity**. **Face → Expression** exposes the `Expression` chooser, active
  chips, tongue sliders and **Reset expression**.
- **Style → Skin** grades the authored skin maps (five tone presets plus tone,
  warmth, saturation and gloss). **Style → Scene** switches the studio light,
  wireframe and floor shadow.
- **Pose** lists the record's embedded clips (or the GLB's clips when the
  record omits them) with **Play**, **Pause** and **Rest pose**.

Panel state lives in `s.glb` (`character`, `morphs`, `motion`, and
`look.skin`). Undo/Redo, Reset tab, project save/reopen and the editable
project ZIP carry `engine: "glb"` and `s.glb`; **Export** offers the editable
project and viewport PNG.

## Local reference lineup

The two characters installed on this machine for verification are built by
`body-lab/scripts/build_liminara.py` and never committed:

| Character | Meshes | Bones | Triangles | Materials / textures | Morphs | Embedded clip |
| --- | --- | --- | --- | --- | --- | --- |
| Base Female 1k | 25 | 188 | 203,937 | 24 / 70 | none | Sexy Poses (8 s) |
| Base Female 1k GNM | 19 | 188 | 238,575 | 22 / 64 | 321 (253 identity + 63 expression + 5 tongue) | Sexy Poses (8 s) |

The source is the Sketchfab **Base Female Character** by BlackProject
(CC-BY-4.0); the GNM variant uses Google's **GNM v4** head/neck (Apache-2.0),
welded at the mid-neck to the smoothly expanded 1k torso neck into one
continuous `GNM_Head` mesh exposed as five material primitives (`GNM Head`,
`GNM Upper Teeth`, `GNM Lower Teeth`, `GNM Tongue` and the reused 1k `Torso`
material). The four GNM components each have their own UV atlas and real
basecolor, ORM and tangent-normal maps projected from the character's own
Face/Lips/Ears/EyeSocket/Mouth/Torso/Teeth/Mouth surfaces. Both GLBs rescale
the embedded clip's `hip_03` translation track from source centimetres into
metres. Credits travel in each record and `CREDITS.md` in the build output.

## Limits

- The routes run on the Vite dev backend; the static web build and Companion
  service-worker allowlist do not serve local GLB files yet.
- The runtime edits morph values, skin grade, studio look and embedded clip
  playback. It does not author poses/clips, retarget motion or export a rigged
  GLB yet (project + viewport PNG only).
- `record.json` morph names and limits must match the GLB targets; unknown
  targets are ignored by the figure loader.
- Tests use synthetic temporary fixtures (`tests/glb/*.test.mjs`). Keep real
  character files in the private library only.

## Verification

```sh
node --test tests/glb/*.test.mjs
node scripts/qa/glb.mjs          # Vite dev backend + installed characters
npm run test:glb
```

The unit suite covers record validation, verified file serving, tamper
rejection and `s.glb` state/reset (9/9 tests). The browser QA covers both
Liminara characters, thumbnails, clip playback and rig height in metres,
skin/scene controls, GNM identity and expression morphs, export menu, the
five-engine dialog, PNG capture, project ZIP and saved-project reload (43/43
checks).
