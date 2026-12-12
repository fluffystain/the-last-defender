/**
 * Continuous (swept) collision detection used for every defensive interaction.
 *
 * Projectiles are treated as spheres travelling along the segment p0→p1 covered
 * during one frame. Equipment moves too, so:
 *  - Shields are tested in the shield's own moving frame: the projectile start
 *    point is transformed by the shield pose of the previous frame and the end
 *    point by the current pose. A fast shield swipe therefore cannot "skip over"
 *    a projectile and a fast projectile cannot tunnel through the shield.
 *  - Weapons (blades/batons/axes) are capsules swept with several sub-steps,
 *    interpolating both the projectile and the blade pose.
 *
 * All results are written into caller-supplied or module-level scratch objects:
 * no allocation happens in the per-frame path.
 */
import * as V from './vec.js';

const _d1 = [0, 0, 0], _d2 = [0, 0, 0], _r = [0, 0, 0];

/** Closest points between segments p1-q1 and p2-q2 (Ericson, RTCD 5.1.9). */
export function closestSegSeg(p1, q1, p2, q2, out) {
  V.sub(_d1, q1, p1);
  V.sub(_d2, q2, p2);
  V.sub(_r, p1, p2);
  const a = V.dot(_d1, _d1), e = V.dot(_d2, _d2), f = V.dot(_d2, _r);
  const EPS = 1e-10;
  let s, t;
  if (a <= EPS && e <= EPS) { s = 0; t = 0; }
  else if (a <= EPS) { s = 0; t = V.clamp(f / e, 0, 1); }
  else {
    const c = V.dot(_d1, _r);
    if (e <= EPS) { t = 0; s = V.clamp(-c / a, 0, 1); }
    else {
      const b = V.dot(_d1, _d2);
      const denom = a * e - b * b;
      s = denom > EPS ? V.clamp((b * f - c * e) / denom, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = V.clamp(-c / a, 0, 1); }
      else if (t > 1) { t = 1; s = V.clamp((b - c) / a, 0, 1); }
    }
  }
  V.addScaled(out.c1, p1, _d1, s);
  V.addScaled(out.c2, p2, _d2, t);
  out.s = s; out.t = t;
  out.dist2 = V.distSq(out.c1, out.c2);
  return out;
}

export function makeSegResult() { return { s: 0, t: 0, dist2: 0, c1: [0, 0, 0], c2: [0, 0, 0] }; }

const _m = [0, 0, 0], _d = [0, 0, 0];
/** Earliest parameter t∈[0,1] at which a moving point p0→p1 enters sphere (c, r); -1 if none. */
export function segmentSphereT(p0, p1, c, r) {
  V.sub(_m, p0, c);
  V.sub(_d, p1, p0);
  const cc = V.dot(_m, _m) - r * r;
  if (cc <= 0) return 0;
  const a = V.dot(_d, _d);
  if (a < 1e-12) return -1;
  const b = V.dot(_m, _d);
  if (b >= 0) return -1; // moving away
  const disc = b * b - a * cc;
  if (disc < 0) return -1;
  const t = (-b - Math.sqrt(disc)) / a;
  return t >= 0 && t <= 1 ? t : -1;
}

const _capRes = makeSegResult();
/** Approximate earliest entry parameter of segment p0→p1 into capsule (a,b,r); -1 if none. */
export function segmentCapsuleT(p0, p1, a, b, r) {
  closestSegSeg(p0, p1, a, b, _capRes);
  if (_capRes.dist2 > r * r) return -1;
  const segLen = Math.sqrt(V.distSq(p0, p1));
  if (segLen < 1e-9) return 0;
  const back = Math.sqrt(Math.max(0, r * r - _capRes.dist2)) / segLen;
  return Math.max(0, _capRes.s - back);
}

/**
 * A rigid frame: origin plus orthonormal axes. For shields:
 *   right = local X, up = local Y, normal = outward face direction.
 */
export function makeFrame() {
  return { origin: [0, 0, 0], right: [1, 0, 0], up: [0, 1, 0], normal: [0, 0, -1] };
}
export function copyFrame(o, f) {
  V.copy(o.origin, f.origin); V.copy(o.right, f.right); V.copy(o.up, f.up); V.copy(o.normal, f.normal);
  return o;
}

const _tl = [0, 0, 0];
export function toLocal(out, frame, p) {
  V.sub(_tl, p, frame.origin);
  out[0] = V.dot(_tl, frame.right);
  out[1] = V.dot(_tl, frame.up);
  out[2] = V.dot(_tl, frame.normal);
  return out;
}

/** Elliptical "how far from the centre" metric: 0 = centre, 1 = rim. */
export function shieldRadiusMetric(x, y, halfW, halfH) {
  return Math.sqrt((x / halfW) * (x / halfW) + (y / halfH) * (y / halfH));
}

export function insideShield(x, y, shield, margin) {
  const a = shield.halfW + margin, b = shield.halfH + margin;
  if (shield.shape === 'rect') return Math.abs(x) <= a && Math.abs(y) <= b;
  return (x / a) * (x / a) + (y / b) * (y / b) <= 1;
}

