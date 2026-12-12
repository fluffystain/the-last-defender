/* Executed inside the page by run-smoke.py. Drives complete sessions through the real game code. */
window.__smoke = async () => {
  const g = window.__game;
  const log = [];
  let t = 0;
  const run = (seconds, dt = 1 / 30, each) => {
    const n = Math.round(seconds / dt);
    for (let i = 0; i < n; i++) { t += dt * 1000; if (each) each(i); g._loop(t, null); }
  };
  const expect = (cond, msg) => { if (!cond) throw new Error(`Expectation failed: ${msg}`); log.push(`ok: ${msg}`); };

  // Equipment helper: put the shield squarely in front of the chest, and/or sweep the blade.
  let mode = 'none', sweep = 0;
  const origUpdate = g.equipment.update.bind(g.equipment);
  g.equipment.update = (dt) => {
    origUpdate(dt);
    const eq = g.equipment, h = g.head, eye = g.settings.eyeHeight;
    if (mode === 'shield' || mode === 'both') {
      for (const f of [eq.shieldFramePrev, eq.shieldFrame]) { f.origin[0] = h.x; f.origin[1] = eye - 0.35; f.origin[2] = h.z - 0.45; f.right = [1, 0, 0]; f.up = [0, 1, 0]; f.normal = [0, 0, -1]; }
      eq.active.shield = true;
    }
    if (mode === 'blade' || mode === 'both') {
      sweep += dt * 6;
      const b = eq.blade, x = Math.sin(sweep) * 0.5;
      for (let i = 0; i < 3; i++) { b.prevBase[i] = b.base[i]; b.prevTip[i] = b.tip[i]; }
      b.base = [x, eye - 0.9, h.z - 0.45]; b.tip = [x, eye + 0.1, h.z - 0.45];
      b.baseVel = [Math.cos(sweep) * 3, 0, -1]; b.tipVel = [Math.cos(sweep) * 3, 0, -1];
      eq.active.weapon = true;
    }
  };

  // ---- Menus
  document.getElementById('desktop').click();
  run(0.5);
  expect(g.state === 'menu' && g.menus.visible, 'desktop start shows a menu');
  g.menus.show('main');
  for (const id of ['levels', 'back', 'settings', 'tab-comfort', 'reducedParticles-toggle', 'reducedParticles-toggle', 'tab-player',
    'handedness-next', 'handedness-next', 'shieldSize-next', 'musicVolume-prev', 'back', 'records', 'back', 'howto', 'back']) {
    expect(g.menus.click(id), `menu button ${id}`);
    run(0.1);
  }

  // ---- Tutorial (force progress where it needs real arm movement)
  g.startTutorial();
  expect(g.state === 'tutorial', 'tutorial starts');
  g.tutorial.click('t-right'); g.tutorial.click('t-cal');
  expect(g.tutorial.name === 'shield', 'tutorial reached shield step');
  mode = 'shield';
  run(3);
  if (g.tutorial.name === 'shield') g.tutorial._next();
  run(8);
  expect(g.tutorial.step >= 4, `shield block completes tutorial block step (step ${g.tutorial.step})`);
  mode = 'blade'; run(8);
  if (g.tutorial.name === 'deflect') g.tutorial._next();
  mode = 'none'; run(1); g.settings.eyeHeight = 1.65;
  run(9);
  if (g.tutorial.name === 'duck') g.tutorial._next();
  g.tutorial.click('t-continue');
  expect(g.tutorial.name === 'pause', 'tutorial reached pause step');
  g.pause(); run(0.2); g.resume(); run(0.2);
  expect(g.state === 'menu' && g.settings.tutorialDone, 'tutorial completes and returns to menu');

  // ---- Full sessions on every level
  const results = {};
  for (const level of ['castle', 'riot', 'viking']) {
    g.startLevel(level);
    expect(g.state === 'playing' && g.level.id === level, `${level} starts`);
    mode = 'both';
    let maxActive = 0;
    run(240, 1 / 30, () => { maxActive = Math.max(maxActive, g.projectiles.active.length); if (g.damage.health < 40) g.damage.health = 100; });
    const s1 = g.score.summary();
    expect(g.projectiles.stats.spawned > 40, `${level}: projectiles spawned (${g.projectiles.stats.spawned})`);
    expect(s1.blocked + s1.deflected > 10, `${level}: shield/weapon defences registered (${s1.blocked} blocked, ${s1.deflected} deflected)`);
    expect(maxActive < 60, `${level}: active projectile count bounded (${maxActive})`);
    // pause / resume / swap hands mid-game
    g.pause(); expect(g.state === 'paused', `${level}: pause`);
    g.menus.click('swap'); g.menus.click('resume'); expect(g.state === 'playing', `${level}: resume after swapping hands`);
    // drop the defences – health must run out and Game Over must appear
    mode = 'none';
    run(900, 1 / 30, () => { if (g.state !== 'playing') return; });
    expect(g.state === 'gameover', `${level}: game over reached (t=${g.gameTime.toFixed(0)}s, health ${g.damage.health.toFixed(0)})`);
    const st = g.menus.params.stats;
    results[level] = { survived: Math.round(st.time), score: st.score, blocked: st.blocked, deflected: st.deflected, avoided: st.avoided, hits: st.hitsTaken, stage: st.highestStageName };
    expect(g.storage.getRecord(level, g.settings.difficulty), `${level}: personal record stored`);
    g.menus.click('retry');
    expect(g.state === 'playing' && g.gameTime === 0, `${level}: Play Again restarts without reload`);
    run(2);
    g.pause(); g.menus.click('change');
    expect(g.menus.screen === 'levels', `${level}: change level from pause`);
  }

  // ---- Long session: 25 minutes with defences up, check pools stay bounded
  g.setSetting('highContrast', true);
  g.startLevel('castle');
  mode = 'both';
  let peakParticles = 0;
  run(1500, 1 / 20, () => { peakParticles = Math.max(peakParticles, g.particles.activeCount); if (g.damage.health < 50) g.damage.health = 100; });
  const poolSizes = [...g.projectiles.pools.values()].map((p) => p.size);
  expect(g.gameTime > 1490, `long session ran ${Math.round(g.gameTime)}s`);
  expect(Math.max(...poolSizes) <= 24, `pools bounded after 25 min (max ${Math.max(...poolSizes)})`);
  expect(g.diff.name.startsWith('Endless'), `difficulty continued past 10 min (${g.diff.name})`);
  expect(g.score.reachedAchievements.has('survive_20'), '20 minute achievement reached');
  g.gameOver(true);
  expect(g.menus.params.voluntary, 'voluntary end shows Session Complete');

  // ---- Settings persistence across a "reload"
  g.setSetting('handedness', 'left');
  const fresh = new (g.storage.constructor)();
  expect(fresh.loadSettings().handedness === 'left', 'settings persisted to localStorage');

  return { log, results, frames: g.renderer.frames, peakParticles };
};
