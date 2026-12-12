/**
 * Level and projectile definitions.
 *
 * Projectile fields:
 *  model        – key used by src/projectiles/models.js
 *  mass         – kg (affects deflection, haptics, "heavy" behaviour)
 *  radius       – collision radius in metres (generous for comfort)
 *  speed        – base launch speed in m/s (scaled by difficulty)
 *  gravityScale – 1 = real gravity
 *  damage       – health removed on a clean hit
 *  weight       – relative spawn frequency once unlocked
 *  heavy        – heavy objects: weapon struggles, shield is required
 *  embeds       – sticks into shields / wooden surfaces
 *  orient       – 'velocity' (points along flight) or 'tumble'
 *  spin         – tumble rate (rad/s)
 *  material     – impact sound/particle family
 *  splat        – bursts harmlessly on impact (tomatoes)
 *  breakOnWeapon– shatters on a firm weapon strike
 *  restitution  – bounciness
 *  lobChance    – extra probability of a high arc for this type
 *  launch       – launch sound
 *  whistle      – plays a flight whistle loop
 *  flaming      – animated flame, smoke trail and glow
 */

const P = (o) => ({
  gravityScale: 1, heavy: false, embeds: false, orient: 'tumble', spin: 6,
  splat: false, breakOnWeapon: false, restitution: 0.35, lobChance: 0,
  launch: 'throw', whistle: false, flaming: false, drag: 0.02, embedChance: 0.85,
  ...o,
});

