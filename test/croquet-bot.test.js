import test from 'node:test';
import assert from 'node:assert/strict';
import { makeWorld, LAWN, R, WICKETS } from '../sims/croquet/course.js';
import { newMatch, partnerOf } from '../sims/croquet/rules.js';
import { enter, playMove } from '../sims/croquet/shots.js';
import { seeded, botMove, AIM_ERR, POWER_ERR } from '../sims/croquet/bot.js';

// a whole game with a bot on every ball
function run({ count, mode, court, seed, cap }) {
  const s = newMatch({ count, mode }), w = makeWorld(court), rng = seeded(seed), moves = [];
  while (s.phase !== 'over' && s.turns <= cap) { const m = botMove(s, w, court, rng); moves.push(m); playMove(s, w, m); }
  return { s, moves };
}
const games = new Map();   // a game is played once and shared by the tests that read it
const game = o => { const k = JSON.stringify(o); if (!games.has(k)) games.set(k, run(o)); return games.get(k); };

test('seeded gives the same numbers for the same seed, each in [0, 1)', () => {
  const a = seeded(5), b = seeded(5), c = seeded(6), xs = Array.from({ length: 200 }, () => a());
  assert.deepEqual(xs, Array.from({ length: 200 }, () => b()));
  assert.ok(xs.every(x => x >= 0 && x < 1)); assert.notEqual(xs[0], c());
  assert.equal(AIM_ERR, 1.2); assert.equal(POWER_ERR, 0.06);
});
for (const court of ['yard', 'turf']) {
  test(`a bot alone runs the whole course on ${court}`, () => {
    const { s } = game({ count: 1, mode: 'race', court, seed: 7, cap: 60 });
    assert.equal(s.phase, 'over'); assert.ok(s.turns <= 60, `${s.turns} turns`);
  });
  for (const count of [4, 6, 8]) test(`an all-bot Teams game of ${count} on ${court} reaches a winning pair`, () => {
    const { s } = game({ count, mode: 'teams', court, seed: 11, cap: 600 });
    assert.equal(s.phase, 'over'); assert.equal(s.winner.length, 2); assert.equal(partnerOf(s, s.winner[0]), s.winner[1]);
  });
}
test('the same seed gives the same game', () => {
  const o = { count: 4, mode: 'teams', court: 'yard', seed: 3, cap: 600 };
  assert.deepEqual(run(o).moves, run(o).moves);
});
test('every bot move can be played: power in (0, 1], a finite aim, and a ball inside the lawn', () => {
  const { moves } = game({ count: 8, mode: 'teams', court: 'yard', seed: 11, cap: 600 });
  assert.ok(moves.length > 50);
  for (const m of moves) {
    assert.ok(m.p > 0 && m.p <= 1, `power ${m.p}`); assert.ok(Number.isFinite(m.a), `aim ${m.a}`);
    assert.ok(Number.isInteger(m.by) && m.by >= 0 && m.by < 8);
    // a send may put the striker's ball a ball's width past the line, behind a ball that lies right on it
    const slack = m.k ? 2 * R + 0.001 : 0;
    assert.ok(Math.abs(m.from.x) <= LAWN.half + slack && m.from.z >= -slack && m.from.z <= LAWN.len + slack, `from ${m.from.x}, ${m.from.z}`);
    if (m.k) { assert.equal(m.k, 'foot'); assert.ok(Number.isInteger(m.o) && m.o !== m.by); } else assert.equal(m.o, undefined);
  }
});

