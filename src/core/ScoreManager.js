import { SCORING, ACHIEVEMENTS } from '../config/gameConfig.js';

/** Score, combo multiplier and end-of-game statistics. */
export class ScoreManager {
  constructor(cfg = SCORING, achievements = ACHIEVEMENTS) {
    this.cfg = cfg;
    this.achievements = achievements;
    this.restraintMode = false;
    this.reset();
  }

  reset() {
    this.score = 0;
    this.combo = 0;
    this.longestCombo = 0;
    this.survivalAccumulator = 0;
    this.time = 0;
    this.stats = {
      blocked: 0, perfectBlocks: 0, partialBlocks: 0,
      deflected: 0, parries: 0, avoided: 0, destroyed: 0,
      hitsTaken: 0, damageTaken: 0, highestStage: 0, highestStageName: '',
      wildSwings: 0, composureBonuses: 0,
    };
    this.reachedAchievements = new Set();
    this.lastWildSwing = 0;
    this.lastComposureAward = 0;
  }

  get multiplier() {
    const steps = Math.floor(this.combo / this.cfg.comboStep);
    return Math.min(this.cfg.maxMultiplier, 1 + steps * this.cfg.comboIncrement);
  }

  _award(base) {
    const pts = Math.round(base * this.multiplier);
    this.score += pts;
    return pts;
  }
  _success() {
    this.combo++;
    if (this.combo > this.longestCombo) this.longestCombo = this.combo;
  }

  /** quality: 'perfect' | 'block' | 'partial' */
  onShieldBlock(quality) {
    let base = quality === 'perfect' ? this.cfg.perfectBlock : quality === 'partial' ? this.cfg.partialBlock : this.cfg.block;
    if (this.restraintMode) base *= this.cfg.restraint.shieldBonusMult;
    this.stats.blocked++;
    if (quality === 'perfect') this.stats.perfectBlocks++;
    if (quality === 'partial') this.stats.partialBlocks++;
    this._success();
    return this._award(base);
  }

  /** result: 'parry' | 'deflect' | 'block'; wild swings earn no points in restraint mode */
  onWeaponDefence(result, { wild = false, destroyed = false } = {}) {
    let base = result === 'parry' ? this.cfg.parry : result === 'block' ? this.cfg.weaponBlock : this.cfg.deflect;
    if (destroyed) base += this.cfg.destroyBonus;
    if (this.restraintMode) {
      base *= this.cfg.restraint.weaponMult;
      if (wild) base = 0;
    }
    this.stats.deflected++;
    if (result === 'parry') this.stats.parries++;
    if (destroyed) this.stats.destroyed++;
    this._success();
    return this._award(base);
  }

  onAvoid() {
    this.stats.avoided++;
    this._success();
    return this._award(this.cfg.avoid);
  }

  onDamage(amount) {
    this.stats.hitsTaken++;
    this.stats.damageTaken += amount;
    this.combo = 0;
  }

  onWildSwing(time) {
    this.stats.wildSwings++;
    this.lastWildSwing = time;
    this.lastComposureAward = time;
  }

  onStage(stageIndex, name) {
    if (stageIndex > this.stats.highestStage) {
      this.stats.highestStage = stageIndex;
      this.stats.highestStageName = name;
      this.score += this.cfg.milestoneBonus;
      return true;
    }
    if (!this.stats.highestStageName) this.stats.highestStageName = name;
    return false;
  }

  /** Advances survival time; returns composure bonus awarded this tick (restraint mode). */
  update(dt) {
    this.time += dt;
    this.survivalAccumulator += dt;
    while (this.survivalAccumulator >= 1) {
      this.survivalAccumulator -= 1;
      this.score += this.cfg.survivalPerSecond;
    }
    if (this.restraintMode && this.time - this.lastComposureAward >= this.cfg.restraint.composureInterval) {
      this.lastComposureAward = this.time;
      this.score += this.cfg.restraint.composureBonus;
      this.stats.composureBonuses++;
      return this.cfg.restraint.composureBonus;
    }
    return 0;
  }

  /** Returns achievements newly reached at the current survival time. */
  checkAchievements(out = []) {
    out.length = 0;
    for (const a of this.achievements) {
      if (this.time >= a.seconds && !this.reachedAchievements.has(a.id)) {
        this.reachedAchievements.add(a.id);
        out.push(a);
      }
    }
    return out;
  }

  get successRate() {
    const s = this.stats;
    const good = s.blocked + s.deflected + s.avoided;
    const total = good + s.hitsTaken;
    return total === 0 ? 1 : good / total;
  }

  summary() {
    return {
      time: this.time,
      score: this.score,
      longestCombo: this.longestCombo,
      successRate: this.successRate,
      ...this.stats,
    };
  }
}
