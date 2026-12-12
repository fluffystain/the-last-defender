/**
 * Procedural projectile meshes with clear silhouettes. Orientable projectiles
 * (arrows, bolts, spears) point along local +Z. Geometries and materials are
 * shared between pooled instances and disposed when the level changes.
 */
import * as THREE from 'three';
import { flameSprite, radialSprite, tennisTexture, newspaperTexture, canTexture, woodPlanks, rng } from '../environments/textures.js';

let shared = new Map();
const owned = [];

function once(key, make) {
  if (!shared.has(key)) { const v = make(); shared.set(key, v); owned.push(v); }
  return shared.get(key);
}

export function disposeProjectileAssets() {
  for (const o of owned) { if (o && typeof o.dispose === 'function') o.dispose(); }
  owned.length = 0;
  shared = new Map();
}

const lambert = (key, opts) => once(`m-${key}`, () => new THREE.MeshLambertMaterial(opts));
const phong = (key, opts) => once(`m-${key}`, () => new THREE.MeshPhongMaterial(opts));

function cylZ(key, r1, r2, len, seg = 8) {
  return once(`g-${key}`, () => { const g = new THREE.CylinderGeometry(r1, r2, len, seg); g.rotateX(Math.PI / 2); return g; });
}

function lumpy(key, radius, detail, amount, seed) {
  return once(`g-${key}`, () => {
    const g = new THREE.IcosahedronGeometry(radius, detail);
    const p = g.attributes.position, r = rng(seed), v = new THREE.Vector3();
    const map = new Map();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
      if (!map.has(k)) map.set(k, 1 + (r() - 0.5) * amount);
      v.multiplyScalar(map.get(k));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  });
}

const M = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };

function arrowParts(group, { len = 0.78, shaftR = 0.0075, shaftColor = 0x9a7650, fletch = 0xe8e1d0 } = {}) {
  group.add(M(cylZ(`shaft-${len}-${shaftR}`, shaftR, shaftR, len, 6), lambert(`shaft-${shaftColor}`, { color: shaftColor })));
  const head = once('g-arrowhead', () => { const g = new THREE.ConeGeometry(0.018, 0.07, 4); g.rotateX(Math.PI / 2); return g; });
  group.add(M(head, phong('iron', { color: 0x5d6168, specular: 0xbbbbbb, shininess: 50 }), 0, 0, len / 2 + 0.03));
  const fl = once('g-fletch', () => {
    const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0.022, 0.02); s.lineTo(0.022, 0.1); s.lineTo(0, 0.12); s.closePath();
    const g = new THREE.ShapeGeometry(s); g.rotateX(Math.PI / 2); return g;
  });
  const fm = lambert(`fletch-${fletch}`, { color: fletch, side: THREE.DoubleSide });
  for (let i = 0; i < 3; i++) {
    const f = M(fl, fm, 0, 0, -len / 2 - 0.0);
    f.rotation.z = (i / 3) * Math.PI * 2;
    group.add(f);
  }
}

