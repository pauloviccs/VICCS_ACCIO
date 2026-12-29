#!/usr/bin/env python3
"""
VICCS Accio — Reproducible High-Resolution Cartographic Tile Pyramid Builder.

Option B pyramid targets (512x512 WebP q=82):
  - overland          : 6144x9216  (z=0..3, 2:3)  from native HL UI_T_MiniMap_Overland_8192_D.png
  - hogsmeade         : 4096x6144  (z=0..2, 2:3)  from native HL UI_T_MiniMap_Hogsmeade_D.png + Overland_8192 station/bay
  - hogwarts          : 8192x8192  (z=0..3, 1:1)  from native HL Hogwarts Level_01..44 + Level_99
  - hogwarts_subsolo  : 4096x4096  (z=0..2, 1:1)  highlighted Levels 01..11
  - hogwarts_terreo   : 4096x4096  (z=0..2, 1:1)  highlighted Levels 12..22
  - hogwarts_salas    : 4096x4096  (z=0..2, 1:1)  highlighted Levels 23..33
  - hogwarts_torres   : 4096x4096  (z=0..2, 1:1)  highlighted Levels 34..44,99
  - diagon_alley      : 8192x8192  (z=0..3, 1:1)  elevated from diagon-medieval.jpg (mod map, absent from FModel)

Usage:
  python server/resources/viccs-ui/scripts/build-map-tiles.py --map overland
  python server/resources/viccs-ui/scripts/build-map-tiles.py --map hogsmeade
  python server/resources/viccs-ui/scripts/build-map-tiles.py --map hogwarts
  python server/resources/viccs-ui/scripts/build-map-tiles.py --map diagon_alley
  python server/resources/viccs-ui/scripts/build-map-tiles.py --map remaining
  python server/resources/viccs-ui/scripts/build-map-tiles.py --map all
"""

from __future__ import annotations

import argparse
import gc
import glob
import json
import math
import os
from pathlib import Path
from typing import Dict, List, Tuple

import cv2
import numpy as np
from PIL import Image, ImageDraw

REPO_ROOT = Path(__file__).resolve().parents[4]
MAPS_DIR = REPO_ROOT / "server" / "resources" / "viccs-ui" / "ui" / "assets" / "maps"
TILES_ROOT = MAPS_DIR / "tiles"
FMODEL_ROOT = Path(r"C:\Ferramentas\FModel\Output\Exports\Phoenix\Content\UI\HUD\MiniMap\MiniMapTiles")

# Direct calibration mapping UI_T_MiniMap_Overland_8192_D.png -> current 2730x4096 UV grid.
OVERLAND_FIT_8192 = {
    "sx_ref": 1.1095,
    "sy_ref": 1.2121,
    "tx_ref": -247.1,
    "ty_ref": -79.7,
    "src_ref_w": 1024.0,
    "src_ref_h": 1024.0,
    "dst_ref_w": 682.0,
    "dst_ref_h": 1024.0,
}

# Calibration mapping UI_T_MiniMap_Hogsmeade_D.png (2048x2048) directly onto the exact
# AFFINE_HOGSMEADE -> AFFINE_OVERLAND projected Overland_8192 backdrop (corr=0.352, seamless
# river + railway + road alignment across village and station bay).
HOGSMEADE_FIT_2048 = {
    "deg": 14.0,
    "scale": 1.45,
    "cx_ref": 595.5,
    "cy_ref": 577.5,
    "ref_out_w": 1024.0,
    "ref_out_h": 1536.0,
    "ref_hm_w": 2730.0,
}

# Exact affine matrices from worldmaps.default.json (unchanged)
AFFINE_OVERLAND = dict(a=2.25517408e-6, b=2.80715060e-8, tx=-0.427755600, c=9.81989292e-8, d=1.48702673e-6, ty=0.930534691)
AFFINE_HOGSMEADE = dict(a=2.15940600e-5, b=2.97264878e-6, tx=-6.39437896, c=-4.61422930e-7, d=1.68744369e-5, ty=9.16104216)

LEVELS_2X3_3 = [(2, 3), (4, 6), (8, 12), (12, 18)]  # up to 6144x9216
LEVELS_2X3_2 = [(2, 3), (4, 6), (8, 12)]            # up to 4096x6144
LEVELS_1X1_3 = [(2, 2), (4, 4), (8, 8), (16, 16)]   # up to 8192x8192
LEVELS_1X1_2 = [(2, 2), (4, 4), (8, 8)]             # up to 4096x4096

HOGWARTS_FLOOR_BANDS: Dict[str, List[str]] = {
    "subsolo": [f"{i:02d}" for i in range(1, 12)],
    "terreo": [f"{i:02d}" for i in range(12, 23)],
    "salas": [f"{i:02d}" for i in range(23, 34)],
    "torres": [f"{i:02d}" for i in range(34, 45)] + ["99"],
}


def compute_overland_matrix(src_w: int, src_h: int, dst_w: int, dst_h: int) -> np.ndarray:
    kx = dst_w / OVERLAND_FIT_8192["dst_ref_w"]
    ky = dst_h / OVERLAND_FIT_8192["dst_ref_h"]
    sx = OVERLAND_FIT_8192["sx_ref"] * kx * (OVERLAND_FIT_8192["src_ref_w"] / float(src_w))
    sy = OVERLAND_FIT_8192["sy_ref"] * ky * (OVERLAND_FIT_8192["src_ref_h"] / float(src_h))
    tx = OVERLAND_FIT_8192["tx_ref"] * kx
    ty = OVERLAND_FIT_8192["ty_ref"] * ky
    return np.array([[sx, 0.0, tx], [0.0, sy, ty]], dtype=np.float64)


