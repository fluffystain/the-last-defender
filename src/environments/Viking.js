/**
 * Level 3 – Viking Storm. The player stands on the deck of a longship sailing a
 * stormy fjord. For comfort the ship and the player's reference frame are
 * perfectly still; travel is conveyed by the ocean flowing past, cliffs and
 * islets drifting by, rowing oars, billowing sail, mist and rain.
 */
import * as THREE from 'three';
import { EnvironmentBase, makeSky, addLights, mergeColored, mat4, instanced, makeCloth, makeCrowd } from './common.js';
import { woodPlanks, sailTexture, vikingShieldFace, repeated, smokeSprite, rng } from './textures.js';

const L = 20, W = 2.5;
const FLOW = 4.5; // apparent travel speed (m/s)

function hullHalfWidth(z, len = L, width = W) {
  const e = Math.min(1, Math.abs((2 * z) / len));
  return width * Math.sqrt(Math.max(0, 1 - Math.pow(e, 2.2)));
}
function gunwaleY(z, len = L) {
  const e = Math.min(1, Math.abs((2 * z) / len));
  return 0.85 + 2.2 * Math.pow(e, 4);
}

/** Lofted clinker-style hull (both sides). */
function hullGeometry(len = L, width = W, N = 40, Mseg = 10) {
  const pos = [], uv = [], idx = [];
  for (const side of [-1, 1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const z = -len / 2 + (len * i) / N;
      const e = Math.abs((2 * z) / len);
      const w = hullHalfWidth(z, len, width);
      const top = gunwaleY(z, len);
      const bottom = THREE.MathUtils.lerp(-1.3, top - 0.25, Math.pow(e, 3));
      for (let j = 0; j <= Mseg; j++) {
        const v = j / Mseg;
        const y = bottom + (top - bottom) * v;
        const x = side * w * Math.pow(Math.sin((v * Math.PI) / 2), 0.7);
        pos.push(x, y, z);
        uv.push((i / N) * 8, v * 2.2);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < Mseg; j++) {
      const a = base + i * (Mseg + 1) + j, b = a + Mseg + 1;
      if (side > 0) idx.push(a, b, a + 1, b, b + 1, a + 1);
      else idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function deckGeometry(len = L, width = W) {
  const s = new THREE.Shape();
  const N = 30;
  for (let i = 0; i <= N; i++) { const z = -len * 0.45 + (len * 0.9 * i) / N; const w = hullHalfWidth(z, len, width) * 0.94; if (i === 0) s.moveTo(w, -z); else s.lineTo(w, -z); }
  for (let i = N; i >= 0; i--) { const z = -len * 0.45 + (len * 0.9 * i) / N; const w = hullHalfWidth(z, len, width) * 0.94; s.lineTo(-w, -z); }
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2); // shape y (= -z) → world z
  return g;
}

function prowCurve(sign, len = L) {
  const z0 = sign * len / 2;
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, gunwaleY(z0 * 0.92, len) - 0.2, z0 * 0.92),
    new THREE.Vector3(0, 3.4, z0 + sign * 0.6),
    new THREE.Vector3(0, 4.6, z0 + sign * 0.5),
    new THREE.Vector3(0, 5.0, z0 - sign * 0.1),
  ]);
}

function dragonHead() {
  const g = mergeColored([
    { geometry: new THREE.ConeGeometry(0.22, 0.8, 6), matrix: mat4(0, 0, -0.35, -Math.PI / 2), color: 0x5a3a22 },
    { geometry: new THREE.SphereGeometry(0.24, 8, 6), matrix: mat4(0, 0, 0), color: 0x5a3a22 },
    { geometry: new THREE.SphereGeometry(0.06, 6, 4), matrix: mat4(0.14, 0.1, -0.18), color: 0xd8b040 },
    { geometry: new THREE.SphereGeometry(0.06, 6, 4), matrix: mat4(-0.14, 0.1, -0.18), color: 0xd8b040 },
    { geometry: new THREE.ConeGeometry(0.06, 0.35, 4), matrix: mat4(0.1, 0.25, 0.1, -0.6), color: 0x3e2816 },
    { geometry: new THREE.ConeGeometry(0.06, 0.35, 4), matrix: mat4(-0.1, 0.25, 0.1, -0.6), color: 0x3e2816 },
  ]);
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
}

