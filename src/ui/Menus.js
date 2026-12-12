/**
 * All menu screens (main, level select, settings, records, how-to, pause,
 * game over, safety, setup, tutorial prompt) rendered onto one VR panel.
 */
import { THEME } from './Panel.js';
import { drawLevelArt } from './illustrations.js';
import { LEVELS, LEVEL_ORDER } from '../config/levels.js';
import { DIFFICULTY_PRESETS, PROJECTILE_SPEED_PRESETS, SHIELD_SIZES, ACHIEVEMENTS } from '../config/gameConfig.js';
import { OPTIONS, cycleOption } from '../core/Settings.js';

export const fmtTime = (s) => {
  s = Math.max(0, Math.floor(s));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
};
const pct = (v) => `${Math.round(v * 100)}%`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const LABELS = {
  handedness: (v) => (v === 'right' ? 'Right-handed' : 'Left-handed'),
  mode: (v) => (v === 'standing' ? 'Standing' : 'Seated'),
  shieldSize: (v) => SHIELD_SIZES[v].label,
  difficulty: (v) => DIFFICULTY_PRESETS[v].label,
  projectileSpeed: (v) => PROJECTILE_SPEED_PRESETS[v].label,
};

export class Menus {
  /**
   * @param {Panel} panel
   * @param {object} ctx { settings(), set(key,value), storage, actions, isXR(), xrSupported(), sound(name) }
   */
  constructor(panel, ctx) {
    this.panel = panel;
    this.ctx = ctx;
    this.screen = null;
    this.params = {};
    this.handlers = new Map();
    this.settingsTab = 'player';
  }

  show(screen, params = {}) {
    this.screen = screen;
    this.params = params;
    this.panel.hoverId = null;
    this.render();
    this.panel.mesh.visible = true;
  }

  hide() { this.panel.mesh.visible = false; this.screen = null; }
  get visible() { return this.panel.mesh.visible; }

  render() {
    if (!this.screen) return;
    this.handlers.clear();
    const fn = this[`_${this.screen}`];
    const spec = fn.call(this);
    for (const b of spec.buttons || []) if (b.onClick) this.handlers.set(b.id, b.onClick);
    this.panel.render(spec);
  }

  click(id) {
    const h = this.handlers.get(id);
    if (!h) return false;
    this.ctx.sound('click');
    h();
    return true;
  }

  // ------------------------------------------------------------------ helpers
  _btn(id, label, x, y, w, h, onClick, extra = {}) { return { id, label, x, y, w, h, onClick, ...extra }; }

  _column(items, { x = 252, y = 190, w = 520, h = 66, step = 76 } = {}) {
    return items.filter(Boolean).map((it, i) => this._btn(it.id, it.label, x, y + i * step, w, h, it.onClick, it));
  }

  _optionRow(buttons, lines, key, label, y) {
    const s = this.ctx.settings();
    lines.push({ text: label, x: 80, y: y + 30, size: 32 });
    lines.push({ text: (LABELS[key] || cap)(s[key]), x: 725, y: y + 30, align: 'center', size: 32, weight: 600, color: THEME.accent });
    buttons.push(this._btn(`${key}-prev`, '◀', 545, y, 72, 58, () => { this.ctx.set(key, cycleOption(key, s[key], -1)); this.render(); }));
    buttons.push(this._btn(`${key}-next`, '▶', 835, y, 72, 58, () => { this.ctx.set(key, cycleOption(key, s[key], 1)); this.render(); }));
  }

  _volumeRow(buttons, lines, key, label, y) {
    const s = this.ctx.settings();
    lines.push({ text: label, x: 80, y: y + 30, size: 32 });
    lines.push({ text: s[key] === 0 ? 'Off' : pct(s[key]), x: 725, y: y + 30, align: 'center', size: 32, weight: 600, color: THEME.accent });
    const step = (d) => () => { this.ctx.set(key, Math.round(Math.min(1, Math.max(0, s[key] + d)) * 10) / 10); this.render(); };
    buttons.push(this._btn(`${key}-prev`, '−', 545, y, 72, 58, step(-0.1)));
    buttons.push(this._btn(`${key}-next`, '+', 835, y, 72, 58, step(0.1)));
  }

  _toggleRow(buttons, lines, key, label, y) {
    const s = this.ctx.settings();
    lines.push({ text: label, x: 80, y: y + 30, size: 32 });
    buttons.push(this._btn(`${key}-toggle`, s[key] ? 'On' : 'Off', 545, y, 362, 58, () => { this.ctx.set(key, !s[key]); this.render(); }, { selected: s[key] }));
  }

