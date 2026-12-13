// The croquet bot: what a ball with no person on it does on its shot. Pure: no drawing and no DOM.
//
// It lists a few shots worth trying, plays each one on a copy of the match (the same physics as the real thing, with a
// perfect swing), keeps the one that comes out best, and then swings it with a little error, as a person would.
import { SEQ, WICKETS, STAKES, WICKET, R, makeWorld, reach } from './course.js';
import { partnerOf, chooseAfterHit } from './rules.js';
import { enter, placeAgainst, placeMalletHead, playMove } from './shots.js';

/** @typedef {import('../common/world.js').World} World */
/** @typedef {import('./shots.js').Move} Move */
/** @typedef {{x:number, z:number}} Spot */
/** @typedef {{a:number, p:number, from:Spot, score:number, option:string|null, k?:'foot'|'roll', o?:number}} Pick a shot with a perfect swing, how good it came out, and the choice after a hit it follows */

// The error on a bot's swing: its aim in degrees and its pull as a share of a full pull, each anywhere within plus or minus this.
export const AIM_ERR = 1.2, POWER_ERR = 0.06;

const APPROACH = 0.9;            // a ball lines up for a wicket this far in front of it, m
const PAST = [0.5, 1.0, 1.6];    // a shot at a wicket or stake is hit to stop this far beyond it, m
const MAX_ANGLE = 35;            // it shoots at a wicket only from within this many degrees of the wicket's line,
const MIN_CHANCE = 0.45;         // and only when a swing with its usual error would get through about this often
const HIT_RANGE = 6, HIT_PAST = 1.5, HIT_MOST = 4;   // it shoots at balls within 6 m, hit to stop 1.5 m beyond, the nearest four
const SEND_PULL = 0.9;           // how hard it sends a ball away
const SEND_NEAR = 2;             // it sends an opponent lying this close to where that ball wants to be, m,
const NO_GOOD = -9;              // or when its own best shot scores worse than this (it would stop over 3 m from where it wants to be)
const MIN_PULL = 0.04;           // the lightest swing the game plays
const D2R = Math.PI / 180, GAP = WICKET.width - 2 * WICKET.wire;

/** A small repeatable random source (mulberry32): the same seed gives the same numbers, each in [0, 1). @param {number} seed */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const headingTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z) / D2R;
const spotOf = b => ({ x: b.x, z: b.z });
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** The pull that rolls a ball that far on the level of that court (a full pull if it cannot go that far). */
function pullFor(metres, court) {
  if (reach(1, court) <= metres) return 1;
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (reach(mid, court) < metres) lo = mid; else hi = mid; }
  return Math.max(MIN_PULL, hi);
}

/** What ball id is going for: the wicket or stake itself (at), and the spot it wants to lie on for it (a stake: the stake). */
function goal(s, id) {
  const t = SEQ[s.players[id].next]; if (!t) return null;
  if (t.type === 'stake') return { at: STAKES[t.post], spot: STAKES[t.post], dir: 0 };
  const w = WICKETS.find(k => k.id === t.gate);
  return { at: w, spot: { x: w.x, z: w.z - t.dir * APPROACH }, dir: t.dir };
}

/** A copy of the lawn with every ball where it lies. @param {World} world @returns {World} */
function copyOf(world, court) {
  const w = makeWorld(court);
  for (const o of world.balls) w.add(o.id, o.x, o.z, o.r, o.m);
  return w;
}

/** The plain shots worth trying with the striker's ball lying at from: each is an aim and a pull. */
function plainShots(s, world, court, from) {
  const me = s.turn, g = goal(s, me), shots = [];
  const at = (to, extra) => ({ a: headingTo(from, to), p: pullFor(Math.max(0.1, dist(from, to) + extra), court) });
  if (g && !g.dir) for (const e of PAST) shots.push(at(g.at, e));   // a stake: straight at it
  else if (g) {
    const ahead = g.dir * (g.at.z - from.z), d = dist(from, g.at), angle = Math.atan2(Math.abs(g.at.x - from.x), ahead) / D2R;
    const room = (GAP * Math.cos(angle * D2R) - 2 * R) / 2;   // the play each side of the ball as it goes through
    if (ahead > R && angle <= MAX_ANGLE && room / (d * Math.tan(AIM_ERR * D2R)) >= MIN_CHANCE) for (const e of PAST) shots.push(at(g.at, e));
    else {   // no shot at the wicket from here: go and lie in front of it (or just to the side, if the wicket is in the way)
      const side = from.x < g.at.x ? -1 : 1;
      shots.push(at(g.spot, 0), at(g.spot, -0.12 * dist(from, g.spot)), at({ x: g.spot.x + side * 0.6, z: g.spot.z }, 0));
    }
  }
  const near = world.balls.filter(o => o.id !== me && !s.hit.includes(o.id) && dist(from, o) <= HIT_RANGE)
    .sort((p, q) => dist(from, p) - dist(from, q) || p.id - q.id).slice(0, HIT_MOST);
  for (const o of near) shots.push(at(o, HIT_PAST));
  if (!shots.length) shots.push({ a: 0, p: 0.3 });
  return shots;
}