/** A full longship (used for the player's ship and the rivals). */
function longship({ len = L, width = W, shieldsPerSide = 13, sail = true, sailColor = null, detail = true }) {
  const g = new THREE.Group();
  const plank = woodPlanks(5, '#6e4a2a', 8);
  const hull = new THREE.Mesh(hullGeometry(len, width, detail ? 40 : 20, detail ? 10 : 5), new THREE.MeshLambertMaterial({ map: plank, side: THREE.DoubleSide }));
  g.add(hull);
  const deck = new THREE.Mesh(deckGeometry(len, width), new THREE.MeshLambertMaterial({ map: repeated(woodPlanks(7, '#8a6540', 6), 0.6, 0.6) }));
  deck.position.y = 0.0;
  g.add(deck);
  const timber = []; // merged into a single mesh
  for (const s of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 24; i++) { const z = -len * 0.46 + (len * 0.92 * i) / 24; pts.push(new THREE.Vector3(s * hullHalfWidth(z, len, width), gunwaleY(z, len), z)); }
    timber.push({ geometry: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), detail ? 48 : 16, 0.06, 5), color: 0x3e2816 });
  }
  for (const sign of [-1, 1]) {
    const c = prowCurve(sign, len);
    timber.push({ geometry: new THREE.TubeGeometry(c, detail ? 20 : 10, 0.13, 6), color: 0x3e2816 });
    const end = c.getPoint(1);
    if (sign > 0) timber.push({ geometry: new THREE.TorusGeometry(0.35, 0.1, 6, 12, Math.PI * 1.5), matrix: mat4(end.x, end.y + 0.3, end.z, 0, Math.PI / 2, 0), color: 0x3e2816 });
    else if (detail) { const d = dragonHead(); d.position.copy(end); g.add(d); }
  }
  // Shields along the gunwales (two textures alternating)
  const shieldGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.04, 20);
  shieldGeo.rotateZ(Math.PI / 2); // cap faces ±X
  const tA = [], tB = [];
  for (let i = 0; i < shieldsPerSide; i++) {
    const z = -len * 0.33 + (len * 0.66 * i) / (shieldsPerSide - 1);
    for (const s of [-1, 1]) {
      const m = mat4(s * (hullHalfWidth(z, len, width) + 0.04), gunwaleY(z, len) - 0.3, z, 0, s > 0 ? Math.PI : 0, 0); // painted cap faces outward
      ((i + (s > 0 ? 1 : 0)) % 2 ? tA : tB).push(m);
    }
  }
  const mk = (variant) => [new THREE.MeshLambertMaterial({ color: 0x4a3420 }), new THREE.MeshLambertMaterial({ map: vikingShieldFace(variant) }), new THREE.MeshLambertMaterial({ color: 0x4a3420 })];
  g.add(instanced(shieldGeo, mk(0), tA), instanced(shieldGeo, mk(1), tB));
  // Mast, yard and sail
  const mastZ = len * 0.12;
  timber.push({ geometry: new THREE.CylinderGeometry(0.1, 0.14, 11, 8), matrix: mat4(0, 5.5, mastZ), color: 0x3e2816 });
  if (sail) timber.push({ geometry: new THREE.CylinderGeometry(0.07, 0.07, 7.4, 6), matrix: mat4(0, 8.7, mastZ - 0.15, 0, 0, Math.PI / 2), color: 0x3e2816 });
  g.add(new THREE.Mesh(mergeColored(timber), new THREE.MeshLambertMaterial({ vertexColors: true })));
  if (sail) {
    const mat = new THREE.MeshLambertMaterial({ map: sailTexture(), side: THREE.DoubleSide, color: sailColor || 0xffffff });
    const cloth = makeCloth(7, 5.6, mat, 'sail', 14, 10);
    cloth.mesh.position.set(0, 5.85, mastZ - 0.2);
    g.add(cloth.mesh);
    g.userData.sail = cloth;
    if (!detail) return g;
    const ropeMat = new THREE.LineBasicMaterial({ color: 0x2a2016 });
    const ropes = [[0, 11, mastZ, 0, gunwaleY(-len / 2 * 0.9, len), -len * 0.45], [0, 11, mastZ, 0, gunwaleY(len / 2 * 0.9, len), len * 0.45],
      [0, 10.5, mastZ, -width, 0.9, mastZ + 0.5], [0, 10.5, mastZ, width, 0.9, mastZ + 0.5]];
    const pts = [];
    for (const r of ropes) pts.push(new THREE.Vector3(r[0], r[1], r[2]), new THREE.Vector3(r[3], r[4], r[5]));
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), ropeMat));
  }
  return g;
}

