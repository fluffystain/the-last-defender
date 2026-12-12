/**
 * Projectile lifecycle state machine. Guarantees each projectile can damage the
 * player at most once and is only scored once.
 *
 *   idle ──activate──▶ incoming ──▶ blocked/deflected/embedded/destroyed/spent/missed
 *                         │                         │
 *                         └────────── release ◀─────┘ (back to idle in the pool)
 */
export const STATE = Object.freeze({
  IDLE: 'idle',
  INCOMING: 'incoming',
  DEFLECTED: 'deflected',   // bounced off equipment, flying away
  MISSED: 'missed',         // passed the player without contact
  EMBEDDED: 'embedded',     // stuck in shield or scenery
  RESTING: 'resting',       // lying on the ground
  SPENT: 'spent',           // hit the player, fading out
  DESTROYED: 'destroyed',   // burst into particles
});

export function createLifecycle() {
  return { state: STATE.IDLE, damaged: false, resolved: false, age: 0, timer: 0, closest: Infinity, closestHeadY: 0 };
}

export function activate(l) {
  l.state = STATE.INCOMING; l.damaged = false; l.resolved = false;
  l.age = 0; l.timer = 0; l.closest = Infinity; l.closestHeadY = 0;
  return l;
}

export const isThreat = (l) => l.state === STATE.INCOMING && !l.resolved;
export const canDamage = (l) => l.state === STATE.INCOMING && !l.damaged && !l.resolved;

/** Player hit: returns true only the first time. */
export function markDamaged(l) {
  if (!canDamage(l)) return false;
  l.damaged = true; l.resolved = true; l.state = STATE.SPENT; l.timer = 0;
  return true;
}

/** Defensive outcome (block/deflect/embed/destroy): returns true only once. */
export function markDefended(l, newState) {
  if (!isThreat(l)) return false;
  l.resolved = true; l.state = newState; l.timer = 0;
  return true;
}

/** Projectile flew past the player: resolved without damage. */
export function markMissed(l) {
  if (!isThreat(l)) return false;
  l.resolved = true; l.state = STATE.MISSED; l.timer = 0;
  return true;
}

export function release(l) { l.state = STATE.IDLE; l.timer = 0; return l; }
export const isActive = (l) => l.state !== STATE.IDLE;
