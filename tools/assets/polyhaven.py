#!/usr/bin/env python3
"""
Poly Haven sourcing for The Last Defender (offline pipeline only: the game never calls
the API; approved files are processed and hosted with the game).

  shortlist SPEC.json   search the catalogue for each slot, write ranked candidates and
                        a contact sheet of their thumbnails for visual approval
  fetch SPEC.json       for slots with an "approved" asset id: download the PBR maps
                        (or the HDRI) at the requested resolution, verify MD5, colour-match
                        to the slot's reference palette if given, and update the register

API terms (https://github.com/Poly-Haven/Public-API/blob/main/ToS.md): every request carries
a unique User-Agent naming this software; requests are cached and spaced; 429 responses
honour Retry-After. Assets are CC0, so no attribution is required in the shipped game;
the source of every file is still recorded in art-src/register.json.
"""
import argparse, hashlib, io, json, os, sys, time, urllib.parse, urllib.request
from pathlib import Path

API = 'https://api.polyhaven.com'
UA = 'TheLastDefender-AssetPipeline/1.0 (+https://github.com/fluffystain/the-last-defender)'
ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / '.cache' / 'polyhaven'
API_TTL = 7 * 24 * 3600          # metadata cache lifetime
SPACING = 0.6                    # seconds between live API requests

# Poly Haven map keys -> our names. The API exposes maps under these keys; anything
# else that is present is recorded but not downloaded unless the slot asks for it.
MAP_KEYS = {
    'albedo': ['Diffuse', 'diff', 'Color'],
    'normal': ['nor_gl', 'Normal'],
    'roughness': ['Rough', 'rough'],
    'ao': ['AO', 'ao'],
    'displacement': ['Displacement', 'disp'],
    'arm': ['arm'],               # AO / Roughness / Metalness packed - matches our ORM
    'metalness': ['Metal', 'metal'],
}
_last = [0.0]


def _get(url, binary=False):
    wait = SPACING - (time.time() - _last[0])
    if wait > 0:
        time.sleep(wait)
    for attempt in range(4):
        req = urllib.request.Request(url, headers={'User-Agent': UA, 'Referer': 'https://github.com/fluffystain/the-last-defender'})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                _last[0] = time.time()
                data = r.read()
                return data if binary else json.loads(data)
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < 3:
                time.sleep(int(e.headers.get('Retry-After', '10')))
                continue
            raise


def api(path, **params):
    """Cached GET on the API (JSON)."""
    q = urllib.parse.urlencode({k: v for k, v in params.items() if v is not None})
    url = f'{API}{path}' + (f'?{q}' if q else '')
    key = hashlib.sha1(url.encode()).hexdigest()
    f = CACHE / 'api' / f'{key}.json'
    if f.exists() and time.time() - f.stat().st_mtime < API_TTL:
        return json.loads(f.read_text())
    data = _get(url)
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(data))
    return data


def download(url, md5):
    """Download once; files are cached by MD5 and verified."""
    f = CACHE / 'files' / f'{md5}{Path(urllib.parse.urlparse(url).path).suffix}'
    if f.exists() and hashlib.md5(f.read_bytes()).hexdigest() == md5:
        return f
    data = _get(url, binary=True)
    if md5 and hashlib.md5(data).hexdigest() != md5:
        raise RuntimeError(f'MD5 mismatch for {url}')
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_bytes(data)
    return f


def shortlist(spec_path, out_dir):
    spec = json.loads(Path(spec_path).read_text())
    out_dir = Path(out_dir); out_dir.mkdir(parents=True, exist_ok=True)
    result = {'generated': time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime()), 'slots': []}
    for slot in spec['slots']:
        t = slot['type']
        found = api('/search', q=slot['query'].strip().lower(), t=t, limit=slot.get('candidates', 6) * 3)
        meta = api('/assets', type=t)
        cands = []
        for r in found.get('results', []):
            sid = r['slug'] if isinstance(r, dict) else r
            m = meta.get(sid, {})
            tags = set(m.get('tags', []) + m.get('categories', []))
            if slot.get('exclude_tags') and tags & set(slot['exclude_tags']):
                continue
            cands.append({'id': sid, 'name': m.get('name', sid), 'score': r.get('score') if isinstance(r, dict) else None,
                          'categories': m.get('categories', []), 'tags': m.get('tags', []),
                          'dimensions_mm': m.get('dimensions'), 'max_resolution': m.get('max_resolution'),
                          'thumbnail': m.get('thumbnail_url'), 'page': f'https://polyhaven.com/a/{sid}'})
            if len(cands) >= slot.get('candidates', 6):
                break
        result['slots'].append({'id': slot['id'], 'query': slot['query'], 'type': t, 'candidates': cands})
        print(f"{slot['id']}: {', '.join(c['id'] for c in cands)}")
    (out_dir / 'shortlist.json').write_text(json.dumps(result, indent=2))
    contact_sheet(result, out_dir / 'shortlist.png')
    return result


