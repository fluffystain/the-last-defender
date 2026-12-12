/**
 * Procedural sound synthesis. Every sound effect, loop and musical voice in the
 * game is generated from maths at start-up – no audio files to license or load.
 */

const TAU = Math.PI * 2;

export function makeNoise(n, seed = 1) {
  let s = seed >>> 0 || 1;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) { s = (s * 1664525 + 1013904223) >>> 0; out[i] = s / 2147483648 - 1; }
  return out;
}

/** RBJ biquad filter applied in place. type: 'lowpass' | 'highpass' | 'bandpass' */
export function biquad(data, sr, type, freq, q = 0.707) {
  const w0 = TAU * freq / sr, cos = Math.cos(w0), alpha = Math.sin(w0) / (2 * q);
  let b0, b1, b2;
  const a0 = 1 + alpha, a1 = -2 * cos, a2 = 1 - alpha;
  if (type === 'lowpass') { b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2; }
  else if (type === 'highpass') { b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2; }
  else { b0 = alpha; b1 = 0; b2 = -alpha; }
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    data[i] = y;
  }
  return data;
}

function normalize(d, peak = 0.9) {
  let m = 0;
  for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
  if (m > 0) for (let i = 0; i < d.length; i++) d[i] *= peak / m;
  return d;
}

const env = (t, attack, decay) => (t < attack ? t / attack : Math.exp(-(t - attack) / decay));

/** Inharmonic struck metal (sword clang, perfect-block bell). */
function metal(sr, dur, f0, ratios, decays, noiseAmt = 0.3, seed = 2) {
  const n = Math.floor(sr * dur), d = new Float32Array(n), nz = makeNoise(n, seed);
  biquad(nz, sr, 'highpass', 2000);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let v = 0;
    for (let k = 0; k < ratios.length; k++) v += Math.sin(TAU * f0 * ratios[k] * t) * Math.exp(-t / decays[k]) / (k + 1);
    v += nz[i] * noiseAmt * Math.exp(-t / 0.015);
    d[i] = v * env(t, 0.001, dur);
  }
  return normalize(d);
}

/** Damped thump with filtered noise (wood, shields, soft objects). */
function thump(sr, dur, f0, fDrop, noiseFreq, noiseAmt, decay, seed = 3) {
  const n = Math.floor(sr * dur), d = new Float32Array(n), nz = makeNoise(n, seed);
  biquad(nz, sr, 'bandpass', noiseFreq, 1.2);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const f = f0 * (1 + fDrop * Math.exp(-t / 0.02));
    ph += TAU * f / sr;
    d[i] = (Math.sin(ph) * Math.exp(-t / decay) + nz[i] * noiseAmt * Math.exp(-t / (decay * 0.6))) * env(t, 0.001, dur);
  }
  return normalize(d);
}

function noiseBurst(sr, dur, type, freq, q, attack, decay, seed = 4) {
  const n = Math.floor(sr * dur), d = makeNoise(n, seed);
  biquad(d, sr, type, freq, q);
  for (let i = 0; i < n; i++) d[i] *= env(i / sr, attack, decay);
  return normalize(d);
}

function whoosh(sr, dur, seed = 5) {
  const n = Math.floor(sr * dur), d = makeNoise(n, seed);
  // time-varying one-pole lowpass sweeping up then down
  let y = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const k = 0.02 + 0.25 * Math.sin(Math.PI * t);
    y += k * (d[i] - y);
    d[i] = y * Math.sin(Math.PI * t);
  }
  return normalize(d, 0.7);
}

function pluck(sr, dur, freq, seed = 6) {
  const n = Math.floor(sr * dur), d = new Float32Array(n);
  const period = Math.max(2, Math.round(sr / freq));
  const buf = makeNoise(period, seed);
  for (let i = 0; i < n; i++) {
    const j = i % period;
    const v = buf[j];
    buf[j] = 0.5 * (v + buf[(j + 1) % period]) * 0.996;
    d[i] = v;
  }
  const wh = noiseBurst(sr, dur, 'bandpass', 1800, 1, 0.005, 0.08, seed + 1);
  for (let i = 0; i < n; i++) d[i] = d[i] * 0.8 + wh[i] * 0.4;
  return normalize(d, 0.8);
}

/** Seamless loop: generate then crossfade the tail into the head. */
function makeLoop(sr, dur, gen) {
  const n = Math.floor(sr * dur), fade = Math.floor(sr * 0.5);
  const d = gen(n + fade);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = d[i];
  for (let i = 0; i < fade; i++) { const f = i / fade; out[i] = d[i] * f + d[n + i] * (1 - f); }
  return out;
}

function brown(n, seed) {
  const w = makeNoise(n, seed), d = new Float32Array(n);
  let y = 0;
  for (let i = 0; i < n; i++) { y = (y + 0.02 * w[i]) / 1.02; d[i] = y; }
  return normalize(d, 0.9);
}

