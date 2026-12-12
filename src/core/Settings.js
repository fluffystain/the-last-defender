/** Player settings: defaults, validation and option lists used by the menus. */

export const DEFAULT_SETTINGS = Object.freeze({
  handedness: 'right',       // dominant hand holds the weapon
  mode: 'standing',          // 'standing' | 'seated'
  eyeHeight: 1.65,           // calibrated eye height in metres
  shieldSize: 'medium',
  difficulty: 'normal',
  projectileSpeed: 'normal',
  musicVolume: 0.5,
  sfxVolume: 0.8,
  vibration: 0.8,
  reducedParticles: false,
  reducedIntensity: false,
  highContrast: false,
  restReminders: true,
  debug: false,
  tutorialDone: false,
  setupDone: false,
  lastLevel: 'castle',
});

export const OPTIONS = {
  handedness: ['right', 'left'],
  mode: ['standing', 'seated'],
  shieldSize: ['small', 'medium', 'large'],
  difficulty: ['easy', 'normal', 'hard'],
  projectileSpeed: ['slow', 'normal', 'fast'],
  lastLevel: ['castle', 'riot', 'viking'],
};

const clamp01 = (v) => Math.min(1, Math.max(0, v));

export function sanitizeSettings(input) {
  const s = { ...DEFAULT_SETTINGS };
  if (!input || typeof input !== 'object') return s;
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (!(key in input)) continue;
    const def = DEFAULT_SETTINGS[key];
    const v = input[key];
    if (OPTIONS[key]) { if (OPTIONS[key].includes(v)) s[key] = v; }
    else if (typeof def === 'boolean') { if (typeof v === 'boolean') s[key] = v; }
    else if (key === 'eyeHeight') { if (Number.isFinite(v)) s[key] = Math.min(2.2, Math.max(0.9, v)); }
    else if (typeof def === 'number') { if (Number.isFinite(v)) s[key] = clamp01(v); }
  }
  return s;
}

/** Cycle an option value (used by the < > buttons in VR menus). */
export function cycleOption(key, value, dir) {
  const list = OPTIONS[key];
  if (!list) return value;
  const i = list.indexOf(value);
  return list[(i + dir + list.length) % list.length];
}

/** Weapon goes to the dominant hand, shield to the other. */
export function handRoles(handedness) {
  const weapon = handedness === 'left' ? 'left' : 'right';
  return { weapon, shield: weapon === 'left' ? 'right' : 'left' };
}

/**
 * Map XR input sources (by index) to roles. Uses the reported handedness when
 * available, otherwise falls back to index order (0 = left, 1 = right).
 * @param {Array<string|null>} handednessByIndex e.g. ['left','right'] or ['none', null]
 * @returns {{weapon:number, shield:number}} controller indices (-1 when missing)
 */
export function assignControllerIndices(handednessByIndex, dominant) {
  const roles = handRoles(dominant);
  const find = (hand) => handednessByIndex.findIndex((h) => h === hand);
  let left = find('left'), right = find('right');
  if (left === -1 && right === -1) {
    left = handednessByIndex.length > 0 && handednessByIndex[0] != null ? 0 : -1;
    right = handednessByIndex.length > 1 && handednessByIndex[1] != null ? 1 : -1;
  } else if (left === -1) {
    left = handednessByIndex.findIndex((h, i) => h != null && i !== right);
  } else if (right === -1) {
    right = handednessByIndex.findIndex((h, i) => h != null && i !== left);
  }
  const byHand = { left, right };
  return { weapon: byHand[roles.weapon], shield: byHand[roles.shield] };
}
