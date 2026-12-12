/**
 * Subtle generative background music using a look-ahead scheduler.
 * Each level has its own mode, tempo and instrumentation; drum density follows
 * gameplay intensity.
 */
const THEMES = {
  menu:   { bpm: 70,  root: 50, scale: [0, 2, 3, 5, 7, 8, 10], chords: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 2]], wave: 'triangle', drum: 0.0, bass: 'sine' },
  castle: { bpm: 88,  root: 50, scale: [0, 2, 3, 5, 7, 9, 10], chords: [[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-5, -1, 2]], wave: 'sawtooth', drum: 1.0, bass: 'triangle' },
  riot:   { bpm: 100, root: 45, scale: [0, 3, 5, 7, 10],       chords: [[0, 3, 7], [0, 5, 8], [-2, 3, 7], [-4, 0, 3]],  wave: 'square',   drum: 0.8, bass: 'square' },
  viking: { bpm: 76,  root: 43, scale: [0, 2, 3, 5, 7, 8, 10], chords: [[0, 7, 12], [-2, 5, 10], [-4, 3, 8], [-5, 2, 7]], wave: 'sawtooth', drum: 1.3, bass: 'sawtooth' },
};

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class Music {
  constructor(ctx, out) {
    this.ctx = ctx;
    this.out = out;
    this.theme = null;
    this.intensity = 0.2;
    this.timer = null;
    this.step = 0;
    this.nextTime = 0;
  }

  start(name) {
    const theme = THEMES[name] || THEMES.menu;
    if (this.theme === theme && this.timer) return;
    this.stop();
    this.theme = theme;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this._schedule(), 100);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  _schedule() {
    if (this.ctx.state !== 'running') return;
    const th = this.theme;
    const sixteenth = 60 / th.bpm / 4;
    while (this.nextTime < this.ctx.currentTime + 0.3) {
      const s = this.step;
      const bar = Math.floor(s / 16);
      const chord = th.chords[bar % th.chords.length];
      if (s % 32 === 0) for (const n of chord) this._pad(mtof(th.root + 12 + n), this.nextTime, sixteenth * 32, th.wave);
      if (s % 8 === 0) this._bass(mtof(th.root + chord[0] - 12), this.nextTime, sixteenth * 6, th.bass);
      const I = this.intensity * th.drum;
      if (th.drum > 0) {
        if (s % 8 === 0) this._drum(this.nextTime, 0.55, 58);
        if (I > 0.35 && s % 8 === 4) this._drum(this.nextTime, 0.3, 75);
        if (I > 0.6 && s % 4 === 2) this._drum(this.nextTime, 0.18, 95);
        if (I > 0.8 && s % 2 === 1) this._tick(this.nextTime, 0.05);
      }
      if (I > 0.25 && s % 4 === 0 && Math.random() < 0.35) {
        const deg = th.scale[(Math.random() * th.scale.length) | 0];
        this._pluck(mtof(th.root + 24 + deg), this.nextTime, sixteenth * 3);
      }
      this.nextTime += sixteenth;
      this.step++;
    }
  }

  _env(g, t, a, d, peak) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  _pad(f, t, dur, wave) {
    const c = this.ctx;
    const o1 = c.createOscillator(), o2 = c.createOscillator();
    o1.type = o2.type = wave;
    o1.frequency.value = f; o2.frequency.value = f * 1.004;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 650;
    const g = c.createGain();
    o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(this.out);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05, t + dur * 0.3);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o1.start(t); o2.start(t); o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }

  _bass(f, t, dur, wave) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
    o.type = wave; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 300;
    o.connect(lp); lp.connect(g); g.connect(this.out);
    this._env(g, t, 0.02, dur, 0.12);
    o.start(t); o.stop(t + dur + 0.1);
  }

  _drum(t, vol, f0) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0 * 2.2, t);
    o.frequency.exponentialRampToValueAtTime(f0, t + 0.08);
    o.connect(g); g.connect(this.out);
    this._env(g, t, 0.005, 0.35, vol);
    o.start(t); o.stop(t + 0.45);
  }

  _tick(t, vol) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), hp = c.createBiquadFilter();
    o.type = 'square'; o.frequency.value = 6000; hp.type = 'highpass'; hp.frequency.value = 5000;
    o.connect(hp); hp.connect(g); g.connect(this.out);
    this._env(g, t, 0.001, 0.03, vol);
    o.start(t); o.stop(t + 0.05);
  }

  _pluck(f, t, dur) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    o.connect(g); g.connect(this.out);
    this._env(g, t, 0.005, dur, 0.05);
    o.start(t); o.stop(t + dur + 0.05);
  }
}