const _l0 = [0, 0, 0], _l1 = [0, 0, 0];
/**
 * Swept projectile-vs-shield test.
 * @returns result object {t, x, y, side, centeredness} or null.
 *   t    – fraction of this frame's travel at which contact happens
 *   x,y  – contact point on the shield face (local metres)
 *   side – +1 if the projectile hit the front face, -1 the back face
 */
export function sweptShieldTest(framePrev, frameCur, p0, p1, shield, radius, tolerance, out) {
  toLocal(_l0, framePrev, p0);
  toLocal(_l1, frameCur, p1);
  const half = shield.thickness * 0.5 + radius;
  const margin = radius + tolerance;
  const side = _l0[2] >= 0 ? 1 : -1;

  let t = -1;
  // Projectile already overlapping the slab (the shield was pushed onto it).
  if (Math.abs(_l0[2]) <= half && insideShield(_l0[0], _l0[1], shield, margin)) {
    t = 0;
  } else {
    const dz = _l0[2] - _l1[2];
    if (Math.abs(dz) > 1e-12) {
      // Entry into the slab face on the incoming side
      const zf = side * half;
      if ((_l0[2] - zf) * (_l1[2] - zf) <= 0) {
        const te = (_l0[2] - zf) / dz;
        const x = _l0[0] + (_l1[0] - _l0[0]) * te, y = _l0[1] + (_l1[1] - _l0[1]) * te;
        if (te >= 0 && te <= 1 && insideShield(x, y, shield, margin)) t = te;
      }
      // Centre-plane crossing (catches grazes that enter the slab outside the rim)
      if (t < 0 && _l0[2] * _l1[2] <= 0) {
        const tc = _l0[2] / dz;
        const x = _l0[0] + (_l1[0] - _l0[0]) * tc, y = _l0[1] + (_l1[1] - _l0[1]) * tc;
        if (tc >= 0 && tc <= 1 && insideShield(x, y, shield, margin)) t = tc;
      }
    }
  }
  if (t < 0) return null;
  out.t = t;
  out.x = _l0[0] + (_l1[0] - _l0[0]) * t;
  out.y = _l0[1] + (_l1[1] - _l0[1]) * t;
  out.side = side;
  out.centeredness = shieldRadiusMetric(out.x, out.y, shield.halfW, shield.halfH);
  return out;
}
export function makeShieldResult() { return { t: 0, x: 0, y: 0, side: 1, centeredness: 0 }; }

const _sa = [0, 0, 0], _sb = [0, 0, 0], _ba = [0, 0, 0], _bt = [0, 0, 0];
const _wseg = makeSegResult();
/**
 * Swept projectile-vs-weapon test with sub-stepping.
 * Blade is a capsule base→tip with radius bladeR, moving from (prevBase, prevTip)
 * to (curBase, curTip) during the frame.
 * @returns {t, bladeS, point, normal} or null
 *   bladeS – 0 at the hilt, 1 at the tip
 *   normal – unit vector from blade contact point towards projectile centre
 */
export function sweptWeaponTest(prevBase, prevTip, curBase, curTip, p0, p1, projR, bladeR, tolerance, substeps, out) {
  const rr = projR + bladeR + tolerance;
  const rr2 = rr * rr;
  for (let i = 0; i < substeps; i++) {
    const f0 = i / substeps, f1 = (i + 1) / substeps, fm = (f0 + f1) * 0.5;
    V.lerp(_sa, p0, p1, f0);
    V.lerp(_sb, p0, p1, f1);
    V.lerp(_ba, prevBase, curBase, fm);
    V.lerp(_bt, prevTip, curTip, fm);
    closestSegSeg(_sa, _sb, _ba, _bt, _wseg);
    if (_wseg.dist2 <= rr2) {
      out.t = f0 + _wseg.s * (f1 - f0);
      out.bladeS = _wseg.t;
      V.copy(out.point, _wseg.c2);
      V.sub(out.normal, _wseg.c1, _wseg.c2);
      if (V.lengthSq(out.normal) < 1e-12) {
        V.sub(out.normal, p0, p1); // head-on: push back along incoming path
      }
      V.normalize(out.normal, out.normal);
      return out;
    }
  }
  return null;
}
export function makeWeaponResult() { return { t: 0, bladeS: 0, point: [0, 0, 0], normal: [0, 0, 0] }; }

/** Segment vs axis-aligned box (slab method). Returns entry t or -1, and the hit axis via out. */
export function segmentAABBT(p0, p1, min, max, pad, out) {
  let tmin = 0, tmax = 1, axis = -1, sign = 0;
  for (let i = 0; i < 3; i++) {
    const d = p1[i] - p0[i];
    const lo = min[i] - pad, hi = max[i] + pad;
    if (Math.abs(d) < 1e-12) {
      if (p0[i] < lo || p0[i] > hi) return -1;
    } else {
      let t1 = (lo - p0[i]) / d, t2 = (hi - p0[i]) / d;
      let s = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
      if (t1 > tmin) { tmin = t1; axis = i; sign = s; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
  }
  if (out) { out.axis = axis; out.sign = sign; }
  return axis === -1 ? (tmin === 0 ? 0 : -1) : tmin;
}
