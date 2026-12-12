/**
 * Procedural canvas textures. Everything visual is generated at load time, so
 * the repository needs no binary art assets and has no licensing concerns.
 * Textures are cached per key and tracked so environments can dispose them.
 */
import * as THREE from 'three';

const cache = new Map();

/** Deterministic PRNG so textures look the same every visit. */
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function canvasTexture(key, w, h, draw, { repeat = [1, 1], srgb = true, mipmaps = true } = {}) {
  if (cache.has(key)) return cache.get(key);
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  draw(g, w, h);
  const tex = new THREE.CanvasTexture(c);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = 4;
  tex.generateMipmaps = mipmaps;
  cache.set(key, tex);
  return tex;
}

/** Variant of a cached texture with its own repeat values (shares the image). */
export function repeated(tex, rx, ry) {
  const t = tex.clone();
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

export function disposeTextureCache() {
  for (const t of cache.values()) t.dispose();
  cache.clear();
}

function speckle(g, w, h, r, count, colors, alpha = 0.15, size = [1, 3]) {
  for (let i = 0; i < count; i++) {
    g.globalAlpha = alpha * (0.4 + r() * 0.6);
    g.fillStyle = colors[(r() * colors.length) | 0];
    const s = size[0] + r() * (size[1] - size[0]);
    g.fillRect(r() * w, r() * h, s, s);
  }
  g.globalAlpha = 1;
}

export function stoneBlocks(seed = 3, base = '#8d877c') {
  return canvasTexture(`stone-${seed}-${base}`, 512, 512, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#5b564e';
    g.fillRect(0, 0, w, h);
    const rows = 8, rh = h / rows;
    for (let y = 0; y < rows; y++) {
      let x = (y % 2) * -40 - r() * 30;
      while (x < w) {
        const bw = 70 + r() * 70;
        const shade = (r() - 0.5) * 30;
        const c = new THREE.Color(base).offsetHSL(0, (r() - 0.5) * 0.05, shade / 255);
        g.fillStyle = `#${c.getHexString()}`;
        g.fillRect(x + 3, y * rh + 3, bw - 6, rh - 6);
        // bevel highlight / shadow
        g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x + 3, y * rh + 3, bw - 6, 4);
        g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x + 3, y * rh + rh - 7, bw - 6, 4);
        x += bw;
      }
    }
    speckle(g, w, h, r, 4000, ['#000', '#fff', '#6b6457'], 0.12);
    // moss/stains
    for (let i = 0; i < 25; i++) {
      g.globalAlpha = 0.08;
      g.fillStyle = r() > 0.5 ? '#4c5a35' : '#3a332a';
      g.beginPath(); g.ellipse(r() * w, r() * h, 10 + r() * 40, 6 + r() * 20, 0, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
  });
}

export function woodPlanks(seed = 5, base = '#7a5634', plankCount = 6, vertical = false) {
  return canvasTexture(`wood-${seed}-${base}-${plankCount}-${vertical}`, 512, 512, (g, w, h) => {
    const r = rng(seed);
    const n = plankCount, ph = h / n;
    for (let i = 0; i < n; i++) {
      const c = new THREE.Color(base).offsetHSL(0, 0, (r() - 0.5) * 0.08);
      g.fillStyle = `#${c.getHexString()}`;
      g.fillRect(0, i * ph, w, ph);
      // grain
      for (let k = 0; k < 40; k++) {
        g.strokeStyle = `rgba(40,25,10,${0.05 + r() * 0.1})`;
        g.lineWidth = 1 + r() * 1.5;
        g.beginPath();
        const y0 = i * ph + r() * ph;
        g.moveTo(0, y0);
        for (let x = 0; x <= w; x += 32) g.lineTo(x, y0 + Math.sin(x * 0.02 + k) * 2 + (r() - 0.5) * 2);
        g.stroke();
      }
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(0, i * ph, w, 3);
      // nails
      g.fillStyle = 'rgba(30,30,30,0.7)';
      for (let x = 30; x < w; x += 170) g.fillRect(x + r() * 10, i * ph + 8, 4, 4);
    }
    if (vertical) {
      const img = g.getImageData(0, 0, w, h);
      g.putImageData(img, 0, 0);
    }
  });
}

