// Animal definitions + procedural stylized 3D models with procedural animation.
// Every model faces -Z (same as the camera) and stands on y = 0.
import * as THREE from 'three';
import { Tex } from './textures.js';

// ------------------------------------------------------------------ definitions
// r = body collision radius, eyeH = eye height, speed/jump/climb multipliers, swim skill,
// natSpeed = fastest "natural" speed (m/s), natClimb = climbing looks natural, push = push strength
export const ANIMALS = {
  human:    { name: 'Human', icon: '🧍', r: 0.32, eyeH: 1.6, speed: 1.0, jump: 1.0, climb: 1.0, swim: 0.6, natSpeed: 0, natClimb: false, push: 1.5, habitat: null, color: '#ffcc80', ability: 'None. Hide!', sound: 'human' },
  gorilla:  { name: 'Gorilla', icon: '🦍', r: 0.48, eyeH: 1.35, speed: 1.05, jump: 1.15, climb: 1.3, swim: 0.3, natSpeed: 5, natClimb: true, push: 5, habitat: 'gorilla', color: '#424242', ability: 'E: Chest beat. Super strong arms, strong climbing, shove heavy props.', sound: 'gorilla' },
  monkey:   { name: 'Monkey', icon: '🐒', r: 0.26, eyeH: 0.75, speed: 1.15, jump: 1.3, climb: 2.0, swim: 0.3, natSpeed: 5.5, natClimb: true, push: 1, habitat: 'monkey', color: '#8d5524', ability: 'Fast climbing. Space near a branch while airborne: grab and swing!', sound: 'monkey', swing: true },
  zebra:    { name: 'Zebra', icon: '🦓', r: 0.46, eyeH: 1.9, speed: 1.55, jump: 0.9, climb: 0, swim: 0.4, natSpeed: 9, natClimb: false, push: 2.5, habitat: 'zebra', color: '#eeeeee', ability: 'Very fast runner. Stay near the herd to blend in.', sound: 'zebra', herd: true },
  lion:     { name: 'Lion', icon: '🦁', r: 0.46, eyeH: 1.2, speed: 1.4, jump: 1.05, climb: 0.5, swim: 0.3, natSpeed: 10, natClimb: false, push: 3, habitat: 'lion', color: '#d4a24c', ability: 'E: ROAR (scares animals, attracts the owner). Shift: huge sprint.', sound: 'lion', sprint: 1.5 },
  elephant: { name: 'Elephant', icon: '🐘', r: 0.95, eyeH: 2.9, speed: 0.85, jump: 0.55, climb: 0, swim: 0.9, natSpeed: 4, natClimb: false, push: 12, habitat: 'elephant', color: '#90a4ae', ability: 'E: Trunk spray (near water) / trumpet. Pushes anything.', sound: 'elephant' },
  giraffe:  { name: 'Giraffe', icon: '🦒', r: 0.55, eyeH: 4.4, speed: 1.2, jump: 0.7, climb: 0, swim: 0.2, natSpeed: 7, natClimb: false, push: 3, habitat: 'giraffe', color: '#e9b44c', ability: 'Super high view. E: eat leaves / grab things high up.', sound: 'giraffe' },
  penguin:  { name: 'Penguin', icon: '🐧', r: 0.3, eyeH: 0.75, speed: 0.75, jump: 0.7, climb: 0, swim: 2.2, natSpeed: 3, natClimb: false, push: 1, habitat: 'penguin', color: '#263238', ability: 'C: Belly slide (super fast on ice). Expert swimmer.', sound: 'penguin', slide: true },
  flamingo: { name: 'Flamingo', icon: '🦩', r: 0.3, eyeH: 1.35, speed: 0.95, jump: 0.95, climb: 0, swim: 0.5, natSpeed: 3, natClimb: false, push: 1, habitat: 'flamingo', color: '#f48fb1', ability: 'C: Balance on one leg (perfect disguise in shallow water).', sound: 'flamingo' },
  turtle:   { name: 'Turtle', icon: '🐢', r: 0.4, eyeH: 0.42, speed: 0.45, jump: 0.45, climb: 0, swim: 1.5, natSpeed: 1.4, natClimb: false, push: 2, habitat: 'reptile', color: '#689f38', ability: 'C: Hide in shell (invisible to suspicion). Very slow.', sound: 'turtle' },
  kangaroo: { name: 'Kangaroo', icon: '🦘', r: 0.42, eyeH: 1.55, speed: 1.3, jump: 2.2, climb: 0, swim: 0.4, natSpeed: 8, natClimb: false, push: 2, habitat: 'kangaroo', color: '#bc8a5f', ability: 'Mega jumps (Space). Hopping is natural for you!', sound: 'kangaroo', hopper: true },
  panda:    { name: 'Panda', icon: '🐼', r: 0.5, eyeH: 1.05, speed: 0.85, jump: 0.9, climb: 1.1, swim: 0.4, natSpeed: 3, natClimb: true, push: 3, habitat: 'panda', color: '#fafafa', ability: 'Climbs trees. E near bamboo: munch (calms the owner).', sound: 'panda' },
  crocodile:{ name: 'Crocodile', icon: '🐊', r: 0.45, eyeH: 0.45, speed: 0.95, jump: 0.6, climb: 0, swim: 2.4, natSpeed: 4, natClimb: false, push: 3, habitat: 'reptile', color: '#558b2f', ability: 'Fast swimmer. C in water: submerge (invisible).', sound: 'croc' },
  // secret transformations
  hotdog:   { name: 'Hot Dog', icon: '🌭', r: 0.36, eyeH: 0.8, speed: 1.25, jump: 1.6, climb: 0.6, swim: 0.5, natSpeed: 0, natClimb: false, push: 1, habitat: null, color: '#d84315', ability: 'SECRET! You are a hot dog. The owner REALLY wants you back.', sound: 'hotdog', secret: true },
  goldmonkey:{ name: 'Golden Monkey', icon: '✨', r: 0.26, eyeH: 0.78, speed: 1.35, jump: 1.6, climb: 2.4, swim: 0.6, natSpeed: 7, natClimb: true, push: 1.5, habitat: 'monkey', color: '#ffd54f', ability: 'SECRET! Legendary climber and jumper. Shiny!', sound: 'monkey', secret: true, swing: true },
};
export const PLAYABLE = ['gorilla', 'monkey', 'zebra', 'lion', 'elephant', 'giraffe', 'penguin', 'flamingo', 'turtle', 'kangaroo', 'panda', 'crocodile'];

