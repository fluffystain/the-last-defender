/**
 * Controller vibration. Only the controller holding the struck equipment
 * vibrates. Uses GamepadHapticActuator.pulse (Quest Browser) with a fallback to
 * vibrationActuator.playEffect, and silently does nothing when unsupported.
 */
export const PATTERNS = {
  light:   [[0.35, 25]],
  medium:  [[0.6, 40]],
  heavy:   [[1.0, 70], [0, 30], [0.7, 60]],
  perfect: [[0.8, 20], [0, 40], [0.8, 20]],
  parry:   [[0.9, 30], [0, 25], [0.5, 25]],
  damage:  [[0.5, 90]],
  ui:      [[0.25, 15]],
};

export class Haptics {
  constructor(controllers) {
    this.controllers = controllers;
    this.intensity = 0.8;
    this.supported = null; // unknown until first attempt
  }

  _pulse(source, strength, ms) {
    const gp = source && source.gamepad;
    if (!gp) return false;
    try {
      const act = gp.hapticActuators && gp.hapticActuators[0];
      if (act && typeof act.pulse === 'function') { act.pulse(strength, ms); return true; }
      if (gp.vibrationActuator && typeof gp.vibrationActuator.playEffect === 'function') {
        gp.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength });
        return true;
      }
    } catch { /* unsupported */ }
    return false;
  }

  /**
   * @param {'left'|'right'|'both'} hand
   * @param {string} pattern key of PATTERNS
   * @param {number} scale 0..1 strength multiplier (e.g. impact momentum)
   */
  play(hand, pattern = 'medium', scale = 1) {
    if (this.intensity <= 0) return;
    const steps = PATTERNS[pattern] || PATTERNS.medium;
    const hands = hand === 'both' ? ['left', 'right'] : [hand];
    for (const h of hands) {
      const src = this.controllers.getInputSource(h);
      if (!src) continue;
      let delay = 0;
      for (const [s, ms] of steps) {
        const strength = Math.min(1, s * scale * this.intensity);
        if (strength > 0) {
          if (delay === 0) this.supported = this._pulse(src, strength, ms) || this.supported;
          else setTimeout(() => this._pulse(src, strength, ms), delay);
        }
        delay += ms;
      }
    }
  }
}
