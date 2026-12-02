// Game rules: modes, objectives, behaviour meter, interactions, hot dogs, collectibles, events, multiplayer glue
import * as THREE from 'three';
import { ANIMALS, PLAYABLE } from './animals.js';
import { RemotePlayer } from './net.js';
import { ACHIEVEMENTS } from './save.js';
import { buildOwnerModel } from './owner.js';

export const MODES = {
  escape: { name: 'Escape', icon: '🌭', desc: 'Steal Frank\'s hot dogs, disguise yourself as an animal and sneak out of the main gate. Act natural!', time: 0 },
  timetrial: { name: 'Time Trial', icon: '⏱️', desc: 'Same as Escape, but the zoo closes in 4 minutes. Hurry (naturally)!', time: 240 },
  chaos: { name: 'Animal Chaos', icon: '🎪', desc: 'No pressure. Transform into everything, explore, find golden hot dogs and secrets.', time: 0 },
  hideseek: { name: 'Hide & Seek', icon: '🙈', desc: 'Multiplayer: one player becomes Frank. Everyone else hides as animals for 3 minutes. Solo: hide from AI Frank.', time: 180 },
  infection: { name: 'Infection', icon: '🧟', desc: 'AI Frank hunts you. Anyone caught joins Frank\'s team and helps catch the rest. Survive 4 minutes!', time: 240 },
};
const EVENTS = [
  { id: 'lunch', msg: '📢 Frank is taking a LUNCH BREAK at his stand!' },
  { id: 'lockdown', msg: '📢 ZOO LOCKDOWN! The main gate is closed for 40 seconds. Try the secret tunnels!' },
  { id: 'feeding', msg: '📢 FEEDING TIME! The animals are eating. Perfect time to blend in.' },
  { id: 'rain', msg: '📢 Weather alert: rain incoming! Visibility is reduced.' },
  { id: 'fog', msg: '📢 A thick fog rolls over the zoo...' },
  { id: 'parade', msg: '📢 Animal parade! The zebras are on the move!' },
];

