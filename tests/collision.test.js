import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  closestSegSeg, makeSegResult, segmentSphereT, segmentCapsuleT,
  sweptShieldTest, makeShieldResult, makeFrame, sweptWeaponTest, makeWeaponResult, segmentAABBT,
} from '../src/physics/collision.js';
import { resolveShieldImpact, makeShieldOutcome, resolveWeaponImpact, makeWeaponOutcome } from '../src/physics/resolve.js';
import { PHYSICS } from '../src/config/gameConfig.js';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const shield = { shape: 'round', halfW: 0.3, halfH: 0.4, thickness: 0.04 };
function frameAt(z, x = 0) { const f = makeFrame(); f.origin = [x, 1.3, z]; f.normal = [0, 0, -1]; f.right = [-1, 0, 0]; f.up = [0, 1, 0]; return f; }

test('closest points between crossing segments', () => {
  const r = closestSegSeg([-1, 0, 0], [1, 0, 0], [0, -1, 1], [0, 1, 1], makeSegResult());
  assert.ok(near(r.dist2, 1));
  assert.ok(near(r.s, 0.5) && near(r.t, 0.5));
});

test('segment-sphere earliest entry', () => {
  const t = segmentSphereT([0, 0, -2], [0, 0, 2], [0, 0, 0], 0.5);
  assert.ok(near(t, 0.375));
  assert.equal(segmentSphereT([1, 0, -2], [1, 0, 2], [0, 0, 0], 0.5), -1);
  assert.equal(segmentSphereT([0, 0, 2], [0, 0, 4], [0, 0, 0], 0.5), -1, 'moving away');
});

test('segment-capsule (torso) hit and miss', () => {
  assert.ok(segmentCapsuleT([0, 1, -1], [0, 1, 1], [0, 0.6, 0], [0, 1.4, 0], 0.17) >= 0);
  assert.equal(segmentCapsuleT([0.5, 1, -1], [0.5, 1, 1], [0, 0.6, 0], [0, 1.4, 0], 0.17), -1);
});

test('very fast projectile cannot tunnel through a static shield', () => {
  const f = frameAt(-0.4);
  // 120 m/s at 72 fps ≈ 1.67 m per frame, starting well in front, ending well behind
  const r = sweptShieldTest(f, f, [0, 1.3, -2.0], [0, 1.3, 0.2], shield, 0.05, 0.04, makeShieldResult());
  assert.ok(r, 'hit detected');
  assert.equal(r.side, 1);
  assert.ok(r.centeredness < 0.01);
  assert.ok(r.t > 0 && r.t < 1);
});

test('fast shield swipe intercepts a projectile it passes over during the frame', () => {
  const prev = frameAt(-0.5, -0.6); // shield to the left
  const cur = frameAt(-0.5, 0.6);   // shield moved 1.2 m to the right in one frame
  // Projectile moving slowly toward the player through x=0, crossing the shield plane
  const r = sweptShieldTest(prev, cur, [0, 1.3, -0.6], [0, 1.3, -0.4], shield, 0.05, 0.04, makeShieldResult());
  assert.ok(r, 'swept shield detected the projectile');
});

test('projectile passing beside the shield is not blocked; tolerance makes near-edge hits count', () => {
  const f = frameAt(-0.4);
  assert.equal(sweptShieldTest(f, f, [0.6, 1.3, -2], [0.6, 1.3, 0], shield, 0.05, 0.04, makeShieldResult()), null);
  const edge = sweptShieldTest(f, f, [0.36, 1.3, -2], [0.36, 1.3, 0], shield, 0.05, 0.04, makeShieldResult());
  assert.ok(edge, 'forgiving tolerance');
  assert.ok(edge.centeredness > 1, 'reported as an edge hit');
});

test('rect (riot) shield bounds', () => {
  const rs = { shape: 'rect', halfW: 0.31, halfH: 0.5, thickness: 0.02 };
  const f = frameAt(-0.4);
  assert.ok(sweptShieldTest(f, f, [0.3, 1.75, -2], [0.3, 1.75, 0], rs, 0.05, 0.0, makeShieldResult()), 'corner of a rectangle counts');
});

test('weapon sweep catches projectiles that a single end-of-frame check would miss', () => {
  // Blade sweeps from x=-0.5 to x=+0.5 in one frame (very fast swing) across the projectile path
  const r = sweptWeaponTest(
    [-0.5, 1.0, -0.5], [-0.5, 1.9, -0.5],
    [0.5, 1.0, -0.5], [0.5, 1.9, -0.5],
    [0, 1.5, -0.7], [0, 1.5, -0.45], 0.05, 0.035, 0.05, PHYSICS.substeps, makeWeaponResult());
  assert.ok(r, 'swept blade detected hit');
  assert.ok(r.bladeS > 0.4 && r.bladeS < 0.7);
  // Without the sweep (blade static at end pose) there is no contact
  const miss = sweptWeaponTest([0.5, 1.0, -0.5], [0.5, 1.9, -0.5], [0.5, 1.0, -0.5], [0.5, 1.9, -0.5],
    [0, 1.5, -0.7], [0, 1.5, -0.45], 0.05, 0.035, 0.05, 1, makeWeaponResult());
  assert.equal(miss, null);
});