// ------------------------------------------------------------------ materials
const mcache = new Map();
export function M(color, o = {}) {
  const key = color + JSON.stringify(o, (k, v) => (v && v.isTexture ? v.uuid : v));
  if (mcache.has(key)) return mcache.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.8, metalness: o.metal ?? 0, map: o.map || null, emissive: o.emissive || 0x000000, emissiveIntensity: o.ei ?? 1, flatShading: !!o.flat, transparent: !!o.transparent, opacity: o.opacity ?? 1 });
  mcache.set(key, m);
  return m;
}
const G = {
  sph: new THREE.SphereGeometry(1, 16, 12),
  sphLo: new THREE.SphereGeometry(1, 10, 8),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
  cylT: new THREE.CylinderGeometry(0.7, 1, 1, 10),
  cone: new THREE.ConeGeometry(1, 1, 10),
  box: new THREE.BoxGeometry(1, 1, 1),
  cap: new THREE.CapsuleGeometry(1, 1, 4, 10),
  torus: new THREE.TorusGeometry(1, 0.35, 8, 16),
};
function mesh(geo, mat, sx = 1, sy = 1, sz = 1, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}
const sph = (mat, rx, ry, rz, x, y, z) => mesh(G.sph, mat, rx, ry, rz, x, y, z);
// limb: pivot group at (x,y,z), cylinder hanging down length len
function limb(mat, len, rad, x, y, z, footMat, footR) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const c = mesh(G.cylT, mat, rad, len, rad, 0, -len / 2, 0);
  g.add(c);
  if (footMat) g.add(sph(footMat, footR || rad * 1.15, (footR || rad) * 0.7, (footR || rad) * 1.3, 0, -len, -rad * 0.2));
  g.userData.len = len;
  return g;
}
function eyes(group, x, y, z, s = 0.05, gap = 0.08, pupil = '#111') {
  const w = M('#ffffff', { rough: 0.3 }), p = M(pupil, { rough: 0.2 });
  for (const sgn of [-1, 1]) {
    group.add(sph(w, s, s, s, x + sgn * gap, y, z));
    group.add(sph(p, s * 0.55, s * 0.55, s * 0.55, x + sgn * gap, y + s * 0.1, z - s * 0.6));
  }
}

// ------------------------------------------------------------------ rig / animation helper
class Rig {
  constructor(root) {
    this.root = root; this.legs = []; this.arms = []; this.body = null; this.head = null; this.tail = null; this.neck = null;
    this.extra = {}; this.phase = Math.random() * 10; this.baseY = 0; this.kind = 'quad';
  }
  // state: {speed, air, pose, t, swim}
  animate(dt, st) {
    const sp = Math.min(st.speed || 0, 12);
    const moving = sp > 0.2;
    this.phase += dt * (2.5 + sp * 2.2) * (moving ? 1 : 0.0);
    const ph = this.phase;
    const amp = Math.min(1, sp / 2.5) * (this.legAmp || 0.6);
    const t = st.t || 0;
    // legs: diagonal gait
    this.legs.forEach((l, i) => {
      const off = (i === 0 || i === 3) ? 0 : Math.PI;
      let target = moving ? Math.sin(ph + off) * amp : 0;
      if (st.air && !this.hopper) target = (i < 2 ? -0.5 : 0.5);
      if (this.hopper) target = st.air ? 0.9 : (moving ? Math.max(0, Math.sin(ph * 0.5)) * -0.6 : 0);
      if (st.pose === 'sleep') target = i < 2 ? -1.3 : 1.3;
      if (st.pose === 'oneLeg' && i === 1) target = -2.2;
      if (st.pose === 'shell') target = 0;
      l.rotation.x += (target - l.rotation.x) * Math.min(1, dt * 12);
      l.visible = st.pose !== 'shell';
    });
    this.arms.forEach((a, i) => {
      const target = moving ? Math.sin(ph + (i ? Math.PI : 0)) * amp * 0.8 : Math.sin(t * 1.3 + i) * 0.05;
      a.rotation.x += (target - a.rotation.x) * Math.min(1, dt * 10);
    });
    if (this.body) {
      let by = this.baseY + (moving ? Math.abs(Math.sin(ph)) * 0.04 * Math.min(1, sp / 2) : Math.sin(t * 2) * 0.008);
      if (st.pose === 'sleep') by = this.baseY - (this.sleepDrop || 0.3);
      if (this.waddle) this.root.rotation.z = moving ? Math.sin(ph) * 0.18 : 0;
      this.body.position.y += (by - this.body.position.y) * Math.min(1, dt * 10);
    }
    if (this.head) {
      const hb = this.head.userData.baseRot || 0;
      let target = hb + (moving ? Math.sin(ph * 2) * 0.05 : Math.sin(t * 0.7) * 0.08);
      if (st.pose === 'eat') target = hb + (this.eatAngle ?? 0.8) + Math.sin(t * 6) * 0.06;
      if (st.pose === 'sleep') target = hb + 0.5;
      this.head.rotation.x += (target - this.head.rotation.x) * Math.min(1, dt * 6);
      this.head.visible = st.pose !== 'shell';
    }
    if (this.tail) {
      this.tail.rotation.y = Math.sin(t * (moving ? 9 : 2.5)) * 0.35;
    }
    if (this.update) this.update(dt, st, ph, t);
  }
}

