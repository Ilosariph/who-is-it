import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { CODE_LEN, newCode, Room } from '../server/rooms.js';
import { mulberry32 } from '../public/js/who-is-it.js';

function startedRoom() {
  const seeded = mulberry32(7);
  let first = true;
  const rng = () => (first ? ((first = false), 0) : seeded()); // first draw 0 → seat 0 starts
  const room = new Room('TEST', { rng });
  room.addPlayer('a');
  assert.equal(room.phase, 'wait');
  room.addPlayer('b');
  assert.equal(room.phase, 'play');
  return room;
}

test('newCode avoids taken codes and ambiguous characters', () => {
  const taken = new Set(['AAAA']);
  let n = 0;
  const code = newCode(taken, () => (n++ < CODE_LEN ? 0 : 0.5));
  assert.equal(code.length, CODE_LEN);
  assert.notEqual(code, 'AAAA');
  for (let i = 0; i < 200; i++) assert.match(newCode(new Set()), /^[A-HJ-NP-Z2-9]{4}$/);
});

test('only the player on turn can move', () => {
  const room = startedRoom();
  assert.equal(room.move(1, { q: 'glasses' }), false);
  assert.equal(room.move(0, 'junk'), false);
  assert.equal(room.move(0, { q: 'glasses' }), true);
  assert.equal(room.stateFor(1).myTurn, true);
  assert.equal(room.stateFor(0).myTurn, false);
});

test('rooms take two players at most; leaving forfeits', () => {
  const room = startedRoom();
  assert.equal(room.addPlayer('c'), -1);
  room.leave(0);
  assert.equal(room.phase, 'over');
  assert.equal(room.stateFor(1).winner, 'me');
  assert.equal(room.closed, true);
});

test('state hides the opponent secret until the game is over', () => {
  const room = startedRoom();
  const s0 = room.stateFor(0);
  assert.equal(s0.game.secret, room.game.secrets[0]);
  assert.equal(s0.game.oppSecret, null);
  assert.ok(!JSON.stringify(s0.game).includes('secrets'));
  room.move(0, { guess: room.game.secrets[1] });
  assert.equal(room.stateFor(1).winner, 'opp');
  assert.equal(room.stateFor(1).game.oppSecret, room.game.secrets[0]);
});

test('rematch needs both players and swaps the starter', () => {
  const room = startedRoom();
  room.phase = 'over';
  room.rematch(0);
  assert.equal(room.phase, 'over');
  room.rematch(1);
  assert.equal(room.phase, 'play');
  assert.equal(room.starter, 1);
});

// ── End to end over a real WebSocket ──

function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const queue = [];
  const waiters = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    const w = waiters.findIndex(x => x.pred(m));
    if (w >= 0) {
      queue.length = 0; // anything older is stale
      waiters.splice(w, 1)[0].resolve(m);
    } else queue.push(m);
  };
  return {
    ws,
    open: new Promise(res => { ws.onopen = res; }),
    send: m => ws.send(JSON.stringify(m)),
    next(pred) {
      const i = queue.findIndex(pred);
      if (i >= 0) return Promise.resolve(queue.splice(0, i + 1)[i]); // drop older messages
      return new Promise(resolve => waiters.push({ pred, resolve }));
    },
  };
}

test('create, join by code, play, reconnect with token', async t => {
  const port = 5600 + Math.floor(Math.random() * 300);
  const srv = spawn(process.execPath, ['server/server.js'], { env: { ...process.env, PORT: port }, stdio: 'pipe' });
  t.after(() => srv.kill());
  await new Promise(res => srv.stdout.once('data', res));

  const a = client(port);
  const b = client(port);
  t.after(() => { a.ws.close(); b.ws.close(); });
  await Promise.all([a.open, b.open]);
  a.send({ t: 'create', name: 'Alice' });
  const { code, token } = await a.next(m => m.t === 'room');
  assert.equal(code.length, CODE_LEN);
  b.send({ t: 'join', code: code.toLowerCase(), name: 'Bob' });
  await b.next(m => m.t === 'room');

  let sa = await a.next(m => m.t === 'state' && m.phase === 'play');
  let sb = await b.next(m => m.t === 'state' && m.phase === 'play');
  assert.equal(sa.opp.name, 'Bob');
  assert.notEqual(sa.myTurn, sb.myTurn);

  while (sa.phase === 'play') {
    (sa.myTurn ? a : b).send({ t: 'move', m: sa.moves < 4 ? { q: 'glasses' } : { guess: 0 } });
    sa = await a.next(m => m.t === 'state');
    sb = await b.next(m => m.t === 'state');
  }
  assert.equal(sa.phase, 'over');
  assert.notEqual(sa.winner, sb.winner);

  // Reconnect with the token gets the same seat back.
  a.ws.close();
  const a2 = client(port);
  t.after(() => a2.ws.close());
  await a2.open;
  a2.send({ t: 'join', code, token });
  await a2.next(m => m.t === 'room');
  const back = await a2.next(m => m.t === 'state');
  assert.equal(back.me.name, 'Alice');
  assert.equal(back.phase, 'over');

  // Unknown room.
  a2.send({ t: 'join', code: 'ZZZZ' });
  const err = await a2.next(m => m.t === 'error');
  assert.equal(err.gone, true);
});
