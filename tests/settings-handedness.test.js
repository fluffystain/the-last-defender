import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, sanitizeSettings, cycleOption, handRoles, assignControllerIndices } from '../src/core/Settings.js';
import { Storage, memoryBackend } from '../src/core/Storage.js';

test('weapon is always in the dominant hand, shield in the other', () => {
  assert.deepEqual(handRoles('right'), { weapon: 'right', shield: 'left' });
  assert.deepEqual(handRoles('left'), { weapon: 'left', shield: 'right' });
});

test('controller index mapping follows reported handedness, regardless of index order', () => {
  assert.deepEqual(assignControllerIndices(['left', 'right'], 'right'), { weapon: 1, shield: 0 });
  assert.deepEqual(assignControllerIndices(['right', 'left'], 'right'), { weapon: 0, shield: 1 });
  assert.deepEqual(assignControllerIndices(['right', 'left'], 'left'), { weapon: 1, shield: 0 });
  // Only one controller connected
  assert.deepEqual(assignControllerIndices(['right', null], 'right'), { weapon: 0, shield: -1 });
  // Unknown handedness falls back to index order
  assert.deepEqual(assignControllerIndices(['none', 'none'], 'left'), { weapon: 0, shield: 1 });
});

test('settings sanitisation rejects invalid values', () => {
  const s = sanitizeSettings({ handedness: 'both', musicVolume: 7, sfxVolume: 0.3, eyeHeight: 5, highContrast: 'yes', difficulty: 'hard', junk: 1 });
  assert.equal(s.handedness, 'right');
  assert.equal(s.musicVolume, 1);
  assert.equal(s.sfxVolume, 0.3);
  assert.equal(s.eyeHeight, 2.2);
  assert.equal(s.highContrast, false);
  assert.equal(s.difficulty, 'hard');
  assert.equal('junk' in s, false);
  assert.deepEqual(sanitizeSettings(null), { ...DEFAULT_SETTINGS });
});

test('cycling options wraps around', () => {
  assert.equal(cycleOption('handedness', 'right', 1), 'left');
  assert.equal(cycleOption('handedness', 'left', 1), 'right');
  assert.equal(cycleOption('shieldSize', 'small', -1), 'large');
});

test('settings persist through storage and survive corrupt data', () => {
  const backend = memoryBackend();
  const st = new Storage(backend);
  assert.equal(st.hasSettings(), false);
  st.saveSettings({ ...DEFAULT_SETTINGS, handedness: 'left', vibration: 0.2 });
  const again = new Storage(backend).loadSettings();
  assert.equal(again.handedness, 'left');
  assert.equal(again.vibration, 0.2);
  backend.setItem('tld.settings.v1', '{not json');
  assert.deepEqual(new Storage(backend).loadSettings(), { ...DEFAULT_SETTINGS });
});

test('personal bests are stored per level and difficulty', () => {
  const st = new Storage(memoryBackend());
  const r1 = st.submitRecord('castle', 'normal', { score: 5000, time: 200, longestCombo: 10, successRate: 0.8 });
  assert.equal(r1.isNewBest, true);
  const r2 = st.submitRecord('castle', 'normal', { score: 3000, time: 400, longestCombo: 4, successRate: 0.7 });
  assert.equal(r2.isNewBest, false);
  assert.equal(st.getRecord('castle', 'normal').score, 5000);
  assert.equal(st.getRecord('castle', 'normal').games, 2);
  assert.equal(st.getRecord('castle', 'hard'), null);
  st.submitRecord('riot', 'normal', { score: 100, time: 10, longestCombo: 1, successRate: 1 });
  assert.equal(st.getRecord('riot', 'normal').score, 100);
  assert.equal(st.unlockAchievement('survive_1', 'castle'), true);
  assert.equal(st.unlockAchievement('survive_1', 'riot'), false);
});
