/**
 * WebXR session management: capability detection, starting/ending immersive-vr
 * sessions, focus/visibility handling and refresh-rate selection.
 */
export class XRSession {
  constructor(renderer) {
    this.renderer = renderer;
    this.session = null;
    this.supported = false;
    this.status = 'checking';
    this.onStart = null;
    this.onEnd = null;
    this.onVisibilityChange = null; // (visible:boolean) => void
    this.frameRate = null;
  }

  async detect() {
    if (!window.isSecureContext) {
      this.status = 'insecure';
      return false;
    }
    if (!('xr' in navigator)) {
      this.status = 'no-webxr';
      return false;
    }
    try {
      this.supported = await navigator.xr.isSessionSupported('immersive-vr');
      this.status = this.supported ? 'supported' : 'vr-unsupported';
    } catch {
      this.status = 'vr-unsupported';
      this.supported = false;
    }
    return this.supported;
  }

  /** Human-readable explanation when VR is unavailable. */
  message() {
    switch (this.status) {
      case 'insecure': return 'WebXR needs HTTPS. Open the game from its https:// GitHub Pages address (or localhost).';
      case 'no-webxr': return 'This browser does not support WebXR. On Meta Quest 3, open the game in the built-in Meta Quest Browser.';
      case 'vr-unsupported': return 'No VR headset detected. You can still try the desktop test mode below.';
      case 'checking': return 'Checking for VR support…';
      default: return '';
    }
  }

  async start() {
    if (this.session) return this.session;
    const init = { optionalFeatures: ['local-floor', 'bounded-floor'] };
    const session = await navigator.xr.requestSession('immersive-vr', init);
    this.renderer.xr.setReferenceSpaceType('local-floor');
    await this.renderer.xr.setSession(session);
    this.session = session;
    this.status = 'running';
    session.addEventListener('end', () => {
      this.session = null;
      this.status = 'ended';
      this.onEnd?.();
    });
    session.addEventListener('visibilitychange', () => {
      this.onVisibilityChange?.(session.visibilityState === 'visible');
    });
    this._pickFrameRate(90);
    this.onStart?.(session);
    return session;
  }

  /** Request the highest supported refresh rate ≤ target (90 or 72 on Quest 3). */
  _pickFrameRate(target) {
    const s = this.session;
    if (!s || !s.supportedFrameRates || typeof s.updateTargetFrameRate !== 'function') return;
    const rates = Array.from(s.supportedFrameRates).filter((r) => r <= target + 0.5).sort((a, b) => b - a);
    if (!rates.length) return;
    s.updateTargetFrameRate(rates[0]).then(() => { this.frameRate = rates[0]; }).catch(() => {});
  }

  setTargetFrameRate(target) { this._pickFrameRate(target); }

  async end() {
    if (this.session) await this.session.end().catch(() => {});
  }
}