/** Play a move on a copy of the match, after the choice it follows (if any). Returns the copies and what happened. */
function tryMove(s, world, court, move, option) {
  const c = structuredClone(s), w = copyOf(world, court);
  if (option) chooseAfterHit(c, option);
  return { c, w, ...playMove(c, w, move) };
}

/** How good a result is for the striker: its own wickets and stakes, a hit, where its ball stops, and who else got on. */
function worth(t, me) {
  const { c, w, result, moved } = t, b = w.get(me), g = goal(c, me);
  let v = 100 * (result.wickets + (result.stake ? 1 : 0)) + (result.hit !== null ? 40 : 0);
  if (c.winner && c.winner.includes(me)) v += 1000;
  if (b && g) v -= 3 * dist(b, g.spot);
  if (moved.includes(me)) v -= 30;
  for (const id of result.others) v += partnerOf(c, id) === me ? 15 : -15;
  return v;
}

/** The best plain shot from a spot, tried after the choice it follows (if any). @returns {Pick} */
function bestPlain(s, world, court, from, option) {
  let best = null;
  for (const shot of plainShots(s, world, court, from)) {
    const score = worth(tryMove(s, world, court, { by: s.turn, a: shot.a, p: shot.p, from }, option), s.turn);
    if (!best || score > best.score) best = { ...shot, from, score, option };
  }
  return best;
}

/** The best way to send ball oid away: straight away from what it is going for, or to either side. kind: 'foot' or 'roll'. @returns {Pick} */
function bestSend(s, world, court, oid, kind, option) {
  const me = s.turn, o = world.get(oid), og = goal(s, oid), away = og ? headingTo(og.at, o) : 0;
  let best = null;
  for (const turn of [0, 90, -90]) {
    const scratch = copyOf(world, court), b = scratch.get(me), a = placeAgainst(scratch, b, scratch.get(oid), away + turn), from = spotOf(b);
    const t = tryMove(s, world, court, { by: me, a, p: SEND_PULL, from, k: kind, o: oid }, option), after = t.w.get(oid);
    let score = og && after ? 2 * (dist(after, og.at) - dist(o, og.at)) : 0;   // twice the metres it adds between that ball and its target
    for (const id of t.result.others) score += partnerOf(t.c, id) === me ? 15 : -15;
    if (!best || score > best.score) best = { a, p: SEND_PULL, from, score, option, k: kind, o: oid };
  }
  return best;
}

/** The shot the bot would make with a perfect swing, and the choice after a hit that goes with it. @returns {Pick} */
function decide(s, world, court) {
  const me = s.turn, here = spotOf(world.get(me));
  if (s.phase !== 'choose') return s.send && world.get(s.send.ball) ? bestSend(s, world, court, s.send.ball, s.send.kind, null) : bestPlain(s, world, court, here, null);
  const oid = s.pending.ball, o = world.get(oid), g = goal(s, me), og = goal(s, oid);
  // where it lies, or a mallet head from the ball it hit, on the side of where it wants to go next
  const scratch = copyOf(world, court), b = scratch.get(me);
  placeMalletHead(scratch, b, scratch.get(oid), g ? headingTo(o, g.spot) : 0);
  const lie = bestPlain(s, world, court, here, 'lie'), mallet = bestPlain(s, world, court, spotOf(b), 'mallet');
  let pick = mallet.score >= lie.score ? mallet : lie;
  // send it away, foot on: never a partner, and only a ball that is well placed for its own wicket, or when there is no good shot to play instead
  if (partnerOf(s, me) !== oid && og && (dist(o, og.spot) <= SEND_NEAR || pick.score < NO_GOOD)) {
    const send = bestSend(s, world, court, oid, 'foot', 'foot');
    if (send.score > pick.score) pick = send;
  }
  return pick;
}

/**
 * The bot's shot for the ball whose turn it is. It brings the ball into play if it is not yet, makes the choice after a hit
 * (and places the ball for it), and returns the move to play. It does not play it.
 * @param {object} s the match @param {World} world @param {string} court @param {() => number} rng numbers in [0, 1)
 * @returns {Move}
 */
export function botMove(s, world, court, rng) {
  const me = s.turn;
  if (!s.players[me].inPlay || !world.get(me)) enter(s, world, me);
  const pick = decide(s, world, court), b = world.get(me);
  if (pick.option) chooseAfterHit(s, pick.option);
  b.x = pick.from.x; b.z = pick.from.z;
  const a = pick.a + (rng() * 2 - 1) * AIM_ERR, p = clamp(pick.p + (rng() * 2 - 1) * POWER_ERR, MIN_PULL, 1);
  return pick.k ? { by: me, a, p, from: pick.from, k: pick.k, o: pick.o } : { by: me, a, p, from: pick.from };
}
