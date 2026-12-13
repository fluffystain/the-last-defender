/**
 * Weapon and shield management: builds the level's equipment, attaches it to the
 * correct hands, and every frame produces world-space collision data for the
 * previous and current frame (needed by the swept collision tests).
 */
import * as THREE from 'three';
import { EQUIPMENT } from '../config/levels.js';
import { GRIP, PHYSICS, SHIELD_SIZES } from '../config/gameConfig.js';
import { handRoles } from '../core/Settings.js';
import { makeFrame, copyFrame } from '../physics/collision.js';
import { createWeapon, createShield, disposeObject } from './models.js';
import { splatTexture } from '../environments/textures.js';
import { upgradeToPBR } from '../render/materials.js';

const MAX_SPLATS = 6;

export class Equipment {
  constructor(scene, controllers) {
    this.scene = scene;
    this.controllers = controllers;
    this.roles = handRoles('right');
    this.weapon = null;
    this.shield = null;
    this.active = { weapon: false, shield: false };
    this.embedded = [];
    this.splats = [];
    this.onWildSwing = null;
    this._wildCooldown = 0;
    this._fresh = true;

    // Collision state (plain arrays for the physics module)
    this.blade = { prevBase: [0, 0, 0], prevTip: [0, 0, 0], base: [0, 0, 0], tip: [0, 0, 0], baseVel: [0, 0, 0], tipVel: [0, 0, 0], radius: 0.035, speed: 0 };
    this.shieldFrame = makeFrame();
    this.shieldFramePrev = makeFrame();
    this.shieldVel = [0, 0, 0];
    this.shieldDesc = null;

    this._v = new THREE.Vector3();
    this._x = new THREE.Vector3(); this._y = new THREE.Vector3(); this._z = new THREE.Vector3();
    this._center = new THREE.Vector3();
    this.debugMeshes = [];
  }

