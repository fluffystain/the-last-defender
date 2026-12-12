/**
 * The Last Defender – central gameplay configuration.
 *
 * Every tunable gameplay number lives here (or in levels.js for per-projectile
 * values) so the game can be rebalanced without touching system code.
 */

/**
 * Difficulty keyframes. Values are linearly interpolated between keyframes.
 *  t          – elapsed survival time in seconds when this keyframe applies
 *  interval   – [min, max] seconds between spawn groups
 *  speed      – projectile speed multiplier
 *  pair       – chance that a spawn group contains a second projectile
 *  triple     – chance of a third projectile in the group
 *  maxActive  – maximum simultaneous incoming threats
 *  heavy      – weighting for heavy projectile types (0 = none)
 *  variety    – how many projectile types (in level order) are unlocked
 *  spread     – half-angle (degrees) of the incoming arc around "forward"
 *  heightVar  – 0..1 vertical/lateral target variation
 *  lob        – chance of a high-arc (lobbed) trajectory
 *  minGap     – minimum seconds between arrivals of separate threats
 *  warn       – minimum flight time (seconds) = reaction/warning time
 */
export const DIFFICULTY_STAGES = [
  { t: 0,   name: 'Very Easy',        interval: [4.0, 6.0],  speed: 0.55, pair: 0.0,  triple: 0.0,  maxActive: 1, heavy: 0.0,  variety: 2,  spread: 10, heightVar: 0.10, lob: 0.10, minGap: 3.0,  warn: 2.6 },
  { t: 30,  name: 'Easy',             interval: [3.0, 5.0],  speed: 0.64, pair: 0.0,  triple: 0.0,  maxActive: 1, heavy: 0.0,  variety: 3,  spread: 16, heightVar: 0.15, lob: 0.15, minGap: 2.4,  warn: 2.3 },
  { t: 60,  name: 'Easy–Moderate',    interval: [2.5, 4.0],  speed: 0.72, pair: 0.0,  triple: 0.0,  maxActive: 2, heavy: 0.08, variety: 4,  spread: 24, heightVar: 0.22, lob: 0.25, minGap: 1.8,  warn: 2.1 },
  { t: 120, name: 'Moderate',         interval: [2.1, 3.4],  speed: 0.80, pair: 0.15, triple: 0.0,  maxActive: 2, heavy: 0.14, variety: 5,  spread: 30, heightVar: 0.28, lob: 0.30, minGap: 1.5,  warn: 1.9 },
  { t: 180, name: 'Moderate',         interval: [1.85, 3.0], speed: 0.86, pair: 0.20, triple: 0.0,  maxActive: 3, heavy: 0.20, variety: 6,  spread: 40, heightVar: 0.38, lob: 0.35, minGap: 1.3,  warn: 1.75 },
  { t: 240, name: 'Challenging',      interval: [1.6, 2.6],  speed: 0.92, pair: 0.25, triple: 0.0,  maxActive: 3, heavy: 0.28, variety: 7,  spread: 45, heightVar: 0.45, lob: 0.35, minGap: 1.1,  warn: 1.6 },
  { t: 300, name: 'Challenging',      interval: [1.4, 2.3],  speed: 0.98, pair: 0.30, triple: 0.05, maxActive: 4, heavy: 0.32, variety: 8,  spread: 50, heightVar: 0.50, lob: 0.40, minGap: 1.0,  warn: 1.5 },
  { t: 360, name: 'Hard',             interval: [1.25, 2.05], speed: 1.04, pair: 0.30, triple: 0.08, maxActive: 4, heavy: 0.35, variety: 9,  spread: 55, heightVar: 0.55, lob: 0.40, minGap: 0.9,  warn: 1.4 },
  { t: 420, name: 'Very Hard',        interval: [1.1, 1.85], speed: 1.10, pair: 0.35, triple: 0.12, maxActive: 5, heavy: 0.38, variety: 10, spread: 60, heightVar: 0.60, lob: 0.40, minGap: 0.8,  warn: 1.3 },
  { t: 480, name: 'Expert',           interval: [1.0, 1.65], speed: 1.16, pair: 0.38, triple: 0.15, maxActive: 5, heavy: 0.40, variety: 10, spread: 62, heightVar: 0.62, lob: 0.42, minGap: 0.72, warn: 1.25 },
  { t: 540, name: 'Extreme',          interval: [0.9, 1.5],  speed: 1.22, pair: 0.40, triple: 0.18, maxActive: 6, heavy: 0.42, variety: 10, spread: 65, heightVar: 0.65, lob: 0.42, minGap: 0.65, warn: 1.2 },
  { t: 600, name: 'Endless',          interval: [0.85, 1.4], speed: 1.26, pair: 0.40, triple: 0.20, maxActive: 6, heavy: 0.45, variety: 10, spread: 68, heightVar: 0.68, lob: 0.45, minGap: 0.6,  warn: 1.15 },
];

