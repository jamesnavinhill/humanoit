"""GNM-Studio photo-fit worker (M2): runs the hosted cpuai/GNM-Studio fit
through gradio_client and downloads the outputs. Writes a fit-input JSON
(kernel shape) + the fitted GLB + OpenXR blendshapes into --out.

  python scripts/workers/gnm-studio-fit.py --image portrait.png --out ./fit --preset balanced --refine
"""
import argparse
import hashlib
import json
import os
import shutil
import sys

import numpy as np
from gradio_client import Client, handle_file


def rotation_vector_to_matrix(vec):
    """Axis-angle rotation vector -> 3x3 rotation matrix (Rodrigues)."""
    theta = float(np.linalg.norm(vec))
    if theta < 1e-12:
        return [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]]
    axis = vec / theta
    k = np.array([[0.0, -axis[2], axis[1]], [axis[2], 0.0, -axis[0]], [-axis[1], axis[0], 0.0]])
    mat = np.eye(3) + np.sin(theta) * k + (1.0 - np.cos(theta)) * (k @ k)
    return [[float(v) for v in row] for row in mat]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--image", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--preset", default="balanced", choices=["fast", "balanced", "official"])
    parser.add_argument("--glr", default="vit_large", choices=["vit_large", "edge_xxs"])
    parser.add_argument("--refine", action="store_true")
    parser.add_argument("--fit-steps", type=int, default=800)
    parser.add_argument("--render-mode", default="standard")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)
    client = Client("cpuai/GNM-Studio")
    result = client.predict(
        image_path=handle_file(args.image),
        preset_tier=args.preset, glr_preset=args.glr, detector_type="iterative",
        refine=args.refine, fit_steps=args.fit_steps, render_mode=args.render_mode,
        show_uncertainty=True, id_prior_w=0.001, expr_prior_w=0.05, pose_prior_w=0.1,
        lang_choice="English", api_name="/reconstruct_single_image",
    )
    glb_path = next(p for p in result if isinstance(p, str) and p.endswith(".glb"))
    downloads = next(item for item in result if isinstance(item, list))
    by_suffix = {}
    for path in downloads:
        by_suffix.setdefault(os.path.splitext(path)[1].lower(), path)
    dest_glb = os.path.join(args.out, "gnm_head.glb")
    shutil.copyfile(glb_path, dest_glb)
    mesh = {
        "sha256": hashlib.sha256(open(dest_glb, "rb").read()).hexdigest(),
        "bytes": os.path.getsize(dest_glb),
        "name": "gnm_head.glb",
    }
    fit_input = {"mesh": mesh, "source": "cpuai/GNM-Studio MCP/Gradio (preset " + args.preset + ", refine " + str(args.refine) + ")"}
    if ".npz" in by_suffix:
        data = np.load(by_suffix[".npz"], allow_pickle=True)
        params = {
            "model": "google/gmr-v4 (gmr_head_v4_0)",
            "identity": [float(v) for v in data["identity"]],
            "expression": [float(v) for v in data["expression"]],
            "rotations_rotmats": [rotation_vector_to_matrix(vec) for vec in data["rotations"]],
            "translation_camera_m": [float(v) for v in data["translation"]],
        }
        with open(os.path.join(args.out, "gnm_params.json"), "w", encoding="utf-8") as handle:
            json.dump(params, handle, indent=1)
        fit_input["params"] = params
    if ".json" in by_suffix and "openxr_blendshapes" in by_suffix[".json"]:
        shutil.copyfile(by_suffix[".json"], os.path.join(args.out, "openxr_blendshapes.json"))
    with open(os.path.join(args.out, "fit-input.json"), "w", encoding="utf-8") as handle:
        json.dump(fit_input, handle, indent=1)
    print(json.dumps({"out": args.out, "mesh": mesh, "has_params": "params" in fit_input}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