/** Generates all sound buffers as Float32Arrays at the given sample rate. */
export function generateSounds(sr) {
  const S = {};
  S.clang = metal(sr, 0.9, 520, [1, 2.76, 5.4, 8.93], [0.5, 0.3, 0.18, 0.1], 0.5, 11);
  S.perfect = metal(sr, 1.4, 880, [1, 2.0, 3.01, 4.2], [0.9, 0.6, 0.4, 0.25], 0.1, 12);
  S.ring = metal(sr, 1.0, 1320, [1, 1.5, 2.0], [0.5, 0.4, 0.3], 0.05, 13);
  S.woodShield = thump(sr, 0.35, 140, 1.5, 900, 0.8, 0.07, 14);
  S.woodHeavy = thump(sr, 0.6, 80, 2, 500, 1.0, 0.14, 15);
  S.riotShield = thump(sr, 0.35, 220, 1, 1600, 0.5, 0.05, 16);
  S.knock = thump(sr, 0.25, 320, 0.8, 2200, 0.6, 0.035, 17);
  S.thunk = thump(sr, 0.35, 180, 1.2, 1200, 0.9, 0.06, 18);
  S.stone = noiseBurst(sr, 0.3, 'bandpass', 2500, 1.4, 0.001, 0.05, 19);
  S.stoneHeavy = thump(sr, 0.7, 60, 2, 700, 1.2, 0.18, 20);
  S.tin = metal(sr, 0.35, 1150, [1, 2.43, 4.1, 6.9], [0.12, 0.08, 0.05, 0.03], 0.6, 21);
  S.plastic = thump(sr, 0.2, 420, 0.5, 3000, 0.7, 0.025, 22);
  S.splat = noiseBurst(sr, 0.35, 'lowpass', 900, 0.7, 0.002, 0.07, 23);
  S.paper = noiseBurst(sr, 0.2, 'highpass', 2500, 0.7, 0.002, 0.04, 24);
  S.ball = thump(sr, 0.2, 200, 0.6, 800, 0.3, 0.04, 25);
  S.soft = thump(sr, 0.22, 150, 0.6, 600, 0.5, 0.04, 26);
  S.embed = thump(sr, 0.25, 220, 2, 1800, 1.0, 0.03, 27);
  S.splash = noiseBurst(sr, 0.8, 'lowpass', 1800, 0.6, 0.01, 0.2, 28);
  S.whoosh = whoosh(sr, 0.5, 29);
  S.throw = whoosh(sr, 0.35, 30);
  S.twang = pluck(sr, 0.4, 98, 31);
  S.crossbow = pluck(sr, 0.3, 160, 32);
  S.sling = whoosh(sr, 0.3, 33);
  S.catapult = thump(sr, 0.8, 55, 1.5, 300, 1.2, 0.22, 34);
  S.damage = thump(sr, 0.4, 70, 0.5, 300, 0.4, 0.12, 35);
  S.click = metal(sr, 0.08, 1800, [1, 2.1], [0.02, 0.01], 0.2, 36);
  S.hover = metal(sr, 0.05, 2400, [1], [0.01], 0.05, 37);
  S.thunder = (() => {
    const n = Math.floor(sr * 4), d = brown(n, 38);
    for (let i = 0; i < n; i++) { const t = i / sr; d[i] *= env(t, 0.08, 1.2) * (0.7 + 0.3 * Math.sin(t * 7)); }
    return normalize(d);
  })();
  S.whistleLoop = makeLoop(sr, 1.0, (n) => {
    const d = makeNoise(n, 39); biquad(d, sr, 'bandpass', 2600, 6); biquad(d, sr, 'bandpass', 2600, 4); return normalize(d, 0.6);
  });
  S.windLoop = makeLoop(sr, 8, (n) => {
    const d = brown(n, 40); biquad(d, sr, 'lowpass', 700);
    for (let i = 0; i < n; i++) d[i] *= 0.6 + 0.4 * Math.sin(i / sr * TAU * 0.125 + Math.sin(i / sr * 0.9));
    return normalize(d, 0.7);
  });
  S.oceanLoop = makeLoop(sr, 8, (n) => {
    const d = brown(n, 41); const w = makeNoise(n, 42); biquad(w, sr, 'lowpass', 1200);
    for (let i = 0; i < n; i++) { const sw = 0.5 + 0.5 * Math.sin(i / sr * TAU * 0.25); d[i] = d[i] * 0.6 + w[i] * 0.4 * sw * sw; }
    return normalize(d, 0.75);
  });
  S.crowdLoop = makeLoop(sr, 6, (n) => {
    const out = new Float32Array(n);
    for (let v = 0; v < 6; v++) {
      const d = makeNoise(n, 50 + v);
      biquad(d, sr, 'bandpass', 380 + v * 90, 3);
      const rate = 2.5 + v * 0.7;
      for (let i = 0; i < n; i++) out[i] += d[i] * Math.max(0, Math.sin(i / sr * TAU * rate + v * 1.7)) ** 2;
    }
    biquad(out, sr, 'lowpass', 1800);
    return normalize(out, 0.6);
  });
  S.cityLoop = makeLoop(sr, 6, (n) => {
    const d = brown(n, 60);
    biquad(d, sr, 'lowpass', 250);
    for (let i = 0; i < n; i++) d[i] += Math.sin(i / sr * TAU * 60) * 0.05;
    return normalize(d, 0.6);
  });
  S.battleShout = noiseBurst(sr, 1.2, 'bandpass', 700, 2.5, 0.2, 0.4, 61);
  S.siren = (() => {
    const n = Math.floor(sr * 3), d = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / sr; const f = 650 + 250 * Math.sin(t * TAU * 0.5); ph += TAU * f / sr; d[i] = Math.sin(ph) * env(t, 0.5, 1.6) * 0.5; }
    return d;
  })();
  return S;
}