export function grass(seed = 9) {
  return canvasTexture(`grass-${seed}`, 512, 512, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#56683a'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, r, 9000, ['#6b7f45', '#465730', '#7d8a4f', '#5e5435'], 0.35, [1, 4]);
    for (let i = 0; i < 40; i++) {
      g.globalAlpha = 0.12; g.fillStyle = r() > 0.6 ? '#6f6040' : '#3f5228';
      g.beginPath(); g.ellipse(r() * w, r() * h, 20 + r() * 60, 10 + r() * 30, r() * 3, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
  });
}

export function dirt(seed = 11) {
  return canvasTexture(`dirt-${seed}`, 256, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#6f5c43'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, r, 5000, ['#5a4833', '#87725a', '#4b3c2a'], 0.4, [1, 3]);
  });
}

export function asphalt(seed = 13) {
  return canvasTexture(`asphalt-${seed}`, 512, 512, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#2f3134'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, r, 14000, ['#45484c', '#24262a', '#55575a'], 0.5, [1, 2]);
    g.strokeStyle = 'rgba(20,20,20,0.6)'; g.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 60; g.lineTo(x, y); }
      g.stroke();
    }
  });
}

export function paving(seed = 17) {
  return canvasTexture(`paving-${seed}`, 256, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#6e6c68'; g.fillRect(0, 0, w, h);
    const n = 4, s = w / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const c = 0x8a + ((r() - 0.5) * 20) | 0;
      g.fillStyle = `rgb(${c},${c - 2},${c - 6})`;
      g.fillRect(x * s + 2, y * s + 2, s - 4, s - 4);
    }
    speckle(g, w, h, r, 2000, ['#555', '#999'], 0.2);
  });
}

export function facade(seed, { wall = '#8c6f5a', brick = true, lit = 0.35, floors = 4, cols = 4, shopName = null, awning = '#2c6e63' } = {}) {
  return canvasTexture(`facade-${seed}-${wall}-${shopName}`, 512, 1024, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = wall; g.fillRect(0, 0, w, h);
    if (brick) {
      for (let y = 0; y < h; y += 16) {
        for (let x = ((y / 16) % 2) * -16; x < w; x += 32) {
          g.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.08})`;
          g.fillRect(x, y, 30, 14);
        }
        g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, y + 14, w, 2);
      }
    } else speckle(g, w, h, r, 3000, ['#fff', '#000'], 0.05);
    const shopH = h * 0.22;
    const fh = (h - shopH) / floors;
    const cw = w / cols;
    for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
      const x = c * cw + cw * 0.2, y = f * fh + fh * 0.18, ww = cw * 0.6, wh = fh * 0.62;
      g.fillStyle = '#d9d2c3'; g.fillRect(x - 5, y - 5, ww + 10, wh + 10);
      const on = r() < lit;
      const grad = g.createLinearGradient(x, y, x, y + wh);
      if (on) { grad.addColorStop(0, '#ffd890'); grad.addColorStop(1, '#c9873e'); }
      else { grad.addColorStop(0, '#2c3442'); grad.addColorStop(1, '#151a22'); }
      g.fillStyle = grad; g.fillRect(x, y, ww, wh);
      g.fillStyle = 'rgba(255,255,255,0.65)'; g.fillRect(x + ww / 2 - 2, y, 4, wh); g.fillRect(x, y + wh / 2 - 2, ww, 4);
    }
    // Shop front
    const sy = h - shopH;
    g.fillStyle = '#1d1f22'; g.fillRect(0, sy, w, shopH);
    const glow = g.createLinearGradient(0, sy, 0, h);
    glow.addColorStop(0, '#f3d9a4'); glow.addColorStop(1, '#a1743f');
    g.fillStyle = glow; g.fillRect(w * 0.06, sy + shopH * 0.3, w * 0.55, shopH * 0.62);
    g.fillStyle = '#3b2d22'; g.fillRect(w * 0.7, sy + shopH * 0.3, w * 0.2, shopH * 0.7);
    g.fillStyle = awning; g.fillRect(0, sy, w, shopH * 0.22);
    for (let x = 0; x < w; x += 40) { g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x, sy, 20, shopH * 0.22); }
    if (shopName) {
      g.fillStyle = '#f5f1e6';
      g.font = `bold ${Math.round(shopH * 0.15)}px Georgia, serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(shopName, w / 2, sy + shopH * 0.11);
    }
  }, { repeat: [1, 1] });
}

