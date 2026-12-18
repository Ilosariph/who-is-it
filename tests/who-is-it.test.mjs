import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  aiMove, applyMove, candidates, hashSeed, makeRoster, mulberry32, newGame, outcome, QUESTION, QUESTIONS,
  ROSTER_SIZE, turnOf, viewFor,
} from '../public/js/who-is-it.js';

const rngFor = s => mulberry32(hashSeed(s));
const key = c => QUESTIONS.map(q => +q.test(c)).join('');

test('same seed deals the same game', () => {
  assert.deepEqual(newGame(0, rngFor('x')), newGame(0, rngFor('x')));
  assert.notDeepEqual(newGame(0, rngFor('x')).roster, newGame(0, rngFor('y')).roster);
});

test('rosters: 24 unique names, all characters tellable apart, no useless question', () => {
  for (let s = 0; s < 50; s++) {
    const roster = makeRoster(rngFor(`r${s}`));
    assert.equal(roster.length, ROSTER_SIZE);
    assert.equal(new Set(roster.map(c => c.name)).size, ROSTER_SIZE);
    assert.equal(new Set(roster.map(key)).size, ROSTER_SIZE);
    for (const q of QUESTIONS) {
      const yes = roster.filter(q.test).length;
      assert.ok(yes >= 2 && yes <= ROSTER_SIZE - 2, q.id);
    }
    for (const c of roster) {
      if (c.length === 'bald') assert.equal(c.hat, -1);
      if (c.gender === 'woman') assert.equal(c.facial, 'none');
    }
  }
});

test('secrets differ; answers are truthful; turns alternate', () => {
  const g = newGame(1, rngFor('t'));
  assert.notEqual(g.secrets[0], g.secrets[1]);
  assert.equal(applyMove(g, 0, { q: 'glasses' }), false, 'not your turn');
  assert.equal(applyMove(g, 1, { q: 'nope' }), false);
  assert.equal(applyMove(g, 1, { guess: 99 }), false);
  assert.equal(applyMove(g, 1, null), false);
  assert.equal(applyMove(g, 1, { q: '__proto__' }), false);
  assert.equal(applyMove(g, 1, { q: 'glasses' }), true);
  assert.equal(g.history[0].ans, QUESTION.glasses.test(g.roster[g.secrets[0]]));
  assert.equal(turnOf(g), 0);
});

test('correct guess wins, wrong guess loses; view hides the secret until the end', () => {
  const g = newGame(0, rngFor('g'));
  assert.equal(viewFor(g, 0).oppSecret, null);
  assert.equal(viewFor(g, 1).secret, g.secrets[1]);
  applyMove(g, 0, { guess: g.secrets[1] });
  assert.equal(outcome(g), 0);
  assert.equal(viewFor(g, 0).oppSecret, g.secrets[1]);

  const h = newGame(0, rngFor('g'));
  applyMove(h, 0, { guess: (h.secrets[1] + 1) % ROSTER_SIZE });
  assert.equal(outcome(h), 1);
});

test('candidates follow the answers and always contain the secret', () => {
  const g = newGame(0, rngFor('c'));
  for (const q of ['glasses', 'hat', 'shirt:red', 'long']) {
    applyMove(g, g.turn, { q });
    for (const s of [0, 1]) assert.ok(candidates(g.roster, g.history, s).includes(g.secrets[1 - s]));
  }
});

function playAi(levels, seed) {
  const rng = rngFor(seed);
  const g = newGame(0, rng);
  while (outcome(g) === null) assert.ok(applyMove(g, g.turn, aiMove(g, levels[g.turn], rng)));
  return { winner: outcome(g), turns: g.history.length };
}

test('hard computer finds the secret in about log2(24) questions', () => {
  let total = 0;
  for (let s = 0; s < 40; s++) {
    const rng = rngFor(`solo${s}`);
    const g = newGame(0, rng);
    let asks = 0;
    // Only seat 0 plays; seat 1 passes with a harmless question.
    while (outcome(g) === null) {
      if (g.turn === 0) { applyMove(g, 0, aiMove(g, 'hard', rng)); asks++; }
      else applyMove(g, 1, { q: 'glasses' });
    }
    assert.equal(outcome(g), 0);
    assert.ok(asks <= 9, `took ${asks}`);
    total += asks;
  }
  assert.ok(total / 40 < 6.5, `average ${total / 40}`);
});

test('hard beats easy most of the time', () => {
  let hard = 0;
  const n = 200;
  for (let s = 0; s < n; s++) {
    const levels = s % 2 ? ['hard', 'easy'] : ['easy', 'hard'];
    const { winner } = playAi(levels, `m${s}`);
    if (levels[winner] === 'hard') hard++;
  }
  assert.ok(hard / n > 0.6, `hard won ${hard}/${n}`);
});
