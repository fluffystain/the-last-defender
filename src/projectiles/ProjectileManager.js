/**
 * Projectile simulation: pooling, ballistic flight, swept collision against the
 * shield, the weapon and the player's body, and the after-life of each object
 * (bouncing away, embedding in the shield or scenery, splatting, resting).
 */
import * as THREE from 'three';
import { PHYSICS, PERFORMANCE } from '../config/gameConfig.js';
import { Pool } from '../core/Pool.js';
import * as V from '../physics/vec.js';
import {
  sweptShieldTest, makeShieldResult, sweptWeaponTest, makeWeaponResult,
  segmentSphereT, segmentCapsuleT, segmentAABBT,
} from '../physics/collision.js';
import { resolveShieldImpact, makeShieldOutcome, resolveWeaponImpact, makeWeaponOutcome } from '../physics/resolve.js';
import { STATE, createLifecycle, activate, markDamaged, markDefended, markMissed, release } from './lifecycle.js';
import { createProjectileMesh, disposeProjectileAssets } from './models.js';
import { upgradeToPBR } from '../render/materials.js';

const Z_AXIS = new THREE.Vector3(0, 0, 1);

/** Impact sound + particle family per projectile material. */
const MATERIAL_FX = {
  wood:    { sound: 'woodShield', heavySound: 'woodHeavy', particles: 'splinters' },
  stone:   { sound: 'stone',      heavySound: 'stoneHeavy', particles: 'stone' },
  metal:   { sound: 'clang',      heavySound: 'clang',      particles: 'sparks' },
  tin:     { sound: 'tin',        heavySound: 'tin',        particles: 'sparks' },
  plastic: { sound: 'plastic',    heavySound: 'plastic',    particles: 'plastic' },
  ball:    { sound: 'ball',       heavySound: 'ball',       particles: 'dust' },
  paper:   { sound: 'paper',      heavySound: 'paper',      particles: 'paper' },
  soft:    { sound: 'soft',       heavySound: 'soft',       particles: 'dust' },
  splat:   { sound: 'splat',      heavySound: 'splat',      particles: 'tomato' },
};

export class ProjectileManager {
  constructor({ scene, particles, audio, equipment }) {
    this.scene = scene;
    this.particles = particles;
    this.audio = audio;
    this.equipment = equipment;
    this.pools = new Map();
    this.active = [];
    this.level = null;
    this.env = null;
    // callbacks (set by Game)
    this.onShieldBlock = null;  // (p, outcome, pos)
    this.onWeaponHit = null;    // (p, outcome, pos)
    this.onPlayerHit = null;    // (p, part, pos)
    this.onAvoid = null;        // (p)

    this._shieldRes = makeShieldResult();
    this._weaponRes = makeWeaponResult();
    this._shieldOut = makeShieldOutcome();
    this._weaponOut = makeWeaponOutcome();
    this._head = [0, 0, 0]; this._torsoA = [0, 0, 0]; this._torsoB = [0, 0, 0];
    this._contact = [0, 0, 0]; this._n = [0, 0, 0]; this._tmp = [0, 0, 0]; this._wv = [0, 0, 0]; this._away = [0, 0, 0];
    this._aabbOut = { axis: -1, sign: 0 };
    this._q = new THREE.Quaternion(); this._dir = new THREE.Vector3(); this._e = new THREE.Euler();
    this._fireLight = new THREE.PointLight(0xff8a30, 0, 5, 2);
    scene.add(this._fireLight);
    this.stats = { spawned: 0, maxSpeed: 0, avgSpeed: 0 };
  }

  setLevel(level, { highContrast = false } = {}) {
    this.clearAll();
    const upgraded = new Set();
    for (const pool of this.pools.values()) for (const p of pool.items) {
      p.mesh.traverse((o) => { if (o.isMesh && o.material?.userData?.upgradedFrom) upgraded.add(o.material); });
      p.mesh.removeFromParent();
    }
    for (const m of upgraded) m.dispose(); // PBR copies made for the previous level
    this.pools.clear();
    disposeProjectileAssets();
    this.level = level;
    for (const type of level.projectiles) {
      const pool = new Pool((i) => this._make(type, i, highContrast), PERFORMANCE.poolSizePerType, { maxSize: 24 });
      this.pools.set(type.id, pool);
    }
  }

