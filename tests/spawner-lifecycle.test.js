import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Spawner, ballisticVelocity } from '../src/projectiles/Spawner.js';
import { getDifficulty } from '../src/core/difficulty.js';
import { LEVELS, LEVEL_ORDER } from '../src/config/levels.js';
import { PHYSICS, SPAWN } from '../src/config/gameConfig.js';
import { createLifecycle, activate, canDamage, markDamaged, markDefended, markMissed, release, STATE } from '../src/projectiles/lifecycle.js';
import { Pool } from '../src/core/Pool.js';

function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function simulate(levelId, seconds, seed, opts = {}) {
  const level = LEVELS[levelId];
  const sp = new Spawner({ rng: seeded(seed) });
  const diff = {};
  const spawns = [];
  const active = []; // arrival times of threats in flight
  const dt = 1 / 72;
  for (let t = 0; t < seconds; t += dt) {
    for (let i = active.length - 1; i >= 0; i--) if (active[i] <= t) active.splice(i, 1);
    getDifficulty(t, diff);
    const reqs = sp.update(dt, t, diff, {
      types: level.projectiles, spawn: level.spawn, anchor: [0, 1.65, 0], seated: false, shieldSide: -1,
      activeThreats: active.length, intervalMult: 1, speedMult: 1, arc: SPAWN.comfortArc, allLobbed: level.allLobbed || 0,
      ...opts,
    });
    const group = [];
    for (const r of reqs) {
      active.push(r.arrival);
      group.push({ t, maxActive: diff.maxActive, warn: diff.warn, minGap: diff.minGap, arrival: r.arrival, flight: r.flightTime,
        origin: [...r.origin], target: [...r.target], vel: [...r.velocity], type: r.type, az: r.azimuth, activeAfter: active.length });
    }
    if (group.length) spawns.push(group);
  }
  return spawns;
}

for (const levelId of LEVEL_ORDER) {
  test(`${levelId}: 15 minutes of spawns obey fairness rules`, () => {
    for (const seed of [1, 2, 3]) {
      const groups = simulate(levelId, 900, seed);
      assert.ok(groups.length > 150, `enough action (${groups.length} groups)`);
      let lastArrival = -Infinity;
      for (const g of groups) {
        const first = g[0];
        assert.ok(first.arrival - lastArrival >= first.minGap - 1e-6, `separate threats spaced ≥ minGap at ${first.t.toFixed(1)}s`);
        for (const s of g) {
          const horiz = Math.hypot(s.origin[0], s.origin[2]);
          assert.ok(horiz >= PHYSICS.minSpawnDistance - 1e-6, 'never spawns beside the player');
          assert.ok(s.flight >= s.warn - 1e-6, 'always enough warning time');
          assert.ok(Math.abs(s.az) <= (SPAWN.comfortArc + 5) * Math.PI / 180, 'within forward comfort arc');
          assert.ok(s.target[1] >= 0.5 && s.target[1] <= 1.75, 'targets reachable heights');
          assert.ok(s.activeAfter <= s.maxActive, 'never exceeds simultaneous threat cap');
        }
        if (g.length > 1) {
          const spreadAz = Math.max(...g.map((s) => s.az)) - Math.min(...g.map((s) => s.az));
          assert.ok(spreadAz <= 2 * SPAWN.groupAzimuthJitter * Math.PI / 180 + 0.15, 'group comes from a similar direction');
          assert.ok(g.slice(1).every((s) => !s.type.heavy), 'extra group members are never heavy');
        }
        lastArrival = Math.max(...g.map((s) => s.arrival));
      }
    }
  });
}

test('first 30 seconds: single, slow, light projectiles every 4–6 s', () => {
  const groups = simulate('castle', 30, 7);
  assert.ok(groups.length >= 3 && groups.length <= 8, `count ${groups.length}`);
  for (const g of groups) {
    assert.equal(g.length, 1);
    assert.ok(!g[0].type.heavy);
    assert.ok(g[0].flight >= 2.3 - 1e-6);
  }
  for (let i = 1; i < groups.length; i++) {
    const gap = groups[i][0].t - groups[i - 1][0].t;
    if (groups[i - 1][0].t > 20) continue; // intervals blend toward the 3–5 s stage near 30 s
    assert.ok(gap >= (groups[i - 1][0].t < 8 ? 3.9 : 3.0) && gap <= 6.1, `gap ${gap}`);
  }
});

test('ballistic launch velocity lands exactly on target', () => {
  const o = [3, -8, -25], tgt = [0, 1.3, 0], T = 2.2, g = 9.81, v = [0, 0, 0];
  ballisticVelocity(v, o, tgt, T, g);
  const p = [o[0] + v[0] * T, o[1] + v[1] * T - 0.5 * g * T * T, o[2] + v[2] * T];
  p.forEach((x, i) => assert.ok(Math.abs(x - tgt[i]) < 1e-9));
});

test('seated mode keeps targets lower and closer to centre', () => {
  const groups = simulate('riot', 300, 4, { anchor: [0, 1.2, 0], seated: true });
  for (const g of groups) for (const s of g) assert.ok(s.target[1] <= 1.25 && Math.abs(s.target[0]) < 0.45);
});

test('lifecycle: a projectile can damage the player only once', () => {
  const l = activate(createLifecycle());
  assert.equal(canDamage(l), true);
  assert.equal(markDamaged(l), true);
  assert.equal(markDamaged(l), false);
  assert.equal(canDamage(l), false);
  assert.equal(l.state, STATE.SPENT);
});

test('lifecycle: blocked projectiles cannot later damage or be scored again', () => {
  const l = activate(createLifecycle());
  assert.equal(markDefended(l, STATE.DEFLECTED), true);
  assert.equal(markDefended(l, STATE.EMBEDDED), false);
  assert.equal(markDamaged(l), false);
  assert.equal(markMissed(l), false);
  release(l);
  assert.equal(l.state, STATE.IDLE);
  activate(l);
  assert.equal(canDamage(l), true, 'recycled projectile is fresh');
});

test('pool recycles objects without growing during a long session', () => {
  let created = 0;
  const pool = new Pool(() => ({ id: created++ }), 6);
  const live = [];
  for (let frame = 0; frame < 100000; frame++) {
    if (frame % 3 === 0 && live.length < 6) live.push(pool.acquire());
    if (frame % 5 === 0 && live.length) pool.release(live.shift());
  }
  assert.equal(created, 6);
  assert.ok(pool.activeCount <= 6);
});
