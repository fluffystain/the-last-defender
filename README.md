# The Last Defender

A stationary VR survival-defence game for **Meta Quest 3**, built with WebXR and Three.js.
It runs in the Quest Browser straight from GitHub Pages, with no sideloading, app store or paid software.

Hold a shield in one hand and a weapon in the other. Block, deflect, parry and duck to survive
endless, smoothly escalating waves of incoming projectiles across three environments:

| Level | Setting | Equipment | Incoming |
|---|---|---|---|
| **Siege of the Castle** | Stone battlements above a besieging army: towers, banners, trebuchets, smoke, woodland, mountains | Medieval sword + heraldic wood-and-steel shield | Arrows, flaming arrows, crossbow bolts, stones, large rocks, wooden debris, spears, siege fragments |
| **Hold the Line** | A fictional city street at dusk: shops, police vehicles, barriers, streetlights, an anonymous stylised crowd | Police baton + transparent riot shield | Tennis balls, bottles, newspapers, cans, tomatoes, potatoes, wood, street debris, rocks |
| **Viking Storm** | A longship in a stormy fjord: flowing sea, passing cliffs, rowing oars, rival longships, mist, rain, lightning | Viking axe + round painted shield | Arrows, throwing axes, spears, stones, debris, broken oars, small barrels |

Everything you see and hear is generated procedurally (textures, models, sound effects and music),
so the repository contains no binary assets and nothing to license.

---

## Quick start: publish to GitHub Pages and play on Quest 3

1. **Create the repository.** On github.com click **New repository**, name it `the-last-defender`,
   make it **Public**, and create it with no README.
2. **Upload the files.** Either:
   - *Web upload:* open the new repo, click **Add file → Upload files**, drag in **the contents** of this
     folder (including the hidden `.github` folder and `.nojekyll`), then **Commit changes**.
     Tip: on macOS press `Cmd+Shift+.` in Finder to show hidden files.
   - *Git:*
     ```bash
     cd the-last-defender
     git init -b main
     git add .
     git commit -m "The Last Defender"
     git remote add origin https://github.com/USERNAME/the-last-defender.git
     git push -u origin main
     ```
3. **Turn on Pages.** In the repo go to **Settings → Pages → Build and deployment → Source** and choose
   **GitHub Actions**.
4. **Wait for the deploy.** Open the **Actions** tab. The *Deploy to GitHub Pages* workflow runs the unit
   tests, checks every asset path and publishes the site. It takes about a minute. If it ran before you
   enabled Pages, click **Run workflow** (or push any change).
5. **Play.** Put on the Quest 3, open the **Meta Quest Browser** and go to
   `https://USERNAME.github.io/the-last-defender/`.
   Select **Enter VR**, accept the prompt, read the safety panel and select **I'm Ready**.
   - Tip: bookmark the page in the Quest Browser, or type the address on your phone in the Meta Horizon
     app's browser and send it to the headset.

> HTTPS matters: WebXR only works on secure origins. GitHub Pages is always HTTPS.

---

## How to play

- **Weapon** in your dominant hand, **shield** in the other. They're permanently attached, so there's no grip to hold.
- **Block:** hold the shield square to the threat. Centred, square blocks are **Perfect Blocks**.
  Edge hits are partial, and heavy objects can push some damage through.
- **Deflect / parry:** a short, controlled swing *into* small objects. Swings in the ideal speed band,
  directed at the object and made with the blade (not the hilt), are **Parries**. Wild flailing deflects
  but scores no parry. In *Hold the Line* it scores nothing and breaks your composure bonus.
- **Heavy objects** (rocks, barrels, oars, siege fragments) overpower weak swings, so use the shield.
- **Avoid:** duck or lean to let objects pass close by; near misses score.
- **Combo multiplier:** consecutive successful defences without being hit raise the multiplier up to ×4.
- **Pause:** **B** or **Y**, or click a thumbstick. The game also pauses automatically when the headset
  loses focus (the Quest menu, taking the headset off).
- **Menus:** point a controller and pull the trigger.

Health starts at 100. Every projectile damages at most once, a short cooldown stops clusters from
ending the game instantly, and health regenerates slowly after a few seconds without being hit.
The game is endless. It continues beyond ten minutes until you run out of health or choose
**End Game** from the pause menu.

### Difficulty curve (default)

