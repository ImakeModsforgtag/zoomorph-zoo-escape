// Gorilla Tag style physical locomotion for both VR (tracked hands) and PC (procedural arm strokes).
//
// Core idea (same as Gorilla Tag): the player rig is a physics body under gravity. Each hand is a small
// sphere that collides with the world. When a hand touches a surface it "sticks" (friction), and any motion
// of the hand relative to the body is converted into the OPPOSITE motion of the body. Pushing the ground
// backwards moves you forwards, slamming down launches you, pulling down on a wall climbs it. When hands
// let go, the body keeps the averaged recent velocity (momentum) multiplied by the animal's jump power.
import * as THREE from 'three';
import { ANIMALS, buildAnimal, attachHat, applySkin, M } from './animals.js';

const G = 9.8;
const V = () => new THREE.Vector3();
const tmpInfo = {}, tmpInfo2 = {};

export class Player {
  constructor(ctx) {
    this.ctx = ctx; // {scene, camera, phys, world, input, audio, renderer}
    const { scene, camera } = ctx;
    this.rig = new THREE.Group();
    this.rig.name = 'playerRig';
    scene.add(this.rig);
    this.rig.add(camera);
    this.camera = camera;
    this.vel = V();
    this.yaw = 0; this.pitch = 0;
    this.velHist = [];
    this.prevPos = V();
    this.grounded = false; this.groundMat = 'grass'; this.groundNormal = V().set(0, 1, 0);
    this.airTime = 0; this.inWater = false; this.waterDepth = 0;
    this.hands = [0, 1].map(i => ({ i, offset: V(), desired: V(), world: V(), prevDesired: V(), touching: false, stuck: false, collider: null, normal: V(), grip: false, mesh: null, steepClimb: false }));
    this.stroke = 0; this.jumpT = -1; this.climbing = false; this.climbT = 0;
    this.swing = null;
    this.pose = 'stand'; this.ability = false; this.abilityT = 0;
    this.thirdPerson = false;
    this.vr = false;
    this.frozen = false;
    this.stats = { distance: 0, jumps: 0, climbTime: 0, maxSpeed: 0 };
    this.metrics = { speed: 0, climbingUnnatural: 0, jumpsRecent: 0, steepTouch: false };
    this.animal = null;
    this.hat = 'none'; this.skin = 'default';
    this.eyeOffset = 0;
    this.hadContact = false;
    this.ladder = false;
    this.lastStepT = 0;
    this.vrInput = { c: false };
    // hand visuals
    const handGeo = new THREE.SphereGeometry(1, 14, 10);
    this.hands.forEach(h => {
      h.mesh = new THREE.Mesh(handGeo, M('#ffcc80'));
      h.mesh.castShadow = true;
      scene.add(h.mesh);
    });
    this.setAnimal('human', true);
  }

  get def() { return ANIMALS[this.animal]; }
  get pos() { return this.rig.position; }
  // size factor relative to a human
  get size() { return this.def.eyeH / 1.6; }

  setAnimal(key, instant = false) {
    const prev = this.animal;
    this.animal = key;
    const d = this.def;
    // avatar model (shown in third person and to other players)
    if (this.model) this.ctx.scene.remove(this.model.root);
    this.model = buildAnimal(key);
    applySkin(this.model, this.skin);
    attachHat(this.model, this.hat);
    this.ctx.scene.add(this.model.root);
    this.model.root.visible = this.thirdPerson;
    // hands look like the animal's paws
    const pawColor = { human: '#ffcc80', gorilla: '#2b2b2b', monkey: '#e8c39e', zebra: '#222', lion: '#d6a54f', elephant: '#93a3ab', giraffe: '#3e2723', penguin: '#22272b', flamingo: '#f06292', turtle: '#8bc34a', kangaroo: '#bc8a5f', panda: '#1d1d1d', crocodile: '#4f7a3a', hotdog: '#c0392b', goldmonkey: '#ffd54f' }[key] || '#ffcc80';
    const hr = this.handRadius();
    this.hands.forEach(h => { h.mesh.material = M(pawColor, key === 'goldmonkey' ? { metal: 0.9, rough: 0.2 } : {}); h.mesh.scale.setScalar(hr); h.touching = false; });
    // XR rig scale so a real 1.6m player matches the animal's eye height
    if (this.vr) this.rig.scale.setScalar(d.eyeH / 1.6);
    if (prev && !instant) {
      // grow/shrink without getting stuck: lift the rig a little
      this.pos.y += 0.1;
      this.vel.y = Math.max(this.vel.y, 1.5);
    }
    this.pose = 'stand'; this.ability = false; this.swing = null;
    this.eyeOffset = d.eyeH;
  }
  handRadius() { return Math.max(0.05, Math.min(0.16, 0.07 * Math.sqrt(this.size) * (this.animal === 'gorilla' ? 1.5 : 1))); }
  setCosmetics(hat, skin) { this.hat = hat; this.skin = skin; this.setAnimal(this.animal, true); }

