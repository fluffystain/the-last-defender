/**
 * The Last Defender – game orchestrator and state machine.
 *
 * States: 'boot' → 'menu' ⇄ 'playing' | 'tutorial' ⇄ 'paused' → 'gameover'
 * Restarting or changing level never reloads the page.
 */
import * as THREE from 'three';
import { LEVELS } from '../config/levels.js';
import { DIFFICULTY_PRESETS, PROJECTILE_SPEED_PRESETS, SPAWN, COMFORT, PERFORMANCE, PHYSICS } from '../config/gameConfig.js';
import { Storage } from './Storage.js';
import { DamageManager } from './DamageManager.js';
import { ScoreManager } from './ScoreManager.js';
import { getDifficulty } from './difficulty.js';
import { AudioManager } from '../audio/AudioManager.js';
import { XRSession } from '../vr/XRSession.js';
import { Controllers } from '../controllers/Controllers.js';
import { Haptics } from '../controllers/Haptics.js';
import { Equipment } from '../weapons/Equipment.js';
import { Particles } from '../effects/Particles.js';
import { ProjectileManager } from '../projectiles/ProjectileManager.js';
import { Spawner } from '../projectiles/Spawner.js';
import { buildEnvironment } from '../environments/index.js';
import { upgradeToPBR, setupShadows } from '../render/materials.js';
import { Panel } from '../ui/Panel.js';
import { Menus, fmtTime } from '../ui/Menus.js';
import { HUD } from '../ui/HUD.js';
import { Tutorial } from '../ui/Tutorial.js';

const _fwd = new THREE.Vector3();

export class Game {
  constructor(container) {
    this.container = container;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local-floor');
    renderer.xr.setFoveation(0.5);
    if (renderer.xr.setFramebufferScaleFactor) renderer.xr.setFramebufferScaleFactor(1.0);
    // Lighting stage: filmic tone mapping and one soft sun shadow around the player.
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this._pmrem = new THREE.PMREMGenerator(renderer);
    this._envRT = null;
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 1500);
    this.camera.position.set(0, 1.65, 0);
    this.scene.add(this.camera);

    this.storage = new Storage();
    this.firstRun = !this.storage.hasSettings();
    this.settings = this.storage.loadSettings();

    this.audio = new AudioManager();
    this.audio.setVolumes(this.settings.sfxVolume, this.settings.musicVolume);
    this.xr = new XRSession(renderer);
    this.controllers = new Controllers(renderer, this.scene, this.camera, renderer.domElement);
    this.haptics = new Haptics(this.controllers);
    this.haptics.intensity = this.settings.vibration;
    this.equipment = new Equipment(this.scene, this.controllers);
    this.particles = new Particles(this.scene, PERFORMANCE.particleBudget);
    this.projectiles = new ProjectileManager({ scene: this.scene, particles: this.particles, audio: this.audio, equipment: this.equipment });
    this.spawner = new Spawner();
    this.damage = new DamageManager();
    this.score = new ScoreManager();
    this.hud = new HUD(this.scene, this.camera);

    this.menuPanel = new Panel({ width: 1.6, height: 1.3, px: 1024, name: 'menu' });
    this.scene.add(this.menuPanel.mesh);
    this.menus = new Menus(this.menuPanel, {
      settings: () => this.settings,
      set: (k, v) => this.setSetting(k, v),
      storage: this.storage,
      isXR: () => this.isXR,
      xrSupported: () => this.xr.supported,
      sound: (n) => this.audio.play(n, null, { volume: 0.5 }),
      actions: this._menuActions(),
    });
    this.tutorial = new Tutorial(this);

    this.state = 'boot';
    this.prevState = null;
    this.level = LEVELS[this.settings.lastLevel] || LEVELS.castle;
    this.env = null;
    this.envId = null;
    this.builtHighContrast = null;
    this.gameTime = 0;
    this.diff = {};
    this.lastStage = 0;
    this.restTimer = 0;
    this.restReminderDue = false;
    this.safetyAccepted = false;
    this.vrSafetyAccepted = false;
    this.quality = 2;
    // ?quality=0|1|2 locks the graphics tier (testing and benchmarking); otherwise it adapts.
    const q = new URLSearchParams(location.search).get('quality');
    this.qualityLocked = q !== null && ['0', '1', '2'].includes(q);
    if (this.qualityLocked) this.quality = Number(q);
    this._perf = { acc: 0, frames: 0, goodTime: 0, fps: 0 };
    this._achievementsOut = [];
    this._lastRestraintToast = -99;
    this._lastPraise = 0;

