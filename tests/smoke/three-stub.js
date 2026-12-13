/**
 * Smoke-test stand-in for Three.js (used ONLY by tests/smoke/run-smoke.py when the
 * real library cannot be downloaded). Vector/quaternion maths and the scene graph
 * are real enough to drive game logic; rendering, geometry and materials are inert
 * "universal" mocks that accept any call. It cannot validate visuals – only that the
 * game's own code runs without exceptions through complete play sessions.
 */
const universal = (() => {
  const handler = {
    get(t, p) {
      if (p === Symbol.toPrimitive) return (hint) => (hint === 'string' ? '' : 0);
      if (p === Symbol.iterator) return function* () {};
      if (p === 'then') return undefined; // not a promise
      if (p === 'length' || p === 'count') return 0;
      if (!(p in t)) t[p] = make();
      return t[p];
    },
    set(t, p, v) { t[p] = v; return true; },
    apply() { return make(); },
    construct() { return make(); },
  };
  const make = () => new Proxy(function () {}, handler);
  return make;
})();

function mockable(target) {
  return new Proxy(target, {
    get(t, p, r) {
      if (p in t || typeof p === 'symbol') return Reflect.get(t, p, r);
      t[p] = universal();
      return t[p];
    },
  });
}

export class Vector2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } set(x, y) { this.x = x; this.y = y; return this; } }
export class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; this.isVector3 = true; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  setScalar(s) { return this.set(s, s, s); }
  copy(v) { return this.set(v.x, v.y, v.z); }
  clone() { return new Vector3(this.x, this.y, this.z); }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  length() { return Math.hypot(this.x, this.y, this.z); }
  normalize() { const l = this.length() || 1; return this.multiplyScalar(1 / l); }
  negate() { return this.multiplyScalar(-1); }
  lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; }
  distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
  toArray(a = [], o = 0) { a[o] = this.x; a[o + 1] = this.y; a[o + 2] = this.z; return a; }
  fromArray(a, o = 0) { return this.set(a[o], a[o + 1], a[o + 2]); }
  applyMatrix4(m) { return this.add(m._t); }
  applyQuaternion(q) {
    const { x, y, z } = this, qx = q.x, qy = q.y, qz = q.z, qw = q.w;
    const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
    this.x = ix * qw + iw * -qx + iy * -qz - iz * -qy;
    this.y = iy * qw + iw * -qy + iz * -qx - ix * -qz;
    this.z = iz * qw + iw * -qz + ix * -qy - iy * -qx;
    return this;
  }
  transformDirection() { return this.normalize(); }
  setFromMatrixPosition(m) { return this.copy(m._t); }
  fromBufferAttribute() { return this; }
}
export class Quaternion {
  constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
  set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
  copy(q) { return this.set(q.x, q.y, q.z, q.w); }
  multiply() { return this; }
  setFromEuler(e) {
    const c1 = Math.cos(e.x / 2), c2 = Math.cos(e.y / 2), c3 = Math.cos(e.z / 2), s1 = Math.sin(e.x / 2), s2 = Math.sin(e.y / 2), s3 = Math.sin(e.z / 2);
    return this.set(s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3);
  }
  setFromUnitVectors() { return this; }
}
export class Euler {
  constructor(x = 0, y = 0, z = 0, order = 'XYZ') { this.x = x; this.y = y; this.z = z; this.order = order; }
  set(x, y, z, order) { this.x = x; this.y = y; this.z = z; if (order) this.order = order; this._cb?.(); return this; }
}
export class Matrix4 {
  constructor() { this._t = new Vector3(); }
  compose(p) { this._t.copy(p); return this; }
  multiply() { return this; }
  makeScale() { return this; }
  clone() { const m = new Matrix4(); m._t.copy(this._t); return m; }
  extractBasis(x, y, z) { x.set(1, 0, 0); y.set(0, 1, 0); z.set(0, 0, 1); return this; }
}
export class Color {
  constructor() { this.r = 1; this.g = 1; this.b = 1; }
  set() { return this; } setHex() { return this; } offsetHSL() { return this; } getHexString() { return 'ffffff'; }
}
export class Sphere { constructor() { this.center = new Vector3(); this.radius = 1; } copy() { return this; } applyMatrix4() { return this; } }
export class TextureLoader { loadAsync() { return Promise.resolve(mockable({ repeat: new Vector2(), offset: new Vector2(), userData: {}, clone() { return this; } })); } }
export class PMREMGenerator { constructor() { return mockable(this); } fromScene() { return mockable({ texture: {}, dispose() {} }); } }

