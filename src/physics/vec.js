/**
 * Minimal allocation-free 3D vector helpers operating on plain arrays [x, y, z].
 * Every function writes into an `out` argument so the hot path creates no garbage.
 * Kept independent from Three.js so collision maths can be unit-tested in Node.
 */

export const vec = (x = 0, y = 0, z = 0) => [x, y, z];

export function set(o, x, y, z) { o[0] = x; o[1] = y; o[2] = z; return o; }
export function copy(o, a) { o[0] = a[0]; o[1] = a[1]; o[2] = a[2]; return o; }
export function add(o, a, b) { o[0] = a[0] + b[0]; o[1] = a[1] + b[1]; o[2] = a[2] + b[2]; return o; }
export function sub(o, a, b) { o[0] = a[0] - b[0]; o[1] = a[1] - b[1]; o[2] = a[2] - b[2]; return o; }
export function scale(o, a, s) { o[0] = a[0] * s; o[1] = a[1] * s; o[2] = a[2] * s; return o; }
export function addScaled(o, a, b, s) { o[0] = a[0] + b[0] * s; o[1] = a[1] + b[1] * s; o[2] = a[2] + b[2] * s; return o; }
export function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
export function cross(o, a, b) {
  const x = a[1] * b[2] - a[2] * b[1];
  const y = a[2] * b[0] - a[0] * b[2];
  const z = a[0] * b[1] - a[1] * b[0];
  o[0] = x; o[1] = y; o[2] = z; return o;
}
export function length(a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); }
export function lengthSq(a) { return a[0] * a[0] + a[1] * a[1] + a[2] * a[2]; }
export function distSq(a, b) {
  const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2];
  return x * x + y * y + z * z;
}
export function dist(a, b) { return Math.sqrt(distSq(a, b)); }
export function normalize(o, a) {
  const l = length(a);
  if (l < 1e-9) { o[0] = 0; o[1] = 0; o[2] = 0; return o; }
  return scale(o, a, 1 / l);
}
export function lerp(o, a, b, t) {
  o[0] = a[0] + (b[0] - a[0]) * t;
  o[1] = a[1] + (b[1] - a[1]) * t;
  o[2] = a[2] + (b[2] - a[2]) * t;
  return o;
}
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