  build(level, settings) {
    this.dispose();
    this.levelId = level.id;
    const wDef = EQUIPMENT[level.weapon];
    const sDef = EQUIPMENT[level.shield];
    const scale = SHIELD_SIZES[settings.shieldSize]?.scale ?? 1;

    const w = createWeapon(level.weapon);
    w.bladeRoot.rotation.x = GRIP.weaponTiltX;
    this.weapon = { ...w, def: wDef };
    this.blade.radius = wDef.radius;

    const s = createShield(level.shield, sDef, scale, GRIP);
    const mount = new THREE.Group(); // grip-relative tilt (collision frame follows automatically)
    mount.rotation.x = GRIP.shieldTiltX;
    mount.add(s.root);
    this.shield = { ...s, mount, def: sDef };
    this.shieldDesc = {
      shape: sDef.shape, halfW: sDef.halfW * scale, halfH: sDef.halfH * scale, thickness: sDef.thickness * scale,
      embeddable: sDef.embeddable, sound: sDef.sound,
    };
    // Collision centre of the shield in grip space (middle of the slab)
    this._centerLocal = new THREE.Vector3(0, sDef.offsetY + GRIP.shieldUp, -GRIP.shieldForward + this.shieldDesc.thickness * 0.5);

    // Splat decals (tomatoes) – pooled
    const splatMat = new THREE.MeshBasicMaterial({ map: splatTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const splatGeo = new THREE.PlaneGeometry(0.16, 0.16);
    splatGeo.rotateY(Math.PI); // face -Z
    for (let i = 0; i < MAX_SPLATS; i++) {
      const m = new THREE.Mesh(splatGeo, splatMat.clone());
      m.visible = false;
      m.userData.life = 0;
      s.face.add(m);
      this.splats.push(m);
    }
    upgradeToPBR(this.weapon.root);
    upgradeToPBR(this.shield.root);
    for (const r of [this.weapon.root, this.shield.root]) r.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this._buildDebug();
    this.setHandedness(settings.handedness);
  }

  setHandedness(handedness) {
    this.roles = handRoles(handedness);
    this.attach();
  }

  /** (Re)attach equipment to the grips of the correct physical hands. */
  attach() {
    if (!this.weapon) return;
    const wg = this.controllers.getGrip(this.roles.weapon);
    const sg = this.controllers.getGrip(this.roles.shield);
    if (wg) wg.add(this.weapon.root);
    if (sg) sg.add(this.shield.mount);
    this._fresh = true;
  }

  setVisible(v) {
    if (!this.weapon) return;
    this.weapon.root.visible = v;
    this.shield.root.visible = v;
  }

  resetHistory() { this._fresh = true; }

  update(dt) {
    if (!this.weapon) return;
    this.active.weapon = this.controllers.isTracked(this.roles.weapon) && this.weapon.root.visible;
    this.active.shield = this.controllers.isTracked(this.roles.shield) && this.shield.root.visible;
    const b = this.blade;

    // --- weapon -----------------------------------------------------------
    for (let i = 0; i < 3; i++) { b.prevBase[i] = b.base[i]; b.prevTip[i] = b.tip[i]; }
    const br = this.weapon.bladeRoot;
    br.updateWorldMatrix(true, false);
    const def = this.weapon.def;
    this._v.set(0, 0, -def.bladeStart).applyMatrix4(br.matrixWorld); this._v.toArray(b.base);
    this._v.set(0, 0, -def.length).applyMatrix4(br.matrixWorld); this._v.toArray(b.tip);

    // --- shield -----------------------------------------------------------
    copyFrame(this.shieldFramePrev, this.shieldFrame);
    const sr = this.shield.root;
    sr.updateWorldMatrix(true, false);
    this._center.copy(this._centerLocal).applyMatrix4(sr.matrixWorld);
    sr.matrixWorld.extractBasis(this._x, this._y, this._z);
    this._x.normalize(); this._y.normalize(); this._z.normalize().negate(); // front face looks along -Z
    const f = this.shieldFrame;
    this._center.toArray(f.origin); this._x.toArray(f.right); this._y.toArray(f.up); this._z.toArray(f.normal);

    if (this._fresh || dt <= 0) {
      for (let i = 0; i < 3; i++) { b.prevBase[i] = b.base[i]; b.prevTip[i] = b.tip[i]; b.baseVel[i] = 0; b.tipVel[i] = 0; this.shieldVel[i] = 0; }
      copyFrame(this.shieldFramePrev, f);
      this._fresh = false;
    } else {
      const inv = 1 / dt;
      for (let i = 0; i < 3; i++) {
        b.baseVel[i] = (b.base[i] - b.prevBase[i]) * inv;
        b.tipVel[i] = (b.tip[i] - b.prevTip[i]) * inv;
        this.shieldVel[i] = (f.origin[i] - this.shieldFramePrev.origin[i]) * inv;
      }
    }
    const sp = Math.hypot(b.tipVel[0], b.tipVel[1], b.tipVel[2]);
    b.speed += (sp - b.speed) * Math.min(1, dt * 20); // smoothed for UI / wild detection
    this._wildCooldown -= dt;
    if (b.speed > PHYSICS.weapon.wildSwing * 1.1 && this._wildCooldown <= 0 && this.active.weapon) {
      this._wildCooldown = 1.2;
      this.onWildSwing?.();
    }

    // Fade splats
    for (const m of this.splats) {
      if (!m.visible) continue;
      m.userData.life -= dt;
      m.material.opacity = Math.min(1, m.userData.life / 2);
      if (m.userData.life <= 0) m.visible = false;
    }
  }

  /** Weapon velocity at a fraction s along the blade (0 hilt → 1 tip). */
  weaponVelAt(s, out) {
    const b = this.blade;
    for (let i = 0; i < 3; i++) out[i] = b.baseVel[i] + (b.tipVel[i] - b.baseVel[i]) * s;
    return out;
  }

  /** Stick a projectile mesh into the shield. Returns a displaced (oldest) mesh, if any. */
  embed(mesh) {
    this.shield.face.attach(mesh);
    this.embedded.push(mesh);
    if (this.embedded.length > PHYSICS.maxEmbeddedOnShield) return this.embedded.shift();
    return null;
  }

  unembed(mesh) {
    const i = this.embedded.indexOf(mesh);
    if (i !== -1) this.embedded.splice(i, 1);
  }

  addSplat(localX, localY) {
    let m = this.splats.find((s) => !s.visible) || this.splats.reduce((a, b2) => (a.userData.life < b2.userData.life ? a : b2));
    const sc = this.shield.inner.scale.x;
    m.position.set(localX / sc, localY / sc, -0.001); // collision frame origin == inner group origin
    m.rotation.z = Math.random() * Math.PI * 2;
    m.scale.setScalar(0.8 + Math.random() * 0.5);
    m.userData.life = 10;
    m.material.opacity = 1;
    m.visible = true;
  }

  _buildDebug() {
    const mat = new THREE.MeshBasicMaterial({ color: 0x00ff88, wireframe: true, transparent: true, opacity: 0.6, depthTest: false });
    const d = this.shieldDesc;
    const sGeo = d.shape === 'rect'
      ? new THREE.BoxGeometry(d.halfW * 2, d.halfH * 2, d.thickness)
      : new THREE.CylinderGeometry(1, 1, d.thickness, 24).rotateX(Math.PI / 2);
    const sMesh = new THREE.Mesh(sGeo, mat);
    if (d.shape !== 'rect') sMesh.scale.set(d.halfW, d.halfH, 1);
    sMesh.position.copy(this._centerLocal);
    this.shield.root.add(sMesh);
    const def = this.weapon.def;
    const len = def.length - def.bladeStart;
    const wGeo = new THREE.CylinderGeometry(def.radius, def.radius, len, 8).rotateX(Math.PI / 2);
    const wMesh = new THREE.Mesh(wGeo, mat);
    wMesh.position.z = -(def.bladeStart + len / 2);
    this.weapon.bladeRoot.add(wMesh);
    this.debugMeshes = [sMesh, wMesh];
    this.setDebugVisible(false);
  }

  setDebugVisible(v) { for (const m of this.debugMeshes) m.visible = v; }

  /** Remove embedded projectiles (returned so the projectile manager can recycle them). */
  takeEmbedded() {
    const list = this.embedded.slice();
    this.embedded.length = 0;
    return list;
  }

  dispose() {
    if (!this.weapon) return;
    this.weapon.root.removeFromParent();
    this.shield.mount.removeFromParent();
    disposeObject(this.weapon.root);
    disposeObject(this.shield.root);
    this.weapon = null; this.shield = null;
    this.splats = [];
    this.embedded = [];
    this.debugMeshes = [];
  }
}
