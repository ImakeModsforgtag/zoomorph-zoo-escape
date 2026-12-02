// Lightweight custom collision + physics world built for hand-based (Gorilla Tag style) locomotion.
// Colliders: oriented boxes (rotation around Y), vertical cylinders, spheres, and a heightfield ground
// with ponds and hatch holes. Uses a spatial hash on XZ for fast queries.

const CELL = 8;

export class PhysicsWorld {
  constructor() {
    this.colliders = [];
    this.grid = new Map();
    this.stamp = 0;
    this.ponds = [];   // {x,z,r,depth,water}
    this.holes = [];   // {x0,z0,x1,z1}
    this.dynamics = []; // pushable bodies
    this.waterZones = []; // extra rectangular water (pools) {x0,z0,x1,z1,level,floor}
  }

  // ---------- adding colliders ----------
  addBox(cx, cy, cz, hx, hy, hz, ry = 0, opts = {}) {
    const c = { type: 'box', c: [cx, cy, cz], h: [hx, hy, hz], ry, cos: Math.cos(ry), sin: Math.sin(ry), mat: opts.mat || 'stone', climb: opts.climb !== false, tag: opts.tag || null, bouncy: opts.bouncy || 0 };
    const ext = Math.abs(hx * c.cos) + Math.abs(hz * c.sin);
    const ext2 = Math.abs(hx * c.sin) + Math.abs(hz * c.cos);
    c.aabb = [cx - ext, cy - hy, cz - ext2, cx + ext, cy + hy, cz + ext2];
    return this._insert(c);
  }
  addCyl(x, z, r, y0, y1, opts = {}) {
    const c = { type: 'cyl', x, z, r, y0, y1, mat: opts.mat || 'bark', climb: opts.climb !== false, tag: opts.tag || null, branch: !!opts.branch, bouncy: opts.bouncy || 0 };
    c.aabb = [x - r, y0, z - r, x + r, y1, z + r];
    return this._insert(c);
  }
  // horizontal cylinder (branch / bar / vine) between two points
  addBar(ax, ay, az, bx, by, bz, r, opts = {}) {
    const c = { type: 'bar', a: [ax, ay, az], b: [bx, by, bz], r, mat: opts.mat || 'bark', climb: true, tag: opts.tag || 'branch', branch: true, bouncy: 0 };
    c.aabb = [Math.min(ax, bx) - r, Math.min(ay, by) - r, Math.min(az, bz) - r, Math.max(ax, bx) + r, Math.max(ay, by) + r, Math.max(az, bz) + r];
    return this._insert(c);
  }
  addSphere(x, y, z, r, opts = {}) {
    const c = { type: 'sphere', c: [x, y, z], r, mat: opts.mat || 'stone', climb: opts.climb !== false, tag: opts.tag || null, bouncy: opts.bouncy || 0 };
    c.aabb = [x - r, y - r, z - r, x + r, y + r, z + r];
    return this._insert(c);
  }
  _insert(c) {
    c.id = this.colliders.length;
    c.mark = 0;
    this.colliders.push(c);
    const [x0, , z0, x1, , z1] = c.aabb;
    for (let gx = Math.floor(x0 / CELL); gx <= Math.floor(x1 / CELL); gx++)
      for (let gz = Math.floor(z0 / CELL); gz <= Math.floor(z1 / CELL); gz++) {
        const k = gx * 100003 + gz;
        let arr = this.grid.get(k);
        if (!arr) this.grid.set(k, arr = []);
        arr.push(c);
      }
    return c;
  }
  addPond(x, z, r, depth, water = -0.3) { this.ponds.push({ x, z, r, depth, water }); }
  addHole(x0, z0, x1, z1) { this.holes.push({ x0, z0, x1, z1 }); }
  addWaterZone(x0, z0, x1, z1, level, floor) { this.waterZones.push({ x0, z0, x1, z1, level, floor }); }

