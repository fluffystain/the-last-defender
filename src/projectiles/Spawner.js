/**
 * Decides when, where from and at what each projectile is launched.
 * Pure logic (no Three.js) so fairness rules can be unit tested:
 *  - never more simultaneous threats than the difficulty allows
 *  - separate threats arrive at least `minGap` seconds apart
 *  - every projectile flies for at least `warn` seconds (reaction time)
 *  - spawn points are always at least PHYSICS.minSpawnDistance away
 *  - pairs/triples come from nearly the same direction so one shield can cover them
 *  - everything stays inside a forward-facing comfort arc
 */
import { SPAWN, PHYSICS } from '../config/gameConfig.js';

const DEG = Math.PI / 180;

export function ballisticVelocity(out, origin, target, T, g) {
  out[0] = (target[0] - origin[0]) / T;
  out[1] = (target[1] - origin[1] + 0.5 * g * T * T) / T;
  out[2] = (target[2] - origin[2]) / T;
  return out;
}

function makeRequest() {
  return { type: null, origin: [0, 0, 0], velocity: [0, 0, 0], target: [0, 0, 0], flightTime: 0, arrival: 0, zone: 'chest', lob: false, azimuth: 0 };
}

export class Spawner {
  constructor({ cfg = SPAWN, physics = PHYSICS, rng = Math.random } = {}) {
    this.cfg = cfg;
    this.physics = physics;
    this.rng = rng;
    this._reqs = [makeRequest(), makeRequest(), makeRequest()];
    this.out = [];
    this.reset();
  }

  reset(firstDelay = 2.5) {
    this.nextIn = firstDelay;
    this.lastArrival = -Infinity;
    this.out.length = 0;
    this.totalSpawned = 0;
  }

  _rand(a, b) { return a + (b - a) * this.rng(); }

  chooseType(types, diff, allowHeavy = true) {
    const n = Math.min(types.length, Math.max(1, diff.variety));
    let total = 0;
    for (let i = 0; i < n; i++) total += this._typeWeight(types[i], diff, allowHeavy);
    if (total <= 0) return types[0];
    let r = this.rng() * total;
    for (let i = 0; i < n; i++) {
      r -= this._typeWeight(types[i], diff, allowHeavy);
      if (r <= 0) return types[i];
    }
    return types[n - 1];
  }
  _typeWeight(t, diff, allowHeavy) {
    if (t.heavy) return allowHeavy ? t.weight * diff.heavy * 4 : 0;
    return t.weight;
  }

  _chooseZone(diff) {
    const zones = this.cfg.zones;
    const headScale = Math.min(1, diff.heightVar * 3);
    let total = 0;
    for (const z of zones) total += z.id === 'head' ? z.weight * headScale : z.weight;
    let r = this.rng() * total;
    for (const z of zones) {
      r -= z.id === 'head' ? z.weight * headScale : z.weight;
      if (r <= 0) return z.id;
    }
    return 'chest';
  }

  _target(out, ctx, zone, az, hv) {
    const a = ctx.anchor;
    const seated = !!ctx.seated;
    const rightX = Math.cos(az), rightZ = Math.sin(az); // player's right when facing the origin
    const side = ctx.shieldSide ?? -1;                  // -1: shield on the left
    let up = -0.4, lat = 0;
    const j = (s) => (this.rng() * 2 - 1) * s;
    switch (zone) {
      case 'head':       up = -0.05 + j(0.05); lat = j(0.1 * hv); break;
      case 'shieldSide': up = -0.35 + j(0.15 * hv); lat = side * (0.22 + 0.15 * hv); break;
      case 'weaponSide': up = -0.3 + j(0.15 * hv);  lat = -side * (0.22 + 0.15 * hv); break;
      default:           up = (seated ? -0.3 : -0.4) + j(0.12 * hv); lat = j(0.15 * hv);
    }
    if (seated) lat *= 0.7;
    out[0] = a[0] + rightX * lat;
    out[1] = Math.max(0.5, a[1] + up);
    out[2] = a[2] + rightZ * lat;
    return out;
  }

