/**
 * Shared environment building blocks: sky dome, lights, animated cloth,
 * geometry merging and instanced crowds/armies.
 */
import * as THREE from 'three';

export class EnvironmentBase {
  constructor(id) {
    this.id = id;
    this.group = new THREE.Group();
    this.group.name = `env-${id}`;
    this.updaters = [];
    this.qualityUpdaters = [];
    this.surfaces = [];
    this.fog = { color: 0xaaaaaa, near: 40, far: 400 };
    this.groundEmbeddable = true;
    this.spawnAnchors = null;
    this.exposure = 1;
    this.reducedIntensity = false;
    this.reducedParticles = false;
    this.quality = 2;
    this.time = 0;
  }
  add(...objs) { this.group.add(...objs); return objs[0]; }
  onUpdate(fn) { this.updaters.push(fn); }
  floorY() { return 0; }
  isWater() { return false; }
  /** AABB collision surface for deflected objects. */
  surface(min, max, material = 'stone', embeddable = false) { this.surfaces.push({ min, max, material, embeddable }); }

  update(dt) {
    this.time += dt;
    for (const fn of this.updaters) fn(dt, this.time);
  }

  /** 0 = lowest, 2 = full. Environments hide optional detail at lower levels. */
  setQuality(level) {
    this.quality = level;
    for (const fn of this.qualityUpdaters) fn(level);
  }

  setComfort({ reducedIntensity, reducedParticles }) {
    this.reducedIntensity = reducedIntensity;
    this.reducedParticles = reducedParticles;
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) m.dispose();
      }
    });
    this.group.removeFromParent();
    this.updaters.length = 0;
  }
}

export function makeSky({ top = '#4d74b0', horizon = '#d8c9a8', bottom = '#7c7a70', sunDir = [0.3, 0.4, 0.8], sunColor = '#fff2d0', sunSize = 0.9985, glow = 0.35, radius = 900 }) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(top) }, uHorizon: { value: new THREE.Color(horizon) }, uBottom: { value: new THREE.Color(bottom) },
      uSunDir: { value: new THREE.Vector3(...sunDir).normalize() }, uSunColor: { value: new THREE.Color(sunColor) },
      uSunSize: { value: sunSize }, uGlow: { value: glow }, uFlash: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTop, uHorizon, uBottom, uSunDir, uSunColor;
      uniform float uSunSize, uGlow, uFlash;
      varying vec3 vDir;
      void main() {
        float h = vDir.y;
        vec3 col = h > 0.0 ? mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(uHorizon, uBottom, clamp(-h * 4.0, 0.0, 1.0));
        float d = dot(normalize(vDir), uSunDir);
        col += uSunColor * pow(max(d, 0.0), 12.0) * uGlow;
        col = mix(col, uSunColor, smoothstep(uSunSize, uSunSize + 0.0008, d));
        col += vec3(0.55, 0.6, 0.75) * uFlash;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.name = 'sky';
  return mesh;
}

export function addLights(env, { sky = 0xbfd4ff, ground = 0x5a4a3a, hemi = 2.0, sun = 0xfff1d6, sunIntensity = 2.4, sunPos = [8, 20, 12] }) {
  const h = new THREE.HemisphereLight(sky, ground, hemi);
  const d = new THREE.DirectionalLight(sun, sunIntensity);
  d.position.set(...sunPos);
  env.add(h, d);
  env.hemi = h; env.sun = d;
  return { hemi: h, sun: d };
}

/**
 * Merge several geometries (each with a transform and a colour) into one
 * vertex-coloured BufferGeometry → one draw call.
 * parts: [{ geometry, matrix?: Matrix4, color?: Color|number|string }]
 */