| Time | Stage | What happens |
|---|---|---|
| 0–30 s | Very Easy | One slow, clearly visible projectile every 4–6 s |
| 30–60 s | Easy | Slightly faster, every 3–5 s |
| 1–2 min | Easy–Moderate | More object types and trajectories |
| 2–3 min | Moderate | Occasional pairs |
| 3–4 min | Moderate | More variation in height, direction and speed |
| 4–5 min | Challenging | More frequent, heavier objects |
| 5–6 min | Challenging | Mixed combinations, occasional triples |
| 6–7 min | Hard | Shorter reaction times |
| 7–8 min | Very Hard | Multiple simultaneous threats |
| 8–9 min | Expert | Sustained defence |
| 9–10 min | Extreme | Intense but physically achievable |
| 10+ min | Endless *n* | Slow ramp to hard fairness limits |

Values are interpolated between keyframes, so there are no sudden jumps. The spawner enforces fairness:
a minimum reaction time for every projectile, minimum spacing between separate threats, groups that come
from one direction, no heavy objects in groups, a minimum spawn distance of 12 m, and a forward-facing
comfort arc.

---

## Settings, comfort and accessibility

Set in **Player Setup** (first launch) or **Settings**:

- Left- or right-handed (also **Swap Hands** in the pause menu, or **H** on desktop)
- Standing or seated mode, and eye-height calibration
- Shield size (small / medium / large)
- Starting difficulty (Easy / Normal / Hard)
- Music volume, sound-effects volume, controller vibration (0 turns vibration off)
- Projectile speed (slow / normal / fast)
- Reduced particle effects
- Reduced intensity mode: fewer projectiles, narrower arc, no flashing lights or lightning flashes
- High-contrast projectiles: bright unlit colours and glow halos (magenta marks heavy objects)
- Rest reminders (every 15 minutes of play)
- Debug overlay

Comfort design: no locomotion, no forced camera movement, no camera shake, and the player's reference
frame never moves. On the Viking ship, travel is shown by the world flowing past, never by rocking you.
Emergency lights flash slowly, and lightning is brief and can be turned off. Threats come from a
forward arc by default. You never need to step back, run or jump. The game does not touch the Quest
Guardian or system safety features.

Settings, personal bests (per level **and** difficulty) and achievements (survive 1, 3, 5, 10, 15, 20 and
30 minutes) are saved in the browser's `localStorage`.

---

## Local development

The game is plain ES modules and needs **no build step**: Three.js is loaded from a pinned CDN build
(`three@0.169.0`) through the import map in `index.html`.

```bash
# Any static server works. WebXR is allowed on http://localhost.
python3 -m http.server 8080        # or: npm run serve
# then open http://localhost:8080
```

Optional Vite workflow (hot reload; bundles Three.js from npm instead of the CDN):

```bash
npm install
npm run dev        # dev server (also reachable from the headset on your LAN, but see below)
npm run build      # production bundle in dist/
npm run preview
```

**Testing on the headset from your PC:** the Quest Browser only allows WebXR on HTTPS or `localhost`.
Either push to GitHub Pages, or connect the headset by USB and run
`adb reverse tcp:8080 tcp:8080`, then open `http://localhost:8080` in the Quest Browser.

### Desktop test mode

Click **Desktop test mode** on the landing page.

