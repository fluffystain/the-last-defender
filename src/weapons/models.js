/**
 * Procedural, recognisable equipment models. Weapons are built with the blade
 * along local -Z (the WebXR grip "barrel" axis); shields face local -Z.
 */
import * as THREE from 'three';
import { heraldicShield, vikingShieldFace, woodPlanks, repeated, labelTexture } from '../environments/textures.js';
import { HEATER_OUTLINE } from '../render/data/heaterOutline.js';
import { loadTexture, ASSETS } from '../render/AssetLoader.js';

const steel = () => new THREE.MeshPhongMaterial({ color: 0xc9ced6, specular: 0xffffff, shininess: 90 });
const darkSteel = () => new THREE.MeshPhongMaterial({ color: 0x6d7178, specular: 0xaaaaaa, shininess: 60 });
const brass = () => new THREE.MeshPhongMaterial({ color: 0xb08a3c, specular: 0xffe2a0, shininess: 70 });
const leather = () => new THREE.MeshLambertMaterial({ color: 0x4a2f1c });
const woodMat = () => new THREE.MeshLambertMaterial({ map: woodPlanks(71, '#8a6239', 3) });

function cylZ(r1, r2, len, seg = 10) {
  const g = new THREE.CylinderGeometry(r1, r2, len, seg);
  g.rotateX(Math.PI / 2); // +Y → +Z
  return g;
}

/** Returns { root, bladeRoot } – bladeRoot defines collision space (blade along -Z). */
export function createWeapon(kind) {
  const root = new THREE.Group();
  const bladeRoot = new THREE.Group();
  root.add(bladeRoot);
  const add = (geo, mat, z = 0, x = 0, y = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); bladeRoot.add(m); return m; };

  if (kind === 'sword') {
    add(cylZ(0.016, 0.018, 0.17, 12), leather(), 0.0);
    add(new THREE.SphereGeometry(0.026, 12, 8), brass(), 0.1);
    add(new THREE.BoxGeometry(0.21, 0.022, 0.03), brass(), -0.095);
    const L = 0.84, s = new THREE.Shape();
    s.moveTo(-0.026, 0); s.lineTo(0.026, 0); s.lineTo(0.021, L - 0.13); s.lineTo(0, L); s.lineTo(-0.021, L - 0.13); s.closePath();
    const blade = new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.003, bevelSegments: 1 });
    blade.translate(0, 0, -0.003);
    blade.rotateX(-Math.PI / 2); // +Y → -Z
    add(blade, steel(), -0.11);
    const fuller = new THREE.BoxGeometry(0.008, 0.0105, L * 0.6);
    add(fuller, darkSteel(), -0.11 - L * 0.33);
  } else if (kind === 'baton') {
    const rubber = new THREE.MeshPhongMaterial({ color: 0x1b1c1f, shininess: 30, specular: 0x333333 });
    add(cylZ(0.018, 0.018, 0.5, 14), new THREE.MeshPhongMaterial({ color: 0x0f1012, shininess: 70, specular: 0x555555 }), -0.33);
    add(cylZ(0.021, 0.021, 0.16, 14), rubber, 0.0);
    for (let i = 0; i < 5; i++) add(cylZ(0.023, 0.023, 0.008, 14), rubber, -0.06 + i * 0.03);
    add(new THREE.SphereGeometry(0.02, 12, 8), rubber, -0.58);
    add(cylZ(0.024, 0.022, 0.02, 14), darkSteel(), 0.085);
  } else if (kind === 'axe') {
    add(cylZ(0.018, 0.016, 0.84, 10), woodMat(), -0.31);
    add(cylZ(0.021, 0.021, 0.14, 10), leather(), 0.0);
    const s = new THREE.Shape();
    s.moveTo(-0.025, 0); s.lineTo(0.025, 0); s.lineTo(0.03, 0.06);
    s.quadraticCurveTo(0.09, 0.09, 0.11, 0.17);
    s.quadraticCurveTo(0, 0.19, -0.09, 0.16);
    s.quadraticCurveTo(-0.06, 0.08, -0.03, 0.06); s.closePath();
    const head = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 });
    head.translate(0, 0, -0.006);
    // head lies in the Y-Z plane: blade edge points up (+Y) from the shaft near the tip
    head.rotateY(Math.PI / 2);
    add(head, steel(), -0.66, 0, 0.012);
    add(new THREE.BoxGeometry(0.03, 0.035, 0.07), darkSteel(), -0.66);
  }
  root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  return { root, bladeRoot };
}

function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/**
 * Returns { root, face, inner }:
 *   root  – attach to grip (unscaled; collision frame space)
 *   inner – scaled visual group
 *   face  – Object3D on the front surface: embedded arrows and splats attach here
 */