def contact_sheet(result, path):
    """One row per slot, thumbnails left to right in ranked order, labelled."""
    from PIL import Image, ImageDraw
    rows = result['slots']; cols = max((len(s['candidates']) for s in rows), default=1)
    T, pad, lab = 256, 12, 44
    sheet = Image.new('RGB', (pad + cols * (T + pad) + 140, pad + len(rows) * (T + lab + pad)), (24, 26, 32))
    d = ImageDraw.Draw(sheet)
    for ri, s in enumerate(rows):
        y = pad + ri * (T + lab + pad)
        d.text((pad, y + T // 2), s['id'], fill=(214, 178, 94))
        for ci, c in enumerate(s['candidates']):
            x = 140 + ci * (T + pad)
            try:
                img = Image.open(io.BytesIO(_get(c['thumbnail'], binary=True))).convert('RGB') if c.get('thumbnail') else None
            except Exception:
                img = None
            if img:
                img.thumbnail((T, T)); sheet.paste(img, (x, y))
            d.text((x, y + T + 6), f"{ci + 1}. {c['id']}"[:40], fill=(240, 236, 226))
    sheet.save(path)


def colour_match(img, ref):
    """Reinhard colour transfer in Lab-like space: keeps the material, shifts its palette."""
    import numpy as np
    from PIL import Image
    def to_lab(a):
        return np.asarray(a.convert('LAB')).astype(np.float64)
    src, tgt = to_lab(img), to_lab(ref)
    out = (src - src.mean((0, 1))) / (src.std((0, 1)) + 1e-6) * tgt.std((0, 1)) + tgt.mean((0, 1))
    out[..., 0] = src[..., 0] * 0.35 + out[..., 0] * 0.65   # keep most of the original lightness detail
    return Image.fromarray(np.clip(out, 0, 255).astype('uint8'), 'LAB').convert('RGB')


def fetch(spec_path):
    from PIL import Image
    spec = json.loads(Path(spec_path).read_text())
    reg_path = ROOT / 'art-src' / 'register.json'
    reg = json.loads(reg_path.read_text()) if reg_path.exists() else {'assets': []}
    for slot in spec['slots']:
        aid = slot.get('approved')
        if not aid:
            continue
        files = api(f'/files/{aid}')
        info = api(f'/info/{aid}')
        res = slot.get('resolution', '2k')
        dest = ROOT / 'art-src' / slot.get('level', 'common') / 'polyhaven' / slot['id']
        dest.mkdir(parents=True, exist_ok=True)
        got = {}
        if slot['type'] == 'hdris':
            entry = files['hdri'][res]['hdr']
            f = download(entry['url'], entry['md5'])
            out = dest / f"{slot['id']}_{aid}_{res}.hdr"; out.write_bytes(f.read_bytes())
            got['hdri'] = (out, entry)
        else:
            for ours in slot.get('maps', ['albedo', 'normal', 'roughness', 'ao', 'displacement', 'arm']):
                key = next((k for k in MAP_KEYS[ours] if k in files), None)
                if not key or res not in files[key]:
                    print(f"  {slot['id']}: no {ours} map at {res}"); continue
                fmt = 'png' if 'png' in files[key][res] else next(iter(files[key][res]))
                entry = files[key][res][fmt]
                f = download(entry['url'], entry['md5'])
                out = dest / f"{slot['id']}_{aid}_{ours}_{res}.{fmt}"
                out.write_bytes(f.read_bytes())
                got[ours] = (out, entry)
            if 'albedo' in got and slot.get('colour_reference'):
                ref = Image.open(ROOT / slot['colour_reference']).convert('RGB')
                matched = colour_match(Image.open(got['albedo'][0]).convert('RGB'), ref)
                mo = dest / f"{slot['id']}_{aid}_albedo_{res}_colourmatched.png"
                matched.save(mo)
                got['albedo_colourmatched'] = (mo, {'url': None, 'md5': None, 'size': mo.stat().st_size})
        for ours, (path, entry) in got.items():
            b = path.read_bytes()
            reg['assets'] = [a for a in reg['assets'] if a.get('file') != str(path.relative_to(ROOT))]
            reg['assets'].append({
                'id': slot['id'], 'file': str(path.relative_to(ROOT)), 'map': ours, 'resolution': res,
                'bytes': len(b), 'sha256': hashlib.sha256(b).hexdigest(), 'md5_source': entry.get('md5'),
                'origin': 'Poly Haven', 'polyhaven_id': aid, 'source_url': f'https://polyhaven.com/a/{aid}',
                'download_url': entry.get('url'), 'licence': 'CC0 1.0 (no attribution required)',
                'authors': list((info.get('authors') or {}).keys()),
                'status': 'downloaded - awaiting visual approval', 'approved': False,
            })
            print(f"  {slot['id']}: {ours} -> {path.relative_to(ROOT)} ({len(b)//1024} KB)")
    reg_path.write_text(json.dumps(reg, indent=2))


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('command', choices=['shortlist', 'fetch'])
    ap.add_argument('spec')
    ap.add_argument('--out', default=str(ROOT / 'art-build' / 'polyhaven'))
    a = ap.parse_args()
    shortlist(a.spec, a.out) if a.command == 'shortlist' else fetch(a.spec)
