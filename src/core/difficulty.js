/**
 * Difficulty progression: smooth interpolation between keyframes in
 * config/gameConfig.js, then a slow capped ramp for endless play.
 */
import { DIFFICULTY_STAGES, ENDLESS } from '../config/gameConfig.js';

const lerp = (a, b, t) => a + (b - a) * t;
const NUM_KEYS = ['speed', 'pair', 'triple', 'heavy', 'spread', 'heightVar', 'lob', 'minGap', 'warn'];

export function stageIndexAt(t, stages = DIFFICULTY_STAGES) {
  let idx = 0;
  for (let i = 0; i < stages.length; i++) if (t >= stages[i].t) idx = i;
  return idx;
}

/**
 * @param {number} t elapsed survival seconds
 * @param {object} [out] reused result object
 * @returns {object} interpolated parameters plus `stageIndex`, `name`, `level`
 */
export function getDifficulty(t, out = {}, stages = DIFFICULTY_STAGES, endless = ENDLESS) {
  t = Math.max(0, t);
  const idx = stageIndexAt(t, stages);
  const a = stages[idx];
  const b = stages[Math.min(idx + 1, stages.length - 1)];
  const span = b.t - a.t;
  const f = span > 0 ? Math.min(1, (t - a.t) / span) : 0;

  for (const k of NUM_KEYS) out[k] = lerp(a[k], b[k], f);
  out.intervalMin = lerp(a.interval[0], b.interval[0], f);
  out.intervalMax = lerp(a.interval[1], b.interval[1], f);
  // Integer quantities step at keyframes (never interpolate upward early)
  out.maxActive = a.maxActive;
  out.variety = a.variety;
  out.stageIndex = idx;
  out.name = a.name;
  out.level = idx + 1;

  const last = stages[stages.length - 1];
  if (t > last.t) {
    const mins = (t - last.t) / 60;
    const L = endless.limits, R = endless.perMinute;
    const shrink = (v) => Math.max(L.intervalMin, v + R.interval * mins);
    out.intervalMin = shrink(last.interval[0]);
    out.intervalMax = Math.max(out.intervalMin + 0.3, last.interval[1] + R.interval * mins);
    out.speed = Math.min(L.speed, last.speed + R.speed * mins);
    out.minGap = Math.max(L.minGap, last.minGap + R.minGap * mins);
    out.warn = Math.max(L.warn, last.warn + R.warn * mins);
    out.maxActive = Math.min(L.maxActive, last.maxActive + Math.floor(mins / endless.extraActiveEveryMinutes));
    const endlessLevel = Math.floor((t - last.t) / endless.levelEverySeconds) + 1;
    out.name = `Endless ${endlessLevel}`;
    out.level = stages.length + endlessLevel - 1;
  }
  return out;
}