  teleport(p, yaw) {
    this.pos.copy(p);
    this.prevPos.copy(p);
    this.vel.set(0, 0, 0);
    this.velHist.length = 0;
    if (yaw !== undefined) this.yaw = yaw;
    this.hands.forEach(h => { h.touching = false; h.world.copy(p); });
    this.swing = null;
  }

  // ------------------------------------------------------------- per-frame update
  update(dt, t) {
    const d = this.def;
    const { input, phys } = this.ctx;
    dt = Math.min(dt, 1 / 30);
    if (!(dt > 0.0005)) return;
    if (this.frozen) { this.updateVisuals(dt, t); return; }
    const vr = this.vr;
    const sizeF = this.size;

    // ---- look (PC)
    if (vr) this.rig.rotation.y = this.yaw;
    if (!vr) {
      const s = 0.0022 * input.sens;
      this.yaw -= input.mouseDX * s;
      this.pitch -= input.mouseDY * s * (input.invertY ? -1 : 1);
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
      this.rig.rotation.y = this.yaw;
    }

    // ---- abilities that change stance (C)
    const cDown = !vr ? input.down('KeyC') : this.vrInput.c;
    this.crouch = false;
    let newPose = 'stand';
    if (cDown) {
      if (this.animal === 'turtle') newPose = 'shell';
      else if (this.animal === 'flamingo') newPose = 'oneLeg';
      else if (this.animal === 'crocodile' && this.inWater) newPose = 'submerge';
      else if (this.animal === 'penguin') newPose = this.inWater ? 'stand' : 'slide';
      else this.crouch = true;
    }
    if (newPose === 'slide' && this.pose !== 'slide' && this.grounded) {
      const fwd = V().set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      this.vel.addScaledVector(fwd, 3.5);
    }
    this.pose = newPose;
    if (this.abilityT > 0) { this.abilityT -= dt; if (this.abilityT <= 0) this.ability = false; }

    // ---- eye height (crouch / ceiling clamp)
    let eye = d.eyeH * (this.crouch ? 0.62 : 1);
    if (this.pose === 'shell') eye = d.eyeH * 0.7;
    if (this.pose === 'submerge') eye = d.eyeH * 0.9;
    const up = phys.raycast(this.pos.x, this.pos.y + d.r, this.pos.z, 0, 1, 0, eye + 0.3, true);
    if (up) eye = Math.max(d.r * 1.2, Math.min(eye, d.r + up.dist - 0.2));
    this.eyeOffset += (eye - this.eyeOffset) * Math.min(1, dt * 10);
    if (!vr) {
      this.camera.position.set(0, this.eyeOffset, 0);
      this.camera.rotation.set(this.pitch, 0, 0, 'YXZ');
    }

    // ---- hand offsets (world-space offset from rig origin)
    const yawQ = new THREE.Quaternion().setFromAxisAngle(V().set(0, 1, 0), this.yaw);
    if (vr) this.vrHandOffsets();
    else this.pcHandOffsets(dt, t, yawQ);

    // ---- frozen poses
    const immobile = this.pose === 'shell';

    // ---- swinging on a branch (monkeys)
    if (this.swing) { this.updateSwing(dt); this.finishFrame(dt, t); return; }

    // ---- integrate gravity / water
    this.prevPos.copy(this.pos);
    const bodyY = this.pos.y + d.r;
    const wl = phys.waterLevel(this.pos.x, this.pos.z);
    this.inWater = wl !== null && bodyY < wl + 0.05;
    this.waterDepth = wl !== null ? wl - this.pos.y : 0;
    if (this.inWater) {
      const skill = d.swim;
      // buoyancy toward floating with eyes near the surface
      const targetY = wl - d.eyeH * (this.pose === 'submerge' ? 1.05 : 0.75);
      const float = skill > 1 ? 1 : 0.55 + skill * 0.4;
      this.vel.y += ((targetY - this.pos.y) * 9 * float - this.vel.y * 2.5) * dt;
      if (skill < 1) this.vel.y -= 1.5 * (1 - skill) * dt;
      this.vel.multiplyScalar(Math.exp(-1.6 * dt));
    } else {
      this.vel.y -= G * dt;
    }
    if (immobile) { this.vel.x *= 0.8; this.vel.z *= 0.8; }
    this.pos.addScaledVector(this.vel, dt);

    // ---- hands (the Gorilla Tag part)
    const corr = V(); let nCorr = 0;
    const hr = this.handRadius();
    let anyTouch = false;
    this.metrics.steepTouch = false;
    this.ladder = false;
    for (const h of this.hands) {
      if (immobile) { h.touching = false; h.world.copy(this.pos).add(h.offset); continue; }
      h.prevDesired.copy(h.desired);
      h.desired.copy(this.pos).add(h.offset);
      const c = this.handContact(h, hr, d);
      if (c) { corr.add(c); nCorr++; anyTouch = true; }
      // swimming strokes: moving a hand through water propels you the other way
      if (this.inWater && !h.touching) {
        const hw = phys.waterLevel(h.desired.x, h.desired.z);
        if (hw !== null && h.desired.y < hw) {
          const hv = V().subVectors(h.desired, h.prevDesired).sub(V().subVectors(this.pos, this.prevPos));
          if (hv.lengthSq() < 0.04) this.vel.addScaledVector(hv, -6 * d.swim * (vr ? 1 : 0.2));
        }
      }
    }
    if (nCorr > 0) {
      corr.multiplyScalar(1 / nCorr);
      if (!vr && this.climbing) {
        // PC climbing: never let the hands shove you away from the wall you are climbing
        const f = tmpV7.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        const dpf = corr.dot(f);
        if (dpf < 0) corr.addScaledVector(f, -dpf);
        if (this.climbDist > d.r + 0.15) corr.addScaledVector(f, Math.min(0.02, this.climbDist - d.r - 0.1));
      }
      if (corr.length() > 0.5) corr.setLength(0.5);
      this.pos.add(corr);
    }

    // ---- body + head collision
    this.collideBody(dt);

    // ---- velocity from displacement history (momentum)
    const disp = V().subVectors(this.pos, this.prevPos).divideScalar(dt);
    this.velHist.push(disp);
    if (this.velHist.length > 5) this.velHist.shift();
    const avg = V();
    this.velHist.forEach(v => avg.add(v));
    avg.multiplyScalar(1 / this.velHist.length);
    if (anyTouch) {
      this.vel.copy(avg);
    } else if (this.hadContact && !this.grounded) {
      // released while airborne: keep momentum, scaled by the animal's power (Gorilla Tag jump multiplier)
      const mult = 1 + 0.3 * d.jump;
      this.vel.copy(avg).multiplyScalar(mult);
      const maxJ = 6.5 * Math.max(0.8, d.jump) * (vr ? 1.1 : 1);
      if (this.vel.length() > maxJ) this.vel.setLength(maxJ);
      if (this.vel.y > 2) { this.stats.jumps++; this.metrics.jumpsRecent += 1; }
    }
    this.hadContact = anyTouch;

    // ---- ground friction
    if (this.grounded && !anyTouch) {
      let fr = { ice: 0.6, sand: 7, grass: 8, stone: 9, wood: 9, metal: 6 }[this.groundMat] ?? 8;
      if (this.pose === 'slide') fr = this.groundMat === 'ice' ? 0.15 : 0.9;
      const k = Math.exp(-fr * dt);
      this.vel.x *= k; this.vel.z *= k;
    }
    // PC: direct movement assist on very low animals that cannot reach well (keeps controls responsive)
    if (!vr) this.pcAssist(dt);
    // speed cap
    const maxSp = 22;
    if (this.vel.length() > maxSp) this.vel.setLength(maxSp);
    this.finishFrame(dt, t);
  }

