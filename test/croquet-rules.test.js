import test from 'node:test';
import assert from 'node:assert/strict';
import { newMatch, resolveStroke, chooseAfterHit, target, targetName, wicketsRun, partnerOf, teams, OPTIONS } from '../sims/croquet/rules.js';
import { SEQ, WICKETS, COLORS } from '../sims/croquet/course.js';

const gate = (ball, g, dir) => ({ type: 'gate', ball, gate: g, dir });
const hit = (a, b) => ({ type: 'hit', a, b });
const post = (ball, p) => ({ type: 'post', ball, post: p });
/** Send these balls to the far stake in this order (whoever's turn it is), then hand the turn back to ball 0 with one shot. */
const ranked = (s, ids) => { for (const id of ids) { s.players[id].next = 7; resolveStroke(s, [post(id, 'turn')]); s.turn = 0; s.strokes = 1; s.phase = 'stroke'; } };

test('the course: nine wickets, fourteen wicket points and two stakes in order', () => {
  assert.equal(WICKETS.length, 9);
  assert.equal(SEQ.filter(t => t.type === 'wicket').length, 14);
  assert.deepEqual(SEQ.filter(t => t.type === 'stake').map(t => t.post), ['turn', 'start']);
  assert.equal(SEQ[7].post, 'turn'); assert.equal(SEQ[15].post, 'start');
});
test('eight colours in order, each with a text colour that reads on it', () => {
  assert.deepEqual(COLORS.map(c => c.name), ['Blue', 'Red', 'Black', 'Yellow', 'Green', 'Orange', 'Purple', 'Pink']);
  assert.equal(new Set(COLORS.map(c => c.hex)).size, 8);
  for (const c of COLORS) assert.match(c.ink, /^#(ffffff|15211a)$/);
  assert.equal(COLORS[3].ink, '#15211a'); assert.equal(COLORS[2].ink, '#ffffff');
});
test('rotation follows the colours and a turn is one shot', () => {
  const s = newMatch({ count: 4 });
  assert.deepEqual(s.players.map(p => p.color), ['Blue', 'Red', 'Black', 'Yellow']);
  for (const who of [0, 1, 2, 3, 0]) { assert.equal(s.turn, who); assert.equal(s.strokes, 1); assert.equal(resolveStroke(s, []).turnOver, true); }
  assert.deepEqual(newMatch({ count: 8 }).players.map(p => p.color), COLORS.map(c => c.name));
  assert.equal(newMatch({ count: 12 }).players.length, 8);
  assert.equal(newMatch({ count: 4 }).mode, 'race'); assert.equal(newMatch({ count: 4, mode: 'teams' }).mode, 'teams');
});
test('the options after a hit are foot, roll, mallet and lie', () => {
  assert.deepEqual(OPTIONS, ['foot', 'roll', 'mallet', 'lie']);
});
test('running the next wicket the right way earns one shot; two wickets earn two', () => {
  const s = newMatch({ count: 2 });
  let r = resolveStroke(s, [gate(0, 'w1', 1)]);
  assert.equal(r.wickets, 1); assert.equal(s.turn, 0); assert.equal(s.strokes, 1); assert.equal(targetName(s), 'Wicket 2');
  const t = newMatch({ count: 2 });
  r = resolveStroke(t, [gate(0, 'w1', 1), gate(0, 'w2', 1)]);
  assert.equal(r.wickets, 2); assert.equal(t.strokes, 2); assert.equal(t.players[0].next, 2);
});
test('the wrong wicket or the wrong direction earns nothing', () => {
  const s = newMatch({ count: 2 });
  assert.equal(resolveStroke(s, [gate(0, 'w2', 1)]).turnOver, true);
  const t = newMatch({ count: 2 });
  assert.equal(resolveStroke(t, [gate(0, 'w1', -1)]).turnOver, true); assert.equal(t.players[0].next, 0);
});
test('another ball knocked through its wicket scores the point but no shot', () => {
  const s = newMatch({ count: 2 });
  const r = resolveStroke(s, [gate(1, 'w1', 1)]);
  assert.deepEqual(r.others, [1]); assert.equal(s.players[1].next, 1); assert.equal(r.turnOver, true);
});
test('hitting the home stake early does nothing', () => {
  const s = newMatch({ count: 2 });
  resolveStroke(s, [post(0, 'start')]);
  assert.equal(s.winner, null); assert.equal(s.players[0].next, 0);
});
test('the far stake earns a shot', () => {
  const s = newMatch({ count: 2 });
  s.players[0].next = 7;
  assert.equal(target(s).post, 'turn');
  const r = resolveStroke(s, [post(0, 'turn')]);
  assert.equal(r.stake, 'turn'); assert.equal(s.strokes, 1); assert.equal(s.turn, 0); assert.equal(targetName(s), 'Wicket 8');
  s.players[0].next = 15; assert.equal(wicketsRun(s.players[0]), 14);
});

test('a hit gives one thing: the four options, then one shot', () => {
  const s = newMatch({ count: 2 });
  const r = resolveStroke(s, [hit(0, 1)]);
  assert.equal(r.hit, 1); assert.equal(s.phase, 'choose'); assert.deepEqual(s.pending, { ball: 1 });
  assert.equal(chooseAfterHit(s, 'lie'), 1);
  assert.equal(s.phase, 'stroke'); assert.equal(s.strokes, 1); assert.equal(s.send, null);
  assert.equal(resolveStroke(s, []).turnOver, true); assert.equal(s.turn, 1);
});
test('choosing needs a hit to choose after, and one of the four options', () => {
  const s = newMatch({ count: 2 });
  assert.throws(() => chooseAfterHit(s, 'lie'));
  resolveStroke(s, [hit(0, 1)]);
  assert.throws(() => chooseAfterHit(s, 'croquet'));
  assert.throws(() => resolveStroke(s, []));   // a shot cannot be scored while the choice is waiting
});
test('a foot-on send is the shot: the turn ends, and the sent ball keeps what it scores', () => {
  const s = newMatch({ count: 2 });
  resolveStroke(s, [hit(0, 1)]); chooseAfterHit(s, 'foot');
  assert.deepEqual(s.send, { kind: 'foot', ball: 1 });
  const r = resolveStroke(s, [gate(1, 'w1', 1)]);
  assert.deepEqual(r.others, [1]); assert.equal(s.players[1].next, 1); assert.equal(r.turnOver, true); assert.equal(s.turn, 1);
  assert.equal(s.send, null);
});
test('a no-foot send: touching the sent ball is not a new hit, the striker\'s own wicket still earns a shot', () => {
  const s = newMatch({ count: 2 });
  resolveStroke(s, [hit(0, 1)]); chooseAfterHit(s, 'roll');
  const r = resolveStroke(s, [hit(0, 1), gate(0, 'w1', 1)]);
  assert.equal(r.hit, null); assert.equal(r.wickets, 1); assert.equal(s.strokes, 1); assert.equal(s.turn, 0);
});
test('each ball once per turn: a second ball counts, the same ball does not, and a wicket does not reset it', () => {
  const s = newMatch({ count: 3 });
  resolveStroke(s, [hit(0, 1)]); chooseAfterHit(s, 'lie');
  assert.equal(resolveStroke(s, [hit(0, 2)]).hit, 2); assert.deepEqual(s.hit, [1, 2]);
  chooseAfterHit(s, 'lie');
  resolveStroke(s, [gate(0, 'w1', 1)]); assert.deepEqual(s.hit, [1, 2]);
  const r = resolveStroke(s, [hit(0, 1)]);
  assert.equal(r.hit, null); assert.equal(r.turnOver, true); assert.deepEqual(s.hit, []);   // cleared with the turn
});
test('wickets then a hit in one shot: the wickets count and the buttons replace the shots left', () => {
  const s = newMatch({ count: 2 });
  const r = resolveStroke(s, [gate(0, 'w1', 1), gate(0, 'w2', 1), hit(0, 1)]);
  assert.equal(r.wickets, 2); assert.equal(s.players[0].next, 2); assert.equal(s.phase, 'choose');
  chooseAfterHit(s, 'mallet'); assert.equal(s.strokes, 1);
});
test('a hit then a wicket in one shot: the wicket does not count', () => {
  const s = newMatch({ count: 2 });
  const r = resolveStroke(s, [hit(0, 1), gate(0, 'w1', 1)]);
  assert.equal(r.wickets, 0); assert.equal(s.players[0].next, 0); assert.equal(r.hit, 1);
});
test('a ball hit and put out in the same shot leaves one plain shot and no buttons', () => {
  const s = newMatch({ count: 4, mode: 'teams' }); ranked(s, [1, 0, 2, 3]);
  s.players[1].next = 15;
  const r = resolveStroke(s, [hit(0, 1), post(1, 'start')]);
  assert.deepEqual(r.out, [1]); assert.equal(s.players[1].finished, true);
  assert.equal(s.phase, 'stroke'); assert.equal(s.pending, null); assert.equal(s.strokes, 1); assert.equal(s.turn, 0);
});
test('partners: first with last, second with second-to-last, certain as soon as they can be', () => {
  const six = newMatch({ count: 6, mode: 'teams' });
  ranked(six, [2, 0, 5]); assert.deepEqual(teams(six), []); assert.equal(partnerOf(six, 5), null);
  ranked(six, [3]); assert.deepEqual(teams(six), [[5, 3]]); assert.equal(partnerOf(six, 2), null);
  ranked(six, [1]); assert.deepEqual(teams(six), [[2, 4], [0, 1], [5, 3]]);
  assert.equal(partnerOf(six, 4), 2); assert.equal(six.players[4].rank, null);   // the last ball is paired before it gets there
  const four = newMatch({ count: 4, mode: 'teams' });
  ranked(four, [3, 1]); assert.deepEqual(teams(four), []);
  ranked(four, [0]); assert.deepEqual(teams(four), [[3, 2], [1, 0]]);
  const eight = newMatch({ count: 8, mode: 'teams' });
  ranked(eight, [0, 1, 2, 3, 4]); assert.deepEqual(teams(eight), [[3, 4]]);
  ranked(eight, [5]); assert.equal(teams(eight).length, 2);
  ranked(eight, [6]); assert.equal(teams(eight).length, 4);
  assert.equal(partnerOf(newMatch({ count: 2 }), 0), null);   // a race has no partners
});
test('two balls at the far stake in one shot rank in the order it happened; a knocked ball earns its owner no shot', () => {
  const s = newMatch({ count: 4, mode: 'teams' });
  s.players[2].next = 7; s.players[3].next = 7;
  const r = resolveStroke(s, [post(3, 'turn'), post(2, 'turn')]);
  assert.deepEqual(r.ranked, [3, 2]); assert.deepEqual(s.order, [3, 2]); assert.equal(s.players[3].rank, 0); assert.equal(s.players[2].rank, 1);
  assert.equal(r.turnOver, true); assert.equal(s.players[3].next, 8);
});
test('teams: the home stake puts you out, your turn ends, play skips you, and one partner out is not a win', () => {
  const s = newMatch({ count: 4, mode: 'teams' }); ranked(s, [0, 1, 2, 3]);   // pairs [0,3] and [1,2]
  s.players[0].next = 15;
  const r = resolveStroke(s, [post(0, 'start')]);
  assert.deepEqual(r.out, [0]); assert.equal(s.phase, 'stroke'); assert.equal(s.winner, null); assert.equal(r.turnOver, true); assert.equal(s.turn, 1);
  resolveStroke(s, []); resolveStroke(s, []); resolveStroke(s, []);
  assert.equal(s.turn, 1);   // 2, 3, then past 0 (out) back to 1
});
test('teams: both partners out wins, and an opponent can put you out', () => {
  const s = newMatch({ count: 4, mode: 'teams' }); ranked(s, [0, 1, 2, 3]);
  s.players[0].next = 16; s.players[0].finished = true; s.players[3].next = 15;
  s.turn = 1;
  const r = resolveStroke(s, [post(3, 'start')]);   // player 1 knocks 3 into the home stake
  assert.deepEqual(r.out, [3]); assert.deepEqual(s.winner, [0, 3]); assert.equal(s.phase, 'over');
});
test('race: first to the home stake wins', () => {
  const s = newMatch({ count: 2 }); s.players[0].next = 15;
  const r = resolveStroke(s, [post(0, 'start')]);
  assert.deepEqual(s.winner, [0]); assert.equal(s.phase, 'over'); assert.deepEqual(r.out, [0]);
});
test('names and size: Far stake, Home stake, and eight players fit a move', () => {
  const s = newMatch({ count: 8, mode: 'teams', names: Array(8).fill('Fourteen chars') });
  s.players[0].next = 7; assert.equal(targetName(s), 'Far stake');
  s.players[0].next = 15; assert.equal(targetName(s), 'Home stake');
  assert.ok(JSON.stringify(s).length < 3000);
});