export function mergeColored(parts, withUV = false) {
  let total = 0;
  const prepared = parts.map((p) => {
    const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone();
    if (p.matrix) g.applyMatrix4(p.matrix);
    total += g.attributes.position.count;
    return { g, color: new THREE.Color(p.color ?? 0xffffff) };
  });
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
  const uv = withUV ? new Float32Array(total * 2) : null;
  let o = 0;
  for (const { g, color } of prepared) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
    if (uv && g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    for (let i = 0; i < n; i++) { col[(o + i) * 3] = color.r; col[(o + i) * 3 + 1] = color.g; col[(o + i) * 3 + 2] = color.b; }
    o += n;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.computeBoundingSphere();
  return out;
}

export const mat4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

export function instanced(geometry, material, transforms, colors = null) {
  const m = new THREE.InstancedMesh(geometry, material, transforms.length);
  transforms.forEach((t, i) => m.setMatrixAt(i, t));
  if (colors) colors.forEach((c, i) => m.setColorAt(i, new THREE.Color(c)));
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  m.computeBoundingSphere();
  return m;
}

/**
 * Animated cloth (flags, banners, sails). Vertices are displaced on the CPU –
 * cheap for the small grids used here and very robust.
 * mode: 'flag' (attached on the left edge) | 'banner' (hangs from top edge) | 'sail' (billows)
 */
export function makeCloth(w, h, material, mode = 'flag', segX = 12, segY = 8) {
  const geo = new THREE.PlaneGeometry(w, h, segX, segY);
  const base = geo.attributes.position.array.slice();
  const mesh = new THREE.Mesh(geo, material);
  const phase = Math.random() * 10;
  const update = (dt, t) => {
    const p = geo.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      const x = base[i], y = base[i + 1];
      const u = (x + w / 2) / w, v = (h / 2 - y) / h;
      if (mode === 'flag') {
        p[i + 2] = Math.sin(u * 5 - t * 4.2 + phase) * 0.12 * u * w * 0.35 + Math.sin(v * 3 + t * 2.1) * 0.03 * u;
        p[i + 1] = y - u * u * 0.05 * h;
      } else if (mode === 'banner') {
        p[i + 2] = Math.sin(v * 4 - t * 2.4 + phase + u) * 0.08 * v;
        p[i] = x + Math.sin(t * 1.7 + v * 2 + phase) * 0.04 * v;
      } else {
        const bulge = Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 1.1));
        p[i + 2] = -bulge * (0.9 + 0.12 * Math.sin(t * 1.3 + phase) + 0.05 * Math.sin(t * 3.7 + u * 6));
      }
    }
    geo.attributes.position.needsUpdate = true;
  };
  update(0, 0);
  geo.computeVertexNormals();
  return { mesh, update };
}

/** Low-poly humanoid parts for crowds and armies (clothes tinted per instance). */
export function figureGeometries({ shield = false, placard = false } = {}) {
  const body = mergeColored([
    { geometry: new THREE.CylinderGeometry(0.2, 0.24, 0.75, 7), matrix: mat4(0, 1.05, 0) },       // torso
    { geometry: new THREE.CylinderGeometry(0.09, 0.08, 0.8, 5), matrix: mat4(-0.11, 0.4, 0) },     // legs
    { geometry: new THREE.CylinderGeometry(0.09, 0.08, 0.8, 5), matrix: mat4(0.11, 0.4, 0) },
    { geometry: new THREE.CylinderGeometry(0.06, 0.06, 0.65, 5), matrix: mat4(-0.27, 1.05, 0, 0, 0, 0.25) }, // arms
    { geometry: new THREE.CylinderGeometry(0.06, 0.06, 0.65, 5), matrix: mat4(0.27, 1.15, -0.1, -0.6, 0, -0.3) },
    ...(shield ? [{ geometry: new THREE.CylinderGeometry(0.28, 0.28, 0.04, 10), matrix: mat4(-0.36, 1.0, -0.12, Math.PI / 2, 0, 0.2), color: 0xdddddd }] : []),
  ]);
  const head = mergeColored([
    { geometry: new THREE.SphereGeometry(0.13, 8, 6), matrix: mat4(0, 1.62, 0), color: 0xffffff },
  ]);
  let sign = null;
  if (placard) {
    sign = mergeColored([
      { geometry: new THREE.BoxGeometry(0.7, 0.45, 0.02), matrix: mat4(0.3, 2.25, -0.15), color: 0xf2f0ea },
      { geometry: new THREE.CylinderGeometry(0.015, 0.015, 1.0, 4), matrix: mat4(0.3, 1.65, -0.13), color: 0x8b6a44 },
    ]);
  }
  return { body, head, sign };
}

