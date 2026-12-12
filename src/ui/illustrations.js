/** Painted level preview illustrations for the level selection menu. */
import { roundRect } from './Panel.js';

function sky(g, x, y, w, h, top, bottom) {
  const gr = g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, top); gr.addColorStop(1, bottom);
  g.fillStyle = gr; g.fillRect(x, y, w, h);
}

function mountains(g, x, y, w, h, color, seed, peaks = 6) {
  g.fillStyle = color;
  g.beginPath(); g.moveTo(x, y + h);
  for (let i = 0; i <= peaks; i++) {
    const px = x + (i / peaks) * w;
    const py = y + h * (0.25 + 0.5 * Math.abs(Math.sin(seed + i * 1.7)));
    g.lineTo(px, py);
    g.lineTo(px + w / peaks / 2, y + h * (0.55 + 0.2 * Math.sin(seed * 2 + i)));
  }
  g.lineTo(x + w, y + h); g.closePath(); g.fill();
}

export function drawLevelArt(g, id, x, y, w, h) {
  g.save();
  roundRect(g, x, y, w, h, 16);
  g.clip();
  if (id === 'castle') {
    sky(g, x, y, w, h, '#5f83b8', '#ecd7b2');
    mountains(g, x, y + h * 0.25, w, h * 0.35, '#8b93a3', 1);
    g.fillStyle = '#5d7040'; g.fillRect(x, y + h * 0.58, w, h * 0.42);
    // wall and towers
    g.fillStyle = '#8f877a';
    g.fillRect(x, y + h * 0.62, w, h * 0.38);
    for (let i = 0; i < 9; i++) g.fillRect(x + i * w / 8 - 8, y + h * 0.56, w / 18, h * 0.07);
    for (const tx of [0.12, 0.88]) {
      g.fillRect(x + w * tx - 26, y + h * 0.34, 52, h * 0.4);
      g.fillStyle = '#7a3d2b';
      g.beginPath(); g.moveTo(x + w * tx - 32, y + h * 0.34); g.lineTo(x + w * tx, y + h * 0.18); g.lineTo(x + w * tx + 32, y + h * 0.34); g.fill();
      g.fillStyle = '#1f3f7a'; g.fillRect(x + w * tx, y + h * 0.12, 26, 14);
      g.fillStyle = '#8f877a';
    }
    // arrows in flight
    g.strokeStyle = '#2a2018'; g.lineWidth = 3;
    for (const [ax, ay] of [[0.35, 0.3], [0.5, 0.22], [0.62, 0.35], [0.45, 0.42]]) { g.beginPath(); g.moveTo(x + w * ax, y + h * ay); g.lineTo(x + w * ax + 34, y + h * ay + 10); g.stroke(); }
    g.fillStyle = 'rgba(255,140,40,0.9)'; g.beginPath(); g.arc(x + w * 0.62 + 34, y + h * 0.35 + 10, 6, 0, Math.PI * 2); g.fill();
  } else if (id === 'riot') {
    sky(g, x, y, w, h, '#0d1424', '#c0704a');
    g.fillStyle = '#2f3134';
    g.beginPath(); g.moveTo(x + w * 0.45, y + h * 0.5); g.lineTo(x + w * 0.55, y + h * 0.5); g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.fill();
    const cols = ['#8c6f5a', '#6f7a83', '#9b5e4a', '#a38b6d'];
    for (let i = 0; i < 4; i++) {
      g.fillStyle = cols[i];
      g.fillRect(x + i * w * 0.1, y + h * (0.15 + i * 0.07), w * 0.1, h);
      g.fillRect(x + w - (i + 1) * w * 0.1, y + h * (0.12 + i * 0.08), w * 0.1, h);
      g.fillStyle = '#ffd890';
      for (let k = 0; k < 4; k++) { g.fillRect(x + i * w * 0.1 + 10, y + h * (0.22 + i * 0.07) + k * 26, 12, 14); g.fillRect(x + w - (i + 1) * w * 0.1 + 14, y + h * (0.2 + i * 0.08) + k * 26, 12, 14); }
    }
    g.fillStyle = '#2a2a33';
    for (let i = 0; i < 26; i++) { const px = x + w * (0.3 + (i % 13) * 0.032), py = y + h * (0.56 + Math.floor(i / 13) * 0.05); g.beginPath(); g.arc(px, py, 6, 0, Math.PI * 2); g.fill(); g.fillRect(px - 6, py + 5, 12, 22); }
    g.fillStyle = '#f2f3f5'; g.fillRect(x + w * 0.08, y + h * 0.72, w * 0.25, h * 0.18);
    g.fillStyle = '#1f4fa8'; g.fillRect(x + w * 0.08, y + h * 0.8, w * 0.25, h * 0.03);
    g.fillStyle = '#ff3030'; g.fillRect(x + w * 0.14, y + h * 0.69, 20, 8);
    g.fillStyle = '#3050ff'; g.fillRect(x + w * 0.2, y + h * 0.69, 20, 8);
    g.fillStyle = 'rgba(200,230,255,0.35)'; roundRect(g, x + w * 0.62, y + h * 0.55, w * 0.2, h * 0.42, 8); g.fill();
  } else {
    sky(g, x, y, w, h, '#2b3846', '#8b98a0');
    mountains(g, x - 20, y + h * 0.2, w * 0.45, h * 0.45, '#47504f', 3, 3);
    mountains(g, x + w * 0.6, y + h * 0.15, w * 0.45, h * 0.5, '#3e4746', 5, 3);
    g.fillStyle = '#1d3442'; g.fillRect(x, y + h * 0.6, w, h * 0.4);
    g.strokeStyle = 'rgba(213,226,230,0.5)'; g.lineWidth = 2;
    for (let i = 0; i < 10; i++) { g.beginPath(); const yy = y + h * (0.65 + i * 0.035); g.moveTo(x, yy); for (let k = 0; k <= 12; k++) g.lineTo(x + k * w / 12, yy + Math.sin(k + i) * 4); g.stroke(); }
    // longship
    g.fillStyle = '#5a3a22';
    g.beginPath(); g.moveTo(x + w * 0.18, y + h * 0.62); g.quadraticCurveTo(x + w * 0.5, y + h * 0.82, x + w * 0.82, y + h * 0.62);
    g.lineTo(x + w * 0.86, y + h * 0.45); g.lineTo(x + w * 0.8, y + h * 0.6); g.lineTo(x + w * 0.2, y + h * 0.6); g.lineTo(x + w * 0.14, y + h * 0.45); g.closePath(); g.fill();
    g.fillStyle = '#3e2816'; g.fillRect(x + w * 0.49, y + h * 0.15, 6, h * 0.47);
    for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#e8dcc0' : '#9c2a22'; g.fillRect(x + w * (0.36 + i * 0.045), y + h * 0.18, w * 0.045, h * 0.3); }
    const sc = ['#8e2b20', '#21486b', '#e2c25a'];
    for (let i = 0; i < 9; i++) { g.fillStyle = sc[i % 3]; g.beginPath(); g.arc(x + w * (0.25 + i * 0.065), y + h * 0.62, 10, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = 'rgba(230,240,255,0.85)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x + w * 0.75, y); g.lineTo(x + w * 0.72, y + h * 0.12); g.lineTo(x + w * 0.76, y + h * 0.14); g.lineTo(x + w * 0.71, y + h * 0.3); g.stroke();
  }
  g.restore();
}
