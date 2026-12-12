/**
 * In-game HUD (health, time, score, combo, difficulty), toast messages, the
 * peripheral damage glow and the optional debug overlay.
 */
import * as THREE from 'three';
import { Panel, THEME, roundRect } from './Panel.js';
import { fmtTime } from './Menus.js';

export class HUD {
  constructor(scene, camera) {
    this.panel = new Panel({ width: 0.95, height: 0.24, px: 760, name: 'hud' });
    this.panel.mesh.renderOrder = 15;
    this.panel.material.opacity = 0.92;
    scene.add(this.panel.mesh);

    this.toast = new Panel({ width: 1.5, height: 0.22, px: 900, name: 'toast', background: false });
    scene.add(this.toast.mesh);
    this._toastTime = 0;

    this.debug = new Panel({ width: 0.62, height: 0.52, px: 620, name: 'debug' });
    scene.add(this.debug.mesh);
    this._debugTimer = 0;

    this.data = { health: 100, maxHealth: 100, time: 0, score: 0, combo: 0, multiplier: 1, difficulty: '', tutorial: false };
    this._redrawTimer = 0;
    this._flash = 0;

    // Peripheral damage glow: a camera-attached ring, transparent in the centre.
    const vignetteMat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uAlpha: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uAlpha; varying vec2 vUv;
        void main(){ float d = length(vUv - 0.5) * 2.0; float a = smoothstep(0.45, 1.0, d) * uAlpha; gl_FragColor = vec4(0.85, 0.08, 0.05, a); }`,
    });
    this.vignette = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), vignetteMat);
    this.vignette.position.z = -0.3;
    this.vignette.renderOrder = 50;
    this.vignette.frustumCulled = false;
    this.vignette.visible = false;
    camera.add(this.vignette);
    this.reducedIntensity = false;
  }

  /** Place HUD and toast relative to the player's forward direction. */
  place(head, yaw, eyeHeight) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    this.panel.mesh.position.set(head.x + fx * 1.25, eyeHeight - 0.78, head.z + fz * 1.25);
    this.panel.mesh.rotation.set(-0.55, yaw, 0, 'YXZ');
    this.toast.mesh.position.set(head.x + fx * 2.4, eyeHeight + 0.55, head.z + fz * 2.4);
    this.toast.mesh.rotation.set(0.15, yaw, 0, 'YXZ');
    // left of forward: left = (fz, 0, -fx)
    this.debug.mesh.position.set(head.x + fx * 1.3 + fz * 0.85, eyeHeight - 0.15, head.z + fz * 1.3 - fx * 0.85);
    this.debug.mesh.rotation.set(0, yaw + 0.55, 0, 'YXZ');
  }

  setVisible(v) { this.panel.mesh.visible = v; if (!v) this.vignette.visible = false; }

  set(data) { Object.assign(this.data, data); }

  damageFlash(strength = 1) {
    this._flash = Math.min(1, 0.55 + 0.45 * strength) * (this.reducedIntensity ? 0.5 : 1);
  }

  showToast(text, { color = THEME.accent, seconds = 2.5, size = 64 } = {}) {
    this._toastTime = seconds;
    this.toast.render({
      background: false,
      draw: (g, p) => {
        g.font = `800 ${size}px ${THEME.font}`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,0.75)';
        g.strokeText(text, p.W / 2, p.H / 2);
        g.fillStyle = color; g.fillText(text, p.W / 2, p.H / 2);
      },
    });
    this.toast.material.opacity = 1;
    this.toast.mesh.visible = true;
  }

  update(dt) {
    // Toast fade
    if (this._toastTime > 0) {
      this._toastTime -= dt;
      this.toast.material.opacity = Math.min(1, this._toastTime / 0.5);
      if (this._toastTime <= 0) this.toast.mesh.visible = false;
    }
    // Damage glow
    if (this._flash > 0) {
      this._flash = Math.max(0, this._flash - dt / 0.35);
      this.vignette.visible = true;
      this.vignette.material.uniforms.uAlpha.value = this._flash * 0.75;
    } else this.vignette.visible = false;

    if (!this.panel.mesh.visible) return;
    this._redrawTimer -= dt;
    if (this._redrawTimer > 0) return;
    this._redrawTimer = 0.1; // 10 Hz redraw is plenty for a HUD
    this._draw();
  }

  _draw() {
    const d = this.data;
    this.panel.render({
      background: false,
      draw: (g, p) => {
        const W = p.W, H = p.H;
        roundRect(g, 4, 4, W - 8, H - 8, 22);
        g.fillStyle = 'rgba(10,12,18,0.6)'; g.fill();
        // Health bar
        const f = Math.max(0, d.health / d.maxHealth);
        roundRect(g, 24, 22, W - 48, 40, 14);
        g.fillStyle = 'rgba(255,255,255,0.12)'; g.fill();
        roundRect(g, 24, 22, Math.max(28, (W - 48) * f), 40, 14);
        g.fillStyle = f > 0.5 ? '#5fc56b' : f > 0.25 ? '#e0b43c' : '#e0533c'; g.fill();
        g.fillStyle = '#fff'; g.font = `700 28px ${THEME.font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(`${Math.ceil(d.health)} HP`, W / 2, 43);
        // Stats row
        g.font = `700 34px ${THEME.font}`;
        g.textAlign = 'left'; g.fillStyle = THEME.text;
        g.fillText(`⏱ ${fmtTime(d.time)}`, 28, 110);
        g.textAlign = 'center';
        g.fillStyle = THEME.accent;
        g.fillText(Math.round(d.score).toLocaleString(), W * 0.44, 110);
        g.fillStyle = d.multiplier > 1 ? '#ffd36b' : THEME.dim;
        g.fillText(`×${d.multiplier.toFixed(1)}`, W * 0.66, 110);
        g.textAlign = 'right'; g.fillStyle = THEME.dim; g.font = `600 26px ${THEME.font}`;
        g.fillText(d.tutorial ? 'Tutorial' : d.difficulty, W - 28, 110);
        g.textAlign = 'center'; g.font = `400 22px ${THEME.font}`; g.fillStyle = THEME.dim;
        g.fillText(d.combo > 0 ? `Combo ${d.combo}` : 'Pause: B / Y', W / 2, 155);
      },
    });
  }

  setDebugVisible(v) { this.debug.mesh.visible = v; }

  updateDebug(dt, lines) {
    if (!this.debug.mesh.visible) return;
    this._debugTimer -= dt;
    if (this._debugTimer > 0) return;
    this._debugTimer = 0.25;
    this.debug.render({
      draw: (g) => {
        g.font = `600 26px monospace`; g.textAlign = 'left'; g.textBaseline = 'middle';
        g.fillStyle = THEME.accent; g.fillText('DEBUG', 28, 40);
        g.fillStyle = THEME.text;
        lines.forEach((l, i) => g.fillText(l, 28, 82 + i * 38));
      },
    });
  }
}