/** Beyond the last keyframe, difficulty keeps rising slowly up to these hard limits. */
export const ENDLESS = {
  perMinute: { interval: -0.03, speed: 0.012, minGap: -0.01, warn: -0.01 },
  limits: { intervalMin: 0.55, speed: 1.45, maxActive: 7, minGap: 0.45, warn: 1.0 },
  extraActiveEveryMinutes: 4,
  levelEverySeconds: 120,
};

/** Starting difficulty presets (chosen in setup / settings). */
export const DIFFICULTY_PRESETS = {
  easy:   { label: 'Easy',   intervalMult: 1.25, speedMult: 0.88, damageMult: 0.6 },
  normal: { label: 'Normal', intervalMult: 1.0,  speedMult: 1.0,  damageMult: 1.0 },
  hard:   { label: 'Hard',   intervalMult: 0.85, speedMult: 1.08, damageMult: 1.3 },
};

/** Comfort setting – projectile speed. */
export const PROJECTILE_SPEED_PRESETS = {
  slow:   { label: 'Slow',   mult: 0.8 },
  normal: { label: 'Normal', mult: 1.0 },
  fast:   { label: 'Fast',   mult: 1.15 },
};

export const SHIELD_SIZES = {
  small:  { label: 'Small',  scale: 0.85 },
  medium: { label: 'Medium', scale: 1.0 },
  large:  { label: 'Large',  scale: 1.2 },
};

export const HEALTH = {
  max: 100,
  damageCooldown: 0.75,   // seconds of invulnerability after taking damage
  regenDelay: 6,          // seconds without damage before regeneration starts
  regenPerSecond: 0.4,    // gentle regeneration (keeps 10 minutes achievable)
};

export const SCORING = {
  block: 100,
  perfectBlock: 250,
  partialBlock: 40,
  deflect: 150,
  parry: 300,
  weaponBlock: 60,         // static blade stopping a light object
  avoid: 75,
  destroyBonus: 50,
  survivalPerSecond: 10,
  milestoneBonus: 1000,
  comboStep: 5,            // every N consecutive defences…
  comboIncrement: 0.5,     // …adds this to the multiplier
  maxMultiplier: 4,
  // Level 2 rewards restraint: shield work scores more, wild swings score nothing.
  restraint: {
    shieldBonusMult: 1.25,
    weaponMult: 0.8,
    composureInterval: 30,  // seconds without a wild swing
    composureBonus: 400,
  },
};

export const ACHIEVEMENTS = [
  { id: 'survive_1',  seconds: 60,   label: 'Survived 1 minute' },
  { id: 'survive_3',  seconds: 180,  label: 'Survived 3 minutes' },
  { id: 'survive_5',  seconds: 300,  label: 'Survived 5 minutes' },
  { id: 'survive_10', seconds: 600,  label: 'Survived 10 minutes' },
  { id: 'survive_15', seconds: 900,  label: 'Survived 15 minutes' },
  { id: 'survive_20', seconds: 1200, label: 'Survived 20 minutes' },
  { id: 'survive_30', seconds: 1800, label: 'Survived 30 minutes' },
];

