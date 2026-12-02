// AI zoo animals with species-specific behaviours (herds, climbing, sleeping, swimming, eating...)
import * as THREE from 'three';
import { ANIMALS, buildAnimal } from './animals.js';

const POSES = ['stand', 'sleep', 'eat', 'oneLeg', 'climb', 'beat', 'slide', 'shell', 'trunk', 'submerge'];
const SPECIES_HAB = { gorilla: 'gorilla', monkey: 'monkey', zebra: 'zebra', lion: 'lion', elephant: 'elephant', giraffe: 'giraffe', penguin: 'penguin', flamingo: 'flamingo', turtle: 'reptile', kangaroo: 'kangaroo', panda: 'panda', crocodile: 'reptile' };

export class NPCManager {
  constructor(scene, phys, world, quality) {
    this.scene = scene; this.phys = phys; this.W = world;
    this.list = [];
    this.foods = []; // thrown hot dogs {pos, mesh, eaten}
    this.fear = null;
    let s = 777;
    this.rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const mult = quality === 'low' ? 0.6 : 1;
    for (const [key, hab] of Object.entries(SPECIES_HAB)) {
      const spot = world.npcSpots[key];
      if (!spot) continue;
      const n = Math.max(2, Math.round(spot.n * mult));
      const h = key === 'turtle' || key === 'crocodile' ? null : world.habitats.find(x => x.key === hab);
      for (let i = 0; i < n; i++) this.spawn(key, h, spot, i);
    }
    this.herdTarget = new THREE.Vector3(80, 0, -36);
    this.herdT = 0;
    this.isHost = true;
  }
  area(npc) {
    const sp = this.W.npcSpots[npc.key];
    if (npc.key === 'turtle') return sp.area;
    if (npc.key === 'crocodile') return { x0: sp.pool.x0 - 3, z0: sp.pool.z0 - 2, x1: sp.pool.x1 + 3, z1: sp.pool.z1 + 6 };
    const h = npc.hab;
    return { x0: h.x0 + 1.5, z0: h.z0 + 1.5, x1: h.x1 - 1.5, z1: h.z1 - 1.5 };
  }
  spawn(key, hab, spot, i) {
    const rig = buildAnimal(key);
    this.scene.add(rig.root);
    const npc = { id: this.list.length, key, rig, hab, pos: new THREE.Vector3(), target: new THREE.Vector3(), yaw: this.rnd() * 6.28, state: 'idle', timer: this.rnd() * 4, speed: 0, pose: 'stand', climbY: 0, scared: 0, def: ANIMALS[key], vy: 0 };
    const a = this.area(npc);
    npc.pos.set(a.x0 + this.rnd() * (a.x1 - a.x0), 0, a.z0 + this.rnd() * (a.z1 - a.z0));
    npc.target.copy(npc.pos);
    npc.net = { pos: npc.pos.clone(), yaw: npc.yaw };
    this.list.push(npc);
  }
  get targets() {
    // for the gun
    return this.list.map(n => ({ pos: n.rig.root.position.clone().setY(n.rig.root.position.y + n.def.eyeH * 0.55), r: Math.max(0.5, n.def.r * 1.4 + n.def.eyeH * 0.15), kind: n.key, label: n.def.name, npc: n }));
  }
  nearby(key, p, radius) {
    let c = 0;
    for (const n of this.list) if (n.key === key && n.pos.distanceToSquared(p) < radius * radius) c++;
    return c;
  }
  scare(p, radius = 14) { this.fear = { p: p.clone(), t: 3, r: radius }; }
  addFood(food) { this.foods.push(food); }

