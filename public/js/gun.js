// The Camouflage Gun: scanning, target highlighting, beam, cooldown, ammo + reload animation
import * as THREE from 'three';
import { M, ANIMALS } from './animals.js';

export class CamoGun {
  constructor() {
    this.root = new THREE.Group();
    this.model = new THREE.Group();
    this.root.add(this.model);
    const body = M('#7c4dff', { rough: 0.35, metal: 0.3 });
    const accent = M('#ffea00', { rough: 0.4 });
    const dark = M('#263238', { rough: 0.5, metal: 0.5 });
    const glow = new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x00e5ff, emissiveIntensity: 2 });
    this.glowMat = glow;
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); this.model.add(m); return m; };
    // body + grip
    add(new THREE.BoxGeometry(0.07, 0.09, 0.22), body, 0, 0, 0);
    add(new THREE.BoxGeometry(0.05, 0.12, 0.06), dark, 0, -0.09, 0.07, 0.3);
    add(new THREE.TorusGeometry(0.03, 0.008, 6, 12, Math.PI), dark, 0, -0.055, 0.01, 0, Math.PI / 2);
    // glowing core tank
    this.core = add(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 12), glow, 0, 0.07, 0.03, Math.PI / 2);
    add(new THREE.TorusGeometry(0.033, 0.006, 6, 16), accent, 0, 0.07, -0.02);
    add(new THREE.TorusGeometry(0.033, 0.006, 6, 16), accent, 0, 0.07, 0.08);
    // spinning barrel rings
    this.barrel = new THREE.Group();
    this.barrel.position.set(0, 0.0, -0.12);
    this.model.add(this.barrel);
    const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.18, 12), dark); bm.rotation.x = Math.PI / 2; bm.position.z = -0.08; this.barrel.add(bm);
    for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.04 - i * 0.004, 0.007, 6, 16), i % 2 ? accent : M('#ff4081')); r.position.z = -0.03 - i * 0.055; this.barrel.add(r); }
    // satellite dish tip
    const dish = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.05, 16, 1, true), M('#b0bec5', { metal: 0.8, rough: 0.2 })); dish.rotation.x = Math.PI / 2; dish.position.z = -0.2; this.barrel.add(dish);
    this.muzzle = new THREE.Object3D(); this.muzzle.position.set(0, 0, -0.24); this.barrel.add(this.muzzle);
    // ammo LEDs
    this.leds = [];
    for (let i = 0; i < 5; i++) { const l = add(new THREE.SphereGeometry(0.008, 6, 6), new THREE.MeshBasicMaterial({ color: 0x00ff66 }), 0.037, 0.02, -0.06 + i * 0.03); this.leds.push(l); }
    // animal indicator screen
    this.screenCanvas = document.createElement('canvas'); this.screenCanvas.width = 128; this.screenCanvas.height = 64;
    this.screenTex = new THREE.CanvasTexture(this.screenCanvas);
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    const scr = add(new THREE.PlaneGeometry(0.09, 0.045), new THREE.MeshBasicMaterial({ map: this.screenTex }), 0, 0.048, 0.07, -Math.PI / 2.4);
    this.screen = scr;
    this.root.traverse(o => { if (o.isMesh) o.castShadow = false; });
    this.maxAmmo = 5; this.ammo = 5;
    this.cooldown = 0; this.cooldownMax = 1.1;
    this.reloading = 0; this.reloadMax = 1.8;
    this.kick = 0; this.spin = 0;
    this.target = null;
    this.lastScan = null;
    this.setIndicator('human');
  }
  setIndicator(key, scanLabel) {
    const g = this.screenCanvas.getContext('2d');
    g.fillStyle = '#001018'; g.fillRect(0, 0, 128, 64);
    g.fillStyle = '#00e5ff'; g.font = 'bold 13px monospace'; g.textAlign = 'left';
    g.fillText(scanLabel ? 'SCAN:' : 'FORM:', 6, 16);
    g.font = '30px sans-serif';
    const d = ANIMALS[key];
    g.fillText(d ? d.icon : '?', 8, 52);
    g.font = 'bold 14px monospace'; g.fillStyle = '#ffffff';
    g.fillText((scanLabel || (d ? d.name : key)).slice(0, 10), 46, 42);
    this.screenTex.needsUpdate = true;
    this.indicatorKey = key + (scanLabel || '');
  }
  get ready() { return this.cooldown <= 0 && this.reloading <= 0 && this.ammo > 0; }
  startReload(audio) {
    if (this.reloading > 0 || this.ammo === this.maxAmmo) return;
    this.reloading = this.reloadMax;
    audio && audio.reload();
  }
  // aim from origin along dir; targets: [{pos, r, kind, label, ...}]
  scan(origin, dir, targets, phys, maxDist = 70) {
    let best = null, bestT = maxDist;
    for (const tg of targets) {
      const oc = tmp.subVectors(tg.pos, origin);
      const tca = oc.dot(dir);
      if (tca < 0 || tca > bestT) continue;
      const d2 = oc.lengthSq() - tca * tca;
      // generous aim assist cone that grows with distance
      const rr = tg.r * 1.15 + tca * 0.02;
      if (d2 > rr * rr) continue;
      if (!phys.visible(origin.x, origin.y, origin.z, tg.pos.x, tg.pos.y, tg.pos.z)) continue;
      best = tg; bestT = tca;
    }
    this.target = best;
    return best;
  }
  fire(audio) {
    if (this.reloading > 0) return null;
    if (this.cooldown > 0) return null;
    if (this.ammo <= 0) { audio && audio.gunEmpty(); this.startReload(audio); return null; }
    this.ammo--;
    this.cooldown = this.cooldownMax;
    this.kick = 1;
    audio && audio.gunShot();
    if (this.ammo === 0) setTimeout(() => this.startReload(audio), 400);
    return { target: this.target };
  }
  muzzleWorld(out) { return this.muzzle.getWorldPosition(out); }
  update(dt, t) {
    if (this.cooldown > 0) this.cooldown -= dt;
    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloading <= 0) this.ammo = this.maxAmmo;
    }
    this.kick = Math.max(0, this.kick - dt * 6);
    this.spin += dt * (this.target ? 14 : 3) + this.kick * 0.6;
    this.barrel.rotation.z = this.spin;
    // reload animation: tilt + spin the gun
    const rl = this.reloading > 0 ? Math.sin((1 - this.reloading / this.reloadMax) * Math.PI) : 0;
    this.model.rotation.set(this.kick * 0.5 + rl * 0.9, 0, rl * 2.4);
    this.model.position.z = this.kick * 0.05;
    this.glowMat.emissiveIntensity = 1 + Math.sin(t * 8) * 0.5 + (this.ready ? 1 : -0.5);
    this.glowMat.emissive.setHex(this.ready ? 0x00e5ff : 0xff1744);
    this.leds.forEach((l, i) => { l.material.color.setHex(i < this.ammo ? 0x00ff66 : 0x330000); });
  }
}
const tmp = new THREE.Vector3();
