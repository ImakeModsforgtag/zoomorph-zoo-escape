// Frank, the furious hot dog stand owner: model + perception + suspicion + chase AI
import * as THREE from 'three';
import { M } from './animals.js';

export const LINES = {
  patrol: ['Where is that hot dog thief...', 'Nice day for a hot dog. If I HAD one!', 'I count my sausages every morning.', 'Hmm hmm hmm... sausage song...', 'That monkey looks... normal. I guess.', 'My hot dogs are SEVEN generations old recipe!', 'Who leaves a camo gun lying around anyway?'],
  suspicious: ['Hey... that animal is acting weird.', 'Since when do zebras do THAT?', 'Hmmmm. Suspicious.', 'Wait a minute...', 'Was that... a human sneeze?', 'Animals don\'t walk like that!'],
  spot: ['THAT\'S NO ANIMAL! THAT\'S A THIEF!', 'GOTCHA! Come back with my hot dog!', 'HEY! I SEE YOU, SAUSAGE SNATCHER!', 'Nice costume! STOP RIGHT THERE!'],
  chase: ['Get back here!', 'I\'m calling the VET on you!', 'Nobody steals from Frank!', 'Stop that animal!', 'My knees can\'t take this!'],
  lost: ['Where did they go?!', 'I\'ll find you... eventually.', 'Ugh, they all look the same!', 'I\'m too old for this.'],
  caught: ['Off to the VET with you!', 'Gotcha! Doctor Pawsome will check you out!', 'Case closed. Hot dog recovered!'],
  distracted: ['Ooh! A dropped hot dog!', 'Who wastes a perfectly good hot dog?!', 'Five second rule!'],
  hotdogSeen: ['IS THAT... MY HOT DOG?! It\'s ALIVE?!', 'COME BACK, BREAKFAST!'],
  gun: ['What was THAT flash?!', 'Was that a laser?!', 'Who\'s shooting lasers in my zoo?!'],
  stolen: ['MY HOT DOGS! SOMEBODY STOLE MY HOT DOGS!', 'THIEF! THIEF! Lock down the zoo!'],
  noise: ['What was that noise?', 'Did a lion just roar near me?', 'Hm? Who\'s there?'],
  lunch: ['Lunch break. Don\'t touch anything.', 'Time for my own hot dog. Mmm.'],
};
const pick = a => a[Math.floor(Math.random() * a.length)];

