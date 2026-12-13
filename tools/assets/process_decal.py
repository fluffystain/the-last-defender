#!/usr/bin/env python3
"""
Process a decal (artwork with alpha) for use on a model face.

  1. Report and fill unwanted interior transparency (holes inside the silhouette).
  2. Clean the edge: one-pixel alpha tidy-up and colour bleed so mipmapping never
     pulls in black or white from transparent pixels (removes dark/light fringes).
  3. Crop to the silhouette's bounding box and pad to a multiple of 4 (KTX2-ready).
     No upscaling: the source resolution is kept.
  4. Trace the silhouette as a normalised outline (0..1, y up) so the 3D face can be
     built to match the artwork exactly.

Usage: python3 tools/assets/process_decal.py SRC.png OUT.png OUTLINE.json [--points 64]
"""
import json, sys, argparse
import numpy as np
from PIL import Image, ImageFilter


def fill_holes(mask):
    """Flood-fill the background from the border; anything not reached is inside."""
    h, w = mask.shape
    outside = np.zeros_like(mask, dtype=bool)
    stack = [(y, x) for x in range(w) for y in (0, h - 1)] + [(y, x) for y in range(h) for x in (0, w - 1)]
    while stack:
        y, x = stack.pop()
        if y < 0 or y >= h or x < 0 or x >= w or outside[y, x] or mask[y, x]:
            continue
        outside[y, x] = True
        stack.extend(((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)))
    return ~outside


def bleed(rgb, alpha, iterations=24):
    """Spread opaque colours outward into transparent pixels (premultiplied-safe padding)."""
    rgb = rgb.copy()
    known = alpha >= 250
    for _ in range(iterations):
        if known.all():
            break
        acc = np.zeros_like(rgb); cnt = np.zeros(alpha.shape)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            k = np.roll(np.roll(known, dy, 0), dx, 1)
            c = np.roll(np.roll(rgb, dy, 0), dx, 1)
            acc += c * k[..., None]; cnt += k
        grow = (~known) & (cnt > 0)
        rgb[grow] = acc[grow] / cnt[grow][:, None]
        known = known | grow
    return rgb


def trace_outline(mask, n_points):
    """Sample the silhouette boundary with rays from the centroid (the shape is star-convex)."""
    ys, xs = np.nonzero(mask)
    cy, cx = ys.mean(), xs.mean()
    h, w = mask.shape
    pts = []
    for i in range(n_points):
        a = 2 * np.pi * i / n_points
        dx, dy = np.cos(a), -np.sin(a)
        r, last = 0.0, (cx, cy)
        while True:
            x, y = cx + dx * r, cy + dy * r
            if x < 0 or y < 0 or x >= w - 1 or y >= h - 1 or not mask[int(round(y)), int(round(x))]:
                break
            last = (x, y); r += 0.5
        pts.append(last)
    return [[round(x / (w - 1), 5), round(1 - y / (h - 1), 5)] for x, y in pts]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src'); ap.add_argument('out'); ap.add_argument('outline')
    ap.add_argument('--points', type=int, default=72)
    a = ap.parse_args()

    im = np.asarray(Image.open(a.src).convert('RGBA')).astype(np.float64)
    rgb, alpha = im[..., :3], im[..., 3]
    silhouette = alpha > 127
    filled = fill_holes(silhouette)
    holes = int((filled & ~silhouette).sum())
    weak_interior = int((filled & (alpha < 250)).sum()) - int((filled & ~silhouette).sum())

    # Interior becomes fully opaque; the outer edge keeps a 1-2 px anti-aliased ramp.
    inner = np.asarray(Image.fromarray((filled * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5))) > 0
    new_alpha = np.where(inner, 255.0, np.where(filled, np.maximum(alpha, 128), alpha * (alpha > 24)))
    new_alpha = np.asarray(Image.fromarray(new_alpha.astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))).astype(np.float64)
    new_alpha[inner] = 255
    rgb = bleed(rgb, new_alpha)

    ys, xs = np.nonzero(new_alpha > 8)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    out = np.dstack([rgb, new_alpha])[y0:y1, x0:x1]
    ph, pw = (-out.shape[0]) % 4, (-out.shape[1]) % 4
    out = np.pad(out, ((0, ph), (0, pw), (0, 0)), mode='edge')
    out[out.shape[0] - ph:, :, 3] = 0 if ph else out[out.shape[0] - ph:, :, 3]
    if pw: out[:, out.shape[1] - pw:, 3] = 0
    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGBA').save(a.out, optimize=False)

    mask = (out[..., 3] > 127)
    outline = trace_outline(mask, a.points)
    report = {
        'source': a.src, 'source_size': [int(im.shape[1]), int(im.shape[0])],
        'output_size': [int(out.shape[1]), int(out.shape[0])],
        'crop_box': [int(x0), int(y0), int(x1), int(y1)],
        'aspect_w_over_h': round((x1 - x0) / (y1 - y0), 4),
        'interior_holes_filled_px': holes,
        'interior_partial_alpha_fixed_px': max(0, weak_interior),
        'outline_points': len(outline),
    }
    json.dump({'report': report, 'outline': outline}, open(a.outline, 'w'), indent=1)
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    main()