  _plan(req, type, az, T, ctx, diff, zone, lob) {
    const sp = ctx.spawn;
    let d = this._rand(sp.distance[0], sp.distance[1]);
    if (ctx.anchors && ctx.anchors.length) {
      // Snap to the nearest visible launch site (e.g. rival longships)
      let best = ctx.anchors[0], bestD = Infinity;
      for (const an of ctx.anchors) {
        const dd = Math.abs(an.az * DEG - az);
        if (dd < bestD) { bestD = dd; best = an; }
      }
      az = best.az * DEG + (this.rng() * 2 - 1) * 4 * DEG;
      d = best.distance + (this.rng() * 2 - 1) * 2;
    }
    d = Math.max(this.physics.minSpawnDistance, d);
    const a = ctx.anchor;
    req.type = type;
    req.zone = zone;
    req.lob = lob;
    req.azimuth = az;
    req.origin[0] = a[0] + Math.sin(az) * d;
    req.origin[2] = a[2] - Math.cos(az) * d;
    req.origin[1] = this._rand(sp.height[0], sp.height[1]);
    this._target(req.target, ctx, zone, az, diff.heightVar);
    req.flightTime = T;
    const g = this.physics.gravity * type.gravityScale;
    ballisticVelocity(req.velocity, req.origin, req.target, T, g);
    return req;
  }

  _flightTime(type, ctx, diff, lob) {
    const sp = ctx.spawn;
    const meanD = (sp.distance[0] + sp.distance[1]) * 0.5;
    const speed = type.speed * diff.speed * (ctx.speedMult || 1);
    let T = Math.max(meanD / speed, diff.warn);
    if (lob) T *= this.cfg.lobFlightMult;
    return Math.min(T, this.cfg.maxFlightTime);
  }

  /**
   * @param {number} dt
   * @param {number} time current game time
   * @param {object} diff output of getDifficulty()
   * @param {object} ctx {types, spawn, anchors?, anchor, seated, shieldSide, activeThreats, intervalMult, speedMult, arc, allLobbed}
   * @returns {Array} spawn requests for this frame (reused array – consume immediately)
   */
  update(dt, time, diff, ctx) {
    const out = this.out;
    out.length = 0;
    this.nextIn -= dt;
    if (this.nextIn > 0) return out;

    const free = diff.maxActive - (ctx.activeThreats || 0);
    if (free <= 0) { this.nextIn = 0.25; return out; }

    let count = 1;
    if (this.rng() < diff.pair) count++;
    if (count === 2 && this.rng() < diff.triple) count++;
    count = Math.min(count, free);

    const spread = Math.min(diff.spread, ctx.arc ?? this.cfg.comfortArc) * DEG;
    const baseAz = (this.rng() * 2 - 1) * spread;

    const type0 = this.chooseType(ctx.types, diff, true);
    const lobP = Math.min(0.9, diff.lob * 0.5 + (type0.lobChance || 0) * 0.5 + (ctx.allLobbed || 0));
    const lob0 = this.rng() < lobP;
    let T = this._flightTime(type0, ctx, diff, lob0);

    const required = this.lastArrival + diff.minGap;
    if (time + T < required) {
      const needed = required - time;
      if (needed <= this.cfg.maxFlightTime) T = needed;      // fly slower to keep spacing
      else { this.nextIn = needed - this.cfg.maxFlightTime + 0.05; return out; }
    }

    const zone = this._chooseZone(diff);
    const first = this._plan(this._reqs[0], type0, baseAz, T, ctx, diff, zone, lob0);
    first.arrival = time + T;
    out.push(first);
    let lastArr = first.arrival;

    for (let i = 1; i < count; i++) {
      // Group members: light objects, same general direction, slightly staggered.
      const type = this.chooseType(ctx.types, diff, false);
      const jitter = (this.rng() * 2 - 1) * this.cfg.groupAzimuthJitter * DEG;
      const az = Math.max(-spread, Math.min(spread, baseAz + jitter));
      const Ti = Math.min(this.cfg.maxFlightTime + 0.6, T + i * this._rand(...this.cfg.groupArrivalOffset));
      const r = this._plan(this._reqs[i], type, az, Ti, ctx, diff, zone, lob0);
      r.arrival = time + Ti;
      lastArr = Math.max(lastArr, r.arrival);
      out.push(r);
    }

    this.lastArrival = lastArr;
    this.totalSpawned += out.length;
    this.nextIn = this._rand(diff.intervalMin, diff.intervalMax) * (ctx.intervalMult || 1);
    return out;
  }
}