  // ---------- ground ----------
  groundHeight(x, z) {
    for (const h of this.holes) if (x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1) return -1000;
    let y = 0;
    for (const p of this.ponds) {
      const dx = x - p.x, dz = z - p.z, d = Math.sqrt(dx * dx + dz * dz);
      if (d < p.r) {
        const t = 1 - d / p.r;
        const s = t * t * (3 - 2 * t);
        y = Math.min(y, -p.depth * Math.min(1, s * 1.6));
      }
    }
    for (const w of this.waterZones) if (x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1) y = Math.min(y, w.floor);
    return y;
  }
  groundNormal(x, z, out) {
    const e = 0.25;
    const hL = this.groundHeight(x - e, z), hR = this.groundHeight(x + e, z);
    const hD = this.groundHeight(x, z - e), hU = this.groundHeight(x, z + e);
    out.x = hL - hR; out.y = 2 * e; out.z = hD - hU;
    const l = Math.hypot(out.x, out.y, out.z) || 1;
    out.x /= l; out.y /= l; out.z /= l;
    return out;
  }
  // water surface level at x,z or null
  waterLevel(x, z) {
    for (const p of this.ponds) {
      const dx = x - p.x, dz = z - p.z;
      if (dx * dx + dz * dz < p.r * p.r) return p.water;
    }
    for (const w of this.waterZones) if (x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1) return w.level;
    return null;
  }

  // ---------- queries ----------
  _gather(x0, z0, x1, z1) {
    this.stamp++;
    const out = this._tmp || (this._tmp = []);
    out.length = 0;
    for (let gx = Math.floor(x0 / CELL); gx <= Math.floor(x1 / CELL); gx++)
      for (let gz = Math.floor(z0 / CELL); gz <= Math.floor(z1 / CELL); gz++) {
        const arr = this.grid.get(gx * 100003 + gz);
        if (!arr) continue;
        for (const c of arr) if (c.mark !== this.stamp) { c.mark = this.stamp; out.push(c); }
      }
    return out;
  }