export const LEVELS = {
  castle: {
    id: 'castle',
    name: 'Siege of the Castle',
    subtitle: 'Hold the battlements against the besieging army',
    weapon: 'sword',
    shield: 'heater',
    ambience: ['wind', 'battle'],
    music: 'castle',
    projectiles: [
      P({ id: 'arrow',     label: 'Arrow',          model: 'arrow',      mass: 0.06, radius: 0.05, speed: 24, damage: 6,  weight: 3,   embeds: true, orient: 'velocity', material: 'wood',  launch: 'twang', whistle: true, lobChance: 0.4, breakOnWeapon: false }),
      P({ id: 'stone',     label: 'Small stone',    model: 'stone',      mass: 0.3,  radius: 0.06, speed: 16, damage: 5,  weight: 2,   material: 'stone', launch: 'sling', restitution: 0.45 }),
      P({ id: 'bolt',      label: 'Crossbow bolt',  model: 'bolt',       mass: 0.09, radius: 0.05, speed: 30, damage: 7,  weight: 2,   embeds: true, orient: 'velocity', material: 'wood', launch: 'crossbow', whistle: true, gravityScale: 0.6 }),
      P({ id: 'fireArrow', label: 'Flaming arrow',  model: 'fireArrow',  mass: 0.07, radius: 0.055, speed: 22, damage: 8, weight: 1.6, embeds: true, orient: 'velocity', material: 'wood', launch: 'twang', whistle: true, flaming: true, lobChance: 0.5 }),
      P({ id: 'debris',    label: 'Wooden debris',  model: 'debris',     mass: 0.5,  radius: 0.09, speed: 14, damage: 5,  weight: 1.5, material: 'wood', launch: 'catapult', breakOnWeapon: true, spin: 8, lobChance: 0.5 }),
      P({ id: 'spear',     label: 'Spear',          model: 'spear',      mass: 1.0,  radius: 0.06, speed: 18, damage: 10, weight: 1.2, embeds: true, orient: 'velocity', material: 'wood', launch: 'throw', lobChance: 0.3 }),
      P({ id: 'rock',      label: 'Large rock',     model: 'rock',       mass: 4.0,  radius: 0.15, speed: 13, damage: 12, weight: 1,   heavy: true, material: 'stone', launch: 'catapult', spin: 3, lobChance: 0.7, restitution: 0.25 }),
      P({ id: 'siege',     label: 'Siege fragment', model: 'siegePiece', mass: 3.0,  radius: 0.14, speed: 13, damage: 14, weight: 0.8, heavy: true, material: 'wood', launch: 'catapult', spin: 4, lobChance: 0.6, breakOnWeapon: true }),
    ],
    spawn: { distance: [22, 34], height: [-9.2, -7.5], lobHeightBonus: 0 },
  },

  riot: {
    id: 'riot',
    name: 'Hold the Line',
    subtitle: 'Stay calm and protect the cordon – defend, never attack',
    weapon: 'baton',
    shield: 'riot',
    ambience: ['city', 'crowd'],
    music: 'riot',
    restraint: true,
    projectiles: [
      P({ id: 'tennis',    label: 'Tennis ball',     model: 'tennisBall', mass: 0.06, radius: 0.055, speed: 14, damage: 3, weight: 2,   material: 'ball',    restitution: 0.75 }),
      P({ id: 'bottle',    label: 'Plastic bottle',  model: 'bottle',     mass: 0.05, radius: 0.06, speed: 12, damage: 3,  weight: 2,   material: 'plastic', spin: 9 }),
      P({ id: 'paper',     label: 'Rolled newspaper',model: 'newspaper',  mass: 0.2,  radius: 0.06, speed: 12, damage: 3,  weight: 1.5, material: 'paper',   spin: 7 }),
      P({ id: 'can',       label: 'Drinks can',      model: 'can',        mass: 0.02, radius: 0.05, speed: 14, damage: 4,  weight: 2,   material: 'tin',     restitution: 0.55, spin: 10 }),
      P({ id: 'tomato',    label: 'Tomato',          model: 'tomato',     mass: 0.15, radius: 0.05, speed: 13, damage: 2,  weight: 1.6, material: 'splat',   splat: true, breakOnWeapon: true, spin: 5 }),
      P({ id: 'potato',    label: 'Potato',          model: 'potato',     mass: 0.25, radius: 0.05, speed: 15, damage: 4,  weight: 1.4, material: 'soft',    spin: 6 }),
      P({ id: 'wood',      label: 'Piece of wood',   model: 'woodPiece',  mass: 0.5,  radius: 0.07, speed: 14, damage: 6,  weight: 1.2, material: 'wood',    breakOnWeapon: true, spin: 8 }),
      P({ id: 'debrisS',   label: 'Street debris',   model: 'streetDebris', mass: 0.3, radius: 0.07, speed: 13, damage: 4, weight: 1.2, material: 'plastic', spin: 7 }),
      P({ id: 'rock',      label: 'Rock',            model: 'rock',       mass: 1.6,  radius: 0.08, speed: 15, damage: 10, weight: 0.8, heavy: true, material: 'stone', spin: 4, scale: 0.55 }),
    ],
    spawn: { distance: [15, 24], height: [1.6, 2.3] },
    allLobbed: 0.45,
  },

  viking: {
    id: 'viking',
    name: 'Viking Storm',
    subtitle: 'Defend the longship as rival raiders close in',
    weapon: 'axe',
    shield: 'round',
    ambience: ['ocean', 'wind'],
    music: 'viking',
    projectiles: [
      P({ id: 'arrow',     label: 'Arrow',          model: 'arrow',      mass: 0.06, radius: 0.05, speed: 24, damage: 6,  weight: 3,   embeds: true, orient: 'velocity', material: 'wood', launch: 'twang', whistle: true, lobChance: 0.35 }),
      P({ id: 'stone',     label: 'Stone',          model: 'stone',      mass: 0.3,  radius: 0.06, speed: 16, damage: 5,  weight: 2,   material: 'stone', launch: 'sling' }),
      P({ id: 'debris',    label: 'Wooden debris',  model: 'debris',     mass: 0.5,  radius: 0.09, speed: 14, damage: 5,  weight: 1.5, material: 'wood', breakOnWeapon: true, spin: 8 }),
      P({ id: 'spear',     label: 'Spear',          model: 'spear',      mass: 1.0,  radius: 0.06, speed: 18, damage: 10, weight: 1.3, embeds: true, orient: 'velocity', material: 'wood', lobChance: 0.3 }),
      P({ id: 'axe',       label: 'Throwing axe',   model: 'throwingAxe',mass: 0.8,  radius: 0.08, speed: 16, damage: 9,  weight: 1.3, embeds: true, material: 'metal', spin: 11, embedChance: 0.7 }),
      P({ id: 'oar',       label: 'Broken oar',     model: 'oar',        mass: 2.2,  radius: 0.12, speed: 13, damage: 12, weight: 0.9, heavy: true, material: 'wood', spin: 4, breakOnWeapon: true, lobChance: 0.4 }),
      P({ id: 'barrel',    label: 'Small barrel',   model: 'barrel',     mass: 3.5,  radius: 0.15, speed: 12, damage: 14, weight: 0.8, heavy: true, material: 'wood', spin: 3, breakOnWeapon: true, lobChance: 0.6, restitution: 0.25 }),
    ],
    spawn: { distance: [20, 32], height: [0.8, 3.0] },
  },
};

export const LEVEL_ORDER = ['castle', 'riot', 'viking'];

/** Equipment definitions (collision values in metres, local to the grip). */
export const EQUIPMENT = {
  sword:  { kind: 'weapon', length: 0.95, bladeStart: 0.12, radius: 0.035, sound: 'clang',  material: 'metal' },
  baton:  { kind: 'weapon', length: 0.62, bladeStart: 0.08, radius: 0.032, sound: 'knock',  material: 'baton' },
  axe:    { kind: 'weapon', length: 0.72, bladeStart: 0.1,  radius: 0.05,  sound: 'thunk',  material: 'metal' },
  heater: { kind: 'shield', shape: 'round', halfW: 0.29, halfH: 0.37, thickness: 0.04, offsetY: -0.04, sound: 'woodShield', embeddable: true },
  riot:   { kind: 'shield', shape: 'rect',  halfW: 0.31, halfH: 0.5,  thickness: 0.02, offsetY: -0.08, sound: 'riotShield', embeddable: false, transparent: true },
  round:  { kind: 'shield', shape: 'round', halfW: 0.42, halfH: 0.42, thickness: 0.035, offsetY: 0, sound: 'woodShield', embeddable: true },
};