export function clothBanner(seed, colorA, colorB, emblem = 'chevron') {
  return canvasTexture(`banner-${seed}-${colorA}-${colorB}-${emblem}`, 256, 512, (g, w, h) => {
    g.fillStyle = colorA; g.fillRect(0, 0, w, h);
    g.fillStyle = colorB;
    if (emblem === 'chevron') {
      g.beginPath(); g.moveTo(0, h * 0.45); g.lineTo(w / 2, h * 0.25); g.lineTo(w, h * 0.45); g.lineTo(w, h * 0.58); g.lineTo(w / 2, h * 0.38); g.lineTo(0, h * 0.58); g.fill();
    } else if (emblem === 'cross') {
      g.fillRect(w * 0.42, h * 0.1, w * 0.16, h * 0.7); g.fillRect(w * 0.15, h * 0.3, w * 0.7, h * 0.1);
    } else if (emblem === 'stripes') {
      for (let i = 0; i < 6; i++) g.fillRect(0, i * h / 6, w, h / 12);
    } else {
      g.beginPath(); g.arc(w / 2, h * 0.38, w * 0.25, 0, Math.PI * 2); g.fill();
    }
    // swallowtail fringe shading
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, 8, h); g.fillRect(w - 8, 0, 8, h);
    g.fillStyle = 'rgba(255,215,120,0.8)'; g.fillRect(0, 0, w, 10);
  }, { repeat: [1, 1] });
}

export function heraldicShield() {
  return canvasTexture('heraldic-shield', 512, 512, (g, w, h) => {
    g.fillStyle = '#20407a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c9a23a';
    g.fillRect(w / 2, 0, w / 2, h / 2); g.fillRect(0, h / 2, w / 2, h / 2);
    g.fillStyle = '#7a1f1f';
    g.beginPath(); g.moveTo(0, h * 0.62); g.lineTo(w / 2, h * 0.32); g.lineTo(w, h * 0.62); g.lineTo(w, h * 0.76); g.lineTo(w / 2, h * 0.46); g.lineTo(0, h * 0.76); g.fill();
    const r = rng(77);
    speckle(g, w, h, r, 2500, ['#000', '#fff'], 0.07, [1, 4]);
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 3;
    for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(i * w / 8, 0); g.lineTo(i * w / 8, h); g.stroke(); }
  }, { repeat: [1, 1] });
}

export function vikingShieldFace(variant = 0) {
  const palettes = [['#8e2b20', '#e7dcc2'], ['#21486b', '#e2c25a'], ['#2f5a36', '#e3d6b4'], ['#e1d3b1', '#3d2a1f']];
  const [a, b] = palettes[variant % palettes.length];
  return canvasTexture(`viking-shield-${variant}`, 512, 512, (g, w, h) => {
    const cx = w / 2, cy = h / 2;
    g.fillStyle = a; g.fillRect(0, 0, w, h);
    g.fillStyle = b;
    const parts = variant % 2 === 0 ? 8 : 4;
    for (let i = 0; i < parts; i += 2) {
      g.beginPath(); g.moveTo(cx, cy);
      g.arc(cx, cy, w, (i / parts) * Math.PI * 2, ((i + 1) / parts) * Math.PI * 2);
      g.closePath(); g.fill();
    }
    const r = rng(variant + 30);
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2;
    for (let x = 0; x < w; x += 42) { g.beginPath(); g.moveTo(x + r() * 4, 0); g.lineTo(x, h); g.stroke(); }
    speckle(g, w, h, r, 2500, ['#000', '#fff'], 0.08, [1, 4]);
  }, { repeat: [1, 1] });
}

export function sailTexture() {
  return canvasTexture('sail', 512, 512, (g, w, h) => {
    const stripes = 7, sw = w / stripes;
    for (let i = 0; i < stripes; i++) { g.fillStyle = i % 2 ? '#e8dcc0' : '#9c2a22'; g.fillRect(i * sw, 0, sw, h); }
    const r = rng(41);
    speckle(g, w, h, r, 3000, ['#000', '#fff'], 0.06, [1, 3]);
    g.strokeStyle = 'rgba(60,40,20,0.25)';
    for (let y = 0; y < h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  }, { repeat: [1, 1] });
}

export function rockTexture(seed = 21) {
  return canvasTexture(`rock-${seed}`, 256, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#6d6c68'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, r, 5000, ['#4d4c49', '#8a8984', '#5a5c55'], 0.5, [1, 5]);
  });
}