  setEnvironment(env) { this.env = env; }

  _make(type, idx, highContrast) {
    const mesh = createProjectileMesh(type, idx, highContrast);
    if (!highContrast) upgradeToPBR(mesh);
    mesh.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    mesh.visible = false;
    this.scene.add(mesh);
    return {
      mesh, type, lc: createLifecycle(),
      pos: [0, 0, 0], prev: [0, 0, 0], vel: [0, 0, 0], spin: [0, 0, 0],
      whistle: null, embedded: null, flame: mesh.getObjectByName('flame') || null,
      fxTimer: 0, flyby: false, weaponImmune: 0, bounces: 0, tumbling: false, gravityScale: type.gravityScale,
    };
  }

  get activeThreats() {
    let n = 0;
    for (const p of this.active) if (p.lc.state === STATE.INCOMING) n++;
    return n;
  }

  /** Launch a projectile from a Spawner request. */
  spawn(req) {
    const pool = this.pools.get(req.type.id);
    if (!pool) return null;
    const p = pool.acquire();
    if (!p) return null;
    activate(p.lc);
    V.copy(p.pos, req.origin); V.copy(p.prev, req.origin); V.copy(p.vel, req.velocity);
    const s = p.type.spin;
    V.set(p.spin, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    p.mesh.visible = true;
    p.mesh.scale.setScalar(p.type.scale || 1);
    p.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    p.embedded = null; p.flyby = false; p.weaponImmune = 0; p.bounces = 0; p.fxTimer = 0;
    p.tumbling = p.type.orient !== 'velocity';
    p.gravityScale = req.gravityScale ?? p.type.gravityScale; // tutorial uses flatter shots
    this._syncMesh(p, 0);
    this.active.push(p);
    this.stats.spawned++;

    // Visual + audio warning at the launch point
    this.particles.emit('glint', p.pos, 1);
    this.audio.play(p.type.launch || 'throw', p.pos, { volume: 0.9, ref: 8 });
    if (p.type.whistle) p.whistle = this.audio.startLoop('whistleLoop', { x: p.pos[0], y: p.pos[1], z: p.pos[2] }, 0.55, 0.9 + Math.random() * 0.25);
    return p;
  }

  /**
   * @param {number} dt
   * @param {object} ctx {head:THREE.Vector3, eyeHeight, seated, time, damageEnabled}
   */
  update(dt, ctx) {
    const hx = ctx.head.x, hy = ctx.head.y, hz = ctx.head.z;
    V.set(this._head, hx, hy, hz);
    const torsoLen = ctx.seated ? PHYSICS.torsoLengthSeated : PHYSICS.torsoLengthStanding;
    const hipY = ctx.eyeHeight - PHYSICS.torsoOffsetBelowEyes - torsoLen;
    const topY = Math.max(hipY + 0.05, hy - PHYSICS.torsoOffsetBelowEyes);
    V.set(this._torsoA, hx, topY, hz + 0.04);
    V.set(this._torsoB, hx, hipY, hz + 0.04);

    let fireBest = null, fireDist = Infinity, speedSum = 0, speedN = 0, maxSpeed = 0;

    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      const lc = p.lc;
      lc.age += dt; lc.timer += dt;
      if (p.weaponImmune > 0) p.weaponImmune -= dt;

      switch (lc.state) {
        case STATE.INCOMING:
        case STATE.DEFLECTED:
        case STATE.MISSED:
          this._integrate(p, dt);
          if (lc.state === STATE.INCOMING) this._collideIncoming(p, ctx);
          if (lc.state === STATE.DEFLECTED || lc.state === STATE.MISSED) this._collideWorld(p);
          break;
        case STATE.EMBEDDED:
          if (lc.timer > PHYSICS.embeddedLifetime) { this._recycle(p, i); continue; }
          break;
        case STATE.RESTING:
          if (lc.timer > PHYSICS.restingLifetime) { this._recycle(p, i); continue; }
          break;
        case STATE.SPENT: {
          const k = Math.max(0, 1 - lc.timer / 0.25);
          p.mesh.scale.setScalar((p.type.scale || 1) * k);
          if (k <= 0) { this._recycle(p, i); continue; }
          break;
        }
        case STATE.DESTROYED:
          this._recycle(p, i); continue;
        default: break;
      }

      if (lc.state !== STATE.IDLE && (lc.age > PHYSICS.maxProjectileAge || p.pos[1] < -40 || Math.abs(p.pos[0]) > 150 || Math.abs(p.pos[2]) > 150)) {
        this._recycle(p, i); continue;
      }

      this._syncMesh(p, dt);

      if (lc.state === STATE.INCOMING) {
        const sp = V.length(p.vel);
        speedSum += sp; speedN++; if (sp > maxSpeed) maxSpeed = sp;
        if (p.whistle) this.audio.moveLoop(p.whistle, p.pos[0], p.pos[1], p.pos[2]);
      } else if (p.whistle) { this.audio.stopLoop(p.whistle); p.whistle = null; }

      if (p.type.flaming && lc.state !== STATE.SPENT) {
        p.fxTimer -= dt;
        if (p.fxTimer <= 0) {
          p.fxTimer = 0.035;
          this.particles.emit('fire', p.pos, 1);
          if (Math.random() < 0.5) this.particles.emit('smoke', p.pos, 1);
        }
        if (p.flame) { const f = 0.85 + Math.random() * 0.3; p.flame.scale.set(0.13 * f, 0.22 * f, 1); }
        const d = V.distSq(p.pos, this._head);
        if (d < fireDist) { fireDist = d; fireBest = p; }
      }
    }

    // One shared point light follows the nearest flaming arrow (cheap "subtle lighting")
    if (fireBest) {
      this._fireLight.position.set(fireBest.mesh.position.x, fireBest.mesh.position.y, fireBest.mesh.position.z);
      this._fireLight.intensity = 3 + Math.random() * 1.5;
    } else this._fireLight.intensity = 0;

    this.stats.avgSpeed = speedN ? speedSum / speedN : 0;
    this.stats.maxSpeed = maxSpeed;
  }

