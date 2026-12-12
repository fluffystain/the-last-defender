/**
 * Impact responses: decide what kind of defence happened and how the projectile
 * leaves the contact. Pure functions on plain arrays – unit tested in Node.
 */
import * as V from './vec.js';

const _rel = [0, 0, 0], _dir = [0, 0, 0];

/** Reflect `v` about unit normal `n` with restitution e, only if moving into the surface. */
export function reflectInto(out, v, n, e) {
  const vn = V.dot(v, n);
  if (vn < 0) V.addScaled(out, v, n, -(1 + e) * vn);
  else V.copy(out, v);
  return out;
}

export function makeShieldOutcome() {
  return { quality: 'block', newVel: [0, 0, 0], embed: false, destroy: false, damageFraction: 0, haptic: 0, facing: 0 };
}

/**
 * @param p {vel, mass, type, normal, shieldVel, centeredness, cfg, rand}
 *   normal – unit shield normal pointing towards the side the projectile came from
 */
export function resolveShieldImpact(p, out) {
  const { vel, mass, type, normal, shieldVel, centeredness, cfg } = p;
  const rand = p.rand || Math.random;
  const speed = V.length(vel);
  V.scale(_dir, vel, speed > 1e-9 ? 1 / speed : 0);
  const facing = -V.dot(_dir, normal);
  out.facing = facing;

  if (centeredness > cfg.edge || facing < cfg.glancingFacing) out.quality = 'partial';
  else if (centeredness <= cfg.perfectCentre && facing >= cfg.perfectFacing) out.quality = 'perfect';
  else out.quality = 'block';

  out.damageFraction = out.quality === 'partial' && type.heavy ? cfg.partialHeavyDamage : 0;

  // Bounce in the shield's moving frame, keep some tangential motion
  V.sub(_rel, vel, shieldVel);
  const vn = V.dot(_rel, normal);
  const e = type.restitution ?? 0.35;
  if (vn < 0) {
    V.addScaled(_rel, _rel, normal, -vn);           // remove normal component
    V.scale(_rel, _rel, cfg.tangentialKeep);        // friction
    V.addScaled(_rel, _rel, normal, -vn * e);       // bounce back out
  }
  V.add(out.newVel, _rel, shieldVel);
  const outSpeed = V.dot(out.newVel, normal);
  if (outSpeed < cfg.minOutSpeed) V.addScaled(out.newVel, out.newVel, normal, cfg.minOutSpeed - outSpeed);

  out.embed = !!type.embeds && p.embeddable !== false && out.quality !== 'partial' && facing > 0.45 && rand() < (type.embedChance ?? 0.85);
  out.destroy = !!type.splat;
  out.haptic = V.clamp((mass * speed) / p.hapticRef, 0.15, 1);
  return out;
}

export function makeWeaponOutcome() {
  return { result: 'deflect', newVel: [0, 0, 0], destroy: false, haptic: 0, wild: false, into: 0, alignment: 0 };
}

/**
 * @param p {vel, mass, type, normal, weaponVel, bladeS, awayDir, cfg}
 *   normal  – unit vector from blade contact towards projectile centre
 *   awayDir – unit vector pointing away from the player at the contact (optional)
 * result: 'parry' | 'deflect' | 'block' | 'overpowered'
 */
export function resolveWeaponImpact(p, out) {
  const { vel, mass, type, normal, weaponVel, bladeS, cfg } = p;
  const wSpeed = V.length(weaponVel);
  const into = V.dot(weaponVel, normal);
  const alignment = wSpeed > 1e-6 ? into / wSpeed : 0;
  const heavy = mass > cfg.maxDeflectMass || !!type.heavy;
  const wild = wSpeed > cfg.wildSwing;
  out.wild = wild; out.into = into; out.alignment = alignment;

  if (into < cfg.minSwing) {
    out.result = mass <= cfg.staticBlockMass && !heavy ? 'block' : 'overpowered';
  } else if (heavy && into < cfg.heavySwing) {
    out.result = 'overpowered';
  } else if (!wild && into >= cfg.idealSwing[0] && into <= cfg.idealSwing[1] &&
             alignment >= cfg.parryAlignment && bladeS >= cfg.sweetSpotMin) {
    out.result = 'parry';
  } else {
    out.result = 'deflect';
  }

  if (out.result === 'overpowered') {
    // The object pushes past the weapon: slightly slowed and nudged, still dangerous.
    V.scale(out.newVel, vel, 0.85);
    V.addScaled(out.newVel, out.newVel, normal, Math.max(0, into) * 0.3);
    out.destroy = false;
  } else {
    V.sub(_rel, vel, weaponVel);
    reflectInto(_rel, _rel, normal, cfg.restitution);
    const transfer = V.clamp(cfg.effectiveMass / (cfg.effectiveMass + mass), 0.2, 1);
    V.addScaled(out.newVel, _rel, weaponVel, transfer);
    if (p.awayDir) {
      const away = V.dot(out.newVel, p.awayDir);
      if (away < cfg.minAwaySpeed) V.addScaled(out.newVel, out.newVel, p.awayDir, cfg.minAwaySpeed - away);
    }
    out.destroy = !!type.breakOnWeapon && into >= cfg.breakSwing;
    if (type.splat && into >= cfg.minSwing) out.destroy = true;
  }
  const speed = V.length(vel);
  out.haptic = V.clamp((mass * (speed + Math.max(0, into))) / p.hapticRef, 0.12, 1);
  return out;
}
