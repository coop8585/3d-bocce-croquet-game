// The croquet bot: what a ball with no person on it does on its shot. Pure: no drawing and no DOM.
//
// It lists a few shots worth trying, plays each one on a copy of the match (the same physics as the real thing, with a
// perfect swing), keeps the one that comes out best, and then swings it with error, as a person would (swingError).
//
// What it weighs, in the spirit of six-wicket tactics played under Coop's house rules:
//   its own wickets and stakes first; a hit (the four choices) next; where its ball stops for the next one;
//   while the turn goes on, a ball it has not used yet lying near where it stops (a pivot or pioneer to keep a break going);
//   when the turn ends, not leaving its ball close to an opponent's (who would send it away) and not losing a bonus shot by
//   running a ball off the lawn (USCA 8.1); half a wicket for a ball stopped in the jaws (it finishes next shot, USCA 4.1).
// It knows a turn has one hit (once it is used, no ball is worth hitting) and that a hit is worth nothing
// before its ball has run wicket 1 (USCA 5.3). After a hit it can lie, take a mallet head, send an opponent away with a
// foot on (or with no foot, its own ball rolling on toward its wicket: a split), or send a stranded partner on its way.
// It reads the grade of Coop's backyard as a person reads a putt: a shot at its wicket or a stake is aimed off by however
// far the slope carries the ball (aimThrough).
import { SEQ, WICKETS, STAKES, WICKET, R, makeWorld, reach } from './course.js';
import { partnerOf, chooseAfterHit } from './rules.js';
import { enter, launch, placeAgainst, placeMalletHead, playMove } from './shots.js';

/** @typedef {import('../common/world.js').World} World */
/** @typedef {import('./shots.js').Move} Move */
/** @typedef {{x:number, z:number}} Spot */
/** @typedef {{a:number, p:number, from:Spot, score:number, option:string|null, k?:'foot'|'roll', o?:number}} Pick a shot with a perfect swing, how good it came out, and the choice after a hit it follows */

// The error on a bot's swing (swingError). AIM_ERR: degrees, POWER_ERR: share of a full pull, SPIN_ERR: side spin. Each
// is the spread of a bell-shaped error (the mean of three uniform draws, so most swings are close and few are far), and one
// swing in MISHIT_ODDS is a mishit with MISHIT times the spread. Tuned 2026-12-13 so bots make 10 percent fewer of the
// wickets, stakes and hits they set out to make than with the old flat +/-1.2 deg, +/-0.06 swing, on the same lawns and
// the same random draws: 88.9 percent of them before, 80.3 after, -9.6 percent (494 shots from 600 lawn positions in
// all-bot Teams games, 8 draws each). The long, quick turf magnifies an error more than the grass does (-12 percent
// there, -7 in the yard). test/croquet-bot.test.js holds it between -5 and -15 percent.
export const AIM_ERR = 2.9, POWER_ERR = 0.115, SPIN_ERR = 0.15, MISHIT_ODDS = 0.08, MISHIT = 2.5;
// What the bot believes its aim is good for when it decides whether to shoot at a wicket (the old swing, so it still takes
// on the wickets it used to and misses a few more of them).
const PLAN_AIM_ERR = 1.2;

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

const AIM_TRIES = 4, AIM_WITHIN = 0.003;   // it reads the slope up to 4 times, until the ball passes within 3 mm of the mark
/**
 * The aim that rolls a ball struck from `from` at pull p over the spot `to` (the middle of a wicket, or a stake) on this
 * court. On the level that is straight at it. On a slope the ball bends downhill, so it tries the shot on the bare lawn (no
 * wires, stakes or other balls) and turns its aim by however far to the side of the spot the ball went by, a few times over.
 * @param {string} court @param {Spot} from @param {Spot} to @param {number} p
 */
