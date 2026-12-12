/**
 * A world-space UI panel rendered from a 2D canvas. Buttons are hit-tested via
 * the ray's UV coordinate, so the same panel works with VR controller pointers
 * and with the desktop mouse.
 */
import * as THREE from 'three';

export const THEME = {
  bg: 'rgba(14,18,26,0.88)',
  border: 'rgba(214,178,94,0.85)',
  text: '#f4efe2',
  dim: '#b9b2a1',
  accent: '#d6b25e',
  button: 'rgba(52,60,76,0.95)',
  buttonHover: 'rgba(214,178,94,0.95)',
  primary: 'rgba(150,40,32,0.95)',
  good: '#7fd67f',
  bad: '#ff6b5e',
  font: '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
};

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

export class Panel {
  constructor({ width = 1.6, height = 1.2, px = 1024, name = 'panel', background = true } = {}) {
    this.widthM = width; this.heightM = height;
    this.canvas = document.createElement('canvas');
    this.canvas.width = px;
    this.canvas.height = Math.round((px * height) / width);
    this.g = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.material = new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), this.material);
    this.mesh.name = name;
    this.mesh.renderOrder = 20;
    this.mesh.visible = false;
    this.background = background;
    this.buttons = [];
    this.hoverId = null;
    this.spec = null;
    this._raycaster = new THREE.Raycaster();
  }

  get W() { return this.canvas.width; }
  get H() { return this.canvas.height; }

  /**
   * spec: { title, subtitle, lines:[string|{text,color,size,align,x,y}], buttons:[{id,label,x,y,w,h,style,enabled,value}], draw(g,panel) }
   */
  render(spec) {
    this.spec = spec;
    this.buttons = spec.buttons || [];
    this._draw();
  }

  redraw() { if (this.spec) this._draw(); }

  _draw() {
    const g = this.g, W = this.W, H = this.H, s = this.spec;
    g.clearRect(0, 0, W, H);
    if (this.background && s.background !== false) {
      roundRect(g, 6, 6, W - 12, H - 12, 28);
      g.fillStyle = THEME.bg; g.fill();
      g.lineWidth = 5; g.strokeStyle = THEME.border; g.stroke();
    }
    g.textBaseline = 'middle';
    let y = 70;
    if (s.title) {
      g.fillStyle = THEME.accent; g.textAlign = 'center';
      g.font = `700 ${s.titleSize || 60}px ${THEME.font}`;
      g.fillText(s.title, W / 2, y);
      y += (s.titleSize || 60) * 0.95;
    }
    if (s.subtitle) {
      g.fillStyle = THEME.dim; g.textAlign = 'center';
      g.font = `400 30px ${THEME.font}`;
      g.fillText(s.subtitle, W / 2, y);
      y += 48;
    }
    if (s.lines) {
      for (const l of s.lines) {
        const o = typeof l === 'string' ? { text: l } : l;
        g.fillStyle = o.color || THEME.text;
        g.textAlign = o.align || 'left';
        g.font = `${o.weight || 400} ${o.size || 32}px ${THEME.font}`;
        const lx = o.x ?? (o.align === 'center' ? W / 2 : 70);
        const ly = o.y ?? y;
        g.fillText(o.text, lx, ly);
        if (o.y === undefined) y += (o.size || 32) * 1.35;
      }
    }
    if (s.draw) s.draw(g, this);
    for (const b of this.buttons) this._drawButton(b);
    this.texture.needsUpdate = true;
  }

  _drawButton(b) {
    if (b.hidden) return;
    const g = this.g;
    const hover = this.hoverId === b.id && b.enabled !== false;
    roundRect(g, b.x, b.y, b.w, b.h, Math.min(18, b.h / 3));
    let fill = b.style === 'primary' ? THEME.primary : THEME.button;
    if (b.style === 'card') fill = 'rgba(0,0,0,0)';
    if (b.selected) fill = 'rgba(214,178,94,0.55)';
    if (hover) fill = b.style === 'card' ? 'rgba(214,178,94,0.25)' : THEME.buttonHover;
    if (b.enabled === false) fill = 'rgba(60,60,60,0.6)';
    g.fillStyle = fill; g.fill();
    g.lineWidth = hover ? 6 : 3;
    g.strokeStyle = hover ? '#fff4d0' : 'rgba(214,178,94,0.6)';
    g.stroke();
    if (b.label) {
      g.fillStyle = hover && b.style !== 'card' ? '#1a1408' : (b.enabled === false ? '#888' : THEME.text);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `${b.weight || 600} ${b.size || 36}px ${THEME.font}`;
      g.fillText(b.label, b.x + b.w / 2, b.y + (b.labelY ?? b.h / 2));
    }
  }

  /** @returns {{id:string|null, point:THREE.Vector3}|null} */
  hitTest(origin, direction) {
    if (!this.mesh.visible) return null;
    this._raycaster.set(origin, direction);
    const hit = this._raycaster.intersectObject(this.mesh, false)[0];
    if (!hit || !hit.uv) return null;
    const x = hit.uv.x * this.W, y = (1 - hit.uv.y) * this.H;
    let id = null;
    for (const b of this.buttons) {
      if (b.hidden || b.enabled === false) continue;
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { id = b.id; break; }
    }
    return { id, point: hit.point, distance: hit.distance };
  }

  setHover(id) {
    if (id === this.hoverId) return false;
    this.hoverId = id;
    this.redraw();
    return true;
  }

  findButton(id) { return this.buttons.find((b) => b.id === id); }

  /** Position the panel in front of a head pose, facing it. */
  placeInFront(headPos, yaw, distance, heightOffset = 0, tilt = 0) {
    this.mesh.position.set(headPos.x - Math.sin(yaw) * distance, headPos.y + heightOffset, headPos.z - Math.cos(yaw) * distance);
    this.mesh.rotation.set(tilt, yaw, 0, 'YXZ');
  }

  dispose() {
    this.texture.dispose(); this.material.dispose(); this.mesh.geometry.dispose();
  }
}
