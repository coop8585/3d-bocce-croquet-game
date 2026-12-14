// The croquet course: a nine-wicket double diamond, laid out at 55 percent of the 100 ft by 50 ft tournament size (half
// size, then grown by a tenth in December 2026 so the lawns play longer). It comes with two
// surfaces (SURFACES below): Coop's graded backyard in long grass, and the beach club's thin turf on a level concrete slab.
// Frame: z runs up the lawn from the start stake to the turning stake; x across (the right-hand side going out is -x).
import { World, G, rollout } from '../common/world.js';
import { ft } from '../../lib/units.js';

/** Every distance on the lawn is the half-size layout times this: the length, the width, each wicket and stake, the grade. */
export const SCALE = 1.1;
const L = v => ft(v * SCALE);
export const LAWN = { half: L(12.5), len: L(50) };
export const R = 0.046, MASS = 0.45;
export const DECEL = 1.8;         // rolling deceleration in the backyard's 2 in of grass, m/s^2 (a modelling choice)
export const WICKET = { width: 0.2, height: 0.3, wire: 0.007 };
export const STAKE_R = 0.019;
export const MALLET_HEAD = ft(0.75);   // 9 inches
export const V_MAX = 6.2;         // ball speed off a full swing, m/s
// The balls in order of play: the classic six, then two more. ink is the text colour that reads on the ball's colour.
export const COLORS = [{ name: 'Blue', hex: '#1f55d6', ink: '#ffffff' }, { name: 'Red', hex: '#d8261c', ink: '#ffffff' }, { name: 'Black', hex: '#1b1b1f', ink: '#ffffff' }, { name: 'Yellow', hex: '#f0c419', ink: '#15211a' },
  { name: 'Green', hex: '#2ee66b', ink: '#15211a' }, { name: 'Orange', hex: '#f07f1c', ink: '#ffffff' }, { name: 'Purple', hex: '#8b3fd9', ink: '#ffffff' }, { name: 'Pink', hex: '#ff6fb5', ink: '#15211a' }];

export const STAKES = { start: { x: 0, z: L(3) }, turn: { x: 0, z: L(47) } };
// The nine wickets. Every wicket is run along the length of the lawn.
export const WICKETS = [
  { id: 'w1', x: 0, z: L(6) }, { id: 'w2', x: 0, z: L(9) },
  { id: 'w3', x: -L(9.5), z: L(17) }, { id: 'w4', x: 0, z: L(25) }, { id: 'w5', x: -L(9.5), z: L(33) },
  { id: 'w6', x: 0, z: L(41) }, { id: 'w7', x: 0, z: L(44) },
  { id: 'w8', x: L(9.5), z: L(33) }, { id: 'w9', x: L(9.5), z: L(17) },
];
// The order of play: out through seven wickets, the turning stake, home through seven, the finishing stake.
const W = (gate, dir) => ({ type: 'wicket', gate, dir });
export const SEQ = [W('w1', 1), W('w2', 1), W('w3', 1), W('w4', 1), W('w5', 1), W('w6', 1), W('w7', 1), { type: 'stake', post: 'turn' },
  W('w7', -1), W('w6', -1), W('w8', -1), W('w4', -1), W('w9', -1), W('w2', -1), W('w1', -1), { type: 'stake', post: 'start' }];
export const START = { x: 0, z: L(4.5) };   // a ball comes into play halfway between the start stake and the first wicket

// ---- the grade: a gentle cross-fall with low mounds and hollows between the wickets ----
const TILT = 0.01;
const BUMPS = [{ x: 2.3, z: 3.9, a: 0.15, s: 1.8 }, { x: -1.4, z: 6.3, a: -0.13, s: 1.9 }, { x: 1.7, z: 9.3, a: 0.14, s: 1.7 }, { x: -2.2, z: 12.4, a: -0.12, s: 1.7 }, { x: 2.7, z: 13.6, a: 0.1, s: 1.5 }]
  .map(b => ({ x: b.x * SCALE, z: b.z * SCALE, a: b.a, s: b.s * SCALE }));   // spread with the lawn; the same heights
/** Height of the lawn and its slope at (x, z). */
export function height(x, z) {
  let h = TILT * x, gx = TILT, gz = 0;
  for (const b of BUMPS) { const dx = x - b.x, dz = z - b.z, e = b.a * Math.exp(-(dx * dx + dz * dz) / (2 * b.s * b.s)); h += e; gx -= e * dx / (b.s * b.s); gz -= e * dz / (b.s * b.s); }
  return { h, gx, gz };
}

const LEVEL = { h: 0, gx: 0, gz: 0 }, level = () => LEVEL;

// ---- the surfaces ----
// decel: rolling resistance, m/s^2. drag: extra rolling resistance for each m/s of speed, 1/s. slide: sliding friction,
// m/s^2, for a ball just struck (it skids until it is down to 5/7 of its speed, then rolls; 0 = the grass grips at once).
// height: the grade. curl: what side spin does there (world.js, Curl): see CURL below.
export const SURFACES = {
  // Coop's backyard, and Coop has not mowed in a while: about 2 in of grass. The blades hold the ball back hard, and the
  // faster it goes the more of them it has to flatten (drag), so a full swing goes about 32 ft and the slopes matter less.
  yard: { decel: DECEL, drag: 0.04, slide: 0, height, curl: null },
  // 1/8 in turf on poured concrete: dead level and quick. A struck ball skids on the short pile (0.3 g) before it grips,
  // then rolls and rolls: a full swing would go about 71 ft, further than the 55 ft lawn, so a 6 in concrete curb closes
  // the lawn in (CURB) and a ball banks off it instead of going out.
  turf: { decel: 0.53, drag: 0, slide: 0.3 * G, height: level, curb: true, curl: null },
};
/**
 * Side spin from a pullback off the line of aim (the stroke's s, -1..1), per surface. Tuned so a full-spin full swing
 * finishes about 1 1/2 ft off its line in Coop's 2 in grass and about 3 ft off it by the far end of the beach club
 * (test/spin.test.js holds both), and a half-hearted wobble of the finger costs inches, not the shot.
 *   Long grass grips at once and scrubs the spin off fast: a sharp bend early, then the ball runs on straight.
 *   Short pile on concrete: the ball skids first and barely bends until it grips, then the spin lasts and the bend is long.
 */
