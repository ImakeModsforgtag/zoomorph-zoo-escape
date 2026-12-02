// Menus, HUD and the in-VR wrist display
import * as THREE from 'three';
import { ANIMALS, PLAYABLE, HATS, SKINS } from './animals.js';
import { ACHIEVEMENTS } from './save.js';
import { MODES, fmtTime } from './game.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(ctx) {
    this.ctx = ctx;
    this.stack = ['menu'];
    this.bannerT = null; this.subT = null;
    this.current = 'menu';
    this.lastHud = {};
    this.setupMenus();
    // VR wrist panel
    this.vrCanvas = document.createElement('canvas'); this.vrCanvas.width = 512; this.vrCanvas.height = 320;
    this.vrTex = new THREE.CanvasTexture(this.vrCanvas); this.vrTex.colorSpace = THREE.SRGBColorSpace;
    this.vrPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.125), new THREE.MeshBasicMaterial({ map: this.vrTex, transparent: true, depthTest: false }));
    this.vrPanel.renderOrder = 30;
    this.vrPanel.visible = false;
    this.vrMsg = ''; this.vrMsgT = 0;
    this.vrT = 0;
  }

  // ------------------------------------------------------------------ menus
  go(id) {
    if (id === 'back') { this.stack.pop(); id = this.stack[this.stack.length - 1] || 'menu'; }
    else if (id === 'menu') this.stack = ['menu'];
    else this.stack.push(id);
    document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
    const el = $(id);
    if (el) el.classList.remove('hidden');
    this.current = id;
    this.ctx.audio.click();
    if (id === 'collection-screen') this.renderCollection();
    if (id === 'customize-screen') this.renderCustomize();
    if (id === 'achievements-screen') this.renderAchievements();
    if (id === 'leaderboard-screen') this.renderLeaderboard('escape');
    if (id === 'settings-screen') this.renderSettings();
  }
  get menuOpen() { return [...document.querySelectorAll('.screen')].some(s => !s.classList.contains('hidden')); }
  closeMenus() { document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden')); this.current = null; }
  setupMenus() {
    const ctx = this.ctx, save = ctx.save;
    document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { ctx.audio.init(); this.go(b.dataset.go); }));
    const name = $('name');
    name.value = save.data.name || '';
    name.addEventListener('input', () => { save.data.name = name.value.trim().slice(0, 16); save.write(); });
    // mode cards
    const cards = $('mode-cards'), info = $('modes-info'), mpSel = $('mp-mode'), lobbySel = $('lobby-mode');
    for (const [k, m] of Object.entries(MODES)) {
      const c = document.createElement('div'); c.className = 'card';
      c.innerHTML = `<div class="ic">${m.icon}</div><div class="nm">${m.name}</div><div class="ds">${m.desc}</div>`;
      c.addEventListener('click', () => { ctx.audio.init(); this.closeMenus(); ctx.startSolo(k); });
      cards.appendChild(c);
      const c2 = c.cloneNode(true); info.appendChild(c2);
      for (const sel of [mpSel, lobbySel]) { const o = document.createElement('option'); o.value = k; o.textContent = m.icon + ' ' + m.name; sel.appendChild(o); }
    }
    mpSel.value = 'hideseek';
    // multiplayer
    const status = $('mp-status');
    const myName = () => save.data.name || ('Animal' + Math.floor(Math.random() * 900 + 100));
    $('btn-create').addEventListener('click', async () => {
      ctx.audio.init(); status.textContent = 'Creating room...';
      try {
        const r = await ctx.net.createRoom(myName(), mpSel.value, save.data.hat, save.data.skin);
        if (!r.ok) { status.textContent = r.error; return; }
        status.textContent = '';
        this.showLobby();
      } catch (e) { status.textContent = '⚠️ ' + e.message; }
    });
    const join = async (code) => {
      ctx.audio.init(); status.textContent = 'Joining ' + code + '...';
      try {
        const r = await ctx.net.joinRoom(code, myName(), save.data.hat, save.data.skin);
        if (!r.ok) { status.textContent = '⚠️ ' + r.error; return; }
        status.textContent = '';
        this.showLobby();
      } catch (e) { status.textContent = '⚠️ ' + e.message; }
    };
    this.joinCode = join;
    $('btn-join').addEventListener('click', () => join($('join-code').value.trim().toUpperCase()));
    $('join-code').addEventListener('keydown', e => { if (e.key === 'Enter') join($('join-code').value.trim().toUpperCase()); });
    $('btn-copy').addEventListener('click', () => {
      const url = location.origin + '/?room=' + (ctx.net.room ? ctx.net.room.code : '');
      (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => this.toast('📋 Invite link copied!')).catch(() => prompt('Share this link with your friends:', url));
    });
    lobbySel.addEventListener('change', () => ctx.net.setMode(lobbySel.value));
    $('btn-start').addEventListener('click', () => ctx.net.startRound());
    $('btn-leave').addEventListener('click', () => { ctx.net.leave(); ctx.game.clearRemotes(); $('mp-lobby').classList.add('hidden'); $('mp-join').classList.remove('hidden'); });
    // pause / end
    $('btn-resume').addEventListener('click', () => ctx.resume());
    $('btn-quit').addEventListener('click', () => ctx.quitToMenu());
    $('btn-help').addEventListener('click', () => { $('help').classList.toggle('hidden'); ctx.resume(); });
    $('btn-again').addEventListener('click', () => { if (ctx.net.active) { if (ctx.net.isHost) ctx.net.startRound(); } else { this.closeMenus(); ctx.startSolo(ctx.game.mode); } });
    $('btn-lobby').addEventListener('click', () => ctx.net.backToLobby());
    $('btn-menu').addEventListener('click', () => ctx.quitToMenu());
    // leaderboard tabs
    const tabs = $('lb-tabs');
    for (const k of ['escape', 'timetrial']) { const b = document.createElement('button'); b.textContent = MODES[k].icon + ' ' + MODES[k].name; b.dataset.m = k; b.addEventListener('click', () => this.renderLeaderboard(k)); tabs.appendChild(b); }
  }
  showLobby() {
    this.go('mp-screen');
    $('mp-join').classList.add('hidden');
    $('mp-lobby').classList.remove('hidden');
    if (this.ctx.net.room) this.lobby(this.ctx.net.room, this.ctx.net.you);
  }
  lobby(room, you) {
    $('room-code').textContent = room.code;
    const host = room.hostId === you;
    $('lobby-mode').value = room.mode;
    $('lobby-mode').disabled = !host;
    $('lobby-mode-desc').textContent = MODES[room.mode].desc;
    $('btn-start').classList.toggle('hidden', !host);
    $('lobby-wait').classList.toggle('hidden', host);
    $('btn-start').textContent = room.state === 'playing' ? 'RESTART ROUND' : 'START ROUND';
    const ul = $('player-list'); ul.innerHTML = '';
    for (const p of Object.values(room.players)) {
      const li = document.createElement('li');
      const tags = [p.id === room.hostId ? '👑 host' : '', p.id === you ? '(you)' : '', p.team === 'owner' ? '👨‍🍳' : '', p.caught ? '🩺' : '', p.escaped ? '🎉' : ''].filter(Boolean).join(' ');
      li.innerHTML = `<span>${(ANIMALS[p.animal] || ANIMALS.human).icon} ${escapeHtml(p.name)}</span><span>${tags}</span>`;
      ul.appendChild(li);
    }
    $('btn-lobby').classList.toggle('hidden', !host);
  }
  renderCollection() {
    const el = $('collection'); el.innerHTML = '';
    const col = this.ctx.save.data.collection;
    const keys = PLAYABLE.concat(['hotdog', 'goldmonkey']);
    for (const k of keys) {
      const d = ANIMALS[k];
      const got = !!col[k];
      const secretHidden = d.secret && !got;
      const div = document.createElement('div'); div.className = 'ani' + (got ? '' : ' locked');
      const bar = (lbl, v, max) => `<div class="stat"><span>${lbl}</span><div class="b"><i style="width:${Math.min(100, v / max * 100)}%"></i></div></div>`;
      div.innerHTML = `<div class="top"><div class="ic">${secretHidden ? '❓' : d.icon}</div><div><div class="nm">${secretHidden ? '???' : d.name}</div><div class="note">${got ? '✅ Collected' : secretHidden ? 'Secret transformation' : 'Not collected yet'}</div></div></div>` +
        (secretHidden ? '<div class="ab">Hint: shoot something that is not an animal...</div>' : bar('Speed', d.speed, 1.6) + bar('Jump', d.jump, 2.4) + bar('Climb', d.climb, 2.4) + bar('Swim', d.swim, 2.4) + bar('Size', d.eyeH, 4.4) + `<div class="ab">${d.ability}</div>`);
      el.appendChild(div);
    }
  }
  renderCustomize() {
    const save = this.ctx.save, gc = save.goldenCount;
    $('gold-count').textContent = gc;
    const mk = (container, list, cur, setter) => {
      container.innerHTML = '';
      for (const [k, h] of Object.entries(list)) {
        const c = document.createElement('div');
        const locked = h.cost > gc;
        c.className = 'chip' + (k === cur ? ' sel' : '') + (locked ? ' locked' : '');
        c.textContent = h.name + (locked ? ` 🔒 ${h.cost}🌭` : '');
        c.addEventListener('click', () => { if (locked) { this.toast('Find ' + h.cost + ' golden hot dogs to unlock!'); return; } setter(k); this.renderCustomize(); });
        container.appendChild(c);
      }
    };
    mk($('hats'), HATS, save.data.hat, k => { save.data.hat = k; save.write(); this.ctx.player.setCosmetics(save.data.hat, save.data.skin); });
    mk($('skins'), SKINS, save.data.skin, k => { save.data.skin = k; save.write(); this.ctx.player.setCosmetics(save.data.hat, save.data.skin); });
  }
  refreshUnlocks() { /* customize screen re-renders on open */ }
  renderAchievements() {
    const el = $('achievements'); el.innerHTML = '';
    const got = this.ctx.save.data.achievements;
    for (const [k, a] of Object.entries(ACHIEVEMENTS)) {
      const d = document.createElement('div'); d.className = 'ach' + (got[k] ? '' : ' locked');
      d.innerHTML = `<div class="ic">${a.icon}</div><div><b>${a.name}</b><div class="note" style="text-align:left">${a.desc}</div></div>`;
      el.appendChild(d);
    }
  }
  async renderLeaderboard(mode) {
    document.querySelectorAll('#lb-tabs button').forEach(b => b.classList.toggle('sel', b.dataset.m === mode));
    const t = $('lb-table');
    t.innerHTML = '<tr><td>Loading...</td></tr>';
    try {
      const r = await fetch('/api/leaderboard');
      const lb = await r.json();
      const rows = lb[mode] || [];
      t.innerHTML = '<tr><th>#</th><th>Name</th><th>Time</th><th>Animal</th></tr>' + (rows.length ? rows.map((e, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(e.name)}</td><td>${fmtTime(e.time)}</td><td>${(ANIMALS[e.animal] || ANIMALS.human).icon}</td></tr>`).join('') : '<tr><td colspan="4">No escapes yet. Be the first!</td></tr>');
    } catch (e) { t.innerHTML = '<tr><td>Leaderboard unavailable (server offline?)</td></tr>'; }
    const best = this.ctx.save.data.best[mode];
    $('lb-best').textContent = best ? 'Your personal best: ' + fmtTime(best) : '';
  }
  renderSettings() {
    const s = this.ctx.save.s, ctx = this.ctx;
    const bind = (id, key, fmt, apply) => {
      const el = $(id);
      if (el.type === 'checkbox') el.checked = !!s[key]; else el.value = s[key];
      const upd = () => {
        s[key] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? parseFloat(el.value) : el.value;
        if (fmt) $(fmt).textContent = el.type === 'range' ? (+el.value).toFixed(key === 'fov' ? 0 : 1) : '';
        ctx.save.write(); ctx.applySettings();
      };
      el.oninput = upd; el.onchange = upd;
      if (fmt) $(fmt).textContent = el.type === 'range' ? (+el.value).toFixed(key === 'fov' ? 0 : 1) : '';
    };
    bind('set-quality', 'quality'); bind('set-shadows', 'shadows'); bind('set-scale', 'renderScale', 'v-scale'); bind('set-fov', 'fov', 'v-fov');
    bind('set-sens', 'sens', 'v-sens'); bind('set-invert', 'invertY'); bind('set-vol', 'volume', 'v-vol'); bind('set-music', 'music', 'v-music'); bind('set-voice', 'voice'); bind('set-snap', 'snapTurn');
  }
  openCustomize() { this.ctx.pause(); this.go('customize-screen'); }
  showPause() { this.stack = ['pause']; document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden')); $('pause').classList.remove('hidden'); this.current = 'pause'; }
  showEnd(win, reason, stats, isHost) {
    this.showHUD(false);
    document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
    $('end').classList.remove('hidden');
    this.stack = ['end'];
    $('end-title').textContent = win ? '🏆 VICTORY!' : '💀 DEFEAT';
    $('end-title').style.color = win ? '#ffee58' : '#ff5252';
    $('end-reason').textContent = reason;
    $('end-stats').innerHTML = Object.entries(stats).map(([k, v]) => `<tr><td>${k}</td><td><b>${v}</b></td></tr>`).join('');
    const mp = this.ctx.net.active;
    $('btn-again').classList.toggle('hidden', mp && !isHost);
    $('btn-again').textContent = mp ? 'Next round' : 'Play again';
    $('btn-lobby').classList.toggle('hidden', !(mp && isHost));
    this.ctx.input.unlock();
    this.vrMessage((win ? 'VICTORY! ' : 'DEFEAT. ') + reason, 8);
    if (this.ctx.player.vr) setTimeout(() => { if (!this.ctx.game.playing) this.ctx.vrEndRound(); }, 6000);
  }

  // ------------------------------------------------------------------ HUD
  showHUD(on) { $('hud').classList.toggle('hidden', !on); }
  setMode(mode, role) { $('hud-timer').classList.remove('warn'); }
  setAnimal(k) { }
  objective(text) { $('hud-objective').textContent = text; this.objectiveText = text; }
  setScan(label) { $('scan-label').textContent = label ? '🎯 ' + label : ''; $('crosshair').classList.toggle('lock', !!label); }
  banner(text, ms = 2000) {
    const b = $('banner'); b.textContent = text; b.classList.add('show');
    clearTimeout(this.bannerT); this.bannerT = setTimeout(() => b.classList.remove('show'), ms);
    this.vrMessage(text, ms / 1000);
  }
  subtitle(text) {
    const s = $('subtitle'); s.textContent = text; s.classList.add('show');
    clearTimeout(this.subT); this.subT = setTimeout(() => s.classList.remove('show'), 3200);
  }
  toast(text) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = text;
    $('toasts').appendChild(t);
    setTimeout(() => t.remove(), 3800);
    this.vrMessage(text, 3);
  }
  flash(color) {
    const f = $('flash'); f.style.transition = 'none'; f.style.background = color; f.style.opacity = 0.6;
    requestAnimationFrame(() => { f.style.transition = 'opacity .6s'; f.style.opacity = 0; });
    this.vrFlash = { color, t: 0.4 };
  }
  blind(n) { $('blind').classList.toggle('hidden', !n); $('blind-n').textContent = n; }
  hud(h) {
    const L = this.lastHud;
    const d = ANIMALS[h.animal];
    if (L.animal !== h.animal || L.team !== h.team) {
      $('hud-icon').textContent = h.team === 'owner' ? '👨‍🍳' : d.icon;
      $('hud-animal').textContent = h.team === 'owner' ? 'FRANK (seeker)' : d.name;
      $('hud-ability').textContent = h.team === 'owner' ? 'Click or touch hiders to catch them!' : d.ability;
    }
    $('nat-bar').style.width = h.nat + '%';
    $('nat-val').textContent = Math.round(h.nat) + '%';
    $('nat-reason').textContent = h.hidden ? 'Hidden! 🫥' : (this.ctx.game.natReason || '');
    $('sus-bar').style.width = h.sus + '%';
    $('sus-val').textContent = Math.round(h.sus) + '%';
    const ss = $('sus-state');
    ss.className = 'mreason' + (h.chasing ? ' chase' : '');
    ss.textContent = h.chasing ? '🚨 FRANK IS CHASING YOU!' : ({ patrol: 'Frank is patrolling', watch: 'Frank is watching...', investigate: 'Frank is investigating', search: 'Frank is searching', chase: 'Frank is chasing someone!', distracted: 'Frank is distracted 🌭', lunch: 'Frank is on lunch break', carry: 'Frank caught someone!' }[h.ownerMode] || '');
    $('hd-count').textContent = h.hotdogs;
    $('hd-status').textContent = h.stolen ? 'Stolen! Escape! (Q throw)' : 'Q to throw';
    $('ammo').textContent = '⚡'.repeat(h.ammo) + '·'.repeat(h.maxAmmo - h.ammo);
    $('cd-bar').style.width = (h.reloading ? 0 : (1 - h.cooldown) * 100) + '%';
    $('gun-status').textContent = h.reloading ? 'RELOADING...' : h.ammo === 0 ? 'EMPTY (R)' : h.cooldown > 0 ? 'CHARGING' : 'CAMO GUN READY';
    $('gun-box').classList.toggle('hidden', h.team === 'owner');
    $('hud-timer').textContent = fmtTime(h.time);
    $('hud-timer').classList.toggle('warn', h.countdown && h.time < 30);
    this.lastHud = h;
    this.vrHud = h;
  }
  lockHint(show) { $('lockhint').classList.toggle('hidden', !show); }

  // ------------------------------------------------------------------ VR wrist display
  vrMessage(text, sec) { this.vrMsg = text; this.vrMsgT = sec; }
  updateVR(dt) {
    if (!this.vrPanel.visible) return;
    this.vrMsgT -= dt;
    this.vrT -= dt;
    if (this.vrT > 0) return;
    this.vrT = 0.2;
    const g = this.vrCanvas.getContext('2d'), h = this.vrHud || {};
    g.clearRect(0, 0, 512, 320);
    g.fillStyle = 'rgba(20,18,40,0.88)';
    g.beginPath(); g.roundRect ? g.roundRect(0, 0, 512, 320, 28) : g.rect(0, 0, 512, 320); g.fill();
    const d = ANIMALS[h.animal] || ANIMALS.human;
    g.font = '56px sans-serif'; g.fillText(h.team === 'owner' ? '👨‍🍳' : d.icon, 16, 66);
    g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; g.fillText(h.team === 'owner' ? 'FRANK' : d.name, 90, 46);
    g.font = 'bold 26px sans-serif'; g.fillStyle = h.countdown && h.time < 30 ? '#ff5252' : '#fff59d'; g.fillText('⏱ ' + fmtTime(h.time || 0), 330, 46);
    g.fillStyle = '#fff'; g.font = '20px sans-serif'; g.fillText('🌭 x' + (h.hotdogs || 0) + '   ⚡' + (h.ammo ?? 0) + (h.reloading ? ' reloading' : ''), 90, 76);
    const bar = (y, label, v, c1, c2) => {
      g.fillStyle = '#fff'; g.font = 'bold 18px sans-serif'; g.fillText(label + ' ' + Math.round(v) + '%', 16, y);
      g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(16, y + 6, 480, 16);
      const gr = g.createLinearGradient(16, 0, 496, 0); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
      g.fillStyle = gr; g.fillRect(16, y + 6, 480 * v / 100, 16);
    };
    bar(110, '🐾 ACT', h.nat || 0, '#ff1744', '#00e676');
    bar(158, h.chasing ? '🚨 CHASE!' : '👁 SUSPICION', h.sus || 0, '#ffee58', '#ff1744');
    g.fillStyle = '#80deea'; g.font = '18px sans-serif';
    wrap(g, this.objectiveText || '', 16, 214, 480, 22);
    if (this.vrMsgT > 0) { g.fillStyle = '#ffd54f'; g.font = 'bold 20px sans-serif'; wrap(g, this.vrMsg, 16, 268, 480, 24); }
    this.vrTex.needsUpdate = true;
  }
}
function wrap(g, text, x, y, w, lh) {
  const words = String(text).split(' '); let line = '', yy = y, n = 0;
  for (const wd of words) { const t = line + wd + ' '; if (g.measureText(t).width > w && line) { g.fillText(line, x, yy); line = wd + ' '; yy += lh; if (++n > 1) break; } else line = t; }
  g.fillText(line, x, yy);
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