  _integrate(p, dt) {
    V.copy(p.prev, p.pos);
    const g = PHYSICS.gravity * p.gravityScale;
    // Incoming projectiles follow the exact ballistic arc the Spawner aimed (no drag,
    // trapezoidal gravity step = exact for constant acceleration at any frame rate).
    // Drag only applies after a deflection so knocked-away objects slow naturally.
    if (p.lc.state !== STATE.INCOMING) {
      const drag = Math.max(0, 1 - (p.type.drag || 0) * 4 * dt);
      p.vel[0] *= drag; p.vel[2] *= drag;
    }
    const vy0 = p.vel[1];
    p.vel[1] = vy0 - g * dt;
    p.pos[0] += p.vel[0] * dt;
    p.pos[1] += (vy0 + p.vel[1]) * 0.5 * dt;
    p.pos[2] += p.vel[2] * dt;
  }

  _collideIncoming(p, ctx) {
    const eq = this.equipment;
    const r = p.type.radius;
    let best = 2, kind = null, part = null;

    let sRes = null;
    if (eq.active.shield && eq.shieldDesc) {
      sRes = sweptShieldTest(eq.shieldFramePrev, eq.shieldFrame, p.prev, p.pos, eq.shieldDesc, r, PHYSICS.shieldTolerance, this._shieldRes);
      if (sRes && sRes.t < best) { best = sRes.t; kind = 'shield'; }
    }
    let wRes = null;
    if (eq.active.weapon && p.weaponImmune <= 0) {
      const b = eq.blade;
      wRes = sweptWeaponTest(b.prevBase, b.prevTip, b.base, b.tip, p.prev, p.pos, r, b.radius, PHYSICS.weaponTolerance, PHYSICS.substeps, this._weaponRes);
      if (wRes && wRes.t < best) { best = wRes.t; kind = 'weapon'; }
    }
    if (ctx.damageEnabled !== false) {
      const tHead = segmentSphereT(p.prev, p.pos, this._head, PHYSICS.headRadius + r - PHYSICS.bodyShrink);
      if (tHead >= 0 && tHead < best) { best = tHead; kind = 'body'; part = 'head'; }
      const tTorso = segmentCapsuleT(p.prev, p.pos, this._torsoA, this._torsoB, PHYSICS.torsoRadius + r - PHYSICS.bodyShrink);
      if (tTorso >= 0 && tTorso < best) { best = tTorso; kind = 'body'; part = 'torso'; }
    }

    if (kind === 'shield') this._hitShield(p, sRes);
    else if (kind === 'weapon') this._hitWeapon(p, wRes);
    else if (kind === 'body') this._hitBody(p, best, part);
    else this._trackPass(p);
  }

