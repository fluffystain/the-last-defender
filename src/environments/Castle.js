/**
 * Level 1 – Siege of the Castle.
 * The player stands on a stone wall-walk 10 m above a battlefield. Ahead: an
 * army with archers, siege engines, smoke and woodland; behind: the courtyard.
 */
import * as THREE from 'three';
import { EnvironmentBase, makeSky, addLights, mergeColored, mat4, instanced, makeCloth, makeCrowd, makeSmokeColumn } from './common.js';
import { stoneBlocks, paving, grass, dirt, woodPlanks, roofTiles, clothBanner, repeated, smokeSprite, flameSprite, rng } from './textures.js';
import { loadTexture, ASSETS } from '../render/AssetLoader.js';

const WALL_HALF = 14;
const GROUND = -10;

export function buildCastle() {
  const env = new EnvironmentBase('castle');
  env.fog = { color: 0xcdbfa3, near: 70, far: 520 };
  env._smokeTex = smokeSprite();
  const R = rng(1234);

  // One key light: low sun (25 degrees) behind the player's right shoulder; sky and shadows agree with it.
  const SUN = [12, 10, 18];
  env.exposure = 1.0;
  env.add(makeSky({ top: '#5f83b8', horizon: '#ecd7b2', bottom: '#9a8f78', sunDir: SUN, sunColor: '#fff0cf', glow: 0.45 }));
  addLights(env, { sky: 0xd6e2ff, ground: 0x6b5a44, hemi: 1.9, sun: 0xffe7c2, sunIntensity: 2.8, sunPos: SUN });

  // --- The wall ---------------------------------------------------------
  const stone = stoneBlocks(3, '#9a9284');
  const walk = new THREE.Mesh(new THREE.PlaneGeometry(WALL_HALF * 2, 4.9), new THREE.MeshLambertMaterial({ map: repeated(paving(17), 14, 2.5) }));
  walk.rotation.x = -Math.PI / 2; walk.position.set(0, 0, 0.35);
  env.add(walk);

  const front = new THREE.Mesh(new THREE.PlaneGeometry(WALL_HALF * 2, 10), new THREE.MeshLambertMaterial({ map: repeated(stone, 7, 2.5) }));
  front.position.set(0, -5, -2.1);
  front.lookAt(0, -5, -10); // plane's +Z (front face) points at the battlefield
  env.add(front);
  const rear = new THREE.Mesh(new THREE.PlaneGeometry(WALL_HALF * 2, 10), new THREE.MeshLambertMaterial({ map: repeated(stone, 7, 2.5) }));
  rear.position.set(0, -5, 2.8); env.add(rear);

  const parapetMat = new THREE.MeshLambertMaterial({ map: repeated(stone, 7, 0.4) });
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(WALL_HALF * 2, 1.05, 0.6), parapetMat);
  parapet.position.set(0, 0.525, -1.8); env.add(parapet);
  env.surface([-WALL_HALF, 0, -2.1], [WALL_HALF, 1.05, -1.5], 'stone');
  const rearWall = new THREE.Mesh(new THREE.BoxGeometry(WALL_HALF * 2, 0.6, 0.3), parapetMat);
  rearWall.position.set(0, 0.3, 2.65); env.add(rearWall);
  env.surface([-WALL_HALF, 0, 2.5], [WALL_HALF, 0.6, 2.8], 'stone');

  // Merlons (open in front of the player for a clear view)
  const merlonT = [];
  for (let x = 2.1; x < WALL_HALF; x += 1.9) {
    for (const s of [-1, 1]) {
      merlonT.push(mat4(s * x, 1.45, -1.8));
      env.surface([s * x - 0.45, 1.05, -2.1], [s * x + 0.45, 1.85, -1.5], 'stone');
    }
  }
  env.add(instanced(new THREE.BoxGeometry(0.9, 0.8, 0.6), new THREE.MeshLambertMaterial({ map: repeated(stone, 0.5, 0.4) }), merlonT));

  // Towers
  const towerMat = new THREE.MeshLambertMaterial({ map: repeated(stone, 6, 4) });
  const roofMat = new THREE.MeshLambertMaterial({ map: repeated(roofTiles(23), 6, 3) });
  for (const s of [-1, 1]) {
    const tx = s * (WALL_HALF + 2.6);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 16, 20, 1, true), towerMat);
    tower.position.set(tx, GROUND + 8, 0.3); env.add(tower);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.5, 20), towerMat);
    cap.position.set(tx, GROUND + 16.25, 0.3); env.add(cap);
    const mt = [];
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; mt.push(mat4(tx + Math.cos(a) * 3.15, GROUND + 16.9, 0.3 + Math.sin(a) * 3.15, 0, -a)); }
    env.add(instanced(new THREE.BoxGeometry(0.6, 0.8, 0.9), towerMat, mt));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.7, 5, 20), roofMat);
    roof.position.set(tx, GROUND + 19.8, 0.3); env.add(roof);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3, 6), new THREE.MeshLambertMaterial({ color: 0x3b3026 }));
    pole.position.set(tx, GROUND + 23.6, 0.3); env.add(pole);
    const flag = makeCloth(2.4, 1.4, new THREE.MeshLambertMaterial({ map: clothBanner(s, '#1f3f7a', '#d9b13b', s > 0 ? 'cross' : 'chevron'), side: THREE.DoubleSide }), 'flag');
    flag.mesh.position.set(tx + 1.2, GROUND + 24.3, 0.3);
    env.add(flag.mesh); env.onUpdate(flag.update);
    env.surface([tx - 3.2, GROUND, -2.9], [tx + 3.2, GROUND + 17, 3.5], 'stone');
    // Wall continuing beyond the towers
    const ext = new THREE.Mesh(new THREE.BoxGeometry(30, 11, 4.4), new THREE.MeshLambertMaterial({ map: repeated(stone, 8, 3) }));
    ext.position.set(tx + s * 18, GROUND + 5.5, 6); ext.rotation.y = s * 0.45; env.add(ext);
  }

  // Hanging banners (T-18): four on the outer wall face, one on each tower facing the walk.
  // Each starts with the procedural cloth and switches to the artwork once it has loaded.
  const bannerMats = [];
  const hang = (x, y, z, ry, w, h) => {
    const mat = new THREE.MeshLambertMaterial({ map: clothBanner(x, '#7a1a1a', '#d9b13b', 'chevron'), side: THREE.DoubleSide, alphaTest: 0.5 });
    const b = makeCloth(w, h, mat, 'banner', 4, 12);
    b.mesh.position.set(x, y, z);
    b.mesh.rotation.y = ry;
    env.add(b.mesh); env.onUpdate(b.update);
    bannerMats.push(b.mesh);
  };
  for (const x of [-9.5, -5, 5, 9.5]) hang(x, -1.0, -2.17, Math.PI, 1.4, 3.0);
  for (const s of [-1, 1]) hang(s * (WALL_HALF + 2.6 - 3.32), 1.4, 0.3, -s * Math.PI / 2, 1.4, 3.0);
  loadTexture(ASSETS.bannerCrown).then((tex) => {
    if (!tex) return;
    for (const m of bannerMats) { m.material.map = tex; m.material.needsUpdate = true; }
  });

  // Braziers on the walk (beside and behind the player – clear of the play area)
  const flame = flameSprite();
  for (const x of [-3.4, 3.4]) {
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.18, 0.35, 10, 1, true), new THREE.MeshLambertMaterial({ color: 0x2a2623, side: THREE.DoubleSide }));
    basket.position.set(x, 1.0, 1.9); env.add(basket);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.85, 6), basket.material);
    leg.position.set(x, 0.42, 1.9); env.add(leg);
    const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: flame, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    f.position.set(x, 1.45, 1.9); env.add(f);
    env.onUpdate((dt, t) => { const k = 0.85 + 0.15 * Math.sin(t * 11 + x) + 0.05 * Math.sin(t * 23); f.scale.set(0.5 * k, 0.8 * k, 1); });
  }

  // --- Courtyard ---------------------------------------------------------
  const yard = new THREE.Mesh(new THREE.PlaneGeometry(90, 70), new THREE.MeshLambertMaterial({ map: repeated(dirt(11), 20, 16) }));
  yard.rotation.x = -Math.PI / 2; yard.position.set(0, GROUND + 0.02, 38); env.add(yard);
  const houseWall = new THREE.MeshLambertMaterial({ map: repeated(stoneBlocks(5, '#b3a58c'), 2, 1) });
  const houseRoof = new THREE.MeshLambertMaterial({ map: repeated(roofTiles(24, '#5b3a2a'), 3, 2) });
  const houses = [[-18, 22, 8, 6, 7], [-6, 28, 10, 7, 8], [10, 24, 7, 6, 6], [22, 30, 9, 7, 7], [0, 52, 22, 16, 18], [-28, 40, 8, 6, 9]];
  for (const [x, z, w, h, d] of houses) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), houseWall);
    b.position.set(x, GROUND + h / 2, z); env.add(b);
    const tri = new THREE.Shape();
    tri.moveTo(-d / 2 - 0.3, 0); tri.lineTo(d / 2 + 0.3, 0); tri.lineTo(0, d * 0.45); tri.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(tri, { depth: w + 0.6, bevelEnabled: false });
    roofGeo.translate(0, 0, -(w + 0.6) / 2);
    roofGeo.rotateY(Math.PI / 2);
    const roof = new THREE.Mesh(roofGeo, houseRoof);
    roof.position.set(x, GROUND + h, z); env.add(roof);
  }
  // keep tower
  const keep = new THREE.Mesh(new THREE.CylinderGeometry(5, 5.5, 30, 16), towerMat);
  keep.position.set(-12, GROUND + 15, 60); env.add(keep);
  const keepRoof = new THREE.Mesh(new THREE.ConeGeometry(6, 8, 16), roofMat);
  keepRoof.position.set(-12, GROUND + 34, 60); env.add(keepRoof);
  const yardFigs = [];
  for (let i = 0; i < 14; i++) yardFigs.push({ x: -20 + R() * 40, y: GROUND, z: 14 + R() * 20, ry: R() * 6 });
  makeCrowd(env, yardFigs, ['#5a4a3a', '#3f5a7a', '#7a6a3a', '#6b3030'], { sway: 0.03, bob: 0.01 });

  // --- Battlefield --------------------------------------------------------
  const field = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshLambertMaterial({ map: repeated(grass(9), 180, 180) }));
  field.rotation.x = -Math.PI / 2; field.position.y = GROUND; env.add(field);
  const trail = new THREE.Mesh(new THREE.PlaneGeometry(10, 220), new THREE.MeshLambertMaterial({ map: repeated(dirt(12), 3, 60), transparent: true, opacity: 0.85 }));
  trail.rotation.x = -Math.PI / 2; trail.position.set(4, GROUND + 0.03, -120); trail.rotation.z = 0.08; env.add(trail);

  // Hills and mountains
  const hillParts = [];
  for (let i = 0; i < 9; i++) {
    const a = -1.4 + (i / 8) * 2.8, d = 170 + R() * 120;
    hillParts.push({ geometry: new THREE.SphereGeometry(1, 12, 8), matrix: mat4(Math.sin(a) * d, GROUND - 4, -Math.cos(a) * d, 0, 0, 0, 60 + R() * 60, 14 + R() * 22, 40 + R() * 40), color: 0x5d7040 });
  }
  const mtnParts = [];
  for (let i = 0; i < 12; i++) {
    const a = -1.5 + (i / 11) * 3.0 + (R() - 0.5) * 0.1, d = 420 + R() * 120;
    const r = 70 + R() * 60, h = 110 + R() * 90, ry = R() * 3;
    const x = Math.sin(a) * d, z = -Math.cos(a) * d;
    mtnParts.push({ geometry: new THREE.ConeGeometry(r, h, 7), matrix: mat4(x, GROUND + h / 2 - 5, z, 0, ry, 0), color: 0x7f8a99 });
    mtnParts.push({ geometry: new THREE.ConeGeometry(r * 0.3, h * 0.3, 7), matrix: mat4(x, GROUND + h - 5 - h * 0.15 + 0.5, z, 0, ry, 0), color: 0xf2f4f7 });
  }
  const flatMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  env.add(new THREE.Mesh(mergeColored(hillParts), flatMat), new THREE.Mesh(mergeColored(mtnParts), flatMat));

  // Woodland (two instanced tree types)
  const conifer = mergeColored([
    { geometry: new THREE.CylinderGeometry(0.25, 0.35, 2.5, 5), matrix: mat4(0, 1.25, 0), color: 0x5a3d26 },
    { geometry: new THREE.ConeGeometry(2.2, 4.5, 7), matrix: mat4(0, 4, 0), color: 0x2f4f2a },
    { geometry: new THREE.ConeGeometry(1.6, 3.5, 7), matrix: mat4(0, 6.2, 0), color: 0x36592f },
  ]);
  const broad = mergeColored([
    { geometry: new THREE.CylinderGeometry(0.3, 0.45, 3, 5), matrix: mat4(0, 1.5, 0), color: 0x5e4630 },
    { geometry: new THREE.IcosahedronGeometry(2.6, 0), matrix: mat4(0, 4.6, 0), color: 0x4c6b30 },
    { geometry: new THREE.IcosahedronGeometry(1.8, 0), matrix: mat4(1.2, 5.6, 0.6), color: 0x56763a },
  ]);
  const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const tA = [], tB = [];
  for (let i = 0; i < 520; i++) {
    const a = (R() - 0.5) * Math.PI * 1.7, d = 70 + R() * 260;
    const x = Math.sin(a) * d, z = -Math.cos(a) * d;
    if (Math.abs(x) < 55 && z > -140 && z < -20) continue; // keep the battlefield open
    if (z > -12) continue;
    const s = 0.8 + R() * 0.9;
    (R() > 0.45 ? tA : tB).push(mat4(x, GROUND, z, 0, R() * 6, 0, s, s * (0.9 + R() * 0.3), s));
  }
  const treesA = instanced(conifer, treeMat, tA), treesB = instanced(broad, treeMat, tB);
  env.add(treesA, treesB);
  env.qualityUpdaters.push((q) => { treesB.count = q === 0 ? Math.floor(tB.length / 2) : tB.length; });

  // Army: archers in front (projectile launch line), infantry ranks behind
  const archers = [], army = [];
  for (let i = 0; i < 34; i++) archers.push({ x: -22 + i * 1.3 + (R() - 0.5) * 0.4, y: GROUND, z: -27 - R() * 4, ry: (R() - 0.5) * 0.3 });
  for (let row = 0; row < 7; row++) for (let i = 0; i < 34; i++) {
    if (R() < 0.15) continue;
    army.push({ x: -34 + i * 2 + (R() - 0.5) * 0.8, y: GROUND, z: -42 - row * 4.5 - R() * 1.5, ry: (R() - 0.5) * 0.3 });
  }
  makeCrowd(env, archers, ['#6b2a22', '#4b4136', '#7a5a2a'], { sway: 0.05, bob: 0.02 });
  makeCrowd(env, army, ['#6b2a22', '#5b5550', '#7a2f26', '#4a4238'], { shield: true, sway: 0.06, bob: 0.06 });

  // Siege engines
  const wood = new THREE.MeshLambertMaterial({ map: repeated(woodPlanks(5, '#6f4e2e', 4), 1, 2) });
  const trebs = [];
  for (const [x, z, rot] of [[-32, -88, 0.3], [30, -96, -0.25]]) {
    const g = new THREE.Group();
    g.position.set(x, GROUND, z); g.rotation.y = rot;
    const frame = [{ geometry: new THREE.BoxGeometry(5, 0.6, 7), matrix: mat4(0, 0.3, 0), color: 0x6f4e2e }];
    for (const s of [-1, 1]) {
      frame.push({ geometry: new THREE.BoxGeometry(0.4, 8, 0.4), matrix: mat4(s * 1.6, 4, -1.2, 0.3), color: 0x6f4e2e });
      frame.push({ geometry: new THREE.BoxGeometry(0.4, 8, 0.4), matrix: mat4(s * 1.6, 4, 1.2, -0.3), color: 0x5f4226 });
    }
    g.add(new THREE.Mesh(mergeColored(frame), new THREE.MeshLambertMaterial({ vertexColors: true })));
    const pivot = new THREE.Group(); pivot.position.y = 7.6; g.add(pivot);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 12), wood); arm.position.z = -2.5; pivot.add(arm);
    const cw = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 1.8), new THREE.MeshLambertMaterial({ color: 0x4a4038 })); cw.position.set(0, -0.6, 3.6); pivot.add(cw);
    env.add(g);
    trebs.push({ pivot, phase: R() * 10 });
  }
  env.onUpdate((dt, t) => {
    for (const tr of trebs) {
      const c = ((t + tr.phase) % 9) / 9; // throw cycle
      const ang = c < 0.12 ? THREE.MathUtils.lerp(0.9, -1.0, c / 0.12) : THREE.MathUtils.lerp(-1.0, 0.9, Math.min(1, (c - 0.12) / 0.8));
      tr.pivot.rotation.x = ang;
    }
  });
  const tower = new THREE.Group();
  const tw = new THREE.Mesh(new THREE.BoxGeometry(4, 13, 4), new THREE.MeshLambertMaterial({ map: repeated(woodPlanks(6, '#7a5634', 6, true), 2, 4) }));
  tw.position.y = 6.5; tower.add(tw);
  const hide = new THREE.Mesh(new THREE.BoxGeometry(4.3, 3, 4.3), new THREE.MeshLambertMaterial({ color: 0x8a6a46 })); hide.position.y = 11.5; tower.add(hide);
  for (const s of [-1, 1]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.4, 12), wood); wh.rotation.z = Math.PI / 2; wh.position.set(s * 2.1, 0.8, 1.3); tower.add(wh); }
  tower.position.set(-12, GROUND, -60); tower.rotation.y = 0.15;
  env.add(tower);
  // Camp tents
  const tentMat = new THREE.MeshLambertMaterial({ map: clothBanner(9, '#d8ccb0', '#8a2a22', 'stripes') });
  const tentT = [];
  for (let i = 0; i < 16; i++) tentT.push(mat4(-60 + i * 8 + R() * 3, GROUND + 2, -130 - R() * 30, 0, R() * 3, 0, 1, 1, 1));
  env.add(instanced(new THREE.ConeGeometry(3, 4, 8), tentMat, tentT));

  // Smoke and fires
  makeSmokeColumn(env, -40, GROUND, -110, { count: 6, fire: flameSprite() });
  makeSmokeColumn(env, 25, GROUND, -70, { count: 5, height: 26, opacity: 0.45, fire: flameSprite() });
  makeSmokeColumn(env, 70, GROUND, -150, { count: 4, height: 40, scale: 14, opacity: 0.35 });
  makeSmokeColumn(env, -85, GROUND, -60, { count: 4, height: 35, scale: 12, opacity: 0.35 });

  env.floorY = (x, z) => (Math.abs(x) < WALL_HALF && z > -2.1 && z < 2.8 ? 0 : GROUND);
  return env;
}
