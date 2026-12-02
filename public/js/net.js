// Socket.IO multiplayer client + interpolated remote players
import * as THREE from 'three';
import { buildAnimal, attachHat, applySkin, M, ANIMALS } from './animals.js';
import { buildOwnerModel } from './owner.js';

export class Net {
  constructor() {
    this.socket = null; this.room = null; this.you = null; this.handlers = {};
    this.connected = false;
  }
  get active() { return !!(this.socket && this.room); }
  get isHost() { return !this.room || this.room.hostId === this.you; }
  on(ev, fn) { (this.handlers[ev] = this.handlers[ev] || []).push(fn); }
  emitLocal(ev, data) { (this.handlers[ev] || []).forEach(f => f(data)); }
  connect() {
    if (this.socket) return Promise.resolve();
    if (typeof io === 'undefined') return Promise.reject(new Error('Socket.IO client not loaded. Is the server running?'));
    return new Promise((resolve, reject) => {
      this.socket = io({ transports: ['websocket', 'polling'], reconnectionAttempts: 8 });
      const s = this.socket;
      const to = setTimeout(() => reject(new Error('Could not reach the multiplayer server')), 8000);
      s.on('connect', () => { clearTimeout(to); this.connected = true; this.you = s.id; this.emitLocal('connect'); resolve(); });
      s.on('disconnect', () => { this.connected = false; this.emitLocal('disconnect'); });
      s.on('connect_error', (e) => { this.emitLocal('error', e.message); });
      for (const ev of ['roomUpdate', 'playerJoined', 'playerLeft', 'hostChanged', 'roundStart', 'roundEnd', 'lobby', 's', 'w', 'ev', 'playerCaught', 'playerEscaped']) {
        s.on(ev, (d) => {
          if (ev === 'roomUpdate') this.room = d;
          if (ev === 'hostChanged' && this.room) this.room.hostId = d.hostId;
          this.emitLocal(ev, d);
        });
      }
    });
  }
  async createRoom(name, mode, hat, skin) {
    await this.connect();
    return new Promise((res) => this.socket.emit('createRoom', { name, mode, hat, skin }, (r) => { if (r.ok) { this.room = r.room; this.you = r.you; } res(r); }));
  }
  async joinRoom(code, name, hat, skin) {
    await this.connect();
    return new Promise((res) => this.socket.emit('joinRoom', { code, name, hat, skin }, (r) => { if (r.ok) { this.room = r.room; this.you = r.you; } res(r); }));
  }
  leave() { if (this.socket) this.socket.emit('leaveRoom'); this.room = null; }
  setMode(m) { this.socket && this.socket.emit('setMode', m); }
  startRound() { this.socket && this.socket.emit('startRound'); }
  backToLobby() { this.socket && this.socket.emit('backToLobby'); }
  sendState(st) { if (this.active) this.socket.volatile.emit('s', st); }
  sendWorld(w) { if (this.active) this.socket.emit('w', w); } // reliable: volatile packets get dropped when sent right after a state packet
  event(t, data = {}) { if (this.active) this.socket.emit('ev', Object.assign({ t }, data)); }
  caught(id, by) { if (this.active) this.socket.emit('caught', { id, by }); }
  escaped(info) { if (this.active) this.socket.emit('escaped', info); }
  timeUp() { if (this.active) this.socket.emit('timeUp'); }
  soloScore(info) { this.connect().then(() => this.socket.emit('soloScore', info)).catch(() => {}); }
}

function nameTag(text, color = '#ffffff') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.beginPath(); g.roundRect ? g.roundRect(8, 8, 240, 48, 16) : g.rect(8, 8, 240, 48); g.fill();
  g.fillStyle = color; g.font = 'bold 30px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 33);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(1.2, 0.3, 1); s.renderOrder = 15;
  return s;
}

