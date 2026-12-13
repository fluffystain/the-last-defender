/**
 * Lighting stage: converts the prototype's Lambert/Phong materials to physically
 * based MeshStandardMaterial so steel, wood and stone respond to light and to the
 * sky-derived environment map. Shared materials stay shared (one conversion each).
 */
import * as THREE from 'three';

const converted = new WeakMap();

function luminance(c) { return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; }

function convert(m) {
  if (converted.has(m)) return converted.get(m);
  let out = m;
  if (m.isMeshLambertMaterial || m.isMeshPhongMaterial) {
    const phong = m.isMeshPhongMaterial;
    let roughness = 0.88, metalness = 0;
    if (phong) {
      roughness = THREE.MathUtils.clamp(1 - (m.shininess || 30) / 110, 0.18, 0.85);
      const greyish = Math.abs(m.color.r - m.color.b) < 0.12 && Math.abs(m.color.g - m.color.b) < 0.12;
      metalness = m.specular && luminance(m.specular) > 0.6 && greyish && !m.transparent ? 0.85 : 0.05;
    }
    out = new THREE.MeshStandardMaterial({
      name: m.name, color: m.color.clone(), map: m.map, vertexColors: m.vertexColors,
      flatShading: m.flatShading, side: m.side, transparent: m.transparent, opacity: m.opacity,
      alphaTest: m.alphaTest, depthWrite: m.depthWrite, emissive: m.emissive ? m.emissive.clone() : undefined,
      roughness, metalness, fog: m.fog,
    });
    if (m.polygonOffset) { out.polygonOffset = true; out.polygonOffsetFactor = m.polygonOffsetFactor; }
    out.userData = { ...m.userData, upgradedFrom: m.type };
    m.dispose();
  }
  converted.set(m, out);
  return out;
}

/** Upgrade every mesh material under `root` (skips shader, basic, sprite and point materials). */
export function upgradeToPBR(root) {
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    o.material = Array.isArray(o.material) ? o.material.map(convert) : convert(o.material);
  });
}

/**
 * Shadows only near the player: receivers within `receiveRadius`, casters within
 * `castRadius`. Distant crowds, hills and mountains never enter the shadow pass.
 */
export function setupShadows(root, { castRadius = 9, receiveRadius = 26 } = {}) {
  const s = new THREE.Sphere();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || o.isSprite) return;
    const g = o.geometry;
    if (!g) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (o.isInstancedMesh && !o.boundingSphere) o.computeBoundingSphere();
    s.copy(o.isInstancedMesh ? o.boundingSphere : g.boundingSphere).applyMatrix4(o.matrixWorld);
    const d = Math.hypot(s.center.x, s.center.z) - s.radius;
    const big = s.radius > 60;
    o.receiveShadow = !big && d < receiveRadius;
    o.castShadow = !big && d < castRadius && s.radius < 14;
  });
}