export const PHYSICS = {
  gravity: 9.81,
  substeps: 4,                 // weapon sweep sub-steps per frame
  shieldTolerance: 0.045,      // forgiving margin around the shield (metres)
  weaponTolerance: 0.05,       // forgiving margin around the blade
  bodyShrink: 0.02,            // player hit volumes are slightly smaller than reality
  headRadius: 0.12,
  torsoRadius: 0.17,
  torsoOffsetBelowEyes: 0.25,
  torsoLengthStanding: 0.55,
  torsoLengthSeated: 0.4,

  shield: {
    perfectCentre: 0.45,       // normalised radius for a perfect block
    perfectFacing: 0.75,       // cos(angle) between shield normal and incoming path
    edge: 0.85,                // normalised radius beyond which a block is partial
    glancingFacing: 0.2,
    partialHeavyDamage: 0.35,  // fraction of damage that leaks through partial blocks of heavy objects
    tangentialKeep: 0.7,
    minOutSpeed: 1.5,
  },

  weapon: {
    minSwing: 0.8,             // m/s into the object for an active deflection
    idealSwing: [1.4, 5.5],    // speed band for a parry – fast swings gain nothing
    wildSwing: 7.5,            // above this the swing is "wild": no parry, restraint penalty
    heavySwing: 3.2,           // heavy objects need at least this to deflect
    maxDeflectMass: 1.2,       // kg – heavier objects are "heavy"
    staticBlockMass: 0.6,      // kg – a still blade can stop objects this light
    parryAlignment: 0.6,       // swing must be directed into the object
    sweetSpotMin: 0.3,         // fraction along blade (0 = hilt, 1 = tip)
    breakSwing: 3.0,
    effectiveMass: 2.5,
    restitution: 0.55,
    minAwaySpeed: 2.5,
  },

  hapticMomentumRef: 8,        // kg·m/s that maps to full-strength vibration
  nearMissDistance: 0.75,      // closest approach to head/torso counted as "avoided"
  minSpawnDistance: 12,
  maxEmbeddedOnShield: 8,
  embeddedLifetime: 8,
  restingLifetime: 4,
  maxProjectileAge: 14,
};

export const SPAWN = {
  zones: [
    { id: 'chest',      weight: 0.45 },
    { id: 'head',       weight: 0.25 },
    { id: 'shieldSide', weight: 0.15 },
    { id: 'weaponSide', weight: 0.15 },
  ],
  lobFlightMult: 1.55,
  maxFlightTime: 4.8,
  groupAzimuthJitter: 9,         // degrees between members of a pair/triple
  groupArrivalOffset: [0.15, 0.35],
  comfortArc: 70,                // default max half-angle of incoming arc
  reducedIntensityArc: 45,
  reducedIntensityRateMult: 0.8, // fewer projectiles in reduced intensity mode
};

export const COMFORT = {
  restReminderMinutes: 15,
  damageGlowSeconds: 0.35,
};

export const PERFORMANCE = {
  targetFrameRates: [90, 72],
  particleBudget: 700,
  poolSizePerType: 6,
  downgradeFrameTime: 1 / 66,   // average frame time that triggers a quality drop
  upgradeFrameTime: 1 / 85,
  sampleSeconds: 2,
};

/** Equipment grip offsets. Tweak here if the controllers feel rotated in-hand. */
export const GRIP = {
  weaponTiltX: 0.2,     // radians: positive tilts the blade upward from the grip's -Z axis
  shieldTiltX: 0,       // radians: positive tilts the shield face upward
  shieldForward: 0.07,  // metres in front of the hand
  shieldUp: 0.03,
};
