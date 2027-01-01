"""Author the optional Momentum skin optics used by the official editor skin.

Reads Addons/body/momentum.fmr (built by pack.py) and writes:
  <proof>/_ops/proof/mhr-v1/phase1/skin/momentum_editor.skin  per-vertex curvature/thickness
  <proof>/_ops/proof/mhr-v1/phase1/skin/momentum_editor.ao    neutral AO (visible / unoccluded)
Servable by the local dev editor through the humanoit-mhr-proof-assets Vite plugin.
"""
import gzip
import json
import os
import struct
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
HUMAN = ROOT.parents[1]
OUT = HUMAN / "_ops/proof/mhr-v1/phase1/skin"
HOME = Path(os.environ.get("HUMANOIT_HOME") or Path.home() / "Humanoit")
FMR = Path(os.environ.get("HUMANOIT_EPIC_ROOT", HOME / "PrivateAssets/Epic")) / "Addons/body/momentum.fmr"


def read_fmr(path):
    with gzip.open(path, "rb") as handle:
        magic, header_len = struct.unpack("<4sI", handle.read(8))
        if magic != b"FMR1":
            raise SystemExit("Not a Humanoit model archive")
        header = json.loads(handle.read(header_len))
        raw = handle.read()

    def array(name):
        kind, offset, count = header["arrays"][name]
        dtype = {"f32": "<f4", "u32": "<u4", "u16": "<u2", "i16": "<i2", "u8": "u1"}[kind]
        return np.frombuffer(raw, dtype=dtype, count=count, offset=offset)

    return array("base").reshape(-1, 3).astype(np.float64) * 10.0, array("baseIndex").astype(np.int64), array("indices").reshape(-1, 3)


def unique_edges(faces, vertex_count):
    edges = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    edges = np.sort(edges, axis=1)
    return np.unique(edges, axis=0)


def vertex_normals(pos, faces):
    e1 = pos[faces[:, 1]] - pos[faces[:, 0]]
    e2 = pos[faces[:, 2]] - pos[faces[:, 0]]
    face_normal = np.cross(e1, e2)
    normals = np.zeros_like(pos)
    for corner in range(3):
        for axis in range(3):
            normals[:, axis] += np.bincount(faces[:, corner], weights=face_normal[:, axis], minlength=len(pos))
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-12)
    return normals


def optics(pos, faces):
    """Curvature (1/mm) and local thickness (mm) with the same smoothing as mhr-skin.js."""
    n = len(pos)
    normals = vertex_normals(pos, faces)
    edges = unique_edges(faces, n)
    i, j = edges[:, 0], edges[:, 1]
    delta = pos[j] - pos[i]
    len2 = (delta * delta).sum(1)
    valid = len2 > 1e-10
    i, j, delta, len2 = i[valid], j[valid], delta[valid], len2[valid]
    k_i = 2.0 * (normals[i] * delta).sum(1) / len2
    k_j = 2.0 * (normals[j] * -delta).sum(1) / len2
    degree = np.bincount(i, minlength=n) + np.bincount(j, minlength=n)
    k = -(np.bincount(i, weights=k_i, minlength=n) + np.bincount(j, weights=k_j, minlength=n)) / np.maximum(degree, 1)
    for _ in range(2):
        neighbor = np.bincount(i, weights=k[j], minlength=n) + np.bincount(j, weights=k[i], minlength=n)
        k = 0.5 * k + 0.5 * neighbor / np.maximum(degree, 1)
    k_abs = np.maximum(np.abs(k), 0.004)
    curve = np.clip(k_abs, 0.0, 1.0)
    # Flat face/torso is thick (32 mm); tight radii (nose tip, ear rim, fingers) thin out.
    blend = np.clip((k_abs - 0.045) / 0.035, 0.0, 1.0)
    thin = np.clip(2.0 / k_abs, 1.0, 32.0)
    thickness = 32.0 - blend * (32.0 - thin)
    return curve, thickness


def main():
    if not FMR.exists():
        raise SystemExit(f"Missing {FMR}; run scripts/body/pack.py first.")
    base_mm, base_index, faces = read_fmr(FMR)
    # Weld faces through the UV expansion map and drop degenerate triangles.
    faces = base_index[faces]
    keep = (faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 0] != faces[:, 2])
    faces = faces[keep]
    curve, thickness = optics(base_mm, faces)
    out_k = np.clip(np.round(curve * 510.0), 0, 510).astype(np.uint8)
    out_t = np.clip(np.round(thickness * 255.0 / 32.0), 0, 255).astype(np.uint8)
    expanded = np.stack([out_k[base_index], out_t[base_index]], axis=1)
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "momentum_editor.skin").write_bytes(expanded.tobytes())
    (OUT / "momentum_editor.ao").write_bytes(np.full((len(expanded), 2), 255, dtype=np.uint8).tobytes())
    print(f"momentum_editor.skin {expanded.shape[0]:,} verts, k p50 {np.median(curve):.3f}/mm, thickness p50 {np.median(thickness):.1f} mm")
    print(f"wrote {OUT / 'momentum_editor.skin'} and momentum_editor.ao")


if __name__ == "__main__":
    main()