// Blue has just hit ball 3, which sits 0.6 m in front of the wicket it wants: the spot a bot sends an opponent from.
// Blue's own next wicket is far up the lawn, so it has no wicket of its own to make first.
function afterHit(reached) {
  const s = newMatch({ count: 4, mode: 'teams' }), w = makeWorld('turf');
  for (const p of s.players) enter(s, w, p.id);
  s.order = reached.slice(); for (const [k, id] of reached.entries()) { s.players[id].rank = k; s.players[id].next = 8; }
  s.players[3].next = 3;
  const put = (id, x, z) => { const b = w.get(id); b.x = x; b.z = z; };
  put(3, 0, WICKETS[3].z - 0.6); put(0, 0.25, WICKETS[3].z - 0.75); put(1, -3, 1); put(2, 3, 1);
  s.turn = 0; s.hit = [3]; s.phase = 'choose'; s.pending = { ball: 3 }; s.strokes = 1;
  return { s, w };
}
test('a bot never sends its partner', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { s, w } = afterHit([0, 1, 2]);   // three are home at the far stake, so the pairs are certain: 0 with 3, 1 with 2
    assert.equal(partnerOf(s, 0), 3);
    const m = botMove(s, w, 'turf', seeded(seed));
    assert.equal(m.k, undefined, `seed ${seed}`); assert.equal(m.o, undefined); assert.equal(s.phase, 'stroke'); assert.equal(s.send, null);
  }
});
test('a bot sends an opponent that sits in front of its own wicket', () => {
  const { s, w } = afterHit([0, 1]);   // 2 and 3 have not reached the far stake: nobody is anybody's partner yet
  assert.equal(partnerOf(s, 0), null);
  const m = botMove(s, w, 'turf', seeded(1)), o = w.get(3);
  assert.equal(m.k, 'foot'); assert.equal(m.o, 3); assert.equal(m.by, 0); assert.deepEqual(s.send, { kind: 'foot', ball: 3 });
  assert.ok(Math.abs(Math.hypot(m.from.x - o.x, m.from.z - o.z) - (2 * R + 0.0005)) < 1e-9, 'placed against it');
  const before = Math.abs(WICKETS[3].z - o.z); playMove(s, w, m);
  assert.ok(Math.hypot(o.x - WICKETS[3].x, o.z - WICKETS[3].z) > before + 2, 'sent well away from its wicket');
});
test('a bot whose ball is not in play yet brings it in and plays it from the start', () => {
  const s = newMatch({ count: 2 }), w = makeWorld('yard'), m = botMove(s, w, 'yard', seeded(2));
  assert.equal(s.players[0].inPlay, true); assert.equal(w.balls.length, 1); assert.deepEqual(m.from, { x: w.get(0).x, z: w.get(0).z });
});
test('a bot that takes over in the middle of a send plays the send', () => {
  const { s, w } = afterHit([0, 1]); s.phase = 'stroke'; s.pending = null; s.send = { kind: 'roll', ball: 3 };   // a person chose "no foot", then left
  const m = botMove(s, w, 'turf', seeded(4));
  assert.equal(m.k, 'roll'); assert.equal(m.o, 3); assert.doesNotThrow(() => playMove(s, w, m));
});
// Doubles (a race of four): Blue has just hit the ball named, which sits 0.6 m in front of the wicket it wants.
function doublesAfterHit(other) {
  const s = newMatch({ count: 4 }), w = makeWorld('turf');
  for (const p of s.players) enter(s, w, p.id);
  s.players[0].next = 8; s.players[other].next = 3;
  const put = (id, x, z) => { const b = w.get(id); b.x = x; b.z = z; };
  put(other, 0, WICKETS[3].z - 0.6); put(0, 0.25, WICKETS[3].z - 0.75);
  for (const [k, id] of [1, 2, 3].filter(i => i !== other).entries()) put(id, k ? 3 : -3, 1);
  s.turn = 0; s.hit = [other]; s.phase = 'choose'; s.pending = { ball: other }; s.strokes = 1;
  return { s, w };
}
test('in doubles a bot never sends its partner, and sends a ball of the other side that sits in front of its wicket', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const { s, w } = doublesAfterHit(2);   // Black is Blue's partner
    assert.equal(s.doubles, true);
    const m = botMove(s, w, 'turf', seeded(seed));
    assert.equal(m.k, undefined, `seed ${seed}`); assert.equal(m.o, undefined); assert.equal(s.send, null);
  }
  const { s, w } = doublesAfterHit(3);   // Yellow is on the other side
  const m = botMove(s, w, 'turf', seeded(1));
  assert.equal(m.k, 'foot'); assert.equal(m.o, 3);
});
