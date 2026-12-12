// The croquet game with the other players on their own phones, run here without a screen: what one phone does with the
// news the room sends it (someone left, someone came back, a shot played elsewhere) and which moves it hands over to be sent.
import { test } from 'node:test';
import assert from 'node:assert/strict';

// A canvas that takes any drawing and draws nothing: the yard and the name labels paint their textures on one.
const anything = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : anything()), apply: () => anything(), set: () => true });
globalThis.document = /** @type {any} */ ({ createElement: () => ({ width: 0, height: 0, getContext: () => anything() }) });
const { THREE } = await import('../lib/stage.js');
const { createCroquet } = await import('../sims/croquet/game.js');

const noop = () => {};
const NAMES = ['Ann', 'Bob', 'Cap', 'Brad'], LOOK = ['polo', 'shades', 'cap', 'brad'];
/**
 * One phone in a Teams match of four. seat: the seat its player holds. bots: the seats a bot plays as the match stands.
 * Returns the game, the moves it handed over to be sent, and a way to run its clock until something is true.
 */
function phone(seat, bots) {
  const stage = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(50, 0.46, 0.1, 500), controls: { enabled: true },
    invalidate: noop, shadowFocus: noop, place: noop, goTo: noop, stepAnim: noop, setMood: noop, resetMood: noop, onFrame: () => noop };
  const hud = new Proxy({}, { get: (t, k) => (k === 'drag' ? () => noop : noop) });   // every readout takes what it is given
  const sent = [];
  let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;   // the bots' small errors, the same every run
  const game = createCroquet({ stage, hud, players: NAMES.map((name, i) => ({ name, look: LOOK[i] })), onExit: noop,
    net: { mine: [seat], send: ev => sent.push(ev) }, court: '', mode: 'teams', bots, rng });
  /** Run the clock in small steps until ok() holds; false if it never does within that many seconds. */
  const until = (ok, seconds = 60) => { for (let t = 0; t < seconds; t += 0.05) { if (ok()) return true; game.tick(0.05); } return ok(); };
  return { game, sent, until };
}
const inTheAir = g => g.phase === 'swing' || g.phase === 'roll';

test('walking into a match where all the room has stored is someone leaving: this phone can still play its own first shot', () => {
  // Bob left before anyone played. The room already lists his seat as a bot's, then its record of events arrives: that he left.
  const { game, until } = phone(0, [1, 2, 3]);
  game.remote([{ t: 'left', seat: 1 }]);
  assert.ok(until(() => game.phase === 'aim', 10), `stuck in "${game.phase}"`);
  assert.equal(game.state.turn, 0);
});
test('walking into a match where the first player has left and no shot is stored: this phone plays the bot on that ball', () => {
  const { game, sent, until } = phone(1, [0, 2, 3]);   // Ann (seat 0) left; Bob's phone is now the one that plays the bots
  game.remote([{ t: 'left', seat: 0 }]);
  assert.ok(until(() => sent.some(e => e.t === 'stroke' && e.by === 0), 30), `no bot shot for the first ball; stuck in "${game.phase}"`);
});
test('news that someone left, heard a second time while a bot shot is in the air, does not stop play', () => {
  const { game, sent, until } = phone(0, [1, 2, 3]);
  assert.ok(until(() => game.phase === 'aim', 10));
  game.stroke(0.12, 90);   // a soft shot to the side: the turn passes to the bot on seat 1
  assert.ok(until(() => game.state.turn === 1 && inTheAir(game), 30), 'the bot on seat 1 never played');
  const before = sent.length;
  game.remote([{ t: 'left', seat: 1 }]);   // a bot has that seat already: nothing new
  assert.ok(until(() => sent.length >= before + 3, 120), `play stopped after ${sent.length - before} more shot(s), in "${game.phase}"`);
});
test('news that changes nothing, heard while waiting for another person, leaves this phone waiting for them', () => {
  const { game, until } = phone(1, [2, 3]);   // Ann (seat 0, a person on her own phone) is to play
  assert.ok(until(() => game.phase === 'wait', 10));
  game.remote([{ t: 'left', seat: 2 }]);
  game.tick(5);
  assert.equal(game.phase, 'wait');
  assert.equal(game.state.turn, 0);
  assert.equal(game.state.strokesPlayed, 0);
});
test('a bot shot still in the air when its player comes back and plays is taken back, never sent', () => {
  const { game, sent, until } = phone(0, [1, 2, 3]);
  assert.ok(until(() => game.phase === 'aim', 10));
  game.stroke(0.12, 90);
  assert.ok(until(() => game.state.turn === 1 && game.phase !== 'swing' && game.phase !== 'roll' && sent.length === 1, 30));
  const lie = game.snapshot();   // the lawn after the first shot, as the room has it
  assert.ok(until(() => inTheAir(game), 30), 'the bot on seat 1 never played');
  // Bob is back and has played his own shot from that lie; both reach this phone while its bot shot for his ball is rolling
  const hers = JSON.parse(JSON.stringify(lie));
  hers.s.players[1].inPlay = true; hers.balls = hers.balls.filter(b => b.id !== 1).concat({ id: 1, x: 1, z: 3 });
  hers.s.turn = 2; hers.s.turns += 1; hers.s.strokesPlayed += 1; hers.s.hit = []; hers.s.strokes = 1;
  game.remote([{ t: 'back', seat: 1 }, { t: 'stroke', by: 1, a: 0, p: 0.2, from: { x: 0.1, z: 1.3716 }, line: 'Bob: his own shot', toast: 'Bob played', after: hers }]);
  assert.ok(until(() => sent.length >= 2, 60), 'play did not go on');
  assert.deepEqual(game.bots, [2, 3]);
  assert.equal(sent.filter(e => e.by === 1).length, 0, 'the bot shot for a ball whose player had played was sent');
  assert.equal(sent[1].by, 2);
  assert.equal(sent[1].after.s.strokesPlayed, hers.s.strokesPlayed + 1);   // the next shot was played from his lie
});