export function buildViking() {
  const env = new EnvironmentBase('viking');
  env.fog = { color: 0x56656f, near: 35, far: 320 };
  env.exposure = 1.1;
  const R = rng(777);

  const sky = makeSky({ top: '#2b3846', horizon: '#8b98a0', bottom: '#3a4a52', sunDir: [-0.3, 0.25, 0.9], sunColor: '#d8e0e6', glow: 0.2, sunSize: 0.9999 });
  env.add(sky);
  const { hemi } = addLights(env, { sky: 0xa8b8c8, ground: 0x3a3530, hemi: 1.8, sun: 0xdde6ee, sunIntensity: 1.6, sunPos: [-6, 14, 10] });
  const hemiBase = hemi.intensity;

  // Ocean with flowing waves (calm next to the hull so the ship never clips)
  const oceanMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uDeep: { value: new THREE.Color(0x17303c) }, uShallow: { value: new THREE.Color(0x4b6f7a) },
      uFoam: { value: new THREE.Color(0xd5e2e6) }, uFog: { value: new THREE.Color(env.fog.color) }, uFogNear: { value: env.fog.near }, uFogFar: { value: env.fog.far },
      uFlash: { value: 0 },
    },
    vertexShader: /* glsl */`
      uniform float uTime;
      varying float vH; varying float vDist; varying vec3 vWorld;
      float wave(vec2 p, vec2 d, float k, float w, float a) { return a * sin(dot(p, d) * k + uTime * w); }
      void main() {
        vec3 p = position;
        vec2 q = vec2(p.x, p.z - uTime * ${FLOW.toFixed(1)});
        float h = wave(q, vec2(0.2, 0.98), 0.35, 1.3, 0.45) + wave(q, vec2(-0.7, 0.7), 0.6, 1.9, 0.22)
                + wave(q, vec2(0.9, 0.4), 1.1, 2.6, 0.1) + wave(q, vec2(-0.3, -0.95), 2.0, 3.3, 0.05);
        float near = smoothstep(4.0, 22.0, length(vec2(p.x * 1.6, p.z * 0.75)));
        h *= mix(0.15, 1.0, near);
        p.y += h;
        vH = h;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorld = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uDeep, uShallow, uFoam, uFog; uniform float uFogNear, uFogFar, uFlash, uTime;
      varying float vH; varying float vDist; varying vec3 vWorld;
      void main() {
        float t = clamp(vH * 1.2 + 0.45, 0.0, 1.0);
        vec3 c = mix(uDeep, uShallow, t);
        float foam = smoothstep(0.42, 0.62, vH) * (0.6 + 0.4 * sin(vWorld.x * 3.0 + vWorld.z * 2.0 - uTime * 4.0));
        c = mix(c, uFoam, clamp(foam, 0.0, 1.0) * 0.7);
        c += vec3(0.5, 0.55, 0.65) * uFlash * 0.5;
        float f = smoothstep(uFogNear, uFogFar, vDist);
        gl_FragColor = vec4(mix(c, uFog, f), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(900, 900, 110, 110), oceanMat);
  ocean.geometry.rotateX(-Math.PI / 2); // vertices in the XZ plane for the wave shader
  ocean.position.y = -0.55;
  ocean.frustumCulled = false;
  env.add(ocean);
  env.onUpdate((dt, t) => { oceanMat.uniforms.uTime.value = t; });

  // The player's ship (static – comfort)
  const ship = longship({});
  env.add(ship);
  env.onUpdate(ship.userData.sail.update);
  // Rowing oars
  const oarGeo = mergeColored([
    { geometry: new THREE.CylinderGeometry(0.035, 0.035, 4.2, 5), matrix: mat4(0, 0, 0, 0, 0, Math.PI / 2), color: 0x8a6844 },
    { geometry: new THREE.BoxGeometry(0.7, 0.03, 0.18), matrix: mat4(2.0, 0, 0), color: 0x7a5a38 },
  ]);
  const oars = new THREE.InstancedMesh(oarGeo, new THREE.MeshLambertMaterial({ vertexColors: true }), 20);
  const oarZ = [];
  for (let i = 0; i < 10; i++) oarZ.push(-6.5 + i * 1.45);
  const om = new THREE.Matrix4(), oq = new THREE.Quaternion(), oe = new THREE.Euler(), ov = new THREE.Vector3(), os = new THREE.Vector3(1, 1, 1);
  env.onUpdate((dt, t) => {
    let n = 0;
    for (const s of [-1, 1]) for (const z of oarZ) {
      const ph = t * 1.6;
      const sweep = Math.sin(ph) * 0.35, lift = Math.cos(ph) * 0.12;
      oe.set(0, s < 0 ? Math.PI + sweep : -sweep, s * (-0.32 + lift));
      oq.setFromEuler(oe);
      ov.set(s * (hullHalfWidth(z) + 1.6), 0.45, z);
      om.compose(ov, oq, os);
      oars.setMatrixAt(n++, om);
    }
    oars.instanceMatrix.needsUpdate = true;
  });
  oars.frustumCulled = false;
  env.add(oars);
  // Deck furniture away from the play area
  const props = [];
  for (const z of [-7, -5.4, -3.8, 3.6, 5.2, 6.8]) for (const s of [-1, 1]) {
    props.push({ geometry: new THREE.BoxGeometry(0.55, 0.42, 0.75), matrix: mat4(s * (hullHalfWidth(z) - 0.55), 0.21, z), color: (z * s) > 0 ? 0x6a4a2c : 0x5a3c22 });
  }
  for (const [x, z] of [[1.4, 2.0], [1.0, 2.5], [-1.4, 2.1]]) props.push({ geometry: new THREE.CylinderGeometry(0.28, 0.28, 0.7, 12), matrix: mat4(x, 0.35, z), color: 0x7b5a36 });
  ship.add(new THREE.Mesh(mergeColored(props), new THREE.MeshLambertMaterial({ vertexColors: true })));
  const crew = [];
  for (const z of [-7.5, -6.2, 6.0, 7.4]) for (const s of [-1, 1]) crew.push({ x: s * 1.2, y: 0, z, ry: s * 0.6 });
  makeCrowd(env, crew, ['#5a4a3a', '#6a3a2a', '#3a4a5a'], { shield: false, sway: 0.15, bob: 0.03 });

  // Collision for deflected objects
  for (const s of [-1, 1]) env.surface([s > 0 ? W - 0.45 : -W - 0.1, 0, -8], [s > 0 ? W + 0.1 : -W + 0.45, 1.0, 8], 'wood', true);
  env.surface([-0.15, 0, L * 0.12 - 0.15], [0.15, 11, L * 0.12 + 0.15], 'wood', true);

  // Rival longships – launch sites for projectiles
  env.spawnAnchors = [
    { az: -56, distance: 30 }, { az: -31, distance: 26 }, { az: -7, distance: 28 },
    { az: 16, distance: 25 }, { az: 40, distance: 27 }, { az: 63, distance: 31 },
  ];
  const rivals = [];
  const rivalCrew = [];
  for (const a of env.spawnAnchors) {
    const r = longship({ len: 16, width: 2.1, shieldsPerSide: 9, sail: true, sailColor: 0x8899aa, detail: false });
    const ang = (a.az * Math.PI) / 180;
    r.position.set(Math.sin(ang) * (a.distance + 2), 0, -Math.cos(ang) * (a.distance + 2));
    r.rotation.y = -ang * 0.35 + (R() - 0.5) * 0.2;
    env.add(r);
    env.onUpdate(r.userData.sail.update);
    for (let i = 0; i < 6; i++) rivalCrew.push({ x: r.position.x + (R() - 0.5) * 2, y: 0, z: r.position.z - 5 + i * 1.8, ry: Math.PI });
    rivals.push({ g: r, phase: R() * 6 });
  }
  makeCrowd(env, rivalCrew, ['#5a2a2a', '#3a3a4a', '#4a3a2a'], { shield: true, sway: 0.1, bob: 0.08 });
  env.onUpdate((dt, t) => {
    for (const r of rivals) {
      r.g.position.y = Math.sin(t * 0.9 + r.phase) * 0.25 - 0.1;
      r.g.rotation.z = Math.sin(t * 0.7 + r.phase) * 0.05;
      r.g.rotation.x = Math.sin(t * 0.55 + r.phase * 2) * 0.03;
    }
  });

  // Fjord cliffs drifting past (instanced, wrapped)
  const cliffMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const cliffGeo = [0, 1, 2].map((v) => {
    const g = new THREE.ConeGeometry(1, 1, 7, 3);
    const p = g.attributes.position;
    const r = rng(90 + v);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y > -0.49 && y < 0.49) { p.setX(i, p.getX(i) * (0.8 + r() * 0.4)); p.setZ(i, p.getZ(i) * (0.8 + r() * 0.4)); }
    }
    g.computeVertexNormals();
    const col = [];
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); const c = y > 0.25 ? [0.93, 0.95, 0.97] : y > -0.2 ? [0.42, 0.45, 0.45] : [0.27, 0.33, 0.27]; col.push(...c); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  });
  const cliffs = [];
  for (let v = 0; v < 3; v++) {
    const inst = new THREE.InstancedMesh(cliffGeo[v], cliffMat, 12);
    inst.frustumCulled = false;
    const items = [];
    for (let i = 0; i < 12; i++) {
      const side = i % 2 ? 1 : -1;
      items.push({ x: side * (80 + R() * 70), z: -420 + R() * 840, sx: 40 + R() * 50, sy: 60 + R() * 120, ry: R() * 6 });
    }
    env.add(inst);
    cliffs.push({ inst, items });
  }
  const islets = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0x4b5048, flatShading: true }), 14);
  islets.frustumCulled = false;
  const isletItems = [];
  for (let i = 0; i < 14; i++) isletItems.push({ x: (i % 2 ? 1 : -1) * (38 + R() * 30), z: -400 + R() * 800, sx: 3 + R() * 6, sy: 2 + R() * 4, ry: R() * 6 });
  env.add(islets);
  const cm = new THREE.Matrix4(), cq = new THREE.Quaternion(), ce = new THREE.Euler(), cv = new THREE.Vector3(), cs = new THREE.Vector3();
  const flowItems = (inst, items, dt, yFn) => {
    items.forEach((it, i) => {
      it.z += FLOW * dt;
      if (it.z > 420) it.z -= 840;
      ce.set(0, it.ry, 0); cq.setFromEuler(ce);
      cv.set(it.x, yFn(it), it.z); cs.set(it.sx, it.sy, it.sx);
      cm.compose(cv, cq, cs);
      inst.setMatrixAt(i, cm);
    });
    inst.instanceMatrix.needsUpdate = true;
  };
  env.onUpdate((dt) => {
    for (const c of cliffs) flowItems(c.inst, c.items, dt, (it) => it.sy * 0.45 - 3);
    flowItems(islets, isletItems, dt, () => -0.6);
  });

  // Mist banks and storm clouds
  const smoke = smokeSprite();
  const mist = [];
  for (let i = 0; i < 18; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smoke, color: 0xc8d2d8, transparent: true, opacity: 0.32, depthWrite: false }));
    const a = (R() - 0.5) * Math.PI * 1.6, d = 35 + R() * 120;
    s.position.set(Math.sin(a) * d, 1 + R() * 3, -Math.cos(a) * d);
    s.scale.set(30 + R() * 20, 7 + R() * 5, 1);
    env.add(s); mist.push(s);
  }
  const clouds = [];
  for (let i = 0; i < 16; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smoke, color: 0x3c4650, transparent: true, opacity: 0.75, depthWrite: false, fog: false }));
    s.position.set((R() - 0.5) * 500, 90 + R() * 60, -300 + R() * 600);
    s.scale.set(160 + R() * 120, 60 + R() * 40, 1);
    env.add(s); clouds.push(s);
  }
  env.onUpdate((dt) => {
    for (const s of mist) { s.position.z += FLOW * dt; if (s.position.z > 60) s.position.z -= 220; }
    for (const s of clouds) { s.position.z += FLOW * 0.4 * dt; if (s.position.z > 300) s.position.z -= 600; }
  });

  // Light rain around the player
  const RAIN = 450;
  const rainPos = new Float32Array(RAIN * 3);
  for (let i = 0; i < RAIN; i++) { rainPos[i * 3] = (R() - 0.5) * 24; rainPos[i * 3 + 1] = R() * 14; rainPos[i * 3 + 2] = (R() - 0.5) * 24; }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0xbfd0dc, size: 0.035, transparent: true, opacity: 0.55, depthWrite: false }));
  rain.frustumCulled = false;
  env.add(rain);
  env.onUpdate((dt) => {
    rain.visible = !env.reducedParticles && env.quality > 0;
    if (!rain.visible) return;
    for (let i = 0; i < RAIN; i++) {
      rainPos[i * 3 + 1] -= 9 * dt;
      rainPos[i * 3 + 2] += 1.5 * dt;
      if (rainPos[i * 3 + 1] < 0) { rainPos[i * 3 + 1] += 14; rainPos[i * 3 + 2] = (Math.random() - 0.5) * 24; }
    }
    rainGeo.attributes.position.needsUpdate = true;
  });

  // Occasional lightning (gentle; disabled visually in reduced-intensity mode) + thunder
  let nextBolt = 12 + R() * 10, flash = 0;
  env.onThunder = null;
  env.onUpdate((dt) => {
    nextBolt -= dt;
    if (nextBolt <= 0) {
      nextBolt = 18 + Math.random() * 27;
      if (!env.reducedIntensity) flash = 1;
      const delay = 1200 + Math.random() * 1800;
      setTimeout(() => env.onThunder?.(), delay);
    }
    if (flash > 0) flash = Math.max(0, flash - dt * 5);
    const f = flash > 0.6 ? 0.45 : flash > 0.3 ? 0.1 : flash > 0 ? 0.3 * flash : 0;
    sky.material.uniforms.uFlash.value = f;
    oceanMat.uniforms.uFlash.value = f;
    hemi.intensity = hemiBase * (env.hemiScale ?? 1) + f * 1.5;
  });

  const deckZ = L * 0.45;
  env.floorY = (x, z) => (Math.abs(z) < deckZ && Math.abs(x) < hullHalfWidth(z) * 0.94 ? 0 : -0.55);
  env.isWater = (x, z) => !(Math.abs(z) < L / 2 && Math.abs(x) < hullHalfWidth(z));
  return env;
}
