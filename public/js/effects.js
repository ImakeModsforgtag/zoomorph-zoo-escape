// Particles, beams, speech bubbles, highlight markers
import * as THREE from 'three';

export class Effects {
  constructor(scene) {
    this.scene = scene;
    const N = 1500;
    this.N = N;
    this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 3); this.size = new Float32Array(N);
    this.vel = new Float32Array(N * 3); this.life = new Float32Array(N); this.maxLife = new Float32Array(N); this.grav = new Float32Array(N);
    this.head = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      uniforms: { scale: { value: 600 } },
      vertexShader: `attribute float size; varying vec3 vC; uniform float scale; void main(){ vC = color; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = size*scale/max(0.1,-mv.z); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vC; void main(){ vec2 c = gl_PointCoord-0.5; float d = length(c); if(d>0.5) discard; gl_FragColor = vec4(vC, (1.0-d*2.0)); }`,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    for (let i = 0; i < N; i++) this.pos[i * 3 + 1] = -9999;
    this.beams = [];
    this.bubbles = [];
    this.tmpC = new THREE.Color();
    // highlight ring for gun targets
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 32), new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.9, depthTest: false }));
    this.ring.rotation.x = Math.PI / 2; this.ring.visible = false; this.ring.renderOrder = 10;
    scene.add(this.ring);
  }
  emit(p, n, opts = {}) {
    const c = this.tmpC;
    for (let k = 0; k < n; k++) {
      const i = this.head; this.head = (this.head + 1) % this.N;
      const sp = opts.speed ?? 3;
      const dx = Math.random() - 0.5, dy = Math.random() - 0.5 + (opts.up ?? 0.3), dz = Math.random() - 0.5;
      this.pos[i * 3] = p.x + (Math.random() - 0.5) * (opts.spread ?? 0.2);
      this.pos[i * 3 + 1] = p.y + (Math.random() - 0.5) * (opts.spread ?? 0.2);
      this.pos[i * 3 + 2] = p.z + (Math.random() - 0.5) * (opts.spread ?? 0.2);
      this.vel[i * 3] = dx * sp + (opts.vx || 0); this.vel[i * 3 + 1] = dy * sp + (opts.vy || 0); this.vel[i * 3 + 2] = dz * sp + (opts.vz || 0);
      const cols = opts.colors || ['#ffffff'];
      c.set(cols[Math.floor(Math.random() * cols.length)]);
      this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b;
      this.size[i] = (opts.size ?? 0.15) * (0.6 + Math.random() * 0.8);
      this.life[i] = this.maxLife[i] = (opts.life ?? 1) * (0.6 + Math.random() * 0.6);
      this.grav[i] = opts.gravity ?? 4;
    }
  }
  transformBurst(p, color) {
    this.emit(p, 120, { colors: [color, '#ffffff', '#00e5ff', '#ff4081', '#ffea00'], speed: 6, size: 0.22, life: 1.2, gravity: -0.5, spread: 1, up: 0 });
    this.emit(p, 40, { colors: ['#ffffff'], speed: 1.5, size: 0.6, life: 0.6, gravity: -2, spread: 1.5 });
  }
  confetti(p) { this.emit(p, 200, { colors: ['#ff1744', '#ffea00', '#00e676', '#2979ff', '#d500f9'], speed: 7, size: 0.15, life: 2.5, gravity: 5, up: 0.8, spread: 1 }); }
  splash(p) { this.emit(p, 30, { colors: ['#b3e5fc', '#ffffff'], speed: 3, size: 0.12, life: 0.8, gravity: 9, up: 1 }); }
  dust(p) { this.emit(p, 6, { colors: ['#bcaaa4', '#d7ccc8'], speed: 0.8, size: 0.25, life: 0.6, gravity: -0.3, up: 0.6 }); }
  sparkle(p) { this.emit(p, 3, { colors: ['#fff59d', '#ffd54f'], speed: 0.6, size: 0.12, life: 0.7, gravity: -0.5 }); }

  beam(from, to, color = 0x00e5ff) {
    const len = from.distanceTo(to);
    const g = new THREE.CylinderGeometry(0.05, 0.05, len, 8, 1, true);
    g.rotateX(Math.PI / 2); g.translate(0, 0, len / 2);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(from); m.lookAt(to);
    const g2 = new THREE.CylinderGeometry(0.16, 0.16, len, 8, 1, true); g2.rotateX(Math.PI / 2); g2.translate(0, 0, len / 2);
    const outer = new THREE.Mesh(g2, new THREE.MeshBasicMaterial({ color: 0xff40ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.add(outer);
    this.scene.add(m);
    this.beams.push({ m, t: 0.35 });
    // sparkles along the beam
    const dir = to.clone().sub(from).normalize();
    for (let i = 0; i < 20; i++) this.emit(from.clone().addScaledVector(dir, Math.random() * len), 1, { colors: ['#00e5ff', '#ff40ff', '#ffffff'], speed: 1, size: 0.12, life: 0.5, gravity: 0 });
    this.emit(to, 30, { colors: ['#00e5ff', '#ff40ff', '#ffffff'], speed: 4, size: 0.18, life: 0.6, gravity: 2 });
  }

  // floating speech bubble above an object
  bubble(obj, text, dur = 3, color = '#ffffff', yOff = 2.3) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    g.font = 'bold 34px "Trebuchet MS", sans-serif';
    const w = Math.min(500, g.measureText(text).width + 40);
    g.fillStyle = color; g.strokeStyle = '#222'; g.lineWidth = 5;
    const x = (512 - w) / 2;
    g.beginPath(); g.roundRect ? g.roundRect(x, 10, w, 80, 24) : g.rect(x, 10, w, 80); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(246, 88); g.lineTo(256, 118); g.lineTo(270, 88); g.fill();
    g.fillStyle = '#222'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 256, 52, 480);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    s.scale.set(4, 1, 1); s.position.y = yOff; s.renderOrder = 20;
    obj.add(s);
    // remove older bubbles on same object
    this.bubbles = this.bubbles.filter(b => { if (b.obj === obj) { obj.remove(b.s); b.s.material.map.dispose(); return false; } return true; });
    this.bubbles.push({ obj, s, t: dur });
  }

  highlight(pos, r) {
    if (!pos) { this.ring.visible = false; return; }
    this.ring.visible = true;
    this.ring.position.copy(pos);
    this.ring.scale.setScalar(r);
  }

  update(dt, t) {
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -9999; continue; }
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const k = this.life[i] / this.maxLife[i];
      this.size[i] *= 0.995;
      if (k < 0.3) { this.col[i * 3] *= 0.95; this.col[i * 3 + 1] *= 0.95; this.col[i * 3 + 2] *= 0.95; }
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.attributes.size.needsUpdate = true;
    this.beams = this.beams.filter(b => {
      b.t -= dt;
      b.m.material.opacity = Math.max(0, b.t / 0.35);
      b.m.children[0].material.opacity = Math.max(0, b.t / 0.35) * 0.35;
      b.m.scale.x = b.m.scale.y = 1 + (0.35 - b.t) * 3;
      if (b.t <= 0) { this.scene.remove(b.m); b.m.geometry.dispose(); b.m.children[0].geometry.dispose(); return false; }
      return true;
    });
    this.bubbles = this.bubbles.filter(b => {
      b.t -= dt;
      if (b.t <= 0) { b.obj.remove(b.s); b.s.material.map.dispose(); return false; }
      return true;
    });
    if (this.ring.visible) { this.ring.rotation.z = t * 3; this.ring.material.opacity = 0.6 + Math.sin(t * 10) * 0.3; }
  }
}