  pickTarget(n) {
    const a = this.area(n), r = this.rnd;
    const sp = this.W.npcSpots[n.key];
    n.target.set(a.x0 + r() * (a.x1 - a.x0), 0, a.z0 + r() * (a.z1 - a.z0));
    if (n.key === 'flamingo' && sp.pond) { const ang = r() * 6.28, d = r() * sp.pond.r * 0.6; n.target.set(sp.pond.x + Math.cos(ang) * d, 0, sp.pond.z + Math.sin(ang) * d); }
    if (n.key === 'crocodile' && r() < 0.75) { const p = sp.pool; n.target.set(p.x0 + 1 + r() * (p.x1 - p.x0 - 2), 0, p.z0 + 1 + r() * (p.z1 - p.z0 - 2)); }
    if (n.key === 'penguin' && r() < 0.4) { const p = sp.pool; n.target.set(p.x0 + 1 + r() * (p.x1 - p.x0 - 2), 0, p.z0 + 1 + r() * (p.z1 - p.z0 - 2)); }
    if (n.key === 'giraffe' && sp.trees && sp.trees.length && r() < 0.6) { const tr = sp.trees[Math.floor(r() * sp.trees.length)]; n.target.set(tr.x + 1.4, 0, tr.z + 0.8); n.goal = 'eat'; }
    if (n.key === 'elephant' && sp.pond && r() < 0.5) { const ang = r() * 6.28; n.target.set(sp.pond.x + Math.cos(ang) * sp.pond.r * 0.9, 0, sp.pond.z + Math.sin(ang) * sp.pond.r * 0.9); n.goal = 'drink'; }
    if (n.key === 'panda' && sp.bamboo && sp.bamboo.length && r() < 0.6) { const b = sp.bamboo[Math.floor(r() * sp.bamboo.length)]; n.target.set(b.x + 0.7, 0, b.z); n.goal = 'eat'; }
    if (n.key === 'monkey' && this.W.trees && r() < 0.5) {
      const trees = this.W.trees.filter(tr => tr.x > a.x0 && tr.x < a.x1 && tr.z > a.z0 && tr.z < a.z1);
      if (trees.length) { const tr = trees[Math.floor(r() * trees.length)]; n.target.set(tr.x + 0.6, 0, tr.z); n.goal = 'climb'; n.treeH = tr.h; }
    }
    if (n.key === 'lion' && r() < 0.3) { const rk = sp.rock; n.target.set(rk.x + r() * 2 - 1, 0, rk.z + r() * 2 - 1); n.goal = 'rock'; }
  }

  update(dt, t, camPos) {
    // herd target for zebras moves around
    this.herdT -= dt;
    if (this.herdT <= 0) {
      const z = this.list.find(n => n.key === 'zebra');
      if (z) { const a = this.area(z); this.herdTarget.set(a.x0 + this.rnd() * (a.x1 - a.x0), 0, a.z0 + this.rnd() * (a.z1 - a.z0)); }
      this.herdT = 8 + this.rnd() * 10;
    }
    if (this.fear) { this.fear.t -= dt; if (this.fear.t <= 0) this.fear = null; }
    for (const n of this.list) {
      const dist = camPos ? n.pos.distanceTo(camPos) : 0;
      n.rig.root.visible = dist < 95;
      if (this.isHost) this.think(n, dt, t);
      else this.follow(n, dt);
      if (dist < 70) n.rig.animate(dt, { speed: n.speed, pose: n.pose, t, air: n.air, swim: n.swim });
      n.rig.root.position.copy(n.pos);
      if (n.pose === 'submerge') n.rig.root.position.y -= 0.35;
      n.rig.root.rotation.y = n.yaw;
    }
  }