export class Game {
  constructor(ctx) {
    this.ctx = ctx;
    this.mode = 'chaos';
    this.playing = false;
    this.paused = false;
    this.remotes = new Map();
    this.foods = [];
    this.foodId = 0;
    this.sendT = 0; this.worldT = 0;
    this.nat = 100; this.gunHeat = 0;
    this.eventT = 50;
    this.role = 'hider'; this.team = 'animal';
    this.out = false;
    this.hotdogs = 0; this.stolen = false;
    this.goldensRound = 0;
    this.chased = false;
    this.stats = {};
    this.usedAnimals = new Set();
    this.toastQ = [];
    this.blindT = 0;
    this.tagCD = 0;
    this.lastSusMax = 0;
    this.hotdogGeo = new THREE.CapsuleGeometry(0.05, 0.2, 2, 6); this.hotdogGeo.rotateZ(Math.PI / 2);
    this.hotdogMat = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.4 });
    this.bunMat = new THREE.MeshStandardMaterial({ color: 0xf0b45a, roughness: 0.7 });
    this.setupNet();
    // owner callbacks
    const o = ctx.owner;
    o.onCatch = (id) => this.onOwnerCatch(id);
    o.onChase = (id) => { if (this.isLocal(id)) { this.chased = true; this.stats.chases = (this.stats.chases || 0) + 1; ctx.audio.alert(); ctx.ui.flash('#ff1744'); ctx.ui.banner('🚨 FRANK SPOTTED YOU! RUN! 🚨', 2500); } };
    o.onEatFood = (f) => { if (f.thrower === 'local') this.achieve('distract'); };
    o.onSay = (text, mood) => { if (this.ctx.ui) this.ctx.ui.subtitle('Frank: ' + text); if (this.ctx.player.pos.distanceTo(o.pos) < 30 && this.ctx.save.s.voice) this.ctx.audio.say(text, mood); };
    ctx.npcs.onEat = (n, f) => { ctx.fx.sparkle(f.pos); this.removeFood(f); };
    ctx.npcs.onSound = (n, kind) => { if (ctx.player.pos.distanceTo(n.pos) < 25) ctx.audio.animal(kind, 0.4); };
    ctx.onPush = (b) => { if (b && b.kind === 'bigball') { /* fun */ } };
  }
  isLocal(id) { return id === 'local' || (this.ctx.net.you && id === this.ctx.net.you); }
  get myId() { return this.ctx.net.active ? this.ctx.net.you : 'local'; }
  get isHost() { return !this.ctx.net.active || this.ctx.net.isHost; }

  // ------------------------------------------------------------------ rounds
  start(mode, opts = {}) {
    const { player, world, owner, gun, ui, env, npcs } = this.ctx;
    this.mode = mode;
    this.roundId = (this.roundId || 0) + 1;
    this.playing = true; this.paused = false; this.out = false;
    this.role = opts.role || 'hider';
    this.team = this.role === 'seeker' ? 'owner' : 'animal';
    this.time = 0;
    this.limit = MODES[mode].time;
    this.hotdogs = mode === 'chaos' ? 5 : 0;
    this.stolen = false;
    this.goldensRound = 0;
    this.chased = false;
    this.usedAnimals = new Set();
    this.stats = { transforms: 0, thrown: 0, chases: 0, maxSus: 0 };
    this.foods.forEach(f => this.ctx.scene.remove(f.mesh)); this.foods = [];
    world.goldens.forEach(g => { g.taken = false; g.mesh.visible = true; });
    world.setGate(false);
    owner.reset(true);
    this.stealCD = 0; this.warnedNoDog = false;
    owner.isHost = this.isHost; npcs.isHost = this.isHost;
    owner.canChase = mode !== 'chaos';
    const humanSeeker = opts.roles && Object.values(opts.roles).includes('seeker');
    owner.setEnabled(!(mode === 'hideseek' && humanSeeker));
    this.eventT = 45 + Math.random() * 30;
    player.frozen = false;
    player.thirdPerson = false;
    // spawn
    const spawn = world.spawn.clone();
    const rnd = (opts.seed || Math.random() * 1e6) % 1000;
    if (this.ctx.net.active) spawn.x += ((rnd * 7 + (this.ctx.net.you || '').charCodeAt(0)) % 8) - 4;
    if (mode === 'hideseek' || mode === 'infection') spawn.set(-4 + Math.random() * 8, 0, 30 + Math.random() * 6);
    player.setAnimal(this.team === 'owner' ? 'human' : 'human', true);
    player.teleport(spawn.setY(0.05), Math.PI * 0);
    this.ownerAvatar(this.team === 'owner');
    this.blindT = 0;
    if (this.role === 'seeker') { this.blindT = 20; player.teleport(world.vet.clone().setY(0.05), Math.PI / 2); ui.banner('🙈 You are FRANK! Count to 20...', 3000); }
    gun.root.visible = this.team !== 'owner';
    gun.ammo = gun.maxAmmo; gun.reloading = 0; gun.cooldown = 0;
    this.ctx.audio.setChase(false);
    ui.showHUD(true);
    ui.setMode(mode, this.role);
    this.updateObjective();
    if (mode === 'chaos') ui.banner('🎪 Animal Chaos! Shoot any animal with your camo gun!', 3500);
    if (mode === 'escape' || mode === 'timetrial') ui.banner('🌭 Steal hot dogs from Frank\'s stand (press E)!', 3500);
    if (mode === 'hideseek' && this.role === 'hider') ui.banner('🙈 HIDE! Transform into an animal and act natural!', 3500);
    if (mode === 'infection') ui.banner('🧟 Survive! Caught players join Frank!', 3500);
    this.ctx.save.data.rounds++; this.ctx.save.write();
    if (this.ctx.net.active) this.achieve('party');
    env.setWeather('clear');
  }
  ownerAvatar(on) {
    const { player, gun } = this.ctx;
    if (on) {
      player.setAnimal('human', true);
      player.ownerTeam = true;
      if (!player.ownerModel) { player.ownerModel = buildOwnerModel(); this.ctx.scene.add(player.ownerModel.root); }
      player.ownerModel.root.visible = player.thirdPerson;
      gun.root.visible = false;
    } else {
      player.ownerTeam = false;
      if (player.ownerModel) player.ownerModel.root.visible = false;
      gun.root.visible = true;
    }
  }
  end(result) {
    if (!this.playing) return;
    this.playing = false;
    const { ui, audio, player, save } = this.ctx;
    audio.setChase(false);
    const won = result.win;
    if (won) { audio.victory(); this.ctx.fx.confetti(player.headWorld(new THREE.Vector3()).add(new THREE.Vector3(0, 1, -2).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw))); }
    else audio.defeat();
    const st = {
      'Result': won ? '🏆 ' + (result.title || 'VICTORY') : '💀 ' + (result.title || 'DEFEAT'),
      'Time': fmtTime(this.time),
      'Distance traveled': Math.round(player.stats.distance) + ' m',
      'Transformations': this.stats.transforms,
      'Animals used': [...this.usedAnimals].map(k => ANIMALS[k].icon).join(' ') || '-',
      'Jumps': player.stats.jumps,
      'Top speed': player.stats.maxSpeed.toFixed(1) + ' m/s',
      'Times chased': this.stats.chases || 0,
      'Highest suspicion': Math.round(this.stats.maxSus) + '%',
      'Hot dogs thrown': this.stats.thrown,
      'Golden hot dogs found': this.goldensRound + ' (total ' + save.goldenCount + '/10)',
    };
    if (won && (this.mode === 'escape' || this.mode === 'timetrial')) {
      const b = save.data.best[this.mode];
      if (!b || this.time < b) { save.data.best[this.mode] = this.time; st['New personal best!'] = '⭐ ' + fmtTime(this.time); }
      save.data.escapes++; save.write();
    }
    ui.showEnd(won, result.reason || '', st, this.ctx.net.active && this.ctx.net.isHost);
  }

  // ------------------------------------------------------------------ main update
  update(dt, t) {
    const { player, world, owner, npcs, gun, ui, input, phys, fx, audio, env } = this.ctx;
    if (!this.playing) return;
    this.time += dt;
    if (this.blindT > 0) {
      this.blindT -= dt;
      player.frozen = true;
      ui.blind(Math.ceil(this.blindT));
      if (this.blindT <= 0) { player.frozen = false; ui.blind(0); ui.banner('👨‍🍳 Ready or not, here comes FRANK!', 2500); }
    }
    // timer
    if (this.limit > 0) {
      const left = this.limit - this.time;
      if (left <= 0) this.timeUp();
    }
    this.controls(dt, t);
    this.updateNaturalness(dt);
    this.updateFoods(dt);
    this.checkGoldens();
    this.checkObjectives();
    // chase music
    const susMe = owner.sus[this.myId] || 0;
    this.stats.maxSus = Math.max(this.stats.maxSus, susMe);
    const chasingMe = owner.mode === 'chase' && this.isLocal(owner.targetId);
    audio.setChase(chasingMe);
    // random events (host decides)
    if (this.isHost && this.mode !== 'hideseek') {
      this.eventT -= dt;
      if (this.eventT <= 0) { this.eventT = 60 + Math.random() * 45; this.triggerEvent(EVENTS[Math.floor(Math.random() * EVENTS.length)].id); }
    }
    // remote players
    for (const r of this.remotes.values()) r.update(dt, t);
    // infection / seeker tagging by touch
    if (this.team === 'owner' && this.tagCD <= 0) this.tryTag(false);
    this.tagCD -= dt;
    if (player.ownerModel && player.ownerTeam) {
      const m = player.ownerModel;
      m.root.position.copy(player.model.root.position); m.root.rotation.y = player.model.root.rotation.y;
      m.root.visible = player.thirdPerson;
      m.animate(dt, { speed: player.metrics.speed, mode: player.metrics.speed > 4 ? 'chase' : 'patrol', t });
    }
    // achievements
    if (player.pos.y > 7 && !player.inWater) this.achieve('sky_high');
    if (player.pos.y < -2 && world.inTunnel(player.pos.y)) this.achieve('tunnel');
    if (player.inWater && (player.animal === 'penguin' || player.animal === 'crocodile')) this.achieve('splash');
    if (player.pos.x < -95.2 && player.pos.x > -102 && player.pos.z > -96 && player.pos.z < -84) this.achieve('fake_wall');
    // networking
    this.netTick(dt);
    // HUD
    this.updateHUD();
  }

  controls(dt, t) {
    const { player, gun, input, ui, audio } = this.ctx;
    if (player.frozen) return;
    const vr = player.vr;
    const vi = this.ctx.vrButtons || {};
    const fire = vr ? vi.rTrigger : input.mouseClicked || (input.mouseDown && gun.ready && false);
    if (fire) { if (this.team === 'owner') this.tryTag(true); else this.shoot(); }
    if ((vr ? vi.a : input.hit('KeyE'))) this.interact();
    if ((vr ? vi.lTrigger : input.hit('KeyQ'))) this.throwHotdog();
    if ((vr ? vi.x : input.hit('KeyR'))) gun.startReload(audio);
    if (!vr && input.hit('KeyV')) player.thirdPerson = !player.thirdPerson;
    if (!vr && input.hit('KeyF')) this.emote();
  }

  // ------------------------------------------------------------------ gun / transformation
  aimRay() {
    const { player, gun, camera } = this.ctx;
    const o = new THREE.Vector3(), d = new THREE.Vector3();
    if (player.vr) { gun.muzzleWorld(o); d.set(0, 0, -1).applyQuaternion(gun.muzzle.getWorldQuaternion(new THREE.Quaternion())); }
    else { camera.getWorldPosition(o); camera.getWorldDirection(d); }
    return { o, d };
  }
  gunTargets() {
    const { npcs, world } = this.ctx;
    const list = npcs.targets.concat(world.gunTargets.map(g => ({ pos: g.pos, r: g.r, kind: g.kind, label: g.label })));
    for (const r of this.remotes.values()) if (r.team !== 'owner' && r.animal !== 'human') list.push({ pos: r.head.clone().setY(r.head.y - 0.2), r: Math.max(0.5, r.r * 1.4), kind: r.animal, label: r.name + ' (' + ANIMALS[r.animal].name + ')' });
    // the owner himself
    const o = this.ctx.owner;
    if (o.enabled) list.push({ pos: o.pos.clone().setY(o.pos.y + 1.2), r: 0.8, kind: 'owner', label: 'Frank (immune to science!)' });
    return list;
  }
  updateAim() {
    const { gun, phys, fx, audio } = this.ctx;
    if (!this.playing || this.team === 'owner') { fx.highlight(null); return; }
    const { o, d } = this.aimRay();
    const tg = gun.scan(o, d, this._targets || [], phys);
    fx.highlight(tg ? tg.pos : null, tg ? tg.r : 1);
    const key = tg ? tg.kind : this.ctx.player.animal;
    const label = tg ? tg.label : null;
    if ((key + (label || '')) !== gun.indicatorKey) { gun.setIndicator(tg && ANIMALS[tg.kind] ? tg.kind : this.ctx.player.animal, label ? label.replace('???', '?').slice(0, 10) : null); if (tg) audio.scan(); }
    this.ctx.ui.setScan(label);
  }
  shoot() {
    const { gun, player, fx, audio, owner, net, ui } = this.ctx;
    const res = gun.fire(audio);
    if (!res) return;
    this.gunHeat = 1;
    const from = gun.muzzleWorld(new THREE.Vector3());
    const { o, d } = this.aimRay();
    const to = res.target ? res.target.pos.clone() : o.clone().addScaledVector(d, 40);
    fx.beam(from, to);
    net.event('shoot', { f: v3(from), to: v3(to) });
    if (this.isHost) owner.sawGunshot(this.myId, player.headWorld(new THREE.Vector3()));
    const tg = res.target;
    if (!tg) return;
    if (tg.kind === 'owner') { ui.banner('🛡️ Frank is immune to science! (and now VERY suspicious)', 2500); if (this.isHost) owner.sus[this.myId] = Math.min(100, (owner.sus[this.myId] || 0) + 30); return; }
    if (!ANIMALS[tg.kind]) return;
    this.transformTo(tg.kind);
  }
  transformTo(kind) {
    const { player, fx, audio, gun, net, ui, save } = this.ctx;
    if (kind === player.animal) { ui.banner('You are already a ' + ANIMALS[kind].name + '!', 1500); return; }
    player.setAnimal(kind);
    this.stats.transforms++;
    this.usedAnimals.add(kind);
    const head = player.headWorld(new THREE.Vector3());
    fx.transformBurst(head.clone().setY(head.y - 0.3), ANIMALS[kind].color);
    ui.flash('#ffffff');
    audio.transform();
    setTimeout(() => audio.animal(kind, 0.8), 450);
    gun.setIndicator(kind);
    ui.banner(`${ANIMALS[kind].icon} You are now a ${ANIMALS[kind].name.toUpperCase()}!`, 2200);
    ui.setAnimal(kind);
    net.event('transform', { a: kind, p: v3(head) });
    this.achieve('first_transform');
    if (save.collect(kind) && ANIMALS[kind].secret) ui.toast('🔓 Secret animal unlocked: ' + ANIMALS[kind].name);
    if (ANIMALS[kind].secret) this.achieve('secret_form');
    if (PLAYABLE.every(k => save.data.collection[k])) this.achieve('all_animals');
  }

  // ------------------------------------------------------------------ naturalness (behaviour meter)
  updateNaturalness(dt) {
    const { player, world, npcs } = this.ctx;
    const d = player.def;
    let n = 100;
    const reasons = [];
    if (player.animal === 'human') { n = this.thief ? 0 : 60; reasons.push(this.thief ? 'Frank is looking for a HUMAN thief!' : 'Just a normal zoo visitor... for now'); }
    else if (player.animal === 'hotdog') { n = 10; reasons.push('You are a walking hot dog...'); }
    else {
      const sp = player.metrics.speed;
      if (d.natSpeed && sp > d.natSpeed) { n -= (sp - d.natSpeed) * 10; reasons.push('Moving too fast'); }
      if ((player.climbing || player.metrics.steepTouch || player.swing) && !d.natClimb) { n -= 45; reasons.push(d.name + 's don\'t climb!'); }
      if (player.metrics.jumpsRecent > 1.4 && !d.hopper) { n -= 18 * (player.metrics.jumpsRecent - 1); reasons.push('Too much jumping'); }
      if (player.inWater && d.swim < 1) { n -= 25; reasons.push('Weird swimmer'); }
      const hab = world.habitatAt(player.pos.x, player.pos.z);
      if (d.habitat) {
        if (hab === d.habitat) { n += 5; }
        else if (hab && !['aquarium', 'storage', 'vet'].includes(hab)) { n -= 28; reasons.push('Wrong habitat'); }
        else if (!hab && player.pos.y > -1) { n -= 14; reasons.push('Out of your habitat'); }
      }
      if (d.herd) { const c = npcs.nearby(player.animal, player.pos, 9); if (c >= 2) { n += 18; reasons.push('Blending into the herd ✓'); } }
      if (player.pose === 'oneLeg' && player.inWater) { n = 100; reasons.push('Perfect flamingo pose ✓'); }
      if (player.pose === 'slide' && player.groundMat === 'ice') n += 8;
      if (player.ability && player.abilityPose === 'eat') { n += 15; }
      if (sp < 0.3 && !player.climbing) n += 6;
      if (player.thirdPerson && !player.vr) { /* no penalty */ }
      if (player.airTime > 1.2 && !d.hopper && !player.inWater) { n -= 15; reasons.push('Flying animal?!'); }
    }
    if (this.gunHeat > 0) { n -= 45 * this.gunHeat; reasons.push('Shooting lasers is not natural'); this.gunHeat -= dt * 0.6; }
    n = Math.max(0, Math.min(100, n));
    this.nat += (n - this.nat) * Math.min(1, dt * 4);
    this.natReason = reasons[0] || (this.nat > 80 ? 'Acting natural ✓' : '');
  }
  // everyone is a suspect in the hunting modes; in escape modes only after stealing
  get thief() { return this.stolen || this.mode === 'hideseek' || this.mode === 'infection'; }
  get hidden() { const p = this.ctx.player.pose; return p === 'shell' || (p === 'submerge' && this.ctx.player.inWater); }

  // players for owner AI (host)
  playersForAI() {
    const { player, world } = this.ctx;
    const list = [{ id: this.myId, head: player.headWorld(new THREE.Vector3()), feet: player.pos.clone(), nat: this.nat, animal: player.animal, hidden: this.hidden, thief: this.thief, ownerTeam: this.team === 'owner', out: this.out || !this.playing || player.frozen, r: player.def.r }];
    for (const r of this.remotes.values()) {
      const s = r.state || {};
      if (!s.p) continue;
      list.push({ id: r.id, head: r.head.clone(), feet: r.feet, nat: s.n ?? 50, animal: r.animal, hidden: !!s.hd, thief: !!s.th, ownerTeam: r.team === 'owner', out: !!s.o, r: r.r || 0.4 });
    }
    return list;
  }

  // ------------------------------------------------------------------ interaction (E) and abilities
  interact() {
    const { player, world, owner, ui, audio, npcs, fx, net } = this.ctx;
    const head = player.headWorld(new THREE.Vector3());
    // nearest interactable
    let best = null, bd = 1e9;
    for (const it of world.interact) {
      if (!it.r) continue;
      const d = it.pos.distanceTo(player.pos.clone().setY(it.pos.y));
      if (d < it.r + player.def.r && d < bd) { bd = d; best = it; }
    }
    if (best && best.type === 'steal' && this.team !== 'owner') return this.stealHotdogs();
    if (best && best.type === 'shop') return ui.openCustomize();
    if (best && best.type === 'bamboo') {
      player.ability = true; player.abilityPose = 'eat'; player.abilityT = 3;
      audio.animal('panda', 0.6);
      if (player.animal === 'panda') { if (this.isHost) owner.sus[this.myId] = Math.max(0, (owner.sus[this.myId] || 0) - 25); ui.banner('🎋 Munch munch. Frank calms down.', 1800); }
      else ui.banner('🎋 You munch bamboo. Very... un-' + player.def.name + '-like.', 1800);
      return;
    }
    this.ability();
  }
  ability() {
    const { player, owner, ui, audio, npcs, fx, net, world, phys } = this.ctx;
    const k = player.animal;
    const head = player.headWorld(new THREE.Vector3());
    player.ability = true; player.abilityT = 2; player.abilityPose = 'stand';
    let noise = 0;
    if (k === 'lion') { audio.animal('lion', 1.2); npcs.scare(player.pos, 16); noise = 1.2; ui.banner('🦁 ROOOAAARRR!', 1500); this.achieve('roar'); }
    else if (k === 'gorilla') { player.abilityPose = 'beat'; audio.animal('gorilla', 1); noise = 0.6; this.ctx.fx.dust(player.pos.clone()); }
    else if (k === 'elephant') {
      player.abilityPose = 'trunk';
      audio.animal('elephant', 1); noise = 0.8;
      const wl = phys.waterLevel(player.pos.x, player.pos.z) ?? null;
      const nearWater = wl !== null || world.waters.some(w => w.position.distanceTo(player.pos) < 14);
      if (nearWater) {
        const fwd = new THREE.Vector3(-Math.sin(player.yaw), 0.4, -Math.cos(player.yaw));
        fx.emit(head.clone().addScaledVector(fwd, 1), 80, { colors: ['#b3e5fc', '#ffffff', '#4fc3f7'], speed: 2, vx: fwd.x * 8, vy: 4, vz: fwd.z * 8, size: 0.18, life: 1.4, gravity: 9 });
        if (owner.pos.distanceTo(player.pos) < 10 && this.isHost) { owner.say('AAAH! MY APRON!', 'angry'); owner.mode = 'search'; owner.timer = 4; owner.sus[this.myId] = Math.max(0, (owner.sus[this.myId] || 0) - 20); }
        ui.banner('🐘 SPLASH!', 1200);
      }
    }
    else if (k === 'giraffe') {
      player.abilityPose = 'eat';
      const tree = (world.trees || []).find(tr => Math.hypot(tr.x - head.x, tr.z - head.z) < 4 && Math.abs(tr.h * 0.85 - head.y) < 2.5);
      if (tree) { ui.banner('🌿 Delicious leaves. Very giraffe-like!', 1500); player.abilityT = 4; this.gunHeat = 0; }
      // reach high golden hot dogs
      for (const g of world.goldens) if (!g.taken && g.mesh.position.distanceTo(head) < 3) this.takeGolden(g);
    }
    else if (k === 'turtle') { ui.banner('Hold C to hide in your shell 🐢', 1500); }
    else if (k === 'penguin') { audio.animal('penguin', 1); noise = 0.3; }
    else if (k === 'kangaroo') { audio.animal('kangaroo', 1); player.vel.y += 3; }
    else if (k === 'hotdog') { audio.animal('hotdog', 1); ui.banner('🌭 *sizzle dance*', 1200); player.abilityPose = 'beat'; }
    else if (k === 'human') { ui.banner('👋 *waves awkwardly*', 1200); }
    else { audio.animal(k, 1); noise = 0.4; }
    if (noise > 0) {
      net.event('noise', { a: k, p: v3(player.pos), l: noise });
      if (this.isHost) owner.hearNoise(player.pos.clone(), noise);
    }
  }
  emote() {
    const { player, net, fx } = this.ctx;
    this.ctx.audio.animal(player.animal, 0.8);
    player.ability = true; player.abilityT = 1.5; player.abilityPose = 'beat';
    net.event('emote', { a: player.animal });
  }
  stealHotdogs() {
    const { player, owner, ui, audio, world, net } = this.ctx;
    if (this.mode === 'hideseek') { ui.banner('No time for snacks, HIDE!', 1500); return; }
    if (this.stealCD && this.time < this.stealCD) { ui.banner('Frank\'s grill is empty! Wait a bit...', 1500); return; }
    this.stealCD = this.time + 20;
    this.hotdogs += 3;
    this.stats.stolen = (this.stats.stolen || 0) + 3;
    audio.pickup();
    const first = !this.stolen;
    this.stolen = true;
    ui.banner('🌭 +3 HOT DOGS! Now disguise yourself and ESCAPE!', 2500);
    ui.flash('#ff9800');
    net.event('steal', {});
    if (this.isHost) {
      owner.hotdogStolen(world.stand.clone());
      const eye = owner.pos.clone().setY(owner.pos.y + 1.8);
      const head = player.headWorld(new THREE.Vector3());
      if (owner.pos.distanceTo(player.pos) < 22 && this.ctx.phys.visible(eye.x, eye.y, eye.z, head.x, head.y, head.z)) owner.sus[this.myId] = Math.min(100, (owner.sus[this.myId] || 0) + 70);
    }
    if (first) this.updateObjective();
  }

  // ------------------------------------------------------------------ thrown hot dogs
  throwHotdog(remote) {
    const { player, scene, audio, net, ui } = this.ctx;
    let p, v, thrower = 'local', id;
    if (remote) { p = new THREE.Vector3(...remote.p); v = new THREE.Vector3(...remote.v); thrower = remote.from; id = remote.id; }
    else {
      if (this.hotdogs <= 0) { ui.banner('No hot dogs! Steal some from the stand (E).', 1500); return; }
      this.hotdogs--;
      this.stats.thrown++;
      const { o, d } = this.aimRay();
      p = player.headWorld(new THREE.Vector3()).addScaledVector(d, 0.4);
      v = d.clone().multiplyScalar(11).add(new THREE.Vector3(0, 3, 0)).add(player.vel.clone().multiplyScalar(0.5));
      id = this.myId + ':' + (this.foodId++);
      net.event('throw', { p: v3(p), v: v3(v), id });
      audio.throwSnd();
    }
    const g = new THREE.Group();
    const s = new THREE.Mesh(this.hotdogGeo, this.hotdogMat); g.add(s);
    const b = new THREE.Mesh(this.hotdogGeo, this.bunMat); b.scale.set(0.9, 1.4, 1.4); b.position.y = -0.03; g.add(b);
    g.position.copy(p);
    scene.add(g);
    const f = { id, pos: p.clone(), vel: v, mesh: g, landed: false, eaten: false, t: 0, thrower };
    this.foods.push(f);
    this.ctx.npcs.foods = this.foods;
  }
  updateFoods(dt) {
    const { phys, npcs } = this.ctx;
    for (const f of this.foods) {
      f.t += dt;
      if (!f.landed) {
        f.vel.y -= 9.8 * dt;
        f.pos.addScaledVector(f.vel, dt);
        f.mesh.rotation.x += dt * 10;
        const info = phys.resolveSphere(f.pos, 0.1, {});
        if (info.hit) { f.vel.multiplyScalar(0.3); if (info.ny > 0.5) { f.landed = true; f.mesh.rotation.set(0, Math.random() * 3, 0); } }
        if (f.t > 6) f.landed = true;
      }
      f.mesh.position.copy(f.pos);
      if (f.t > 40 && !f.eaten) f.eaten = true;
      if (f.eaten && f.mesh.parent) this.ctx.scene.remove(f.mesh);
    }
    this.foods = this.foods.filter(f => !(f.eaten && !f.mesh.parent && f.t > 1));
    npcs.foods = this.foods;
  }
  removeFood(f) { f.eaten = true; if (f.mesh.parent) this.ctx.scene.remove(f.mesh); }

  // ------------------------------------------------------------------ collectibles
  checkGoldens() {
    const { player, world } = this.ctx;
    const head = player.headWorld(new THREE.Vector3());
    const body = player.pos.clone().setY(player.pos.y + player.def.r);
    for (const g of world.goldens) {
      if (g.taken) continue;
      const gp = g.mesh.position;
      const near = gp.distanceTo(head) < 1.1 || gp.distanceTo(body) < player.def.r + 0.6 || player.hands.some(h => h.mesh.position.distanceTo(gp) < 0.45);
      if (near) this.takeGolden(g);
    }
  }
  takeGolden(g, remote) {
    const { world, audio, fx, save, ui, net } = this.ctx;
    if (g.taken) return;
    g.taken = true; g.mesh.visible = false;
    fx.emit(g.mesh.position, 50, { colors: ['#ffd700', '#fff59d', '#ffffff'], speed: 4, size: 0.18, life: 1, gravity: 2 });
    if (remote) return;
    audio.golden();
    this.goldensRound++;
    const isNew = save.addGolden(g.id);
    ui.toast(`🌭✨ Golden Hot Dog! (${save.goldenCount}/10)${isNew ? ' NEW!' : ''}`);
    this.achieve('golden_1');
    if (save.goldenCount >= 10) this.achieve('golden_all');
    this.hotdogs += 1;
    net.event('golden', { id: g.id });
    ui.refreshUnlocks();
  }

  // ------------------------------------------------------------------ objectives / win / lose
  updateObjective() {
    const { ui } = this.ctx;
    let o = '';
    const m = this.mode;
    if (this.out) o = this.team === 'owner' ? 'Catch the remaining animals!' : 'You are out. Spectate your friends!';
    else if (m === 'escape' || m === 'timetrial') o = !this.stolen ? '1. Steal hot dogs at Frank\'s stand (E)' : '2. Disguise yourself & escape through the MAIN GATE (south) or a secret exit';
    else if (m === 'chaos') o = 'Transform into all animals & find golden hot dogs (' + this.ctx.save.goldenCount + '/10)';
    else if (m === 'hideseek') o = this.team === 'owner' ? 'Find and catch the hiders! (click / touch them)' : 'Hide as an animal and act natural until time runs out!';
    else if (m === 'infection') o = this.team === 'owner' ? 'You were caught! Now help Frank catch the others!' : 'Survive! Don\'t let Frank (or his team) catch you!';
    ui.objective(o);
  }
  checkObjectives() {
    const { player, world, net, ui, save } = this.ctx;
    if (this.out) return;
    if ((this.mode === 'escape' || this.mode === 'timetrial') && this.stolen) {
      const p = player.pos;
      if (p.z > world.escapeZ && p.y > -1) {
        // escaped!
        this.out = true;
        this.achieve('escape');
        if (this.time < 120) this.achieve('escape_fast');
        if (!this.chased) this.achieve('no_chase');
        if (net.active) { net.escaped({ animal: player.animal, goldens: this.goldensRound }); ui.banner('🎉 YOU ESCAPED! Waiting for the others...', 4000); this.ctx.audio.victory(); this.updateObjective(); }
        else { net.soloScore({ mode: this.mode, name: save.data.name || 'Player', time: this.time, animal: player.animal, goldens: this.goldensRound }); this.end({ win: true, title: 'ESCAPED!', reason: 'You escaped the zoo with ' + this.hotdogs + ' hot dogs!' }); }
      }
    }
    if (!this.stolen && (this.mode === 'escape' || this.mode === 'timetrial') && player.pos.z > world.escapeZ && !this.warnedNoDog) { this.warnedNoDog = true; ui.banner('You can\'t leave without the hot dogs! Go back to the stand.', 3000); }
  }
  timeUp() {
    const { net } = this.ctx;
    if (net.active) { if (this.isHost) net.timeUp(); this.limit = 0; return; }
    if (this.mode === 'hideseek' || this.mode === 'infection') { this.achieve('survivor'); this.end({ win: true, title: 'SURVIVED!', reason: 'Frank never found you. Time is up!' }); }
    else this.end({ win: false, title: 'TIME UP', reason: 'The zoo closed with you still inside!' });
  }
  onOwnerCatch(id) {
    if (this.isLocal(id)) this.localCaught();
    else this.ctx.net.caught(id, 'owner');
  }
  localCaught() {
    const { player, world, ui, audio, net, owner } = this.ctx;
    if (this.out) return;
    this.achieve('vet_visit');
    audio.caught();
    ui.flash('#d50000');
    if (net.active) { if (owner.isHost) net.caught(net.you, 'owner'); return; } // server confirms via playerCaught
    if (this.mode === 'infection' || this.mode === 'hideseek') { this.end({ win: false, title: 'CAUGHT!', reason: 'Frank found you and took you to the vet!' }); return; }
    if (this.mode === 'chaos') { ui.banner('🩺 Frank caught you! Quick checkup at the vet...', 3000); this.sendToVet(); return; }
    this.sendToVet();
    const rid = this.roundId;
    setTimeout(() => { if (this.roundId === rid) this.end({ win: false, title: 'CAUGHT!', reason: 'Frank caught you and dragged you to Dr. Pawsome the vet!' }); }, 1800);
  }
  sendToVet() {
    const { player, world } = this.ctx;
    player.setAnimal('human', true);
    player.teleport(world.vetCage.clone().setY(0.1), Math.PI / 2);
    this.ctx.gun.setIndicator('human');
    this.ctx.ui.setAnimal('human');
  }
  tryTag(clicked) {
    const { player, net, ui, audio } = this.ctx;
    const head = player.headWorld(new THREE.Vector3());
    for (const r of this.remotes.values()) {
      if (r.team === 'owner' || (r.state && r.state.o)) continue;
      const d = r.feet.distanceTo(player.pos);
      if (d < (clicked ? 2.4 : 1.4) + (r.r || 0.4)) {
        net.caught(r.id, net.you);
        this.tagCD = 1;
        audio.alert();
        ui.banner('👨‍🍳 Caught ' + r.name + '!', 2000);
        this.achieve('tagger');
        return;
      }
    }
    if (clicked) { this.tagCD = 0.5; ui.banner('Nobody within reach!', 800); }
  }

  // ------------------------------------------------------------------ random events
  triggerEvent(id, fromNet) {
    const { owner, world, env, npcs, ui, net, audio } = this.ctx;
    const ev = EVENTS.find(e => e.id === id);
    if (!ev) return;
    if (id === 'lunch' && this.isHost && !owner.lunchBreak(20)) return;
    if (id === 'lockdown') { if (this.mode !== 'escape' && this.mode !== 'timetrial') return; world.setGate(true); setTimeout(() => { world.setGate(false); ui.banner('📢 The main gate is open again!', 2500); }, 40000); }
    if (id === 'feeding') npcs.list.forEach(n => { if (this.isHost) { n.state = 'eat'; n.timer = 12; } });
    if (id === 'rain' || id === 'fog') env.setWeather(id);
    if (id === 'parade') npcs.herdT = 0;
    ui.banner(ev.msg, 4000);
    audio.achievement();
    if (this.isHost && !fromNet) net.event('ability', { k: 'event', id });
  }

  // ------------------------------------------------------------------ achievements
  achieve(id) {
    if (this.ctx.save.unlock(id)) {
      const a = ACHIEVEMENTS[id];
      this.ctx.ui.toast(`${a.icon} Achievement: ${a.name}`);
      this.ctx.audio.achievement();
    }
  }

  // ------------------------------------------------------------------ HUD
  updateHUD() {
    const { ui, owner, gun, player } = this.ctx;
    const sus = this.team === 'owner' ? 0 : owner.enabled ? (owner.sus[this.myId] || 0) : 0;
    ui.hud({
      animal: player.animal, nat: this.nat, natReason: this.natReason, sus, chasing: owner.mode === 'chase' && this.isLocal(owner.targetId),
      hotdogs: this.hotdogs, stolen: this.stolen, ammo: gun.ammo, maxAmmo: gun.maxAmmo, cooldown: Math.max(0, gun.cooldown / gun.cooldownMax), reloading: gun.reloading > 0,
      time: this.limit > 0 ? Math.max(0, this.limit - this.time) : this.time, countdown: this.limit > 0, team: this.team, hidden: this.hidden,
      ownerMode: owner.mode, night: this.ctx.env.night,
    });
  }

  // ------------------------------------------------------------------ networking
  setupNet() {
    const { net } = this.ctx;
    net.on('s', (st) => {
      let r = this.remotes.get(st.id);
      if (!r) {
        const info = (net.room && net.room.players[st.id]) || { id: st.id, name: 'Player' };
        r = new RemotePlayer(this.ctx.scene, info);
        this.remotes.set(st.id, r);
      }
      r.push(st);
    });
    net.on('w', (w) => {
      if (this.isHost) return;
      this.ctx.owner.unpack(w.o);
      this.ctx.npcs.unpack(w.n);
      if (w.env) { this.ctx.env.time = w.env[0]; if (w.env[1] !== this.ctx.env.weather) this.ctx.env.setWeather(w.env[1]); }
      if (w.g !== undefined) this.ctx.world.setGate(!!w.g);
      if (w.ea) for (const id of w.ea) { const f = this.foods.find(x => x.id === id); if (f) this.removeFood(f); }
    });
    net.on('ev', (ev) => this.onNetEvent(ev));
    net.on('playerLeft', ({ id }) => { const r = this.remotes.get(id); if (r) { r.dispose(); this.remotes.delete(id); } });
    net.on('roomUpdate', (room) => {
      for (const [id, p] of Object.entries(room.players)) {
        const r = this.remotes.get(id);
        if (r) { r.name = p.name; r.setTeam(p.team); }
        if (id === net.you) {
          if (p.team !== this.team && this.playing) {
            this.team = p.team;
            if (p.team === 'owner') { this.ownerAvatar(true); this.ctx.ui.banner('🧟 You joined Frank\'s team! Catch the others!', 3000); }
            this.updateObjective();
          }
        }
      }
      this.ctx.owner.isHost = this.isHost; this.ctx.npcs.isHost = this.isHost;
      this.ctx.ui.lobby(room, net.you);
    });
    net.on('hostChanged', () => { this.ctx.owner.isHost = this.isHost; this.ctx.npcs.isHost = this.isHost; });
    net.on('roundStart', (round) => {
      this.ctx.ui.closeMenus();
      this.start(round.mode, { role: round.roles[net.you] || 'hider', seed: round.seed, roles: round.roles });
    });
    net.on('playerCaught', ({ id, mode }) => {
      const r = this.remotes.get(id);
      if (id === net.you) {
        this.ctx.audio.caught();
        this.achieve('vet_visit');
        if (mode === 'infection') { this.team = 'owner'; this.ownerAvatar(true); this.ctx.ui.banner('🧟 CAUGHT! You are now on Frank\'s team!', 3000); }
        else { this.out = true; this.sendToVet(); this.ctx.ui.banner('🩺 CAUGHT! You\'re at the vet. Spectate the others.', 3500); }
        this.updateObjective();
      } else if (r) this.ctx.ui.toast('🩺 ' + r.name + ' was caught!');
    });
    net.on('playerEscaped', ({ id }) => { const r = this.remotes.get(id); if (r) this.ctx.ui.toast('🎉 ' + r.name + ' escaped!'); });
    net.on('roundEnd', (res) => {
      const me = res.players[net.you];
      let win;
      if (res.winner === 'owner') win = me && me.team === 'owner';
      else win = me && me.team === 'animal' && !me.caught;
      if (win && (this.mode === 'hideseek' || this.mode === 'infection') && me.team === 'animal') this.achieve('survivor');
      this.end({ win, title: res.winner === 'owner' ? 'FRANK WINS' : 'ANIMALS WIN', reason: res.reason });
    });
    net.on('lobby', () => { this.playing = false; this.ctx.ui.showLobby(); });
  }
  onNetEvent(ev) {
    const { fx, audio, owner, npcs, world, ui } = this.ctx;
    const r = this.remotes.get(ev.from);
    if (ev.t === 'shoot') {
      fx.beam(new THREE.Vector3(...ev.f), new THREE.Vector3(...ev.to));
      if (r && r.head.distanceTo(this.ctx.player.pos) < 40) audio.gunShot();
      if (this.isHost) owner.sawGunshot(ev.from, new THREE.Vector3(...ev.f));
    } else if (ev.t === 'transform') {
      const p = new THREE.Vector3(...ev.p);
      fx.transformBurst(p, ANIMALS[ev.a] ? ANIMALS[ev.a].color : '#ffffff');
      if (p.distanceTo(this.ctx.player.pos) < 30) audio.transform();
      if (r) r.setAnimal(ev.a);
    } else if (ev.t === 'throw') {
      this.throwHotdog({ p: ev.p, v: ev.v, id: ev.id, from: ev.from });
    } else if (ev.t === 'noise') {
      const p = new THREE.Vector3(...ev.p);
      if (p.distanceTo(this.ctx.player.pos) < 40) audio.animal(ev.a, 0.8);
      if (ev.a === 'lion') npcs.scare(p, 16);
      if (this.isHost) owner.hearNoise(p, ev.l || 0.5);
    } else if (ev.t === 'emote') {
      if (r && r.head.distanceTo(this.ctx.player.pos) < 30) audio.animal(ev.a, 0.6);
    } else if (ev.t === 'golden') {
      const g = world.goldens.find(x => x.id === ev.id); if (g) this.takeGolden(g, true);
    } else if (ev.t === 'steal') {
      if (this.isHost) owner.hotdogStolen(world.stand.clone());
      if (r) ui.toast('🌭 ' + r.name + ' stole hot dogs!');
    } else if (ev.t === 'ability' && ev.k === 'event') {
      this.triggerEvent(ev.id, true);
    }
  }
  netTick(dt) {
    const { net, player, owner, npcs, env, world } = this.ctx;
    if (!net.active) return;
    this.sendT -= dt;
    if (this.sendT <= 0) {
      this.sendT = 1 / 15;
      const s = player.snapshot();
      s.n = Math.round(this.nat); s.hd = this.hidden ? 1 : 0; s.o = this.out ? 1 : 0; s.th = this.thief ? 1 : 0;
      if (player.ownerTeam) s.a = 'human';
      net.sendState(s);
    }
    if (this.isHost) {
      this.worldT -= dt;
      if (this.worldT <= 0) {
        this.worldT = 0.1;
        const eaten = this.foods.filter(f => f.eaten).map(f => f.id);
        net.sendWorld({ o: owner.pack(), n: npcs.pack(), env: [Math.round(env.time * 1000) / 1000, env.weather], g: world.gate.closed ? 1 : 0, ea: eaten });
      }
    }
  }
  clearRemotes() { for (const r of this.remotes.values()) r.dispose(); this.remotes.clear(); }
}
export function fmtTime(s) { s = Math.max(0, s); const m = Math.floor(s / 60), x = Math.floor(s % 60); return m + ':' + String(x).padStart(2, '0'); }
const v3 = (v) => [Math.round(v.x * 100) / 100, Math.round(v.y * 100) / 100, Math.round(v.z * 100) / 100];
