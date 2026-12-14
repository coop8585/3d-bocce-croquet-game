// Side spin on a croquet shot: the pull gesture that makes it, the curl it puts on the ball on each surface, and the things
// it must leave alone (a ball with no spin, a send, bocce).
import test from 'node:test';
import assert from 'node:assert/strict';
import { World, SPIN_KEPT } from '../sims/common/world.js';
import { SURFACES, CURL, R, MASS, makeWorld, speedFor, LAWN } from '../sims/croquet/course.js';
import { spinFor, launch, SPIN_DEAD, SPIN_FULL } from '../sims/croquet/shots.js';
const inch = n => n * 0.0254;

/** Strike one ball straight up a level lawn of this surface and roll it to rest. */
function run(court, power, spin, opts = {}) {
  const s = SURFACES[court], w = new World({ decel: s.decel, drag: s.drag, slide: s.slide, curl: opts.curl === undefined ? s.curl : opts.curl, dt: 1 / 300 });
  const b = w.add(0, 0, 0, R, MASS); w.strike(b, 0, speedFor(power), spin);
  let atEnd = null;
  while (w.moving && w.time < 30) { w.step(); if (atEnd === null && b.z >= LAWN.len) atEnd = b.x; }
  return { b, atEnd };
}

test('the pull: straight down is straight, a small lean is nothing, the lean sets the curl, pulled right curls left', () => {
  assert.equal(spinFor(0, 200), 0);
  const at = deg => spinFor(Math.tan(deg * Math.PI / 180) * 200, 200);
  assert.equal(at(SPIN_DEAD - 0.5), 0); assert.equal(at(-(SPIN_DEAD - 0.5)), 0);
  assert.ok(at(18) > 0.45 && at(18) < 0.55, `18 deg: ${at(18)}`);
  assert.equal(at(SPIN_FULL), 1); assert.equal(at(60), 1); assert.equal(at(-60), -1);
  assert.ok(at(12) > 0, 'pulled back to the right: positive, which curls left');
  assert.equal(spinFor(40, 5), 0, 'too short a pull to read');
  assert.equal(spinFor(NaN, 100), 0); assert.equal(spinFor(10, NaN), 0);
});
test('no spin rolls exactly as before: the same path to the last bit, with or without a curl on the surface', () => {
  for (const court of ['yard', 'turf']) {
    const a = run(court, 0.8, 0), b = run(court, 0.8, 0, { curl: null });
    assert.deepEqual([a.b.x, a.b.z], [b.b.x, b.b.z]); assert.equal(a.b.x, 0);
  }
});
test('Coop\'s 2 in grass: a full-spin full swing ends about 1 1/2 ft off its line, a quarter spin a few inches', () => {
  const full = run('yard', 1, 1).b.x, quarter = run('yard', 1, 0.25).b.x, back = run('yard', 1, -1).b.x;
  assert.ok(full > inch(14) && full < inch(22), `full ${(full / inch(1)).toFixed(1)} in`);
  assert.ok(quarter > inch(2) && quarter < inch(7), `quarter ${(quarter / inch(1)).toFixed(1)} in`);
  assert.ok(Math.abs(full + back) < 1e-9, 'the other way, the same amount');
  assert.ok(run('yard', 0.3, 1).b.x < inch(2), 'a short tap barely bends');
});
test('the beach club: the ball skids before it bends, then bends long; about 3 ft off line by the far end', () => {
  const { atEnd, b } = run('turf', 1, 1);
  assert.ok(atEnd > inch(28) && atEnd < inch(44), `at the far end ${(atEnd / inch(1)).toFixed(1)} in`);
  assert.ok(b.x > atEnd, 'still bending past it');
  assert.ok(CURL.turf.skid < CURL.yard.skid && CURL.turf.decay < CURL.yard.decay);
  // over the same 20 ft the grass bends a full-spin ball sooner than the turf, where it is still skidding
  const grass = run('yard', 0.8, 1).b, turf = (() => { const s = SURFACES.turf, w = new World({ decel: s.decel, drag: s.drag, slide: s.slide, curl: s.curl, dt: 1 / 300 });
    const q = w.add(0, 0, 0, R, MASS); w.strike(q, 0, speedFor(0.8), 1); while (w.moving && q.z < grass.z) w.step(); return q; })();
  assert.ok(grass.x > turf.x, `grass ${grass.x.toFixed(3)} turf ${turf.x.toFixed(3)} over ${grass.z.toFixed(1)} m`);
});
test('a hit, a wire or the curb scrubs most of the spin off', () => {
  assert.ok(SPIN_KEPT > 0 && SPIN_KEPT < 1);
  const w = makeWorld('yard'), b = w.add(0, 0, 1, R, MASS); w.add(1, 0, 1.5, R, MASS);
  w.strike(b, 0, 2, 1);
  while (w.moving && !w.events.some(e => e.type === 'hit')) w.step();
  assert.ok(b.spin <= SPIN_KEPT + 1e-9, `spin after the hit ${b.spin}`);
  assert.equal(w.get(1).spin, 0, 'the ball hit gets none');
});
test('a send never curls, whatever spin the move carries; a plain shot does', () => {
  const lie = () => { const w = makeWorld('yard'); w.add(0, 0, 2, R, MASS); w.add(1, 0, 2 + 2 * R + 0.0005, R, MASS); return w; };
  for (const k of /** @type {const} */ (['foot', 'roll'])) {
    const a = lie(), b = lie();
    launch(a, { by: 0, a: 0, p: 0.8, from: { x: 0, z: 2 }, k, o: 1 }); launch(b, { by: 0, a: 0, p: 0.8, from: { x: 0, z: 2 }, k, o: 1, s: 1 });
    a.settle(); b.settle();
    assert.deepEqual(a.balls.map(q => [q.x, q.z]), b.balls.map(q => [q.x, q.z]), k);
  }
  const plain = s => { const w = makeWorld('yard'); w.add(0, 0, 2, R, MASS); launch(w, { by: 0, a: 0, p: 0.8, from: { x: 0, z: 2 }, s }); const sp = w.get(0).spin; w.settle(); return { sp, x: w.get(0).x }; };
  const curled = plain(1), straight = plain(0);   // the yard falls across, so compare with the same shot struck straight
  assert.equal(curled.sp, 1); assert.ok(curled.x - straight.x > 0.02, `curled left (+x) by ${(curled.x - straight.x).toFixed(3)} m`);
});
test('spin is repeatable: the same stroke lands on the same spot every time (moves replay on every phone)', () => {
  const play = () => { const w = makeWorld('turf'); w.add(0, 1, 2, R, MASS); launch(w, { by: 0, a: 10, p: 0.9, from: { x: 1, z: 2 }, s: -0.62 }); w.settle(); return [w.get(0).x, w.get(0).z]; };
  assert.deepEqual(play(), play());
});
test('bocce has no curl: its world ignores spin', () => {
  const w = new World({ decel: 1 }), b = w.add(0, 0, 0, 0.05, 1); w.strike(b, 0, 2, 1);
  assert.equal(b.spin, 0); w.settle(); assert.equal(b.x, 0);
});