// ------------------------------------------------------------------ quadruped builder
function quad(o) {
  const root = new THREE.Group();
  const rig = new Rig(root);
  const body = new THREE.Group();
  root.add(body);
  rig.body = body;
  const legY = o.legLen;
  const bodyY = legY + o.bodyH * 0.35;
  rig.baseY = 0;
  body.add(sph(o.bodyMat, o.bodyW / 2, o.bodyH / 2, o.bodyL / 2, 0, bodyY, 0));
  if (o.belly) body.add(sph(o.belly, o.bodyW * 0.42, o.bodyH * 0.38, o.bodyL * 0.4, 0, bodyY - o.bodyH * 0.12, 0));
  const lx = o.bodyW * 0.32, lz = o.bodyL * 0.33;
  const fl = o.frontLeg || o.legLen;
  [[-lx, -lz, fl], [lx, -lz, fl], [-lx, lz, o.legLen], [lx, lz, o.legLen]].forEach(([x, z, len]) => {
    const l = limb(o.legMat || o.bodyMat, len + o.bodyH * 0.15, o.legR, x, len + o.bodyH * 0.15, z, o.hoofMat, o.hoofR);
    root.add(l);
    rig.legs.push(l);
  });
  // neck + head
  const neck = new THREE.Group();
  neck.position.set(0, bodyY + o.bodyH * 0.2, -o.bodyL * 0.42);
  neck.rotation.x = -(o.neckAngle ?? 0.6);
  body.add(neck);
  rig.neck = neck;
  if (o.neckLen > 0.01) neck.add(mesh(G.cylT, o.neckMat || o.bodyMat, o.neckR, o.neckLen, o.neckR, 0, o.neckLen / 2, 0));
  const head = new THREE.Group();
  head.position.set(0, o.neckLen, 0);
  head.rotation.x = (o.neckAngle ?? 0.6);
  head.userData.baseRot = head.rotation.x;
  neck.add(head);
  rig.head = head;
  const [hw, hh, hl] = o.head;
  head.add(sph(o.headMat || o.bodyMat, hw / 2, hh / 2, hl / 2, 0, 0, -hl * 0.15));
  if (o.snout) head.add(sph(o.snoutMat || o.headMat || o.bodyMat, o.snout[0] / 2, o.snout[1] / 2, o.snout[2] / 2, 0, -hh * 0.15, -hl * 0.5));
  if (o.nose) head.add(sph(M('#1a1a1a', { rough: 0.3 }), o.nose, o.nose * 0.7, o.nose * 0.6, 0, -hh * 0.05, -hl * 0.5 - (o.snout ? o.snout[2] * 0.45 : 0)));
  eyes(head, 0, hh * 0.18, -hl * 0.45, o.eye || 0.05, hw * 0.32);
  if (o.ears) for (const s of [-1, 1]) {
    const e = sph(o.earMat || o.headMat || o.bodyMat, o.ears[0], o.ears[1], o.ears[2], s * hw * 0.42, hh * 0.45, -hl * 0.05);
    e.rotation.z = s * -0.4;
    head.add(e);
  }
  // tail
  if (o.tailLen) {
    const tail = new THREE.Group();
    tail.position.set(0, bodyY + o.bodyH * 0.15, o.bodyL * 0.48);
    tail.rotation.x = o.tailAngle ?? 0.9;
    tail.add(mesh(G.cylT, o.tailMat || o.bodyMat, o.tailR, o.tailLen, o.tailR, 0, -o.tailLen / 2, 0));
    if (o.tuft) tail.add(sph(o.tuft, o.tailR * 3, o.tailR * 4, o.tailR * 3, 0, -o.tailLen, 0));
    body.add(tail);
    rig.tail = tail;
  }
  rig.bodyY = bodyY;
  return rig;
}

// ------------------------------------------------------------------ builders
const B = {};

