// Procedural canvas textures (no external image files needed)
import * as THREE from 'three';

const cache = new Map();
function rand(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function make(key, size, draw, repeat = 1) {
  const k = key + ':' + repeat;
  if (cache.has(k)) return cache.get(k);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(k, t);
  return t;
}

export const Tex = {
  grass(rep = 40) {
    return make('grass', 256, (g, s) => {
      const r = rand(7);
      g.fillStyle = '#5cae3c'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 2600; i++) {
        const h = 90 + r() * 30, l = 32 + r() * 22;
        g.fillStyle = `hsl(${h},55%,${l}%)`;
        g.fillRect(r() * s, r() * s, 1 + r() * 2, 2 + r() * 5);
      }
    }, rep);
  },
  path(rep = 1) {
    return make('path', 256, (g, s) => {
      const r = rand(3);
      g.fillStyle = '#b79c78'; g.fillRect(0, 0, s, s);
      const n = 6, w = s / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const off = (y % 2) * w / 2;
        const l = 62 + r() * 14;
        g.fillStyle = `hsl(${28 + r() * 10},30%,${l}%)`;
        g.beginPath();
        g.roundRect ? g.roundRect(x * w + off + 3, y * w + 3, w - 6, w - 6, 8) : g.rect(x * w + off + 3, y * w + 3, w - 6, w - 6);
        g.fill();
      }
      for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(80,60,40,${r() * 0.15})`; g.fillRect(r() * s, r() * s, 2, 2); }
    }, rep);
  },
  sand(rep = 8) {
    return make('sand', 128, (g, s) => {
      const r = rand(11);
      g.fillStyle = '#e2c98f'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 1500; i++) { g.fillStyle = `hsl(42,50%,${60 + r() * 25}%)`; g.fillRect(r() * s, r() * s, 1, 1); }
    }, rep);
  },
  savanna(rep = 10) {
    return make('savanna', 256, (g, s) => {
      const r = rand(13);
      g.fillStyle = '#c9b45a'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 2600; i++) { g.fillStyle = `hsl(${45 + r() * 25},${45 + r() * 20}%,${40 + r() * 25}%)`; g.fillRect(r() * s, r() * s, 1, 3 + r() * 4); }
    }, rep);
  },
  ice(rep = 6) {
    return make('ice', 128, (g, s) => {
      const r = rand(17);
      g.fillStyle = '#e8f6ff'; g.fillRect(0, 0, s, s);
      g.strokeStyle = 'rgba(150,200,230,0.5)';
      for (let i = 0; i < 30; i++) { g.beginPath(); g.moveTo(r() * s, r() * s); g.lineTo(r() * s, r() * s); g.stroke(); }
    }, rep);
  },
  wood(rep = 1) {
    return make('wood', 128, (g, s) => {
      const r = rand(23);
      g.fillStyle = '#9a6a3c'; g.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 16) {
        g.fillStyle = `hsl(28,45%,${30 + r() * 12}%)`; g.fillRect(0, y, s, 14);
        g.fillStyle = 'rgba(40,20,5,0.5)'; g.fillRect(0, y + 14, s, 2);
        for (let i = 0; i < 10; i++) { g.fillStyle = 'rgba(60,30,10,0.25)'; g.fillRect(r() * s, y + r() * 14, 20 + r() * 40, 1); }
      }
    }, rep);
  },
  brick(rep = 1) {
    return make('brick', 128, (g, s) => {
      const r = rand(29);
      g.fillStyle = '#d8cfc0'; g.fillRect(0, 0, s, s);
      const bh = 16, bw = 32;
      for (let y = 0; y < s / bh; y++) for (let x = -1; x < s / bw + 1; x++) {
        g.fillStyle = `hsl(${12 + r() * 10},${45 + r() * 15}%,${45 + r() * 12}%)`;
        g.fillRect(x * bw + (y % 2) * bw / 2 + 1, y * bh + 1, bw - 2, bh - 2);
      }
    }, rep);
  },
  stripes() {
    return make('zebra', 256, (g, s) => {
      const r = rand(31);
      g.fillStyle = '#f7f7f2'; g.fillRect(0, 0, s, s);
      g.fillStyle = '#151515';
      for (let i = 0; i < 18; i++) {
        const x = i * s / 18 + r() * 4;
        g.beginPath(); g.moveTo(x, 0);
        for (let y = 0; y <= s; y += 16) g.lineTo(x + Math.sin(y * 0.03 + i) * 6, y);
        for (let y = s; y >= 0; y -= 16) g.lineTo(x + 6 + r() * 3 + Math.sin(y * 0.03 + i) * 6, y);
        g.fill();
      }
    });
  },
  spots() {
    return make('giraffe', 256, (g, s) => {
      const r = rand(37);
      g.fillStyle = '#f5e3b5'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `hsl(${25 + r() * 8},70%,${35 + r() * 8}%)`;
        const x = r() * s, y = r() * s, w = 18 + r() * 18;
        g.beginPath();
        for (let a = 0; a < 6; a++) { const ang = a / 6 * Math.PI * 2 + r() * 0.4; g.lineTo(x + Math.cos(ang) * w * (0.7 + r() * 0.3), y + Math.sin(ang) * w * (0.7 + r() * 0.3)); }
        g.fill();
      }
    });
  },
  shell() {
    return make('shell', 256, (g, s) => {
      g.fillStyle = '#4d6b2c'; g.fillRect(0, 0, s, s);
      g.strokeStyle = '#2d3f17'; g.lineWidth = 6;
      const R = 34;
      for (let y = -1; y < 6; y++) for (let x = -1; x < 6; x++) {
        const cx = x * R * 1.5, cy = y * R * 1.73 + (x % 2) * R * 0.86;
        g.fillStyle = `hsl(${80 + (x * y) % 10},40%,${30 + ((x + y) % 3) * 4}%)`;
        g.beginPath();
        for (let a = 0; a < 6; a++) g.lineTo(cx + Math.cos(a * Math.PI / 3) * R, cy + Math.sin(a * Math.PI / 3) * R);
        g.closePath(); g.fill(); g.stroke();
      }
    });
  },
  scales() {
    return make('scales', 128, (g, s) => {
      g.fillStyle = '#4f7a3a'; g.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 10) for (let x = 0; x < s; x += 10) {
        g.fillStyle = `hsl(100,35%,${24 + ((x + y) % 30) / 3}%)`;
        g.beginPath(); g.arc(x + (y % 20 ? 5 : 0), y, 5, 0, Math.PI); g.fill();
      }
    });
  },
  fur(color = '#3a3a3a', seed = 41) {
    return make('fur' + color, 128, (g, s) => {
      const r = rand(seed);
      g.fillStyle = color; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.12})`; g.fillRect(r() * s, r() * s, 1, 2 + r() * 3); }
    });
  },
  tile(rep = 4) {
    return make('tile', 128, (g, s) => {
      g.fillStyle = '#e9eef0'; g.fillRect(0, 0, s, s);
      g.strokeStyle = '#b8c4c8'; g.lineWidth = 2;
      for (let i = 0; i <= s; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); }
    }, rep);
  },
  concrete(rep = 2) {
    return make('concrete', 128, (g, s) => {
      const r = rand(51);
      g.fillStyle = '#8d8d88'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${r() < 0.5 ? 255 : 0},${r() < 0.5 ? 255 : 0},${r() < 0.5 ? 255 : 0},0.05)`; g.fillRect(r() * s, r() * s, 2, 2); }
      g.strokeStyle = 'rgba(40,40,40,0.4)'; g.strokeRect(0, 0, s, s);
    }, rep);
  },
  awning() {
    return make('awning', 128, (g, s) => {
      for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#e53935'; g.fillRect(i * s / 8, 0, s / 8, s); }
    });
  },
};

// Text sign texture
export function signTexture(text, opts = {}) {
  const w = opts.w || 512, h = opts.h || 128;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = opts.bg || '#2e7d32';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = opts.border || '#fff3c4'; g.lineWidth = 10; g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = opts.fg || '#fff8e1';
  g.font = `bold ${opts.size || 64}px "Trebuchet MS", "Arial Rounded MT Bold", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = String(text).split('\n');
  lines.forEach((ln, i) => g.fillText(ln, w / 2, h / 2 + (i - (lines.length - 1) / 2) * (opts.size || 64) * 1.05));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