export function buildOwnerModel() {
  const root = new THREE.Group();
  const skin = M('#f1c27d'), apron = M('#fafafa'), shirt = M('#d32f2f'), pants = M('#37474f'), dark = M('#3e2723');
  const body = new THREE.Group(); root.add(body);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.5, 4, 12), shirt); torso.position.y = 1.2; torso.scale.set(1.1, 1, 0.9); body.add(torso);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), shirt); belly.position.set(0, 1.05, -0.12); body.add(belly);
  const ap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.75, 0.05), apron); ap.position.set(0, 1.05, -0.43); ap.rotation.x = 0.1; body.add(ap);
  // ketchup stain on apron
  const st = new THREE.Mesh(new THREE.CircleGeometry(0.07, 10), M('#c62828')); st.position.set(0.12, 1.15, -0.465); st.rotation.x = Math.PI + 0.1; st.rotation.y = Math.PI; body.add(st);
  const head = new THREE.Group(); head.position.set(0, 1.85, 0); body.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), skin));
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), M('#e57373')); nose.position.set(0, -0.02, -0.24); head.add(nose);
  // giant mustache
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.16, 4, 8), dark);
    m.position.set(s * 0.1, -0.09, -0.21); m.rotation.z = s * 1.2; head.add(m);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), dark); tip.position.set(s * 0.2, -0.04, -0.18); head.add(tip);
  }
  // eyes + angry eyebrows
  const eyeW = M('#ffffff'), pup = M('#111');
  const brows = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), eyeW); e.position.set(s * 0.09, 0.06, -0.2); head.add(e);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), pup); p.position.set(s * 0.09, 0.06, -0.24); head.add(p);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.03), dark); b.position.set(s * 0.09, 0.13, -0.22); b.rotation.z = s * -0.35; head.add(b); brows.push(b);
  }
  // paper hat
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.18, 14), apron); hat.position.y = 0.24; head.add(hat);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.252, 0.252, 0.05, 14), M('#d32f2f')); band.position.y = 0.18; head.add(band);
  const hotdogPin = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.1, 2, 6), M('#c0392b')); hotdogPin.rotation.z = Math.PI / 2; hotdogPin.position.set(0, 0.24, -0.2); head.add(hotdogPin);
  // arms (one holds a spatula)
  const arms = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group(); a.position.set(s * 0.42, 1.55, 0); body.add(a);
    const up = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.45, 4, 8), shirt); up.position.y = -0.3; a.add(up);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), skin); hand.position.y = -0.62; a.add(hand);
    if (s > 0) {
      const sp = new THREE.Group(); sp.position.set(0, -0.65, -0.05); a.add(sp);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.35, 6), M('#5d4037')); handle.rotation.x = Math.PI / 2; handle.position.z = -0.15; sp.add(handle);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.01, 0.15), M('#b0bec5', { metal: 0.8, rough: 0.2 })); blade.position.z = -0.38; sp.add(blade);
    }
    arms.push(a);
  }
  const legs = [];
  for (const s of [-1, 1]) {
    const l = new THREE.Group(); l.position.set(s * 0.16, 0.85, 0); root.add(l);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.55, 4, 8), pants); leg.position.y = -0.4; l.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.3), M('#212121')); shoe.position.set(0, -0.8, -0.05); l.add(shoe);
    legs.push(l);
  }
  root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const rig = {
    root, head, arms, legs, brows, body, phase: 0,
    animate(dt, st) {
      const sp = st.speed || 0;
      this.phase += dt * (3 + sp * 2.2);
      const amp = Math.min(1, sp / 3) * 0.9;
      legs.forEach((l, i) => { l.rotation.x = Math.sin(this.phase + i * Math.PI) * amp; });
      arms.forEach((a, i) => {
        let tg = Math.sin(this.phase + i * Math.PI + Math.PI) * amp;
        if (st.mode === 'chase') tg = i ? -2.6 + Math.sin(this.phase * 2) * 0.5 : Math.sin(this.phase) * 1.2;
        if (st.mode === 'watch' || st.mode === 'investigate') tg = i ? -0.3 : -1.4; // hand to forehead
        if (st.mode === 'carry') tg = -1.6;
        a.rotation.x += (tg - a.rotation.x) * Math.min(1, dt * 10);
      });
      body.position.y = Math.abs(Math.sin(this.phase)) * 0.06 * amp;
      const angry = st.mode === 'chase' ? 0.7 : st.mode === 'watch' ? 0.5 : 0.25;
      brows.forEach((b, i) => { b.rotation.z = (i ? 1 : -1) * -angry; });
      head.rotation.y = st.mode === 'watch' || st.mode === 'search' ? Math.sin(st.t * 1.5) * 0.6 : 0;
    },
  };
  return rig;
}

export class OwnerAI {
  constructor(scene, phys, world, effects, audio) {
    this.phys = phys; this.W = world; this.fx = effects; this.audio = audio;
    this.rig = buildOwnerModel();
    scene.add(this.rig.root);
    this.pos = world.stand.clone().add(new THREE.Vector3(0, 0, 2.2));
    this.yaw = Math.PI;
    this.mode = 'patrol';
    this.speed = 0;
    this.path = []; this.goal = null;
    this.sus = {}; // per player suspicion
    this.lastSeen = null; this.targetId = null;
    this.timer = 0; this.sayT = 6; this.lostT = 0;
    this.enabled = true; this.canChase = true;
    this.isHost = true;
    this.net = { pos: this.pos.clone(), yaw: 0 };
    this.walk = 2.0; this.run = 5.6;
    this.t = 0;
    this.alerted = false;
    this.stats = { chases: 0 };
  }
  setEnabled(on) { this.enabled = on; this.rig.root.visible = on; }
  reset(far) {
    this.pos.copy(this.W.stand).add(new THREE.Vector3(0, 0, 2.2));
    if (far) { const ns = this.W.nodes.filter(n => n.tag === 'path' && Math.hypot(n.x - this.W.stand.x, n.z - this.W.stand.z) > 45); const n = ns[Math.floor(Math.random() * ns.length)]; if (n) this.pos.set(n.x, 0, n.z); }
    this.mode = 'patrol'; this.sus = {}; this.lastSeen = null; this.targetId = null; this.path = []; this.alerted = false; this.timer = 0;
  }
  say(text, mood) {
    if (!this.enabled) return;
    this.fx.bubble(this.rig.root, text, 3.2, mood === 'angry' ? '#ffcdd2' : '#ffffff', 2.6);
    this.lastLine = text;
    if (this.onSay) this.onSay(text, mood);
  }
  // nav graph helpers
  nearestNode(p) {
    let best = null, bd = 1e9;
    for (const n of this.W.nodes) { const d = (n.x - p.x) ** 2 + (n.z - p.z) ** 2; if (d < bd) { bd = d; best = n; } }
    return best;
  }
  planTo(target) {
    const a = this.nearestNode(this.pos), b = this.nearestNode(target);
    if (!a || !b) { this.path = [target.clone()]; return; }
    // Dijkstra on the small graph
    const N = this.W.nodes, dist = new Map([[a.id, 0]]), prev = new Map(), open = [a.id];
    while (open.length) {
      open.sort((x, y) => dist.get(x) - dist.get(y));
      const u = open.shift();
      if (u === b.id) break;
      for (const v of N[u].links) {
        const nd = dist.get(u) + Math.hypot(N[u].x - N[v].x, N[u].z - N[v].z);
        if (nd < (dist.get(v) ?? 1e9)) { dist.set(v, nd); prev.set(v, u); if (!open.includes(v)) open.push(v); }
      }
    }
    const p = [];
    let c = b.id;
    if (!prev.has(c) && c !== a.id) { this.path = [new THREE.Vector3(b.x, 0, b.z), target.clone()]; return; }
    while (c !== undefined) { p.unshift(new THREE.Vector3(N[c].x, 0, N[c].z)); c = prev.get(c); }
    p.push(target.clone());
    this.path = p;
  }
  randomPatrolGoal() {
    const ns = this.W.nodes.filter(n => n.tag !== 'in:vet');
    const n = ns[Math.floor(Math.random() * ns.length)];
    return new THREE.Vector3(n.x, 0, n.z);
  }