B.zebra = () => {
  const stripe = M('#ffffff', { map: Tex.stripes() });
  const r = quad({ bodyL: 1.7, bodyH: 0.8, bodyW: 0.62, legLen: 0.85, legR: 0.08, bodyMat: stripe, legMat: stripe, hoofMat: M('#222'), neckLen: 0.75, neckR: 0.16, neckAngle: 0.55, head: [0.3, 0.3, 0.62], snout: [0.26, 0.24, 0.3], snoutMat: M('#2b2b2b'), ears: [0.05, 0.14, 0.04], tailLen: 0.6, tailR: 0.03, tuft: M('#111'), nose: 0.05 });
  // mane
  const mane = mesh(G.box, M('#151515'), 0.06, 0.18, 0.8, 0, 0.45, 0.05);
  r.neck.add(mane);
  return r;
};
B.lion = () => {
  const fur = M('#d6a54f', { map: Tex.fur('#d6a54f', 3) });
  const r = quad({ bodyL: 1.6, bodyH: 0.72, bodyW: 0.62, legLen: 0.55, legR: 0.1, bodyMat: fur, hoofMat: M('#c9973f'), hoofR: 0.12, neckLen: 0.25, neckR: 0.2, neckAngle: 0.9, head: [0.48, 0.44, 0.5], snout: [0.3, 0.22, 0.24], snoutMat: M('#f0d9a8'), nose: 0.06, ears: [0.08, 0.08, 0.05], tailLen: 0.8, tailR: 0.035, tailAngle: 1.1, tuft: M('#6d3d14'), eye: 0.045 });
  const maneMat = M('#8a4b16', { flat: true });
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2;
    r.head.add(mesh(G.sphLo, maneMat, 0.16, 0.16, 0.14, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.05));
  }
  r.head.add(sph(maneMat, 0.36, 0.36, 0.2, 0, 0, 0.12));
  r.sleepDrop = 0.35;
  return r;
};
B.elephant = () => {
  const skin = M('#93a3ab', { map: Tex.fur('#93a3ab', 9), rough: 0.95 });
  const r = quad({ bodyL: 2.6, bodyH: 1.8, bodyW: 1.6, legLen: 1.3, legR: 0.28, bodyMat: skin, hoofMat: M('#e0e0e0'), hoofR: 0.3, neckLen: 0.1, neckR: 0.5, neckAngle: 0.3, head: [1.0, 1.0, 0.95], ears: [0.08, 0.6, 0.55], tailLen: 0.7, tailR: 0.05, eye: 0.06 });
  // ears flat and big on sides
  r.head.children.forEach(c => { if (c.scale.x === 0.08) { c.position.x *= 1.35; c.position.z += 0.25; c.rotation.y = c.position.x > 0 ? 0.4 : -0.4; } });
  // trunk: chain of segments
  const trunk = new THREE.Group();
  trunk.position.set(0, -0.15, -0.5);
  r.head.add(trunk);
  let parent = trunk;
  const segs = [];
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Group();
    s.position.y = i === 0 ? 0 : -0.2;
    const rad = 0.16 - i * 0.017;
    s.add(mesh(G.cyl, skin, rad, 0.22, rad, 0, -0.1, 0));
    parent.add(s);
    parent = s;
    segs.push(s);
  }
  for (const sx of [-1, 1]) {
    const tusk = mesh(G.cone, M('#fffde7', { rough: 0.3 }), 0.05, 0.45, 0.05, sx * 0.2, -0.35, -0.35);
    tusk.rotation.x = -2.3;
    r.head.add(tusk);
  }
  r.update = (dt, st, ph, t) => {
    const curl = st.pose === 'trunk' ? -0.5 : 0.12;
    segs.forEach((s, i) => { s.rotation.x = curl + Math.sin(t * 1.7 + i * 0.6) * 0.12; });
  };
  r.legAmp = 0.35;
  return r;
};
B.giraffe = () => {
  const spot = M('#ffffff', { map: Tex.spots() });
  const r = quad({ bodyL: 1.6, bodyH: 0.9, bodyW: 0.62, legLen: 1.6, legR: 0.07, frontLeg: 1.75, bodyMat: spot, hoofMat: M('#3e2723'), neckLen: 1.8, neckR: 0.13, neckAngle: 0.28, head: [0.28, 0.3, 0.6], snout: [0.22, 0.2, 0.28], snoutMat: M('#d9b77a'), ears: [0.04, 0.12, 0.04], tailLen: 0.7, tailR: 0.03, tuft: M('#3e2723'), nose: 0.04, eye: 0.05 });
  for (const s of [-1, 1]) {
    r.head.add(mesh(G.cyl, M('#6d4c41'), 0.025, 0.18, 0.025, s * 0.07, 0.2, 0));
    r.head.add(sph(M('#3e2723'), 0.045, 0.045, 0.045, s * 0.07, 0.3, 0));
  }
  r.neck.add(mesh(G.box, M('#8d5a2b'), 0.05, 1.7, 0.08, 0, 0.9, 0.11));
  r.eatAngle = -0.6;
  r.legAmp = 0.45;
  return r;
};
B.panda = () => {
  const white = M('#f5f5f5', { map: Tex.fur('#f5f5f5', 5) }), black = M('#1d1d1d', { map: Tex.fur('#1d1d1d', 6) });
  const r = quad({ bodyL: 1.3, bodyH: 0.95, bodyW: 0.9, legLen: 0.45, legR: 0.17, bodyMat: white, legMat: black, hoofMat: black, hoofR: 0.18, neckLen: 0.12, neckR: 0.3, neckAngle: 0.7, head: [0.62, 0.56, 0.55], snout: [0.25, 0.18, 0.2], nose: 0.06, ears: [0.12, 0.12, 0.06], earMat: black, eye: 0.04, tailLen: 0.1, tailR: 0.06 });
  // black shoulder band and eye patches
  { const band = mesh(G.cyl, black, 0.47, 0.32, 0.5, 0, r.bodyY + 0.03, -0.32); band.rotation.x = Math.PI / 2; r.body.add(band); }
  for (const s of [-1, 1]) {
    const p = sph(black, 0.1, 0.13, 0.05, s * 0.15, 0.05, -0.25);
    p.rotation.z = s * 0.5;
    r.head.add(p);
  }
  r.sleepDrop = 0.25;
  return r;
};
B.crocodile = () => {
  const skin = M('#ffffff', { map: Tex.scales() });
  const r = quad({ bodyL: 2.2, bodyH: 0.42, bodyW: 0.72, legLen: 0.2, legR: 0.08, bodyMat: skin, hoofMat: M('#3d5a2a'), neckLen: 0.05, neckR: 0.2, neckAngle: 1.5, head: [0.45, 0.25, 0.5], snout: [0.32, 0.16, 0.8], snoutMat: skin, eye: 0.05, tailLen: 1.8, tailR: 0.16, tailAngle: 1.5, belly: M('#c5d08a') });
  r.legs.forEach(l => { l.position.x *= 1.6; l.rotation.z = l.position.x > 0 ? -0.7 : 0.7; });
  const teeth = M('#fffde7');
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const tooth = mesh(G.cone, teeth, 0.02, 0.06, 0.02, s * 0.13, -0.12, -0.25 - i * 0.1); tooth.rotation.x = Math.PI; r.head.add(tooth); }
  // back scutes
  const sc = M('#2f4a20', { flat: true });
  for (let i = 0; i < 10; i++) r.body.add(mesh(G.cone, sc, 0.06, 0.12, 0.06, 0, r.bodyY + 0.2, -0.8 + i * 0.18));
  r.legAmp = 0.5;
  r.head.userData.baseRot = 0;
  r.head.rotation.x = 0; r.neck.rotation.x = -1.5; r.head.rotation.x = 1.5; r.head.userData.baseRot = 1.5;
  r.update = (dt, st, ph, t) => { if (r.tail) r.tail.rotation.y = Math.sin(t * (st.speed > 0.2 ? 6 : 1.5)) * 0.4; };
  return r;
};
B.turtle = () => {
  const root = new THREE.Group();
  const r = new Rig(root);
  const body = new THREE.Group(); root.add(body); r.body = body;
  const skin = M('#8bc34a');
  const shell = mesh(G.sph, M('#ffffff', { map: Tex.shell(), rough: 0.6 }), 0.55, 0.36, 0.65, 0, 0.32, 0);
  body.add(shell);
  body.add(mesh(G.cyl, M('#d4c483'), 0.56, 0.08, 0.64, 0, 0.2, 0));
  for (const [x, z] of [[-0.35, -0.38], [0.35, -0.38], [-0.35, 0.38], [0.35, 0.38]]) {
    const l = limb(skin, 0.22, 0.09, x, 0.22, z, skin, 0.11);
    root.add(l); r.legs.push(l);
  }
  const head = new THREE.Group(); head.position.set(0, 0.32, -0.62); body.add(head); r.head = head;
  head.add(sph(skin, 0.16, 0.14, 0.2, 0, 0, -0.1));
  eyes(head, 0, 0.06, -0.25, 0.035, 0.08);
  const tail = new THREE.Group(); tail.position.set(0, 0.22, 0.62); tail.add(mesh(G.cone, skin, 0.05, 0.18, 0.05, 0, 0, 0.08)); tail.children[0].rotation.x = Math.PI / 2;
  body.add(tail); r.tail = tail;
  r.legAmp = 0.5;
  r.update = (dt, st) => { const s = st.pose === 'shell' ? 0.15 : 0.32; body.position.y += ((st.pose === 'shell' ? -0.15 : 0) - body.position.y) * Math.min(1, dt * 8); head.position.z += ((st.pose === 'shell' ? -0.35 : -0.62) - head.position.z) * Math.min(1, dt * 8); };
  return r;
};