  finishFrame(dt, t) {
    const sp = Math.hypot(this.vel.x, this.vel.z);
    this.metrics.speed = sp;
    this.metrics.jumpsRecent = Math.max(0, this.metrics.jumpsRecent - dt * 0.25);
    this.stats.maxSpeed = Math.max(this.stats.maxSpeed, sp);
    this.stats.distance += sp * dt;
    this.airTime = this.grounded || this.hadContact || this.inWater ? 0 : this.airTime + dt;
    // fell out of the world?
    if (this.pos.y < -40) this.teleport(this.ctx.world.spawn.clone().setY(1));
    // footsteps
    if (this.grounded && sp > 0.8 && t - this.lastStepT > Math.max(0.22, 0.6 - sp * 0.05) * Math.sqrt(this.size)) {
      this.lastStepT = t;
      this.ctx.audio && this.ctx.audio.footstep(this.groundMat, this.size);
    }
    this.updateVisuals(dt, t);
  }

  // Hand vs world contact. Returns correction vector for the rig or null
  handContact(h, hr, d) {
    const { phys } = this.ctx;
    const margin = 0.025;
    const p = tmpV1.copy(h.desired);
    const canClimb = (info) => info.collider && (info.collider.tag === 'ladder' || (info.collider.climb && d.climb > 0));
    if (h.touching) {
      // still pressing into the surface (or gripping it in VR)?
      const test = tmpV2.copy(h.desired);
      const info = phys.resolveSphere(test, hr + margin, tmpInfo);
      const pulledAway = !info.hit;
      const corrV = tmpV3.subVectors(h.world, h.desired);
      const tooFar = corrV.length() > 0.7 * Math.max(1, this.size);
      if ((!pulledAway || (h.grip && corrV.length() < 0.5 * Math.max(1, this.size))) && !tooFar) {
        if (h.stuck) return corrV.clone();
        // sliding contact (non climbable steep surface): only push out along the normal
        const real = tmpV2.copy(h.desired);
        const ri = phys.resolveSphere(real, hr, tmpInfo);
        h.world.copy(real);
        if (!ri.hit) return null;
        return V().subVectors(real, h.desired);
      }
      h.touching = false; h.stuck = false;
      h.world.copy(h.desired);
      return null;
    }
    // sweep from last hand position to desired to avoid tunneling through thin things
    const from = h.world, dist = from.distanceTo(p);
    const steps = Math.min(8, Math.max(1, Math.ceil(dist / (hr * 0.9))));
    for (let s = 1; s <= steps; s++) {
      const q = tmpV2.lerpVectors(from, p, s / steps);
      const info = phys.resolveSphere(q, hr, tmpInfo);
      if (info.hit) {
        h.touching = true;
        h.collider = info.collider;
        h.normal.set(info.nx, info.ny, info.nz);
        const steep = info.ny < 0.55 && !info.ground;
        // sticking (friction) is allowed on floors and on climbable surfaces for climbing animals
        h.stuck = !steep || canClimb(info);
        if (steep) this.metrics.steepTouch = true;
        if (info.collider && info.collider.tag === 'ladder') this.ladder = true;
        h.world.copy(q);
        this.onHandTouch(h, info);
        const c = V().subVectors(q, p);
        if (!h.stuck) { const n = h.normal; const dn = c.dot(n); return n.clone().multiplyScalar(Math.max(0, dn)); }
        return c;
      }
    }
    h.world.copy(p);
    return null;
  }
  onHandTouch(h, info) {
    const now = performance.now();
    if (now - (h.lastTap || 0) > 120) {
      h.lastTap = now;
      this.ctx.audio && this.ctx.audio.tap(info.mat || 'grass', this.size);
      if (this.vr && this.ctx.haptic) this.ctx.haptic(h.i, 0.35, 25);
    }
    // push dynamic props with hands
  }