/**
 * Instanced crowd with gentle idle animation (sway/bob), updated round-robin.
 * positions: [{x,y,z,ry}], colors: clothing colours
 */
export function makeCrowd(env, positions, colors, { skin = ['#e0b48f', '#b27a52', '#7a4b2c', '#f0caa8', '#c98f63'], shield = false, placardEvery = 0, sway = 0.08, bob = 0.04 } = {}) {
  const g = figureGeometries({ shield, placard: placardEvery > 0 });
  const bodyMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const headMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const n = positions.length;
  const bodies = new THREE.InstancedMesh(g.body, bodyMat, n);
  const heads = new THREE.InstancedMesh(g.head, headMat, n);
  const signIdx = [];
  positions.forEach((p, i) => { if (placardEvery && i % placardEvery === 3) signIdx.push(i); });
  const signs = g.sign ? new THREE.InstancedMesh(g.sign, new THREE.MeshLambertMaterial({ vertexColors: true }), Math.max(1, signIdx.length)) : null;
  const c = new THREE.Color();
  positions.forEach((p, i) => {
    bodies.setColorAt(i, c.set(colors[i % colors.length]));
    heads.setColorAt(i, c.set(skin[(i * 7) % skin.length]));
  });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  const phases = positions.map(() => Math.random() * Math.PI * 2);
  const scales = positions.map(() => 0.92 + Math.random() * 0.16);
  const write = (i, t) => {
    const p = positions[i], ph = phases[i];
    e.set(0, p.ry || 0, Math.sin(t * 1.3 + ph) * sway);
    q.setFromEuler(e);
    v.set(p.x, p.y + Math.abs(Math.sin(t * 2 + ph)) * bob, p.z);
    s.setScalar(scales[i]);
    m.compose(v, q, s);
    bodies.setMatrixAt(i, m);
    heads.setMatrixAt(i, m);
    const si = signIdx.indexOf(i);
    if (signs && si !== -1) signs.setMatrixAt(si, m);
  };
  for (let i = 0; i < n; i++) write(i, 0);
  bodies.computeBoundingSphere(); heads.computeBoundingSphere();
  env.add(bodies, heads);
  if (signs) { signs.computeBoundingSphere(); env.add(signs); }
  let cursor = 0;
  env.onUpdate((dt, t) => {
    if (env.quality === 0) return;
    const batch = Math.ceil(n / 3);
    for (let k = 0; k < batch; k++) { write(cursor, t); cursor = (cursor + 1) % n; }
    bodies.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    if (signs) signs.instanceMatrix.needsUpdate = true;
  });
  return { bodies, heads, signs };
}

/** Looping rising smoke column made of sprites. */
export function makeSmokeColumn(env, x, y, z, { count = 8, height = 30, scale = 9, color = 0x4a4744, opacity = 0.5, rise = 2.2, fire = null } = {}) {
  const sprites = [];
  const tex = env._smokeTex;
  for (let i = 0; i < count; i++) {
    const mat = new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity, depthWrite: false, fog: true });
    const s = new THREE.Sprite(mat);
    s.userData.k = i / count;
    env.add(s);
    sprites.push(s);
  }
  if (fire) {
    const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: fire, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, color: 0xffa040 }));
    f.position.set(x, y + 1.2, z); f.scale.set(4, 5, 1);
    env.add(f);
    env.onUpdate((dt, t) => { const k = 0.9 + Math.sin(t * 9 + x) * 0.1; f.scale.set(4 * k, 5 * k, 1); });
  }
  env.onUpdate((dt, t) => {
    for (const s of sprites) {
      const k = (s.userData.k + t * rise / height) % 1;
      s.position.set(x + Math.sin(k * 3 + x) * 2 + k * 6, y + k * height, z);
      const sc = scale * (0.4 + k);
      s.scale.set(sc, sc, 1);
      s.material.opacity = opacity * Math.sin(Math.PI * k);
    }
  });
}
