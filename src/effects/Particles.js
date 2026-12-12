/**
 * Pooled GPU point particles. Two fixed-size buffers (additive for sparks/fire,
 * alpha-blended for splinters/dust/smoke/splashes) are allocated once; emitting
 * only writes into the arrays, so no objects are created during gameplay.
 */
import * as THREE from 'three';
import { radialSprite } from '../environments/textures.js';

const VERT = /* glsl */`
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
varying float vAlpha;
varying vec3 vColor;
uniform float uScale;
void main() {
  vAlpha = aAlpha;
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(0.05, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`
uniform sampler2D uMap;
varying float vAlpha;
varying vec3 vColor;
void main() {
  vec4 t = texture2D(uMap, gl_PointCoord);
  float a = t.a * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor * t.rgb, a);
}`;

/** Presets: colour range, speed, gravity, drag, size growth, life. */
export const PRESETS = {
  sparks:    { additive: true,  colors: [[1, 0.85, 0.4], [1, 0.6, 0.2]], speed: [2, 6], gravity: 6, drag: 1.5, size: [0.02, 0.04], grow: -0.5, life: [0.25, 0.55], spread: 1.0 },
  fire:      { additive: true,  colors: [[1, 0.6, 0.15], [1, 0.35, 0.05]], speed: [0.1, 0.5], gravity: -1.5, drag: 1, size: [0.07, 0.12], grow: -0.6, life: [0.25, 0.45], spread: 0.6 },
  glint:     { additive: true,  colors: [[1, 1, 0.85]], speed: [0, 0.2], gravity: 0, drag: 0, size: [0.25, 0.35], grow: -1.5, life: [0.18, 0.25], spread: 1 },
  splinters: { additive: false, colors: [[0.55, 0.38, 0.2], [0.42, 0.28, 0.14], [0.7, 0.55, 0.35]], speed: [1.5, 4.5], gravity: 9, drag: 0.6, size: [0.025, 0.045], grow: 0, life: [0.5, 1.0], spread: 1 },
  dust:      { additive: false, colors: [[0.62, 0.6, 0.55], [0.5, 0.48, 0.44]], speed: [0.5, 2], gravity: 1, drag: 2, size: [0.06, 0.12], grow: 0.4, life: [0.4, 0.8], spread: 1 },
  stone:     { additive: false, colors: [[0.45, 0.44, 0.42], [0.6, 0.59, 0.56]], speed: [1.5, 4], gravity: 9, drag: 0.5, size: [0.02, 0.04], grow: 0, life: [0.5, 0.9], spread: 1 },
  smoke:     { additive: false, colors: [[0.35, 0.33, 0.32], [0.5, 0.48, 0.46]], speed: [0.1, 0.4], gravity: -0.6, drag: 0.8, size: [0.08, 0.14], grow: 0.35, life: [0.6, 1.2], spread: 0.5 },
  tomato:    { additive: false, colors: [[0.85, 0.15, 0.08], [0.95, 0.35, 0.15], [0.9, 0.75, 0.45]], speed: [1, 3.5], gravity: 8, drag: 0.8, size: [0.02, 0.045], grow: 0, life: [0.4, 0.8], spread: 1 },
  water:     { additive: false, colors: [[0.8, 0.88, 0.95], [0.6, 0.72, 0.85]], speed: [1.5, 4], gravity: 9, drag: 0.4, size: [0.05, 0.1], grow: 0.2, life: [0.5, 0.9], spread: 0.7 },
  plastic:   { additive: false, colors: [[0.7, 0.85, 0.95], [0.9, 0.9, 0.9]], speed: [1, 3], gravity: 8, drag: 0.6, size: [0.02, 0.035], grow: 0, life: [0.4, 0.7], spread: 1 },
  paper:     { additive: false, colors: [[0.88, 0.86, 0.8], [0.7, 0.7, 0.68]], speed: [0.8, 2.5], gravity: 2, drag: 2.5, size: [0.03, 0.05], grow: 0, life: [0.6, 1.2], spread: 1 },
  heal:      { additive: true,  colors: [[0.5, 1, 0.6]], speed: [0.3, 0.8], gravity: -1, drag: 1, size: [0.03, 0.05], grow: -0.3, life: [0.5, 0.8], spread: 1 },
};

class ParticleBuffer {
  constructor(capacity, additive) {
    this.capacity = capacity;
    this.count = 0;
    this.cursor = 0;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(capacity * 3);
    this.col = new Float32Array(capacity * 3);
    this.size = new Float32Array(capacity);
    this.alpha = new Float32Array(capacity);
    this.vel = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.grav = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.grow = new Float32Array(capacity);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 500);
    this.geometry = geo;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { uMap: { value: radialSprite('particle') }, uScale: { value: 900 } },
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  spawn(x, y, z, vx, vy, vz, r, g, b, size, life, grav, drag, grow) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.capacity;
    const i3 = i * 3;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.col[i3] = r; this.col[i3 + 1] = g; this.col[i3 + 2] = b;
    this.size[i] = size; this.life[i] = life; this.maxLife[i] = life;
    this.grav[i] = grav; this.drag[i] = drag; this.grow[i] = grow;
    this.alpha[i] = 1;
  }

  update(dt) {
    let alive = 0;
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] <= 0) { if (this.alpha[i] !== 0) this.alpha[i] = 0; continue; }
      alive++;
      this.life[i] -= dt;
      const i3 = i * 3;
      const d = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i3] *= d; this.vel[i3 + 1] = this.vel[i3 + 1] * d - this.grav[i] * dt; this.vel[i3 + 2] *= d;
      this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      this.size[i] = Math.max(0.001, this.size[i] * (1 + this.grow[i] * dt));
      const f = this.life[i] / this.maxLife[i];
      this.alpha[i] = f > 0 ? Math.min(1, f * 1.6) : 0;
    }
    this.count = alive;
    const a = this.geometry.attributes;
    a.position.needsUpdate = true; a.aColor.needsUpdate = true; a.aSize.needsUpdate = true; a.aAlpha.needsUpdate = true;
  }

  clear() { this.life.fill(0); this.alpha.fill(0); }
}

export class Particles {
  constructor(scene, budget = 700) {
    this.additive = new ParticleBuffer(Math.floor(budget * 0.45), true);
    this.normal = new ParticleBuffer(Math.floor(budget * 0.55), false);
    scene.add(this.additive.points, this.normal.points);
    this.scale = 1;          // emission scale (reduced particles mode / dynamic quality)
    this._acc = 0;
  }

  setPixelScale(v) {
    this.additive.material.uniforms.uScale.value = v;
    this.normal.material.uniforms.uScale.value = v;
  }

  /**
   * Emit a burst.
   * @param {string} preset key of PRESETS
   * @param {number[]|THREE.Vector3} p position
   * @param {number} count nominal count (scaled by quality)
   * @param {number[]} [dir] bias direction (unit) – particles favour this hemisphere
   * @param {number} [power=1] speed multiplier
   */
  emit(preset, p, count, dir = null, power = 1) {
    const P = PRESETS[preset];
    if (!P) return;
    const buf = P.additive ? this.additive : this.normal;
    const n = Math.max(1, Math.round(count * this.scale));
    const px = p.x ?? p[0], py = p.y ?? p[1], pz = p.z ?? p[2];
    for (let k = 0; k < n; k++) {
      let vx = Math.random() * 2 - 1, vy = Math.random() * 2 - 1, vz = Math.random() * 2 - 1;
      const l = Math.hypot(vx, vy, vz) || 1;
      vx /= l; vy /= l; vz /= l;
      if (dir) {
        const dx = dir.x ?? dir[0], dy = dir.y ?? dir[1], dz = dir.z ?? dir[2];
        if (vx * dx + vy * dy + vz * dz < 0) { vx = -vx; vy = -vy; vz = -vz; }
        vx = vx * P.spread + dx * (1 - P.spread * 0.5);
        vy = vy * P.spread + dy * (1 - P.spread * 0.5);
        vz = vz * P.spread + dz * (1 - P.spread * 0.5);
      }
      const s = (P.speed[0] + Math.random() * (P.speed[1] - P.speed[0])) * power;
      const c = P.colors[(Math.random() * P.colors.length) | 0];
      buf.spawn(px, py, pz, vx * s, vy * s, vz * s, c[0], c[1], c[2],
        P.size[0] + Math.random() * (P.size[1] - P.size[0]),
        P.life[0] + Math.random() * (P.life[1] - P.life[0]),
        P.gravity, P.drag, P.grow);
    }
  }

  update(dt) {
    this.additive.update(dt);
    this.normal.update(dt);
  }

  get activeCount() { return this.additive.count + this.normal.count; }

  clear() { this.additive.clear(); this.normal.clear(); }
}
