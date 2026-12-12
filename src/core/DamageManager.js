import { HEALTH } from '../config/gameConfig.js';

/** Player health with hit cooldown and gentle regeneration. */
export class DamageManager {
  constructor(cfg = HEALTH) {
    this.cfg = cfg;
    this.damageMult = 1;
    this.reset();
  }
  reset() {
    this.health = this.cfg.max;
    this.lastHitTime = -Infinity;
    this.totalDamage = 0;
    this.hitsTaken = 0;
    this.hitsAbsorbedByCooldown = 0;
  }
  get dead() { return this.health <= 0; }
  get fraction() { return this.health / this.cfg.max; }

  /**
   * @returns {number} health actually removed (0 while in cooldown)
   */
  applyDamage(amount, now) {
    if (this.dead || amount <= 0) return 0;
    this.hitsTaken++;
    if (now - this.lastHitTime < this.cfg.damageCooldown) {
      this.hitsAbsorbedByCooldown++;
      return 0;
    }
    const dmg = Math.min(this.health, amount * this.damageMult);
    this.health -= dmg;
    if (this.health < 1e-6) this.health = 0;
    this.totalDamage += dmg;
    this.lastHitTime = now;
    return dmg;
  }

  update(dt, now) {
    if (this.dead) return;
    if (now - this.lastHitTime >= this.cfg.regenDelay && this.health < this.cfg.max) {
      this.health = Math.min(this.cfg.max, this.health + this.cfg.regenPerSecond * dt);
    }
  }
}