  collideBody(dt) {
    const d = this.def;
    const { phys } = this.ctx;
    const head = this.headWorld(tmpV4);
    // body sphere center: below the head, but never lower than standing on the rig floor
    const bc = tmpV5.set(head.x, Math.max(this.pos.y + d.r, head.y - (d.eyeH - d.r)), head.z);
    if (!this.vr) bc.set(this.pos.x, this.pos.y + d.r, this.pos.z);
    const before = tmpV6.copy(bc);
    // push dynamic props (crates, balls...) with the body
    const pushInfo = {};
    if (phys.pushDynamics(bc, d.r, this.vel, d.push, pushInfo) && this.ctx.onPush) this.ctx.onPush(pushInfo.body);
    for (const h of this.hands) phys.pushDynamics(h.world, this.handRadius(), this.vel, d.push * 0.6, null);
    const info = phys.resolveSphere(bc, d.r, tmpInfo2);
    this.grounded = false;
    if (info.hit) {
      const delta = tmpV6.subVectors(bc, before);
      // step-up assist for small ledges when walking on PC
      this.pos.add(delta);
      const n = tmpV7.set(info.nx, info.ny, info.nz);
      const vn = this.vel.dot(n);
      if (vn < 0) {
        const bounce = info.collider && info.collider.bouncy ? info.collider.bouncy : 0.05;
        this.vel.addScaledVector(n, -(1 + bounce) * vn);
      }
      if (info.ny > 0.5) { this.grounded = true; this.groundMat = info.mat || 'grass'; this.groundNormal.copy(n); }
    }
    // VR head collider: keep the head out of walls
    if (this.vr) {
      const hb = tmpV6.copy(head);
      const hi = phys.resolveSphere(hb, 0.16 * this.size, tmpInfo2);
      if (hi.hit) this.pos.add(hb.sub(head));
    }
  }

