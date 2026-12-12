/**
 * Interactive tutorial: hand selection, height calibration, holding the shield,
 * blocking, deflecting, ducking, reading the HUD and pausing. Uses very slow
 * projectiles and never damages the player.
 */
import { Panel, THEME } from './Panel.js';
import { ballisticVelocity } from '../projectiles/Spawner.js';
import { LEVELS } from '../config/levels.js';
import { PHYSICS } from '../config/gameConfig.js';

const STEPS = ['hand', 'height', 'shield', 'block', 'deflect', 'duck', 'hud', 'pause'];

export class Tutorial {
  constructor(game) {
    this.game = game;
    this.panel = new Panel({ width: 1.35, height: 0.62, px: 900, name: 'tutorial' });
    this.panel.mesh.renderOrder = 22;
    game.scene.add(this.panel.mesh);
    this.active = false;
    this.step = 0;
    this.message = '';
    this.waitTimer = 0;
    this.holdTimer = 0;
    this.attempts = 0;
    this.awaitingResume = false;
    this._req = { type: null, origin: [0, 0, 0], velocity: [0, 0, 0], target: [0, 0, 0], flightTime: 3.5, gravityScale: 0.2 };
  }

  start() {
    this.active = true;
    this.step = 0;
    this.attempts = 0;
    this.awaitingResume = false;
    this._enter();
  }

  end() {
    this.active = false;
    this.panel.mesh.visible = false;
  }

  get name() { return STEPS[this.step]; }

  _enter() {
    this.message = '';
    this.waitTimer = 0;
    this.holdTimer = 0;
    this.attempts = 0;
    this.game.audio.play('ring', null, { volume: 0.4 });
    if (['block', 'deflect', 'duck'].includes(this.name)) this.waitTimer = 1.5; // spawn shortly
    this._render();
  }

  _next() {
    this.game.audio.play('perfect', null, { volume: 0.4, detune: 0 });
    this.game.haptics.play('both', 'perfect', 0.6);
    this.step++;
    if (this.step >= STEPS.length) { this.end(); this.game.finishTutorial(); return; }
    this._enter();
  }

  _render() {
    const s = this.game.settings;
    const n = this.step + 1, total = STEPS.length;
    const xr = this.game.isXR;
    const T = {
      hand: ['Which is your dominant hand?', 'Your weapon goes in this hand; the shield in the other.'],
      height: ['Calibrate your height', `Stand${s.mode === 'seated' ? ' (or sit)' : ''} naturally, look straight ahead and press Calibrate.`],
      shield: ['Raise your shield', xr ? 'Hold your shield hand out in front of your chest.' : 'Hold right mouse button (or Space) to raise the shield.'],
      block: ['Block the arrow', 'Point the shield at the slow arrow. Centred and square = perfect block.'],
      deflect: ['Deflect with your weapon', xr ? 'A short, controlled swing into the stone. No need for force.' : 'Move the mouse briskly into the stone to swing.'],
      duck: ['Duck!', xr ? 'Bend your knees or lean aside to let the next object pass.' : 'Hold C to duck (Z / X to lean) as the object arrives.'],
      hud: ['Your HUD', 'Below your view: health, time, score, combo multiplier and difficulty.'],
      pause: [this.awaitingResume ? 'Now select Resume' : 'Pause the game', this.awaitingResume ? 'Use the pause menu to resume, restart, swap hands or quit.' : (xr ? 'Press B or Y (or click a thumbstick) to pause.' : 'Press Esc or P to pause.')],
    }[this.name];
    const buttons = [];
    if (this.name === 'hand') {
      buttons.push({ id: 't-left', label: 'Left-handed', x: 120, y: 300, w: 300, h: 80, selected: s.handedness === 'left' });
      buttons.push({ id: 't-right', label: 'Right-handed', x: 480, y: 300, w: 300, h: 80, selected: s.handedness === 'right' });
    } else if (this.name === 'height') {
      buttons.push({ id: 't-mode', label: s.mode === 'seated' ? 'Mode: Seated' : 'Mode: Standing', x: 110, y: 300, w: 320, h: 80 });
      buttons.push({ id: 't-cal', label: 'Calibrate', x: 470, y: 300, w: 320, h: 80, style: 'primary' });
    } else if (this.name === 'hud') {
      buttons.push({ id: 't-continue', label: 'Got it', x: 300, y: 300, w: 300, h: 80, style: 'primary' });
    }
    buttons.push({ id: 't-skip', label: 'Skip tutorial', x: 640, y: 470, w: 220, h: 56, size: 26 });
    const lines = [
      { text: `Step ${n} of ${total}`, x: 450, y: 60, align: 'center', size: 26, color: THEME.dim },
      { text: T[0], x: 450, y: 120, align: 'center', size: 48, weight: 800, color: THEME.accent },
      { text: T[1], x: 450, y: 200, align: 'center', size: 28 },
    ];
    if (this.name === 'height') lines.push({ text: `Current eye height: ${s.eyeHeight.toFixed(2)} m`, x: 450, y: 245, align: 'center', size: 26, color: THEME.dim });
    if (this.message) lines.push({ text: this.message, x: 450, y: 420, align: 'center', size: 28, color: THEME.good });
    this.panel.render({ lines, buttons });
    this.panel.mesh.visible = true;
  }