  // closest point on collider to p (writes into out). returns true if p is inside
  closestPoint(c, px, py, pz, out) {
    if (c.type === 'box') {
      const dx = px - c.c[0], dy = py - c.c[1], dz = pz - c.c[2];
      // to local
      let lx = dx * c.cos - dz * c.sin;
      let lz = dx * c.sin + dz * c.cos;
      let ly = dy;
      const [hx, hy, hz] = c.h;
      const inside = Math.abs(lx) <= hx && Math.abs(ly) <= hy && Math.abs(lz) <= hz;
      if (inside) {
        // push to nearest face
        const fx = hx - Math.abs(lx), fy = hy - Math.abs(ly), fz = hz - Math.abs(lz);
        if (fx <= fy && fx <= fz) lx = Math.sign(lx || 1) * hx;
        else if (fy <= fz) ly = Math.sign(ly || 1) * hy;
        else lz = Math.sign(lz || 1) * hz;
      } else {
        lx = Math.max(-hx, Math.min(hx, lx));
        ly = Math.max(-hy, Math.min(hy, ly));
        lz = Math.max(-hz, Math.min(hz, lz));
      }
      // back to world (inverse rotation)
      out.x = c.c[0] + lx * c.cos + lz * c.sin;
      out.y = c.c[1] + ly;
      out.z = c.c[2] - lx * c.sin + lz * c.cos;
      return inside;
    }
    if (c.type === 'cyl') {
      const dx = px - c.x, dz = pz - c.z;
      const d = Math.sqrt(dx * dx + dz * dz) || 1e-6;
      const inR = d <= c.r, inY = py >= c.y0 && py <= c.y1;
      if (inR && inY) {
        const side = c.r - d, top = c.y1 - py, bot = py - c.y0;
        if (side <= top && side <= bot) { out.x = c.x + dx / d * c.r; out.y = py; out.z = c.z + dz / d * c.r; }
        else if (top < bot) { out.x = px; out.y = c.y1; out.z = pz; }
        else { out.x = px; out.y = c.y0; out.z = pz; }
        return true;
      }
      const rr = Math.min(d, c.r);
      out.x = c.x + dx / d * rr; out.z = c.z + dz / d * rr;
      out.y = Math.max(c.y0, Math.min(c.y1, py));
      return false;
    }
    if (c.type === 'bar') {
      const ax = c.a[0], ay = c.a[1], az = c.a[2];
      const bx = c.b[0] - ax, by = c.b[1] - ay, bz = c.b[2] - az;
      const l2 = bx * bx + by * by + bz * bz;
      let t = ((px - ax) * bx + (py - ay) * by + (pz - az) * bz) / l2;
      t = Math.max(0, Math.min(1, t));
      const cx = ax + bx * t, cy = ay + by * t, cz = az + bz * t;
      const dx = px - cx, dy = py - cy, dz = pz - cz;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      const rr = Math.min(d, c.r);
      out.x = cx + dx / d * rr; out.y = cy + dy / d * rr; out.z = cz + dz / d * rr;
      if (d < c.r) { out.x = cx + dx / d * c.r; out.y = cy + dy / d * c.r; out.z = cz + dz / d * c.r; return true; }
      return false;
    }
    // sphere
    const dx = px - c.c[0], dy = py - c.c[1], dz = pz - c.c[2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
    out.x = c.c[0] + dx / d * c.r; out.y = c.c[1] + dy / d * c.r; out.z = c.c[2] + dz / d * c.r;
    return d < c.r;
  }

  /**
   * Push a sphere out of all geometry. Mutates p ({x,y,z}).
   * Returns contact info: { hit, nx,ny,nz (avg normal), collider, ground, mat, steep }
   */
  resolveSphere(p, r, info, skipGround = false) {
    info = info || {};
    info.hit = false; info.nx = 0; info.ny = 0; info.nz = 0; info.collider = null; info.ground = false; info.mat = null; info.depth = 0; info.climb = false; info.branch = false;
    const q = this._q || (this._q = { x: 0, y: 0, z: 0 });
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      const list = this._gather(p.x - r, p.z - r, p.x + r, p.z + r);
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (c.off) continue;
        const a = c.aabb;
        if (p.x + r < a[0] || p.x - r > a[3] || p.y + r < a[1] || p.y - r > a[4] || p.z + r < a[2] || p.z - r > a[5]) continue;
        const inside = this.closestPoint(c, p.x, p.y, p.z, q);
        let dx = p.x - q.x, dy = p.y - q.y, dz = p.z - q.z;
        let d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (!inside && d >= r) continue;
        let nx, ny, nz, pen;
        if (inside) { // center inside the solid: push along the face direction
          nx = -dx; ny = -dy; nz = -dz; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; pen = d + r;
        } else { nx = dx / (d || 1); ny = dy / (d || 1); nz = dz / (d || 1); pen = r - d; }
        p.x += nx * pen; p.y += ny * pen; p.z += nz * pen;
        info.hit = true; info.nx += nx; info.ny += ny; info.nz += nz; info.collider = c; info.mat = c.mat; info.depth = Math.max(info.depth, pen);
        if (c.climb) info.climb = true;
        if (c.branch) info.branch = true;
        moved = true;
      }
      if (!moved) break;
    }
    if (!skipGround) {
      const gh = this.groundHeight(p.x, p.z);
      if (p.y - r < gh && p.y > gh - 1.6) {
        const n = this._gn || (this._gn = { x: 0, y: 1, z: 0 });
        this.groundNormal(p.x, p.z, n);
        const pen = gh - (p.y - r);
        p.y = gh + r;
        info.hit = true; info.ground = true; info.nx += n.x; info.ny += n.y; info.nz += n.z;
        info.mat = info.mat || (gh < -0.05 ? 'sand' : 'grass'); info.depth = Math.max(info.depth, pen);
      }
    }
    if (info.hit) {
      const l = Math.hypot(info.nx, info.ny, info.nz) || 1;
      info.nx /= l; info.ny /= l; info.nz /= l;
      info.steep = info.ny < 0.55;
    }
    return info;
  }

  // Does sphere overlap any geometry (with small margin)? cheap test
  overlaps(p, r) {
    const t = this._ot || (this._ot = { x: 0, y: 0, z: 0 });
    t.x = p.x; t.y = p.y; t.z = p.z;
    const info = this.resolveSphere(t, r, this._oinfo || (this._oinfo = {}));
    return info.hit ? info : null;
  }

  // Raycast against colliders + ground. dir must be normalized. Returns {dist, nx,ny,nz, collider} or null
  raycast(ox, oy, oz, dx, dy, dz, maxDist, ignoreGround = false) {
    let best = maxDist, bestC = null, bn = [0, 1, 0];
    const steps = Math.ceil(maxDist / (CELL * 0.5));
    this.stamp++;
    const st = this.stamp;
    const cand = [];
    for (let s = 0; s <= steps; s++) {
      const t = Math.min(maxDist, s * CELL * 0.5);
      const x = ox + dx * t, z = oz + dz * t;
      for (let ax = -1; ax <= 1; ax++) for (let az = -1; az <= 1; az++) {
        const arr = this.grid.get((Math.floor(x / CELL) + ax) * 100003 + Math.floor(z / CELL) + az);
        if (!arr) continue;
        for (const c of arr) if (c.mark !== st) { c.mark = st; cand.push(c); }
      }
    }
    for (const c of cand) {
      if (c.off || c.noRay) continue;
      const r = this._rayCollider(c, ox, oy, oz, dx, dy, dz, best);
      if (r && r.t < best) { best = r.t; bestC = c; bn = r.n; }
    }
    if (!ignoreGround) {
      // march the ground
      const stepLen = 0.5;
      for (let t = 0; t < best; t += stepLen) {
        const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
        const gh = this.groundHeight(x, z);
        if (y < gh && y > gh - 1.6 && gh > -100) { best = t; bestC = null; bn = [0, 1, 0]; break; }
      }
    }
    if (best >= maxDist) return null;
    return { dist: best, nx: bn[0], ny: bn[1], nz: bn[2], collider: bestC };
  }
  _rayCollider(c, ox, oy, oz, dx, dy, dz, maxT) {
    if (c.type === 'box') {
      const px = ox - c.c[0], py = oy - c.c[1], pz = oz - c.c[2];
      const lox = px * c.cos - pz * c.sin, loz = px * c.sin + pz * c.cos, loy = py;
      const ldx = dx * c.cos - dz * c.sin, ldz = dx * c.sin + dz * c.cos, ldy = dy;
      let tmin = 0, tmax = maxT, axis = -1, sgn = 1;
      const o = [lox, loy, loz], d = [ldx, ldy, ldz];
      for (let i = 0; i < 3; i++) {
        if (Math.abs(d[i]) < 1e-8) { if (Math.abs(o[i]) > c.h[i]) return null; continue; }
        let t1 = (-c.h[i] - o[i]) / d[i], t2 = (c.h[i] - o[i]) / d[i];
        let s = -1;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; s = 1; }
        if (t1 > tmin) { tmin = t1; axis = i; sgn = s; }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) return null;
      }
      if (axis < 0) return null; // origin inside
      const ln = [0, 0, 0]; ln[axis] = sgn;
      const n = [ln[0] * c.cos + ln[2] * c.sin, ln[1], -ln[0] * c.sin + ln[2] * c.cos];
      return { t: tmin, n };
    }
    if (c.type === 'cyl') {
      const px = ox - c.x, pz = oz - c.z;
      const a = dx * dx + dz * dz, b = 2 * (px * dx + pz * dz), cc = px * px + pz * pz - c.r * c.r;
      if (a < 1e-8) return null;
      const disc = b * b - 4 * a * cc;
      if (disc < 0) return null;
      const t = (-b - Math.sqrt(disc)) / (2 * a);
      if (t < 0 || t > maxT) return null;
      const y = oy + dy * t;
      if (y < c.y0 || y > c.y1) return null;
      const hx = px + dx * t, hz = pz + dz * t;
      return { t, n: [hx / c.r, 0, hz / c.r] };
    }
    // sphere / bar: approximate with sphere test against closest segment point
    const ctr = c.type === 'sphere' ? c.c : [(c.a[0] + c.b[0]) / 2, (c.a[1] + c.b[1]) / 2, (c.a[2] + c.b[2]) / 2];
    const rad = c.type === 'sphere' ? c.r : c.r + 0.05;
    if (c.type === 'bar') {
      // sample along ray for bars (thin) - coarse but fine for LOS
      return null;
    }
    const px = ox - ctr[0], py = oy - ctr[1], pz = oz - ctr[2];
    const b = px * dx + py * dy + pz * dz, cc = px * px + py * py + pz * pz - rad * rad;
    const disc = b * b - cc;
    if (disc < 0) return null;
    const t = -b - Math.sqrt(disc);
    if (t < 0 || t > maxT) return null;
    return { t, n: [(px + dx * t) / rad, (py + dy * t) / rad, (pz + dz * t) / rad] };
  }

  // Line of sight test
  visible(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const d = Math.hypot(dx, dy, dz);
    if (d < 0.01) return true;
    const hit = this.raycast(ax, ay, az, dx / d, dy / d, dz / d, d - 0.3);
    return !hit;
  }

  // ---------- dynamic pushable props ----------
  addDynamic(body) {
    // body: {pos:{x,y,z}, vel:{x,y,z}, r, mass, mesh, bounce, kind}
    body.vel = body.vel || { x: 0, y: 0, z: 0 };
    body.id = this.dynamics.length;
    body.sleep = 0;
    this.dynamics.push(body);
    return body;
  }
  stepDynamics(dt) {
    const info = this._dinfo || (this._dinfo = {});
    for (const b of this.dynamics) {
      if (b.held) continue;
      const v = b.vel;
      const speed2 = v.x * v.x + v.y * v.y + v.z * v.z;
      if (speed2 < 0.0004 && b.sleep > 30) continue;
      v.y -= 9.8 * dt;
      // buoyancy
      const wl = this.waterLevel(b.pos.x, b.pos.z);
      if (wl !== null && b.pos.y < wl + b.r * 0.3) { v.y += 14 * dt * (b.float || 1); v.x *= 0.98; v.z *= 0.98; v.y *= 0.95; }
      b.pos.x += v.x * dt; b.pos.y += v.y * dt; b.pos.z += v.z * dt;
      this.resolveSphere(b.pos, b.r, info);
      if (info.hit) {
        const vn = v.x * info.nx + v.y * info.ny + v.z * info.nz;
        if (vn < 0) {
          const bounce = (b.bounce || 0.3);
          v.x -= (1 + bounce) * vn * info.nx; v.y -= (1 + bounce) * vn * info.ny; v.z -= (1 + bounce) * vn * info.nz;
        }
        const fr = info.ny > 0.5 ? (b.rolling ? 0.995 : 0.9) : 0.98;
        v.x *= fr; v.z *= fr;
      }
      // body-body
      for (const o of this.dynamics) {
        if (o === b || o.held) continue;
        const dx = b.pos.x - o.pos.x, dy = b.pos.y - o.pos.y, dz = b.pos.z - o.pos.z;
        const rr = b.r + o.r, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < rr * rr && d2 > 1e-6) {
          const d = Math.sqrt(d2), pen = (rr - d) * 0.5;
          const nx = dx / d, ny = dy / d, nz = dz / d;
          b.pos.x += nx * pen; b.pos.y += ny * pen; b.pos.z += nz * pen;
          o.pos.x -= nx * pen; o.pos.y -= ny * pen; o.pos.z -= nz * pen;
          const rel = (v.x - o.vel.x) * nx + (v.y - o.vel.y) * ny + (v.z - o.vel.z) * nz;
          if (rel < 0) {
            const mt = b.mass + o.mass;
            const j = -1.4 * rel;
            v.x += nx * j * o.mass / mt; v.y += ny * j * o.mass / mt; v.z += nz * j * o.mass / mt;
            o.vel.x -= nx * j * b.mass / mt; o.vel.y -= ny * j * b.mass / mt; o.vel.z -= nz * j * b.mass / mt;
            o.sleep = 0;
          }
        }
      }
      if (b.pos.y < -60) { b.pos.x = b.home.x; b.pos.y = b.home.y; b.pos.z = b.home.z; v.x = v.y = v.z = 0; }
      b.sleep = speed2 < 0.0004 ? b.sleep + 1 : 0;
    }
  }
  // Push a sphere (player body / hand) against dynamic bodies. Returns total push-back.
  pushDynamics(p, r, vel, strength, out) {
    let hitAny = null;
    for (const b of this.dynamics) {
      const dx = b.pos.x - p.x, dy = b.pos.y - p.y, dz = b.pos.z - p.z;
      const rr = b.r + r, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= rr * rr || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, nz = dz / d, pen = rr - d;
      const ratio = Math.min(1, strength / (b.mass));
      // move the body by ratio, push the player back by rest
      b.pos.x += nx * pen * ratio; b.pos.y += ny * pen * ratio * 0.5; b.pos.z += nz * pen * ratio;
      p.x -= nx * pen * (1 - ratio); p.y -= ny * pen * (1 - ratio); p.z -= nz * pen * (1 - ratio);
      const vn = vel ? vel.x * nx + vel.y * ny + vel.z * nz : 0;
      if (vn > 0) { b.vel.x += nx * vn * ratio * 1.2; b.vel.y += Math.max(0, ny) * vn * ratio + 0.5 * ratio * vn * 0.2; b.vel.z += nz * vn * ratio * 1.2; }
      b.sleep = 0;
      hitAny = b;
      if (out) { out.body = b; out.ratio = ratio; }
    }
    return hitAny;
  }
}
