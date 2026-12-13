/**
 * Desktop test mode: mouse and keyboard stand in for the headset and controllers.
 *
 *  Mouse move ............ weapon hand follows the cursor (swing = move fast)
 *  Right mouse / Space ... raise the shield to the cursor position
 *  Left click ............ select menu buttons
 *  Arrow keys / Q E ...... look around
 *  C or Ctrl (hold) ...... duck      Z / X (hold) .... lean left / right
 *  Esc or P .............. pause      ` (backtick) .... toggle debug overlay
 */
import * as THREE from 'three';

export class DesktopInput {
  constructor(dom, camera) {
    this.dom = dom;
    this.camera = camera;
    this.enabled = true;
    this.mouse = new THREE.Vector2(0, 0);
    this.keys = new Set();
    this.shieldRaised = false;
    this.yaw = 0; this.pitch = -0.05;
    this.crouch = 0; this.lean = 0;
    this.onClick = null;
    this.onPause = null;
    this.onDebugToggle = null;
    this.onSwapHands = null;
    this._raycaster = new THREE.Raycaster();
    this._wPos = new THREE.Vector3(0.25, -0.2, -0.45);
    this._sPos = new THREE.Vector3(-0.28, -0.25, -0.38);
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._ray = { origin: new THREE.Vector3(), direction: new THREE.Vector3() };

    dom.addEventListener('pointermove', (e) => {
      const r = dom.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.mouse.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    });
    dom.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      if (e.button === 2) { this.shieldRaised = true; return; }
      if (e.button === 0) {
        this.getRay(this._ray.origin, this._ray.direction);
        this.onClick?.(this._ray);
      }
    });
    dom.addEventListener('pointerup', (e) => { if (e.button === 2) this.shieldRaised = false; });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      this.keys.add(e.code);
      if (e.code === 'Escape' || e.code === 'KeyP') this.onPause?.();
      if (e.code === 'Backquote' || e.code === 'F3') this.onDebugToggle?.();
      if (e.code === 'KeyH') this.onSwapHands?.();
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.shieldRaised = false; });
  }

  showCursor(v) { this.dom.style.cursor = v ? 'pointer' : 'crosshair'; }

  getRay(origin, direction) {
    this._raycaster.setFromCamera(this.mouse, this.camera);
    origin.copy(this._raycaster.ray.origin);
    direction.copy(this._raycaster.ray.direction);
  }

  update(dt, eyeHeight) {
    if (!this.enabled) return;
    const k = this.keys;
    const turn = 1.6 * dt;
    if (k.has('ArrowLeft') || k.has('KeyQ')) this.yaw += turn;
    if (k.has('ArrowRight') || k.has('KeyE')) this.yaw -= turn;
    if (k.has('ArrowUp')) this.pitch = Math.min(1.2, this.pitch + turn);
    if (k.has('ArrowDown')) this.pitch = Math.max(-1.2, this.pitch - turn);
    const crouchTarget = k.has('KeyC') || k.has('ControlLeft') || k.has('ControlRight') ? 0.45 : 0;
    const leanTarget = k.has('KeyZ') ? -0.3 : k.has('KeyX') ? 0.3 : 0;
    const s = 1 - Math.exp(-dt * 12);
    this.crouch += (crouchTarget - this.crouch) * s;
    this.lean += (leanTarget - this.lean) * s;
    this.camera.position.set(this.lean * Math.cos(this.yaw), eyeHeight - this.crouch, -this.lean * Math.sin(this.yaw));
    this.camera.rotation.set(this.pitch, this.yaw, -this.lean * 0.3, 'YXZ');
    this.camera.updateMatrixWorld();
  }

  /** Position simulated grips in camera space. */
  placeGrips(grips, dominant, dt, inGame) {
    const raised = inGame && (this.shieldRaised || this.keys.has('Space'));
    const mx = THREE.MathUtils.clamp(this.mouse.x, -1, 1), my = THREE.MathUtils.clamp(this.mouse.y, -1, 1);
    const side = dominant === 'left' ? -1 : 1;
    const wTarget = raised ? this._v.set(side * 0.32, -0.38, -0.3) : this._v.set(mx * 0.45, my * 0.35 - 0.12, -0.45);
    this._wPos.lerp(wTarget, 1 - Math.exp(-dt * 30));
    const sTarget = raised ? this._v2.set(mx * 0.45, my * 0.35 - 0.05, -0.42) : this._v2.set(-side * 0.42, -0.5, -0.45); // resting low and to the side, clear of the view
    this._sPos.lerp(sTarget, 1 - Math.exp(-dt * 22));

    const weapon = grips[dominant === 'left' ? 'left' : 'right'];
    const shield = grips[dominant === 'left' ? 'right' : 'left'];
    const cam = this.camera;

    weapon.position.copy(this._wPos).applyMatrix4(cam.matrixWorld);
    this._e.set(1.15, 0, -mx * 0.6, 'XYZ');
    weapon.quaternion.copy(cam.quaternion).multiply(this._q.setFromEuler(this._e));
    shield.position.copy(this._sPos).applyMatrix4(cam.matrixWorld);
    this._e.set(raised ? 0 : 0.5, raised ? -mx * 0.3 : side * 0.6, 0, 'XYZ');
    shield.quaternion.copy(cam.quaternion).multiply(this._q.setFromEuler(this._e));
    weapon.updateMatrixWorld(true);
    shield.updateMatrixWorld(true);
  }
}