| Input | Action |
|---|---|
| Mouse move | Weapon hand follows the cursor (move briskly to swing) |
| Right mouse / Space (hold) | Raise the shield to the cursor |
| Left click | Menu buttons |
| C or Ctrl (hold) | Duck |
| Z / X (hold) | Lean left / right |
| Arrow keys, Q / E | Look around |
| Esc or P | Pause |
| `` ` `` (backtick) or F3 | Toggle debug overlay |
| H | Swap hands |

Add `?debug=1` to the URL to start with the debug overlay on. It shows frame rate, active projectiles
and threats, particle count, difficulty and spawn interval, projectile speeds, health, swing speed,
controller tracking and WebXR session status. It also draws the collision volumes (shield, blade,
head and torso).

---

## Project structure

```
index.html                  Landing page + import map
src/main.js                 Bootstrap, WebXR detection, landing-page buttons
src/config/gameConfig.js    ALL tunable numbers: difficulty curve, scoring, health, physics, spawning, comfort
src/config/levels.js        Per-level projectile definitions (speed, mass, damage…) and equipment sizes
src/core/                   Game state machine, difficulty, damage, scoring, settings, storage, pooling
src/vr/XRSession.js         WebXR session lifecycle, focus handling, refresh-rate selection
src/controllers/            XR + desktop controller tracking, handedness mapping, haptics
src/weapons/                Procedural sword / baton / axe / shields; per-frame collision frames
src/physics/                Swept collision maths and impact resolution (Three.js-free, unit tested)
src/projectiles/            Spawner (fairness rules), lifecycle, models, simulation & effects
src/environments/           Castle, Riot street, Viking fjord + shared helpers and procedural textures
src/effects/Particles.js    Pooled GPU particles (sparks, splinters, smoke, fire, splashes…)
src/audio/                  Spatial HRTF audio, procedural sound synthesis, generative music
src/ui/                     VR panels, menus, HUD, tutorial, level illustrations, CSS
tests/                      Unit tests, asset-path checker, headless smoke test
.github/workflows/deploy.yml  Test + deploy to GitHub Pages
```

### Tuning

- **Difficulty / pacing:** `DIFFICULTY_STAGES`, `ENDLESS`, `DIFFICULTY_PRESETS` in `src/config/gameConfig.js`
- **Projectile speed, damage, mass, frequency:** `LEVELS[level].projectiles` in `src/config/levels.js`
- **Health, regen, cooldown:** `HEALTH`. **Points, combo:** `SCORING`
- **Block/parry feel and tolerances:** `PHYSICS.shield`, `PHYSICS.weapon`, `PHYSICS.*Tolerance`
- **If the sword or shield feels rotated in your hand:** `GRIP.weaponTiltX` and `GRIP.shieldTiltX`
  (radians). Controller grip poses vary slightly between devices and browser versions.

### How the defensive physics work

- Projectiles fly exact ballistic arcs (integration is exact at any frame rate). The spawner solves
  for the launch velocity that hits an aim point near your calibrated chest or head.
- **Shields** use a *swept, moving-frame* test. The projectile's start point is transformed by last
  frame's shield pose and its end point by this frame's, so neither a fast projectile nor a fast shield
  swipe can tunnel through. Outcome depends on contact position (centre or edge), the angle between
  the path and the shield face, velocity and mass.
- **Weapons** are capsules swept in four sub-steps, interpolating both the blade and the projectile.
  The response uses blade velocity at the exact contact point, swing direction relative to the contact
  normal, point of contact along the blade, and projectile mass.
- A lifecycle state machine guarantees each projectile damages and scores at most once. Deflected
  objects keep flying, bounce off scenery, roll to rest, embed in wood or splash into the sea.

---

## Testing: what was verified and what needs a headset

### Automated, run during development (all passing)

`npm test` (or `node --test tests/*.test.js`) runs **43 unit tests** with no dependencies:

- **Difficulty:** the first 30 s are very easy, the curve is smooth with no jumps (sampled every 0.5 s
  for 30 min), and it keeps rising past 10 minutes within hard limits.
- **Damage:** 100 HP start, cooldown, damage multipliers, clamping, regeneration.
- **Scoring:** combo multiplier, perfect blocks and parries, restraint mode, milestones, achievements,
  success rate.
- **Handedness:** the weapon always goes to the dominant hand, and controller mapping follows reported
  handedness regardless of controller index order.
- **Collision maths:** a 120 m/s projectile can't pass through the shield, a fast shield swipe catches
  a projectile, the edge tolerance works, a swept blade catches hits a single-frame check misses,
  segment–box tests.
- **Impact resolution:** perfect, partial and heavy blocks, embedding, splats, parry versus random
  waving, heavy objects overpowering weak swings, deflections always leaving away from the player.
- **Projectile lifecycle:** no duplicate damage or scoring, and recycled projectiles come back fresh.
- **Pooling:** no growth over 100,000 frames.
- **Spawner fairness:** 15 simulated minutes per level × 3 seeds. Never too close, always enough warning,
  spacing respected, the active-threat cap respected, groups from one direction, never-heavy group
  members, and seated-mode targeting.
- **Trajectories:** projectiles land within 2 cm of their aim point at 72, 90 and 120 Hz.
- **Settings persistence:** round-trip, corrupt-data recovery, records per level and difficulty.
- **Asset paths:** every relative path and import resolves, with no root-absolute paths.

`python3 tests/smoke/run-smoke.py` runs a **headless Chrome smoke test** (58 checks) that drives the real
game code through complete sessions: the landing page, every menu, the full tutorial, all three levels
(defended play, pause, swap hands, resume, undefended until **Game Over**, records saved, **Play Again**,
**Change Level**), a **25-minute session** (pools stay bounded, difficulty enters Endless, the 20-minute
achievement unlocks), a voluntary end, and settings surviving a reload. It ran with no JavaScript
errors.

> **Important limitation:** the development sandbox had no internet access, so the real Three.js library
> could not be downloaded. The smoke test therefore runs against `tests/smoke/three-stub.js`, a
> stand-in with real vector and scene-graph maths but inert rendering. It proves the game logic runs
> end to end without exceptions. It does **not** prove that anything renders correctly. The
> `npm run build` (Vite) path was also not run for the same reason. The GitHub Pages workflow
> deliberately doesn't depend on it.

### Requires a physical Meta Quest 3 (not yet performed)

- Entering immersive VR from the Quest Browser, and the WebXR session lifecycle (enter, exit,
  auto-pause on focus loss)
- Visual correctness of all three environments, equipment and projectiles with real Three.js
- Controller grip orientation (adjust `GRIP` if needed), both controllers working independently,
  left- and right-handed play
- Feel and timing of blocks and parries with real tracking, and the collision tolerances
- Haptic patterns, and spatial audio direction and levels
- Sustained frame rate at 72/90 Hz, dynamic quality reduction, and long-session thermals
- Menu and HUD readability and placement, standing and seated calibration

### On-headset test checklist

1. Enter VR. The safety panel appears; **I'm Ready** leads to Player Setup on the first run.
2. Calibrate standing, then seated. Switch handedness and confirm the sword swaps hands.
3. Run the tutorial: block, deflect, duck and pause should all register.
4. Play each level for over 5 minutes with `?debug=1`. FPS should hold at 72–90 and tracking
   should read `L:ok R:ok`.
5. Press the Quest menu button mid-game. The game should be paused when you return.
6. Try to make fast arrows pass through the shield. Perfect blocks should be centred and square.
7. Restart, change level and end the game. The records screen should update.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| **"Enter VR" is disabled / "VR not available"** | Use the **Meta Quest Browser** over **HTTPS** (the GitHub Pages URL). Firefox Reality/Wolvic or desktop browsers without a headset won't offer VR. |
| **Blank page or "Could not start WebGL"** | Reload. Check the browser isn't blocking `cdn.jsdelivr.net` (Three.js loads from there). Error messages appear in a red bar at the bottom of the page. |
| **404 on GitHub Pages** | Check **Settings → Pages → Source = GitHub Actions** and that the workflow succeeded. The URL is case-sensitive: `/the-last-defender/`. |
| **Workflow didn't run** | Make sure the `.github/workflows/deploy.yml` file was uploaded (hidden folders are easy to miss) and the branch is `main`. |
| **No sound** | Sound starts after your first click or trigger press. Check volume settings and the headset volume. |
| **No vibration** | Check *Controller vibration* isn't 0%. Some browser versions don't expose haptics; the game carries on without them. |
| **Sword or shield held at an odd angle** | Tune `GRIP.weaponTiltX` and `GRIP.shieldTiltX` in `src/config/gameConfig.js`. |
| **Projectiles feel too fast or slow** | Settings → Comfort → *Projectile speed*, or the starting difficulty. Fine-tune in `gameConfig.js`. |
| **Low frame rate** | Turn on *Reduced particle effects*. The game also lowers detail and refresh rate automatically. |
| **Menu or HUD in an awkward place** | Menus open in front of wherever you're facing. Pause and resume to re-centre, or hold the Quest button to recentre. |
| **Height feels wrong / everything aims too high** | Settings → *Calibrate now* while standing (or sitting) naturally. |
| **Want to reset everything** | Settings → Comfort & Display → *Reset records*, or clear the site data in the Quest Browser. |

---

## Browser support notes and fallbacks

- **Haptics:** uses `GamepadHapticActuator.pulse` (Quest Browser), falling back to
  `vibrationActuator.playEffect`, otherwise silently skipped.
- **Refresh rate:** requests 90 Hz via `XRSession.updateTargetFrameRate` and drops to 72 Hz under load
  where supported.
- **Focus loss:** uses the session's `visibilitychange` event (Quest system menu, headset removed).
- **Storage:** uses `localStorage`, falling back to memory if storage is blocked (e.g. private browsing).
- **Shadows:** real-time shadows are intentionally off. Lighting is simulated with hemisphere and sun
  lights plus baked-style texture shading, which suits standalone headset performance.

## Content

PG-rated: no blood, wounds or gore. Hits show a brief peripheral glow, and tomatoes make harmless
splashes. The riot level is fictional and politically neutral: no real organisations, slogans or
identifiable people, and the player can only defend, never attack.

## Licence

MIT for the code. All assets are generated procedurally by the code itself.
