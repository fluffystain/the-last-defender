/**
 * Level 2 – Hold the Line. A fictional city street at dusk. The player holds a
 * cordon in front of parked police vehicles; a stylised, anonymous crowd stands
 * beyond crowd-control barriers. No real organisations, slogans or people.
 */
import * as THREE from 'three';
import { EnvironmentBase, makeSky, addLights, mergeColored, mat4, instanced, makeCrowd } from './common.js';
import { asphalt, paving, facade, labelTexture, repeated, radialSprite, rng } from './textures.js';

const SHOPS = ['BAKERY', 'CAFÉ LUNA', 'BOOKS & CO', 'FLOWERS', 'PHARMACY', 'HARDWARE', 'NOODLE BAR', 'LAUNDRY'];
const WALLS = ['#8c6f5a', '#a38b6d', '#6f7a83', '#9b5e4a', '#c2b59b', '#7d6a5e', '#5f6b5c', '#a69a8c'];
const AWNINGS = ['#2c6e63', '#8a2a2a', '#2b4a7a', '#7a5a1a', '#4a2b6a', '#2a5a2a', '#6a3a1a', '#3a3a3a'];

function vehicle(kind) {
  const g = new THREE.Group();
  const white = new THREE.MeshPhongMaterial({ color: 0xf2f3f5, shininess: 60, specular: 0x666666 });
  const stripe = new THREE.MeshLambertMaterial({ map: labelTexture(`stripe-${kind}`, kind === 'van' ? 'POLICE' : '', { bg: '#1f4fa8', fg: '#ffffff', w: 512, h: 64, font: 'bold 44px sans-serif' }) });
  const dark = new THREE.MeshPhongMaterial({ color: 0x1a2027, shininess: 90, specular: 0x888888 });
  const tyre = new THREE.MeshLambertMaterial({ color: 0x151515 });
  const L = kind === 'van' ? 5.4 : 4.6, H = kind === 'van' ? 2.1 : 1.0, W = 2.0;
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, L), white); body.position.y = 0.45 + H / 2; g.add(body);
  for (const s of [-1, 1]) {
    const st = new THREE.Mesh(new THREE.PlaneGeometry(L, 0.32), stripe);
    st.position.set(s * (W / 2 + 0.005), 0.45 + H * 0.45, 0); st.rotation.y = s * Math.PI / 2; g.add(st);
  }
  if (kind === 'car') {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(W * 0.9, 0.7, L * 0.5), dark); cab.position.set(0, 0.45 + H + 0.35, -0.1); g.add(cab);
  } else {
    const ws = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.85, 0.8), dark); ws.position.set(0, 0.45 + H * 0.72, -L / 2 - 0.01); ws.rotation.y = Math.PI; g.add(ws);
  }
  const wheel = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 14); wheel.rotateZ(Math.PI / 2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const w = new THREE.Mesh(wheel, tyre); w.position.set(sx * (W / 2 - 0.05), 0.38, sz * L * 0.32); g.add(w); }
  const top = kind === 'van' ? 0.45 + H : 0.45 + H + 0.7;
  const red = new THREE.MeshBasicMaterial({ color: 0x400808 }), blue = new THREE.MeshBasicMaterial({ color: 0x081040 });
  const lr = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.25), red); lr.position.set(-0.32, top + 0.07, -L * 0.2);
  const lb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.25), blue); lb.position.set(0.32, top + 0.07, -L * 0.2);
  g.add(lr, lb);
  g.userData.lights = { red, blue };
  g.userData.size = [W, top + 0.2, L];
  return g;
}