test('segment vs box', () => {
  const out = {};
  const t = segmentAABBT([0, 0.5, -5], [0, 0.5, 5], [-1, 0, -1], [1, 1, 1], 0, out);
  assert.ok(near(t, 0.4));
  assert.equal(out.axis, 2);
  assert.equal(segmentAABBT([3, 0.5, -5], [3, 0.5, 5], [-1, 0, -1], [1, 1, 1], 0, out), -1);
});

const shieldCfg = PHYSICS.shield;
test('shield: centred square hit is perfect, edge hit is partial, heavy partial leaks damage', () => {
  const type = { restitution: 0.3, embeds: false, heavy: false };
  const base = { vel: [0, 0, 10], mass: 0.3, type, normal: [0, 0, -1], shieldVel: [0, 0, 0], cfg: shieldCfg, hapticRef: 8 };
  assert.equal(resolveShieldImpact({ ...base, centeredness: 0.1 }, makeShieldOutcome()).quality, 'perfect');
  assert.equal(resolveShieldImpact({ ...base, centeredness: 0.6 }, makeShieldOutcome()).quality, 'block');
  const partial = resolveShieldImpact({ ...base, centeredness: 0.95, type: { ...type, heavy: true } }, makeShieldOutcome());
  assert.equal(partial.quality, 'partial');
  assert.ok(partial.damageFraction > 0);
  const o = resolveShieldImpact({ ...base, centeredness: 0.1 }, makeShieldOutcome());
  assert.ok(o.newVel[2] < 0, 'bounces back away from the player');
});

test('shield: arrows embed, tomatoes splat, heavier objects produce stronger haptics', () => {
  const rnd = () => 0;
  const arrow = resolveShieldImpact({ vel: [0, 0, 20], mass: 0.06, type: { embeds: true }, normal: [0, 0, -1], shieldVel: [0, 0, 0], centeredness: 0.3, cfg: shieldCfg, hapticRef: 8, rand: rnd }, makeShieldOutcome());
  assert.equal(arrow.embed, true);
  const tomato = resolveShieldImpact({ vel: [0, 0, 12], mass: 0.15, type: { splat: true }, normal: [0, 0, -1], shieldVel: [0, 0, 0], centeredness: 0.3, cfg: shieldCfg, hapticRef: 8 }, makeShieldOutcome());
  assert.equal(tomato.destroy, true);
  const rock = resolveShieldImpact({ vel: [0, 0, 13], mass: 4, type: { heavy: true }, normal: [0, 0, -1], shieldVel: [0, 0, 0], centeredness: 0.3, cfg: shieldCfg, hapticRef: 8 }, makeShieldOutcome());
  assert.ok(rock.haptic > arrow.haptic);
});

const wcfg = PHYSICS.weapon;
const wbase = { vel: [0, 0, 15], mass: 0.06, type: {}, normal: [0, 0, -1], bladeS: 0.7, awayDir: [0, 0, -1], cfg: wcfg, hapticRef: 8 };
test('weapon: well-timed swing into the object is a parry; random waving is not', () => {
  assert.equal(resolveWeaponImpact({ ...wbase, weaponVel: [0, 0, -3] }, makeWeaponOutcome()).result, 'parry');
  // sideways swing: little velocity into the object → not a parry
  assert.notEqual(resolveWeaponImpact({ ...wbase, weaponVel: [3, 0, -1] }, makeWeaponOutcome()).result, 'parry');
  // excessive swing: deflects but flagged wild, no parry
  const wild = resolveWeaponImpact({ ...wbase, weaponVel: [0, 0, -9] }, makeWeaponOutcome());
  assert.equal(wild.result, 'deflect');
  assert.equal(wild.wild, true);
  // hitting with the hilt is not a parry
  assert.equal(resolveWeaponImpact({ ...wbase, bladeS: 0.1, weaponVel: [0, 0, -3] }, makeWeaponOutcome()).result, 'deflect');
});

test('weapon: still blade blocks light objects but heavy objects overpower a weak swing', () => {
  assert.equal(resolveWeaponImpact({ ...wbase, weaponVel: [0, 0, 0] }, makeWeaponOutcome()).result, 'block');
  const rock = { ...wbase, mass: 4, type: { heavy: true } };
  assert.equal(resolveWeaponImpact({ ...rock, weaponVel: [0, 0, -1.5] }, makeWeaponOutcome()).result, 'overpowered');
  assert.notEqual(resolveWeaponImpact({ ...rock, weaponVel: [0, 0, -4] }, makeWeaponOutcome()).result, 'overpowered');
});

test('weapon: deflected objects always leave away from the player', () => {
  const o = resolveWeaponImpact({ ...wbase, normal: [1, 0, 0], weaponVel: [2, 0, 0] }, makeWeaponOutcome());
  assert.ok(o.newVel[2] <= -wcfg.minAwaySpeed + 1e-9);
});