export function aimThrough(court, from, to, p) {
  const d = dist(from, to), ux = (to.x - from.x) / d, uz = (to.z - from.z) / d;
  let a = headingTo(from, to);
  for (let i = 0; i < AIM_TRIES; i++) {
    const w = makeWorld(court); w.posts = []; w.add(0, from.x, from.z, R, 1);
    launch(w, { by: 0, a, p, from });
    const b = w.get(0); let side = null;
    while (w.moving && w.time < 30) {
      const px = b.x, pz = b.z; w.step();
      const along = (b.x - from.x) * ux + (b.z - from.z) * uz;
      if (along < d) continue;
      // it has drawn level with the spot: how far to the side it goes by (positive: the way a larger aim turns it)
      const back = (px - from.x) * ux + (pz - from.z) * uz, f = along > back ? (d - back) / (along - back) : 1;
      side = (px + (b.x - px) * f - to.x) * uz - (pz + (b.z - pz) * f - to.z) * ux;
      break;
    }
    if (side === null || Math.abs(side) < AIM_WITHIN) break;   // on the mark, or it stops short and there is nothing to read
    a -= Math.atan2(side, d) / D2R;
  }
  return a;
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
  const through = (to, extra) => { const p = pullFor(Math.max(0.1, dist(from, to) + extra), court); return { a: aimThrough(court, from, to, p), p }; };
  if (g && !g.dir) for (const e of PAST) shots.push(through(g.at, e));   // a stake: at it, allowing for the slope
  else if (g) {
    const ahead = g.dir * (g.at.z - from.z), d = dist(from, g.at), angle = Math.atan2(Math.abs(g.at.x - from.x), ahead) / D2R;
    const room = (GAP * Math.cos(angle * D2R) - 2 * R) / 2;   // the play each side of the ball as it goes through
    if (ahead > R && angle <= MAX_ANGLE && room / (d * Math.tan(PLAN_AIM_ERR * D2R)) >= MIN_CHANCE) for (const e of PAST) shots.push(through(g.at, e));
    else {   // no shot at the wicket from here: go and lie in front of it (or just to the side, if the wicket is in the way)
      const side = from.x < g.at.x ? -1 : 1;
      shots.push(at(g.spot, 0), at(g.spot, -0.12 * dist(from, g.spot)), at({ x: g.spot.x + side * 0.6, z: g.spot.z }, 0));
    }
  }
  // a ball is worth hitting once its own ball is in the game (through wicket 1), and only while the turn's one hit is unused
  const near = s.players[me].next === 0 || s.hit.length > 0 ? [] : world.balls.filter(o => o.id !== me && dist(from, o) <= HIT_RANGE)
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

const PIVOT = 3, PIVOT_V = 10;       // while the turn goes on and its one hit is unused, a ball within 3 m of where it stops: up to +10
const EXPOSED = 2.5, EXPOSED_V = 8;  // its ball left within 2.5 m of an opponent's when the turn ends: up to -8 each
const HALF_WICKET = 45;              // stopped in the jaws of its wicket: half the worth of running it
const LOST_BONUS = 60;               // ran a wicket or the far stake but put a ball off the lawn, which ends the turn

/** How good a result is for the striker: its own wickets and stakes, a hit, where its ball stops, and who else got on. */
function worth(t, me) {
  const { c, w, result, moved } = t, b = w.get(me), g = goal(c, me);
  let v = 100 * (result.wickets + (result.stake ? 1 : 0)) + (result.hit !== null ? 40 : 0);
  if (c.winner && c.winner.includes(me)) v += 1000;
  if (b && g) v -= 3 * dist(b, g.spot);
  if (moved.includes(me)) v -= 30;
  if (c.players[me] && c.players[me].begun) v += HALF_WICKET;
  if (result.offEnds && (result.wickets || result.stake)) v -= LOST_BONUS;
  for (const id of result.others) v += partnerOf(c, id) === me ? 15 : -15;
  if (!b || c.phase === 'over') return v;
  const others = w.balls.filter(o => o.id !== me && c.players[o.id] && !c.players[o.id].finished);
  if (!result.turnOver && c.turn === me) {   // the break goes on: a fresh ball close by is the next shot after this one
    if (c.players[me].next > 0 && c.phase === 'stroke' && c.hit.length === 0) {
      const near = others.reduce((m, o) => Math.min(m, dist(b, o)), Infinity);
      if (near < PIVOT) v += PIVOT_V * (1 - near / PIVOT);
    }
  } else {                                      // the turn is over: do not leave the ball where an opponent can use it
    const mate = partnerOf(c, me);
    for (const o of others) if (o.id !== mate && c.players[o.id].inPlay) { const d = dist(b, o); if (d < EXPOSED) v -= EXPOSED_V * (1 - d / EXPOSED); }
  }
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

/**
 * The best way to send ball oid. An opponent goes away from what it is going for (straight back or to either side); a
 * partner goes toward its own next target. kind: 'foot' (the striker's ball stays) or 'roll' (it rolls on too, so the
 * striker's own progress counts: a split). @returns {Pick}
 */
function bestSend(s, world, court, oid, kind, option) {
  const me = s.turn, o = world.get(oid), og = goal(s, oid), mine = goal(s, me), mate = partnerOf(s, me) === oid;
  const toward = og ? headingTo(o, og.spot) : 0, away = og ? headingTo(og.at, o) : 0, b0 = world.get(me);
  const lines = mate ? [toward, toward + 15, toward - 15] : kind === 'roll' && mine ? [headingTo(o, mine.spot), away, away + 45, away - 45] : [away, away + 90, away - 90];
  let best = null;
  for (const line of lines) {
    const scratch = copyOf(world, court), b = scratch.get(me), a = placeAgainst(scratch, b, scratch.get(oid), line), from = spotOf(b);
    for (const p of mate ? [pullFor(Math.max(0.3, dist(o, og.spot)) / (kind === 'foot' ? 0.9 : 0.85), court), SEND_PULL] : [SEND_PULL]) {
      const t = tryMove(s, world, court, { by: me, a, p, from, k: kind, o: oid }, option), after = t.w.get(oid);
      // twice the metres it adds between an opponent and its target, or takes off a partner's
      let score = og && after ? 2 * (mate ? dist(o, og.spot) - dist(after, og.spot) : dist(after, og.at) - dist(o, og.at)) : 0;
      for (const id of t.result.others) score += partnerOf(t.c, id) === me ? 15 : -15;
      if (kind === 'roll') {   // a split: the striker's ball rolls too, so its own progress counts as a plain shot's would
        const mb = t.w.get(me);
        score += 100 * (t.result.wickets + (t.result.stake ? 1 : 0)) + (mine && mb && b0 ? 3 * (dist(b0, mine.spot) - dist(mb, mine.spot)) : 0);
        if (t.result.offEnds || t.moved.includes(me)) score -= 30;
      }
      if (!best || score > best.score) best = { a, p, from, score, option, k: kind, o: oid };
    }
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
  const mate = partnerOf(s, me) === oid;
  // an opponent well placed for its own wicket, or no good shot of our own: send it away, foot on, or split with no foot
  if (!mate && og && (dist(o, og.spot) <= SEND_NEAR || pick.score < NO_GOOD)) {
    for (const kind of /** @type {const} */ (['foot', 'roll'])) { const send = bestSend(s, world, court, oid, kind, kind); if (send.score > pick.score) pick = send; }
  }
  // a partner stranded far from its wicket, when there is no good shot of our own: send it on its way, foot on
  if (mate && og && dist(o, og.spot) > 2 * SEND_NEAR && pick.score < NO_GOOD) {
    const send = bestSend(s, world, court, oid, 'foot', 'foot');
    if (send.score > -pick.score / 3) pick = send;
  }
  return pick;
}

/** One error on a swing, bell-shaped (the mean of three draws) with the odd mishit. @param {() => number} rng */
function jitter(rng, spread, big) { const u = (rng() + rng() + rng()) / 1.5 - 1; return u * spread * big; }
/**
 * How far a bot's swing strays from the shot it meant: aim (degrees), pull (share of a full pull) and side spin. One
 * mishit roll for the swing, then the three errors. Exported for the accuracy test.
 * @param {() => number} rng @returns {{a:number, p:number, s:number}}
 */
export function swingError(rng) {
  const big = rng() < MISHIT_ODDS ? MISHIT : 1;
  return { a: jitter(rng, AIM_ERR, big), p: jitter(rng, POWER_ERR, big), s: jitter(rng, SPIN_ERR, big) };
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
  const e = swingError(rng), a = pick.a + e.a, p = clamp(pick.p + e.p, MIN_PULL, 1), sp = Math.round(clamp(e.s, -1, 1) * 100) / 100;
  // a send carries no spin (Coop's house rules); a plain shot carries what the swing put on it
  return pick.k ? { by: me, a, p, from: pick.from, k: pick.k, o: pick.o } : { by: me, a, p, from: pick.from, ...(sp ? { s: sp } : {}) };
}