export const CURL = {
  yard: { rate: 0.082, half: 1.0, decay: 0.6, skid: 1 },
  turf: { rate: 0.063, half: 1.0, decay: 0.25, skid: 0.25 },
};
SURFACES.yard.curl = CURL.yard; SURFACES.turf.curl = CURL.turf;
/**
 * The beach club's curb: poured concrete 6 in high, its inner face on the boundary line all the way round, so a croquet
 * ball (which never leaves the ground) can never go out. e: the share of the speed INTO the curb that comes back (a
 * composite ball on concrete, a modelling choice); keep: the share of the speed ALONG it that survives the bank. Off the
 * curb the ball is still spinning toward it, so it skids again before it rolls (reskid).
 */
export const CURB = { h: ft(0.5), e: 0.55, keep: 0.9 };
/** Does this court have a curb in place of a boundary? */
export const curbed = court => !!surfaceOf(court).curb;

/** The surface for a court id (an id that is not a court plays as the backyard). */
export const surfaceOf = court => (Object.hasOwn(SURFACES, court) ? SURFACES[court] : SURFACES.yard);
/** The grade of a court: a function of (x, z) giving the height and slope there. */
export const heightOn = court => surfaceOf(court).height;

export function makeWorld(court = 'yard') {
  const s = surfaceOf(court);
  const posts = [], gates = [];
  for (const w of WICKETS) {
    for (const s of [-1, 1]) posts.push({ id: `${w.id}:${s < 0 ? 'a' : 'b'}`, x: w.x + s * WICKET.width / 2, z: w.z, r: WICKET.wire, e: 0.45 });
    gates.push({ id: w.id, x: w.x, z: w.z, nx: 0, nz: 1, half: WICKET.width / 2 - WICKET.wire });
  }
  for (const id of ['start', 'turn']) posts.push({ id, x: STAKES[id].x, z: STAKES[id].z, r: STAKE_R, e: 0.4 });
  return new World({ decel: s.decel, drag: s.drag, slide: s.slide, height: s.height, curl: s.curl, posts, gates, restitution: 0.86, dt: 1 / 300, walls: curbWalls(court) });
}
/** The curb as the physics' walls (null on a court without one). */
function curbWalls(court) {
  return surfaceOf(court).curb ? { x0: -LAWN.half, x1: LAWN.half, z0: 0, z1: LAWN.len, e: CURB.e, keep: CURB.keep, reskid: true } : null;
}
/**
 * Where a ball struck from (x, z) along unit (ux, uz) at a pull of power will run, on the lawn alone (no other balls, no
 * wires): points every 0.1 s, up to where it stops or, if it banks off the curb more than once, up to the second bank.
 * For the aim line on a curbed court. speed: the speed the ball leaves at when that is not a normal shot's (a ball that
 * is sent leaves at a share of it).
 * @returns {{pts:{x:number,z:number}[], banks:number}}
 */
export function previewPath(court, x, z, ux, uz, power, speed = speedFor(power)) {
  const s = surfaceOf(court), w = new World({ decel: s.decel, drag: s.drag, slide: s.slide, height: s.height, dt: 1 / 300, walls: curbWalls(court) });
  const b = w.add(0, x, z, R, MASS), sp = speed, pts = [{ x, z }];
  w.strike(b, ux * sp, uz * sp);
  let banks = 0, k = 0;
  while (w.moving && w.time < 30) {
    w.step();
    const n = w.events.filter(e => e.type === 'wall').length; w.events.length = 0;
    if (n) { banks += n; pts.push({ x: b.x, z: b.z }); if (banks >= 2) break; }
    if (++k % 30 === 0) pts.push({ x: b.x, z: b.z });
  }
  const last = pts[pts.length - 1]; if (last.x !== b.x || last.z !== b.z) pts.push({ x: b.x, z: b.z });
  return { pts, banks };
}
/** Ball speed for a pull of 0..1. */
export const speedFor = power => V_MAX * Math.pow(Math.min(1, Math.max(0, power)), 1.2);
/** How far a ball goes on the level at that pull on that court, skid and drag included (for the aim line). */
export const reach = (power, court = 'yard') => rollout(speedFor(power), surfaceOf(court));
/** Bring a ball that has left the lawn back to a mallet head inside the boundary. Returns true if it moved. */
export function inBounds(b) {
  const mx = LAWN.half - MALLET_HEAD, x = Math.min(mx, Math.max(-mx, b.x)), z = Math.min(LAWN.len - MALLET_HEAD, Math.max(MALLET_HEAD, b.z));
  const moved = x !== b.x || z !== b.z; b.x = x; b.z = z; return moved;
}
export const outOfBounds = b => Math.abs(b.x) > LAWN.half || b.z < 0 || b.z > LAWN.len;
