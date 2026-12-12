/**
 * Spatial 3D audio (Web Audio API, HRTF panning), ambience beds and a small
 * generative music system. The AudioContext must be created/resumed from a user
 * gesture – Game calls `unlock()` from the Enter VR / Play buttons and from
 * every controller trigger press as a safety net.
 */
import { generateSounds } from './synth.js';
import { Music } from './Music.js';

const MAX_VOICES = 24;
const MAX_LOOPS = 6;

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.buffers = {};
    this.voices = 0;
    this.sfxVolume = 0.8;
    this.musicVolume = 0.5;
    this.ambience = [];
    this.loops = new Set();
    this.ready = false;
    this.music = null;
    this._battleTimer = 0;
  }

  /** Create / resume the AudioContext. Safe to call repeatedly. */
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC({ latencyHint: 'interactive' });
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
        this.sfxBus = this.ctx.createGain();
        this.ambBus = this.ctx.createGain();
        this.musicBus = this.ctx.createGain();
        this.sfxBus.connect(this.master); this.ambBus.connect(this.master); this.musicBus.connect(this.master);
        this._buildBuffers();
        this.music = new Music(this.ctx, this.musicBus);
        this.setVolumes(this.sfxVolume, this.musicVolume);
        this.ready = true;
        if (this._pendingAmbience) { const a = this._pendingAmbience; this._pendingAmbience = null; this.setAmbience(a); }
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch (e) {
      console.warn('[audio] unavailable', e);
    }
  }

  get running() { return !!this.ctx && this.ctx.state === 'running'; }

  _buildBuffers() {
    const sr = this.ctx.sampleRate;
    const raw = generateSounds(sr);
    for (const [k, data] of Object.entries(raw)) {
      const b = this.ctx.createBuffer(1, data.length, sr);
      b.copyToChannel(data, 0);
      this.buffers[k] = b;
    }
  }

  setVolumes(sfx, music) {
    this.sfxVolume = sfx; this.musicVolume = music;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfxBus.gain.setTargetAtTime(sfx, t, 0.05);
    this.ambBus.gain.setTargetAtTime(sfx * 0.55, t, 0.05);
    this.musicBus.gain.setTargetAtTime(music * 0.35, t, 0.05);
  }

  /** Update the listener from the head pose (THREE.Vector3 + THREE.Quaternion). */
  updateListener(pos, quat) {
    if (!this.ctx) return;
    const L = this.ctx.listener;
    // forward = (0,0,-1) rotated, up = (0,1,0) rotated
    const { x, y, z, w } = quat;
    const fx = -(2 * (x * z + w * y)), fy = -(2 * (y * z - w * x)), fz = -(1 - 2 * (x * x + y * y));
    const ux = 2 * (x * y - w * z), uy = 1 - 2 * (x * x + z * z), uz = 2 * (y * z + w * x);
    if (L.positionX) {
      L.positionX.value = pos.x; L.positionY.value = pos.y; L.positionZ.value = pos.z;
      L.forwardX.value = fx; L.forwardY.value = fy; L.forwardZ.value = fz;
      L.upX.value = ux; L.upY.value = uy; L.upZ.value = uz;
    } else {
      L.setPosition(pos.x, pos.y, pos.z);
      L.setOrientation(fx, fy, fz, ux, uy, uz);
    }
  }

  _panner(x, y, z, ref = 2, rolloff = 1) {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = ref;
    p.rolloffFactor = rolloff;
    p.maxDistance = 200;
    if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; }
    else p.setPosition(x, y, z);
    return p;
  }

  /**
   * Play a one-shot. position: {x,y,z} | [x,y,z] | null (non-spatial)
   */
  play(name, position = null, { volume = 1, rate = 1, ref = 2, bus = 'sfx', detune = 0.06 } = {}) {
    if (!this.ready || !this.running) return;
    const buf = this.buffers[name];
    if (!buf || this.voices >= MAX_VOICES) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * detune);
    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(g);
    let node = g;
    if (position) {
      const x = position.x ?? position[0], y = position.y ?? position[1], z = position.z ?? position[2];
      const p = this._panner(x, y, z, ref);
      g.connect(p); node = p;
    }
    node.connect(bus === 'amb' ? this.ambBus : this.sfxBus);
    this.voices++;
    src.onended = () => { this.voices--; try { node.disconnect(); g.disconnect(); } catch { /* */ } };
    src.start();
  }

  /** Attach a looping spatial sound to a moving object. Returns a handle or null. */
  startLoop(name, position, volume = 1, rate = 1) {
    if (!this.ready || !this.running || this.loops.size >= MAX_LOOPS) return null;
    const buf = this.buffers[name];
    if (!buf) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = buf; src.loop = true; src.playbackRate.value = rate;
    src.loopStart = 0; src.loopEnd = buf.duration;
    const g = this.ctx.createGain(); g.gain.value = 0;
    g.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.05);
    const p = this._panner(position.x ?? position[0], position.y ?? position[1], position.z ?? position[2], 1.5, 1.4);
    src.connect(g); g.connect(p); p.connect(this.sfxBus);
    src.start(this.ctx.currentTime, Math.random() * buf.duration);
    const handle = { src, g, p };
    this.loops.add(handle);
    return handle;
  }

  moveLoop(h, x, y, z) {
    if (!h) return;
    if (h.p.positionX) { h.p.positionX.value = x; h.p.positionY.value = y; h.p.positionZ.value = z; }
    else h.p.setPosition(x, y, z);
  }

  stopLoop(h) {
    if (!h || !this.loops.has(h)) return;
    this.loops.delete(h);
    try {
      h.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      h.src.stop(this.ctx.currentTime + 0.2);
      h.src.onended = () => { try { h.p.disconnect(); h.g.disconnect(); } catch { /* */ } };
    } catch { /* */ }
  }

  stopAllLoops() { for (const h of [...this.loops]) this.stopLoop(h); }

  /** Ambience beds for an environment: list of loop names (wind, ocean, crowd, city, battle). */
  setAmbience(names) {
    if (!this.ready) { this._pendingAmbience = names; return; }
    for (const a of this.ambience) {
      try { a.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4); a.src.stop(this.ctx.currentTime + 1.5); } catch { /* */ }
    }
    this.ambience = [];
    this.battleAmbience = names.includes('battle');
    this.sirenAmbience = names.includes('city');
    for (const n of names) {
      const buf = this.buffers[`${n}Loop`];
      if (!buf) continue;
      const src = this.ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const g = this.ctx.createGain(); g.gain.value = 0;
      g.gain.setTargetAtTime(n === 'crowd' ? 0.6 : 0.8, this.ctx.currentTime, 0.8);
      // Wide stereo bed: slightly offset in space
      const p = this._panner(n === 'ocean' ? 0 : 6, 2, -10, 20, 0);
      src.connect(g); g.connect(p); p.connect(this.ambBus);
      src.start(0, Math.random() * buf.duration);
      this.ambience.push({ src, g });
    }
  }

  /** Occasional distant one-shots (battle clangs, shouts, sirens). Called every frame. */
  updateAmbience(dt) {
    if (!this.running) return;
    this._battleTimer -= dt;
    if (this._battleTimer > 0) return;
    this._battleTimer = 1.5 + Math.random() * 4;
    const ang = (Math.random() - 0.5) * 2.4, d = 40 + Math.random() * 50;
    const pos = [Math.sin(ang) * d, -5, -Math.cos(ang) * d];
    if (this.battleAmbience) {
      if (Math.random() < 0.6) this.play('clang', pos, { volume: 0.25, rate: 0.8 + Math.random() * 0.4, ref: 6, bus: 'amb' });
      else this.play('battleShout', pos, { volume: 0.35, rate: 0.8 + Math.random() * 0.3, ref: 8, bus: 'amb' });
    } else if (this.sirenAmbience && Math.random() < 0.08) {
      this.play('siren', [60, 5, 80], { volume: 0.12, ref: 10, bus: 'amb' });
    }
  }

  startMusic(theme) { if (this.music) this.music.start(theme); }
  stopMusic() { if (this.music) this.music.stop(); }
  setMusicIntensity(v) { if (this.music) this.music.intensity = v; }

  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); }
}
