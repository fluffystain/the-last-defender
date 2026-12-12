/**
 * Local persistence for settings, personal records and achievements.
 * Uses localStorage when available, falling back to memory (e.g. private mode).
 */
import { sanitizeSettings } from './Settings.js';

const KEYS = { settings: 'tld.settings.v1', records: 'tld.records.v1', achievements: 'tld.achievements.v1' };

export function memoryBackend() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

export function defaultBackend() {
  try {
    const ls = globalThis.localStorage;
    const probe = '__tld_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return memoryBackend();
  }
}

export class Storage {
  constructor(backend = defaultBackend()) {
    this.backend = backend;
  }
  _read(key, fallback) {
    try {
      const raw = this.backend.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }
  _write(key, value) {
    try { this.backend.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  }

  hasSettings() { return this._read(KEYS.settings, null) !== null; }
  loadSettings() { return sanitizeSettings(this._read(KEYS.settings, null)); }
  saveSettings(s) { return this._write(KEYS.settings, sanitizeSettings(s)); }

  allRecords() { return this._read(KEYS.records, {}); }
  getRecord(level, difficulty) {
    return this.allRecords()[`${level}:${difficulty}`] || null;
  }
  /**
   * Store a result if it beats the personal best (by score, tie-broken by time).
   * @returns {{isNewBest:boolean, best:object}}
   */
  submitRecord(level, difficulty, result) {
    const all = this.allRecords();
    const key = `${level}:${difficulty}`;
    const prev = all[key];
    const entry = {
      score: Math.round(result.score), time: result.time, longestCombo: result.longestCombo,
      successRate: result.successRate, highestStageName: result.highestStageName || '',
      date: new Date().toISOString().slice(0, 10), games: (prev?.games || 0) + 1,
    };
    const isNewBest = !prev || entry.score > prev.score || (entry.score === prev.score && entry.time > prev.time);
    const best = isNewBest ? entry : { ...prev, games: entry.games, longestTime: Math.max(prev.longestTime || prev.time, entry.time) };
    if (isNewBest) best.longestTime = Math.max(prev?.longestTime || 0, entry.time);
    all[key] = best;
    this._write(KEYS.records, all);
    return { isNewBest, best, previous: prev || null };
  }

  getAchievements() { return this._read(KEYS.achievements, {}); }
  unlockAchievement(id, level) {
    const a = this.getAchievements();
    if (a[id]) return false;
    a[id] = { level, date: new Date().toISOString().slice(0, 10) };
    this._write(KEYS.achievements, a);
    return true;
  }
  resetAll() {
    for (const k of Object.values(KEYS)) { try { this.backend.removeItem(k); } catch { /* ignore */ } }
  }
}
