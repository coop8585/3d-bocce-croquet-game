import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as figure from '../lib/figure.js';
import { Figure, LOOKS, LOOK_ORDER, heightOf } from '../lib/figure.js';
import { HERO_CROP, FACE_CROP } from '../lib/portraits.js';
import { poseSpectator, REACTIONS } from '../sims/common/react.js';
import { stand } from '../sims/common/kit.js';

const IN = 0.0254;
const headY = id => { const f = new Figure({ look: id }); f.setFK({ root: [0, 0.95, 0], yaw: 0, joints: {} }); f.root.updateMatrixWorld(true); return f.j.head.getWorldPosition(f.root.position.clone()).y; };

test('seven players, each with a card and a name', () => {
  assert.deepEqual(LOOK_ORDER, ['polo', 'shades', 'cap', 'brad', 'jbock', 'haus', 'ari']);
  for (const id of LOOK_ORDER) assert.ok(LOOKS[id] && LOOKS[id].name, id);
  assert.equal(LOOKS.brad.name, 'Brad'); assert.equal(LOOKS.jbock.name, 'JBock'); assert.equal(LOOKS.haus.name, 'Haus'); assert.equal(LOOKS.ari.name, 'Ari');
});
test('every player has the art the home screen and the cards ask for, and the numbers that cut a face from it', () => {
  for (const id of LOOK_ORDER) {
    for (const kind of ['card', 'hero']) assert.ok(existsSync(new URL(`../art/players/${id}-${kind}.webp`, import.meta.url)), `art/players/${id}-${kind}.webp`);
    assert.ok(HERO_CROP[id] && HERO_CROP[id].w > 0, `${id}: no hero crop`); assert.ok(FACE_CROP[id] && FACE_CROP[id].r > 0, `${id}: no face crop`);
  }
});
test('heights: Brad 3 in shorter than the tallest, JBock 1 in shorter, Haus the same, and the figures are drawn that way', () => {
  const tallest = Math.max(...['polo', 'shades', 'cap'].map(heightOf));
  const close = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-9, `${why}: ${a} vs ${b}`);
  close(tallest - heightOf('brad'), 3 * IN, 'Brad');
  close(tallest - heightOf('jbock'), 1 * IN, 'JBock');
  close(heightOf('haus'), tallest, 'Haus');
  close(tallest - heightOf('ari'), 21 * IN, 'Ari');   // a child: about 4 ft 2 in
  const top = headY('polo');
  for (const [id, inches] of [['brad', 3], ['jbock', 1], ['haus', 0], ['ari', 21]]) {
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

test('Ari is a child: by far the smallest, slim, clean-faced, in a polo and long trousers, and the only junior', () => {
  const L = LOOKS.ari, b = L.body || {};
  assert.ok(heightOf('ari') < heightOf('brad') - 0.4, 'far smaller than the shortest grown-up');
  assert.equal(L.top, 'polo'); assert.ok(!L.shorts); assert.equal(L.stubble, 0); assert.ok(!L.beard); assert.equal(L.glasses, false); assert.equal(L.cap, null);
  assert.ok(b.shoulders < 1 && b.chest < 1 && b.waist < 1 && L.build < 1, 'a slim build');
  assert.ok(L.head[0] > 1.1 && L.head[1] > 1.1, 'a child\'s larger head for the body');
  for (const id of LOOK_ORDER) { assert.equal(!!LOOKS[id].junior, id === 'ari', id); assert.equal(new Figure({ look: id }).junior, id === 'ari', `${id} figure`); }
});
test('the looks given out when nobody picked one (a bot, a seat with no look) are the six grown-ups in their old order: a junior is only ever picked', () => {
  assert.deepEqual(figure.AUTO_LOOKS, ['polo', 'shades', 'cap', 'brad', 'jbock', 'haus']);
  assert.deepEqual(figure.AUTO_LOOKS, LOOK_ORDER.filter(id => !LOOKS[id].junior));
});
test('a junior is stood as a full-size player would be, in a frame scaled to them: the same bend in every joint, feet on the turf', () => {
  const V = () => new figure.Figure({ look: 'polo' }).root.position.clone();
  const at = o => o.getWorldPosition(V());
  const bend = (f, a, b, c) => { const u = at(f.j[a]).sub(at(f.j[b])), w = at(f.j[c]).sub(at(f.j[b])); return Math.acos(u.dot(w) / u.length() / w.length()) * 180 / Math.PI; };
  // a stride like the bocce throw's: hips forward and low, the left foot a long step ahead and lifted a little
  const spot = { x: 2, z: -3, ground: 0.1, yaw: 30, pelvis: [0.18, 0.7, 0.2], joints: { pelvis: [30, 0, 0] }, feet: { L: [0.29, 0.5, 0.03], R: [0.07, 0, 0] } };
  const big = new Figure({ look: 'polo' }), kid = new Figure({ look: 'ari' }), k = kid.size;
  const Wb = stand(big, spot), Wk = stand(kid, spot);
  for (const s of ['L', 'R']) assert.ok(Math.abs(bend(big, 'hip' + s, 'knee' + s, 'ankle' + s) - bend(kid, 'hip' + s, 'knee' + s, 'ankle' + s)) < 0.5, `${s} knee`);
  assert.ok(Math.abs(at(kid.j.ankleR).y - (0.1 + 0.078 * k)) < 0.003, `right ankle at ${at(kid.j.ankleR).y.toFixed(3)}`);
  assert.ok(Math.abs(at(kid.j.ankleL).y - (0.1 + (0.078 + 0.03) * k)) < 0.003, 'left foot lifted in proportion');
  assert.ok(Math.abs(at(kid.j.torso).y - (0.1 + 0.7 * k)) < 0.003, 'hips at the same height for their size');
  // every point of the stance is the grown-up's, drawn in toward the spot by the junior's size
  const o = Wb([0, 0, 0]), p = Wb([0.29, 0, 0.5]), q = Wk([0.29, 0, 0.5]);
  assert.ok(q.distanceTo(o.clone().lerp(p, k)) < 1e-9);
  assert.ok(Wk([0, 0, 0]).distanceTo(o) < 1e-9, 'the spot itself does not move');
});

// ---- no spectators: the seven players are the only people built ----
test('looks: only the seven players, no spectator looks and no swimwear', () => {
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