  think(n, dt, t) {
    const r = this.rnd;
    n.timer -= dt;
    let speedWanted = 0;
    let goal = n.target;
    // hungry animals go for thrown hot dogs
    let food = null;
    for (const f of this.foods) { if (!f.eaten && f.landed && f.pos.distanceTo(n.pos) < 13) { food = f; break; } }
    if (n.key === 'turtle' || n.key === 'crocodile') food = food && food.pos.distanceTo(n.pos) < 6 ? food : null;
    if (food) { goal = food.pos; n.state = 'food'; }
    else if (n.state === 'food') { n.state = 'idle'; n.timer = 1; }
    // fear (roars)
    if (this.fear && this.fear.p.distanceTo(n.pos) < this.fear.r && n.key !== 'lion') {
      n.state = 'flee';
      const away = n.pos.clone().sub(this.fear.p).setY(0).normalize().multiplyScalar(6);
      goal = n.pos.clone().add(away);
      n.climbY = 0;
    } else if (n.state === 'flee') { n.state = 'idle'; n.timer = 1; }

    if (n.state === 'idle') {
      n.pose = 'stand'; speedWanted = 0;
      if (n.timer <= 0) {
        n.goal = null; this.pickTarget(n);
        n.state = 'walk'; n.timer = 12;
        if (n.key === 'lion' && r() < 0.45) { n.state = 'sleep'; n.timer = 10 + r() * 15; }
        if (n.key === 'gorilla' && r() < 0.3) { n.state = 'beat'; n.timer = 2.5; this.onSound && this.onSound(n, 'gorilla'); }
        if (n.key === 'flamingo' && r() < 0.5) { n.state = 'oneleg'; n.timer = 8 + r() * 8; }
        if (n.key === 'turtle' && r() < 0.25) { n.state = 'shell'; n.timer = 5 + r() * 5; }
        if (n.key === 'panda' && r() < 0.3) { n.state = 'sleep'; n.timer = 8 + r() * 6; }
      }
    } else if (n.state === 'walk') {
      speedWanted = this.walkSpeed(n);
      if (n.key === 'zebra') { goal = this.herdTarget.clone().add(new THREE.Vector3(Math.sin(n.id * 2.3) * 4, 0, Math.cos(n.id * 1.7) * 4)); }
      const d = Math.hypot(goal.x - n.pos.x, goal.z - n.pos.z);
      if (d < 0.8 || n.timer <= 0) {
        if (n.goal === 'eat') { n.state = 'eat'; n.timer = 6 + r() * 6; }
        else if (n.goal === 'drink') { n.state = 'eat'; n.timer = 5 + r() * 4; if (r() < 0.5) n.trunkUp = true; }
        else if (n.goal === 'climb') { n.state = 'climb'; n.timer = 9 + r() * 6; n.climbTarget = 2 + r() * (n.treeH * 0.6); }
        else if (n.goal === 'rock') { n.state = 'sleep'; n.timer = 10 + r() * 10; }
        else if (n.key === 'zebra') { n.state = d < 0.8 ? 'eat' : 'walk'; n.timer = 3 + r() * 4; }
        else { n.state = 'idle'; n.timer = 1 + r() * 4; }
      }
    } else if (n.state === 'eat') { n.pose = n.trunkUp ? 'trunk' : 'eat'; if (n.timer <= 0) { n.state = 'idle'; n.trunkUp = false; } }
    else if (n.state === 'sleep') { n.pose = 'sleep'; if (n.timer <= 0) n.state = 'idle'; }
    else if (n.state === 'beat') { n.pose = 'beat'; if (n.timer <= 0) n.state = 'idle'; }
    else if (n.state === 'oneleg') { n.pose = 'oneLeg'; if (n.timer <= 0) n.state = 'idle'; }
    else if (n.state === 'shell') { n.pose = 'shell'; if (n.timer <= 0) n.state = 'idle'; }
    else if (n.state === 'climb') {
      n.pose = 'climb';
      const tgtY = n.timer > 3 ? n.climbTarget : 0;
      n.climbY += Math.sign(tgtY - n.climbY) * Math.min(Math.abs(tgtY - n.climbY), dt * 1.8);
      if (n.timer <= 0 && n.climbY <= 0.01) { n.state = 'idle'; n.climbY = 0; }
    }
    if (n.state === 'food' || n.state === 'flee') { n.pose = 'stand'; speedWanted = this.walkSpeed(n) * (n.state === 'flee' ? 2.5 : 1.6); }

    // movement
    const dx = goal.x - n.pos.x, dz = goal.z - n.pos.z, d = Math.hypot(dx, dz);
    if (speedWanted > 0 && d > 0.3) {
      const want = Math.atan2(-dx, -dz);
      let da = want - n.yaw; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283;
      n.yaw += da * Math.min(1, dt * 3);
      const sp = speedWanted * Math.max(0.2, Math.cos(da));
      n.pos.x += -Math.sin(n.yaw) * sp * dt; n.pos.z += -Math.cos(n.yaw) * sp * dt;
      n.speed += (sp - n.speed) * Math.min(1, dt * 5);
    } else n.speed *= Math.max(0, 1 - dt * 6);
    // eat food when close
    if (food && food.pos.distanceTo(n.pos) < Math.max(1, n.def.r + 0.6)) { food.eaten = true; n.state = 'eat'; n.timer = 3; this.onEat && this.onEat(n, food); }
    // keep inside the area (flee can push them out a bit, clamp)
    const a = this.area(n);
    n.pos.x = Math.max(a.x0, Math.min(a.x1, n.pos.x)); n.pos.z = Math.max(a.z0, Math.min(a.z1, n.pos.z));
    // collide with world (sphere at body height)
    const c = { x: n.pos.x, y: n.pos.y + n.def.r + 0.05, z: n.pos.z };
    this.phys.resolveSphere(c, n.def.r * 0.8, {}, true);
    n.pos.x = c.x; n.pos.z = c.z;
    // height: ground / water / climbing
    const gh = this.phys.groundHeight(n.pos.x, n.pos.z);
    const wl = this.phys.waterLevel(n.pos.x, n.pos.z);
    n.swim = false;
    let y = gh;
    if (wl !== null && gh < wl - n.def.eyeH * 0.5) {
      if (n.def.swim > 1) { y = wl - n.def.eyeH * 0.6; n.swim = true; if (n.key === 'crocodile') n.pose = 'submerge'; }
      else y = Math.max(gh, wl - n.def.eyeH * 0.5);
    }
    if (n.key === 'flamingo' && wl !== null) y = gh; // stands in shallow water
    if (n.state === 'climb') y = gh + n.climbY;
    n.air = false;
    if (n.key === 'kangaroo' && n.speed > 0.4) { n.hop = (n.hop || 0) + dt * 3.2; y += Math.abs(Math.sin(n.hop * Math.PI)) * 0.7; n.air = Math.abs(Math.sin(n.hop * Math.PI)) > 0.2; }
    n.pos.y += (y - n.pos.y) * Math.min(1, dt * 8);
  }
  walkSpeed(n) {
    return { zebra: 1.6, lion: 1.3, elephant: 1.1, giraffe: 1.2, penguin: 0.55, flamingo: 0.6, turtle: 0.25, kangaroo: 2.2, panda: 0.7, crocodile: 0.8, monkey: 1.4, gorilla: 1.0 }[n.key] || 1;
  }

  // ---------- networking (host -> clients)
  pack() {
    return this.list.map(n => [Math.round(n.pos.x * 10) / 10, Math.round(n.pos.y * 100) / 100, Math.round(n.pos.z * 10) / 10, Math.round(n.yaw * 100) / 100, POSES.indexOf(n.pose), Math.round(n.speed * 10) / 10]);
  }
  unpack(arr) {
    if (!arr) return;
    arr.forEach((a, i) => { const n = this.list[i]; if (!n) return; n.net.pos.set(a[0], a[1], a[2]); n.net.yaw = a[3]; n.pose = POSES[a[4]] || 'stand'; n.speed = a[5]; });
  }
  follow(n, dt) {
    n.pos.lerp(n.net.pos, Math.min(1, dt * 6));
    let da = n.net.yaw - n.yaw; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283;
    n.yaw += da * Math.min(1, dt * 6);
  }
}