const BUILDERS = {
  arrow(g) { arrowParts(g); },
  fireArrow(g) {
    arrowParts(g, { shaftColor: 0x6b4a2c, fletch: 0x7a1f1f });
    const ember = M(once('g-ember', () => new THREE.SphereGeometry(0.028, 8, 6)), once('m-ember', () => new THREE.MeshBasicMaterial({ color: 0xff8a2a })), 0, 0, 0.33);
    g.add(ember);
    const flame = new THREE.Sprite(once('m-flame', () => new THREE.SpriteMaterial({ map: flameSprite(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
    flame.scale.set(0.14, 0.24, 1);
    flame.position.set(0, 0.04, 0.3);
    flame.name = 'flame';
    g.add(flame);
  },
  bolt(g) {
    g.add(M(cylZ('bolt-shaft', 0.01, 0.01, 0.4, 6), lambert('boltwood', { color: 0x7d5d3a })));
    const head = once('g-bolthead', () => { const c = new THREE.ConeGeometry(0.02, 0.06, 4); c.rotateX(Math.PI / 2); return c; });
    g.add(M(head, phong('iron', { color: 0x5d6168, specular: 0xbbbbbb, shininess: 50 }), 0, 0, 0.23));
    const vane = once('g-vane', () => new THREE.BoxGeometry(0.002, 0.03, 0.07));
    const vm = lambert('vane', { color: 0x2b2b2b });
    for (let i = 0; i < 2; i++) { const v = M(vane, vm, 0, 0, -0.16); v.rotation.z = i * Math.PI / 2; g.add(v); }
  },
  spear(g) {
    g.add(M(cylZ('spear-shaft', 0.014, 0.016, 1.6, 7), lambert('spearwood', { color: 0x8b6a44 })));
    const head = once('g-spearhead', () => { const c = new THREE.ConeGeometry(0.03, 0.22, 4); c.rotateX(Math.PI / 2); c.scale(1, 0.35, 1); return c; });
    g.add(M(head, phong('steelP', { color: 0xaab0b8, specular: 0xffffff, shininess: 80 }), 0, 0, 0.9));
    g.add(M(cylZ('spear-socket', 0.02, 0.02, 0.06, 7), phong('iron', { color: 0x5d6168, specular: 0xbbbbbb, shininess: 50 }), 0, 0, 0.78));
  },
  stone(g) { g.add(M(lumpy('stone', 0.055, 1, 0.35, 3), lambert('stone', { color: 0x8a8680, flatShading: true }))); },
  rock(g) { g.add(M(lumpy('rock', 0.15, 1, 0.4, 4), lambert('rock', { color: 0x77736c, flatShading: true }))); },
  debris(g) {
    const wm = once('m-plankwood', () => new THREE.MeshLambertMaterial({ map: woodPlanks(81, '#8d6a43', 2) }));
    g.add(M(once('g-deb1', () => new THREE.BoxGeometry(0.32, 0.07, 0.05)), wm));
    const c = M(once('g-deb2', () => new THREE.BoxGeometry(0.06, 0.18, 0.045)), wm, 0.07, 0.03, 0.0);
    c.rotation.z = 0.4; g.add(c);
  },
  siegePiece(g) {
    const wm = once('m-beam', () => new THREE.MeshLambertMaterial({ map: woodPlanks(82, '#6e4f30', 2) }));
    g.add(M(once('g-beam', () => new THREE.BoxGeometry(0.75, 0.14, 0.14)), wm));
    g.add(M(once('g-band', () => new THREE.BoxGeometry(0.05, 0.16, 0.16)), phong('iron', { color: 0x5d6168, specular: 0xbbbbbb, shininess: 50 }), 0.2));
    const sp = M(once('g-splinter', () => new THREE.ConeGeometry(0.07, 0.2, 5)), wm, -0.46, 0, 0);
    sp.rotation.z = Math.PI / 2; g.add(sp);
  },
  tennisBall(g) { g.add(M(once('g-ball', () => new THREE.SphereGeometry(0.034, 14, 10)), once('m-tennis', () => new THREE.MeshLambertMaterial({ map: tennisTexture() })))); },
  bottle(g) {
    const geo = once('g-bottle', () => {
      const pts = [[0, 0], [0.032, 0], [0.034, 0.01], [0.034, 0.15], [0.026, 0.19], [0.013, 0.215], [0.013, 0.235], [0, 0.235]].map(([x, y]) => new THREE.Vector2(x, y - 0.12));
      return new THREE.LatheGeometry(pts, 12);
    });
    g.add(M(geo, phong('plastic', { color: 0x9fd0f0, transparent: true, opacity: 0.55, shininess: 90, specular: 0xffffff })));
    g.add(M(once('g-cap', () => new THREE.CylinderGeometry(0.015, 0.015, 0.018, 10)), lambert('cap', { color: 0x1d5bbf }), 0, 0.122, 0));
  },
  newspaper(g) {
    g.add(M(once('g-paper', () => new THREE.CylinderGeometry(0.035, 0.035, 0.3, 10, 1, true)), once('m-paper', () => new THREE.MeshLambertMaterial({ map: newspaperTexture(), side: THREE.DoubleSide }))));
  },
  can(g, idx) {
    const colors = ['#c8202c', '#1f7a3a', '#2353a8', '#d08a12'];
    const tex = canTexture(idx % 4, colors[idx % 4]);
    g.add(M(once('g-can', () => new THREE.CylinderGeometry(0.033, 0.033, 0.12, 14)), once(`m-can-${idx % 4}`, () => new THREE.MeshPhongMaterial({ map: tex, shininess: 80, specular: 0xffffff }))));
    g.add(M(once('g-canTop', () => new THREE.CylinderGeometry(0.03, 0.03, 0.005, 14)), phong('alu', { color: 0xd8dade, shininess: 100, specular: 0xffffff }), 0, 0.062, 0));
  },
  tomato(g) {
    g.add(M(once('g-tomato', () => { const s = new THREE.SphereGeometry(0.04, 14, 10); s.scale(1, 0.85, 1); return s; }), phong('tomato', { color: 0xd8261a, shininess: 70, specular: 0x886666 })));
    const leaf = once('g-leaf', () => { const c = new THREE.ConeGeometry(0.02, 0.012, 5); return c; });
    g.add(M(leaf, lambert('leaf', { color: 0x3f8a2a }), 0, 0.036, 0));
  },
  potato(g) { const m = M(lumpy('potato', 0.045, 1, 0.25, 7), lambert('potato', { color: 0xa98652, flatShading: true })); m.scale.set(1.3, 0.85, 0.9); g.add(m); },
  woodPiece(g) { g.add(M(once('g-woodpiece', () => new THREE.BoxGeometry(0.28, 0.06, 0.04)), once('m-plankwood', () => new THREE.MeshLambertMaterial({ map: woodPlanks(81, '#8d6a43', 2) })))); },
  streetDebris(g, idx) {
    if (idx % 2 === 0) {
      g.add(M(once('g-box', () => new THREE.BoxGeometry(0.16, 0.12, 0.12)), lambert('cardboard', { color: 0xb08a5a })));
    } else {
      g.add(M(once('g-cup', () => new THREE.CylinderGeometry(0.045, 0.032, 0.11, 10)), lambert('cup', { color: 0xf0efe8 })));
      g.add(M(once('g-lid', () => new THREE.CylinderGeometry(0.047, 0.047, 0.01, 10)), lambert('lid', { color: 0x2a2a2a }), 0, 0.058, 0));
    }
  },
  throwingAxe(g) {
    g.add(M(cylZ('taxe-handle', 0.012, 0.012, 0.4, 6), lambert('axewood', { color: 0x7a5533 })));
    const blade = once('g-taxe', () => {
      const s = new THREE.Shape(); s.moveTo(0, -0.02); s.lineTo(0.1, -0.06); s.quadraticCurveTo(0.12, 0, 0.1, 0.06); s.lineTo(0, 0.02); s.closePath();
      const e = new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: false }); e.translate(0, 0, -0.005); e.rotateX(Math.PI / 2); return e;
    });
    g.add(M(blade, phong('steelP', { color: 0xaab0b8, specular: 0xffffff, shininess: 80 }), 0, 0, 0.17));
  },
  oar(g) {
    const wm = lambert('oarwood', { color: 0x9a7448 });
    g.add(M(cylZ('oar-shaft', 0.022, 0.022, 1.2, 7), wm));
    const blade = M(once('g-oarblade', () => new THREE.BoxGeometry(0.14, 0.02, 0.45)), wm, 0, 0, 0.75);
    g.add(blade);
    const sp = M(once('g-oarsplinter', () => { const c = new THREE.ConeGeometry(0.03, 0.12, 5); c.rotateX(-Math.PI / 2); return c; }), wm, 0, 0, -0.65);
    g.add(sp);
  },
  barrel(g) {
    const geo = once('g-barrel', () => {
      const pts = [];
      for (let i = 0; i <= 10; i++) { const y = -0.17 + (i / 10) * 0.34; pts.push(new THREE.Vector2(0.11 + 0.03 * Math.cos((y / 0.17) * Math.PI / 2), y)); }
      return new THREE.LatheGeometry(pts, 14);
    });
    g.add(M(geo, once('m-barrel', () => new THREE.MeshLambertMaterial({ map: woodPlanks(83, '#7b5a36', 8) }))));
    const band = once('g-hoop', () => new THREE.TorusGeometry(0.13, 0.008, 4, 16).rotateX(Math.PI / 2));
    for (const y of [-0.11, 0.11]) g.add(M(band, phong('iron', { color: 0x5d6168, specular: 0xbbbbbb, shininess: 50 }), 0, y, 0));
    g.add(M(once('g-lidtop', () => new THREE.CircleGeometry(0.11, 14).rotateX(-Math.PI / 2)), lambert('barrelLid', { color: 0x6b4c2c }), 0, 0.17, 0));
  },
};

const HC_COLORS = { light: 0xffee00, heavy: 0xff2bd6 };

/**
 * Build a projectile mesh.
 * @param {object} type projectile definition from levels.js
 * @param {number} idx pool index (used for variants)
 * @param {boolean} highContrast bright unlit colours plus a glow halo
 */
export function createProjectileMesh(type, idx, highContrast) {
  const g = new THREE.Group();
  const build = BUILDERS[type.model] || BUILDERS.stone;
  build(g, idx);
  if (type.scale) g.scale.setScalar(type.scale);
  if (highContrast) {
    const mat = once(`m-hc-${type.heavy ? 'h' : 'l'}`, () => new THREE.MeshBasicMaterial({ color: type.heavy ? HC_COLORS.heavy : HC_COLORS.light }));
    g.traverse((o) => { if (o.isMesh) o.material = mat; });
    const halo = new THREE.Sprite(once(`m-halo-${type.heavy ? 'h' : 'l'}`, () => new THREE.SpriteMaterial({ map: radialSprite('halo', 'rgba(255,255,255,0.9)', 'rgba(255,255,255,0)'), color: type.heavy ? HC_COLORS.heavy : HC_COLORS.light, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 })));
    const s = Math.max(0.35, type.radius * 6);
    halo.scale.set(s, s, 1);
    g.add(halo);
  }
  // Child parts never move relative to the projectile: bake their matrices once.
  g.traverse((o) => {
    if (o === g || o.name === 'flame') return;
    o.updateMatrix();
    o.matrixAutoUpdate = false;
  });
  g.updateMatrixWorld(true);
  return g;
}
