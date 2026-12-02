// The zoo: terrain, paths, habitats, buildings, tunnels, props, water, vegetation, sky, weather.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Tex, signTexture } from './textures.js';
import { M } from './animals.js';

// ------------------------------------------------------------------ static batching (draw-call reduction)
class Batcher {
  constructor() { this.groups = new Map(); }
  add(geo, mat, matrix) {
    let g = this.groups.get(mat);
    if (!g) this.groups.set(mat, g = []);
    const gg = geo.index ? geo.toNonIndexed() : geo.clone();
    gg.applyMatrix4(matrix);
    for (const k of Object.keys(gg.attributes)) if (!['position', 'normal', 'uv'].includes(k)) gg.deleteAttribute(k);
    if (!gg.attributes.uv) gg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(gg.attributes.position.count * 2), 2));
    g.push(gg);
  }
  flush(scene, castShadow = true) {
    for (const [mat, list] of this.groups) {
      const merged = mergeGeometries(list, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = castShadow && !mat.transparent;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      scene.add(m);
    }
    this.groups.clear();
  }
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
function mat4(x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  _e.set(rx, ry, rz); _q.setFromEuler(_e); _v.set(x, y, z); _s.set(sx, sy, sz);
  return _m.compose(_v, _q, _s);
}
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  cylT: new THREE.CylinderGeometry(0.75, 1, 1, 8),
  cone: new THREE.ConeGeometry(1, 1, 8),
  ico: new THREE.IcosahedronGeometry(1, 1),
  dode: new THREE.DodecahedronGeometry(1, 0),
  sph: new THREE.SphereGeometry(1, 12, 8),
  roof: new THREE.ConeGeometry(1, 1, 4),
};
// box with UVs scaled to world size so textures tile nicely
function texBox(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    const sx = nx > 0.5 ? d : w, sy = ny > 0.5 ? d : h;
    uv.setXY(i, uv.getX(i) * sx / 2, uv.getY(i) * sy / 2);
  }
  return g;
}