  // players: [{id, head:Vector3, feet:Vector3, nat (0-100), animal, hidden, ownerTeam, out, r}]
  update(dt, t, players, ctx) {
    this.t = t;
    if (!this.enabled) return;
    if (!this.isHost) { this.followNet(dt); this.rig.animate(dt, { speed: this.speed, mode: this.mode, t }); return; }
    this.timer -= dt; this.sayT -= dt;
    const night = ctx.night || 0, fog = ctx.fog || 0;
    const range = 30 * (1 - night * 0.45) * (1 - fog * 0.4);
    const eye = this.pos.clone().setY(this.pos.y + 1.8);
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const seen = [];
    // --- perception & suspicion
    for (const p of players) {
      if (p.out || p.ownerTeam) { delete this.sus[p.id]; continue; }
      let s = this.sus[p.id] ?? 0;
      const to = p.head.clone().sub(eye);
      const d = to.length();
      to.y = 0; to.normalize();
      const inCone = to.dot(fwd) > Math.cos(65 * Math.PI / 180) || d < 4.5;
      let visible = false;
      if (d < range && inCone && !(p.hidden && d > 2.5)) visible = this.phys.visible(eye.x, eye.y, eye.z, p.head.x, p.head.y, p.head.z);
      p.visible = visible; p.dist = d;
      if (visible) {
        seen.push(p);
        const prox = THREE.MathUtils.clamp(1.6 - d / range * 1.3, 0.3, 1.6);
        let gain = Math.pow(Math.max(0, (75 - p.nat) / 75), 1.2) * 60 * prox;
        if (p.animal === 'human') gain = p.thief ? 70 * prox : 0; // ordinary visitors are fine, the THIEF is not
        else if (!p.thief) gain *= 0.5;
        if (p.animal === 'hotdog') gain = 90 * prox;
        if (p.hidden) gain = 0;
        s += gain * dt;
        if (gain <= 0.01) s -= 3 * dt;
        if (gain > 12 && this.sayT <= 0 && this.mode !== 'chase') { this.say(pick(p.animal === 'hotdog' ? LINES.hotdogSeen : LINES.suspicious)); this.sayT = 7; this.audio && ctx.isLocal && ctx.isLocal(p.id) && this.audio.suspicious(); }
        if (gain > 10 && this.mode === 'patrol') { this.mode = 'watch'; this.timer = 2.5; this.watchId = p.id; }
      } else s -= (this.mode === 'chase' && this.targetId === p.id ? 1.5 : 7) * dt;
      // lurking around the hot dog stand
      if (p.feet.distanceTo(this.W.stand) < 5 && p.animal !== 'human') s += 6 * dt;
      s = THREE.MathUtils.clamp(s, 0, 100);
      this.sus[p.id] = s;
      if (s >= 100 && this.canChase && this.mode !== 'chase' && this.mode !== 'carry') {
        this.mode = 'chase'; this.targetId = p.id; this.lostT = 0;
        this.stats.chases++;
        this.say(pick(LINES.spot), 'angry');
        this.onChase && this.onChase(p.id);
      }
      if (this.targetId === p.id && visible) this.lastSeen = { pos: p.feet.clone(), t };
    }

    // --- distractions: thrown hot dogs nearby
    if (ctx.foods && this.mode !== 'carry') {
      for (const f of ctx.foods) {
        if (f.eaten || !f.landed || f.ownerIgnored) continue;
        if (f.pos.distanceTo(this.pos) < 16 && (this.mode !== 'chase' || Math.random() < 0.5)) {
          this.mode = 'distracted'; this.distractFood = f; this.goal = f.pos.clone(); this.path = [this.goal.clone()];
          for (const k in this.sus) this.sus[k] = Math.max(0, this.sus[k] - 25);
          this.say(pick(LINES.distracted));
          this.targetId = null;
          f.ownerIgnored = true;
          break;
        }
        f.ownerIgnored = f.pos.distanceTo(this.pos) > 16 ? f.ownerIgnored : true;
      }
    }

    // --- state machine
    let want = 0, goal = null;
    if (this.mode === 'patrol') {
      if (!this.path.length || this.timer <= 0) { this.planTo(this.randomPatrolGoal()); this.timer = 25; }
      want = this.walk;
      if (this.sayT <= 0) { this.say(pick(LINES.patrol)); this.sayT = 10 + Math.random() * 10; }
    } else if (this.mode === 'watch') {
      want = 0;
      const p = players.find(x => x.id === this.watchId);
      if (p) this.face(p.feet, dt * 3);
      if (this.timer <= 0) { this.mode = 'patrol'; this.path = []; }
    } else if (this.mode === 'investigate') {
      want = this.walk * 1.4;
      if (!this.path.length) { this.mode = 'search'; this.timer = 5; }
    } else if (this.mode === 'search') {
      want = 0;
      this.yaw += dt * 1.2;
      if (this.timer <= 0) { this.mode = 'patrol'; this.path = []; }
    } else if (this.mode === 'lunch') {
      want = this.walk;
      if (this.pos.distanceTo(this.W.stand) < 3) { want = 0; this.path = []; }
      if (this.timer <= 0) { this.mode = 'patrol'; this.path = []; }
    } else if (this.mode === 'distracted') {
      want = this.walk * 1.6;
      if (this.distractFood && this.pos.distanceTo(this.distractFood.pos) < 1.4) {
        if (!this.distractFood.eaten) { this.distractFood.eaten = true; this.onEatFood && this.onEatFood(this.distractFood); }
        this.mode = 'search'; this.timer = 3; this.path = [];
      }
      if (!this.path.length) { this.mode = 'search'; this.timer = 3; }
    } else if (this.mode === 'chase') {
      want = this.run;
      const p = players.find(x => x.id === this.targetId);
      if (!p || p.out || p.ownerTeam) { this.mode = 'search'; this.timer = 4; this.targetId = null; }
      else {
        if (p.visible) {
          this.lostT = 0;
          this.path = [p.feet.clone()];
          if (this.sayT <= 0) { this.say(pick(LINES.chase), 'angry'); this.sayT = 5; }
        } else {
          this.lostT += dt;
          if (this.lostT > 0.5 && this.lastSeen && (!this.path.length || this.path.length === 1)) this.path = [this.lastSeen.pos.clone()];
          if (this.lostT > 7) {
            this.mode = 'search'; this.timer = 6; this.sus[p.id] = 60; this.targetId = null;
            this.say(pick(LINES.lost));
            this.onLost && this.onLost(p.id);
          }
        }
        // catch!
        if (p && p.feet && Math.hypot(p.feet.x - this.pos.x, p.feet.z - this.pos.z) < 1.2 + (p.r || 0.4) && Math.abs(p.feet.y - this.pos.y) < 2.2) {
          this.say(pick(LINES.caught), 'angry');
          this.sus[p.id] = 0;
          this.mode = 'carry'; this.timer = 2.5; this.targetId = null;
          this.onCatch && this.onCatch(p.id);
        }
      }
    } else if (this.mode === 'carry') {
      want = 0;
      if (this.timer <= 0) { this.mode = 'patrol'; this.path = []; }
    }

    // --- movement along path
    if (this.path.length && want > 0) {
      const g = this.path[0];
      const dx = g.x - this.pos.x, dz = g.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.9 && this.path.length > 1) this.path.shift();
      else if (d < 0.6) this.path.shift();
      else {
        this.face(g, dt * 6);
        const sp = want * Math.min(1, d);
        this.pos.x += -Math.sin(this.yaw) * sp * dt; this.pos.z += -Math.cos(this.yaw) * sp * dt;
        this.speed += (sp - this.speed) * Math.min(1, dt * 6);
      }
      // stuck detection: replan
      this.stuckT = (this.stuckT || 0) + dt;
      if (this.stuckT > 1) {
        if (this.lastPos && this.lastPos.distanceTo(this.pos) < 0.3 && this.mode !== 'chase') { this.path = []; this.timer = 0; }
        if (this.lastPos && this.lastPos.distanceTo(this.pos) < 0.3 && this.mode === 'chase') { this.planTo(this.path[this.path.length - 1] || this.pos.clone()); }
        this.lastPos = this.pos.clone(); this.stuckT = 0;
      }
    } else this.speed *= Math.max(0, 1 - dt * 8);
    // collide with world
    const c = { x: this.pos.x, y: this.pos.y + 0.6, z: this.pos.z };
    this.phys.resolveSphere(c, 0.45, {}, true);
    this.pos.x = c.x; this.pos.z = c.z;
    const gh = this.phys.groundHeight(this.pos.x, this.pos.z);
    if (gh > -50) this.pos.y += (Math.max(gh, -0.6) - this.pos.y) * Math.min(1, dt * 10);
    this.applyVisual(dt);
  }
  face(p, k) {
    const want = Math.atan2(-(p.x - this.pos.x), -(p.z - this.pos.z));
    let da = want - this.yaw; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283;
    this.yaw += da * Math.min(1, k);
  }
  applyVisual(dt) {
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
    this.rig.animate(dt, { speed: this.speed, mode: this.mode, t: this.t });
  }
  hearNoise(p, loudness = 1) {
    if (!this.enabled || !this.isHost) return;
    if (this.mode === 'chase' || this.mode === 'carry') return;
    if (p.distanceTo(this.pos) > 35 * loudness) return;
    this.mode = 'investigate'; this.planTo(p.clone()); this.timer = 15;
    this.say(pick(LINES.noise));
  }
  sawGunshot(id, from) {
    if (!this.enabled || !this.isHost) return;
    const eye = this.pos.clone().setY(this.pos.y + 1.8);
    const d = from.distanceTo(eye);
    if (d > 30) return;
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const to = from.clone().sub(eye).setY(0).normalize();
    if (to.dot(fwd) < 0.3 && d > 6) return;
    if (!this.phys.visible(eye.x, eye.y, eye.z, from.x, from.y, from.z)) return;
    this.sus[id] = Math.min(100, (this.sus[id] || 0) + 40);
    this.say(pick(LINES.gun));
  }
  hotdogStolen(p) {
    this.alerted = true;
    this.say(pick(LINES.stolen), 'angry');
    this.mode = 'investigate'; this.planTo(p.clone()); this.timer = 12;
  }
  lunchBreak(sec) {
    if (this.mode === 'chase') return false;
    this.mode = 'lunch'; this.timer = sec; this.planTo(this.W.stand.clone().add(new THREE.Vector3(0, 0, 2)));
    this.say(pick(LINES.lunch));
    return true;
  }
  // ---- network
  pack() { return { p: [Math.round(this.pos.x * 100) / 100, Math.round(this.pos.y * 100) / 100, Math.round(this.pos.z * 100) / 100], y: Math.round(this.yaw * 100) / 100, m: this.mode, s: Math.round(this.speed * 10) / 10, sus: Object.fromEntries(Object.entries(this.sus).map(([k, v]) => [k, Math.round(v)])), tg: this.targetId, e: this.enabled ? 1 : 0 }; }
  unpack(o) {
    if (!o) return;
    this.net.pos.set(o.p[0], o.p[1], o.p[2]); this.net.yaw = o.y; this.mode = o.m; this.speed = o.s; this.sus = o.sus || {}; this.targetId = o.tg;
    if (!!o.e !== this.enabled) this.setEnabled(!!o.e);
  }
  followNet(dt) {
    this.pos.lerp(this.net.pos, Math.min(1, dt * 8));
    let da = this.net.yaw - this.yaw; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283;
    this.yaw += da * Math.min(1, dt * 8);
    this.rig.root.position.copy(this.pos); this.rig.root.rotation.y = this.yaw;
  }
}