// upright / special builders
function ape(o) {
  const root = new THREE.Group();
  const r = new Rig(root);
  const body = new THREE.Group(); root.add(body); r.body = body;
  const fur = o.fur;
  const hipY = o.legLen;
  // torso tilted forward (knuckle walking)
  const torso = new THREE.Group(); torso.position.set(0, hipY, 0); torso.rotation.x = -o.tilt; body.add(torso);
  torso.add(sph(fur, o.w / 2, o.h / 2, o.d / 2, 0, o.h * 0.45, 0));
  torso.add(sph(o.chest, o.w * 0.36, o.h * 0.35, o.d * 0.2, 0, o.h * 0.45, -o.d * 0.35));
  const head = new THREE.Group(); head.position.set(0, o.h * 0.95, -o.d * 0.15); head.rotation.x = o.tilt * 0.8; head.userData.baseRot = o.tilt * 0.8; torso.add(head); r.head = head;
  head.add(sph(fur, o.hs * 0.5, o.hs * 0.5, o.hs * 0.48, 0, 0, 0));
  head.add(sph(o.face, o.hs * 0.36, o.hs * 0.3, o.hs * 0.2, 0, -o.hs * 0.08, -o.hs * 0.36));
  head.add(sph(o.face, o.hs * 0.28, o.hs * 0.14, o.hs * 0.12, 0, o.hs * 0.14, -o.hs * 0.38)); // brow
  eyes(head, 0, o.hs * 0.05, -o.hs * 0.48, o.hs * 0.09, o.hs * 0.14);
  for (const s of [-1, 1]) head.add(sph(o.face, o.hs * 0.1, o.hs * 0.13, o.hs * 0.06, s * o.hs * 0.5, 0, 0));
  // arms from shoulders (long), legs short
  for (const s of [-1, 1]) {
    const a = limb(fur, o.armLen, o.armR, s * o.w * 0.5, o.h * 0.85, -o.d * 0.1, o.face, o.armR * 1.3);
    torso.add(a);
    a.rotation.x = o.tilt; // compensate so arms point down
    a.userData.base = o.tilt;
    r.arms.push(a);
  }
  for (const s of [-1, 1]) {
    const l = limb(fur, o.legLen, o.legR, s * o.w * 0.28, hipY, 0.05, o.face, o.legR * 1.2);
    body.add(l);
    r.legs.push(l);
  }
  if (o.tail) {
    const tail = new THREE.Group(); tail.position.set(0, o.h * 0.1, o.d * 0.45); torso.add(tail); r.tail = tail;
    let p = tail;
    for (let i = 0; i < 6; i++) { const s = new THREE.Group(); s.position.y = i ? 0.12 : 0; s.rotation.x = 0.35; s.add(mesh(G.cyl, fur, 0.03, 0.13, 0.03, 0, 0.06, 0)); p.add(s); p = s; }
  }
  r.torso = torso;
  r.kind = 'ape';
  r.update = (dt, st, ph, t) => {
    r.arms.forEach((a, i) => {
      let tgt = (a.userData.base || 0) + (st.speed > 0.2 ? Math.sin(ph + (i ? 0 : Math.PI)) * 0.7 : 0);
      if (st.pose === 'beat') tgt = -1.4 + Math.sin(t * 25 + i * Math.PI) * 0.35;
      if (st.pose === 'climb') tgt = -2.6 + Math.sin(t * 8 + i * Math.PI) * 0.4;
      if (st.pose === 'eat') tgt = -1.6 + Math.sin(t * 5) * 0.1;
      a.rotation.x += (tgt - a.rotation.x) * Math.min(1, dt * 12);
    });
  };
  return r;
}
B.gorilla = () => {
  const fur = M('#3b3b3b', { map: Tex.fur('#3b3b3b', 2) });
  const r = ape({ fur, chest: M('#5d5d5d'), face: M('#262626', { rough: 0.6 }), legLen: 0.5, w: 0.95, h: 0.95, d: 0.7, hs: 0.42, armLen: 0.95, armR: 0.13, legR: 0.14, tilt: 0.75 });
  return r;
};
B.monkey = (gold = false) => {
  const fur = gold ? M('#ffca28', { metal: 0.85, rough: 0.25, emissive: 0x553300, ei: 0.4 }) : M('#8d5524', { map: Tex.fur('#8d5524', 4) });
  const r = ape({ fur, chest: gold ? M('#fff59d', { metal: 0.7, rough: 0.3 }) : M('#d7a86e'), face: gold ? M('#ffe082', { metal: 0.6, rough: 0.3 }) : M('#e8c39e'), legLen: 0.3, w: 0.42, h: 0.5, d: 0.34, hs: 0.3, armLen: 0.52, armR: 0.05, legR: 0.06, tilt: 0.45, tail: true });
  return r;
};
B.goldmonkey = () => B.monkey(true);
B.penguin = () => {
  const root = new THREE.Group();
  const r = new Rig(root);
  const body = new THREE.Group(); root.add(body); r.body = body;
  const black = M('#22272b', { rough: 0.5 }), white = M('#fafafa', { rough: 0.5 }), orange = M('#ff9800', { rough: 0.5 });
  body.add(sph(black, 0.27, 0.38, 0.25, 0, 0.42, 0));
  body.add(sph(white, 0.22, 0.32, 0.12, 0, 0.4, -0.14));
  const head = new THREE.Group(); head.position.set(0, 0.8, 0); body.add(head); r.head = head;
  head.add(sph(black, 0.18, 0.17, 0.17, 0, 0, 0));
  head.add(sph(white, 0.12, 0.09, 0.06, 0, 0, -0.13));
  { const bk = mesh(G.cone, orange, 0.045, 0.16, 0.045, 0, -0.02, -0.22); bk.rotation.x = -Math.PI / 2; head.add(bk); }
  eyes(head, 0, 0.04, -0.15, 0.03, 0.07);
  for (const s of [-1, 1]) {
    const f = new THREE.Group(); f.position.set(s * 0.26, 0.6, 0); body.add(f);
    const fl = sph(black, 0.04, 0.24, 0.1, 0, -0.2, 0); f.add(fl); f.rotation.z = s * 0.25;
    r.arms.push(f);
  }
  for (const s of [-1, 1]) { const l = limb(orange, 0.08, 0.04, s * 0.11, 0.08, 0, orange, 0.07); root.add(l); r.legs.push(l); }
  r.waddle = true;
  r.update = (dt, st, ph, t) => {
    r.arms.forEach((a, i) => { a.rotation.z = (i ? -1 : 1) * (0.25 + (st.speed > 0.2 ? Math.abs(Math.sin(ph)) * 0.6 : Math.sin(t * 2) * 0.05)); });
    const tilt = st.pose === 'slide' || st.swim ? -1.45 : 0;
    body.rotation.x += (tilt - body.rotation.x) * Math.min(1, dt * 8);
  };
  return r;
};
B.flamingo = () => {
  const root = new THREE.Group();
  const r = new Rig(root);
  const pink = M('#f48fb1', { rough: 0.6 }), deep = M('#ec407a'), leg = M('#f06292');
  const body = new THREE.Group(); root.add(body); r.body = body;
  body.add(sph(pink, 0.2, 0.18, 0.32, 0, 1.0, 0.05));
  body.add(sph(deep, 0.16, 0.1, 0.18, 0, 1.0, 0.3));
  for (const s of [-1, 1]) { const w = sph(deep, 0.04, 0.13, 0.26, s * 0.19, 1.03, 0.05); body.add(w); }
  // S neck from segments
  const neck = new THREE.Group(); neck.position.set(0, 1.08, -0.2); body.add(neck); r.neck = neck;
  let p = neck;
  const ang = [0.6, 0.3, -0.3, -0.6, -0.4];
  for (let i = 0; i < 5; i++) { const s = new THREE.Group(); s.position.y = i ? 0.11 : 0; s.rotation.x = ang[i]; s.add(mesh(G.cyl, pink, 0.035, 0.12, 0.035, 0, 0.055, 0)); p.add(s); p = s; }
  const head = new THREE.Group(); head.position.y = 0.12; p.add(head); r.head = head;
  head.add(sph(pink, 0.07, 0.07, 0.08, 0, 0, 0));
  const beak = mesh(G.cone, M('#212121'), 0.03, 0.14, 0.03, 0, -0.04, -0.1); beak.rotation.x = -2.0; head.add(beak);
  eyes(head, 0, 0.02, -0.05, 0.018, 0.05);
  for (const s of [-1, 1]) { const l = limb(leg, 0.9, 0.02, s * 0.06, 0.92, 0.05, leg, 0.05); root.add(l); r.legs.push(l); }
  r.legAmp = 0.5;
  r.update = (dt, st) => {
    const one = st.pose === 'oneLeg';
    const l = r.legs[1];
    l.rotation.x += ((one ? -2.6 : l.rotation.x) - l.rotation.x) * Math.min(1, dt * 8);
  };
  return r;
};
B.kangaroo = () => {
  const root = new THREE.Group();
  const r = new Rig(root);
  const fur = M('#bc8a5f', { map: Tex.fur('#bc8a5f', 8) }), light = M('#e8cfae');
  const body = new THREE.Group(); root.add(body); r.body = body;
  const torso = sph(fur, 0.3, 0.45, 0.32, 0, 0.95, 0); torso.rotation.x = -0.35; body.add(torso);
  body.add(sph(light, 0.2, 0.3, 0.12, 0, 0.9, -0.2));
  const head = new THREE.Group(); head.position.set(0, 1.45, -0.18); body.add(head); r.head = head;
  head.add(sph(fur, 0.14, 0.15, 0.2, 0, 0, -0.05));
  head.add(sph(fur, 0.09, 0.09, 0.13, 0, -0.04, -0.22));
  head.add(sph(M('#222'), 0.03, 0.025, 0.02, 0, -0.02, -0.34));
  for (const s of [-1, 1]) head.add(sph(fur, 0.045, 0.14, 0.03, s * 0.08, 0.17, 0.02));
  eyes(head, 0, 0.05, -0.14, 0.03, 0.07);
  for (const s of [-1, 1]) { const a = limb(fur, 0.28, 0.04, s * 0.2, 1.15, -0.2, fur, 0.05); body.add(a); a.rotation.x = -0.8; r.arms.push(a); }
  for (const s of [-1, 1]) { const l = limb(fur, 0.65, 0.1, s * 0.2, 0.7, 0.05, fur, 0.1); root.add(l); r.legs.push(l); l.children[1].scale.set(0.09, 0.06, 0.25); }
  const tail = new THREE.Group(); tail.position.set(0, 0.6, 0.25); tail.rotation.x = 1.9;
  tail.add(mesh(G.cylT, fur, 0.1, 1.0, 0.1, 0, -0.5, 0)); body.add(tail); r.tail = tail;
  r.hopper = true;
  r.update = (dt, st) => { if (r.tail) r.tail.rotation.y = 0; body.position.y += ((st.air ? 0.15 : 0) - body.position.y) * Math.min(1, dt * 8); };
  return r;
};
B.hotdog = () => {
  const root = new THREE.Group();
  const r = new Rig(root);
  const body = new THREE.Group(); root.add(body); r.body = body;
  const bun = M('#f0b45a', { rough: 0.7 }), sausage = M('#c0392b', { rough: 0.45 }), mustard = M('#ffd600', { rough: 0.4 });
  for (const s of [-1, 1]) { const b = mesh(G.cap, bun, 0.18, 0.7, 0.16, s * 0.12, 0.5, 0); b.rotation.x = Math.PI / 2; body.add(b); }
  const sg = mesh(G.cap, sausage, 0.14, 0.9, 0.14, 0, 0.62, 0); sg.rotation.x = Math.PI / 2; body.add(sg);
  for (let i = 0; i < 7; i++) body.add(sph(mustard, 0.05, 0.03, 0.08, (i % 2 ? 0.05 : -0.05), 0.76, -0.45 + i * 0.15));
  const head = new THREE.Group(); head.position.set(0, 0.68, -0.55); body.add(head); r.head = head;
  eyes(head, 0, 0.05, -0.05, 0.06, 0.07);
  for (const s of [-1, 1]) { const l = limb(M('#5d4037'), 0.32, 0.03, s * 0.1, 0.34, 0, M('#212121'), 0.06); root.add(l); r.legs.push(l); }
  r.legAmp = 0.9;
  return r;
};
B.human = (colors = {}) => {
  const root = new THREE.Group();
  const r = new Rig(root);
  const body = new THREE.Group(); root.add(body); r.body = body;
  const skin = M(colors.skin || '#f1c27d'), shirt = M(colors.shirt || '#1e88e5'), pants = M(colors.pants || '#37474f');
  body.add(mesh(G.cap, shirt, 0.22, 0.45, 0.15, 0, 1.2, 0));
  const head = new THREE.Group(); head.position.set(0, 1.62, 0); body.add(head); r.head = head;
  head.add(sph(skin, 0.16, 0.19, 0.17, 0, 0, 0));
  eyes(head, 0, 0.03, -0.15, 0.03, 0.06);
  head.add(mesh(G.cyl, M(colors.cap || '#e53935'), 0.17, 0.08, 0.17, 0, 0.14, 0));
  head.add(mesh(G.box, M(colors.cap || '#e53935'), 0.24, 0.02, 0.16, 0, 0.11, -0.16));
  for (const s of [-1, 1]) { const a = limb(shirt, 0.55, 0.055, s * 0.28, 1.45, 0, skin, 0.06); body.add(a); r.arms.push(a); }
  for (const s of [-1, 1]) { const l = limb(pants, 0.85, 0.08, s * 0.11, 0.88, 0, M('#212121'), 0.09); root.add(l); r.legs.push(l); }
  r.legAmp = 0.7;
  return r;
};