// ------------------------------------------------------------------ world
export function buildWorld(scene, phys, quality = 'medium') {
  const W = {
    habitats: [], interact: [], goldens: [], waters: [], nodes: [], npcSpots: {}, gunTargets: [], dyn: [],
    lamps: [], animated: [], doorColliders: [], fish: null,
    stand: new THREE.Vector3(6, 0, 12), spawn: new THREE.Vector3(4, 0, 18),
    vet: new THREE.Vector3(35, 0, 80), vetCage: new THREE.Vector3(38, 0, 84),
    escapeZ: 101,
  };
  const batch = new Batcher();
  const q = quality === 'low' ? 0.45 : quality === 'high' ? 1.3 : 0.85;
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const rr = (a, b) => a + rnd() * (b - a);

  // ---------- materials ----------
  const mat = {
    wood: M('#ffffff', { map: Tex.wood() }),
    woodDark: M('#6d4c41'),
    brick: M('#ffffff', { map: Tex.brick() }),
    concrete: M('#ffffff', { map: Tex.concrete() }),
    stone: M('#9e9e9e', { flat: true }),
    rock: M('#a1887f', { flat: true, rough: 0.95 }),
    rockGrey: M('#8a8f94', { flat: true, rough: 0.95 }),
    bark: M('#6b4a2f', { rough: 1 }),
    leaf: M('#4caf50', { flat: true, rough: 0.9 }),
    leaf2: M('#2e7d32', { flat: true, rough: 0.9 }),
    leaf3: M('#8bc34a', { flat: true, rough: 0.9 }),
    acacia: M('#7cb342', { flat: true }),
    bamboo: M('#9ccc65', { rough: 0.6 }),
    metal: M('#b0bec5', { metal: 0.7, rough: 0.35 }),
    red: M('#e53935'), yellow: M('#fdd835'), white: M('#fafafa'), blue: M('#1e88e5'), green: M('#43a047'), orange: M('#fb8c00'), purple: M('#8e24aa'), pink: M('#ec407a'),
    roofRed: M('#c62828', { flat: true }), roofBlue: M('#1565c0', { flat: true }), roofGreen: M('#2e7d32', { flat: true }), roofPurple: M('#6a1b9a', { flat: true }), roofOrange: M('#ef6c00', { flat: true }),
    tile: M('#ffffff', { map: Tex.tile() }),
    ice: M('#ffffff', { map: Tex.ice(), rough: 0.2 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fe3ff, transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.2, depthWrite: false }),
    dirt: M('#8d6e63'),
    lampOff: new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd27a, emissiveIntensity: 0.2 }),
  };
  W.mats = mat;

  // ---------- sky dome (gradient + sun + stars) ----------
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x3d8fe0) }, bottom: { value: new THREE.Color(0xcfe8ff) }, sunDir: { value: new THREE.Vector3(0.3, 0.8, 0.2) }, night: { value: 0 }, time: { value: 0 } },
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w*0.9999; }`,
    fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; uniform float night; uniform float time; varying vec3 vP;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164)))*43758.5453); }
      void main(){ float y = clamp(vP.y*0.5+0.5,0.0,1.0); vec3 c = mix(bottom, top, pow(y,0.8));
        float s = max(dot(vP, normalize(sunDir)),0.0); c += vec3(1.0,0.9,0.6)*pow(s,400.0)*2.0*(1.0-night) + vec3(1.0,0.7,0.4)*pow(s,8.0)*0.25*(1.0-night);
        vec3 moonD = -normalize(sunDir); float m = max(dot(vP, moonD),0.0); c += vec3(0.9,0.95,1.0)*smoothstep(0.9993,0.9996,m)*night;
        vec3 q = floor(vP*220.0); float st = step(0.997, h(q)) * night * smoothstep(0.0,0.3,vP.y) * (0.6+0.4*sin(time*3.0+h(q)*40.0));
        c += vec3(st);
        gl_FragColor = vec4(c,1.0); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(450, 24, 16), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);
  W.sky = sky;

  // ---------- terrain ----------
  // ground holes for tunnel hatches and pools (must be aligned to the 2m grid)
  const hatches = [
    { x0: -92, z0: -92, x1: -88, z1: -88, name: 'Food Storage Hatch' },
    { x0: 34, z0: 90, x1: 38, z1: 94, name: 'Vet Hatch' },
    { x0: 12, z0: 8, x1: 16, z1: 12, name: 'Hot Dog Stand Hatch' },
    { x0: 58, z0: 104, x1: 62, z1: 108, name: 'Secret Exit Hatch' },
  ];
  hatches.forEach(h => phys.addHole(h.x0, h.z0, h.x1, h.z1));
  const pools = [
    { x0: -46, z0: -92, x1: -26, z1: -74, level: -0.35, floor: -2.2, ice: true, name: 'penguin' },
    { x0: 70, z0: 58, x1: 86, z1: 70, level: -0.3, floor: -1.6, name: 'croc' },
  ];
  pools.forEach(p => phys.addWaterZone(p.x0, p.z0, p.x1, p.z1, p.level, p.floor));
  const ponds = [
    { x: 4, z: -84, r: 13, depth: 2.2, water: -0.45, name: 'elephant' },
    { x: 30, z: 36, r: 11, depth: 0.9, water: -0.25, name: 'flamingo' },
      ];
  ponds.forEach(p => phys.addPond(p.x, p.z, p.r, p.depth, p.water));

  const SIZE = 240, SEG = 120;
  const gGeo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  gGeo.rotateX(-Math.PI / 2);
  const pos = gGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cGrass = new THREE.Color(0x6fbf4a), cSav = new THREE.Color(0xd6c068), cMud = new THREE.Color(0x8d6e63), cSnow = new THREE.Color(0xeaf6ff);
  const inRect = (x, z, r) => x > r[0] && x < r[2] && z > r[1] && z < r[3];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    let y = 0;
    for (const p of ponds) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.r) { const t = 1 - d / p.r; y = Math.min(y, -p.depth * Math.min(1, t * t * (3 - 2 * t) * 1.6)); } }
    // rolling hills outside the walls
    if (Math.abs(x) > 112 || z < -112 || z > 112) y += Math.sin(x * 0.08) * Math.cos(z * 0.07) * 2 + 2;
    pos.setY(i, y);
    let c = cGrass.clone();
    if (inRect(x, z, [58, -58, 102, 38]) || inRect(x, z, [-97, 53, -58, 87]) || inRect(x, z, [33, -102, 77, -63])) c.lerp(cSav, 0.75);
    if (y < -0.1) c.lerp(cMud, Math.min(1, -y));
    if (inRect(x, z, [-52, -97, -18, -63])) c.lerp(cSnow, 0.85);
    const n = (Math.sin(x * 0.37) * Math.cos(z * 0.29) + Math.sin(x * 0.11 + z * 0.13)) * 0.04;
    colors[i * 3] = c.r + n; colors[i * 3 + 1] = c.g + n; colors[i * 3 + 2] = c.b + n;
  }
  gGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  // remove triangles in holes / pools
  const idx = gGeo.index.array, keep = [];
  const holeRects = hatches.map(h => [h.x0, h.z0, h.x1, h.z1]).concat(pools.map(p => [p.x0, p.z0, p.x1, p.z1]));
  for (let i = 0; i < idx.length; i += 3) {
    const cx = (pos.getX(idx[i]) + pos.getX(idx[i + 1]) + pos.getX(idx[i + 2])) / 3;
    const cz = (pos.getZ(idx[i]) + pos.getZ(idx[i + 1]) + pos.getZ(idx[i + 2])) / 3;
    if (holeRects.some(r => inRect(cx, cz, r))) continue;
    keep.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  gGeo.setIndex(keep);
  gGeo.computeVertexNormals();
  const groundMat = new THREE.MeshStandardMaterial({ map: Tex.grass(60), vertexColors: true, roughness: 0.95 });
  const ground = new THREE.Mesh(gGeo, groundMat);
  ground.receiveShadow = true;
  scene.add(ground);
  W.ground = ground;

  // far scenery ring (hills + trees) outside the walls
  for (let i = 0; i < 70 * q; i++) {
    const a = rnd() * Math.PI * 2, d = rr(125, 190);
    const x = Math.cos(a) * d, z = Math.sin(a) * d, s = rr(4, 9);
    batch.add(GEO.ico, [mat.leaf, mat.leaf2, mat.leaf3][i % 3], mat4(x, s * 1.2 + 2, z, s, s * 1.3, s));
    batch.add(GEO.cyl, mat.bark, mat4(x, 2, z, 0.6, 4, 0.6));
  }

  // ---------- paths ----------
  const pathMat = new THREE.MeshStandardMaterial({ map: Tex.path(), roughness: 0.9 });
  function path(x0, z0, x1, z1) {
    const w = x1 - x0, d = z1 - z0;
    const g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 4, uv.getY(i) * d / 4);
    batch.add(g, pathMat, mat4((x0 + x1) / 2, 0.03, (z0 + z1) / 2, 1, 1, 1));
  }
  path(-58, -64, 58, -56); path(-58, 56, 58, 64); path(-58, -64, -50, 64); path(50, -64, 58, 64); // ring
  path(-4, -56, 4, 100); path(-50, -4, 50, 4); // cross
  path(-16, -16, 16, 16); // plaza
  path(-58, 88, 58, 96); path(-4, 96, 4, 112); // entrance road

  // ---------- helpers ----------
  const solid = (x, y, z, w, h, d, m, ry = 0, opts = {}) => {
    if (!opts.noRender) {
      const g = opts.texBox ? texBox(w, h, d) : GEO.box;
      batch.add(g, m, opts.texBox ? mat4(x, y, z, 1, 1, 1, 0, ry) : mat4(x, y, z, w, h, d, 0, ry));
    }
    if (!opts.noCollide) return phys.addBox(x, y, z, w / 2, h / 2, d / 2, ry, opts);
    return null;
  };
  const rock = (x, z, s, m = mat.rock, collide = true, y = null) => {
    const sy = s * rr(0.6, 1.0);
    batch.add(GEO.dode, m, mat4(x, y ?? sy * 0.5, z, s, sy, s * rr(0.8, 1.2), rr(0, 3), rr(0, 3), 0));
    if (collide) phys.addSphere(x, (y ?? sy * 0.5) - sy * 0.15, z, Math.min(s, sy) * 0.95, { mat: 'stone', climb: true });
  };
  function tree(x, z, h = 6, kind = 'round', branches = false) {
    const tr = h * 0.06 + 0.12;
    batch.add(GEO.cylT, mat.bark, mat4(x, h * 0.35, z, tr, h * 0.7, tr));
    phys.addCyl(x, z, tr, 0, h * 0.72, { mat: 'bark', climb: true, tag: 'tree' });
    if (kind === 'acacia') {
      batch.add(GEO.sph, mat.acacia, mat4(x, h * 0.85, z, h * 0.55, h * 0.12, h * 0.55));
      phys.addCyl(x, z, h * 0.5, h * 0.78, h * 0.92, { mat: 'leaf', climb: true, tag: 'leaves' });
    } else if (kind === 'pine') {
      for (let i = 0; i < 3; i++) batch.add(GEO.cone, mat.leaf2, mat4(x, h * (0.5 + i * 0.2), z, h * (0.35 - i * 0.08), h * 0.4, h * (0.35 - i * 0.08)));
    } else {
      const lm = [mat.leaf, mat.leaf2, mat.leaf3][Math.floor(rnd() * 3)];
      batch.add(GEO.ico, lm, mat4(x, h * 0.85, z, h * 0.32, h * 0.28, h * 0.32, rnd(), rnd(), 0));
      for (let i = 0; i < 3; i++) { const a = rnd() * 6.28; batch.add(GEO.ico, lm, mat4(x + Math.cos(a) * h * 0.22, h * rr(0.68, 0.95), z + Math.sin(a) * h * 0.22, h * 0.2, h * 0.18, h * 0.2, rnd(), rnd(), 0)); }
    }
    if (branches) {
      for (let i = 0; i < 2; i++) {
        const a = rnd() * 6.28, by = h * rr(0.42, 0.62), L = rr(1.6, 2.6);
        const ex = x + Math.cos(a) * L, ez = z + Math.sin(a) * L;
        const g = new THREE.CylinderGeometry(0.08, 0.11, L, 6);
        g.translate(0, L / 2, 0);
        batch.add(g, mat.bark, mat4(x, by, z, 1, 1, 1, Math.PI / 2, -a + Math.PI / 2, 0));
        phys.addBar(x, by, z, ex, by, ez, 0.11, { mat: 'bark', tag: 'branch' });
      }
    }
    W.trees = W.trees || [];
    W.trees.push({ x, z, h, kind });
  }
  function fenceRect(x0, z0, x1, z1, gapSide, h = 1.15, m = mat.wood) {
    const sides = [['n', x0, z0, x1, z0], ['s', x0, z1, x1, z1], ['w', x0, z0, x0, z1], ['e', x1, z0, x1, z1]];
    for (const [side, ax, az, bx, bz] of sides) {
      const segs = [];
      if (side === gapSide) {
        const mx = (ax + bx) / 2, mz = (az + bz) / 2;
        if (ax === bx) { segs.push([ax, az, ax, mz - 2.5]); segs.push([ax, mz + 2.5, ax, bz]); }
        else { segs.push([ax, az, mx - 2.5, az]); segs.push([mx + 2.5, az, bx, az]); }
      } else segs.push([ax, az, bx, bz]);
      for (const [sx, sz, ex, ez] of segs) {
        const L = Math.hypot(ex - sx, ez - sz), ry = Math.atan2(-(ez - sz), ex - sx);
        const cx = (sx + ex) / 2, cz = (sz + ez) / 2;
        for (const yy of [h * 0.45, h * 0.9]) batch.add(GEO.box, m, mat4(cx, yy, cz, L, 0.1, 0.06, 0, ry));
        const n = Math.ceil(L / 2.5);
        for (let i = 0; i <= n; i++) batch.add(GEO.box, mat.woodDark, mat4(sx + (ex - sx) * i / n, h / 2, sz + (ez - sz) * i / n, 0.14, h + 0.15, 0.14));
        phys.addBox(cx, h / 2, cz, L / 2, h / 2, 0.08, ry, { mat: 'wood', climb: true, tag: 'fence' });
      }
    }
  }
  function sign(text, x, y, z, ry = 0, opts = {}) {
    const t = signTexture(text, opts);
    const w = opts.width || 3, hh = w * (opts.h || 128) / (opts.w || 512);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
    m.position.set(x, y, z); m.rotation.y = ry;
    scene.add(m);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), mat.woodDark);
    back.position.set(x, y, z); back.rotation.y = ry + Math.PI; back.translateZ(0.01);
    scene.add(back);
    if (opts.post) { batch.add(GEO.cyl, mat.woodDark, mat4(x, (y - hh / 2) / 2, z, 0.07, y - hh / 2, 0.07)); }
    return m;
  }
  // building with door gap. door: 'n'|'s'|'e'|'w'
  function building(x0, z0, x1, z1, h, door, wallMat, roofMat, name, opts = {}) {
    const t = 0.4, dw = opts.doorW || 4;
    const walls = [['n', x0, z0, x1, z0], ['s', x0, z1, x1, z1], ['w', x0, z0, x0, z1], ['e', x1, z0, x1, z1]];
    for (const [side, ax, az, bx, bz] of walls) {
      const horiz = az === bz;
      const segs = [];
      if (side === door) {
        const m = horiz ? (ax + bx) / 2 : (az + bz) / 2;
        if (horiz) { segs.push([ax, m - dw / 2]); segs.push([m + dw / 2, bx]); }
        else { segs.push([az, m - dw / 2]); segs.push([m + dw / 2, bz]); }
        // lintel above door
        if (horiz) solid(m, h - 0.6, az, dw, 1.2, t, wallMat, 0, { texBox: true, mat: 'brick' });
        else solid(ax, h - 0.6, m, t, 1.2, dw, wallMat, 0, { texBox: true, mat: 'brick' });
      } else segs.push(horiz ? [ax, bx] : [az, bz]);
      for (const [a, b] of segs) {
        if (b - a < 0.05) continue;
        if (horiz) solid((a + b) / 2, h / 2, az, b - a + t, h, t, wallMat, 0, { texBox: true, mat: 'brick', climb: opts.climb ?? false });
        else solid(ax, h / 2, (a + b) / 2, t, h, b - a + t, wallMat, 0, { texBox: true, mat: 'brick', climb: opts.climb ?? false });
      }
    }
    // floor tiles + roof
    if (opts.floor !== false) batch.add(GEO.box, opts.floorMat || mat.tile, mat4((x0 + x1) / 2, 0.04, (z0 + z1) / 2, x1 - x0, 0.06, z1 - z0));
    const w = x1 - x0, d = z1 - z0;
    solid((x0 + x1) / 2, h + 0.15, (z0 + z1) / 2, w + 0.8, 0.3, d + 0.8, mat.concrete, 0, { mat: 'stone' });
    batch.add(GEO.roof, roofMat, mat4((x0 + x1) / 2, h + 0.3 + opts.roofH / 2 || h + 1.5, (z0 + z1) / 2, w * 0.74, opts.roofH || 3, d * 0.74, 0, Math.PI / 4));
    phys.addBox((x0 + x1) / 2, h + 1.2, (z0 + z1) / 2, w * 0.35, 0.9, d * 0.35, 0, { mat: 'stone', climb: true, tag: 'roof' });
    if (name) {
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      const pos = { n: [mx, z0 - 0.25, Math.PI], s: [mx, z1 + 0.25, 0], w: [x0 - 0.25, mz, -Math.PI / 2], e: [x1 + 0.25, mz, Math.PI / 2] }[door];
      if (door === 'n' || door === 's') sign(name, pos[0], h - 0.1 + 0.9, pos[1], pos[2], { width: Math.min(8, w * 0.8), bg: opts.signBg || '#1565c0', size: 70 });
      else sign(name, pos[1] === mz ? pos[0] : pos[0], h + 0.8, pos[1], pos[2], { width: Math.min(8, d * 0.8), bg: opts.signBg || '#1565c0', size: 70 });
    }
  }
  function lamp(x, z) {
    batch.add(GEO.cyl, mat.woodDark, mat4(x, 2, z, 0.08, 4, 0.08));
    const bulb = new THREE.Mesh(GEO.sph, mat.lampOff);
    bulb.position.set(x, 4.1, z); bulb.scale.setScalar(0.28);
    scene.add(bulb);
    W.lamps.push(bulb);
    phys.addCyl(x, z, 0.1, 0, 4, { mat: 'metal', climb: true });
  }
  function bench(x, z, ry) {
    solid(x, 0.45, z, 1.8, 0.1, 0.5, mat.wood, ry, { mat: 'wood' });
    batch.add(GEO.box, mat.wood, mat4(x - Math.sin(ry) * 0.25, 0.75, z - Math.cos(ry) * 0.25, 1.8, 0.5, 0.08, -0.2, ry));
    for (const s of [-0.75, 0.75]) batch.add(GEO.box, mat.metal, mat4(x + Math.cos(ry) * s, 0.22, z - Math.sin(ry) * s, 0.08, 0.45, 0.45, 0, ry));
  }
  function bush(x, z, s = 1) {
    const lm = [mat.leaf, mat.leaf2, mat.leaf3][Math.floor(rnd() * 3)];
    batch.add(GEO.ico, lm, mat4(x, s * 0.5, z, s, s * 0.7, s));
    batch.add(GEO.ico, lm, mat4(x + s * 0.5, s * 0.4, z + s * 0.3, s * 0.7, s * 0.5, s * 0.7));
  }
  function habitat(key, x0, z0, x1, z1, gap, label, signSide) {
    W.habitats.push({ key, x0, z0, x1, z1 });
    fenceRect(x0, z0, x1, z1, gap);
    const pos = { n: [(x0 + x1) / 2, z0 - 1, Math.PI], s: [(x0 + x1) / 2, z1 + 1, 0], e: [x1 + 1, (z0 + z1) / 2, Math.PI / 2], w: [x0 - 1, (z0 + z1) / 2, -Math.PI / 2] }[signSide || gap];
    sign(label, pos[0] + ((signSide || gap) === 'n' || (signSide || gap) === 's' ? 4.5 : 0), 2.2, pos[1] + ((signSide || gap) === 'e' || (signSide || gap) === 'w' ? 4.5 : 0), pos[2], { width: 3.2, bg: '#33691e', size: 56, post: true });
    // entrance node for the owner AI
    const n = { n: [(x0 + x1) / 2, z0 - 3], s: [(x0 + x1) / 2, z1 + 3], e: [x1 + 3, (z0 + z1) / 2], w: [x0 - 3, (z0 + z1) / 2] }[gap];
    const inside = { n: [(x0 + x1) / 2, z0 + 4], s: [(x0 + x1) / 2, z1 - 4], e: [x1 - 4, (z0 + z1) / 2], w: [x0 + 4, (z0 + z1) / 2] }[gap];
    W.nodes.push({ x: n[0], z: n[1], tag: 'gate:' + key }, { x: inside[0], z: inside[1], tag: 'in:' + key }, { x: (x0 + x1) / 2, z: (z0 + z1) / 2, tag: 'center:' + key });
  }

  // ---------- perimeter walls + entrance ----------
  const WALL_H = 6;
  const peri = (x, z, w, d) => solid(x, WALL_H / 2, z, w, WALL_H, d, mat.brick, 0, { texBox: true, mat: 'brick', climb: false });
  peri(0, -110, 222, 1); peri(-110, -5, 1, 210); peri(110, -5, 1, 210);
  peri(-57.5, 100, 105, 1); peri(57.5, 100, 105, 1);
  for (let x = -108; x <= 108; x += 6) for (const z of [-110]) batch.add(GEO.cone, mat.metal, mat4(x, WALL_H + 0.3, z, 0.15, 0.6, 0.15));
  // escape area fence beyond gate (keeps players on the map)
  peri(0, 114, 222, 1); peri(-110, 107, 1, 14); peri(110, 107, 1, 14);
  // entrance arch
  for (const s of [-1, 1]) {
    solid(s * 6, 4, 100, 2, 8, 2, mat.brick, 0, { texBox: true, mat: 'brick', climb: false });
    batch.add(GEO.cone, mat.roofGreen, mat4(s * 6, 9, 100, 1.6, 2, 1.6, 0, Math.PI / 4));
  }
  batch.add(GEO.box, mat.woodDark, mat4(0, 8.2, 100, 14, 0.6, 1.2));
  sign('🐾 ZOOMORPH ZOO 🐾', 0, 9.3, 100.7, 0, { width: 10, bg: '#ff6f00', size: 62, border: '#fff' });
  sign('EXIT  ➜  FREEDOM', 0, 9.3, 99.3, Math.PI, { width: 8, bg: '#c62828', size: 62 });
  const gate = phys.addBox(0, 2, 100, 5, 2, 0.15, 0, { mat: 'metal', climb: false, tag: 'gate' });
  gate.off = true;
  const gateMesh = new THREE.Mesh(GEO.box, M('#455a64', { metal: 0.8, rough: 0.3 }));
  gateMesh.scale.set(10, 4, 0.2); gateMesh.position.set(0, -2.2, 100); scene.add(gateMesh);
  W.gate = { collider: gate, mesh: gateMesh, closed: false };
  W.setGate = (closed) => { W.gate.closed = closed; gate.off = !closed; };
  W.animated.push((dt) => { const ty = W.gate.closed ? 2 : -2.2; gateMesh.position.y += (ty - gateMesh.position.y) * Math.min(1, dt * 3); });
  // ticket booths
  for (const s of [-1, 1]) {
    building(s * 14 - 2.5, 92, s * 14 + 2.5, 97, 3, 's', mat.brick, mat.roofOrange, null, { roofH: 1.5, doorW: 1.6 });
  }
  W.exitZone = { x0: -9, x1: 9, z0: 101, z1: 113 };

  // ---------- plaza: fountain, golden monkey statue, benches, lamps ----------
  solid(0, 0.4, 0, 7, 0.8, 7, mat.stone, Math.PI / 4, { mat: 'stone' });
  const fountainWater = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.1, 24), null);
  fountainWater.position.set(0, 0.82, 0);
  W.waters.push(fountainWater);
  scene.add(fountainWater);
  batch.add(GEO.cyl, mat.stone, mat4(0, 1.6, 0, 0.5, 1.6, 0.5));
  phys.addCyl(0, 0, 0.6, 0, 2.4, { mat: 'stone' });
  batch.add(GEO.cyl, mat.stone, mat4(0, 2.45, 0, 1.4, 0.15, 1.4));
  // golden monkey statue (shoot it for a SECRET transformation)
  const statue = new THREE.Group();
  const gold = M('#ffcc33', { metal: 0.95, rough: 0.2, emissive: 0x332200, ei: 0.5 });
  statue.add(new THREE.Mesh(GEO.sph, gold).translateY(0.5)); statue.children[0].scale.set(0.35, 0.45, 0.3);
  statue.add(new THREE.Mesh(GEO.sph, gold).translateY(1.05)); statue.children[1].scale.setScalar(0.25);
  for (const s of [-1, 1]) { const arm = new THREE.Mesh(GEO.cyl, gold); arm.scale.set(0.06, 0.6, 0.06); arm.position.set(s * 0.35, 0.95, 0); arm.rotation.z = s * -0.6; statue.add(arm); }
  statue.position.set(0, 2.55, 0);
  scene.add(statue);
  W.gunTargets.push({ obj: statue, kind: 'goldmonkey', pos: new THREE.Vector3(0, 3.3, 0), r: 0.9, label: '??? Golden Monkey Statue' });
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + 0.2;
    if (i % 2) bench(Math.cos(a) * 11, Math.sin(a) * 11, -a + Math.PI / 2);
    else lamp(Math.cos(a) * 13, Math.sin(a) * 13);
  }
  for (const [x, z] of [[-54, -60], [54, -60], [-54, 60], [54, 60], [0, 50], [0, -50], [-30, 0], [30, 0], [0, 80], [-30, 92], [30, 92], [-54, 0], [54, 0]]) lamp(x + 3, z + 3);
  // flower beds
  for (let i = 0; i < 40 * q; i++) { const a = rnd() * 6.28, d = rr(17.5, 20); bush(Math.cos(a) * d, Math.sin(a) * d, rr(0.5, 0.9)); }

  // ---------- HOT DOG STAND ----------
  const S = W.stand;
  const stand = new THREE.Group();
  stand.position.copy(S);
  const cartBody = new THREE.Mesh(texBox(3.2, 1.1, 1.6), mat.wood); cartBody.position.y = 0.85; stand.add(cartBody);
  const counter = new THREE.Mesh(GEO.box, M('#cfd8dc', { metal: 0.6, rough: 0.3 })); counter.scale.set(3.4, 0.1, 1.8); counter.position.y = 1.45; stand.add(counter);
  for (const [x, z] of [[-1.5, -0.7], [1.5, -0.7], [-1.5, 0.7], [1.5, 0.7]]) { const p = new THREE.Mesh(GEO.cyl, mat.metal); p.scale.set(0.05, 1.6, 0.05); p.position.set(x, 2.25, z); stand.add(p); }
  const awn = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.15, 2.3), M('#ffffff', { map: Tex.awning() })); awn.position.y = 3.1; awn.rotation.x = 0.08; stand.add(awn);
  for (const s of [-1, 1]) { const w = new THREE.Mesh(GEO.cyl, M('#212121')); w.scale.set(0.35, 0.15, 0.35); w.rotation.x = Math.PI / 2; w.position.set(s * 1.1, 0.35, 0.85); stand.add(w); }
  // giant hot dog sign (shoot it for the SECRET hot dog transformation!)
  const bigDog = new THREE.Group();
  const bun = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.6, 4, 10), M('#f0b45a')); bun.rotation.z = Math.PI / 2; bun.scale.set(1, 1, 0.8); bigDog.add(bun);
  const saus = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 2.0, 4, 10), M('#c0392b', { rough: 0.4 })); saus.rotation.z = Math.PI / 2; saus.position.y = 0.18; bigDog.add(saus);
  for (let i = 0; i < 8; i++) { const mu = new THREE.Mesh(GEO.sph, M('#ffd600')); mu.scale.set(0.12, 0.05, 0.08); mu.position.set(-0.9 + i * 0.26, 0.4, (i % 2 ? 0.06 : -0.06)); bigDog.add(mu); }
  bigDog.position.y = 3.9;
  stand.add(bigDog);
  // grill + hot dogs
  const grill = new THREE.Mesh(GEO.box, M('#37474f', { metal: 0.6 })); grill.scale.set(1.2, 0.1, 0.8); grill.position.set(-0.6, 1.55, 0); stand.add(grill);
  for (let i = 0; i < 6; i++) { const hd = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.22, 2, 6), M('#c0392b')); hd.rotation.z = Math.PI / 2; hd.position.set(-0.9 + (i % 3) * 0.3, 1.63, -0.2 + Math.floor(i / 3) * 0.4); stand.add(hd); }
  for (const [c, x] of [['#e53935', 0.6], ['#ffd600', 0.85]]) { const b = new THREE.Mesh(GEO.cyl, M(c)); b.scale.set(0.07, 0.3, 0.07); b.position.set(x, 1.65, 0.4); stand.add(b); }
  stand.traverse(o => { if (o.isMesh) o.castShadow = true; });
  scene.add(stand);
  W.standGroup = stand;
  phys.addBox(S.x, 0.8, S.z, 1.7, 0.8, 0.9, 0, { mat: 'wood', tag: 'stand' });
  phys.addBox(S.x, 3.1, S.z, 1.9, 0.1, 1.15, 0, { mat: 'wood', tag: 'stand' });
  W.gunTargets.push({ obj: bigDog, kind: 'hotdog', pos: new THREE.Vector3(S.x, 3.9, S.z), r: 1.2, label: '??? Giant Hot Dog' });
  sign("FRANK'S FRANKS\nHOT DOGS $3", S.x, 2.6, S.z - 1.2, Math.PI, { width: 2.6, bg: '#b71c1c', size: 44, h: 200 });
  W.interact.push({ pos: new THREE.Vector3(S.x, 1, S.z + 1.1), r: 2.6, type: 'steal', label: 'E: Steal hot dogs' });
  // umbrellas + tables near stand
  for (const [x, z, c] of [[-3, 18, mat.red], [12, 20, mat.yellow], [-5, 8, mat.blue]]) {
    batch.add(GEO.cyl, mat.metal, mat4(x, 1.2, z, 0.05, 2.4, 0.05));
    batch.add(GEO.cone, c, mat4(x, 2.5, z, 1.6, 0.6, 1.6));
    solid(x, 0.75, z, 1.2, 0.06, 1.2, mat.white, 0, { mat: 'metal' });
  }

  // ---------- habitats ----------
  // MONKEY: x[-96,-62], z[-36,0]
  habitat('monkey', -96, -36, -62, 0, 'e', 'MONKEY JUNGLE');
  for (let i = 0; i < 14; i++) tree(rr(-93, -65), rr(-33, -3), rr(6, 10), 'round', true);
  // vines/rope bridges between platforms
  for (let i = 0; i < 4; i++) {
    const x = -90 + i * 7, z = -18 + (i % 2) * 6;
    solid(x, 4.5, z, 2.2, 0.25, 2.2, mat.wood, 0, { mat: 'wood', climb: true });
    batch.add(GEO.cyl, mat.woodDark, mat4(x, 2.25, z, 0.15, 4.5, 0.15));
    phys.addCyl(x, z, 0.16, 0, 4.4, { mat: 'wood', tag: 'pole' });
    if (i < 3) {
      const nx = x + 7, nz = -18 + ((i + 1) % 2) * 6;
      const L = Math.hypot(nx - x, nz - z);
      const g = new THREE.CylinderGeometry(0.05, 0.05, L, 5); g.rotateZ(Math.PI / 2);
      batch.add(g, M('#a1887f'), mat4((x + nx) / 2, 5.6, (z + nz) / 2, 1, 1, 1, 0, -Math.atan2(nz - z, nx - x)));
      phys.addBar(x, 5.6, z, nx, 5.6, nz, 0.07, { mat: 'rope' });
    }
  }
  for (let i = 0; i < 8; i++) rock(rr(-93, -66), rr(-33, -4), rr(0.6, 1.4));
  W.npcSpots.monkey = { n: 6 };

  // GORILLA: x[-96,-62], z[8,46]
  habitat('gorilla', -96, 8, -62, 46, 'e', 'GORILLA GROVE');
  for (let i = 0; i < 6; i++) tree(rr(-92, -66), rr(12, 42), rr(6, 9), 'round', true);
  for (let i = 0; i < 6; i++) rock(rr(-92, -68), rr(12, 42), rr(1.2, 2.6));
  // climbing frame
  for (const [x, z] of [[-80, 20], [-74, 20], [-80, 26], [-74, 26]]) { batch.add(GEO.cyl, mat.wood, mat4(x, 2.5, z, 0.18, 5, 0.18)); phys.addCyl(x, z, 0.2, 0, 5, { mat: 'wood' }); }
  for (const [ax, az, bx, bz] of [[-80, 20, -74, 20], [-80, 26, -74, 26], [-80, 20, -80, 26], [-74, 20, -74, 26]]) {
    for (const y of [2.2, 4.4]) { const L = Math.hypot(bx - ax, bz - az); const g = new THREE.CylinderGeometry(0.1, 0.1, L, 6); g.rotateZ(Math.PI / 2); batch.add(g, mat.wood, mat4((ax + bx) / 2, y, (az + bz) / 2, 1, 1, 1, 0, -Math.atan2(bz - az, bx - ax))); phys.addBar(ax, y, az, bx, y, bz, 0.12, { mat: 'wood' }); }
  }
  // logs
  for (let i = 0; i < 4; i++) { const x = rr(-92, -68), z = rr(30, 44), ry = rnd() * 3; solid(x, 0.4, z, 3.5, 0.7, 0.7, mat.bark, ry, { mat: 'bark' }); }
  W.npcSpots.gorilla = { n: 4 };

  // KANGAROO: x[-96,-62], z[54,86]
  habitat('kangaroo', -96, 54, -62, 86, 'e', 'KANGAROO OUTBACK');
  for (let i = 0; i < 5; i++) tree(rr(-92, -66), rr(58, 82), rr(5, 7), 'acacia');
  for (let i = 0; i < 10; i++) rock(rr(-92, -66), rr(58, 82), rr(0.4, 1.3), mat.rock);
  for (let i = 0; i < 4; i++) solid(rr(-90, -70), 0.6, rr(60, 80), 2.5, 1.2, 2.5, mat.rock, rnd(), { mat: 'stone' });
  W.npcSpots.kangaroo = { n: 4 };

  // PENGUIN: x[-50,-20], z[-98,-66] with icy pool
  habitat('penguin', -50, -98, -20, -66, 's', 'PENGUIN POINT');
  const pp = pools[0];
  // pool basin walls (render + collide), icy floor
  batch.add(GEO.box, mat.ice, mat4((pp.x0 + pp.x1) / 2, pp.floor - 0.05, (pp.z0 + pp.z1) / 2, pp.x1 - pp.x0, 0.1, pp.z1 - pp.z0));
  for (const [x, z, w, d] of [[(pp.x0 + pp.x1) / 2, pp.z0, pp.x1 - pp.x0, 0.3], [(pp.x0 + pp.x1) / 2, pp.z1, pp.x1 - pp.x0, 0.3], [pp.x0, (pp.z0 + pp.z1) / 2, 0.3, pp.z1 - pp.z0], [pp.x1, (pp.z0 + pp.z1) / 2, 0.3, pp.z1 - pp.z0]])
    solid(x, pp.floor / 2, z, w, -pp.floor, d, mat.ice, 0, { mat: 'ice' });
  // ice bergs + slide
  for (let i = 0; i < 5; i++) rock(rr(-44, -28), rr(-90, -76), rr(1, 2.2), mat.ice, true, pp.level);
  // ice stairs + slide (visual ramp)
  for (let i = 0; i < 8; i++) solid(-23, 0.15 + i * 0.3, -85 + i, 3, 0.3 + i * 0.6, 1, mat.ice, 0, { mat: 'ice' });
  { const m = new THREE.Mesh(new THREE.BoxGeometry(3, 0.2, 9), mat.ice); m.position.set(-23, 1.3, -74); m.rotation.x = 0.27; scene.add(m); }
  for (let i = 0; i < 8; i++) phys.addBox(-23, 0.1 + i * 0.3, -71 - i, 1.5, 0.15 + i * 0.3, 0.5, 0, { mat: 'ice' });
  W.npcSpots.penguin = { n: 6, pool: pp };

  // ELEPHANT: x[-16,26], z[-104,-66] with pond
  habitat('elephant', -16, -104, 26, -66, 's', 'ELEPHANT SPRINGS');
  for (let i = 0; i < 6; i++) tree(rr(-13, 23) > 4 ? rr(14, 23) : rr(-13, -8), rr(-100, -70), rr(7, 10), 'round');
  for (let i = 0; i < 5; i++) rock(rr(-12, 22), rr(-72, -68), rr(1, 2), mat.rockGrey);
  W.npcSpots.elephant = { n: 3, pond: ponds[0] };

  // GIRAFFE: x[34,78], z[-104,-64] with tall acacias (golden hot dog up high)
  habitat('giraffe', 34, -104, 78, -64, 's', 'GIRAFFE HEIGHTS');
  const acacias = [];
  for (let i = 0; i < 7; i++) { const x = rr(38, 74), z = rr(-100, -70), h = rr(7, 9.5); tree(x, z, h, 'acacia'); acacias.push({ x, z, h }); }
  // feeding platform
  solid(70, 2.6, -70, 3, 0.3, 3, mat.wood, 0, { mat: 'wood' });
  for (const [x, z] of [[68.7, -71.3], [71.3, -71.3], [68.7, -68.7], [71.3, -68.7]]) batch.add(GEO.cyl, mat.woodDark, mat4(x, 1.3, z, 0.1, 2.6, 0.1));
  phys.addCyl(70, -70, 0.3, 0, 2.5, { mat: 'wood' });
  W.npcSpots.giraffe = { n: 3, trees: acacias };

  // ZEBRA: x[60,104], z[-58,-14] savanna
  habitat('zebra', 60, -58, 104, -14, 'w', 'ZEBRA SAVANNA');
  for (let i = 0; i < 4; i++) tree(rr(66, 100), rr(-54, -18), rr(5, 7), 'acacia');
  for (let i = 0; i < 6; i++) rock(rr(64, 100), rr(-54, -18), rr(0.5, 1.2));
  W.npcSpots.zebra = { n: 7 };

  // LION: x[60,104], z[-6,38] with pride rock
  habitat('lion', 60, -6, 104, 38, 'w', 'LION KINGDOM');
  // pride rock: stacked boxes + slanted ramp
  solid(88, 1.5, 16, 10, 3, 8, mat.rock, 0.2, { mat: 'stone' });
  solid(90, 4, 15, 6, 2, 5, mat.rock, 0.2, { mat: 'stone' });
  solid(94, 5.8, 14, 4, 1.6, 2.5, mat.rock, 0.2, { mat: 'stone' });
  for (let i = 0; i < 5; i++) solid(80 - i * 1.2, 0.3 + i * 0.6, 20 + i * 0.3, 2.4, 0.6, 3, mat.rock, 0.2, { mat: 'stone' });
  for (let i = 0; i < 8; i++) rock(rr(64, 100), rr(-2, 34), rr(0.8, 1.8));
  for (let i = 0; i < 3; i++) tree(rr(64, 76), rr(0, 34), rr(6, 8), 'acacia');
  W.npcSpots.lion = { n: 4, rock: { x: 90, z: 15, y: 5 } };

  // PANDA: x[-46,-20], z[24,50] bamboo forest
  habitat('panda', -46, 24, -20, 50, 'e', 'PANDA PARADISE');
  const bamboo = [];
  for (let i = 0; i < 40 * Math.max(0.6, q); i++) {
    const x = rr(-44, -22), z = rr(26, 48), h = rr(3, 6);
    batch.add(GEO.cyl, mat.bamboo, mat4(x, h / 2, z, 0.06, h, 0.06));
    for (let k = 1; k < h; k++) batch.add(GEO.cyl, mat.leaf2, mat4(x, k, z, 0.075, 0.05, 0.075));
    batch.add(GEO.cone, mat.leaf3, mat4(x, h, z, 0.5, 1, 0.5));
    if (i % 3 === 0) { phys.addCyl(x, z, 0.08, 0, h, { mat: 'bamboo', tag: 'bamboo' }); bamboo.push({ x, z }); }
  }
  for (let i = 0; i < 3; i++) tree(rr(-42, -24), rr(28, 46), rr(6, 8), 'pine');
  W.npcSpots.panda = { n: 3, bamboo };
  bamboo.slice(0, 6).forEach(b => W.interact.push({ pos: new THREE.Vector3(b.x, 1, b.z), r: 1.8, type: 'bamboo', label: 'E: Munch bamboo' }));

  // FLAMINGO pond: x[14,46], z[22,50]
  habitat('flamingo', 14, 22, 46, 50, 'w', 'FLAMINGO LAGOON');
  for (let i = 0; i < 12; i++) { const a = rnd() * 6.28; bush(30 + Math.cos(a) * 12.5, 36 + Math.sin(a) * 12.5, rr(0.5, 1)); }
  for (let i = 0; i < 10; i++) { const a = rnd() * 6.28, d = rr(9, 11); batch.add(GEO.cyl, M('#7cb342'), mat4(30 + Math.cos(a) * d, 0.5, 36 + Math.sin(a) * d, 0.03, 1.4, 0.03)); }
  W.npcSpots.flamingo = { n: 6, pond: ponds[1] };

  // ---------- buildings ----------
  // AQUARIUM x[-48,-22], z[-42,-14]
  building(-48, -42, -22, -14, 5, 'e', mat.brick, mat.roofBlue, 'AQUARIUM', { roofH: 3, signBg: '#0277bd' });
  W.habitats.push({ key: 'aquarium', x0: -48, z0: -42, x1: -22, z1: -14 });
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x29b6f6, transparent: true, opacity: 0.35, roughness: 0.05, depthWrite: false });
  const tanks = [[-42, -38, 8, 3], [-42, -18, 8, 3], [-30, -38, 8, 3], [-30, -18, 8, 3], [-46.5, -28, 2.5, 10]];
  const fishGeo = new THREE.ConeGeometry(0.12, 0.35, 6); fishGeo.rotateX(Math.PI / 2);
  const fishMesh = new THREE.InstancedMesh(fishGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }), 60);
  const fishData = [];
  tanks.forEach(([cx, cz, w, d], ti) => {
    const tm = new THREE.Mesh(GEO.box, tankMat); tm.scale.set(w, 3, d); tm.position.set(cx, 1.6, cz); scene.add(tm);
    phys.addBox(cx, 1.6, cz, w / 2, 1.5, d / 2, 0, { mat: 'glass', climb: false });
    batch.add(GEO.box, mat.sand ?? M('#e2c98f'), mat4(cx, 0.2, cz, w, 0.3, d));
    for (let k = 0; k < 12; k++) fishData.push({ cx, cz, w: w / 2 - 0.3, d: d / 2 - 0.3, y: rr(0.7, 2.6), ph: rnd() * 6, sp: rr(0.3, 0.8) });
  });
  const fc = new THREE.Color();
  fishData.forEach((f, i) => { fc.setHSL(rnd(), 0.9, 0.55); fishMesh.setColorAt(i, fc); });
  scene.add(fishMesh);
  const dummy = new THREE.Object3D();
  W.animated.push((dt, t) => {
    fishData.forEach((f, i) => {
      const a = t * f.sp + f.ph;
      dummy.position.set(f.cx + Math.cos(a) * f.w, f.y + Math.sin(a * 2) * 0.2, f.cz + Math.sin(a) * f.d);
      dummy.rotation.y = -a + Math.PI;
      dummy.updateMatrix();
      fishMesh.setMatrixAt(i, dummy.matrix);
    });
    fishMesh.instanceMatrix.needsUpdate = true;
  });
  // shark tunnel sign
  sign('🦈 Shark Week!', -35, 3.5, -41.7, 0, { width: 3, bg: '#01579b', size: 50 });

  // REPTILE HOUSE x[62,96], z[48,80], croc pool inside
  building(62, 48, 96, 80, 5.5, 'w', mat.brick, mat.roofGreen, 'REPTILE HOUSE', { roofH: 3, signBg: '#33691e', floorMat: M('#8d6e63') });
  W.habitats.push({ key: 'reptile', x0: 62, z0: 48, x1: 96, z1: 80 });
  const cp = pools[1];
  batch.add(GEO.box, M('#5d4037'), mat4((cp.x0 + cp.x1) / 2, cp.floor - 0.05, (cp.z0 + cp.z1) / 2, cp.x1 - cp.x0, 0.1, cp.z1 - cp.z0));
  for (const [x, z, w, d] of [[(cp.x0 + cp.x1) / 2, cp.z0, cp.x1 - cp.x0, 0.3], [(cp.x0 + cp.x1) / 2, cp.z1, cp.x1 - cp.x0, 0.3], [cp.x0, (cp.z0 + cp.z1) / 2, 0.3, cp.z1 - cp.z0], [cp.x1, (cp.z0 + cp.z1) / 2, 0.3, cp.z1 - cp.z0]])
    solid(x, cp.floor / 2, z, w, -cp.floor, d, mat.rockGrey, 0, { mat: 'stone' });
  for (let i = 0; i < 6; i++) rock(rr(66, 92), rr(72, 78), rr(0.6, 1.1), mat.rockGrey);
  for (let i = 0; i < 4; i++) { batch.add(GEO.cone, M('#ffab40', { emissive: 0xff6d00, ei: 0.6 }), mat4(66 + i * 8, 4.8, 64, 0.4, 0.4, 0.4, Math.PI)); }
  W.npcSpots.crocodile = { n: 3, pool: cp };
  W.npcSpots.turtle = { n: 4, area: { x0: 64, z0: 72, x1: 94, z1: 78 } };

  // GIFT SHOP x[-36,-14], z[68,86]
  building(-36, 68, -14, 86, 4.5, 'e', mat.brick, mat.roofPurple, 'GIFT SHOP', { roofH: 2.5, signBg: '#6a1b9a' });
  for (let i = 0; i < 3; i++) {
    const z = 72 + i * 5;
    solid(-28, 0.9, z, 8, 1.8, 0.8, mat.wood, 0, { mat: 'wood' });
    for (let k = 0; k < 8; k++) batch.add(GEO.sph, [mat.pink, mat.yellow, mat.blue, mat.green, mat.orange][(k + i) % 5], mat4(-31.5 + k, 2.0, z, 0.3, 0.3, 0.3));
  }
  W.interact.push({ pos: new THREE.Vector3(-17, 1, 77), r: 3, type: 'shop', label: 'E: Browse souvenirs (Customize)' });

  // VET BUILDING x[26,46], z[70,88]  (caught players are taken here)
  building(26, 70, 46, 88, 4.5, 'w', mat.brick, mat.roofRed, 'ZOO VET', { roofH: 2.5, signBg: '#c62828', floorMat: mat.tile });
  solid(30, 0.5, 76, 2.4, 1, 1.2, M('#eceff1', { metal: 0.4 }), 0, { mat: 'metal' });
  // cage
  for (let i = 0; i < 9; i++) batch.add(GEO.cyl, mat.metal, mat4(36 + i * 0.5, 1.2, 81, 0.03, 2.4, 0.03));
  batch.add(GEO.box, mat.metal, mat4(38, 2.4, 83.5, 4.4, 0.08, 5));
  sign('Dr. Pawsome\nAnimal Checkups', 33, 3.2, 70.3, 0, { width: 3, h: 200, bg: '#ffffff', fg: '#c62828', border: '#c62828', size: 46 });
  W.habitats.push({ key: 'vet', x0: 26, z0: 70, x1: 46, z1: 88 });

  // FOOD STORAGE x[-102,-78], z[-104,-78] with a fake wall secret room
  building(-102, -104, -78, -78, 5, 'e', mat.concrete, mat.roofOrange, 'FOOD STORAGE', { roofH: 2, signBg: '#e65100', floorMat: mat.concrete });
  // internal wall with FAKE section (no collider) leading to secret room
  solid(-95, 2.5, -96, 0.4, 5, 8, mat.concrete, 0, { mat: 'stone' });
  solid(-95, 2.5, -84, 0.4, 5, 12, mat.concrete, 0, { mat: 'stone' });
  { const fake = new THREE.Mesh(texBox(0.4, 5, 4), M('#ffffff', { map: Tex.concrete(), color: '#9e9e9e' })); fake.position.set(-95, 2.5, -90); scene.add(fake); }
  sign('NO ANIMALS\nBEYOND THIS WALL', -94.7, 3.6, -90, Math.PI / 2, { width: 2, h: 200, bg: '#fff59d', fg: '#b71c1c', border: '#b71c1c', size: 44 });
  W.habitats.push({ key: 'storage', x0: -102, z0: -104, x1: -78, z1: -78 });
  // shelves
  for (let i = 0; i < 3; i++) solid(-88 + i * 3.5, 1.2, -101.5, 3, 2.4, 1, mat.wood, 0, { mat: 'wood' });

  // ---------- tunnels (underground) ----------
  const TF = -5, TC = -1.5; // floor top / ceiling bottom
  const tunnelMat = M('#ffffff', { map: Tex.concrete(2) });
  const tlMat = new THREE.MeshBasicMaterial({ color: 0xffe082 });
  const tunnelLights = [];
  const rects = [[-92, -94, -88, 90], [-92, 90, 62, 94], [4, 14, 8, 90], [58, 94, 62, 108], [2, 2, 18, 14]];
  const inAnyRect = (x, z, skip) => rects.some((r, i) => i !== skip && x > r[0] && x < r[2] && z > r[1] && z < r[3]);
  rects.forEach((r, ri) => {
    const [x0, z0, x1, z1] = r;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    solid(cx, TF - 0.25, cz, w, 0.5, d, tunnelMat, 0, { mat: 'stone' });
    // ceiling, minus hatch openings
    const hs = hatches.filter(h => h.x0 >= x0 && h.x1 <= x1 && h.z0 >= z0 && h.z1 <= z1);
    let pieces = [[x0, z0, x1, z1]];
    for (const h of hs) {
      const next = [];
      for (const [a0, b0, a1, b1] of pieces) {
        if (h.x1 <= a0 || h.x0 >= a1 || h.z1 <= b0 || h.z0 >= b1) { next.push([a0, b0, a1, b1]); continue; }
        next.push([a0, b0, a1, h.z0], [a0, h.z1, a1, b1], [a0, Math.max(b0, h.z0), h.x0, Math.min(b1, h.z1)], [h.x1, Math.max(b0, h.z0), a1, Math.min(b1, h.z1)]);
      }
      pieces = next.filter(p => p[2] - p[0] > 0.05 && p[3] - p[1] > 0.05);
    }
    for (const [a0, b0, a1, b1] of pieces) solid((a0 + a1) / 2, TC + 0.25, (b0 + b1) / 2, a1 - a0, 0.5, b1 - b0, tunnelMat, 0, { mat: 'stone' });
    // walls: each side, leaving gaps where another corridor continues
    const sides = [[x0, z0, x1, z0, 0, -1], [x0, z1, x1, z1, 0, 1], [x0, z0, x0, z1, -1, 0], [x1, z0, x1, z1, 1, 0]];
    for (const [ax, az, bx, bz, nx, nz] of sides) {
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L));
      let start = null;
      for (let i = 0; i <= n; i++) {
        const t = (i + 0.5) / n;
        const px = ax + (bx - ax) * t + nx * 0.5, pz = az + (bz - az) * t + nz * 0.5;
        const open = i === n || inAnyRect(px, pz, ri);
        if (!open && start === null) start = i;
        if ((open || i === n) && start !== null) {
          const s0 = start / n, s1 = i / n;
          const sx = ax + (bx - ax) * s0, sz = az + (bz - az) * s0, ex = ax + (bx - ax) * s1, ez = az + (bz - az) * s1;
          const ww = Math.max(0.4, Math.abs(ex - sx) + (nz ? 0.4 : 0)), dd = Math.max(0.4, Math.abs(ez - sz) + (nx ? 0.4 : 0));
          solid((sx + ex) / 2 + nx * 0.2, (TF + TC) / 2, (sz + ez) / 2 + nz * 0.2, nx ? 0.4 : ww, TC - TF, nz ? 0.4 : dd, tunnelMat, 0, { mat: 'stone' });
          start = null;
        }
      }
    }
    const nl = Math.floor(Math.max(w, d) / 12);
    for (let i = 0; i <= nl; i++) {
      const lx = w > d ? x0 + 1 + i * (w - 2) / Math.max(1, nl) : cx, lz = w > d ? cz : z0 + 1 + i * (d - 2) / Math.max(1, nl);
      batch.add(GEO.box, tlMat, mat4(lx, TC - 0.05, lz, 0.8, 0.08, 0.25));
      tunnelLights.push([lx, lz]);
    }
  });
  // hatch shafts + ladders
  const shaftMat = M('#5d5d5d');
  for (const h of hatches) {
    const cx = (h.x0 + h.x1) / 2, cz = (h.z0 + h.z1) / 2;
    for (const [x, z, w, d] of [[cx, h.z0 - 0.15, h.x1 - h.x0 + 0.6, 0.3], [cx, h.z1 + 0.15, h.x1 - h.x0 + 0.6, 0.3], [h.x0 - 0.15, cz, 0.3, h.z1 - h.z0], [h.x1 + 0.15, cz, 0.3, h.z1 - h.z0]]) {
      solid(x, (TC + 0.05) / 2, z, w, -TC + 0.05, d, shaftMat, 0, { mat: 'stone' });
      batch.add(GEO.box, M('#fdd835'), mat4(x, 0.08, z, w + 0.05, 0.16, d + 0.05));
    }
    const lx = h.x0 + 0.25;
    for (let y = TF + 0.4; y < 0.5; y += 0.45) batch.add(GEO.box, mat.metal, mat4(lx, y, cz, 0.08, 0.06, 1.2));
    batch.add(GEO.box, mat.metal, mat4(lx, (TF + 0.6) / 2, cz - 0.6, 0.06, -TF + 0.6, 0.06));
    batch.add(GEO.box, mat.metal, mat4(lx, (TF + 0.6) / 2, cz + 0.6, 0.06, -TF + 0.6, 0.06));
    phys.addBox(lx, (TF + 0.6) / 2, cz, 0.12, (-TF + 0.6) / 2, 0.6, 0, { mat: 'metal', tag: 'ladder' });
  }
  W.tunnelLights = tunnelLights;
  W.hatches = hatches;
  W.tunnel = { floor: TF, ceil: TC };

  // ---------- extra decoration: trees along paths, grass, flowers ----------
  for (let i = 0; i < 26; i++) {
    const side = i % 4;
    let x, z;
    if (side === 0) { x = rr(-48, 48); z = -67 + rr(-1, 1); } else if (side === 1) { x = rr(-40, 40); z = 67; } else if (side === 2) { x = -47; z = rr(-50, 50); } else { x = 47; z = rr(-50, 50); }
    if (Math.abs(x) < 6 || Math.abs(z) < 6) continue;
    if (W.habitats.some(h => x > h.x0 - 2 && x < h.x1 + 2 && z > h.z0 - 2 && z < h.z1 + 2)) continue;
    tree(x, z, rr(6, 9), rnd() < 0.3 ? 'pine' : 'round');
  }
  for (let i = 0; i < 60 * q; i++) { const x = rr(-105, 105), z = rr(-105, 95); if (Math.abs(x) < 8 || Math.abs(z) < 8) continue; if (W.habitats.some(h => x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1 && h.key !== 'monkey' && h.key !== 'gorilla')) continue; bush(x, z, rr(0.5, 1.2)); }

  // grass tufts (instanced, wind-animated)
  const grassCount = Math.floor(5500 * q);
  // a tuft = several thin pointed blades leaning outward
  const tuft = (() => {
    const pos = [], nor = [];
    const nB = 7;
    for (let i = 0; i < nB; i++) {
      const a = i / nB * Math.PI * 2 + (i % 2) * 0.4, lean = 0.12 + (i % 3) * 0.05, h = 0.32 + ((i * 37) % 10) / 40;
      const cx = Math.cos(a) * 0.05, cz = Math.sin(a) * 0.05, w = 0.035;
      const px = -Math.sin(a) * w, pz = Math.cos(a) * w;
      const tx = cx + Math.cos(a) * lean, tz = cz + Math.sin(a) * lean;
      pos.push(cx - px, 0, cz - pz, cx + px, 0, cz + pz, tx, h, tz);
      for (let k = 0; k < 3; k++) nor.push(Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return g;
  })();
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x7ccf4f, side: THREE.DoubleSide, roughness: 1 });
  const windUniform = { value: 0 };
  grassMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = windUniform;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 wp = instanceMatrix * vec4(position,1.0);
      float sway = sin(uTime*2.0 + wp.x*0.5 + wp.z*0.3) * 0.12 * position.y * 2.0;
      transformed.x += sway; transformed.z += sway*0.5;`);
  };
  const grass = new THREE.InstancedMesh(tuft, grassMat, grassCount);
  const gc = new THREE.Color();
  let gi = 0;
  for (let i = 0; i < grassCount * 3 && gi < grassCount; i++) {
    const x = rr(-108, 108), z = rr(-108, 98);
    const onPath = (Math.abs(x) < 5 && z > -58) || (Math.abs(z) < 5 && Math.abs(x) < 52) || Math.hypot(x, z) < 17 || (z > -65 && z < -55 && Math.abs(x) < 58) || (z > 55 && z < 65 && Math.abs(x) < 58) || (Math.abs(Math.abs(x) - 54) < 5 && Math.abs(z) < 65) || (z > 87 && z < 97 && Math.abs(x) < 58);
    if (onPath) continue;
    if (W.habitats.some(h => ['aquarium', 'reptile', 'vet', 'storage', 'penguin'].includes(h.key) && x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1)) continue;
    const gh = phys.groundHeight(x, z);
    if (gh < -0.3 || gh < -50) continue;
    dummy.position.set(x, gh, z); dummy.rotation.set(0, rnd() * 3, 0); dummy.scale.setScalar(rr(0.7, 1.4)); dummy.updateMatrix();
    grass.setMatrixAt(gi, dummy.matrix);
    gc.setHSL(rr(0.22, 0.3), 0.6, rr(0.32, 0.5)); grass.setColorAt(gi, gc);
    gi++;
  }
  grass.count = gi;
  grass.receiveShadow = true;
  scene.add(grass);
  W.animated.push((dt, t) => { windUniform.value = t; });
  // flowers
  const flowerGeo = new THREE.IcosahedronGeometry(0.09, 0);
  const flowers = new THREE.InstancedMesh(flowerGeo, new THREE.MeshStandardMaterial({ roughness: 0.6 }), Math.floor(900 * q));
  for (let i = 0; i < flowers.count; i++) {
    const a = rnd() * 6.28, d = rr(17, 21);
    const useRing = i < flowers.count * 0.4;
    const x = useRing ? Math.cos(a) * d : rr(-100, 100), z = useRing ? Math.sin(a) * d : rr(-100, 95);
    dummy.position.set(x, 0.25, z); dummy.scale.setScalar(rr(0.7, 1.3)); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
    flowers.setMatrixAt(i, dummy.matrix);
    gc.setHSL([0, 0.12, 0.15, 0.8, 0.9][i % 5], 0.85, 0.6); flowers.setColorAt(i, gc);
  }
  scene.add(flowers);

  // ---------- water surfaces ----------
  const waterNormal = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'); const img = g.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const h = (X, Y) => Math.sin(X * 0.2) * Math.cos(Y * 0.15) + Math.sin((X + Y) * 0.09) * 0.7 + Math.sin(X * 0.05 - Y * 0.31) * 0.3;
      const dx = h(x + 1, y) - h(x - 1, y), dy = h(x, y + 1) - h(x, y - 1);
      const i = (y * 128 + x) * 4;
      img.data[i] = 128 + dx * 60; img.data[i + 1] = 128 + dy * 60; img.data[i + 2] = 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); return t;
  })();
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x2ea7d9, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.78, normalMap: waterNormal, normalScale: new THREE.Vector2(0.6, 0.6), depthWrite: false });
  W.waterMat = waterMat;
  fountainWater.material = waterMat;
  for (const p of ponds) {
    if (p.r < 1) continue;
    const m = new THREE.Mesh(new THREE.CircleGeometry(p.r * 0.97, 40), waterMat);
    m.rotation.x = -Math.PI / 2; m.position.set(p.x, p.water, p.z);
    scene.add(m); W.waters.push(m);
  }
  for (const p of pools) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(p.x1 - p.x0, p.z1 - p.z0), p.ice ? waterMat.clone() : waterMat);
    if (p.ice) m.material.color.set(0x7fd3f0);
    m.rotation.x = -Math.PI / 2; m.position.set((p.x0 + p.x1) / 2, p.level, (p.z0 + p.z1) / 2);
    scene.add(m); W.waters.push(m);
  }
  W.animated.push((dt, t) => { waterNormal.offset.set(t * 0.02, t * 0.013); });

  // ---------- pushable props (dynamic) ----------
  function dynProp(kind, x, y, z) {
    let meshObj, r, mass, bounce = 0.3, rolling = false;
    if (kind === 'crate') { meshObj = new THREE.Mesh(texBox(1, 1, 1), mat.wood); r = 0.55; mass = 3; }
    else if (kind === 'ball') { const c = new THREE.CanvasTexture(Object.assign(document.createElement('canvas'), { width: 64, height: 32 })); const g = c.image.getContext('2d'); ['#e53935', '#fdd835', '#1e88e5', '#ffffff'].forEach((col, i) => { g.fillStyle = col; g.fillRect(i * 16, 0, 16, 32); }); c.colorSpace = THREE.SRGBColorSpace; meshObj = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), new THREE.MeshStandardMaterial({ map: c, roughness: 0.4 })); r = 0.6; mass = 0.6; bounce = 0.75; rolling = true; }
    else if (kind === 'barrel') { meshObj = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.1, 14), M('#1e88e5', { rough: 0.5 })); r = 0.55; mass = 4; rolling = true; }
    else if (kind === 'bigball') { meshObj = new THREE.Mesh(new THREE.SphereGeometry(1.2, 20, 14), M('#ff7043', { rough: 0.35 })); r = 1.2; mass = 5; bounce = 0.8; rolling = true; }
    else { meshObj = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.3, 0.9, 12), M('#43a047')); r = 0.45; mass = 1.5; } // trash can
    meshObj.castShadow = true;
    scene.add(meshObj);
    const b = phys.addDynamic({ pos: { x, y: y + r, z }, home: { x, y: y + r, z }, r, mass, mesh: meshObj, bounce, rolling, kind });
    W.dyn.push(b);
    return b;
  }
  for (let i = 0; i < 6; i++) dynProp('crate', -86 + (i % 3) * 1.2, (i > 2 ? 1.1 : 0), -86 + Math.floor(i / 3) * 0.1);
  for (let i = 0; i < 4; i++) dynProp('crate', -99 + i * 1.2, 0, -88);
  dynProp('ball', -36, 0, -70); dynProp('ball', 5, 0, -70); dynProp('ball', -10, 0, 14); dynProp('ball', 22, 0, -20);
  dynProp('bigball', -84, 0, 36); dynProp('bigball', 82, 0, 4);
  for (const [x, z] of [[8, -6], [-8, 6], [20, 4], [-20, -4], [3, 60], [-3, -40]]) dynProp('trash', x, 0, z);
  for (let i = 0; i < 3; i++) dynProp('barrel', 30 + i * 1.3, 0, 90);
  W.animated.push(() => {
    for (const b of W.dyn) {
      b.mesh.position.set(b.pos.x, b.pos.y, b.pos.z);
      if (b.rolling) { b.mesh.rotation.x += b.vel.z * 0.03 / b.r; b.mesh.rotation.z -= b.vel.x * 0.03 / b.r; }
    }
  });

  // ---------- golden hot dogs (collectibles) ----------
  const goldenSpots = [
    [8, -4.2, 8, 'Secret room under the stand'], [14, -4.2, 4, 'Secret room under the stand'],
    [94, 7.2, 14, 'Top of Pride Rock'], [-99, 0.8, -92, 'Behind the fake wall'],
    [70, 3.2, -70, 'Giraffe feeding platform'], [-60.5, -4.2, 92, 'Deep in the tunnels'],
    [-23, 3.0, -78, 'Top of the penguin slide'], [79, 8.1, 64, 'Reptile House roof'],
    [-80, 5.5, 20, 'Top of the gorilla climbing frame'], [36, 0.8, 84, 'Inside the vet cage'],
  ];
  const goldGeo = new THREE.CapsuleGeometry(0.12, 0.45, 4, 8); goldGeo.rotateZ(Math.PI / 2);
  const goldMat = M('#ffd700', { metal: 1, rough: 0.15, emissive: 0xffa000, ei: 0.7 });
  goldenSpots.forEach(([x, y, z, hint], i) => {
    const m = new THREE.Mesh(goldGeo, goldMat);
    m.position.set(x, y, z);
    m.castShadow = true;
    scene.add(m);
    const glow = new THREE.PointLight(0xffc400, 1.2, 3, 2);
    if (quality !== 'low' && i < 4) m.add(glow);
    W.goldens.push({ id: i, mesh: m, pos: m.position.clone(), hint, taken: false });
  });
  W.animated.push((dt, t) => { W.goldens.forEach((g, i) => { if (!g.taken) { g.mesh.rotation.y = t * 2 + i; g.mesh.position.y = g.pos.y + Math.sin(t * 2 + i) * 0.12; } }); });

  // ---------- AI navigation nodes ----------
  const ringNodes = [[-54, -60], [-25, -60], [0, -60], [25, -60], [54, -60], [54, -30], [54, 0], [54, 30], [54, 60], [25, 60], [0, 60], [-25, 60], [-54, 60], [-54, 30], [-54, 0], [-54, -30], [0, -25], [0, 25], [-25, 0], [25, 0], [0, 80], [0, 92], [-30, 92], [30, 92], [12, 12], [-12, -12], [12, -12], [-12, 12], [-16, 77], [22, 79], [-75, -90], [-60, -60]];
  ringNodes.forEach(([x, z]) => W.nodes.push({ x, z, tag: 'path' }));
  // building interiors
  W.nodes.push({ x: -20, z: -28, tag: 'gate:aquarium' }, { x: -35, z: -28, tag: 'in:aquarium' }, { x: 60, z: 64, tag: 'gate:reptile' }, { x: 75, z: 75, tag: 'in:reptile' }, { x: -12, z: 77, tag: 'gate:shop' }, { x: -22, z: 77, tag: 'in:shop' }, { x: 24, z: 79, tag: 'gate:vet' }, { x: 33, z: 80, tag: 'in:vet' }, { x: -76, z: -91, tag: 'gate:storage' }, { x: -86, z: -91, tag: 'in:storage' });
  W.nodes.forEach((n, i) => { n.id = i; n.links = []; });
  for (let i = 0; i < W.nodes.length; i++) for (let j = i + 1; j < W.nodes.length; j++) {
    const a = W.nodes[i], b = W.nodes[j];
    const d = Math.hypot(a.x - b.x, a.z - b.z);
    if (d > 42) continue;
    // check clearance with 3 parallel rays
    const dx = (b.x - a.x) / d, dz = (b.z - a.z) / d;
    let ok = true;
    for (const off of [-0.5, 0, 0.5]) {
      const ox = a.x - dz * off, oz = a.z + dx * off;
      if (phys.raycast(ox, 0.7, oz, dx, 0, dz, d, true)) { ok = false; break; }
    }
    if (ok) { a.links.push(j); b.links.push(i); }
  }

  // ---------- night lights (few, cheap) ----------
  const nightLights = [];
  const nl = quality === 'low' ? 2 : quality === 'high' ? 8 : 5;
  const lightSpots = [[0, 0, 4], [6, 13, 4], [0, 90, 5], [-54, 0, 5], [54, 0, 5], [0, -60, 5], [-35, -28, 4], [80, 64, 4]];
  for (let i = 0; i < nl; i++) {
    const [x, z, y] = lightSpots[i];
    const L = new THREE.PointLight(0xffd59a, 0, 28, 1.6);
    L.position.set(x, y, z);
    scene.add(L); nightLights.push(L);
  }
  W.nightLights = nightLights;
  // tunnel lights (always on, few)
  for (const [x, z] of [[-90, -60], [-90, 40], [0, 92], [6, 50], [10, 8], [60, 100]].slice(0, quality === 'low' ? 3 : 6)) {
    const L = new THREE.PointLight(0xffe0a0, 6, 22, 1.5); L.position.set(x, TC - 0.4, z); scene.add(L);
  }

  batch.flush(scene);
  W.habitatAt = (x, z) => { for (const h of W.habitats) if (x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1) return h.key; return null; };
  W.inTunnel = (y) => y < -1;
  W.update = (dt, t) => { for (const f of W.animated) f(dt, t); };
  return W;
}

