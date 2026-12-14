import test from 'node:test';
import assert from 'node:assert/strict';
import * as figure from '../lib/figure.js';
import { Figure, LOOKS, LOOK_ORDER, heightOf } from '../lib/figure.js';
import { poseSpectator, REACTIONS } from '../sims/common/react.js';

const IN = 0.0254;
const headY = id => { const f = new Figure({ look: id }); f.setFK({ root: [0, 0.95, 0], yaw: 0, joints: {} }); f.root.updateMatrixWorld(true); return f.j.head.getWorldPosition(f.root.position.clone()).y; };

test('six players, each with a card and a name', () => {
  assert.deepEqual(LOOK_ORDER, ['polo', 'shades', 'cap', 'brad', 'jbock', 'haus']);
  for (const id of LOOK_ORDER) assert.ok(LOOKS[id] && LOOKS[id].name, id);
  assert.equal(LOOKS.brad.name, 'Brad'); assert.equal(LOOKS.jbock.name, 'JBock'); assert.equal(LOOKS.haus.name, 'Haus');
});
test('heights: Brad 3 in shorter than the tallest, JBock 1 in shorter, Haus the same, and the figures are drawn that way', () => {
  const tallest = Math.max(...['polo', 'shades', 'cap'].map(heightOf));
  const close = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-9, `${why}: ${a} vs ${b}`);
  close(tallest - heightOf('brad'), 3 * IN, 'Brad');
  close(tallest - heightOf('jbock'), 1 * IN, 'JBock');
  close(heightOf('haus'), tallest, 'Haus');
  const top = headY('polo');
  for (const [id, inches] of [['brad', 3], ['jbock', 1], ['haus', 0]]) {
    assert.ok(Math.abs((top - headY(id)) - top * inches * IN / 1.8) < 0.002, `${id} head height`);
  }
});
test('builds: Brad is the softest through the middle, Haus the broadest, everyone new in shorts, Haus in sunglasses', () => {
  const b = id => LOOKS[id].body || {};
  assert.ok(b('brad').belly > b('haus').belly && b('brad').belly > (b('jbock').belly || 0));
  assert.ok(b('haus').shoulders > b('jbock').shoulders && b('haus').chest > b('jbock').chest && LOOKS.haus.build > LOOKS.jbock.build);
  for (const id of ['brad', 'jbock', 'haus']) assert.equal(LOOKS[id].shorts, true, id);
  assert.equal(LOOKS.haus.glasses, true); assert.equal(LOOKS.haus.hair, 'buzz');
});

// ---- no spectators: the six players are the only people built ----
test('looks: only the six players, no spectator looks and no swimwear', () => {
  assert.equal(/** @type {any} */ (figure).GUESTS, undefined, 'the beach club guests are gone');
  assert.deepEqual(Object.keys(LOOKS).sort(), [...LOOK_ORDER].sort());
  for (const L of Object.values(LOOKS)) { assert.notEqual(L.top, 'swim'); assert.equal(/** @type {any} */ (L).swim, undefined); assert.equal(/** @type {any} */ (L).guest, undefined); }
});
test('figures: a player can still be posed as an onlooker (Brad\'s mishap), every reaction, seated or standing', () => {
  const fig = new Figure({ look: 'polo' });
  assert.equal(/** @type {any} */ (fig).simplify, undefined, 'the crowd-only cheap figure is gone');
  for (const kind of REACTIONS) for (const seat of [null, 0.42]) {
    poseSpectator(fig, { x: 1, z: 2, yaw: 90, ground: 0, seat }, kind, 0.7, 0.3);
    const h = fig.j.head.getWorldPosition(fig.root.position.clone());
    assert.ok(Number.isFinite(h.y) && h.y > (seat ? 0.8 : 1.2) && h.y < 1.9, `${kind} ${seat ? 'seated' : 'standing'}: head at ${h.y.toFixed(2)}`);
  }
});