// Build model for an animal key
export function buildAnimal(key, opts = {}) {
  const f = B[key] || B.human;
  const rig = f(opts.colors);
  rig.key = key;
  rig.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  return rig;
}

// ------------------------------------------------------------------ cosmetics
export const HATS = {
  none:     { name: 'No Hat', cost: 0 },
  party:    { name: 'Party Hat', cost: 0 },
  crown:    { name: 'Royal Crown', cost: 3 },
  tophat:   { name: 'Top Hat', cost: 5 },
  propeller:{ name: 'Propeller Cap', cost: 8 },
  chef:     { name: 'Hot Dog Chef', cost: 12 },
  halo:     { name: 'Golden Halo', cost: 20 },
};
export const SKINS = {
  default: { name: 'Natural', cost: 0, tint: null },
  neon:    { name: 'Neon Glow', cost: 4, tint: '#00e5ff', emissive: 0x004455 },
  candy:   { name: 'Cotton Candy', cost: 7, tint: '#f8bbd0' },
  shadow:  { name: 'Shadow', cost: 10, tint: '#37474f' },
  gold:    { name: 'Solid Gold', cost: 16, tint: '#ffd54f', metal: 0.9 },
};
export function buildHat(kind) {
  const g = new THREE.Group();
  if (kind === 'party') {
    g.add(mesh(G.cone, M('#ab47bc'), 0.1, 0.28, 0.1, 0, 0.14, 0));
    g.add(sph(M('#ffeb3b'), 0.035, 0.035, 0.035, 0, 0.3, 0));
  } else if (kind === 'crown') {
    const gold = M('#ffd54f', { metal: 0.9, rough: 0.2 });
    g.add(mesh(G.cyl, gold, 0.12, 0.08, 0.12, 0, 0.04, 0));
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; g.add(mesh(G.cone, gold, 0.03, 0.08, 0.03, Math.cos(a) * 0.1, 0.11, Math.sin(a) * 0.1)); }
  } else if (kind === 'tophat') {
    const b = M('#111');
    g.add(mesh(G.cyl, b, 0.17, 0.02, 0.17, 0, 0.01, 0));
    g.add(mesh(G.cyl, b, 0.1, 0.24, 0.1, 0, 0.13, 0));
    g.add(mesh(G.cyl, M('#c62828'), 0.102, 0.04, 0.102, 0, 0.05, 0));
  } else if (kind === 'propeller') {
    g.add(mesh(G.sph, M('#1e88e5'), 0.12, 0.08, 0.12, 0, 0, 0));
    const prop = new THREE.Group(); prop.position.y = 0.1; prop.name = 'prop';
    prop.add(mesh(G.box, M('#fdd835'), 0.3, 0.01, 0.04));
    prop.add(mesh(G.box, M('#e53935'), 0.04, 0.01, 0.3));
    g.add(prop);
  } else if (kind === 'chef') {
    g.add(mesh(G.cyl, M('#ffffff'), 0.11, 0.12, 0.11, 0, 0.06, 0));
    g.add(sph(M('#ffffff'), 0.15, 0.09, 0.15, 0, 0.15, 0));
  } else if (kind === 'halo') {
    const h = mesh(G.torus, M('#fff176', { emissive: 0xffd54f, ei: 1.5 }), 0.13, 0.13, 0.13, 0, 0.18, 0);
    h.rotation.x = Math.PI / 2;
    g.add(h);
  }
  return g;
}
// put a hat on a rig's head
export function attachHat(rig, kind) {
  if (!rig.head || !kind || kind === 'none') return null;
  const h = buildHat(kind);
  // estimate head top
  const box = new THREE.Box3().setFromObject(rig.head);
  const size = new THREE.Vector3(); box.getSize(size);
  const s = Math.max(0.6, Math.min(3, size.x / 0.3));
  h.scale.setScalar(s);
  const wp = new THREE.Vector3(); rig.head.getWorldPosition(wp);
  h.position.set(0, (box.max.y - wp.y) * 0.85 / (rig.head.getWorldScale(new THREE.Vector3()).y || 1), 0);
  rig.head.add(h);
  rig.hat = h;
  return h;
}
export function applySkin(rig, skinKey) {
  const s = SKINS[skinKey];
  if (!s || !s.tint) return;
  rig.root.traverse(o => {
    if (o.isMesh && o.material && o.material.color) {
      const m = o.material.clone();
      m.color.lerp(new THREE.Color(s.tint), 0.55);
      if (s.emissive) m.emissive = new THREE.Color(s.emissive);
      if (s.metal) { m.metalness = s.metal; m.roughness = 0.25; }
      o.material = m;
    }
  });
}
