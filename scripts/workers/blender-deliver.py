"""Blender delivery worker (U6): import a delivery GLB and export USD/UsdSkel
with MaterialX, FBX and BVH. Run headless:

  blender --background --factory-startup --python scripts/workers/blender-deliver.py -- \
    --input character.glb --out-dir ./delivery --formats usd,fbx,bvh

Writes a JSON report (blender-delivery-report.json) with per-format sizes and
loss notes. Model files stay local; nothing is committed from this script.
"""
import argparse
import json
import os
import sys

import bpy


def parse_args(argv):
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--formats", default="usd,fbx,bvh")
    parser.add_argument("--action", default="")
    return parser.parse_known_args(argv)[0]


def main():
    args = parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    os.makedirs(args.out_dir, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=args.input)
    report = {
        "blender": bpy.app.version_string,
        "input": os.path.basename(args.input),
        "objects": len(bpy.data.objects),
        "armatures": len([o for o in bpy.data.objects if o.type == "ARMATURE"]),
        "actions": [a.name for a in bpy.data.actions],
        "formats": {},
    }
    formats = {part.strip() for part in args.formats.split(",") if part.strip()}
    if "usd" in formats:
        path = os.path.join(args.out_dir, "character.usdc")
        bpy.ops.wm.usd_export(
            filepath=path,
            export_meshes=True,
            export_armatures=True,
            export_shapekeys=True,
            export_animation=True,
            export_materials=True,
            generate_materialx_network=True,
            export_normals=True,
            export_uvmaps=True,
            convert_orientation=True,
        )
        report["formats"]["usd"] = {"file": os.path.basename(path), "bytes": os.path.getsize(path)}
    if "fbx" in formats:
        path = os.path.join(args.out_dir, "character.fbx")
        bpy.ops.export_scene.fbx(
            filepath=path,
            use_selection=False,
            use_armature_deform_only=True,
            bake_anim=True,
            bake_anim_use_all_actions=True,
        )
        report["formats"]["fbx"] = {"file": os.path.basename(path), "bytes": os.path.getsize(path)}
    if "bvh" in formats:
        action_name = args.action or (bpy.data.actions[0].name if bpy.data.actions else "")
        armature = next((o for o in bpy.data.objects if o.type == "ARMATURE"), None)
        if action_name and armature:
            action = bpy.data.actions.get(action_name)
            if armature.animation_data is None:
                armature.animation_data_create()
            armature.animation_data.action = action
            bpy.context.view_layer.objects.active = armature
            armature.select_set(True)
            path = os.path.join(args.out_dir, action_name + ".bvh")
            bpy.ops.export_anim.bvh(filepath=path, global_scale=1.0, frame_start=0, frame_end=120, root_transform_only=False)
            report["formats"]["bvh"] = {"file": os.path.basename(path), "bytes": os.path.getsize(path), "action": action_name}
        else:
            report["formats"]["bvh"] = {"error": "no action or armature in scene"}
    with open(os.path.join(args.out_dir, "blender-delivery-report.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, indent=2)
    print("BLENDER_DELIVERY", json.dumps(report["formats"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
