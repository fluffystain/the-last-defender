#!/usr/bin/env python3
"""
Automatic checks for incoming artwork, run before anything reaches visual approval.

  tile   seamless PBR/colour tiles: size, seam visibility on both axes, baked lighting
  decal  artwork with transparency: real alpha, no interior holes, clean edges
  ref    modelling references: readable size only

Usage: python3 tools/assets/validate_texture.py --kind tile FILE [FILE ...] [--json]
Exit code 1 if any file fails. Thresholds are deliberately forgiving; tune in THRESHOLDS.
"""
import argparse, json, sys
import numpy as np
from PIL import Image

THRESHOLDS = {
    'tile_min_px': 1024,        # production tiles; smaller ones are reported as prototypes
    'seam_ratio_max': 1.6,      # edge-to-edge difference vs typical neighbour difference
    'lighting_gradient_max': 0.10,  # large-scale brightness slope as a fraction of mean brightness
    'ref_min_px': 400,
}


def luminance(rgb):
    return rgb[..., 0] * 0.2126 + rgb[..., 1] * 0.7152 + rgb[..., 2] * 0.0722


def seam_ratio(lum, axis):
    """How much stronger the wrap-around join is than an ordinary neighbouring pair."""
    a = np.moveaxis(lum, axis, 0)
    diffs = np.abs(np.diff(a, axis=0)).mean(axis=1)   # per neighbouring pair
    wrap = np.abs(a[0] - a[-1]).mean()
    typical = np.median(diffs) + 1e-6
    return float(wrap / typical)


def lighting_gradient(lum):
    """Fit a plane to an 8 x 8 average of brightness; return the slope across the image."""
    h, w = lum.shape
    small = np.asarray(Image.fromarray(lum.astype(np.float32)).resize((8, 8), Image.BOX))
    yy, xx = np.mgrid[0:8, 0:8]
    A = np.c_[xx.ravel(), yy.ravel(), np.ones(64)]
    coef, *_ = np.linalg.lstsq(A, small.ravel(), rcond=None)
    slope = np.hypot(coef[0], coef[1]) * 8
    return float(slope / (small.mean() + 1e-6))


def fill_outside(mask):
    h, w = mask.shape
    out = np.zeros_like(mask, dtype=bool)
    stack = [(0, x) for x in range(w)] + [(h - 1, x) for x in range(w)] + [(y, 0) for y in range(h)] + [(y, w - 1) for y in range(h)]
    while stack:
        y, x = stack.pop()
        if 0 <= y < h and 0 <= x < w and not out[y, x] and not mask[y, x]:
            out[y, x] = True
            stack += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
    return out


def check(path, kind):
    im = Image.open(path)
    w, h = im.size
    rgba = np.asarray(im.convert('RGBA')).astype(np.float64)
    rgb, alpha = rgba[..., :3] / 255, rgba[..., 3]
    issues, info = [], {'size': [w, h], 'mode': im.mode}
    if kind == 'tile':
        lum = luminance(rgb)
        sx, sy = seam_ratio(lum, 1), seam_ratio(lum, 0)
        grad = lighting_gradient(lum)
        info.update(seam_ratio_x=round(sx, 2), seam_ratio_y=round(sy, 2), lighting_gradient=round(grad, 3))
        if min(w, h) < THRESHOLDS['tile_min_px']:
            issues.append(f'only {w} x {h} px; production tiles need {THRESHOLDS["tile_min_px"]} px or more')
        if max(sx, sy) > THRESHOLDS['seam_ratio_max']:
            issues.append(f'visible seam when tiled (ratio {max(sx, sy):.2f} > {THRESHOLDS["seam_ratio_max"]})')
        if grad > THRESHOLDS['lighting_gradient_max']:
            issues.append(f'baked lighting: brightness slopes {grad:.0%} across the image')
        if w % 4 or h % 4:
            issues.append('dimensions must be multiples of 4 for KTX2')
    elif kind == 'decal':
        if im.mode not in ('RGBA', 'LA') or alpha.min() > 0:
            issues.append('no real transparency (needs an alpha channel with transparent background)')
        else:
            mask = alpha > 127
            holes = int((~fill_outside(mask) & ~mask).sum())
            info['interior_holes_px'] = holes
            if holes:
                issues.append(f'{holes} transparent pixels inside the artwork')
            edge = (alpha > 8) & (alpha < 247)
            lum = luminance(rgb)
            halo = int(((lum > 0.9) & edge).sum() + ((lum < 0.04) & edge).sum())
            info['edge_halo_px'] = halo
            if halo > 0.05 * max(1, edge.sum()):
                issues.append('white or black halo along the edge')
    else:
        if min(w, h) < THRESHOLDS['ref_min_px']:
            issues.append(f'reference only {w} x {h} px; fine detail will be guesswork')
    return {'file': path, 'kind': kind, 'pass': not issues, 'issues': issues, **info}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--kind', choices=['tile', 'decal', 'ref'], required=True)
    ap.add_argument('files', nargs='+')
    ap.add_argument('--json', action='store_true')
    a = ap.parse_args()
    results = [check(f, a.kind) for f in a.files]
    if a.json:
        print(json.dumps(results, indent=2))
    else:
        for r in results:
            print(f"{'PASS' if r['pass'] else 'FAIL'}  {r['file']}")
            for i in r['issues']:
                print(f'      - {i}')
    sys.exit(0 if all(r['pass'] for r in results) else 1)


if __name__ == '__main__':
    main()