  _playerRows(buttons, lines, y0) {
    const s = this.ctx.settings();
    let y = y0;
    const step = 62;
    this._optionRow(buttons, lines, 'handedness', 'Dominant hand (weapon)', y); y += step;
    this._optionRow(buttons, lines, 'mode', 'Play mode', y); y += step;
    lines.push({ text: 'Eye height', x: 80, y: y + 30, size: 32 });
    lines.push({ text: `${s.eyeHeight.toFixed(2)} m`, x: 640, y: y + 30, align: 'center', size: 32, weight: 600, color: THEME.accent });
    buttons.push(this._btn('calibrate', this.ctx.isXR() ? 'Calibrate now' : 'Reset', 730, y, 177, 58, () => { this.ctx.actions.calibrate(); this.render(); }, { size: 28 }));
    y += step;
    this._optionRow(buttons, lines, 'shieldSize', 'Shield size', y); y += step;
    this._optionRow(buttons, lines, 'difficulty', 'Starting difficulty', y); y += step;
    this._volumeRow(buttons, lines, 'musicVolume', 'Music volume', y); y += step;
    this._volumeRow(buttons, lines, 'sfxVolume', 'Sound effects volume', y); y += step;
    this._volumeRow(buttons, lines, 'vibration', 'Controller vibration', y);
  }

  // ------------------------------------------------------------------ screens
  _safety() {
    return {
      title: 'Before You Play',
      lines: [
        { text: '• Clear the space around you – you will swing your arms.', size: 31 },
        { text: '• This is a stationary game: you never need to step', size: 31 },
        { text: '   backwards, run or jump. Stay inside your Guardian.', size: 31 },
        { text: '• Block and deflect with controlled movements – no', size: 31 },
        { text: '   need for wide or powerful swings.', size: 31 },
        { text: '• Use the wrist straps and keep a firm grip.', size: 31 },
        { text: '• Take a break if you feel tired or unwell.', size: 31 },
        { text: '', size: 20 },
        { text: 'Pause any time: press B or Y (or click a thumbstick).', size: 30, color: THEME.accent, align: 'center' },
      ],
      buttons: [this._btn('ready', "I'm Ready", 312, 690, 400, 80, () => this.ctx.actions.safetyAccepted(), { style: 'primary', size: 40 })],
    };
  }

  _main() {
    const s = this.ctx.settings();
    const xr = this.ctx.isXR();
    const buttons = this._column([
      !xr && { id: 'enter-vr', label: this.ctx.xrSupported() ? 'Enter VR' : 'Enter VR (not available)', onClick: () => this.ctx.actions.enterVR(), enabled: this.ctx.xrSupported(), style: 'primary' },
      { id: 'quick', label: `Quick Play – ${LEVELS[s.lastLevel].name}`, onClick: () => this.ctx.actions.quickPlay(), style: xr ? 'primary' : undefined, size: 32 },
      { id: 'levels', label: 'Level Selection', onClick: () => this.show('levels') },
      { id: 'tutorial', label: 'Tutorial', onClick: () => this.ctx.actions.startTutorial() },
      { id: 'settings', label: 'Settings', onClick: () => this.show('settings', { back: 'main' }) },
      { id: 'records', label: 'Personal Records', onClick: () => this.show('records') },
      { id: 'howto', label: 'How to Play', onClick: () => this.show('howto') },
      xr && { id: 'exit-vr', label: 'Exit VR', onClick: () => this.ctx.actions.exitVR() },
    ]);
    return {
      title: 'THE LAST DEFENDER', titleSize: 70,
      subtitle: 'Block. Deflect. Survive.',
      lines: [{ text: `${LABELS.handedness(s.handedness)} · ${LABELS.mode(s.mode)} · ${LABELS.difficulty(s.difficulty)} difficulty`, y: 790, align: 'center', size: 28, color: THEME.dim }],
      buttons,
    };
  }

