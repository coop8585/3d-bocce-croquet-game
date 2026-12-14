import test from 'node:test';
import assert from 'node:assert/strict';
import { THREE } from '../lib/stage.js';
import { Figure, LOOK_ORDER } from '../lib/figure.js';
import { releasePoint } from '../sims/bocce/court.js';
import { poseThrower, relPose } from '../sims/bocce/game.js';

const HAND = Math.hypot(0.085, 0.045);   // game.js: wrist to the middle of the ball in a full-size hand
const THROWS = [[0.2, 0], [0.6, 0], [1, 0], [0.6, 0.5], [1, 1]];   // [pull, loft]
/** The ball in the hand at the moment it is let go: how far past the release point along the court, and how far to the side. */
function letGo(id, d, s, l) {
  const f = new Figure({ look: id }), rp = releasePoint(d, 0);
  const p = poseThrower(f, { rp, d, yaw: d > 0 ? 0 : 180, o: relPose(s, l), pull: s });
  return { f, p, along: (p.z - rp.z) * d, across: (p.x - rp.x) * d };
}

test('every thrower lets the ball go where a full-size player does: a junior stands nearer the line, so a shorter arm still reaches it', () => {
  for (const d of [1, -1]) for (const [s, l] of THROWS) {
    const big = letGo('polo', d, s, l);
    for (const id of LOOK_ORDER) {
      const me = letGo(id, d, s, l), at = `${id}, pull ${s}, loft ${l}, dir ${d}`;
      assert.ok(Math.abs(me.along) <= Math.abs(big.along) + 0.05, `${at}: ${(me.along * 39.37).toFixed(1)} in along the court from the release point, a full-size player ${(big.along * 39.37).toFixed(1)} in`);
      assert.ok(Math.abs(me.across) <= Math.abs(big.across) + 0.05, `${at}: ${(me.across * 39.37).toFixed(1)} in to the side`);
      // a junior's hand is exactly where the full-size player's is, drawn to their size about the release point
      if (!me.f.junior) continue;
      const k = me.f.size, off = Math.hypot(me.along - big.along * k, me.across - big.across * k, me.p.y - big.p.y * k);
      assert.ok(off < 0.03, `${at}: the hand is ${(off * 39.37).toFixed(1)} in from where the stance drawn to size puts it`);
    }
  }
});

test('the ball sits in the throwing hand: a hand\'s length from the wrist, the junior\'s hand being smaller', () => {
  for (const id of LOOK_ORDER) for (const [s, l] of THROWS) {
    const { f, p } = letGo(id, 1, s, l), wrist = f.j.wristR.getWorldPosition(new THREE.Vector3());
    assert.ok(Math.abs(p.distanceTo(wrist) - HAND * (f.junior ? f.size : 1)) < 1e-6, `${id}: ${p.distanceTo(wrist).toFixed(3)} m from the wrist`);
  }
});

test('both feet of every thrower are on the court as the ball is let go', () => {
  for (const id of LOOK_ORDER) for (const [s, l] of THROWS) {
    const { f } = letGo(id, 1, s, l), plant = 0.078 * (f.junior ? f.size : 1);
    for (const side of ['L', 'R']) { const y = f.j['ankle' + side].getWorldPosition(new THREE.Vector3()).y; assert.ok(Math.abs(y - plant) < 0.005, `${id} pull ${s}: ${side} ankle at ${y.toFixed(3)}`); }
  }
});