  headWorld(out) {
    if (this.vr) { this.camera.updateMatrixWorld(); return this.camera.getWorldPosition(out); }
    return out.set(this.pos.x, this.pos.y + this.eyeOffset, this.pos.z);
  }

  // --------------------------------------------------------- PC procedural arms
  pcHandOffsets(dt, t, yawQ) {
    const d = this.def, input = this.ctx.input, phys = this.ctx.phys;
    const s = this.size;
    const reach = Math.max(0.35, d.eyeH * 0.55);
    let mx = 0, mz = 0;
    if (input.down('KeyW') || input.down('ArrowUp')) mz -= 1;
    if (input.down('KeyS') || input.down('ArrowDown')) mz += 1;
    if (input.down('KeyA') || input.down('ArrowLeft')) mx -= 1;
    if (input.down('KeyD') || input.down('ArrowRight')) mx += 1;
    const moving = (mx || mz) && this.pose !== 'shell' && this.pose !== 'oneLeg';
    const sprint = input.down('ShiftLeft') || input.down('ShiftRight');
    const dir = V().set(mx, 0, mz);
    if (moving) dir.normalize().applyQuaternion(yawQ);
    const fwd = V().set(0, 0, -1).applyQuaternion(yawQ);
    const right = V().set(1, 0, 0).applyQuaternion(yawQ);
    this.moveDir = moving ? dir.clone() : null;
    this.wantSprint = sprint;
    const hr = this.handRadius();
    const plantY = hr - 0.015; // slightly into the ground plane relative to the feet

    // climbing detection: climbable surface in front of the head while pressing forward
    this.climbing = false;
    if (moving && mz < 0 && !this.inWater) {
      const head = V().set(this.pos.x, this.pos.y + this.eyeOffset * 0.8, this.pos.z);
      const hit = phys.raycast(head.x, head.y, head.z, fwd.x, 0, fwd.z, d.r + 0.9 * Math.max(0.7, s), true);
      if (hit && hit.collider && Math.abs(hit.ny) < 0.6 && (hit.collider.tag === 'ladder' || (hit.collider.climb && d.climb > 0))) {
        this.climbing = true;
        this.climbDist = hit.dist;
        this.climbCollider = hit.collider;
      } else if (this.wasClimbing && t - (this.mantleT || 0) > 0.8) {
        // reached the top: mantle up and over
        this.mantleT = t;
        this.vel.y = Math.max(this.vel.y, 3.2 + Math.min(1.5, d.eyeH * 0.4));
        this.vel.x = fwd.x * 2.2; this.vel.z = fwd.z * 2.2;
      }
    }
    this.wasClimbing = this.climbing;

    // jump trigger
    if (input.hit('Space')) {
      if (d.swing && !this.grounded && !this.hadContact && this.tryGrabBranch()) return;
      if (this.grounded || this.hadContact || this.inWater || this.climbing) {
        if (this.inWater && !this.grounded) this.vel.y = Math.max(this.vel.y, 3 + d.swim);
        else this.jumpT = 0;
      }
    }

    const rate = (this.climbing ? 1.15 * Math.max(0.5, d.climb) : 1.55) * (sprint && !this.climbing ? 1.55 * (d.sprint || 1) : 1) * Math.sqrt(d.speed) / Math.sqrt(Math.max(0.5, s));
    if (moving || this.climbing) this.stroke += dt * rate;
    const L = (this.climbing ? 0.85 : 0.95 * (sprint ? 1.3 : 1)) * Math.max(0.55, Math.sqrt(s)) * Math.sqrt(d.speed);

    for (const h of this.hands) {
      const side = h.i === 0 ? -1 : 1;
      let local = V();
      const u = ((this.stroke + h.i * 0.5) % 1 + 1) % 1;
      if (this.jumpT >= 0) {
        // jump: plant both hands then shove them down hard
        const jt = this.jumpT / 0.13;
        const push = Math.min(1, jt) * (0.5 * Math.min(1.2, Math.max(0.7, s)) * Math.sqrt(Math.max(0.4, d.jump)));
        local.copy(right).multiplyScalar(side * d.r * 0.9).addScaledVector(fwd, d.r * 0.5);
        if (moving) local.addScaledVector(dir, -L * 0.6 * jt);
        local.y = plantY - push;
      } else if (this.climbing) {
        // hands on the wall: reach high, pull down
        const top = this.eyeOffset + 0.25 * s, bottom = this.eyeOffset - 0.65 * s;
        const cc = this.climbCollider;
        const thin = cc && cc.type === 'cyl' ? cc.r * 0.55 : 9;
        const into = this.climbDist + (cc && cc.type === 'cyl' ? 0.16 : 0.05);
        const contact = u < 0.55;
        const k = contact ? u / 0.55 : (u - 0.55) / 0.45;
        local.copy(right).multiplyScalar(side * Math.min(thin, Math.max(0.2, d.r * 0.7)));
        if (contact) { local.addScaledVector(fwd, into); local.y = top + (bottom - top) * k; }
        else { local.addScaledVector(fwd, into - 0.25); local.y = bottom + (top - bottom) * k; }
      } else if (moving && !this.inWater) {
        // knuckle-walk strokes: plant in front, drag back along the ground
        const contact = u < 0.5;
        const k = contact ? u / 0.5 : (u - 0.5) / 0.5;
        local.copy(right).multiplyScalar(side * Math.max(0.18, d.r * 0.8));
        if (contact) { local.addScaledVector(dir, L * (0.5 - k)); local.y = plantY; }
        else { local.addScaledVector(dir, L * (-0.5 + k)); local.y = plantY + 0.18 * s + Math.sin(k * Math.PI) * 0.25 * s; }
      } else if (this.inWater) {
        // breaststroke animation
        const k = (t * 1.5 + h.i * 0.5) % 1;
        local.copy(right).multiplyScalar(side * (0.3 + Math.sin(k * Math.PI) * 0.3) * s).addScaledVector(fwd, 0.4 * s);
        local.y = this.eyeOffset - 0.4 * s;
      } else {
        // idle: hands resting in view, just above the ground
        local.copy(right).multiplyScalar(side * Math.max(0.2, d.r * 0.8)).addScaledVector(fwd, Math.max(0.25, d.r * 0.8));
        local.y = Math.min(this.eyeOffset * 0.45, plantY + reach * 0.2) + Math.sin(t * 2 + h.i) * 0.01;
        if (this.pose === 'shell') local.y = 0.1;
      }
      h.offset.copy(local);
      h.grip = false;
    }
    if (this.jumpT >= 0) { this.jumpT += dt; if (this.jumpT > 0.16) this.jumpT = -1; }
    this.moving = moving;
  }

