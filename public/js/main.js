// ZOOMORPH: Zoo Escape - bootstrap, render loop, PC + WebXR integration
import * as THREE from 'three';
import { PhysicsWorld } from './physics.js';
import { buildWorld, Environment } from './world.js';
import { Effects } from './effects.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { NPCManager } from './npcs.js';
import { OwnerAI } from './owner.js';
import { Player } from './player.js';
import { CamoGun } from './gun.js';
import { Net } from './net.js';
import { Game } from './game.js';
import { UI } from './ui.js';
import { Save } from './save.js';

const frame = () => new Promise(r => requestAnimationFrame(() => r()));
const loadbar = document.getElementById('loadbar'), loadtext = document.getElementById('loadtext');
const progress = async (p, t) => { loadbar.style.width = p + '%'; loadtext.textContent = t; await frame(); };

async function boot() {
  const save = new Save();
  const s = save.s;
  const isQuest = /OculusBrowser|Quest|Pico/i.test(navigator.userAgent);
  let quality = s.quality;
  if (quality === 'auto') quality = isQuest ? 'low' : (navigator.hardwareConcurrency || 4) <= 4 ? 'medium' : 'high';
  if (quality === 'high' && isQuest) quality = 'medium';
  window.ZOO_QUALITY = quality;

  await progress(10, 'Starting renderer...');
  const renderer = new THREE.WebGLRenderer({ antialias: quality !== 'low', powerPreference: 'high-performance' });
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = s.shadows && quality !== 'low';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  renderer.xr.setFoveation(1);
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(s.fov, innerWidth / innerHeight, 0.05, 600);
  const menuCam = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 600);

  await progress(20, 'Pouring the concrete...');
  const phys = new PhysicsWorld();
  await progress(30, 'Planting trees and building habitats...');
  const world = buildWorld(scene, phys, quality);
  await progress(55, 'Setting up the sky...');
  const env = new Environment(scene, world, renderer, quality);
  if (!renderer.shadowMap.enabled) env.sun.castShadow = false;
  const fx = new Effects(scene);
  const audio = new Audio();
  const input = new Input(renderer.domElement);
  await progress(65, 'Waking up the animals...');
  const npcs = new NPCManager(scene, phys, world, quality);
  await progress(80, 'Frank is firing up the grill...');
  const owner = new OwnerAI(scene, phys, world, fx, audio);
  const net = new Net();
  const ctx = { scene, camera, renderer, phys, world, env, fx, audio, input, npcs, owner, net, save, controllers: [{}, {}], vrButtons: {} };
  const player = new Player(ctx);
  ctx.player = player;
  player.hat = save.data.hat; player.skin = save.data.skin;
  player.setAnimal('human', true);
  player.teleport(world.spawn.clone().setY(0.05), 0);
  const gun = new CamoGun();
  ctx.gun = gun;
  camera.add(gun.root);
  gun.root.position.set(0.17, -0.17, -0.36); gun.root.scale.setScalar(0.75);
  ctx.haptic = (i, v, ms) => { const gp = ctx.controllers[i] && ctx.controllers[i].gamepad; try { gp && gp.hapticActuators && gp.hapticActuators[0] && gp.hapticActuators[0].pulse(v, ms); } catch (e) { /* not supported */ } };

  await progress(90, 'Printing the zoo map...');
  const ui = new UI(ctx);
  ctx.ui = ui;
  const game = new Game(ctx);
  ctx.game = game;

  // ---------------- settings
  ctx.applySettings = () => {
    const S = save.s;
    renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'low' ? 1 : 1.75) * S.renderScale);
    renderer.shadowMap.enabled = S.shadows && quality !== 'low';
    env.sun.castShadow = renderer.shadowMap.enabled;
    camera.fov = S.fov; camera.updateProjectionMatrix();
    input.sens = S.sens; input.invertY = S.invertY;
    audio.setVolume(S.volume); audio.setMusic(S.music); audio.voice = S.voice;
  };
  ctx.applySettings();

  // ---------------- game flow
  ctx.startSolo = (mode) => {
    if (net.active) { net.leave(); game.clearRemotes(); }
    audio.init();
    ui.closeMenus();
    game.start(mode);
    owner.isHost = true; npcs.isHost = true;
    if (!player.vr) input.lock();
  };
  ctx.pause = () => {
    if (!game.playing) return;
    if (!net.active) game.paused = true;
    input.unlock();
    ui.showPause();
  };
  ctx.resume = () => { game.paused = false; ui.closeMenus(); ui.showHUD(true); if (!player.vr) input.lock(); };
  ctx.quitToMenu = () => {
    game.playing = false; game.paused = false;
    if (net.active) { net.leave(); game.clearRemotes(); }
    owner.isHost = true; npcs.isHost = true; owner.reset(); owner.setEnabled(true);
    ui.showHUD(false); ui.go('menu');
    input.unlock();
    audio.setChase(false);
  };
  ctx.vrEndRound = () => { /* in VR, the end screen is shown on the wrist; free roam until next start */ };
  input.onLockChange = (locked) => {
    if (!locked && game.playing && !game.paused && !player.vr && !ui.menuOpen) ctx.pause();
    ui.lockHint(!locked && game.playing && !ui.menuOpen && !player.vr);
  };
  renderer.domElement.addEventListener('click', () => { audio.init(); if (game.playing && !game.paused && !ui.menuOpen && !player.vr) input.lock(); });
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyH' && game.playing) document.getElementById('help').classList.toggle('hidden');
    if (e.code === 'KeyP' && game.playing && !game.paused) ctx.pause();
  });
  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = menuCam.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix(); menuCam.updateProjectionMatrix();
  });

  // ---------------- WebXR
  const vrBtn = document.getElementById('vr-btn');
  const vrNote = document.getElementById('vr-note');
  if (navigator.xr && navigator.xr.isSessionSupported) {
    navigator.xr.isSessionSupported('immersive-vr').then(ok => {
      if (ok) { vrBtn.classList.remove('hidden'); vrNote.textContent = '🥽 VR headset detected! Press ENTER VR.'; }
      else vrNote.textContent = 'Tip: open this page in the Meta Quest Browser to play in VR.';
    }).catch(() => {});
  } else vrNote.textContent = window.isSecureContext ? 'Tip: open this page in the Meta Quest Browser to play in VR.' : 'VR needs HTTPS (Render provides it automatically).';
  let xrSession = null;
  vrBtn.addEventListener('click', async () => {
    audio.init();
    if (xrSession) { xrSession.end(); return; }
    try {
      const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
      xrSession = session;
      session.addEventListener('end', () => { xrSession = null; onVREnd(); });
      await renderer.xr.setSession(session);
      onVRStart();
    } catch (e) { ui.toast('Could not start VR: ' + e.message); }
  });
  for (let i = 0; i < 2; i++) {
    const grip = renderer.xr.getControllerGrip(i);
    const ray = renderer.xr.getController(i);
    player.rig.add(grip); player.rig.add(ray);
    const holder = { grip, ray, gamepad: null, handed: null, prev: {} };
    grip.addEventListener('connected', (ev) => { holder.gamepad = ev.data.gamepad; holder.handed = ev.data.handedness; assignHands(); });
    grip.addEventListener('disconnected', () => { holder.gamepad = null; holder.handed = null; });
    ctx['_xr' + i] = holder;
  }
  function assignHands() {
    const a = ctx._xr0, b = ctx._xr1;
    const left = a.handed === 'left' ? a : b.handed === 'left' ? b : a;
    const right = left === a ? b : a;
    ctx.controllers[0] = left; ctx.controllers[1] = right;
    if (player.vr) mountVRGear();
  }
  function mountVRGear() {
    const right = ctx.controllers[1], left = ctx.controllers[0];
    if (right && right.grip) { right.grip.add(gun.root); gun.root.position.set(0, -0.02, 0.02); gun.root.rotation.set(-0.6, 0, 0); gun.root.scale.setScalar(1); }
    if (left && left.grip) { left.grip.add(ui.vrPanel); ui.vrPanel.position.set(0.02, 0.05, 0.06); ui.vrPanel.rotation.set(-1.1, 0, 0.0); ui.vrPanel.visible = true; }
  }
  function onVRStart() {
    player.vr = true;
    document.body.classList.add('vr');
    player.thirdPerson = false;
    player.rig.scale.setScalar(player.def.eyeH / 1.6);
    mountVRGear();
    ui.closeMenus();
    if (!game.playing && !net.active) ui.vrMessage('Welcome to VR! Press A: Escape · B: Animal Chaos · Y: Time Trial', 30);
  }
  function onVREnd() {
    player.vr = false;
    document.body.classList.remove('vr');
    player.rig.scale.setScalar(1);
    camera.add(gun.root); gun.root.position.set(0.17, -0.17, -0.36); gun.root.scale.setScalar(0.75); gun.root.rotation.set(0, 0, 0);
    ui.vrPanel.visible = false;
    camera.position.set(0, player.eyeOffset, 0); camera.quaternion.identity();
    if (game.playing) ctx.pause(); else ui.go('menu');
  }
  const btn = (gp, i) => !!(gp && gp.buttons[i] && gp.buttons[i].pressed);
  function readVR(dt) {
    const L = ctx.controllers[0], R = ctx.controllers[1];
    const lg = L && L.gamepad, rg = R && R.gamepad;
    const edge = (h, key, val) => { const was = h.prev[key]; h.prev[key] = val; return val && !was; };
    const vb = ctx.vrButtons;
    vb.rTrigger = R ? edge(R, 't', btn(rg, 0)) : false;
    vb.lTrigger = L ? edge(L, 't', btn(lg, 0)) : false;
    vb.a = R ? edge(R, 'a', btn(rg, 4)) : false;
    vb.bHeld = btn(rg, 5);
    vb.b = R ? edge(R, 'b', btn(rg, 5)) : false;
    vb.x = L ? edge(L, 'x', btn(lg, 4)) : false;
    vb.y = L ? edge(L, 'y', btn(lg, 5)) : false;
    if (L) L.gripPressed = btn(lg, 1);
    if (R) R.gripPressed = btn(rg, 1);
    player.vrInput.c = vb.bHeld;
    // turning with the right thumbstick (rotate around the head so you don't slide)
    const ax = rg && rg.axes ? (rg.axes[2] || 0) : 0;
    const snap = parseFloat(save.s.snapTurn) || 0;
    let turn = 0;
    if (snap > 0) { const on = Math.abs(ax) > 0.7; if (on && !R.prev.turn) turn = -Math.sign(ax) * snap * Math.PI / 180; R && (R.prev.turn = on); }
    else if (Math.abs(ax) > 0.2) turn = -ax * dt * 2.4;
    if (turn) {
      const head = player.headWorld(new THREE.Vector3());
      player.yaw += turn;
      player.rig.rotation.y = player.yaw;
      player.rig.updateMatrixWorld(true);
      const head2 = player.headWorld(new THREE.Vector3());
      player.pos.x += head.x - head2.x; player.pos.z += head.z - head2.z;
    }
    // idle VR menu (no round running)
    if (!game.playing) {
      if (net.active) { if (net.isHost && vb.a) net.startRound(); ui.vrMessage(net.isHost ? 'Room ' + net.room.code + ' - press A to start the round' : 'Room ' + net.room.code + ' - waiting for host', 1); }
      else if (vb.a) ctx.startSolo('escape');
      else if (vb.b) ctx.startSolo('chaos');
      else if (vb.y) ctx.startSolo('timetrial');
    } else if (vb.y) { game.end({ win: false, title: 'QUIT', reason: 'You left the round.' }); }
  }

  // ---------------- invite links: /?room=ABCD
  const params = new URLSearchParams(location.search);
  if (params.get('room')) {
    ui.go('mp-screen');
    document.getElementById('join-code').value = params.get('room').toUpperCase();
    setTimeout(() => ui.joinCode(params.get('room').toUpperCase()), 300);
  }

  await progress(100, 'Ready!');
  document.getElementById('loading').style.display = 'none';

  // ---------------- main loop
  const clock = new THREE.Clock();
  let t = 0, aimT = 0, menuA = 0, frames = 0, fpsT = 0;
  const focus = new THREE.Vector3();
  window.__zoo = ctx; // debugging handle
  // one simulation step (also used by automated tests via ctx.simStep)
  const simulate = (dt) => {
    t += dt;
    const playing = game.playing && !game.paused;
    if (player.vr) readVR(dt);
    if (playing || player.vr) player.update(dt, t);
    if (playing) {
      game.update(dt, t);
      aimT -= dt;
      if (aimT <= 0) { aimT = 0.05; game._targets = game.gunTargets(); }
      game.updateAim();
    } else if (!player.vr) { fx.highlight(null); player.updateVisuals(dt, t); }
    gun.update(dt, t);
    // world simulation keeps running in menus (attract mode)
    const camPos = playing || player.vr ? player.headWorld(focus) : menuCam.position;
    npcs.update(dt, t, camPos);
    const players = game.playing ? game.playersForAI() : [];
    owner.update(dt, t, players, { night: env.night, fog: env.fogAmt || 0, foods: game.foods, isLocal: (id) => game.isLocal(id) });
    phys.stepDynamics(dt);
    world.update(dt, t);
    env.update(dt, playing || player.vr ? camPos : zero, t);
    fx.update(dt, t);
    audio.updateAmbience(dt, env.night, env.rainAmt);
    ui.updateVR(dt);
    input.endFrame();
    return playing;
  };
  const zero = new THREE.Vector3();
  ctx.simStep = simulate;
  ctx.manual = false;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    frames++; fpsT += dt; if (fpsT > 1) { ctx.fps = frames / fpsT; frames = 0; fpsT = 0; }
    const playing = ctx.manual ? game.playing && !game.paused : simulate(dt);
    if (playing || player.vr || game.playing) renderer.render(scene, camera);
    else {
      menuA += dt * 0.05;
      menuCam.position.set(Math.sin(menuA) * 55, 22 + Math.sin(menuA * 2) * 4, Math.cos(menuA) * 55 + 10);
      menuCam.lookAt(0, 2, 5);
      renderer.render(scene, menuCam);
    }
  });
}

boot().catch(e => {
  console.error(e);
  const lt = document.getElementById('loadtext');
  if (lt) lt.textContent = 'Error: ' + e.message;
});