class Object3D {
  constructor(geometry, material) {
    this.geometry = geometry; this.material = material;
    this.position = new Vector3(); this.scale = new Vector3(1, 1, 1);
    this.quaternion = new Quaternion();
    this.rotation = new Euler();
    this.rotation._cb = () => this.quaternion.setFromEuler(this.rotation);
    this.children = []; this.parent = null; this.visible = true; this.name = '';
    this.userData = {}; this.matrixWorld = new Matrix4(); this.matrix = new Matrix4();
    this.isObject3D = true;
    return mockable(this);
  }
  add(...o) { for (const c of o) { c.removeFromParent?.(); c.parent = this; this.children.push(c); } return this; }
  remove(c) { const i = this.children.indexOf(c); if (i !== -1) this.children.splice(i, 1); c.parent = null; return this; }
  removeFromParent() { if (this.parent) this.parent.remove(this); return this; }
  attach(o) { return this.add(o); }
  traverse(fn) { fn(this); for (const c of this.children) c.traverse(fn); }
  getObjectByName(n) { if (this.name === n) return this; for (const c of this.children) { const r = c.getObjectByName(n); if (r) return r; } return undefined; }
  updateMatrixWorld() { this.matrixWorld._t.copy(this.position); }
  updateWorldMatrix() { this.updateMatrixWorld(); }
  updateMatrix() {}
  lookAt() {}
}
export class Group extends Object3D {}
export class Scene extends Object3D {}
export class Mesh extends Object3D {}
export class InstancedMesh extends Object3D { constructor(g, m, n) { super(g, m); this.count = n; } }
export class Points extends Object3D {}
export class Line extends Object3D {}
export class LineSegments extends Object3D {}
export class Sprite extends Object3D { constructor(material) { super(undefined, material); } }
export class PerspectiveCamera extends Object3D { constructor(fov = 75) { super(); this.fov = fov; } }
export class HemisphereLight extends Object3D { constructor(a, b, i = 1) { super(); this.intensity = i; } }
export class DirectionalLight extends Object3D { constructor(c, i = 1) { super(); this.intensity = i; } }
export class PointLight extends Object3D { constructor(c, i = 1) { super(); this.intensity = i; } }

export class WebGLRenderer {
  constructor() {
    this.domElement = document.createElement('canvas');
    const ctrl = () => new Group();
    this.xr = mockable({ enabled: false, getController: ctrl, getControllerGrip: ctrl, setReferenceSpaceType() {}, setFoveation() {}, setFramebufferScaleFactor() {}, getReferenceSpace: () => null, setSession: async () => {} });
    return mockable(this);
  }
  setAnimationLoop(fn) { this.loop = fn; }
  setPixelRatio(r) { this.pr = r; }
  getPixelRatio() { return this.pr || 1; }
  setSize() {}
  render() { this.frames = (this.frames || 0) + 1; }
}

export class Raycaster { set() {} setFromCamera() {} intersectObject() { return []; } get ray() { return { origin: new Vector3(), direction: new Vector3(0, 0, -1) }; } }

const MOCKS = ['BoxGeometry', 'BufferAttribute', 'BufferGeometry', 'CanvasTexture', 'CatmullRomCurve3', 'CircleGeometry', 'ConeGeometry',
  'CylinderGeometry', 'DodecahedronGeometry', 'ExtrudeGeometry', 'Float32BufferAttribute', 'Fog', 'IcosahedronGeometry', 'LatheGeometry',
  'LineBasicMaterial', 'MeshBasicMaterial', 'MeshStandardMaterial', 'MeshLambertMaterial', 'MeshPhongMaterial', 'Path', 'PlaneGeometry', 'PointsMaterial',
  'ShaderMaterial', 'Shape', 'ShapeGeometry', 'SphereGeometry', 'SpriteMaterial', 'TorusGeometry', 'TubeGeometry'];
const mockClass = () => class { constructor(...args) { this.args = args; return mockable(this); } };
export const { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, ConeGeometry, CylinderGeometry,
  DodecahedronGeometry, ExtrudeGeometry, Float32BufferAttribute, Fog, IcosahedronGeometry, LatheGeometry, LineBasicMaterial, MeshBasicMaterial, MeshStandardMaterial,
  MeshLambertMaterial, MeshPhongMaterial, Path, PlaneGeometry, PointsMaterial, ShaderMaterial, Shape, ShapeGeometry, SphereGeometry,
  SpriteMaterial, TorusGeometry, TubeGeometry } = Object.fromEntries(MOCKS.map((n) => [n, mockClass()]));

export const MathUtils = {
  clamp: (v, a, b) => Math.min(b, Math.max(a, v)),
  lerp: (a, b, t) => a + (b - a) * t,
  degToRad: (d) => (d * Math.PI) / 180,
};
export const ACESFilmicToneMapping = 4, PCFSoftShadowMap = 2, ClampToEdgeWrapping = 1001;
export const AdditiveBlending = 2, NormalBlending = 1, BackSide = 1, DoubleSide = 2, DynamicDrawUsage = 35048, RepeatWrapping = 1000, SRGBColorSpace = 'srgb';