  _levels() {
    const s = this.ctx.settings();
    const buttons = [];
    const cardW = 300, cardH = 470, gap = 27, x0 = (1024 - (cardW * 3 + gap * 2)) / 2, y0 = 160;
    LEVEL_ORDER.forEach((id, i) => {
      const x = x0 + i * (cardW + gap);
      buttons.push(this._btn(`level-${id}`, '', x, y0, cardW, cardH, () => this.ctx.actions.startLevel(id), { style: 'card' }));
    });
    buttons.push(this._optionRowCompact('difficulty', 670));
    buttons.push(this._btn('diff-next', '▶', 700, 668, 64, 56, () => { this.ctx.set('difficulty', cycleOption('difficulty', s.difficulty, 1)); this.render(); }));
    buttons.push(this._btn('back', 'Back', 362, 748, 300, 64, () => this.show('main')));
    return {
      title: 'Choose Your Battle', titleSize: 54,
      buttons,
      draw: (g) => {
        LEVEL_ORDER.forEach((id, i) => {
          const x = x0 + i * (cardW + gap);
          const L = LEVELS[id];
          g.fillStyle = 'rgba(30,36,48,0.95)';
          g.fillRect(x, y0, cardW, cardH);
          drawLevelArt(g, id, x + 10, y0 + 10, cardW - 20, 230);
          g.fillStyle = THEME.accent; g.textAlign = 'center'; g.font = `700 30px ${THEME.font}`;
          g.fillText(L.name, x + cardW / 2, y0 + 275);
          g.fillStyle = THEME.dim; g.font = `400 22px ${THEME.font}`;
          this._wrap(g, L.subtitle, x + cardW / 2, y0 + 312, cardW - 30, 28);
          const rec = this.ctx.storage.getRecord(id, s.difficulty);
          g.fillStyle = THEME.text; g.font = `600 24px ${THEME.font}`;
          g.fillText(rec ? `Best: ${rec.score.toLocaleString()}` : 'No record yet', x + cardW / 2, y0 + 395);
          if (rec) { g.fillStyle = THEME.dim; g.font = `400 22px ${THEME.font}`; g.fillText(`Longest: ${fmtTime(rec.longestTime || rec.time)}`, x + cardW / 2, y0 + 428); }
        });
        g.fillStyle = THEME.text; g.textAlign = 'center'; g.font = `400 30px ${THEME.font}`;
        g.fillText(`Difficulty: ${LABELS.difficulty(s.difficulty)}`, 512, 696);
      },
    };
  }

  _optionRowCompact(key, y) {
    const s = this.ctx.settings();
    return this._btn('diff-prev', '◀', 260, y - 2, 64, 56, () => { this.ctx.set(key, cycleOption(key, s[key], -1)); this.render(); });
  }

