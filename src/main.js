/**
 * Bootstrap: creates the game, detects WebXR support and drives the landing page.
 */
import { Game } from './core/Game.js';

const overlay = document.getElementById('overlay');
const statusEl = document.getElementById('status');
const vrBtn = document.getElementById('enter-vr');
const deskBtn = document.getElementById('desktop');

function showError(msg) {
  let el = document.getElementById('error');
  if (!el) { el = document.createElement('div'); el.id = 'error'; document.body.appendChild(el); }
  el.textContent = msg;
}
window.addEventListener('error', (e) => showError(`Error: ${e.message}\n${e.filename || ''}:${e.lineno || ''}`));
window.addEventListener('unhandledrejection', (e) => showError(`Error: ${e.reason?.message || e.reason}`));

function setStatus(text, warn = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle('warn', warn);
}

async function boot() {
  let game;
  try {
    game = new Game(document.getElementById('app'));
  } catch (e) {
    console.error(e);
    setStatus('Sorry – this browser could not start WebGL. Try the Meta Quest Browser or a recent desktop browser.', true);
    return;
  }
  window.__game = game; // handy for debugging from the console

  const params = new URLSearchParams(location.search);
  if (params.has('debug')) game.setSetting('debug', params.get('debug') !== '0');

  game.onOverlay = (visible, message) => {
    overlay.classList.toggle('hidden', !visible);
    if (visible) {
      deskBtn.textContent = game.state === 'paused' ? 'Continue on desktop' : 'Desktop test mode';
      if (message) setStatus(message, true);
      else refreshStatus();
    }
  };

  const supported = await game.xr.detect();
  function refreshStatus() {
    if (supported) setStatus('VR ready. Put on your headset and select Enter VR.');
    else setStatus(game.xr.message(), true);
  }
  refreshStatus();
  vrBtn.disabled = !supported;
  vrBtn.textContent = supported ? 'Enter VR' : 'VR not available here';
  deskBtn.disabled = false;

  vrBtn.addEventListener('click', () => {
    setStatus('Starting VR…');
    game.enterVR();
  });
  deskBtn.addEventListener('click', () => game.startDesktop());
}

boot();
