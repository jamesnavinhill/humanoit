# DAZ character bridge

The **DAZ Studio** body engine is an additional Humanoit runtime fed by the local DAZ character bridge. It sits beside MetaHuman, Momentum and Genesis 9 and does not use the Genesis 9 pack: characters are exported directly from Daz Studio with Daz Studio's own FBX exporter, converted to a web GLB with Blender, and served from a private local library.

Nothing exported through the bridge is committed to source, bundled in web builds or included in Companion installers. Daz Studio content stays on your computer under the DAZ EULA.

## Requirements

- Daz Studio 6 with its built-in FBX exporter (tested with 6.26). Set `HUMANOIT_DAZ_STUDIO` to `DAZStudio.exe` if it is not in the standard `DAZ 3D/DAZStudio6` folder.
- Blender 4.4 or newer. `HUMANOIT_BLENDER` overrides the Blender found automatically (for example `~/.local/apps/blender-4.4.3-windows-x64/blender.exe`).
- The local editor backend (`npm run dev:backend`) serving `/api/humanoit/daz`.
- A DAZ content library with the characters you want to bridge.

Run `node scripts/daz-bridge.mjs doctor` to check the tools, the library script folder and the current character count.

## Bridge a character from the command line

```sh
node scripts/daz-bridge.mjs export \\
  --preset "<DAZ library>/People/Genesis 9/Characters/Kat for Genesis 9.duf" \\
  --name Kat --id kat
```

The command starts Daz Studio headlessly, loads the preset, exports the figure into the bridge inbox and converts it with Blender into the private bridge library:

```
~/Humanoit/PrivateAssets/Bridge/Daz/
  inbox/                     raw Daz Studio FBX exports + textures + export.json
  characters/<id>/
    character.glb            skinned multi-mesh character with embedded textures and morph targets
    bridge.json              verified metadata served to the editor
```

Add `--with <file.duf>` for extra presets merged onto the figure before export (materials, hair, clothing). Repeat it for each preset, in order:

```sh
node scripts/daz-bridge.mjs export \\
  --preset "<...>/Kat for Genesis 9.duf" \\
  --with "<...>/Kat G9 All MAT.duf" \\
  --with "<...>/G9 Base Shirt.duf" \\
  --name Kat --id kat
```

Options:

| Option | Purpose |
| --- | --- |
| `--preset <file.duf>` | Character preset or saved Daz scene to load. Required. |
| `--with <file.duf>` | Extra preset(s) merged onto the active figure before export. |
| `--name <Name>` | Display name in Humanoit (defaults to the preset name). |
| `--id <slug>` | Stable character id (defaults to the slug of the name). Existing ids are replaced on success. |
| `--figure <node>` | Export a named figure instead of the selected/first figure. |
| `--morphs default\|none\|<file>` | Morph rules exported as glTF morph targets. `default` exports the official G9 body proportions/shapes and core FACS expression units. |
| `--keep-source` | Keep the raw inbox export after conversion. |

Exporting the same `--id` again replaces the character after a successful conversion. The editor picks up the change on **Presets → Refresh bridge** or reopen.

## Export from Daz Studio itself

```sh
node scripts/daz-bridge.mjs install-script
```

This installs **Export Character to Humanoit** into the DAZ library script folder (`Scripts/Humanoit/Export Character to Humanoit.dsa`). In Daz Studio, load and dress a character, select it, then run the script from the Scripts menu. It exports the current scene's figures with the same rules into the bridge inbox. Convert pending inbox exports with:

```sh
node scripts/daz-bridge.mjs process
node scripts/daz-bridge.mjs list
```

## Using the DAZ Studio engine

Choose **Humanoit menu → Change body engine → DAZ Studio**, or open `editor.html?engine=daz&preset=<id>`.

- **Presets** lists the characters in the bridge library. **Refresh bridge** re-reads the library without losing the open character. Opening a card loads that character into the runtime.
- **Body** shows the exported official G9 body proportions and body shape morphs. **Face** shows the exported FACS expression units with a parameter chooser and active-expression chips.
- **Style → Skin** grades the Daz skin maps (tone, warmth, saturation, gloss). **Style → Scene** switches the studio light, wireframe and floor shadow.
- Undo, Reset tab and per-panel Reset work on `s.daz` (selected character, morph values, skin grade). Projects save and reopen with `engine: "daz"`; Export offers the editable project and a viewport PNG.

## What the conversion does

1. **Daz Studio** (`scripts/daz-bridge/export_character.dsa`) loads the preset, locates the figure, merges any `--with` presets, and runs Daz Studio's native `DzFbxExporter` with figure geometry, skeleton and skin weights, copied textures and the requested morph rules. It writes `character.fbx`, `character.images/` and `export.json`.
2. **Blender** (`scripts/daz-bridge/convert.py`) imports that FBX with Blender's FBX importer, removes empty shape keys, normalises morph names, turns the FBX materials into plain PBR (non-metal, opaque irises, clear cornea/tear layers), and exports `character.glb` with skinning, morph targets and embedded textures.
3. **Bridge library** (`services/daz-bridge.mjs`) stores `character.glb` with a SHA-256 digests in `bridge.json`. `services/daz-service.mjs` serves `status`, `manifest` and verified files to the editor; `HUMANOIT_DAZ_ROOT` overrides the bridge folder for development and tests.

## Limits

- The daz routes run on the Vite dev backend; the static web build and Companion service-worker allowlist do not serve bridge files yet.
- Daz Studio's FBX exporter carries mesh hair caps and card hair, not dForce strand geometry; strand hair remains a Daz Studio viewport feature.
- The runtime edits exported morph targets, skin grade, lighting and viewport modes. It does not run Daz Studio pose, simulation or grooming.
- One figure per export is the supported workflow; `--with` presets and saved Daz scenes cover materials, hair and clothing.