  // Small direct assist so PC movement is always controllable (air steering + swimming + tiny animals)
  pcAssist(dt) {
    const d = this.def;
    if (!this.moveDir) return;
    if (this.inWater) {
      const look = V().set(0, 0, -1).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
      const dir = this.moveDir.clone();
      if (this.ctx.input.down('KeyW')) dir.y = look.y * 0.8;
      const sp = 1.6 + 2.2 * d.swim;
      this.vel.x += (dir.x * sp - this.vel.x) * Math.min(1, dt * 2.5);
      this.vel.z += (dir.z * sp - this.vel.z) * Math.min(1, dt * 2.5);
      if (d.swim > 1) this.vel.y += (dir.y * sp - this.vel.y) * Math.min(1, dt * 2);
      return;
    }
    if (!this.grounded && !this.hadContact) {
      // gentle air control
      this.vel.x += this.moveDir.x * 3 * dt;
      this.vel.z += this.moveDir.z * 3 * dt;
    }
    if (this.pose === 'slide') this.vel.addScaledVector(this.moveDir, 2.0 * dt);
  }

  tryGrabBranch() {
    const { phys } = this.ctx;
    const head = this.headWorld(V());
    let best = null, bd = 1.6 * Math.max(1, this.size);
    const q = { x: 0, y: 0, z: 0 };
    for (const c of phys.colliders) {
      if (!c.branch || c.off) continue;
      const a = c.aabb;
      if (head.x < a[0] - 2 || head.x > a[3] + 2 || head.z < a[2] - 2 || head.z > a[5] + 2 || head.y < a[1] - 2.5 || head.y > a[4] + 1) continue;
      phys.closestPoint(c, head.x, head.y, head.z, q);
      const dd = Math.hypot(q.x - head.x, q.y - head.y, q.z - head.z);
      if (dd < bd && q.y > head.y - 0.6) { bd = dd; best = V().set(q.x, q.y, q.z); }
    }
    if (!best) return false;
    const center = V().set(this.pos.x, this.pos.y + this.def.r, this.pos.z);
    this.swing = { anchor: best, len: Math.max(0.9, center.distanceTo(best)) };
    this.ctx.audio && this.ctx.audio.animal(this.animal, 0.5);
    return true;
  }
  updateSwing(dt) {
    const d = this.def, input = this.ctx.input;
    const sw = this.swing;
    this.prevPos.copy(this.pos);
    this.vel.y -= G * dt;
    // pump with W
    if (this.moveDir) this.vel.addScaledVector(this.moveDir, 5 * dt);
    this.pos.addScaledVector(this.vel, dt);
    const center = V().set(this.pos.x, this.pos.y + d.r, this.pos.z);
    const toC = center.clone().sub(sw.anchor);
    const dist = toC.length();
    if (dist > sw.len) {
      toC.normalize();
      const fix = toC.clone().multiplyScalar(sw.len - dist);
      this.pos.add(fix);
      const vr = this.vel.dot(toC);
      if (vr > 0) this.vel.addScaledVector(toC, -vr);
    }
    this.hands.forEach(h => { h.world.copy(sw.anchor).add(V().set(h.i ? 0.15 : -0.15, 0, 0)); h.touching = false; });
    this.collideBody(dt);
    if (input.hit('Space') || input.hit('KeyE') || this.grounded) {
      this.vel.multiplyScalar(1.15);
      this.vel.y += 2.5;
      this.swing = null;
      this.stats.jumps++;
    }
  }