export function roofTiles(seed = 23, base = '#7a3d2b') {
  return canvasTexture(`roof-${seed}-${base}`, 256, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) for (let x = ((y / 16) % 2) * 12; x < w; x += 24) {
      g.fillStyle = `rgba(0,0,0,${0.1 + r() * 0.2})`;
      g.beginPath(); g.arc(x + 12, y + 16, 12, Math.PI, 0); g.fill();
    }
  });
}

/** Soft round sprite used for particles, flames, glows and smoke. */
export function radialSprite(key = 'radial', inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  return canvasTexture(`sprite-${key}`, 128, 128, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grad.addColorStop(0, inner);
    grad.addColorStop(1, outer);
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  }, { mipmaps: true });
}

export function smokeSprite() {
  return canvasTexture('sprite-smoke', 128, 128, (g, w, h) => {
    const r = rng(5);
    for (let i = 0; i < 14; i++) {
      const x = w / 2 + (r() - 0.5) * w * 0.4, y = h / 2 + (r() - 0.5) * h * 0.4, rad = w * (0.18 + r() * 0.2);
      const grad = g.createRadialGradient(x, y, 0, x, y, rad);
      grad.addColorStop(0, 'rgba(255,255,255,0.35)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
    }
  });
}

export function flameSprite() {
  return canvasTexture('sprite-flame', 64, 128, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h * 0.7, 2, w / 2, h * 0.6, h * 0.5);
    grad.addColorStop(0, 'rgba(255,250,210,1)');
    grad.addColorStop(0.3, 'rgba(255,180,60,0.95)');
    grad.addColorStop(0.7, 'rgba(230,80,20,0.5)');
    grad.addColorStop(1, 'rgba(120,20,0,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(w / 2, 0);
    g.quadraticCurveTo(w, h * 0.6, w / 2, h);
    g.quadraticCurveTo(0, h * 0.6, w / 2, 0);
    g.fill();
  });
}

export function splatTexture() {
  return canvasTexture('splat', 128, 128, (g, w, h) => {
    const r = rng(8);
    g.fillStyle = 'rgba(200,40,25,0.9)';
    g.beginPath(); g.arc(w / 2, h / 2, w * 0.22, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 14; i++) {
      const a = r() * Math.PI * 2, d = w * (0.2 + r() * 0.25);
      g.beginPath(); g.arc(w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, 3 + r() * 8, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgba(240,200,120,0.6)';
    for (let i = 0; i < 10; i++) { g.beginPath(); g.arc(w / 2 + (r() - 0.5) * 30, h / 2 + (r() - 0.5) * 30, 2, 0, Math.PI * 2); g.fill(); }
  });
}

export function labelTexture(key, text, { bg = '#c8102e', fg = '#fff', w = 256, h = 128, font = 'bold 44px sans-serif' } = {}) {
  return canvasTexture(`label-${key}`, w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2);
  }, { repeat: [1, 1] });
}

export function newspaperTexture() {
  return canvasTexture('newspaper', 256, 256, (g, w, h) => {
    const r = rng(12);
    g.fillStyle = '#e4e0d4'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#333';
    g.font = 'bold 26px Georgia, serif'; g.fillText('THE DAILY', 20, 34);
    for (let y = 50; y < h; y += 9) for (let x = 10; x < w - 10; x += 80) g.fillRect(x, y, 60 + r() * 10, 3);
  });
}

export function tennisTexture() {
  return canvasTexture('tennis', 128, 64, (g, w, h) => {
    g.fillStyle = '#d4e23c'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f7f7ef'; g.lineWidth = 4;
    g.beginPath();
    for (let x = 0; x <= w; x += 2) { const y = h / 2 + Math.sin((x / w) * Math.PI * 4) * h * 0.28; if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); }
    g.stroke();
  });
}

export function canTexture(seed, color) {
  return canvasTexture(`can-${seed}`, 128, 64, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.beginPath(); g.ellipse(w * 0.3, h / 2, 14, 18, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(0, 6, w, 4); g.fillRect(0, h - 10, w, 4);
  });
}