    this.head = new THREE.Vector3(0, this.settings.eyeHeight, 0);
    this.headQuat = new THREE.Quaternion();
    this.headYaw = 0;
    this.menuAnchor = new THREE.Vector3(0, this.settings.eyeHeight, 0);
    this.menuYaw = 0;
    this._lastTime = 0;

    this._wire();
    this._buildDebugVolumes();
    this.loadLevel(this.level.id);
    this._applyComfort();
    this._resize();
    this.onOverlay = null; // (visible:boolean) => void – landing page control (main.js)

    window.addEventListener('resize', () => this._resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden && !this.isXR) this.pause(); });
    renderer.setAnimationLoop((t, frame) => this._loop(t, frame));
  }

  get isXR() { return !!this.xr.session; }
  get inGame() { return this.state === 'playing' || this.state === 'tutorial'; }

  // --------------------------------------------------------------- wiring
  _wire() {
    const P = this.projectiles;
    P.onShieldBlock = (p, out) => this._onShieldBlock(p, out);
    P.onWeaponHit = (p, out) => this._onWeaponHit(p, out);
    P.onPlayerHit = (p, part) => this._onPlayerHit(p, part);
    P.onAvoid = (p) => this._onAvoid(p);

    const C = this.controllers;
    C.onAnyInput = () => this.audio.unlock();
    C.onSelect = (hand, ray) => this._onSelect(hand, ray);
    C.onPause = () => { if (this.inGame) this.pause(); else if (this.state === 'paused') this.resume(); };
    C.onRemap = () => this.equipment.attach();
    C.desktop.onDebugToggle = () => this.setSetting('debug', !this.settings.debug);
    C.desktop.onSwapHands = () => this.swapHands();

    this.equipment.onWildSwing = () => this._onWildSwing();

    this.xr.onStart = () => {
      this.controllers.setMode('xr');
      this.equipment.attach();
      this.onOverlay?.(false);
      this.audio.unlock();
      this.head.set(0, this.settings.eyeHeight, 0); // XR origin faces -Z
      this.headYaw = 0;
      this.particles.setPixelScale(850);
      if (this.inGame) this.pause();
      else if (this.state === 'paused') this._showPauseMenu();
      else if (!this.vrSafetyAccepted) this.showMenu('safety');
      else this._afterSafety(true);
    };
    this.xr.onEnd = () => {
      this.controllers.setMode('desktop');
      this.equipment.attach();
      if (this.inGame) this.pause();
      this.camera.position.set(0, this.settings.eyeHeight, 0);
      this._resize();
      this.onOverlay?.(true);
    };
    this.xr.onVisibilityChange = (visible) => {
      if (!visible) { if (this.inGame) this.pause(); this.audio.suspend(); }
      else this.audio.resume();
    };
  }

  _menuActions() {
    return {
      safetyAccepted: () => { this.safetyAccepted = true; if (this.isXR) this.vrSafetyAccepted = true; this._afterSafety(true); },
      setupDone: () => {
        this.settings.setupDone = true; this._save();
        if (!this.settings.tutorialDone) this.showMenu('tutorialPrompt'); else this.showMenu('main');
      },
      enterVR: () => this.enterVR(),
      exitVR: () => this.xr.end(),
      quickPlay: () => this.startLevel(this.settings.lastLevel),
      startLevel: (id) => this.startLevel(id),
      startTutorial: () => this.startTutorial(),
      skipTutorial: () => { this.settings.tutorialDone = true; this._save(); this.showMenu('main'); },
      calibrate: () => this.calibrate(),
      resume: () => this.resume(),
      restart: () => this.restart(),
      changeLevel: () => { this.toMainMenu(); this.showMenu('levels'); },
      swapHands: () => this.swapHands(),
      endFromPause: () => this.endFromPause(),
      toMainMenu: () => this.toMainMenu(),
      backToPause: () => this._showPauseMenu(),
      resetRecords: () => { const keep = { ...this.settings }; this.storage.resetAll(); this.settings = keep; this._save(); this.hud.showToast('Records cleared', { seconds: 1.5 }); },
    };
  }

  /** Called by main.js once the player chooses desktop mode on the landing page. */
  startDesktop() {
    this.audio.unlock();
    this.controllers.setMode('desktop');
    this.onOverlay?.(false);
    if (this.state === 'paused') { this._showPauseMenu(); return; }
    this.safetyAccepted = true; // shown on the landing page
    this._afterSafety(true);
  }

  _afterSafety(force = false) {
    if (this.inGame || this.state === 'paused') return;
    if (!force && this.state === 'menu' && this.menus.visible) return;
    if (!this.settings.setupDone) this.showMenu('setup');
    else if (!this.settings.tutorialDone) this.showMenu('tutorialPrompt');
    else this.showMenu('main');
    this.audio.setAmbience(this.level.ambience);
    this.audio.startMusic('menu');
  }

  async enterVR() {
    this.audio.unlock();
    try {
      await this.xr.start();
    } catch (e) {
      console.warn('[xr] failed to start', e);
      this.hud.showToast('Could not start VR', { color: '#ff8a7a' });
      this.onOverlay?.(true, `Could not start VR: ${e?.message || e}`);
    }
  }

  // --------------------------------------------------------------- settings
  _save() { this.storage.saveSettings(this.settings); }

  setSetting(key, value) {
    const prev = this.settings[key];
    this.settings[key] = value;
    switch (key) {
      case 'handedness': this.equipment.setHandedness(value); break;
      case 'musicVolume': case 'sfxVolume': this.audio.setVolumes(this.settings.sfxVolume, this.settings.musicVolume); break;
      case 'vibration': this.haptics.intensity = value; if (value > 0) this.haptics.play('both', 'medium', 1); break;
      case 'shieldSize':
        this.projectiles.clearAll();
        this.equipment.build(this.level, this.settings);
        this.equipment.setVisible(this.inGame);
        break;
      case 'mode': if (!this.isXR) this.settings.eyeHeight = value === 'seated' ? 1.2 : 1.65; break;
      case 'debug': this._applyDebug(); break;
      case 'reducedParticles': case 'reducedIntensity': this._applyComfort(); break;
      case 'highContrast': break; // applied when the next level starts
      default: break;
    }
    if (prev !== value) this._save();
  }

  _applyComfort() {
    const s = this.settings;
    this.particles.scale = (s.reducedParticles ? 0.35 : 1) * (this.quality === 0 ? 0.5 : 1);
    this.hud.reducedIntensity = s.reducedIntensity;
    if (this.env) this.env.setComfort({ reducedIntensity: s.reducedIntensity, reducedParticles: s.reducedParticles });
  }

  _applyDebug() {
    const d = this.settings.debug;
    this.hud.setDebugVisible(d && this.state !== 'boot');
    this.equipment.setDebugVisible(d);
    for (const m of this._debugVolumes) m.visible = d;
  }

  calibrate() {
    if (this.isXR) this.settings.eyeHeight = THREE.MathUtils.clamp(this.head.y, 0.9, 2.2);
    else this.settings.eyeHeight = this.settings.mode === 'seated' ? 1.2 : 1.65;
    this._save();
    this.hud.showToast(`Eye height ${this.settings.eyeHeight.toFixed(2)} m`, { seconds: 1.5, size: 48 });
  }

  swapHands() {
    this.setSetting('handedness', this.settings.handedness === 'right' ? 'left' : 'right');
    this.hud.showToast(`Weapon in ${this.settings.handedness} hand`, { seconds: 1.5, size: 48 });
  }

  // --------------------------------------------------------------- levels
  loadLevel(id) {
    const level = LEVELS[id] || LEVELS.castle;
    const hc = this.settings.highContrast;
    if (this.envId !== level.id) {
      if (this.env) this.env.dispose();
      this.env = buildEnvironment(level.id);
      this.envId = level.id;
      this.scene.add(this.env.group);
      const f = this.env.fog;
      this.scene.fog = new THREE.Fog(f.color, f.near, f.far);
      this.scene.background = new THREE.Color(f.color);
      upgradeToPBR(this.env.group);
      setupShadows(this.env.group);
      this._setupLighting();
      this.env.setQuality(this.quality);
      this.env.onThunder = () => this.audio.play('thunder', [-40, 60, -120], { volume: this.settings.reducedIntensity ? 0.4 : 0.8, ref: 60 });
      this._applyComfort();
    }
    if (this.level !== level || this.builtHighContrast !== hc || !this.equipment.weapon) {
      this.projectiles.clearAll();
      this.projectiles.setLevel(level, { highContrast: hc });
      this.builtHighContrast = hc;
      this.equipment.build(level, this.settings);
    }
    this.projectiles.setEnvironment(this.env);
    this.level = level;
    this.audio.setAmbience(level.ambience);
  }

  /** Sky-derived image-based lighting, exposure and the play-area sun shadow for the current level. */
  _setupLighting() {
    const env = this.env;
    this.renderer.toneMappingExposure = env.exposure || 1;
    // Image-based lighting rendered from the level's own sky, so ambient light matches it.
    const sky = env.group.getObjectByName('sky');
    if (sky) {
      const tmp = new THREE.Scene();
      const probe = new THREE.Mesh(sky.geometry, sky.material);
      probe.scale.setScalar(0.05);
      tmp.add(probe);
      if (this._envRT) this._envRT.dispose();
      this._envRT = this._pmrem.fromScene(tmp, 0.04, 0.1, 100);
      this.scene.environment = this._envRT.texture;
      if ('environmentIntensity' in this.scene) this.scene.environmentIntensity = 0.7;
    }
    env.hemiScale = 0.45; // the environment map now supplies most ambient light
    if (env.hemi) env.hemi.intensity *= env.hemiScale;
    const sun = env.sun;
    if (sun) {
      const dir = sun.position.clone().normalize();
      sun.position.copy(dir.multiplyScalar(40)).add(new THREE.Vector3(0, 1, 0));
      sun.target.position.set(0, 1, 0);
      env.group.add(sun.target);
      const cam = sun.shadow.camera;
      cam.left = -7; cam.right = 7; cam.top = 7; cam.bottom = -7; cam.near = 5; cam.far = 90;
      cam.updateProjectionMatrix();
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.03;
      this._applyShadowQuality();
    }
  }

  _applyShadowQuality() {
    const sun = this.env?.sun;
    if (!sun) return;
    const on = this.quality > 0;
    const size = this.isXR || this.quality < 2 ? 1024 : 2048;
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    sun.castShadow = on;
  }

  startLevel(id, { tutorial = false } = {}) {
    this.audio.unlock();
    if (!tutorial) { this.settings.lastLevel = id; this._save(); }
    this.tutorial.end();
    this.loadLevel(id);
    this.projectiles.clearAll();
    const preset = DIFFICULTY_PRESETS[this.settings.difficulty];
    this.damage.reset();
    this.damage.damageMult = preset.damageMult;
    this.score.reset();
    this.score.restraintMode = !!this.level.restraint;
    this.spawner.reset();
    this.gameTime = 0;
    this.lastStage = 0;
    this.restTimer = 0;
    this.restReminderDue = false;
    getDifficulty(0, this.diff);
    this.state = tutorial ? 'tutorial' : 'playing';
    this.hideMenu();
    this.equipment.setVisible(true);
    this.equipment.resetHistory();
    this._anchorHud();
    this.hud.setVisible(true);
    this.hud.set({ health: 100, maxHealth: 100, time: 0, score: 0, combo: 0, multiplier: 1, difficulty: this.diff.name, tutorial });
    this.audio.startMusic(this.level.music);
    this.audio.setMusicIntensity(0.15);
    if (!tutorial) this.hud.showToast(this.level.name, { seconds: 2.5 });
  }

  startTutorial() {
    this.startLevel('castle', { tutorial: true });
    this.controllers.showPointers(true);
    this.tutorial.start();
  }

  finishTutorial(skipped = false) {
    this.settings.tutorialDone = true;
    this._save();
    this.tutorial.end();
    this.projectiles.clearAll();
    this.state = 'menu';
    this.hud.setVisible(false);
    this.equipment.setVisible(false);
    this.showMenu(skipped ? 'main' : 'tutorialDone');
  }

  restart() {
    if (this.prevState === 'tutorial' && this.state === 'paused') { this.startTutorial(); return; }
    this.startLevel(this.level.id);
  }

  pause() {
    if (!this.inGame) return;
    this.prevState = this.state;
    this.state = 'paused';
    this._showPauseMenu();
    this.tutorial.onEvent('pause');
    this.audio.setMusicIntensity(0);
  }

  _showPauseMenu() {
    this.showMenu('pause', { level: this.level.id, time: this.gameTime, score: this.score.score, reminder: this.restReminderDue, tutorial: this.prevState === 'tutorial' });
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = this.prevState || 'playing';
    this.restReminderDue = false;
    this.hideMenu();
    this.equipment.setVisible(true);
    this.equipment.resetHistory();
    if (this.state === 'tutorial') this.controllers.showPointers(true);
    this.tutorial.onEvent('resume');
  }

  endFromPause() {
    if (this.prevState === 'tutorial') { this.finishTutorial(true); return; }
    this.gameOver(true);
  }

  gameOver(voluntary = false) {
    if (this.state === 'gameover') return;
    this.state = 'gameover';
    const stats = this.score.summary();
    stats.damageTaken = this.damage.totalDamage;
    const res = this.storage.submitRecord(this.level.id, this.settings.difficulty, stats);
    this.projectiles.clearAll();
    this.hud.setVisible(false);
    this.audio.play('damage', null, { volume: 0.6, rate: 0.6 });
    this.audio.startMusic('menu');
    this.showMenu('gameover', {
      stats, best: res.best, newBest: res.isNewBest && stats.score > 0 && !!res.previous, level: this.level.id, voluntary,
      message: res.previous ? `${this.level.name} · ${DIFFICULTY_PRESETS[this.settings.difficulty].label}` : 'First record set for this level and difficulty!',
    });
  }

  toMainMenu() {
    this.tutorial.end();
    this.projectiles.clearAll();
    this.state = 'menu';
    this.hud.setVisible(false);
    this.showMenu('main');
    this.audio.startMusic('menu');
  }

  // --------------------------------------------------------------- menus
  showMenu(screen, params) {
    if (this.state === 'boot') this.state = 'menu';
    this.menuAnchor.set(this.head.x, this.settings.eyeHeight, this.head.z);
    this.menuYaw = this.headYaw;
    this.menuPanel.placeInFront(this.menuAnchor, this.menuYaw, 1.75, -0.05);
    this.menus.show(screen, params);
    this.controllers.showPointers(true);
    this.equipment.setVisible(false);
    this._applyDebug();
  }

  hideMenu() {
    this.menus.hide();
    this.controllers.showPointers(false);
  }

  _anchorHud() {
    this.menuAnchor.set(this.head.x, this.settings.eyeHeight, this.head.z);
    this.menuYaw = this.headYaw;
    this.hud.place(this.menuAnchor, this.menuYaw, this.settings.eyeHeight);
  }

  _rayFrom(ray, outO, outD) {
    if (ray.isObject3D) {
      ray.updateMatrixWorld();
      outO.setFromMatrixPosition(ray.matrixWorld);
      outD.set(0, 0, -1).transformDirection(ray.matrixWorld);
    } else { outO.copy(ray.origin); outD.copy(ray.direction); }
  }

  _onSelect(hand, ray) {
    this.audio.unlock();
    const o = this._selO || (this._selO = new THREE.Vector3());
    const d = this._selD || (this._selD = new THREE.Vector3());
    this._rayFrom(ray, o, d);
    if (this.menus.visible) {
      const hit = this.menuPanel.hitTest(o, d);
      if (hit && hit.id) { this.menus.click(hit.id); if (hand !== 'mouse') this.haptics.play(hand, 'ui', 1); }
      return;
    }
    if (this.tutorial.active && this.tutorial.panel.mesh.visible) {
      const hit = this.tutorial.panel.hitTest(o, d);
      if (hit && hit.id) this.tutorial.click(hit.id);
    }
  }

  _updatePointers() {
    const rays = this.controllers.getPointerRays();
    const panels = [];
    if (this.menus.visible) panels.push(this.menuPanel);
    if (this.tutorial.active && this.tutorial.panel.mesh.visible) panels.push(this.tutorial.panel);
    const hovered = new Map();
    for (const r of rays) {
      let best = null, bestPanel = null;
      for (const p of panels) {
        const h = p.hitTest(r.origin, r.direction);
        if (h && (!best || h.distance < best.distance)) { best = h; bestPanel = p; }
      }
      if (r.line) r.line.scale.z = best ? best.distance : 3;
      if (r.dot) { r.dot.visible = !!best && this.controllers.pointersVisible; if (best) r.dot.position.copy(best.point); }
      if (best && best.id && !hovered.has(bestPanel)) {
        hovered.set(bestPanel, best.id);
        if (bestPanel.hoverId !== best.id && r.hand !== 'mouse') this.haptics.play(r.hand, 'ui', 0.5);
      }
    }
    for (const p of panels) {
      const id = hovered.get(p) || null;
      if (p.setHover(id) && id) this.audio.play('hover', null, { volume: 0.15 });
    }
  }

  // --------------------------------------------------------------- gameplay events
  _onShieldBlock(p, out) {
    const hand = this.equipment.roles.shield;
    const heavy = p.type.heavy || p.type.mass > 1;
    this.haptics.play(hand, out.quality === 'perfect' ? 'perfect' : heavy ? 'heavy' : out.haptic > 0.4 ? 'medium' : 'light', Math.max(0.4, out.haptic));
    if (this.state === 'tutorial') { this.tutorial.onEvent('shieldBlock', { quality: out.quality }); return; }
    this.score.onShieldBlock(out.quality);
    if (out.damageFraction > 0) this._applyDamage(p.type.damage * out.damageFraction, 0.5);
    if (out.quality === 'perfect') this._praise('Perfect Block!');
  }

  _onWeaponHit(p, out) {
    const hand = this.equipment.roles.weapon;
    if (out.result === 'overpowered') {
      this.haptics.play(hand, 'medium', out.haptic);
      if (this.state === 'tutorial') this.tutorial.onEvent('weaponHit', { result: out.result });
      return;
    }
    this.haptics.play(hand, out.result === 'parry' ? 'parry' : out.haptic > 0.5 ? 'medium' : 'light', Math.max(0.4, out.haptic));
    if (this.state === 'tutorial') { this.tutorial.onEvent('weaponHit', { result: out.result }); return; }
    this.score.onWeaponDefence(out.result, { wild: out.wild, destroyed: out.destroy });
    if (out.result === 'parry') this._praise('Parry!');
  }

  _onPlayerHit(p, part) {
    if (this.state === 'tutorial') {
      this.hud.damageFlash(0.3);
      this.tutorial.onEvent('playerHit');
      return;
    }
    this._applyDamage(p.type.damage * (part === 'head' ? 1.2 : 1), 1);
  }

  _applyDamage(amount, strength) {
    const dealt = this.damage.applyDamage(amount, this.gameTime);
    this.score.onDamage(dealt);
    if (dealt > 0) {
      this.hud.damageFlash(strength);
      this.haptics.play('both', 'damage', Math.min(1, 0.4 + dealt / 20));
    }
  }

  _onAvoid() {
    if (this.state === 'tutorial') { this.tutorial.onEvent('avoid'); return; }
    this.score.onAvoid();
  }

  _onWildSwing() {
    if (!this.inGame || this.state === 'tutorial') return;
    this.score.onWildSwing(this.gameTime);
    if (this.level.restraint && this.gameTime - this._lastRestraintToast > 8) {
      this._lastRestraintToast = this.gameTime;
      this.hud.showToast('Stay composed – controlled movements', { color: '#9fd8ff', seconds: 2, size: 46 });
    }
  }

  _praise(text) {
    if (this.gameTime - this._lastPraise < 1.2) return;
    this._lastPraise = this.gameTime;
    this.hud.showToast(text, { seconds: 0.9, size: 56, color: '#ffe08a' });
  }

  _updateGameplay(dt) {
    this.gameTime += dt;
    const d = getDifficulty(this.gameTime, this.diff);
    if (d.stageIndex > this.lastStage) {
      this.lastStage = d.stageIndex;
      if (this.score.onStage(d.stageIndex, d.name)) {
        this.hud.showToast(`${d.name}  +1000`, { seconds: 2.5 });
        this.audio.play('perfect', null, { volume: 0.45, rate: 0.75, detune: 0 });
        setTimeout(() => this.audio.play('perfect', null, { volume: 0.45, rate: 1.0, detune: 0 }), 160);
      }
      this.audio.setMusicIntensity(Math.min(1, 0.15 + d.stageIndex / 10));
    }
    if (!this.score.stats.highestStageName) this.score.onStage(0, d.name);

    const s = this.settings;
    const preset = DIFFICULTY_PRESETS[s.difficulty];
    const reqs = this.spawner.update(dt, this.gameTime, d, {
      types: this.level.projectiles,
      spawn: this.level.spawn,
      anchors: this.env.spawnAnchors,
      anchor: [this.head.x, s.eyeHeight, this.head.z],
      seated: s.mode === 'seated',
      shieldSide: s.handedness === 'right' ? -1 : 1,
      activeThreats: this.projectiles.activeThreats,
      intervalMult: preset.intervalMult / (s.reducedIntensity ? SPAWN.reducedIntensityRateMult : 1),
      speedMult: preset.speedMult * PROJECTILE_SPEED_PRESETS[s.projectileSpeed].mult,
      arc: s.reducedIntensity ? SPAWN.reducedIntensityArc : SPAWN.comfortArc,
      allLobbed: this.level.allLobbed || 0,
    });
    for (const r of reqs) this.projectiles.spawn(r);

    this.projectiles.update(dt, { head: this.head, eyeHeight: s.eyeHeight, seated: s.mode === 'seated', damageEnabled: true });
    this.damage.update(dt, this.gameTime);
    const composure = this.score.update(dt);
    if (composure > 0) this.hud.showToast(`Composure bonus +${composure}`, { color: '#9fd8ff', seconds: 1.8, size: 48 });

    for (const a of this.score.checkAchievements(this._achievementsOut)) {
      this.storage.unlockAchievement(a.id, this.level.id);
      this.hud.showToast(`🏆 ${a.label}!`, { seconds: 3 });
      this.audio.play('ring', null, { volume: 0.5, detune: 0 });
    }

    if (s.restReminders) {
      this.restTimer += dt;
      if (this.restTimer >= COMFORT.restReminderMinutes * 60) {
        this.restTimer = 0;
        this.restReminderDue = true;
        this.hud.showToast('Remember to take a short break', { color: '#9fd8ff', seconds: 5, size: 46 });
      }
    }

    this.hud.set({
      health: this.damage.health, time: this.gameTime, score: this.score.score, combo: this.score.combo,
      multiplier: this.score.multiplier, difficulty: d.name, tutorial: false,
    });
    if (this.damage.dead) this.gameOver(false);
  }

  _updateTutorial(dt) {
    this.projectiles.update(dt, { head: this.head, eyeHeight: this.settings.eyeHeight, seated: this.settings.mode === 'seated', damageEnabled: true });
    this.tutorial.update(dt);
    this.hud.set({ health: 100, time: this.gameTime, score: 0, combo: 0, multiplier: 1, tutorial: true });
    this.gameTime += dt;
    const needsPointer = ['hand', 'height', 'hud'].includes(this.tutorial.name);
    if (this.controllers.pointersVisible !== needsPointer && this.state === 'tutorial') this.controllers.showPointers(needsPointer);
  }

  // --------------------------------------------------------------- frame loop
  _loop(time, frame) {
    const dt = this._lastTime ? Math.min(0.05, Math.max(0, (time - this._lastTime) / 1000)) : 0;
    this._lastTime = time;

    // Head pose
    if (frame && this.isXR) {
      const ref = this.renderer.xr.getReferenceSpace();
      const pose = ref && frame.getViewerPose(ref);
      if (pose) {
        const p = pose.transform.position, q = pose.transform.orientation;
        this.head.set(p.x, p.y, p.z);
        this.headQuat.set(q.x, q.y, q.z, q.w);
      }
    } else {
      this.controllers.updateDesktop(dt, this.settings.eyeHeight, this.settings.handedness, this.inGame);
      this.head.copy(this.camera.position);
      this.headQuat.copy(this.camera.quaternion);
    }
    _fwd.set(0, 0, -1).applyQuaternion(this.headQuat);
    this.headYaw = Math.atan2(-_fwd.x, -_fwd.z);

    this.audio.updateListener(this.head, this.headQuat);
    if (this.state !== 'paused') this.audio.updateAmbience(dt);
    this.controllers.pollButtons();
    if (this.env) this.env.update(dt);

    if (this.menus.visible || this.tutorial.active) this._updatePointers();
    this.equipment.update(dt);

    if (this.state === 'playing') this._updateGameplay(dt);
    else if (this.state === 'tutorial') this._updateTutorial(dt);

    this.particles.update(dt);
    this.hud.update(dt);
    this._updateDebug(dt);
    this._monitorPerformance(dt);
    this.renderer.render(this.scene, this.camera);
  }

  // --------------------------------------------------------------- performance & debug
  _monitorPerformance(dt) {
    if (dt <= 0) return;
    const P = this._perf;
    P.acc += dt; P.frames++;
    if (P.acc < PERFORMANCE.sampleSeconds) return;
    const avg = P.acc / P.frames;
    P.fps = 1 / avg;
    P.acc = 0; P.frames = 0;
    if (this.qualityLocked) return;
    if (avg > PERFORMANCE.downgradeFrameTime && this.quality > 0) this._setQuality(this.quality - 1);
    else if (avg < PERFORMANCE.upgradeFrameTime && this.quality < 2) {
      P.goodTime += PERFORMANCE.sampleSeconds;
      if (P.goodTime >= 12) { P.goodTime = 0; this._setQuality(this.quality + 1); }
    } else P.goodTime = 0;
  }

  _setQuality(q) {
    this.quality = q;
    this._applyComfort();
    if (this.env) this.env.setQuality(q);
    this._applyShadowQuality();
    this.renderer.xr.setFoveation(q === 2 ? 0.5 : 1.0);
    if (this.isXR) this.xr.setTargetFrameRate(q === 2 ? 90 : 72);
    else this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === 2 ? 1.5 : 1));
  }

  _buildDebugVolumes() {
    const mat = new THREE.MeshBasicMaterial({ color: 0xff4488, wireframe: true, transparent: true, opacity: 0.5, depthTest: false });
    this._debugHead = new THREE.Mesh(new THREE.SphereGeometry(PHYSICS.headRadius, 10, 8), mat);
    this._debugTorso = new THREE.Mesh(new THREE.CylinderGeometry(PHYSICS.torsoRadius, PHYSICS.torsoRadius, 1, 10), mat);
    this._debugVolumes = [this._debugHead, this._debugTorso];
    for (const m of this._debugVolumes) { m.visible = false; m.renderOrder = 40; this.scene.add(m); }
  }

  _updateDebug(dt) {
    if (!this.settings.debug) return;
    const h = this.head, s = this.settings;
    const len = s.mode === 'seated' ? PHYSICS.torsoLengthSeated : PHYSICS.torsoLengthStanding;
    const hip = s.eyeHeight - PHYSICS.torsoOffsetBelowEyes - len;
    const top = Math.max(hip + 0.05, h.y - PHYSICS.torsoOffsetBelowEyes);
    this._debugHead.position.copy(h);
    this._debugTorso.position.set(h.x, (top + hip) / 2, h.z + 0.04);
    this._debugTorso.scale.set(1, top - hip, 1);
    if (!this.hud.debug.mesh.visible) return;
    this.hud.place(this.menuAnchor, this.menuYaw, s.eyeHeight);
    const d = this.diff;
    this.hud.updateDebug(dt, [
      `FPS ${this._perf.fps.toFixed(0)}  quality ${this.quality}/2`,
      `State ${this.state}  t=${fmtTime(this.gameTime)}`,
      `Projectiles ${this.projectiles.active.length} (threats ${this.projectiles.activeThreats})`,
      `Particles ${this.particles.activeCount}`,
      `Difficulty ${d.name || '-'} (stage ${d.level || 0})`,
      `Spawn ${d.intervalMin ? `${d.intervalMin.toFixed(2)}-${d.intervalMax.toFixed(2)}s` : '-'} max ${d.maxActive || 0}`,
      `Proj speed avg ${this.projectiles.stats.avgSpeed.toFixed(1)} max ${this.projectiles.stats.maxSpeed.toFixed(1)} m/s`,
      `Health ${this.damage.health.toFixed(0)}  swing ${this.equipment.blade.speed.toFixed(1)} m/s`,
      `Tracking ${this.controllers.trackingStatus()}`,
      `WebXR ${this.xr.status}${this.xr.frameRate ? ` @${this.xr.frameRate}Hz` : ''}`,
    ]);
  }

  _resize() {
    if (this.isXR) return;
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    const px = window.innerHeight * this.renderer.getPixelRatio() * 0.5 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.particles.setPixelScale(px);
  }
}