export function buildRiot() {
  const env = new EnvironmentBase('riot');
  env.fog = { color: 0x262b36, near: 22, far: 150 };
  env.exposure = 1.15;
  const R = rng(4321);

  env.add(makeSky({ top: '#0d1424', horizon: '#c0704a', bottom: '#1a1a1e', sunDir: [0, -0.2, -1], sunColor: '#ffb070', glow: 0.25, sunSize: 0.9999 }));
  addLights(env, { sky: 0x8a9ac0, ground: 0x2a2420, hemi: 1.5, sun: 0xffd2a0, sunIntensity: 1.3, sunPos: [-6, 12, 10] });

  // Street and pavements
  const road = new THREE.Mesh(new THREE.PlaneGeometry(14, 260), new THREE.MeshLambertMaterial({ map: repeated(asphalt(13), 3, 55) }));
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -60); env.add(road);
  const pave = new THREE.MeshLambertMaterial({ map: repeated(paving(17), 2, 65) });
  for (const s of [-1, 1]) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.15, 260), pave); sw.position.set(s * 9.1, 0.075, -60); env.add(sw);
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.17, 260), new THREE.MeshLambertMaterial({ color: 0x8d8a84 })); curb.position.set(s * 7.05, 0.085, -60); env.add(curb);
  }
  const markT = [];
  for (let z = 40; z > -180; z -= 6) markT.push(mat4(0, 0.01, z, -Math.PI / 2));
  for (let i = 0; i < 7; i++) markT.push(mat4(-4.5 + i * 1.5, 0.011, -9, -Math.PI / 2, 0, Math.PI / 2, 1.6, 1, 1));
  env.add(instanced(new THREE.PlaneGeometry(0.15, 2.6), new THREE.MeshBasicMaterial({ color: 0xbfbcb2, fog: true }), markT));

  // Buildings (fictional shopfronts). Bodies are merged into one vertex-coloured mesh and
  // facades are merged per texture, keeping the whole street to ~10 draw calls.
  let k = 0;
  const bodyParts = [], facadeParts = new Map(), awningParts = [];
  for (const s of [-1, 1]) {
    for (let z = 34; z > -170;) {
      const w = 9 + R() * 6, h = 11 + R() * 12, d = 10;
      const ti = k % 8;
      const cx = s * (11.2 + d / 2), cz = z - w / 2;
      bodyParts.push({ geometry: new THREE.BoxGeometry(d, h, w), matrix: mat4(cx, h / 2, cz), color: WALLS[ti] });
      if (!facadeParts.has(ti)) facadeParts.set(ti, []);
      // Facade plane on the street-facing side (plane faces +Z before rotation)
      facadeParts.get(ti).push({ geometry: new THREE.PlaneGeometry(w, h), matrix: mat4(s * 11.18, h / 2, cz, 0, s < 0 ? Math.PI / 2 : -Math.PI / 2, 0) });
      awningParts.push({ geometry: new THREE.BoxGeometry(1.4, 0.08, w * 0.8), matrix: mat4(s * 10.6, 3.6, cz, 0, 0, s * 0.25), color: AWNINGS[ti] });
      z -= w + 0.3; k++;
    }
  }
  env.add(new THREE.Mesh(mergeColored(bodyParts), new THREE.MeshLambertMaterial({ vertexColors: true })));
  env.add(new THREE.Mesh(mergeColored(awningParts), new THREE.MeshLambertMaterial({ vertexColors: true })));
  for (const [ti, parts] of facadeParts) {
    const tex = facade(ti, { wall: WALLS[ti], shopName: SHOPS[ti], awning: AWNINGS[ti], floors: 4, lit: 0.45, brick: ti % 3 !== 1 });
    env.add(new THREE.Mesh(mergeColored(parts, true), new THREE.MeshLambertMaterial({ map: tex, vertexColors: true })));
  }

  // Streetlights with warm light pools
  const poleT = [], lampT = [], poolT = [];
  for (let z = 30; z > -170; z -= 16) for (const s of [-1, 1]) {
    poleT.push(mat4(s * 7.6, 3.2, z, 0, s > 0 ? Math.PI : 0, 0));
    lampT.push(mat4(s * 6.4, 6.3, z));
    poolT.push(mat4(s * 6.0, 0.02, z, -Math.PI / 2));
  }
  const poleGeo = mergeColored([
    { geometry: new THREE.CylinderGeometry(0.08, 0.12, 6.4, 6), color: 0x30343a },
    { geometry: new THREE.CylinderGeometry(0.05, 0.05, 1.3, 5), matrix: mat4(0.6, 3.05, 0, 0, 0, Math.PI / 2), color: 0x30343a },
  ]);
  env.add(instanced(poleGeo, new THREE.MeshLambertMaterial({ vertexColors: true }), poleT)); // arms point toward the road
  env.add(instanced(new THREE.SphereGeometry(0.28, 10, 6), new THREE.MeshBasicMaterial({ color: 0xffe2a8, fog: false }), lampT));
  env.add(instanced(new THREE.PlaneGeometry(7, 7), new THREE.MeshBasicMaterial({ map: radialSprite('pool', 'rgba(255,200,120,0.32)', 'rgba(255,200,120,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), poolT));

  // Road signs (generic)
  const signPost = new THREE.MeshLambertMaterial({ color: 0x6c7077 });
  const signs = [['20', '#ffffff', '#c8102e', -7.6, -24], ['ONE WAY', '#1f4fa8', '#ffffff', 7.6, -36], ['BUS STOP', '#2a7a3a', '#ffffff', -7.6, -52]];
  for (const [text, bg, fg, x, z] of signs) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 6), signPost); post.position.set(x, 1.3, z); env.add(post);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5), new THREE.MeshLambertMaterial({ map: labelTexture(`sign-${text}`, text, { bg, fg, font: 'bold 40px sans-serif' }), side: THREE.DoubleSide }));
    plate.position.set(x, 2.45, z + 0.05); env.add(plate);
  }

  // Police vehicles behind the player
  const vehicles = [];
  for (const [kind, x, z, ry] of [['van', -3.6, 6.5, 0.12], ['van', 3.8, 7.5, -0.1], ['car', 0.2, 13, 0.05], ['car', -5.2, 15, 0.3]]) {
    const v = vehicle(kind); v.position.set(x, 0, z); v.rotation.y = ry; env.add(v); vehicles.push(v);
    const [W, H, L] = v.userData.size;
    env.surface([x - W / 2 - 0.3, 0, z - L / 2], [x + W / 2 + 0.3, H, z + L / 2], 'metal');
  }
  const emergency = new THREE.PointLight(0xff2020, 0, 18, 2);
  emergency.position.set(0, 3, 8); env.add(emergency);
  env.onUpdate((dt, t) => {
    const calm = env.reducedIntensity;
    const phase = Math.floor(t * 1.6) % 2;
    for (const v of vehicles) {
      const { red, blue } = v.userData.lights;
      red.color.setHex(calm ? 0x601010 : phase ? 0xff2a2a : 0x401010);
      blue.color.setHex(calm ? 0x101860 : phase ? 0x101850 : 0x2a50ff);
    }
    emergency.color.setHex(phase ? 0xff3030 : 0x3050ff);
    emergency.intensity = calm ? 0 : 2.5 + Math.sin(t * 10) * 0.5;
  });

  // Crowd-control barriers between player and crowd
  const bar = mergeColored([
    { geometry: new THREE.CylinderGeometry(0.025, 0.025, 2.2, 5), matrix: mat4(0, 1.05, 0, 0, 0, Math.PI / 2), color: 0xb8bcc2 },
    { geometry: new THREE.CylinderGeometry(0.025, 0.025, 2.2, 5), matrix: mat4(0, 0.25, 0, 0, 0, Math.PI / 2), color: 0xb8bcc2 },
    ...[-1, -0.6, -0.2, 0.2, 0.6, 1].map((x) => ({ geometry: new THREE.CylinderGeometry(0.012, 0.012, 0.8, 4), matrix: mat4(x, 0.65, 0), color: 0xb8bcc2 })),
    { geometry: new THREE.BoxGeometry(0.06, 1.1, 0.5), matrix: mat4(-1.1, 0.55, 0), color: 0x9a9ea4 },
    { geometry: new THREE.BoxGeometry(2.0, 0.22, 0.01), matrix: mat4(0, 0.85, -0.03), color: 0xe8c21a },
  ]);
  const barT = [];
  for (let i = 0; i < 6; i++) { const x = -6.3 + i * 2.3; barT.push(mat4(x, 0, -2.8)); env.surface([x - 1.1, 0, -2.85], [x + 1.1, 1.1, -2.75], 'metal'); }
  env.add(instanced(bar, new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60 }), barT));
  const jersey = new THREE.MeshLambertMaterial({ color: 0xa7a39b });
  for (const s of [-1, 1]) {
    const j = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 3), jersey); j.position.set(s * 6.6, 0.45, 1.2); env.add(j);
    env.surface([s * 6.6 - 0.3, 0, -0.3], [s * 6.6 + 0.3, 0.9, 2.7], 'stone');
  }

  // Stylised anonymous crowd
  const people = [];
  for (let i = 0; i < 150; i++) {
    const z = -15.5 - Math.pow(R(), 0.8) * 24;
    const x = (R() - 0.5) * 20;
    people.push({ x, y: Math.abs(x) > 7 ? 0.15 : 0, z, ry: Math.PI + (R() - 0.5) * 0.8 });
  }
  people.sort((a, b) => b.z - a.z);
  makeCrowd(env, people, ['#3a4a6a', '#6a3a3a', '#3a5a3a', '#5a5a5a', '#8a7a5a', '#2a2a2a', '#6a5a7a', '#a04a2a'], { placardEvery: 9, sway: 0.1, bob: 0.06 });

  env.floorY = (x) => (Math.abs(x) > 7 ? 0.15 : 0);
  return env;
}