export function createShield(kind, def, scale, grip) {
  const root = new THREE.Group();
  const inner = new THREE.Group();
  inner.scale.setScalar(scale);
  inner.position.set(0, (def.offsetY + grip.shieldUp), -grip.shieldForward);
  root.add(inner);
  const face = new THREE.Group();
  face.position.z = -0.002;
  inner.add(face);

  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.13, 0.025), leather());
  handle.position.set(0, -def.offsetY - grip.shieldUp, grip.shieldForward - 0.02);
  inner.add(handle);

  if (kind === 'heater') {
    // Outline traced from the T-23 artwork, fitted to the gameplay collision box
    // (width 2 x halfW, from +halfH down to -halfH - 0.02). Collision is unchanged.
    const W = def.halfW * 2, top = def.halfH, bottom = -def.halfH - 0.02, H = top - bottom;
    const s = new THREE.Shape();
    HEATER_OUTLINE.forEach(([u, v], i) => {
      const x = (u - 0.5) * W, y = bottom + v * H;
      if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
    });
    s.closePath();
    const depth = 0.028;
    const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 4 });
    // The front cap faces -Z, so seen from the front local +X is on the viewer's left:
    // mirror U so the painting reads the right way round, and map it to the outline's box.
    const procedural = repeated(heraldicShield(), -1 / W, 1 / H);
    procedural.offset.set(0.5, -bottom / H);
    const faceMat = new THREE.MeshLambertMaterial({ map: procedural });
    const mesh = new THREE.Mesh(geo, [faceMat, new THREE.MeshPhongMaterial({ color: 0x8d8f94, specular: 0xdddddd, shininess: 60 })]);
    inner.add(mesh);
    loadTexture(ASSETS.shieldHeaterFace).then((tex) => {
      if (!tex) return; // keep the procedural face
      const t = tex.clone();
      t.repeat.set(-1 / W, 1 / H);
      t.offset.set(0.5, -bottom / H);
      t.needsUpdate = true;
      t.userData.owned = true;
      const m = mesh.material[0];
      if (m.map && m.map.userData?.owned) m.map.dispose();
      m.map = t;
      m.needsUpdate = true;
    });
    const back = new THREE.Mesh(new THREE.ShapeGeometry(s), woodMat());
    back.position.z = depth + 0.007; inner.add(back);
  } else if (kind === 'riot') {
    const W = def.halfW * 2, H = def.halfH * 2;
    const s = roundedRect(W, H, 0.06);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false, curveSegments: 6 });
    const clear = new THREE.MeshPhongMaterial({ color: 0xd8ecff, transparent: true, opacity: 0.2, shininess: 100, specular: 0xffffff, depthWrite: false, side: THREE.DoubleSide });
    const edge = new THREE.MeshLambertMaterial({ color: 0x15171a });
    const mesh = new THREE.Mesh(geo, [clear, edge]);
    mesh.renderOrder = 4;
    inner.add(mesh);
    const rimShape = roundedRect(W, H, 0.06);
    rimShape.holes.push(new THREE.Path(roundedRect(W - 0.03, H - 0.03, 0.05).getPoints(24).reverse()));
    const rim = new THREE.Mesh(new THREE.ShapeGeometry(rimShape), new THREE.MeshLambertMaterial({ color: 0x15171a, side: THREE.DoubleSide }));
    rim.position.z = -0.001; inner.add(rim);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.09),
      new THREE.MeshBasicMaterial({ map: labelTexture('police', 'POLICE', { bg: 'rgba(0,0,0,0)', fg: '#ffffff', w: 512, h: 128, font: 'bold 92px sans-serif' }), transparent: true, depthWrite: false }));
    label.rotation.y = Math.PI; // readable from the front (-Z)
    label.position.set(0, H * 0.33, -0.003);
    inner.add(label);
  } else { // round viking shield
    const R = def.halfW;
    const geo = new THREE.CylinderGeometry(R, R, 0.022, 40, 1);
    geo.rotateX(-Math.PI / 2); // top cap faces -Z
    const variant = Math.floor(Math.random() * 4);
    const mesh = new THREE.Mesh(geo, [
      new THREE.MeshLambertMaterial({ color: 0x5b3b22 }),
      new THREE.MeshLambertMaterial({ map: vikingShieldFace(variant) }),
      woodMat(),
    ]);
    inner.add(mesh);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.012, 6, 40), new THREE.MeshPhongMaterial({ color: 0x5a4a38, shininess: 20 }));
    inner.add(rim);
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), darkSteel());
    boss.rotation.x = -Math.PI / 2;
    boss.scale.y = 0.6;
    boss.position.z = -0.011;
    inner.add(boss);
    face.position.z = -0.013;
  }
  root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  return { root, inner, face };
}

export function disposeObject(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        // cached procedural textures are shared – only dispose clones flagged as owned
        if (m.map && m.map.userData?.owned) m.map.dispose();
        m.dispose();
      }
    }
  });
}