  place(head, yaw, eyeHeight) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    // Up and to the side of the main incoming lane
    this.panel.mesh.position.set(head.x + fx * 2.3 + fz * 1.0, eyeHeight + 0.55, head.z + fz * 2.3 - fx * 1.0);
    this.panel.mesh.rotation.set(0.12, yaw + 0.4, 0, 'YXZ');
  }

  click(id) {
    const g = this.game;
    if (id === 't-skip') { g.audio.play('click'); this.end(); g.finishTutorial(true); return true; }
    if (id === 't-left' || id === 't-right') { g.setSetting('handedness', id === 't-left' ? 'left' : 'right'); g.audio.play('click'); this._next(); return true; }
    if (id === 't-mode') { g.setSetting('mode', g.settings.mode === 'seated' ? 'standing' : 'seated'); g.audio.play('click'); this._render(); return true; }
    if (id === 't-cal') { g.calibrate(); g.audio.play('click'); this._next(); return true; }
    if (id === 't-continue') { g.audio.play('click'); this._next(); return true; }
    return false;
  }

  _spawn(kind) {
    const g = this.game;
    const types = LEVELS.castle.projectiles;
    const head = g.head;
    const eye = g.settings.eyeHeight;
    const yaw = g.headYaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const req = this._req;
    let type, side = 0, height = eye - 0.4, T = 3.6, dist = 16, launchY = eye - 0.2;
    const shieldSide = g.settings.handedness === 'right' ? -1 : 1;
    if (kind === 'block') { type = types.find((t) => t.id === 'arrow'); side = shieldSide * 0.15; }
    else if (kind === 'deflect') { type = types.find((t) => t.id === 'stone'); side = -shieldSide * 0.3; height = eye - 0.35; T = 3.8; }
    else { type = types.find((t) => t.id === 'debris'); height = eye - 0.05; T = 3.4; launchY = eye + 0.4; }
    req.type = type;
    req.origin[0] = head.x + fx * dist; req.origin[1] = launchY; req.origin[2] = head.z + fz * dist;
    req.target[0] = head.x + rx * side; req.target[1] = height; req.target[2] = head.z + rz * side;
    req.flightTime = T;
    req.gravityScale = kind === 'duck' ? 0 : 0.2; // flat, slow, easy-to-read paths
    ballisticVelocity(req.velocity, req.origin, req.target, T, PHYSICS.gravity * req.gravityScale);
    g.projectiles.spawn(req);
    this.waitTimer = -(T + 1.2); // negative = waiting for the outcome (timeout)
  }

  update(dt) {
    if (!this.active) return;
    const g = this.game;
    this.place(g.menuAnchor, g.menuYaw, g.settings.eyeHeight);
    const name = this.name;
    if (name === 'shield') {
      const f = g.equipment.shieldFrame.origin, h = g.head;
      const yaw = g.headYaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const dx = f[0] - h.x, dz = f[2] - h.z;
      const fwd = dx * fx + dz * fz, lat = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw));
      const ok = fwd > 0.15 && lat < 0.45 && f[1] > g.settings.eyeHeight - 0.85 && f[1] < g.settings.eyeHeight + 0.15;
      this.holdTimer = ok ? this.holdTimer + dt : Math.max(0, this.holdTimer - dt * 0.5);
      if (this.holdTimer > 1.0) this._next();
      return;
    }
    if (['block', 'deflect', 'duck'].includes(name)) {
      if (this.waitTimer > 0) { this.waitTimer -= dt; if (this.waitTimer <= 0) this._spawn(name); }
      else if (this.waitTimer < 0) {
        this.waitTimer += dt;
        if (this.waitTimer >= 0 && !g.projectiles.hasIncoming()) this._retry(name === 'duck' ? 'Missed it – try again. Bend your knees as it arrives.' : 'Missed it – try again.');
      }
    }
  }

  _retry(msg) {
    this.attempts++;
    this.message = msg;
    this.waitTimer = 1.6;
    this._render();
  }

  /** Gameplay events forwarded by Game. */
  onEvent(kind, data = {}) {
    if (!this.active) return;
    const name = this.name;
    if (name === 'block') {
      if (kind === 'shieldBlock') { this.message = data.quality === 'perfect' ? 'Perfect block!' : 'Blocked!'; this._next(); }
      else if (kind === 'weaponHit' && data.result !== 'overpowered') this._retry('Nice – but use the shield for this one.');
      else if (kind === 'playerHit') this._retry('It got through. Hold the shield in its path.');
    } else if (name === 'deflect') {
      if (kind === 'weaponHit' && data.result !== 'overpowered') this._next();
      else if (kind === 'weaponHit') this._retry('Swing a little firmer, into the object.');
      else if (kind === 'shieldBlock') {
        if (this.attempts >= 2) this._next(); else this._retry('Good block! Now try the weapon.');
      } else if (kind === 'playerHit') this._retry('Try again – swing into the stone as it arrives.');
    } else if (name === 'duck') {
      if (kind === 'avoid') this._next();
      else if (kind === 'playerHit') this._retry('Duck lower or lean further aside.');
      else if (kind === 'shieldBlock' || kind === 'weaponHit') {
        if (this.attempts >= 2) this._next(); else this._retry('Blocked – but try ducking this time.');
      }
    } else if (name === 'pause') {
      if (kind === 'pause' && !this.awaitingResume) { this.awaitingResume = true; this._render(); }
      else if (kind === 'resume' && this.awaitingResume) { this.awaitingResume = false; this._next(); }
    }
  }
}
