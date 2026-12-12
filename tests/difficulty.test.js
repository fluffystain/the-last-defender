import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getDifficulty, stageIndexAt } from '../src/core/difficulty.js';
import { DIFFICULTY_STAGES } from '../src/config/gameConfig.js';

test('first 30 seconds are very easy: one slow projectile every 4–6 s', () => {
  for (let t = 0; t < 30; t += 1) {
    const d = getDifficulty(t);
    assert.equal(d.maxActive, 1);
    assert.equal(d.pair, 0);
    assert.ok(d.intervalMin >= 3.0 && d.intervalMax <= 6.0, `interval at ${t}s`);
    assert.ok(d.speed <= 0.65, `speed at ${t}s`);
    assert.ok(d.warn >= 2.3, `warning time at ${t}s`);
  }
  const d0 = getDifficulty(0);
  assert.deepEqual([d0.intervalMin, d0.intervalMax], [4, 6]);
});

test('difficulty rises smoothly with no sudden jumps (sampled every 0.5 s for 30 min)', () => {
  let prev = getDifficulty(0, {});
  for (let t = 0.5; t <= 1800; t += 0.5) {
    const d = getDifficulty(t, {});
    assert.ok(d.speed >= prev.speed - 1e-9, `speed never decreases (${t}s)`);
    assert.ok(d.intervalMin <= prev.intervalMin + 1e-9, `interval never grows (${t}s)`);
    assert.ok(Math.abs(d.speed - prev.speed) < 0.01, `speed step small at ${t}s`);
    assert.ok(Math.abs(d.intervalMin - prev.intervalMin) < 0.06, `interval step small at ${t}s`);
    assert.ok(d.maxActive - prev.maxActive <= 1, `max active rises by at most 1 (${t}s)`);
    prev = d;
  }
});

test('difficulty keeps increasing beyond ten minutes but within fair limits', () => {
  const d10 = getDifficulty(600), d20 = getDifficulty(1200), d60 = getDifficulty(3600);
  assert.ok(d20.speed > d10.speed);
  assert.ok(d20.intervalMin < d10.intervalMin);
  assert.ok(d60.speed <= 1.45 + 1e-9);
  assert.ok(d60.intervalMin >= 0.55 - 1e-9);
  assert.ok(d60.warn >= 1.0 - 1e-9);
  assert.ok(d60.maxActive <= 7);
  assert.match(d20.name, /^Endless/);
});

test('stage boundaries follow the progression table', () => {
  assert.equal(stageIndexAt(0), 0);
  assert.equal(stageIndexAt(29.9), 0);
  assert.equal(stageIndexAt(30), 1);
  assert.equal(stageIndexAt(120), 3);
  assert.equal(stageIndexAt(599), DIFFICULTY_STAGES.length - 2);
  assert.equal(stageIndexAt(600), DIFFICULTY_STAGES.length - 1);
  assert.equal(getDifficulty(130).maxActive, 2);   // pairs start ~2 minutes
  assert.ok(getDifficulty(450).maxActive >= 5);     // multiple simultaneous threats 7–8 min
});