  _wrap(g, text, cx, y, maxW, lh) {
    const words = text.split(' ');
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (g.measureText(test).width > maxW && line) { g.fillText(line, cx, y); y += lh; line = w; } else line = test;
    }
    if (line) g.fillText(line, cx, y);
  }

  _settings() {
    const buttons = [], lines = [];
    const tab = this.settingsTab;
    buttons.push(this._btn('tab-player', 'Player', 212, 120, 280, 60, () => { this.settingsTab = 'player'; this.render(); }, { selected: tab === 'player' }));
    buttons.push(this._btn('tab-comfort', 'Comfort & Display', 532, 120, 280, 60, () => { this.settingsTab = 'comfort'; this.render(); }, { selected: tab === 'comfort', size: 30 }));
    if (tab === 'player') this._playerRows(buttons, lines, 220);
    else {
      let y = 220;
      const step = 64;
      this._optionRow(buttons, lines, 'projectileSpeed', 'Projectile speed', y); y += step;
      this._toggleRow(buttons, lines, 'reducedParticles', 'Reduced particle effects', y); y += step;
      this._toggleRow(buttons, lines, 'reducedIntensity', 'Reduced intensity mode', y); y += step;
      this._toggleRow(buttons, lines, 'highContrast', 'High-contrast projectiles', y); y += step;
      this._toggleRow(buttons, lines, 'restReminders', 'Rest reminders', y); y += step;
      this._toggleRow(buttons, lines, 'debug', 'Debug overlay', y); y += step;
      lines.push({ text: 'Personal records', x: 80, y: y + 30, size: 32 });
      const confirm = this.params.confirmReset;
      buttons.push(this._btn('reset', confirm ? 'Tap again to erase' : 'Reset records', 545, y, 362, 58, () => {
        if (confirm) { this.ctx.actions.resetRecords(); this.params.confirmReset = false; } else this.params.confirmReset = true;
        this.render();
      }, { size: 28 }));
    }
    const back = this.params.back || 'main';
    buttons.push(this._btn('back', 'Back', 362, 740, 300, 64, () => (back === 'pause' ? this.ctx.actions.backToPause() : this.show(back))));
    return { title: 'Settings', titleSize: 54, lines, buttons };
  }

  _setup() {
    const buttons = [], lines = [];
    lines.push({ text: 'Stand (or sit) comfortably, look straight ahead, then press Calibrate.', y: 145, align: 'center', size: 26, color: THEME.dim });
    lines.push({ text: 'Weapon goes in your dominant hand; the shield in the other.', y: 180, align: 'center', size: 26, color: THEME.dim });
    this._playerRows(buttons, lines, 220);
    buttons.push(this._btn('continue', 'Continue', 337, 740, 350, 66, () => this.ctx.actions.setupDone(), { style: 'primary' }));
    return { title: 'Player Setup', titleSize: 54, lines, buttons };
  }

  _records() {
    const recs = this.ctx.storage;
    const ach = recs.getAchievements();
    return {
      title: 'Personal Records', titleSize: 54,
      buttons: [this._btn('back', 'Back', 362, 748, 300, 64, () => this.show('main'))],
      draw: (g) => {
        const cols = [90, 430, 630, 830];
        g.font = `700 28px ${THEME.font}`; g.fillStyle = THEME.accent; g.textAlign = 'left';
        g.fillText('Level', cols[0], 160);
        g.textAlign = 'center';
        ['Easy', 'Normal', 'Hard'].forEach((d, i) => g.fillText(d, cols[i + 1], 160));
        LEVEL_ORDER.forEach((id, r) => {
          const y = 215 + r * 68;
          g.textAlign = 'left'; g.fillStyle = THEME.text; g.font = `600 28px ${THEME.font}`;
          g.fillText(LEVELS[id].name, cols[0], y);
          ['easy', 'normal', 'hard'].forEach((d, i) => {
            const rec = recs.getRecord(id, d);
            g.textAlign = 'center';
            g.fillStyle = rec ? THEME.text : THEME.dim; g.font = `600 26px ${THEME.font}`;
            g.fillText(rec ? rec.score.toLocaleString() : '—', cols[i + 1], y - 12);
            g.fillStyle = THEME.dim; g.font = `400 22px ${THEME.font}`;
            g.fillText(rec ? fmtTime(rec.longestTime || rec.time) : '', cols[i + 1], y + 16);
          });
        });
        g.fillStyle = THEME.accent; g.textAlign = 'left'; g.font = `700 30px ${THEME.font}`;
        g.fillText('Survival milestones', 90, 445);
        ACHIEVEMENTS.forEach((a, i) => {
          const x = 90 + (i % 2) * 440, y = 495 + Math.floor(i / 2) * 50;
          const got = ach[a.id];
          g.fillStyle = got ? THEME.good : THEME.dim; g.font = `600 28px ${THEME.font}`;
          g.fillText(`${got ? '✔' : '○'}  ${a.label}`, x, y);
        });
      },
    };
  }

  _howto() {
    return {
      title: 'How to Play', titleSize: 54,
      lines: [
        { text: 'Your shield is in your non-dominant hand, your weapon in', size: 29 },
        { text: 'the other. They stay attached – no buttons to hold.', size: 29 },
        { text: '• Block: hold the shield square to the incoming object.', size: 29 },
        { text: '  Centred, square blocks are PERFECT blocks.', size: 29, color: THEME.dim },
        { text: '• Deflect: a short, firm swing into small objects.', size: 29 },
        { text: '  Well-timed swings with the blade are PARRIES.', size: 29, color: THEME.dim },
        { text: '• Heavy objects (rocks, barrels) need the shield.', size: 29 },
        { text: '• Duck or lean to avoid objects entirely.', size: 29 },
        { text: '• Chain defences without being hit to grow your combo.', size: 29 },
        { text: '• Listen: whistles and launch sounds tell you where to look.', size: 29 },
        { text: 'Pause: B / Y button or thumbstick click.', size: 29, color: THEME.accent },
        { text: 'Desktop test: mouse = weapon, right-click/Space = shield,', size: 25, color: THEME.dim },
        { text: 'C = duck, Z/X = lean, arrows = look, Esc = pause, ` = debug.', size: 25, color: THEME.dim },
      ],
      buttons: [this._btn('back', 'Back', 362, 752, 300, 64, () => this.show('main'))],
    };
  }

  _tutorialPrompt() {
    return {
      title: 'First Time Here?',
      lines: [
        { text: 'A short interactive tutorial teaches blocking, deflecting,', align: 'center', size: 30 },
        { text: 'ducking and pausing with very slow projectiles.', align: 'center', size: 30 },
        { text: 'It takes about two minutes.', align: 'center', size: 30, color: THEME.dim },
      ],
      buttons: [
        this._btn('start-tutorial', 'Start Tutorial', 262, 420, 500, 80, () => this.ctx.actions.startTutorial(), { style: 'primary', size: 40 }),
        this._btn('skip', 'Skip for now', 312, 530, 400, 70, () => this.ctx.actions.skipTutorial()),
      ],
    };
  }

  _pause() {
    const s = this.ctx.settings();
    const p = this.params;
    const lines = [
      { text: `${LEVELS[p.level]?.name || ''}  ·  ${fmtTime(p.time || 0)}  ·  Score ${Math.round(p.score || 0).toLocaleString()}`, align: 'center', size: 30, color: THEME.dim },
    ];
    if (p.reminder) lines.push({ text: 'You have been playing a while – a short rest is a good idea.', align: 'center', size: 26, color: THEME.accent });
    const buttons = this._column([
      { id: 'resume', label: 'Resume', onClick: () => this.ctx.actions.resume(), style: 'primary' },
      { id: 'restart', label: 'Restart Level', onClick: () => this.ctx.actions.restart() },
      { id: 'change', label: 'Change Level', onClick: () => this.ctx.actions.changeLevel() },
      { id: 'swap', label: `Swap Hands (weapon: ${s.handedness})`, onClick: () => { this.ctx.actions.swapHands(); this.render(); }, size: 32 },
      { id: 'settings', label: 'Settings', onClick: () => this.show('settings', { back: 'pause' }) },
      { id: 'main', label: p.tutorial ? 'Exit Tutorial' : 'End Game', onClick: () => this.ctx.actions.endFromPause() },
    ], { y: 230 });
    return { title: 'Paused', titleSize: 60, lines, buttons };
  }

  _gameover() {
    const st = this.params.stats || {};
    const best = this.params.best;
    const L = (label, value, col, row, color) => [
      { text: label, x: col, y: 210 + row * 52, size: 29, color: THEME.dim },
      { text: String(value), x: col + 410, y: 210 + row * 52, size: 30, weight: 700, align: 'right', color: color || THEME.text },
    ];
    const lines = [
      ...L('Survival time', fmtTime(st.time), 60, 0), ...L('Total score', Math.round(st.score).toLocaleString(), 540, 0, THEME.accent),
      ...L('Blocked', st.blocked, 60, 1), ...L('Perfect blocks', st.perfectBlocks, 540, 1),
      ...L('Deflected', st.deflected, 60, 2), ...L('Parries', st.parries, 540, 2),
      ...L('Avoided', st.avoided, 60, 3), ...L('Longest combo', st.longestCombo, 540, 3),
      ...L('Damage taken', Math.round(st.damageTaken), 60, 4), ...L('Defence success', pct(st.successRate || 0), 540, 4),
      ...L('Highest difficulty', st.highestStageName || '—', 60, 5), ...L('Personal best', best ? best.score.toLocaleString() : '—', 540, 5),
    ];
    if (this.params.newBest) lines.push({ text: '★ NEW PERSONAL BEST! ★', y: 545, align: 'center', size: 42, weight: 800, color: THEME.accent });
    else if (this.params.message) lines.push({ text: this.params.message, y: 545, align: 'center', size: 30, color: THEME.dim });
    const buttons = [
      this._btn('retry', 'Play Again', 92, 640, 260, 76, () => this.ctx.actions.restart(), { style: 'primary' }),
      this._btn('change', 'Change Level', 382, 640, 260, 76, () => this.ctx.actions.changeLevel()),
      this._btn('main', 'Main Menu', 672, 640, 260, 76, () => this.ctx.actions.toMainMenu()),
    ];
    return { title: this.params.voluntary ? 'Session Complete' : 'Game Over', titleSize: 60, subtitle: LEVELS[this.params.level]?.name, lines, buttons };
  }

  _tutorialDone() {
    return {
      title: 'Tutorial Complete!',
      lines: [
        { text: 'You are ready to defend.', align: 'center', size: 34 },
        { text: 'The first 30 seconds of every level are gentle –', align: 'center', size: 30, color: THEME.dim },
        { text: 'difficulty builds smoothly from there.', align: 'center', size: 30, color: THEME.dim },
      ],
      buttons: [
        this._btn('play', 'Play: Siege of the Castle', 212, 420, 600, 80, () => this.ctx.actions.startLevel('castle'), { style: 'primary', size: 36 }),
        this._btn('menu', 'Main Menu', 312, 530, 400, 70, () => this.ctx.actions.toMainMenu()),
      ],
    };
  }
}

export { OPTIONS };
