/**
 * Loads runtime art from the game's own `assets/` folder (never from a third-party
 * server). Every request is cached, and a failed load resolves to null so the
 * procedural fallback stays on screen and play continues.
 */
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const cache = new Map();

/** Paths are relative to the page, so the same build works at / and at /preview/. */
export function loadTexture(path, { srgb = true, anisotropy = 8, wrap = THREE.ClampToEdgeWrapping, flipY = true } = {}) {
  if (cache.has(path)) return cache.get(path);
  const p = loader.loadAsync(`./${path}`).then((tex) => {
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    tex.wrapS = tex.wrapT = wrap;
    tex.flipY = flipY;
    tex.needsUpdate = true;
    return tex;
  }).catch((err) => {
    console.warn(`[assets] could not load ${path}; keeping the procedural fallback`, err?.message || err);
    cache.delete(path);
    return null;
  });
  cache.set(path, p);
  return p;
}

/** Runtime asset paths, in one place so tests can check every file exists. */
export const ASSETS = {
  shieldHeaterFace: 'assets/castle/tex/T-23_shield_heater_face_albedo.png',
  bannerCrown: 'assets/castle/tex/T-18_banner_crown_albedo.png',
};