// ------------------------------------------------------------------ environment (day/night, weather)
export class Environment {
  constructor(scene, W, renderer, quality) {
    this.scene = scene; this.W = W; this.quality = quality;
    this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x5a7a3a, 1.1);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
    this.sun.castShadow = quality !== 'low';
    const sm = quality === 'high' ? 2048 : 1024;
    this.sun.shadow.mapSize.set(sm, sm);
    const sc = this.sun.shadow.camera; sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 1; sc.far = 200;
    this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun); scene.add(this.sun.target);
    scene.fog = new THREE.Fog(0xcfe8ff, 60, 230);
    this.time = 0.35; // 0..1 day fraction (0.25 sunrise, 0.5 noon, 0.75 sunset)
    this.dayLength = 480; // seconds per full day
    this.weather = 'clear'; this.weatherT = 60; this.rainAmt = 0;
    // rain
    const N = quality === 'low' ? 600 : 1800;
    const rg = new THREE.BufferGeometry();
    const rp = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) { const x = (Math.random() - 0.5) * 40, y = Math.random() * 25, z = (Math.random() - 0.5) * 40; rp.set([x, y, z, x, y - 0.5, z], i * 6); }
    rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xaaccff, transparent: true, opacity: 0.5 }));
    this.rain.frustumCulled = false; this.rain.visible = false;
    scene.add(this.rain);
    // clouds
    this.clouds = new THREE.Group();
    const cm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true, transparent: true, opacity: 0.92 });
    for (let i = 0; i < 14; i++) {
      const c = new THREE.Group();
      for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(GEO.ico, cm); m.scale.set(8 + Math.random() * 6, 4 + Math.random() * 2, 6 + Math.random() * 4); m.position.set(k * 7 - 10, Math.random() * 2, Math.random() * 5); c.add(m); }
      c.position.set((Math.random() - 0.5) * 400, 70 + Math.random() * 30, (Math.random() - 0.5) * 400);
      this.clouds.add(c);
    }
    this.cloudMat = cm;
    scene.add(this.clouds);
    this.cDay = new THREE.Color(0x3d8fe0); this.cDayB = new THREE.Color(0xcfe8ff);
    this.cDusk = new THREE.Color(0x5b4a8a); this.cDuskB = new THREE.Color(0xffa36c);
    this.cNight = new THREE.Color(0x060b1e); this.cNightB = new THREE.Color(0x1a2240);
    this.cRain = new THREE.Color(0x6b7a88);
    this.tmp = new THREE.Color(); this.tmp2 = new THREE.Color();
  }
  setWeather(w) { this.weather = w; this.weatherT = 60 + Math.random() * 90; }
  update(dt, focus, t) {
    this.time = (this.time + dt / this.dayLength) % 1;
    const ang = (this.time - 0.25) * Math.PI * 2; // 0 at sunrise
    const sy = Math.sin(ang), sx = Math.cos(ang);
    const dir = new THREE.Vector3(sx, sy, 0.35).normalize();
    this.sun.position.set(focus.x + dir.x * 80, focus.y + Math.max(dir.y, 0.05) * 80, focus.z + dir.z * 80);
    this.sun.target.position.copy(focus);
    const day = THREE.MathUtils.smoothstep(sy, -0.12, 0.25);
    const dusk = Math.max(0, 1 - Math.abs(sy) * 4) * (sy > -0.2 ? 1 : 0);
    this.night = 1 - day;
    // weather timer
    this.weatherT -= dt;
    if (this.weatherT <= 0) { const r = Math.random(); this.setWeather(r < 0.55 ? 'clear' : r < 0.8 ? 'rain' : 'fog'); }
    const targetRain = this.weather === 'rain' ? 1 : 0;
    this.rainAmt += (targetRain - this.rainAmt) * Math.min(1, dt * 0.5);
    const fogAmt = this.weather === 'fog' ? 1 : this.rainAmt * 0.5;
    this.fogAmt = (this.fogAmt || 0) + (fogAmt - (this.fogAmt || 0)) * Math.min(1, dt * 0.4);
    // sky colors
    const top = this.tmp.copy(this.cNight).lerp(this.cDay, day).lerp(this.cDusk, dusk * 0.6).lerp(this.cRain, this.rainAmt * 0.6 * day);
    const bot = this.tmp2.copy(this.cNightB).lerp(this.cDayB, day).lerp(this.cDuskB, dusk * 0.7).lerp(this.cRain, this.rainAmt * 0.5 * day);
    const su = this.W.sky.material.uniforms;
    su.top.value.copy(top); su.bottom.value.copy(bot); su.sunDir.value.copy(dir); su.night.value = this.night * (1 - this.rainAmt * 0.8); su.time.value = t;
    this.W.sky.position.copy(focus);
    this.scene.fog.color.copy(bot);
    this.scene.fog.near = THREE.MathUtils.lerp(60, 8, this.fogAmt);
    this.scene.fog.far = THREE.MathUtils.lerp(240, 70, this.fogAmt) * (0.6 + 0.4 * day);
    this.sun.intensity = 2.6 * day * (1 - this.rainAmt * 0.6);
    this.sun.color.setHSL(0.1, 0.6, 0.6 + day * 0.35 - dusk * 0.15);
    this.hemi.intensity = 0.35 + 0.85 * day * (1 - this.rainAmt * 0.3);
    this.hemi.color.copy(top).lerp(new THREE.Color(0xffffff), 0.5);
    // lamps
    const lampOn = this.night > 0.45;
    this.W.mats.lampOff.emissiveIntensity = lampOn ? 2.5 : 0.15;
    for (const L of this.W.nightLights) L.intensity = lampOn ? 18 : 0;
    this.cloudMat.color.setScalar(0.35 + 0.65 * day).lerp(this.cRain, this.rainAmt * 0.5);
    this.clouds.children.forEach((c, i) => { c.position.x += dt * (1 + i * 0.1); if (c.position.x > 220) c.position.x = -220; });
    // rain follows player
    this.rain.visible = this.rainAmt > 0.05;
    if (this.rain.visible) {
      this.rain.material.opacity = 0.5 * this.rainAmt;
      this.rain.position.set(focus.x, focus.y - 5, focus.z);
      const p = this.rain.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 2) {
        let y = p.getY(i) - dt * 22;
        if (y < 0) y += 25;
        p.setY(i, y); p.setY(i + 1, y - 0.5);
      }
      p.needsUpdate = true;
    }
  }
  get isNight() { return this.night > 0.5; }
}