  // --------------------------------------------------------- VR
  vrHandOffsets() {
    const ctrls = this.ctx.controllers;
    this.rig.updateMatrixWorld(true);
    for (const h of this.hands) {
      const c = ctrls[h.i];
      if (!c || !c.grip) continue;
      const wp = c.grip.getWorldPosition(V());
      // push the hand a bit forward along the controller (like a fist)
      const q = c.grip.getWorldQuaternion(new THREE.Quaternion());
      wp.add(V().set(0, -0.02, -0.06).multiplyScalar(this.rig.scale.x).applyQuaternion(q));
      h.offset.subVectors(wp, this.pos);
      h.grip = !!c.gripPressed;
    }
  }

  // --------------------------------------------------------- visuals: hands, avatar body follow
  updateVisuals(dt, t) {
    const d = this.def;
    for (const h of this.hands) {
      const p = h.touching ? h.world : tmpV1.copy(this.pos).add(h.offset);
      h.mesh.position.copy(p);
      h.mesh.visible = !this.thirdPerson || true;
    }
    // avatar follow: body hangs under the head, lowered until feet touch the floor when possible
    const head = this.headWorld(tmpV4);
    const m = this.model.root;
    let feetY = head.y - this.eyeOffset;
    if (this.vr) feetY = head.y - d.eyeH;
    const hit = this.ctx.phys.raycast(head.x, head.y, head.z, 0, -1, 0, d.eyeH * 1.7, false);
    if (hit) {
      const gy = head.y - hit.dist;
      if (gy > feetY) feetY = gy;                                     // never clip into the floor
      else if (feetY - gy < d.eyeH * 0.6) feetY = gy;                 // airborne: lower body to touch floor
    }
    if (!this.bodyY) this.bodyY = feetY;
    this.bodyY += (feetY - this.bodyY) * Math.min(1, dt * 14);
    m.position.set(head.x, this.bodyY, head.z);
    if (this.pose === 'submerge') m.position.y -= d.eyeH * 0.5;
    const camYaw = this.vr ? new THREE.Euler().setFromQuaternion(this.camera.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y : this.yaw;
    let a = camYaw - m.rotation.y;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    m.rotation.y += a * Math.min(1, dt * 8);
    const poseFor = this.swing ? 'climb' : this.climbing ? 'climb' : this.pose === 'stand' && this.ability ? this.abilityPose || 'stand' : this.pose;
    this.model.animate(dt, { speed: this.metrics.speed, air: this.airTime > 0.15, pose: poseFor, t, swim: this.inWater });
    if (this.model.hat) { const p = this.model.hat.getObjectByName('prop'); if (p) p.rotation.y += dt * 15; }
    m.visible = this.thirdPerson;
    // third person camera (PC)
    if (!this.vr && this.thirdPerson) {
      const dist = 2.2 + d.eyeH * 1.1;
      const back = V().set(0, 0, 1).applyEuler(new THREE.Euler(this.pitch, 0, 0, 'YXZ')).multiplyScalar(dist);
      const worldBack = back.clone().applyAxisAngle(V().set(0, 1, 0), this.yaw);
      const hit2 = this.ctx.phys.raycast(head.x, head.y, head.z, worldBack.x / dist, worldBack.y / dist, worldBack.z / dist, dist, false);
      const k = hit2 ? Math.max(0.3, hit2.dist - 0.3) / dist : 1;
      this.camera.position.set(back.x * k, this.eyeOffset + back.y * k + 0.3, back.z * k);
    }
  }

  // network snapshot
  snapshot() {
    const head = this.headWorld(V());
    return {
      p: [r2(this.pos.x), r2(this.pos.y), r2(this.pos.z)],
      h: [r2(head.x), r2(head.y), r2(head.z)],
      y: r2(this.model.root.rotation.y),
      l: [r2(this.hands[0].mesh.position.x), r2(this.hands[0].mesh.position.y), r2(this.hands[0].mesh.position.z)],
      r: [r2(this.hands[1].mesh.position.x), r2(this.hands[1].mesh.position.y), r2(this.hands[1].mesh.position.z)],
      a: this.animal,
      po: this.swing || this.climbing ? 'climb' : this.ability ? (this.abilityPose || 'stand') : this.pose,
      sp: r2(this.metrics.speed),
      ai: this.airTime > 0.15 ? 1 : 0,
      w: this.inWater ? 1 : 0,
      bY: r2(this.bodyY || 0),
    };
  }
}
const r2 = v => Math.round(v * 100) / 100;
const tmpV1 = V(), tmpV2 = V(), tmpV3 = V(), tmpV4 = V(), tmpV5 = V(), tmpV6 = V(), tmpV7 = V();
