"""Humanoit DAZ character bridge - Blender conversion step.

Called by scripts/daz-bridge.mjs:
  blender -b --factory-startup --python convert.py -- <input.fbx> <output.glb> <stats.json>

Imports the Daz Studio FBX export with Blender's own FBX importer, prunes
empty shape keys, normalises morph target names and exports one web GLB with
skinning, morph targets and embedded textures. Written stats feed bridge.json.
"""
import bpy
import json
import re
import sys
from pathlib import Path
from mathutils import Vector

try:
    import numpy as np
except ImportError:  # bundled Blender Python always ships numpy
    np = None


def canonical_morph(name: str) -> str:
    return name.rsplit("__", 1)[-1] if "__" in name else name


def prune_and_rename_shape_keys(obj):
    keys = obj.data.shape_keys
    if not keys:
        return []
    blocks = list(keys.key_blocks)
    if len(blocks) < 2:
        return []
    basis = blocks[0]
    if np is not None:
        base = np.empty(len(basis.data) * 3, dtype=np.float32)
        basis.data.foreach_get("co", base)
        base = base.reshape((-1, 3))
    else:
        base = [tuple(p.co) for p in basis.data]
    names = []
    for block in blocks[1:]:
        if np is not None:
            co = np.empty(len(block.data) * 3, dtype=np.float32)
            block.data.foreach_get("co", co)
            diff = np.abs(co.reshape((-1, 3)) - base)
            empty = bool((diff > 1e-5).sum() == 0)
        else:
            empty = all(abs(c - b) <= 1e-5 for p, b in zip((tuple(q.co) for q in block.data), base) for c, b in zip(p, b))
        if empty:
            obj.shape_key_remove(block)
        else:
            names.append((block, canonical_morph(block.name)))
    for block, new_name in names:
        if block.name != new_name:
            block.name = new_name
        block.value = 0.0
    return [obj.data.shape_keys.key_blocks[i].name for i in range(1, len(obj.data.shape_keys.key_blocks))]


def normalize_materials():
    """Daz Studio's FBX materials arrive as Phong/FBX shaders with metallic 1
    in Blender's importer. Convert them to plain PBR: non-metal, restrained
    specular, opaque irises and clear cornea/tear layers, matte lashes/brows."""
    for mat in bpy.data.materials:
        if not mat.use_nodes or not mat.node_tree:
            continue
        principled = next((node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED"), None)
        if principled is None:
            continue
        tree = mat.node_tree

        def set_input(name, value, force=False):
            socket = principled.inputs.get(name)
            if socket is None:
                return
            if socket.is_linked:
                if not force:
                    return
                for link in list(socket.links):
                    tree.links.remove(link)
            socket.default_value = value

        set_input("Metallic", 0.0, force=True)
        set_input("Specular IOR Level", 0.5)
        name = mat.name or ""
        if re.match(r"^Eye (Left|Right)$", name):
            set_input("Roughness", 0.25)
            set_input("Alpha", 1.0, force=True)
            if hasattr(mat, "blend_method"):
                mat.blend_method = "OPAQUE"
            if hasattr(mat, "surface_render_method"):
                mat.surface_render_method = "DITHERED"
        elif name.startswith("EyeMoisture"):
            set_input("Roughness", 0.06)
            set_input("Alpha", 0.12)
            if hasattr(mat, "blend_method"):
                mat.blend_method = "BLEND"
        elif name.startswith("Tear"):
            set_input("Roughness", 0.08)
        elif re.match(r"^(Eyelashes|Eyebrows)", name):
            set_input("Roughness", 0.8)
        elif re.match(r"^(Head|Body|Arms|Legs|Fingernails|Toenails|Mouth|Mouth Cavity|Teeth)$", name):
            set_input("Roughness", 0.62)
        elif name.startswith("Eye"):
            set_input("Roughness", 0.2)


def main():
    argv = sys.argv
    if "--" not in argv:
        raise SystemExit("convert.py needs -- <fbx> <glb> <stats.json>")
    args = argv[argv.index("--") + 1:]
    if len(args) < 3:
        raise SystemExit("convert.py needs -- <fbx> <glb> <stats.json>")
    fbx_path, glb_path, stats_path = args[0], args[1], args[2]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    result = bpy.ops.import_scene.fbx(filepath=fbx_path)
    if "FINISHED" not in result:
        raise SystemExit("Blender could not import " + fbx_path)
    bpy.context.view_layer.update()
    normalize_materials()

    meshes = []
    morph_meshes = {}
    triangles = 0
    materials = []
    world_min = [float("inf")] * 3
    world_max = [float("-inf")] * 3
    bones = 0
    for obj in bpy.data.objects:
        if obj.type == "ARMATURE":
            bones += len(obj.data.bones)
        if obj.type != "MESH":
            continue
        morphs = prune_and_rename_shape_keys(obj)
        for name in morphs:
            morph_meshes.setdefault(name, []).append(obj.name)
        mesh = obj.data
        mesh.calc_loop_triangles()
        tri_count = len(mesh.loop_triangles)
        triangles += tri_count
        mats = [slot.material.name if slot.material else None for slot in obj.material_slots]
        for name in mats:
            if name and name not in materials:
                materials.append(name)
        for corner in obj.bound_box:
            v = obj.matrix_world @ Vector(corner)
            for axis in range(3):
                world_min[axis] = min(world_min[axis], v[axis])
                world_max[axis] = max(world_max[axis], v[axis])
        meshes.append({
            "name": obj.name.replace(".Shape", ""),
            "object": obj.name,
            "vertices": len(mesh.vertices),
            "triangles": tri_count,
            "materials": [name for name in mats if name],
            "morphs": morphs,
        })

    if not meshes:
        raise SystemExit("No meshes found in " + fbx_path)

    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        export_apply=False,
        export_yup=True,
        export_animations=False,
        export_morph=True,
        export_morph_normal=False,
        export_cameras=False,
        export_lights=False,
        export_tangents=False,
        export_image_format="AUTO",
        use_selection=False,
    )

    stats = {
        "bones": bones,
        "triangles": triangles,
        "vertices": sum(item["vertices"] for item in meshes),
        "meshes": meshes,
        "materials": materials,
        "images": len([image for image in bpy.data.images if image.type == "IMAGE" and image.size[0] > 0]),
        "morphs": sorted(morph_meshes.keys()),
        "bounds": {"min": world_min, "max": world_max},
        "blender": bpy.app.version_string,
        "glbBytes": Path(glb_path).stat().st_size,
    }
    Path(stats_path).write_text(json.dumps(stats, indent=2), encoding="utf-8")
    print("DAZ_BRIDGE_CONVERTED", len(meshes), "meshes,", len(stats["morphs"]), "morphs,", stats["glbBytes"], "bytes")


main()