  _hitShield(p, res) {
    const eq = this.equipment;
    const f = eq.shieldFrame;
    V.lerp(this._contact, p.prev, p.pos, res.t);
    V.scale(this._n, f.normal, res.side);
    const out = resolveShieldImpact({
      vel: p.vel, mass: p.type.mass, type: p.type, normal: this._n, shieldVel: eq.shieldVel,
      centeredness: res.centeredness, cfg: PHYSICS.shield, hapticRef: PHYSICS.hapticMomentumRef,
      embeddable: eq.shieldDesc.embeddable,
    }, this._shieldOut);

    const destroy = out.destroy;
    const embed = !destroy && out.embed;
    if (!markDefended(p.lc, destroy ? STATE.DESTROYED : embed ? STATE.EMBEDDED : STATE.DEFLECTED)) return;

    const fx = MATERIAL_FX[p.type.material] || MATERIAL_FX.wood;
    const heavy = p.type.heavy;
    // Shield sound + projectile material sound
    this.audio.play(eq.shieldDesc.sound, this._contact, { volume: heavy ? 1 : 0.8, rate: heavy ? 0.75 : 1 });
    this.audio.play(heavy ? fx.heavySound : fx.sound, this._contact, { volume: 0.7 });
    if (out.quality === 'perfect') this.audio.play('perfect', this._contact, { volume: 0.55, detune: 0 });
    this.particles.emit(fx.particles, this._contact, heavy ? 14 : 7, this._n, heavy ? 1.2 : 0.8);
    if (eq.shieldDesc.sound === 'woodShield' && p.type.material !== 'splat') this.particles.emit('splinters', this._contact, heavy ? 8 : 3, this._n);
    if (p.type.material === 'stone' || p.type.material === 'metal') this.particles.emit('sparks', this._contact, 5, this._n);

    if (destroy) {
      eq.addSplat(res.x, res.y);
    } else if (embed) {
      // Leave the tip sunk into the shield face, shaft sticking out toward the attacker
      V.normalize(this._tmp, p.vel);
      const sink = p.type.model === 'spear' ? 0.78 : p.type.model === 'throwingAxe' ? 0.12 : p.type.model === 'bolt' ? 0.2 : 0.36;
      V.addScaled(p.pos, this._contact, this._tmp, -sink);
      this._syncMesh(p, 0);
      p.mesh.updateMatrixWorld(true);
      p.embedded = 'shield';
      const displaced = eq.embed(p.mesh);
      if (displaced) {
        const other = this.active.find((q) => q.mesh === displaced);
        if (other) other.lc.timer = PHYSICS.embeddedLifetime + 1;
      }
      this.audio.play('embed', this._contact, { volume: 0.7 });
    } else {
      V.copy(p.vel, out.newVel);
      V.addScaled(p.pos, this._contact, this._n, p.type.radius + 0.02);
      p.tumbling = true;
      V.set(p.spin, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
    }
    this.onShieldBlock?.(p, out, this._contact);
  }

  _hitWeapon(p, res) {
    const eq = this.equipment;
    V.lerp(this._contact, p.prev, p.pos, res.t);
    eq.weaponVelAt(res.bladeS, this._wv);
    V.sub(this._away, this._contact, this._head);
    this._away[1] *= 0.3;
    V.normalize(this._away, this._away);
    const out = resolveWeaponImpact({
      vel: p.vel, mass: p.type.mass, type: p.type, normal: res.normal, weaponVel: this._wv, bladeS: res.bladeS,
      awayDir: this._away, cfg: PHYSICS.weapon, hapticRef: PHYSICS.hapticMomentumRef,
    }, this._weaponOut);

    const wSound = eq.weapon.def.sound;
    const fx = MATERIAL_FX[p.type.material] || MATERIAL_FX.wood;

    if (out.result === 'overpowered') {
      V.copy(p.vel, out.newVel);
      p.weaponImmune = 0.2;
      this.audio.play(wSound, this._contact, { volume: 0.5, rate: 0.8 });
      this.particles.emit(fx.particles, this._contact, 4, res.normal);
      this.onWeaponHit?.(p, out, this._contact);
      return;
    }
    if (!markDefended(p.lc, out.destroy ? STATE.DESTROYED : STATE.DEFLECTED)) return;

    this.audio.play(wSound, this._contact, { volume: out.result === 'block' ? 0.6 : 0.95 });
    this.audio.play(fx.sound, this._contact, { volume: 0.6 });
    if (out.result === 'parry') this.audio.play('ring', this._contact, { volume: 0.6, detune: 0.02 });
    if (eq.weapon.def.material === 'metal') this.particles.emit('sparks', this._contact, out.result === 'parry' ? 12 : 6, res.normal, 1.2);
    this.particles.emit(fx.particles, this._contact, out.destroy ? 16 : 6, res.normal, out.destroy ? 1.3 : 0.9);
    if (!out.destroy) {
      V.copy(p.vel, out.newVel);
      V.addScaled(p.pos, this._contact, res.normal, p.type.radius + eq.blade.radius + 0.01);
      p.tumbling = true;
      V.set(p.spin, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16);
    }
    this.onWeaponHit?.(p, out, this._contact);
  }

  _hitBody(p, t, part) {
    if (!markDamaged(p.lc)) return;
    V.lerp(this._contact, p.prev, p.pos, t);
    V.copy(p.pos, this._contact);
    V.set(p.vel, 0, 0, 0);
    this.audio.play('damage', this._contact, { volume: 0.8 });
    const fx = MATERIAL_FX[p.type.material] || MATERIAL_FX.wood;
    this.particles.emit(p.type.splat ? 'tomato' : 'dust', this._contact, 5);
    if (fx.particles === 'splinters') this.particles.emit('splinters', this._contact, 3);
    this.onPlayerHit?.(p, part, this._contact);
  }

  _trackPass(p) {
    const lc = p.lc;
    const dHead = V.dist(p.pos, this._head);
    if (dHead < lc.closest) { lc.closest = dHead; lc.closestHeadY = this._head[1]; }
    if (!p.flyby && dHead < 1.6 && lc.age > 0.2) {
      p.flyby = true;
      this.audio.play('whoosh', p.pos, { volume: 0.6, ref: 1 });
    }
    // Has it passed the player? (moving away and beyond them along its path)
    V.sub(this._tmp, p.pos, this._head);
    const along = V.dot(this._tmp, p.vel) / Math.max(1e-6, V.length(p.vel));
    if (lc.age > 0.3 && along > 0.6) {
      if (markMissed(lc) && lc.closest < PHYSICS.nearMissDistance) this.onAvoid?.(p);
    }
  }

  _collideWorld(p) {
    const env = this.env;
    if (!env) return;
    const r = p.type.radius;
    const speed = V.length(p.vel);

    // Scenery boxes (battlements, barriers, ship rails)
    if (env.surfaces && speed > 0.3) {
      for (const s of env.surfaces) {
        const t = segmentAABBT(p.prev, p.pos, s.min, s.max, r * 0.5, this._aabbOut);
        if (t < 0 || this._aabbOut.axis < 0) continue;
        V.lerp(this._contact, p.prev, p.pos, t);
        const ax = this._aabbOut.axis;
        if (p.type.embeds && s.embeddable && speed > 7) {
          p.lc.state = STATE.EMBEDDED; p.lc.timer = 0; p.embedded = 'world';
          V.normalize(this._tmp, p.vel);
          V.addScaled(p.pos, this._contact, this._tmp, -0.3);
          this.audio.play('embed', this._contact, { volume: 0.5 });
          this.particles.emit('splinters', this._contact, 3);
          return;
        }
        p.vel[ax] = -p.vel[ax] * (p.type.restitution ?? 0.35);
        p.vel[(ax + 1) % 3] *= 0.7; p.vel[(ax + 2) % 3] *= 0.7;
        V.copy(p.pos, this._contact);
        p.pos[ax] += this._aabbOut.sign * 0.02;
        p.tumbling = true;
        if (speed > 2) {
          const fx = MATERIAL_FX[p.type.material] || MATERIAL_FX.wood;
          this.audio.play(s.material === 'stone' ? 'stone' : fx.sound, this._contact, { volume: 0.4 });
          this.particles.emit(s.material === 'stone' ? 'dust' : fx.particles, this._contact, 3);
        }
        break;
      }
    }

    const floor = env.floorY(p.pos[0], p.pos[2]);
    if (p.pos[1] - r < floor) {
      if (env.isWater && env.isWater(p.pos[0], p.pos[2])) {
        this.particles.emit('water', [p.pos[0], floor, p.pos[2]], 10, [0, 1, 0]);
        this.audio.play('splash', p.pos, { volume: 0.5 });
        p.lc.state = STATE.DESTROYED;
        return;
      }
      if (p.type.embeds && speed > 6 && p.vel[1] < -2 && env.groundEmbeddable !== false) {
        p.lc.state = STATE.EMBEDDED; p.lc.timer = 0; p.embedded = 'world';
        V.normalize(this._tmp, p.vel);
        V.addScaled(p.pos, p.pos, this._tmp, -0.15);
        this.particles.emit('dust', p.pos, 3);
        return;
      }
      p.pos[1] = floor + r;
      if (p.type.splat) { this.particles.emit('tomato', p.pos, 6, [0, 1, 0]); this.audio.play('splat', p.pos, { volume: 0.4 }); p.lc.state = STATE.DESTROYED; return; }
      const rest = p.type.restitution ?? 0.35;
      if (speed > 2 && p.bounces < 3) {
        const fx = MATERIAL_FX[p.type.material] || MATERIAL_FX.wood;
        this.audio.play(fx.sound, p.pos, { volume: 0.35 });
      }
      p.bounces++;
      p.vel[1] = -p.vel[1] * rest;
      p.vel[0] *= 0.6; p.vel[2] *= 0.6;
      V.scale(p.spin, p.spin, 0.6);
      p.tumbling = true;
      if (V.length(p.vel) < 0.6) { p.lc.state = STATE.RESTING; p.lc.timer = 0; V.set(p.vel, 0, 0, 0); }
    }
  }

  _syncMesh(p, dt) {
    const m = p.mesh;
    if (p.embedded === 'shield') return; // parented to the shield
    m.position.set(p.pos[0], p.pos[1], p.pos[2]);
    if (p.lc.state === STATE.RESTING || p.lc.state === STATE.EMBEDDED) return;
    if (!p.tumbling && p.type.orient === 'velocity') {
      this._dir.set(p.vel[0], p.vel[1], p.vel[2]);
      const l = this._dir.length();
      if (l > 1e-4) m.quaternion.setFromUnitVectors(Z_AXIS, this._dir.multiplyScalar(1 / l));
    } else if (dt > 0) {
      this._e.set(p.spin[0] * dt, p.spin[1] * dt, p.spin[2] * dt);
      m.quaternion.multiply(this._q.setFromEuler(this._e));
    }
  }

  _recycle(p, index) {
    if (p.whistle) { this.audio.stopLoop(p.whistle); p.whistle = null; }
    if (p.embedded === 'shield') { this.equipment.unembed(p.mesh); this.scene.attach(p.mesh); }
    p.embedded = null;
    p.mesh.visible = false;
    release(p.lc);
    const pool = this.pools.get(p.type.id);
    if (pool) pool.release(p);
    const last = this.active.length - 1;
    if (index !== last) this.active[index] = this.active[last];
    this.active.pop();
  }

  clearAll() {
    for (let i = this.active.length - 1; i >= 0; i--) this._recycle(this.active[i], i);
    this._fireLight.intensity = 0;
  }

  /** Tutorial helper: number of projectiles still flying toward the player. */
  hasIncoming() { return this.activeThreats > 0; }
}
