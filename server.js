// ZOOMORPH: ZOO ESCAPE - Express + Socket.IO server (Render Web Service)
'use strict';
const path = require('path');
const fs = require('fs');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

const PORT = parseInt(process.env.PORT || '3000', 10);
const MAX_PLAYERS = parseInt(process.env.MAX_PLAYERS_PER_ROOM || '10', 10);
const LEADERBOARD_FILE = process.env.LEADERBOARD_FILE || path.join(__dirname, 'data', 'leaderboard.json');
const MODES = ['escape', 'hideseek', 'chaos', 'timetrial', 'infection'];

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CORS_ORIGIN || '*' },
  pingInterval: 10000,
  pingTimeout: 20000,
  maxHttpBufferSize: 64 * 1024,
});

// ---------- static files ----------
app.disable('x-powered-by');
app.use((req, res, next) => {
  // Needed so the page can request immersive-vr inside some embedded contexts
  res.setHeader('Permissions-Policy', 'xr-spatial-tracking=(self)');
  next();
});
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules', 'three'), { maxAge: '7d' }));
app.use(express.static(path.join(__dirname, 'public'), { maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));
app.use(express.json({ limit: '8kb' }));

app.get('/health', (req, res) => res.json({ ok: true, rooms: rooms.size, players: io.engine.clientsCount, uptime: process.uptime() }));
app.get('/api/leaderboard', (req, res) => res.json(leaderboard));
app.get('/api/rooms/:code', (req, res) => {
  const r = rooms.get(String(req.params.code || '').toUpperCase());
  if (!r) return res.status(404).json({ exists: false });
  res.json({ exists: true, mode: r.mode, players: Object.keys(r.players).length, state: r.state });
});

// ---------- leaderboard (best times per mode) ----------
let leaderboard = { escape: [], timetrial: [], hideseek: [], infection: [] };
try {
  if (fs.existsSync(LEADERBOARD_FILE)) leaderboard = Object.assign(leaderboard, JSON.parse(fs.readFileSync(LEADERBOARD_FILE, 'utf8')));
} catch (e) { console.warn('Leaderboard load failed:', e.message); }
let lbDirty = false;
setInterval(() => {
  if (!lbDirty) return;
  lbDirty = false;
  try {
    fs.mkdirSync(path.dirname(LEADERBOARD_FILE), { recursive: true });
    fs.writeFileSync(LEADERBOARD_FILE, JSON.stringify(leaderboard));
  } catch (e) { console.warn('Leaderboard save failed:', e.message); }
}, 15000);

function submitScore(mode, name, timeSec, extra) {
  if (!leaderboard[mode]) return;
  const t = Number(timeSec);
  if (!isFinite(t) || t < 8 || t > 3600) return; // sanity limits
  leaderboard[mode].push({ name: cleanName(name), time: Math.round(t * 10) / 10, animal: String(extra && extra.animal || '').slice(0, 16), goldens: Math.max(0, Math.min(99, (extra && extra.goldens) | 0)), date: Date.now() });
  leaderboard[mode].sort((a, b) => a.time - b.time);
  leaderboard[mode] = leaderboard[mode].slice(0, 20);
  lbDirty = true;
}

// ---------- rooms ----------
const rooms = new Map();
function cleanName(n) {
  return String(n || 'Player').replace(/[<>&"'`]/g, '').trim().slice(0, 16) || 'Player';
}
function makeCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let c;
  do { c = ''; for (let i = 0; i < 4; i++) c += A[Math.floor(Math.random() * A.length)]; } while (rooms.has(c));
  return c;
}
function roomSummary(r) {
  return { code: r.code, hostId: r.hostId, mode: r.mode, state: r.state, players: r.players, round: r.round };
}
function leaveRoom(socket) {
  const code = socket.data.room;
  if (!code) return;
  const r = rooms.get(code);
  socket.leave(code);
  socket.data.room = null;
  if (!r) return;
  delete r.players[socket.id];
  socket.to(code).emit('playerLeft', { id: socket.id });
  const ids = Object.keys(r.players);
  if (ids.length === 0) { rooms.delete(code); return; }
  if (r.hostId === socket.id) {
    r.hostId = ids[0];
    io.to(code).emit('hostChanged', { hostId: r.hostId });
  }
  io.to(code).emit('roomUpdate', roomSummary(r));
}

function startRound(r) {
  const ids = Object.keys(r.players);
  const roles = {};
  ids.forEach(id => { roles[id] = 'hider'; r.players[id].team = 'animal'; r.players[id].caught = false; r.players[id].escaped = false; });
  if (r.mode === 'hideseek' && ids.length > 1) {
    const seeker = ids[Math.floor(Math.random() * ids.length)];
    roles[seeker] = 'seeker';
    r.players[seeker].team = 'owner';
  }
  r.state = 'playing';
  r.round = { roles, seed: Math.floor(Math.random() * 1e9), startTime: Date.now(), mode: r.mode };
  io.to(r.code).emit('roundStart', r.round);
  io.to(r.code).emit('roomUpdate', roomSummary(r));
}

function checkRoundEnd(r) {
  if (r.state !== 'playing') return;
  const ps = Object.values(r.players);
  const hiders = ps.filter(p => p.team === 'animal');
  const active = hiders.filter(p => !p.caught && !p.escaped);
  let end = null;
  if (r.mode === 'hideseek' || r.mode === 'infection') {
    if (ps.length > 0 && active.length === 0) end = { winner: 'owner', reason: 'Everyone was caught!' };
  } else if (r.mode === 'escape' || r.mode === 'timetrial') {
    if (ps.length > 0 && active.length === 0) {
      const esc = ps.filter(p => p.escaped).length;
      end = { winner: esc > 0 ? 'animals' : 'owner', reason: esc > 0 ? esc + ' player(s) escaped!' : 'Everyone ended up at the vet!' };
    }
  }
  if (end) endRound(r, end);
}
function endRound(r, end) {
  if (r.state !== 'playing') return;
  r.state = 'ended';
  const duration = (Date.now() - r.round.startTime) / 1000;
  io.to(r.code).emit('roundEnd', Object.assign({ duration, players: r.players }, end));
  io.to(r.code).emit('roomUpdate', roomSummary(r));
}

io.on('connection', (socket) => {
  socket.data.room = null;
  let lastStateAt = 0;

  socket.on('createRoom', (msg, ack) => {
    if (typeof ack !== 'function') return;
    leaveRoom(socket);
    const code = makeCode();
    const mode = MODES.includes(msg && msg.mode) ? msg.mode : 'escape';
    const r = { code, hostId: socket.id, mode, state: 'lobby', players: {}, round: null, created: Date.now() };
    r.players[socket.id] = { id: socket.id, name: cleanName(msg && msg.name), animal: 'human', hat: String(msg && msg.hat || 'none').slice(0, 16), skin: String(msg && msg.skin || 'default').slice(0, 16), team: 'animal', caught: false, escaped: false };
    rooms.set(code, r);
    socket.join(code);
    socket.data.room = code;
    ack({ ok: true, room: roomSummary(r), you: socket.id });
  });

  socket.on('joinRoom', (msg, ack) => {
    if (typeof ack !== 'function') return;
    const code = String(msg && msg.code || '').toUpperCase().trim();
    const r = rooms.get(code);
    if (!r) return ack({ ok: false, error: 'Room ' + code + ' not found' });
    if (Object.keys(r.players).length >= MAX_PLAYERS) return ack({ ok: false, error: 'Room is full' });
    leaveRoom(socket);
    const late = r.state === 'playing';
    r.players[socket.id] = { id: socket.id, name: cleanName(msg && msg.name), animal: 'human', hat: String(msg && msg.hat || 'none').slice(0, 16), skin: String(msg && msg.skin || 'default').slice(0, 16), team: late && r.mode === 'infection' ? 'animal' : 'animal', caught: false, escaped: false };
    socket.join(code);
    socket.data.room = code;
    socket.to(code).emit('playerJoined', r.players[socket.id]);
    io.to(code).emit('roomUpdate', roomSummary(r));
    ack({ ok: true, room: roomSummary(r), you: socket.id });
    if (late && r.round) socket.emit('roundStart', Object.assign({}, r.round, { roles: Object.assign({}, r.round.roles, { [socket.id]: 'hider' }) }));
  });

  socket.on('leaveRoom', () => leaveRoom(socket));

  socket.on('setMode', (mode) => {
    const r = rooms.get(socket.data.room);
    if (!r || r.hostId !== socket.id || !MODES.includes(mode)) return;
    r.mode = mode;
    io.to(r.code).emit('roomUpdate', roomSummary(r));
  });

  socket.on('startRound', () => {
    const r = rooms.get(socket.data.room);
    if (!r || r.hostId !== socket.id) return;
    startRound(r);
  });

  socket.on('backToLobby', () => {
    const r = rooms.get(socket.data.room);
    if (!r || r.hostId !== socket.id) return;
    r.state = 'lobby';
    io.to(r.code).emit('roomUpdate', roomSummary(r));
    io.to(r.code).emit('lobby');
  });

  // High-frequency player state, relayed to everyone else in the room (volatile = droppable)
  socket.on('s', (st) => {
    const code = socket.data.room;
    if (!code || !st || typeof st !== 'object') return;
    const now = Date.now();
    if (now - lastStateAt < 30) return; // rate limit ~33Hz
    lastStateAt = now;
    const r = rooms.get(code);
    if (r && r.players[socket.id] && typeof st.a === 'string') r.players[socket.id].animal = st.a.slice(0, 16);
    st.id = socket.id;
    socket.to(code).volatile.emit('s', st);
  });

  // Host-simulated world (owner AI + NPC animals)
  socket.on('w', (ws) => {
    const r = rooms.get(socket.data.room);
    if (!r || r.hostId !== socket.id || !ws) return;
    socket.to(r.code).volatile.emit('w', ws);
  });

  // Generic gameplay events (beams, transforms, throws, noises, emotes...)
  const ALLOWED_EVENTS = new Set(['shoot', 'transform', 'throw', 'noise', 'roar', 'emote', 'golden', 'steal', 'tag', 'ability', 'push', 'chat']);
  socket.on('ev', (ev) => {
    const code = socket.data.room;
    if (!code || !ev || !ALLOWED_EVENTS.has(ev.t)) return;
    if (ev.t === 'chat') ev.msg = String(ev.msg || '').replace(/[<>]/g, '').slice(0, 80);
    ev.from = socket.id;
    socket.to(code).emit('ev', ev);
  });

  // Authoritative-ish status changes
  socket.on('caught', (msg) => {
    const r = rooms.get(socket.data.room);
    if (!r || r.state !== 'playing') return;
    const target = msg && msg.id;
    const p = r.players[target];
    if (!p || p.caught || p.escaped) return;
    // Only the host (AI owner) or a player on the owner team can catch someone
    const catcher = r.players[socket.id];
    if (socket.id !== r.hostId && (!catcher || catcher.team !== 'owner')) return;
    if (r.mode === 'infection') { p.team = 'owner'; p.caught = true; }
    else p.caught = true;
    io.to(r.code).emit('playerCaught', { id: target, by: (msg && msg.by) || socket.id, mode: r.mode });
    io.to(r.code).emit('roomUpdate', roomSummary(r));
    checkRoundEnd(r);
  });

  socket.on('escaped', (msg) => {
    const r = rooms.get(socket.data.room);
    if (!r || r.state !== 'playing') return;
    const p = r.players[socket.id];
    if (!p || p.caught || p.escaped || p.team !== 'animal') return;
    p.escaped = true;
    const t = (Date.now() - r.round.startTime) / 1000;
    submitScore(r.mode, p.name, t, msg);
    io.to(r.code).emit('playerEscaped', { id: socket.id, time: t });
    io.to(r.code).emit('roomUpdate', roomSummary(r));
    checkRoundEnd(r);
  });

  socket.on('timeUp', () => {
    const r = rooms.get(socket.data.room);
    if (!r || r.hostId !== socket.id || r.state !== 'playing') return;
    if (r.mode === 'hideseek' || r.mode === 'infection') endRound(r, { winner: 'animals', reason: 'The hiders survived until time ran out!' });
    else endRound(r, { winner: 'owner', reason: 'Time is up! The zoo closed with you inside.' });
  });

  socket.on('soloScore', (msg) => {
    if (!msg) return;
    submitScore(msg.mode, msg.name, msg.time, msg);
  });

  socket.on('disconnect', () => leaveRoom(socket));
});

// Clean up abandoned rooms
setInterval(() => {
  const now = Date.now();
  for (const [code, r] of rooms) {
    if (Object.keys(r.players).length === 0 || now - r.created > 12 * 3600 * 1000) rooms.delete(code);
  }
}, 60000);

server.listen(PORT, () => console.log(`ZOOMORPH server listening on port ${PORT}`));

module.exports = { server, io };