def make_parchment_grain(h: int, w: int, seed: int = 1891) -> np.ndarray:
    rng = np.random.default_rng(seed)
    acc = np.zeros((h, w), dtype=np.float32)
    octaves = [
        (max(16, h // 48), max(16, w // 48), 0.42),
        (max(32, h // 16), max(32, w // 16), 0.30),
        (max(64, h // 4), max(64, w // 4), 0.18),
        (max(128, h // 2), max(128, w // 2), 0.10),
    ]
    for oh, ow, weight in octaves:
        n = rng.standard_normal((oh, ow)).astype(np.float32)
        n = cv2.GaussianBlur(n, (3, 3), 0.8)
        up = cv2.resize(n, (w, h), interpolation=cv2.INTER_LINEAR)
        acc += up * weight
    std = float(np.std(acc)) or 1.0
    return np.clip(acc / (std * 2.4), -1.0, 1.0)


def draw_cartographic_grid(canvas_bgr: np.ndarray, land_mask: np.ndarray, cols: int = 6, rows: int = 9, alpha_scale: int = 26) -> np.ndarray:
    h, w = canvas_bgr.shape[:2]
    overlay = Image.new("RGBA", (max(1, w // 2), max(1, h // 2)), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    ow, oh = overlay.size
    grid_color = (56, 38, 22, alpha_scale)
    grid_w = max(1, ow // 1500)
    for i in range(1, cols):
        gx = int(round((ow * i) / float(cols)))
        draw.line([(gx, 0), (gx, oh)], fill=grid_color, width=grid_w)
    for j in range(1, rows):
        gy = int(round((oh * j) / float(rows)))
        draw.line([(0, gy), (ow, gy)], fill=grid_color, width=grid_w)
    ov_np = np.array(overlay, dtype=np.uint8)
    del overlay, draw
    ov_full = cv2.resize(ov_np, (w, h), interpolation=cv2.INTER_LINEAR)
    del ov_np

    alpha = ov_full[:, :, 3].astype(np.float32) / 255.0
    land_fade = 1.0 - 0.80 * cv2.GaussianBlur(land_mask.astype(np.float32), (11, 11), 3.0)
    alpha *= land_fade
    ov_bgr = ov_full[:, :, :3][:, :, ::-1].astype(np.float32)
    del ov_full

    out = canvas_bgr.astype(np.float32)
    out = out * (1.0 - alpha[:, :, None]) + ov_bgr * alpha[:, :, None]
    del ov_bgr, alpha
    return np.clip(out, 0, 255).astype(np.uint8)


def stylize_overland_parchment(warped_bgr: np.ndarray, valid_mask: np.ndarray, *, grid_cols: int = 6, grid_rows: int = 9, seed: int = 1891) -> np.ndarray:
    """Shared VICCS medieval parchment & sepia-ink stylization used on overland and hogsmeade."""
    h, w = warped_bgr.shape[:2]
    b, g, r = cv2.split(warped_bgr.astype(np.float32))
    hsv = cv2.cvtColor(warped_bgr, cv2.COLOR_BGR2HSV)
    hue, sat, val = cv2.split(hsv)

    water_mask = ((hue >= 84) & (hue <= 118) & (sat >= 46) & (val >= 50) & (val <= 195)).astype(np.uint8)
    water_mask = cv2.morphologyEx(water_mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))

    land_mask = ((hue >= 24) & (hue <= 82) & (sat >= 56) & (val >= 32) & (val <= 208)).astype(np.uint8)
    road_mask = ((hue >= 14) & (hue <= 30) & (sat >= 22) & (sat <= 98) & (val >= 165)).astype(np.float32)
    near_playable = cv2.dilate(cv2.bitwise_or(land_mask, water_mask), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (21, 21)))
    road_mask = cv2.GaussianBlur(road_mask * near_playable.astype(np.float32), (3, 3), 0.7)

    if not np.all(valid_mask):
        out_pad = np.empty_like(warped_bgr, dtype=np.float32)
        out_pad[:, :, 0] = 148.0
        out_pad[:, :, 1] = 181.0
        out_pad[:, :, 2] = 200.0
        warped_f = warped_bgr.astype(np.float32)
        m3 = valid_mask[:, :, None].astype(np.float32)
        warped_f = warped_f * m3 + out_pad * (1.0 - m3)
        b, g, r = cv2.split(warped_f)
        del out_pad, warped_f, m3

    lum = 0.114 * b + 0.587 * g + 0.299 * r
    lum_n = np.clip(lum / 255.0, 0.0, 1.0)

    p_b = np.clip(148.0 * (0.40 + 0.72 * lum_n), 0, 255)
    p_g = np.clip(182.0 * (0.40 + 0.70 * lum_n), 0, 255)
    p_r = np.clip(204.0 * (0.40 + 0.68 * lum_n), 0, 255)

    l_shade = 0.42 + 0.92 * np.power(lum_n, 1.05)
    l_b = np.clip(82.0 * l_shade + (b - lum) * 0.28, 0, 255)
    l_g = np.clip(133.0 * l_shade + (g - lum) * 0.30, 0, 255)
    l_r = np.clip(130.0 * l_shade + (r - lum) * 0.25, 0, 255)

    w_shade = 0.78 + 0.34 * lum_n
    w_b = np.clip(104.0 * w_shade + (b - lum) * 0.22, 0, 255)
    w_g = np.clip(100.0 * w_shade + (g - lum) * 0.18, 0, 255)
    w_r = np.clip(74.0 * w_shade + (r - lum) * 0.16, 0, 255)

    w_alpha = cv2.GaussianBlur(water_mask.astype(np.float32), (5, 5), 1.1)
    l_alpha = cv2.GaussianBlur(land_mask.astype(np.float32), (5, 5), 1.1) * (1.0 - w_alpha * 0.85)
    other_blend = np.clip(1.0 - w_alpha - l_alpha, 0.0, 1.0)
    sat_n = np.clip((sat.astype(np.float32) - 25.0) / 110.0, 0.0, 1.0) * other_blend * near_playable.astype(np.float32)

    out_b = p_b * other_blend + l_b * l_alpha + w_b * w_alpha
    out_g = p_g * other_blend + l_g * l_alpha + w_g * w_alpha
    out_r = p_r * other_blend + l_r * l_alpha + w_r * w_alpha

    out_b = out_b * (1.0 - sat_n * 0.28) + b * (sat_n * 0.28)
    out_g = out_g * (1.0 - sat_n * 0.28) + g * (sat_n * 0.28)
    out_r = out_r * (1.0 - sat_n * 0.28) + r * (sat_n * 0.28)

    rd_w = road_mask * 0.65
    out_b = out_b * (1.0 - rd_w) + 178.0 * rd_w
    out_g = out_g * (1.0 - rd_w) + 204.0 * rd_w
    out_r = out_r * (1.0 - rd_w) + 220.0 * rd_w

    del b, g, r, hue, sat, val, hsv, p_b, p_g, p_r, l_b, l_g, l_r, w_b, w_g, w_r
    del road_mask, rd_w, sat_n, other_blend, l_alpha, w_alpha
    gc.collect()

    dist_in = cv2.distanceTransform(water_mask, cv2.DIST_L2, cv2.DIST_MASK_PRECISE)
    dist_in = cv2.GaussianBlur(dist_in, (0, 0), 1.4)
    ripples = (
        np.exp(-((dist_in - 10.0) / 2.2) ** 2) * 0.20
        + np.exp(-((dist_in - 28.0) / 2.6) ** 2) * 0.13
        + np.exp(-((dist_in - 52.0) / 3.0) ** 2) * 0.08
    )
    shore_shade = np.exp(-(dist_in / 14.0)) * 0.18 * water_mask.astype(np.float32)
    out_b = out_b * (1.0 - shore_shade) + ripples * 112.0 * (1.0 - 0.5 * shore_shade)
    out_g = out_g * (1.0 - shore_shade) + ripples * 124.0 * (1.0 - 0.5 * shore_shade)
    out_r = out_r * (1.0 - shore_shade) + ripples * 118.0 * (1.0 - 0.5 * shore_shade)
    del dist_in, ripples, shore_shade

    coast_edge = cv2.morphologyEx(water_mask, cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)).astype(np.float32)
    coast_edge = cv2.GaussianBlur(coast_edge, (3, 3), 0.7) * 0.62
    out_b = out_b * (1.0 - coast_edge) + 28.0 * coast_edge
    out_g = out_g * (1.0 - coast_edge) + 34.0 * coast_edge
    out_r = out_r * (1.0 - coast_edge) + 42.0 * coast_edge
    del coast_edge

    blur_lum = cv2.GaussianBlur(lum, (0, 0), 1.6)
    detail = np.clip((lum - blur_lum) / 255.0, -0.35, 0.35)
    ink_boost = detail * (0.48 + 0.35 * near_playable.astype(np.float32)) * 125.0
    out_b = out_b + ink_boost * 0.85
    out_g = out_g + ink_boost * 0.92
    out_r = out_r + ink_boost * 1.00
    del lum, lum_n, blur_lum, detail, ink_boost, near_playable

    grad_x = cv2.Sobel(out_g, cv2.CV_32F, 1, 0, ksize=3)
    grad_y = cv2.Sobel(out_g, cv2.CV_32F, 0, 1, ksize=3)
    edge_ink = np.clip(np.hypot(grad_x, grad_y) / 240.0, 0.0, 1.0) * 0.14
    del grad_x, grad_y
    out_b = out_b * (1.0 - edge_ink) + 32.0 * edge_ink
    out_g = out_g * (1.0 - edge_ink) + 38.0 * edge_ink
    out_r = out_r * (1.0 - edge_ink) + 46.0 * edge_ink
    del edge_ink

    grain = make_parchment_grain(h, w, seed=seed)
    g_amp = 10.5 - 4.0 * land_mask.astype(np.float32) - 4.5 * water_mask.astype(np.float32)
    out_b = np.clip(out_b + grain * g_amp * 0.88, 0, 255).astype(np.uint8)
    out_g = np.clip(out_g + grain * g_amp * 0.96, 0, 255).astype(np.uint8)
    out_r = np.clip(out_r + grain * g_amp * 1.04, 0, 255).astype(np.uint8)
    del grain, g_amp

    styled = cv2.merge([out_b, out_g, out_r])
    del out_b, out_g, out_r
    gc.collect()

    styled = draw_cartographic_grid(styled, land_mask, cols=grid_cols, rows=grid_rows, alpha_scale=26)

    yy = np.linspace(-1.0, 1.0, h, dtype=np.float32)[:, None]
    xx = np.linspace(-1.0, 1.0, w, dtype=np.float32)[None, :]
    vign = np.clip((xx * xx + yy * yy - 0.58) / 1.45, 0.0, 1.0) * 0.22
    styled = np.clip(styled.astype(np.float32) * (1.0 - vign[:, :, None]), 0, 255).astype(np.uint8)
    del yy, xx, vign, water_mask, land_mask
    gc.collect()
    return styled


def write_tile_pyramid(
    master_bgr: np.ndarray,
    map_id: str,
    levels: List[Tuple[int, int]],
    tile_size: int = 512,
    quality: int = 82,
    out_root: Path = TILES_ROOT,
) -> dict:
    map_dir = out_root / map_id
    if map_dir.exists():
        for root_p, dirs, files in os.walk(map_dir, topdown=False):
            for f in files:
                Path(root_p, f).unlink(missing_ok=True)
            for d in dirs:
                Path(root_p, d).rmdir()
    map_dir.mkdir(parents=True, exist_ok=True)

    level_meta = []
    total_tiles = 0
    total_bytes = 0
    mh, mw = master_bgr.shape[:2]

    for z, (cols, rows) in enumerate(levels):
        lw, lh = cols * tile_size, rows * tile_size
        lvl_img = master_bgr if (lw == mw and lh == mh) else cv2.resize(master_bgr, (lw, lh), interpolation=cv2.INTER_AREA)

        z_dir = map_dir / str(z)
        z_dir.mkdir(parents=True, exist_ok=True)
        z_bytes = 0
        for row in range(rows):
            y0 = row * tile_size
            for col in range(cols):
                x0 = col * tile_size
                tile_bgr = lvl_img[y0:y0 + tile_size, x0:x0 + tile_size]
                tile_rgb = cv2.cvtColor(tile_bgr, cv2.COLOR_BGR2RGB)
                out_path = z_dir / f"{col}_{row}.webp"
                Image.fromarray(tile_rgb).save(out_path, format="WEBP", quality=quality, method=4)
                z_bytes += out_path.stat().st_size
                total_tiles += 1
        total_bytes += z_bytes
        level_meta.append({
            "z": z,
            "cols": cols,
            "rows": rows,
            "width": lw,
            "height": lh,
            "tiles": cols * rows,
            "bytes": z_bytes,
        })
        print(f"  [z={z}] {cols}x{rows} ({lw}x{lh}px) -> {cols * rows} tiles, {z_bytes / (1024 * 1024):.2f} MB")
        if lvl_img is not master_bgr:
            del lvl_img
            gc.collect()

    manifest = {
        "mapId": map_id,
        "tileSize": tile_size,
        "format": "webp",
        "quality": quality,
        "urlTemplate": f"fw://resources/viccs-ui/ui/assets/maps/tiles/{map_id}/{{z}}/{{x}}_{{y}}.webp",
        "minZoom": 0,
        "maxZoom": len(levels) - 1,
        "width": levels[-1][0] * tile_size,
        "height": levels[-1][1] * tile_size,
        "levels": level_meta,
        "totalTiles": total_tiles,
        "totalBytes": total_bytes,
    }
    (map_dir / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"DONE {map_id}: {total_tiles} tiles, {total_bytes / (1024 * 1024):.2f} MB total")
    return manifest


def build_overland(tile_size: int, quality: int, preview_dir: Path | None) -> dict:
    src_path = FMODEL_ROOT / "Overland" / "UI_T_MiniMap_Overland_8192_D.png"
    dst_w, dst_h = 6144, 9216
    print(f"=== overland ({dst_w}x{dst_h}) ===")
    src = cv2.imread(str(src_path), cv2.IMREAD_COLOR)
    if src is None:
        raise FileNotFoundError(src_path)
    sh, sw = src.shape[:2]
    M = compute_overland_matrix(sw, sh, dst_w, dst_h)
    warped = cv2.warpAffine(src, M, (dst_w, dst_h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0))
    valid = cv2.warpAffine(np.full((sh, sw), 255, dtype=np.uint8), M, (dst_w, dst_h), flags=cv2.INTER_NEAREST, borderValue=0) > 127
    del src
    gc.collect()

    master = stylize_overland_parchment(warped, valid, grid_cols=6, grid_rows=9, seed=1891)
    del warped, valid
    gc.collect()

    if preview_dir:
        preview_dir.mkdir(parents=True, exist_ok=True)
        cv2.imwrite(str(preview_dir / "pilot_overland_overview.jpg"), cv2.resize(master, (1024, 1536), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 92])
    return write_tile_pyramid(master, "overland", LEVELS_2X3_3, tile_size=tile_size, quality=quality)


def _hm_to_ov_src_map(dst_w: int, dst_h: int, ov_sw: int, ov_sh: int) -> Tuple[np.ndarray, np.ndarray]:
    """Compute exact cv2.remap float32 maps projecting hogsmeade UV (0..1) -> native Overland_8192 pixel coords."""
    hm_a, hm_b, hm_tx = AFFINE_HOGSMEADE["a"], AFFINE_HOGSMEADE["b"], AFFINE_HOGSMEADE["tx"]
    hm_c, hm_d, hm_ty = AFFINE_HOGSMEADE["c"], AFFINE_HOGSMEADE["d"], AFFINE_HOGSMEADE["ty"]
    det = hm_a * hm_d - hm_b * hm_c
    ov_a, ov_b, ov_tx = AFFINE_OVERLAND["a"], AFFINE_OVERLAND["b"], AFFINE_OVERLAND["tx"]
    ov_c, ov_d, ov_ty = AFFINE_OVERLAND["c"], AFFINE_OVERLAND["d"], AFFINE_OVERLAND["ty"]

    M_ov = compute_overland_matrix(ov_sw, ov_sh, 6144, 9216)
    # Invert diagonal M_ov (mapping ov UV -> native ov pixel)
    sx_ov, tx_ov = M_ov[0, 0] / 6144.0, M_ov[0, 2] / 6144.0
    sy_ov, ty_ov = M_ov[1, 1] / 9216.0, M_ov[1, 2] / 9216.0

    # Build 2x3 affine matrix mapping dst_px -> ov_src_px directly!
    # u = x_px / dst_w, v = y_px / dst_h
    u_to_x = hm_d / det
    v_to_x = -hm_b / det
    c_to_x = (-hm_d * hm_tx + hm_b * hm_ty) / det
    u_to_y = -hm_c / det
    v_to_y = hm_a / det
    c_to_y = (hm_c * hm_tx - hm_a * hm_ty) / det

    # ov_u = ov_a * x + ov_b * y + ov_tx
    du_u = ov_a * u_to_x + ov_b * u_to_y
    du_v = ov_a * v_to_x + ov_b * v_to_y
    du_c = ov_a * c_to_x + ov_b * c_to_y + ov_tx

    dv_u = ov_c * u_to_x + ov_d * u_to_y
    dv_v = ov_c * v_to_x + ov_d * v_to_y
    dv_c = ov_c * c_to_x + ov_d * c_to_y + ov_ty

    # ov_src_x = (ov_u - tx_ov) / sx_ov
    M_dst_to_src = np.array([
        [du_u / (sx_ov * dst_w), du_v / (sx_ov * dst_h), (du_c - tx_ov) / sx_ov],
        [dv_u / (sy_ov * dst_w), dv_v / (sy_ov * dst_h), (dv_c - ty_ov) / sy_ov],
    ], dtype=np.float64)
    return M_dst_to_src, cv2.invertAffineTransform(M_dst_to_src)


def build_hogsmeade(tile_size: int, quality: int, preview_dir: Path | None) -> dict:
    dst_w, dst_h = 4096, 6144
    print(f"=== hogsmeade ({dst_w}x{dst_h}) ===")
    hm_path = FMODEL_ROOT / "Hogsmeade" / "UI_T_MiniMap_Hogsmeade_D.png"
    ov_path = FMODEL_ROOT / "Overland" / "UI_T_MiniMap_Overland_8192_D.png"

    # 1. Exact affine-aligned backdrop from native Overland_8192 (gives Hogsmeade Station & Great Lake bay!)
    ov_src = cv2.imread(str(ov_path), cv2.IMREAD_COLOR)
    if ov_src is None:
        raise FileNotFoundError(ov_path)
    ov_sh, ov_sw = ov_src.shape[:2]
    _, M_src_to_dst = _hm_to_ov_src_map(dst_w, dst_h, ov_sw, ov_sh)
    bg = cv2.warpAffine(ov_src, M_src_to_dst, (dst_w, dst_h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    del ov_src
    gc.collect()

    # 2. High-detail native Hogsmeade village tile aligned by rotation/scale onto exact Overland backdrop
    hm_src = cv2.imread(str(hm_path), cv2.IMREAD_COLOR)
    if hm_src is None:
        raise FileNotFoundError(hm_path)
    sc = HOGSMEADE_FIT_2048["scale"] * (dst_w / HOGSMEADE_FIT_2048["ref_hm_w"])
    cx = HOGSMEADE_FIT_2048["cx_ref"] * (dst_w / HOGSMEADE_FIT_2048["ref_out_w"])
    cy = HOGSMEADE_FIT_2048["cy_ref"] * (dst_h / HOGSMEADE_FIT_2048["ref_out_h"])
    M_hm = cv2.getRotationMatrix2D((hm_src.shape[1] / 2.0, hm_src.shape[0] / 2.0), HOGSMEADE_FIT_2048["deg"], sc)
    M_hm[0, 2] += cx - (hm_src.shape[1] / 2.0)
    M_hm[1, 2] += cy - (hm_src.shape[0] / 2.0)
    fg = cv2.warpAffine(hm_src, M_hm, (dst_w, dst_h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0))
    fg_valid = cv2.warpAffine(np.full(hm_src.shape[:2], 255, dtype=np.uint8), M_hm, (dst_w, dst_h), flags=cv2.INTER_NEAREST, borderValue=0)
    del hm_src

    # Feather all edges of fg_valid over ~200px so transition to Overland station/bay/woods is seamless
    dist = cv2.distanceTransform((fg_valid > 127).astype(np.uint8), cv2.DIST_L2, 5)
    alpha = np.clip(dist / 200.0, 0.0, 1.0)
    alpha = cv2.GaussianBlur(alpha, (0, 0), 16.0)[:, :, None]
    del fg_valid, dist

    composed = np.clip(fg.astype(np.float32) * alpha + bg.astype(np.float32) * (1.0 - alpha), 0, 255).astype(np.uint8)
    del fg, bg, alpha
    gc.collect()

    master = stylize_overland_parchment(composed, np.ones((dst_h, dst_w), dtype=bool), grid_cols=6, grid_rows=9, seed=1892)
    del composed
    gc.collect()

    if preview_dir:
        preview_dir.mkdir(parents=True, exist_ok=True)
        cv2.imwrite(str(preview_dir / "hogsmeade_overview.jpg"), cv2.resize(master, (1024, 1536), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 92])
    return write_tile_pyramid(master, "hogsmeade", LEVELS_2X3_2, tile_size=tile_size, quality=quality)


def _draw_compass_rose(canvas_bgr: np.ndarray, cx_frac: float = 0.855, cy_frac: float = 0.145) -> np.ndarray:
    """Draw a crisp vector antique compass rose matching hogwarts-castle-medieval.jpg."""
    h, w = canvas_bgr.shape[:2]
    size = int(min(w, h) * 0.105)
    cx, cy = int(w * cx_frac), int(h * cy_frac)
    overlay = Image.new("RGBA", (size * 2, size * 2), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    c = size
    ink = (42, 32, 22, 185)
    gold = (168, 134, 62, 195)
    r_out = int(size * 0.72)
    r_in = int(size * 0.56)
    lw = max(2, size // 95)

    draw.ellipse([c - r_out, c - r_out, c + r_out, c + r_out], outline=ink, width=lw)
    draw.ellipse([c - r_in, c - r_in, c + r_in, c + r_in], outline=ink, width=max(1, lw - 1))
    for deg in range(0, 360, 45):
        rad = math.radians(deg - 90)
        is_card = (deg % 90 == 0)
        tip_r = int(r_out * (1.22 if is_card else 0.92))
        mid_r = int(size * (0.18 if is_card else 0.13))
        perp = rad + math.pi / 2
        tx, ty = c + math.cos(rad) * tip_r, c + math.sin(rad) * tip_r
        lx, ly = c + math.cos(perp) * mid_r, c + math.sin(perp) * mid_r
        rx, ry = c - math.cos(perp) * mid_r, c - math.sin(perp) * mid_r
        draw.polygon([(c, c), (lx, ly), (tx, ty)], fill=gold if is_card else (120, 96, 54, 155), outline=ink)
        draw.polygon([(c, c), (rx, ry), (tx, ty)], fill=(62, 48, 32, 175), outline=ink)

    draw.ellipse([c - lw * 4, c - lw * 4, c + lw * 4, c + lw * 4], fill=gold, outline=ink, width=lw)
    ov_np = np.array(overlay, dtype=np.uint8)
    dx0, dy0 = cx - c, cy - c
    dx1, dy1 = dx0 + ov_np.shape[1], dy0 + ov_np.shape[0]
    cx0, cy0 = max(0, dx0), max(0, dy0)
    cx1, cy1 = min(w, dx1), min(h, dy1)
    if cx1 <= cx0 or cy1 <= cy0:
        return canvas_bgr
    sx0, sy0 = cx0 - dx0, cy0 - dy0
    sx1, sy1 = sx0 + (cx1 - cx0), sy0 + (cy1 - cy0)
    patch = ov_np[sy0:sy1, sx0:sx1]
    a = patch[:, :, 3:4].astype(np.float32) / 255.0
    rgb = patch[:, :, :3][:, :, ::-1].astype(np.float32)
    roi = canvas_bgr[cy0:cy1, cx0:cx1].astype(np.float32)
    canvas_bgr[cy0:cy1, cx0:cx1] = np.clip(roi * (1.0 - a) + rgb * a, 0, 255).astype(np.uint8)
    return canvas_bgr


def _load_hogwarts_slices():
    hw_dir = FMODEL_ROOT / "Hogwarts"
    all_files = sorted(glob.glob(str(hw_dir / "UI_T_MapMini_Hogwarts_Level_*.png")))
    if not all_files:
        raise FileNotFoundError(f"No Hogwarts level PNGs found in {hw_dir}")
    by_id: Dict[str, np.ndarray] = {}
    for f in all_files:
        lid = Path(f).stem.replace("UI_T_MapMini_Hogwarts_Level_", "").replace("_D", "")
        im = cv2.imread(f, cv2.IMREAD_COLOR)
        if im is not None:
            by_id[lid] = im
    # Median gives pure castle parchment base WITHOUT any transient white room slice
    sample_stack = np.stack([by_id[k] for k in sorted(by_id.keys())[::3]], axis=0)
    base_1024 = np.median(sample_stack, axis=0).astype(np.uint8)
    del sample_stack
    return base_1024, by_id


def _render_hogwarts_variant(base_1024: np.ndarray, room_mask_1024: np.ndarray, dst_size: int, highlight_gold: bool) -> np.ndarray:
    # Subtle palette alignment towards VICCS medieval castle parchment & slate-blue lake
    base_up = cv2.resize(base_1024, (dst_size, dst_size), interpolation=cv2.INTER_CUBIC)
    b, g, r = cv2.split(base_up.astype(np.float32))
    hsv = cv2.cvtColor(base_up, cv2.COLOR_BGR2HSV)
    hue, sat, val = cv2.split(hsv)

    # Slightly warm parchment & calm teal water to harmonize with approved overland pilot
    water = ((hue >= 82) & (hue <= 118) & (sat >= 42)).astype(np.uint8)
    lum = 0.114 * b + 0.587 * g + 0.299 * r
    lum_n = np.clip(lum / 255.0, 0.0, 1.0)
    w_alpha = cv2.GaussianBlur(water.astype(np.float32), (5, 5), 1.0)

    # Gently desaturate raw cyan lake into antique slate-blue
    wb = np.clip(b * 0.78 + lum * 0.22 - 4.0, 0, 255)
    wg = np.clip(g * 0.76 + lum * 0.24 - 2.0, 0, 255)
    wr = np.clip(r * 0.80 + lum * 0.20 - 6.0, 0, 255)

    out_b = b * (1.0 - w_alpha) + wb * w_alpha
    out_g = g * (1.0 - w_alpha) + wg * w_alpha
    out_r = r * (1.0 - w_alpha) + wr * w_alpha
    del b, g, r, wb, wg, wr, hsv, hue, sat, val

    # Smooth dimming on floor variants so the active gold floorplan pops immediately
    if highlight_gold:
        out_b *= 0.84
        out_g *= 0.84
        out_r *= 0.85

    # Crisp upscaled room slice mask
    rm_up = cv2.resize(room_mask_1024.astype(np.float32), (dst_size, dst_size), interpolation=cv2.INTER_CUBIC)
    rm_bin = (rm_up > 0.36).astype(np.uint8)
    rm_soft = cv2.GaussianBlur(rm_bin.astype(np.float32), (3, 3), 0.7)
    rm_edge = cv2.GaussianBlur(cv2.morphologyEx(rm_bin, cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)).astype(np.float32), (3, 3), 0.6)

    if highlight_gold:
        # Warm glowing Hogwarts gold fill + deep sepia ink walls
        glow = cv2.GaussianBlur(rm_bin.astype(np.float32), (0, 0), dst_size / 260.0) * 0.42
        out_b = out_b * (1.0 - glow) + 76.0 * glow
        out_g = out_g * (1.0 - glow) + 178.0 * glow
        out_r = out_r * (1.0 - glow) + 236.0 * glow
        fill_a = rm_soft * 0.88
        out_b = out_b * (1.0 - fill_a) + 150.0 * fill_a
        out_g = out_g * (1.0 - fill_a) + 216.0 * fill_a
        out_r = out_r * (1.0 - fill_a) + 246.0 * fill_a
        del glow
    else:
        # Full castle view: crisp ivory-parchment rooms with clean sepia walls
        fill_a = rm_soft * 0.78
        out_b = out_b * (1.0 - fill_a) + 196.0 * fill_a
        out_g = out_g * (1.0 - fill_a) + 218.0 * fill_a
        out_r = out_r * (1.0 - fill_a) + 232.0 * fill_a

    # Crisp dark-sepia architectural wall lines
    edge_a = np.clip(rm_edge * 0.88, 0.0, 0.90)
    out_b = out_b * (1.0 - edge_a) + 24.0 * edge_a
    out_g = out_g * (1.0 - edge_a) + 32.0 * edge_a
    out_r = out_r * (1.0 - edge_a) + 44.0 * edge_a
    del rm_up, rm_bin, rm_soft, rm_edge, edge_a, fill_a

    # Subtle bathymetry ripples in Great Lake
    dist_in = cv2.distanceTransform(water, cv2.DIST_L2, cv2.DIST_MASK_PRECISE)
    dist_in = cv2.GaussianBlur(dist_in, (0, 0), 1.4)
    rip = np.exp(-((dist_in - 16.0) / 2.6) ** 2) * 0.16 + np.exp(-((dist_in - 42.0) / 3.2) ** 2) * 0.10
    out_b += rip * 98.0
    out_g += rip * 112.0
    out_r += rip * 108.0
    del dist_in, rip, water

    # Micro-contrast sharpening on base ink lines
    blur_lum = cv2.GaussianBlur(lum, (0, 0), 1.5)
    boost = np.clip((lum - blur_lum) / 255.0, -0.32, 0.32) * 105.0
    out_b += boost * 0.85
    out_g += boost * 0.92
    out_r += boost * 1.00
    del lum, lum_n, blur_lum, boost

    # Crisp procedural parchment paper grain
    grain = make_parchment_grain(dst_size, dst_size, seed=1895 if not highlight_gold else 1896)
    g_amp = 7.5
    out_b = np.clip(out_b + grain * g_amp * 0.88, 0, 255).astype(np.uint8)
    out_g = np.clip(out_g + grain * g_amp * 0.96, 0, 255).astype(np.uint8)
    out_r = np.clip(out_r + grain * g_amp * 1.04, 0, 255).astype(np.uint8)
    del grain

    res = cv2.merge([out_b, out_g, out_r])
    del out_b, out_g, out_r
    res = _draw_compass_rose(res, cx_frac=0.865, cy_frac=0.145)
    gc.collect()
    return res


def build_hogwarts_all(tile_size: int, quality: int, preview_dir: Path | None, targets: List[str]) -> Dict[str, dict]:
    base_1024, by_id = _load_hogwarts_slices()
    base_gray = base_1024.mean(axis=2)
    results: Dict[str, dict] = {}

    if "hogwarts" in targets:
        print("=== hogwarts (8192x8192) ===")
        all_mask = np.zeros((1024, 1024), dtype=np.float32)
        for im in by_id.values():
            diff = im.mean(axis=2) - base_gray
            all_mask = np.maximum(all_mask, (diff > 18.0).astype(np.float32))
        master = _render_hogwarts_variant(base_1024, all_mask, 8192, highlight_gold=False)
        if preview_dir:
            preview_dir.mkdir(parents=True, exist_ok=True)
            cv2.imwrite(str(preview_dir / "hogwarts_overview.jpg"), cv2.resize(master, (1024, 1024), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 92])
        results["hogwarts"] = write_tile_pyramid(master, "hogwarts", LEVELS_1X1_3, tile_size=tile_size, quality=quality)
        del master, all_mask
        gc.collect()

    for floor_key, ids in HOGWARTS_FLOOR_BANDS.items():
        map_id = f"hogwarts_{floor_key}"
        if map_id not in targets:
            continue
        print(f"=== {map_id} (4096x4096) ===")
        f_mask = np.zeros((1024, 1024), dtype=np.float32)
        for lid in ids:
            im = by_id.get(lid)
            if im is None:
                continue
            diff = im.mean(axis=2) - base_gray
            f_mask = np.maximum(f_mask, (diff > 18.0).astype(np.float32))
        master = _render_hogwarts_variant(base_1024, f_mask, 4096, highlight_gold=True)
        if preview_dir and floor_key == "salas":
            preview_dir.mkdir(parents=True, exist_ok=True)
            cv2.imwrite(str(preview_dir / "hogwarts_salas_overview.jpg"), cv2.resize(master, (1024, 1024), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 92])
        results[map_id] = write_tile_pyramid(master, map_id, LEVELS_1X1_2, tile_size=tile_size, quality=quality)
        del master, f_mask
        gc.collect()

    return results


def build_diagon_alley(tile_size: int, quality: int, preview_dir: Path | None) -> dict:
    """Elevate diagon-medieval.jpg (mod map absent from FModel) cleanly to 8192x8192 keeping exact rotation."""
    src_path = MAPS_DIR / "diagon-medieval.jpg"
    dst_size = 8192
    print(f"=== diagon_alley ({dst_size}x{dst_size}) ===")
    src = cv2.imread(str(src_path), cv2.IMREAD_COLOR)
    if src is None:
        raise FileNotFoundError(src_path)

    # 1. Strip baked JPEG ringing/blocks with edge-preserving bilateral filter
    clean = cv2.bilateralFilter(src, d=5, sigmaColor=24, sigmaSpace=24)
    del src

    # 2. High-quality Lanczos upscale to 8192x8192
    up = cv2.resize(clean, (dst_size, dst_size), interpolation=cv2.INTER_LANCZOS4)
    del clean
    gc.collect()

    # 3. Crisp ink-line reinforcement (unsharp mask on luminance)
    b, g, r = cv2.split(up.astype(np.float32))
    del up
    lum = 0.114 * b + 0.587 * g + 0.299 * r
    blur = cv2.GaussianBlur(lum, (0, 0), 2.2)
    detail = np.clip((lum - blur) / 255.0, -0.35, 0.35) * 120.0
    del lum, blur

    # Softly deepen architectural ink lines without blowing highlights
    out_b = b + detail * 0.88
    out_g = g + detail * 0.94
    out_r = r + detail * 1.00
    del b, g, r, detail

    # 4. Crisp fine parchment grain so flat cobblestone/roofs look freshly printed at zoom max
    grain = make_parchment_grain(dst_size, dst_size, seed=1899)
    out_b = np.clip(out_b + grain * 5.2, 0, 255).astype(np.uint8)
    out_g = np.clip(out_g + grain * 5.6, 0, 255).astype(np.uint8)
    out_r = np.clip(out_r + grain * 6.0, 0, 255).astype(np.uint8)
    del grain

    master = cv2.merge([out_b, out_g, out_r])
    del out_b, out_g, out_r
    gc.collect()

    if preview_dir:
        preview_dir.mkdir(parents=True, exist_ok=True)
        cv2.imwrite(str(preview_dir / "diagon_overview.jpg"), cv2.resize(master, (1024, 1024), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 92])
    return write_tile_pyramid(master, "diagon_alley", LEVELS_1X1_3, tile_size=tile_size, quality=quality)


def main() -> None:
    all_ids = [
        "overland",
        "hogsmeade",
        "hogwarts",
        "hogwarts_subsolo",
        "hogwarts_terreo",
        "hogwarts_salas",
        "hogwarts_torres",
        "diagon_alley",
    ]
    parser = argparse.ArgumentParser(description="Build high-res WebP tile pyramids for VICCS Accio world maps.")
    parser.add_argument("--map", required=True, choices=all_ids + ["remaining", "all"], help="Map id (or remaining/all).")
    parser.add_argument("--tile-size", type=int, default=512)
    parser.add_argument("--quality", type=int, default=82)
    parser.add_argument("--preview-dir", type=str, default=None)
    args = parser.parse_args()

    preview_path = Path(args.preview_dir) if args.preview_dir else None
    if args.map == "all":
        targets = all_ids
    elif args.map == "remaining":
        targets = [m for m in all_ids if m != "overland"]
    else:
        targets = [args.map]

    if "overland" in targets:
        build_overland(args.tile_size, args.quality, preview_path)
    if "hogsmeade" in targets:
        build_hogsmeade(args.tile_size, args.quality, preview_path)
    hw_targets = [m for m in targets if m == "hogwarts" or m.startswith("hogwarts_")]
    if hw_targets:
        build_hogwarts_all(args.tile_size, args.quality, preview_path, hw_targets)
    if "diagon_alley" in targets:
        build_diagon_alley(args.tile_size, args.quality, preview_path)


if __name__ == "__main__":
    main()
