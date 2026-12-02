// Automated multiplayer server test: `npm test`
// Starts the server on a free port, connects 3 Socket.IO clients and checks rooms, relays and round flow.
process.env.PORT = process.env.TEST_PORT || '3999';
process.env.LEADERBOARD_FILE = require('path').join(require('os').tmpdir(), 'zoomorph-test-lb.json');
const { server } = require('../server.js');
const { io } = require('socket.io-client');

const URL = 'http://localhost:' + process.env.PORT;
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const once = (s, ev, ms = 3000) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout waiting for ' + ev)), ms); s.once(ev, (d) => { clearTimeout(t); res(d); }); });
const ack = (s, ev, data) => new Promise(res => s.emit(ev, data, res));
let passed = 0;
function ok(cond, msg) { if (!cond) throw new Error('FAIL: ' + msg); passed++; console.log('  ✓ ' + msg); }

(async () => {
  await wait(300);
  const a = io(URL, { transports: ['websocket'] }), b = io(URL, { transports: ['websocket'] }), c = io(URL, { transports: ['websocket'] });
  await Promise.all([once(a, 'connect'), once(b, 'connect'), once(c, 'connect')]);
  ok(true, 'three clients connected');

  const r1 = await ack(a, 'createRoom', { name: 'Alice', mode: 'escape' });
  ok(r1.ok && /^[A-Z]{4}$/.test(r1.room.code), 'room created with 4 letter code ' + r1.room.code);
  const code = r1.room.code;
  const bad = await ack(b, 'joinRoom', { code: 'ZZZZ', name: 'Bob' });
  ok(!bad.ok, 'joining a missing room fails');
  const upd = once(a, 'roomUpdate');
  const r2 = await ack(b, 'joinRoom', { code: code.toLowerCase(), name: 'Bob<script>' });
  ok(r2.ok && Object.keys(r2.room.players).length === 2, 'second player joined (case-insensitive code)');
  ok(!r2.room.players[b.id].name.includes('<'), 'names are sanitized');
  await upd;
  const r3 = await ack(c, 'joinRoom', { code, name: 'Cara' });
  ok(r3.ok && r3.room.hostId === a.id, 'third player joined, host is creator');

  // REST endpoint
  const info = await (await fetch(URL + '/api/rooms/' + code)).json();
  ok(info.exists && info.players === 3, 'GET /api/rooms/:code works');
  const health = await (await fetch(URL + '/health')).json();
  ok(health.ok, 'GET /health works');

  // state relay
  const got = once(b, 's');
  a.emit('s', { p: [1, 2, 3], h: [1, 3.6, 3], a: 'zebra' });
  const st = await got;
  ok(st.id === a.id && st.a === 'zebra' && st.p[0] === 1, 'player state relayed to others with sender id');
  // only host can send world
  const gotW = once(c, 'w');
  a.emit('w', { o: { p: [0, 0, 0] }, n: [] });
  ok((await gotW).o, 'host world state relayed');
  let leaked = false; a.once('w', () => { leaked = true; });
  b.emit('w', { o: {} });
  await wait(200);
  ok(!leaked, 'non-host world state is ignored');
  // events
  const gotEv = once(c, 'ev');
  b.emit('ev', { t: 'transform', a: 'lion', p: [0, 0, 0] });
  const ev = await gotEv;
  ok(ev.t === 'transform' && ev.from === b.id, 'gameplay events relayed');
  let badEv = false; c.once('ev', (e) => { if (e.t === 'hack') badEv = true; });
  b.emit('ev', { t: 'hack' });
  await wait(150);
  ok(!badEv, 'unknown event types are dropped');

  // mode + round
  b.emit('setMode', 'chaos'); await wait(100);
  ok((await (await fetch(URL + '/api/rooms/' + code)).json()).mode === 'escape', 'non-host cannot change mode');
  a.emit('setMode', 'infection');
  await wait(100);
  const rs = once(b, 'roundStart');
  a.emit('startRound');
  const round = await rs;
  ok(round.mode === 'infection' && Object.keys(round.roles).length === 3, 'round started for all players');

  // caught validation: a normal player cannot catch
  let caughtLeak = false; a.once('playerCaught', () => { caughtLeak = true; });
  c.emit('caught', { id: b.id }); await wait(150);
  ok(!caughtLeak, 'non-host animal cannot catch players');
  // host (AI owner) catches b -> b joins owner team in infection
  const pc = once(c, 'playerCaught');
  a.emit('caught', { id: b.id });
  const caught = await pc;
  ok(caught.id === b.id && caught.mode === 'infection', 'host catch broadcast');
  // b is now on owner team and can catch c
  const pc2 = once(a, 'playerCaught');
  b.emit('caught', { id: c.id });
  ok((await pc2).id === c.id, 'infected player can catch others');
  const pc3 = once(c, 'roundEnd');
  a.emit('caught', { id: a.id });
  const end = await pc3;
  ok(end.winner === 'owner', 'round ends when everyone is caught (owner wins)');

  // escape mode: escapes + leaderboard
  a.emit('setMode', 'escape'); await wait(80);
  const rs2 = once(a, 'roundStart'); a.emit('startRound'); await rs2;
  await wait(50);
  const pe = once(a, 'playerEscaped');
  // pretend some time passed (server ignores times < 8 s for the leaderboard but still counts the escape)
  b.emit('escaped', { animal: 'zebra', goldens: 1 });
  ok((await pe).id === b.id, 'escape broadcast');
  const re = once(a, 'roundEnd');
  a.emit('caught', { id: a.id }); a.emit('caught', { id: c.id });
  const end2 = await re;
  ok(end2.winner === 'animals', 'round ends with animals winning when someone escaped');

  // host migration
  const hc = once(b, 'hostChanged');
  a.disconnect();
  const h = await hc;
  ok(h.hostId === b.id || h.hostId === c.id, 'host migrates when host leaves');

  // leaderboard endpoint
  const lb = await (await fetch(URL + '/api/leaderboard')).json();
  ok(Array.isArray(lb.escape), 'leaderboard endpoint returns data');

  b.disconnect(); c.disconnect();
  console.log(`\nAll ${passed} multiplayer checks passed.`);
  server.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
