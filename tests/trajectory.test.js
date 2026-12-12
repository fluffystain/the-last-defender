import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ballisticVelocity } from '../src/projectiles/Spawner.js';

/** Mirrors ProjectileManager._integrate for incoming projectiles. */
function fly(origin, vel, g, T, fps) {
  const p = [...origin], v = [...vel];
  const steps = Math.round(T * fps);
  const dt = T / steps; // whole number of frames spanning the flight
  for (let i = 0; i < steps; i++) {
    const vy0 = v[1];
    v[1] = vy0 - g * dt;
    p[0] += v[0] * dt; p[1] += (vy0 + v[1]) * 0.5 * dt; p[2] += v[2] * dt;
  }
  return p;
}

test('incoming projectiles land on their aim point at 72 and 90 Hz (frame-rate independent)', () => {
  const origin = [5, -8.5, -28], target = [0.1, 1.25, 0];
  for (const T of [1.2, 2.6, 4.2]) {
    const v = ballisticVelocity([0, 0, 0], origin, target, T, 9.81);
    for (const fps of [72, 90, 120]) {
      const end = fly(origin, v, 9.81, T, fps);
      const err = Math.hypot(end[0] - target[0], end[1] - target[1], end[2] - target[2]);
      assert.ok(err < 0.02, `T=${T}s @${fps}Hz error ${err.toFixed(3)} m`);
    }
  }
});
