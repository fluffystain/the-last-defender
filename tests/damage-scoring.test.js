import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DamageManager } from '../src/core/DamageManager.js';
import { ScoreManager } from '../src/core/ScoreManager.js';
import { HEALTH, SCORING } from '../src/config/gameConfig.js';

test('player starts with 100 health', () => {
  const d = new DamageManager();
  assert.equal(d.health, 100);
  assert.equal(d.dead, false);
});

test('damage cooldown stops a cluster of hits ending the game', () => {
  const d = new DamageManager();
  assert.equal(d.applyDamage(10, 1.0), 10);
  assert.equal(d.applyDamage(10, 1.2), 0);
  assert.equal(d.applyDamage(10, 1.5), 0);
  assert.equal(d.health, 90);
  assert.equal(d.applyDamage(10, 1.0 + HEALTH.damageCooldown + 0.01), 10);
  assert.equal(d.health, 80);
  assert.equal(d.hitsTaken, 4);
});

test('damage multiplier from difficulty preset is applied and health clamps at zero', () => {
  const d = new DamageManager();
  d.damageMult = 2;
  d.applyDamage(30, 0);
  assert.equal(d.health, 40);
  d.applyDamage(500, 10);
  assert.equal(d.health, 0);
  assert.equal(d.dead, true);
  assert.equal(d.applyDamage(5, 20), 0);
});

test('regeneration only after the delay and never above max', () => {
  const d = new DamageManager();
  d.applyDamage(20, 0);
  d.update(1, 1);
  assert.equal(d.health, 80);
  for (let t = HEALTH.regenDelay; t < 400; t += 1) d.update(1, t);
  assert.equal(d.health, 100);
});

test('combo multiplier rewards consecutive defences and resets on damage', () => {
  const s = new ScoreManager();
  for (let i = 0; i < SCORING.comboStep; i++) s.onShieldBlock('block');
  assert.equal(s.multiplier, 1 + SCORING.comboIncrement);
  assert.equal(s.score, SCORING.block * (SCORING.comboStep - 1) + SCORING.block * (1 + SCORING.comboIncrement));
  s.onDamage(5);
  assert.equal(s.combo, 0);
  assert.equal(s.multiplier, 1);
  assert.equal(s.longestCombo, SCORING.comboStep);
  for (let i = 0; i < 200; i++) s.onAvoid();
  assert.equal(s.multiplier, SCORING.maxMultiplier);
});

test('perfect blocks and parries score more than ordinary defences', () => {
  const a = new ScoreManager(); a.onShieldBlock('perfect');
  const b = new ScoreManager(); b.onShieldBlock('block');
  const c = new ScoreManager(); c.onWeaponDefence('parry');
  const d = new ScoreManager(); d.onWeaponDefence('deflect');
  assert.ok(a.score > b.score);
  assert.ok(c.score > d.score);
  assert.equal(a.stats.perfectBlocks, 1);
  assert.equal(c.stats.parries, 1);
});

test('restraint mode: wild swings earn nothing, shield blocks earn a bonus, composure bonus over time', () => {
  const s = new ScoreManager();
  s.restraintMode = true;
  s.onWeaponDefence('deflect', { wild: true });
  assert.equal(s.score, 0);
  s.onShieldBlock('block');
  assert.equal(s.score, Math.round(SCORING.block * SCORING.restraint.shieldBonusMult));
  const before = s.score;
  let bonus = 0;
  for (let i = 0; i < SCORING.restraint.composureInterval * 10 + 5; i++) bonus += s.update(0.1);
  assert.equal(bonus, SCORING.restraint.composureBonus);
  assert.ok(s.score > before);
});

test('survival points, milestones, achievements and success rate', () => {
  const s = new ScoreManager();
  for (let i = 0; i < 488; i++) s.update(0.125);
  assert.equal(s.score, 61 * SCORING.survivalPerSecond);
  assert.deepEqual(s.checkAchievements().map((a) => a.id), ['survive_1']);
  assert.deepEqual(s.checkAchievements(), []);
  assert.equal(s.onStage(2, 'Easy–Moderate'), true);
  assert.equal(s.onStage(2, 'Easy–Moderate'), false);
  s.onShieldBlock('block'); s.onShieldBlock('block'); s.onAvoid(); s.onDamage(5);
  assert.equal(s.successRate, 0.75);
  const sum = s.summary();
  assert.equal(sum.blocked, 2);
  assert.equal(sum.avoided, 1);
  assert.equal(sum.hitsTaken, 1);
});
