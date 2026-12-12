/**
 * Controller tracking for both WebXR and the desktop test mode.
 *
 * Equipment is parented to a "grip" Object3D per physical hand. In VR those are
 * Three.js XR grip spaces (mapped by the input source's reported handedness –
 * never by index alone, so the shield cannot end up in the wrong hand). In
 * desktop mode they are simulated from mouse and keyboard.
 *
 * No button needs holding to keep equipment: it is permanently attached.
 */
import * as THREE from 'three';
import { DesktopInput } from './DesktopInput.js';

const PAUSE_BUTTONS = [3, 4, 5]; // thumbstick press, A/X, B/Y (xr-standard mapping)

export class Controllers {
  constructor(renderer, scene, camera, dom) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.mode = 'desktop';
    this.sources = [null, null];
    this.xrRays = [];
    this.xrGrips = [];
    this.handIndex = { left: 0, right: 1 };
    this.onSelect = null;       // (hand, ray) => void
    this.onPause = null;        // () => void
    this.onRemap = null;        // () => void – equipment re-attachment
    this.onAnyInput = null;     // () => void – used to unlock audio
    this._prevPressed = [new Set(), new Set()];
    this.pointersVisible = false;

    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
    const lineMat = new THREE.LineBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.85 });
    const dotGeo = new THREE.SphereGeometry(0.012, 10, 8);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false });

    for (let i = 0; i < 2; i++) {
      const ray = renderer.xr.getController(i);
      const grip = renderer.xr.getControllerGrip(i);
      const line = new THREE.Line(lineGeo, lineMat);
      line.scale.z = 3;
      line.name = 'pointer';
      line.visible = false;
      ray.add(line);
      ray.userData.line = line;
      const dot = new THREE.Mesh(dotGeo, dotMat);
      dot.visible = false;
      dot.renderOrder = 30;
      scene.add(dot);
      ray.userData.dot = dot;
      ray.addEventListener('connected', (e) => { this.sources[i] = e.data; this._remap(); });
      ray.addEventListener('disconnected', () => { this.sources[i] = null; this._remap(); });
      ray.addEventListener('selectstart', () => {
        this.onAnyInput?.();
        const hand = this.sources[i]?.handedness || (i === 0 ? 'left' : 'right');
        this.onSelect?.(hand, ray);
      });
      scene.add(ray, grip);
      this.xrRays.push(ray);
      this.xrGrips.push(grip);
    }

    this.desktop = new DesktopInput(dom, camera);
    this.desktopGrips = { left: new THREE.Group(), right: new THREE.Group() };
    this.desktopGrips.left.name = 'desktop-left-grip';
    this.desktopGrips.right.name = 'desktop-right-grip';
    scene.add(this.desktopGrips.left, this.desktopGrips.right);
    this.desktop.onClick = (ray) => { this.onAnyInput?.(); if (this.mode === 'desktop') this.onSelect?.('mouse', ray); };
    this.desktop.onPause = () => { if (this.mode === 'desktop') this.onPause?.(); };

    this._tmpRay = { origin: new THREE.Vector3(), direction: new THREE.Vector3(), hand: 'right', line: null, dot: null };
    this._rays = [];
    this._rayObjs = [0, 1].map(() => ({ origin: new THREE.Vector3(), direction: new THREE.Vector3(), hand: 'right', line: null, dot: null }));
    this._mat = new THREE.Matrix4();
  }

  setMode(mode) {
    this.mode = mode;
    this.desktop.enabled = mode === 'desktop';
    this.desktopGrips.left.visible = this.desktopGrips.right.visible = mode === 'desktop';
    this._remap();
  }

  _remap() {
    // Map physical hands to XR controller indices using reported handedness
    const h = this.sources.map((s) => (s ? s.handedness : null));
    const left = h.indexOf('left'), right = h.indexOf('right');
    this.handIndex = {
      left: left !== -1 ? left : (right === 0 ? 1 : 0),
      right: right !== -1 ? right : (left === 1 ? 0 : 1),
    };
    this.onRemap?.();
  }

  getGrip(hand) {
    if (this.mode === 'xr') return this.xrGrips[this.handIndex[hand]];
    return this.desktopGrips[hand];
  }

  getInputSource(hand) {
    if (this.mode !== 'xr') return null;
    return this.sources[this.handIndex[hand]] || null;
  }

  isTracked(hand) {
    if (this.mode !== 'xr') return true;
    const g = this.getGrip(hand);
    return !!(g && g.visible && this.sources[this.handIndex[hand]]);
  }

  trackingStatus() {
    if (this.mode !== 'xr') return 'desktop (simulated)';
    return ['left', 'right'].map((h) => `${h[0].toUpperCase()}:${this.isTracked(h) ? 'ok' : '--'}`).join(' ');
  }

  showPointers(v) {
    this.pointersVisible = v;
    for (const r of this.xrRays) { r.userData.line.visible = v && this.mode === 'xr'; if (!v) r.userData.dot.visible = false; }
    this.desktop.showCursor(v);
  }

  /** Current pointing rays for menu interaction. */
  getPointerRays() {
    this._rays.length = 0;
    if (this.mode === 'xr') {
      for (let i = 0; i < 2; i++) {
        const r = this.xrRays[i];
        if (!this.sources[i] || !r.visible) continue;
        const o = this._rayObjs[i];
        r.updateMatrixWorld();
        o.origin.setFromMatrixPosition(r.matrixWorld);
        o.direction.set(0, 0, -1).transformDirection(r.matrixWorld);
        o.hand = this.sources[i].handedness;
        o.line = r.userData.line;
        o.dot = r.userData.dot;
        this._rays.push(o);
      }
    } else {
      const o = this._rayObjs[0];
      this.desktop.getRay(o.origin, o.direction);
      o.hand = 'mouse'; o.line = null; o.dot = null;
      this._rays.push(o);
    }
    return this._rays;
  }

  /** Poll gamepad buttons for pause (edge-triggered). */
  pollButtons() {
    if (this.mode !== 'xr') return;
    for (let i = 0; i < 2; i++) {
      const gp = this.sources[i]?.gamepad;
      if (!gp) continue;
      const prev = this._prevPressed[i];
      for (const b of PAUSE_BUTTONS) {
        const pressed = !!gp.buttons[b]?.pressed;
        if (pressed && !prev.has(b)) { this.onAnyInput?.(); this.onPause?.(); }
        if (pressed) prev.add(b); else prev.delete(b);
      }
    }
  }

  /** Desktop simulation of head and hands. */
  updateDesktop(dt, eyeHeight, dominant, inGame) {
    if (this.mode !== 'desktop') return;
    this.desktop.update(dt, eyeHeight);
    this.desktop.placeGrips(this.desktopGrips, dominant, dt, inGame);
  }
}