export class RemotePlayer {
  constructor(scene, info) {
    this.scene = scene; this.id = info.id; this.name = info.name; this.hat = info.hat; this.skin = info.skin;
    this.snaps = [];
    this.animal = null; this.team = info.team || 'animal';
    this.group = new THREE.Group(); scene.add(this.group);
    this.tag = nameTag(this.name);
    scene.add(this.tag);
    const hg = new THREE.SphereGeometry(0.07, 10, 8);
    this.hands = [new THREE.Mesh(hg, M('#ffcc80')), new THREE.Mesh(hg, M('#ffcc80'))];
    this.hands.forEach(h => scene.add(h));
    this.cur = { p: new THREE.Vector3(), h: new THREE.Vector3(), l: new THREE.Vector3(), r: new THREE.Vector3(), y: 0, bY: 0 };
    this.state = {};
    this.setAnimal('human');
  }
  setTeam(team) { if (team !== this.team) { this.team = team; const a = this.animal; this.animal = null; this.setAnimal(a); } }
  setAnimal(key) {
    if (key === this.animal) return;
    this.animal = key;
    if (this.model) this.group.remove(this.model.root);
    if (this.team === 'owner') {
      const m = buildOwnerModel();
      this.model = { root: m.root, animate: (dt, st) => m.animate(dt, { speed: st.speed, mode: st.speed > 3 ? 'chase' : 'patrol', t: st.t }), head: m.head };
    } else {
      this.model = buildAnimal(key);
      applySkin(this.model, this.skin);
      attachHat(this.model, this.hat);
    }
    this.group.add(this.model.root);
    const d = ANIMALS[key] || ANIMALS.human;
    const s = Math.max(0.6, Math.min(2, d.eyeH / 1.6));
    this.hands.forEach(h => h.scale.setScalar(s));
    this.eyeH = this.team === 'owner' ? 1.8 : d.eyeH;
    this.r = d.r;
  }
  push(st) {
    st._t = performance.now();
    this.snaps.push(st);
    if (this.snaps.length > 30) this.snaps.shift();
    if (st.a && st.a !== this.animal) this.setAnimal(st.a);
  }
  update(dt, t) {
    const renderT = performance.now() - 110;
    const sn = this.snaps;
    if (!sn.length) return;
    let a = sn[0], b = sn[0];
    for (let i = 0; i < sn.length - 1; i++) { if (sn[i]._t <= renderT && sn[i + 1]._t >= renderT) { a = sn[i]; b = sn[i + 1]; break; } a = b = sn[sn.length - 1]; }
    const k = a === b ? 1 : (renderT - a._t) / (b._t - a._t);
    const L = (va, vb, out) => out.set(va[0] + (vb[0] - va[0]) * k, va[1] + (vb[1] - va[1]) * k, va[2] + (vb[2] - va[2]) * k);
    L(a.p, b.p, this.cur.p); L(a.h, b.h, this.cur.h); L(a.l, b.l, this.cur.l); L(a.r, b.r, this.cur.r);
    let dy = b.y - a.y; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283;
    this.cur.y = a.y + dy * k;
    this.cur.bY = (a.bY ?? a.p[1]) + ((b.bY ?? b.p[1]) - (a.bY ?? a.p[1])) * k;
    this.state = b;
    this.group.position.set(this.cur.h.x, this.cur.bY, this.cur.h.z);
    if (b.po === 'submerge') this.group.position.y -= this.eyeH * 0.5;
    this.group.rotation.y = this.cur.y;
    this.model.animate(dt, { speed: b.sp || 0, air: !!b.ai, pose: b.po || 'stand', t, swim: !!b.w });
    this.hands[0].position.copy(this.cur.l); this.hands[1].position.copy(this.cur.r);
    const hidden = b.po === 'shell' || b.po === 'submerge';
    this.hands.forEach(h => h.visible = !hidden && this.team !== 'owner');
    this.tag.position.set(this.cur.h.x, this.cur.h.y + 0.55 + (this.eyeH > 2 ? 0.4 : 0), this.cur.h.z);
    this.tag.visible = !this.hideTag;
  }
  get head() { return this.cur.h; }
  get feet() { return new THREE.Vector3(this.cur.h.x, this.cur.bY, this.cur.h.z); }
  dispose() { this.scene.remove(this.group); this.scene.remove(this.tag); this.hands.forEach(h => this.scene.remove(h)); }
}
