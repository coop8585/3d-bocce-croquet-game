// Nine-wicket croquet by backyard rules: shots, wicket and stake bonuses, what a hit on another ball earns, partners set at
// the far stake, going out at the home stake, and the win. Pure logic: the 3D game (sims/croquet/game.js) plays a shot
// through the physics and hands the events here in the order they happened.
//
// A turn starts with one shot.
//   Running your next wicket in order, the right way: one more shot (two wickets in one shot: two).
//   Hitting the far stake in order: one more shot.
//   Hitting another ball: one thing, the striker's pick (OPTIONS):
//     foot    send it away with a foot on your own ball, which stays put. That is the shot.
//     roll    send it with no foot: both balls roll. That is the shot.
//     mallet  place your ball a mallet head from it and take one shot.
//     lie     leave your ball where it stopped and take one shot.
//   Each other ball earns that once in a turn; a wicket does not reset it.
// Bonus shots replace what was left, they do not pile up.
// A ball knocked through its next wicket or into its next stake by anyone gets the credit; its owner gets no shot for it.
//
// Two games (mode):
//   race   every player for themselves; the first ball to hit the home stake after every wicket wins.
//   teams  4, 6 or 8 balls. Everyone plays alone to the far stake; the order they hit it pairs them, first with last,
//          second with second-to-last. Hitting the home stake puts a ball out. A pair wins when both are out.
import { SEQ, COLORS } from './course.js';

export const OPTIONS = ['foot', 'roll', 'mallet', 'lie'];
const FAR = SEQ.findIndex(t => t.type === 'stake' && t.post === 'turn');

export function newMatch({ names = [], count = names.length || 2, mode = 'race' } = {}) {
  const n = Math.min(COLORS.length, Math.max(1, count));
  return { mode: mode === 'teams' ? 'teams' : 'race',
    players: Array.from({ length: n }, (_, i) => ({ id: i, name: names[i] || COLORS[i].name, color: COLORS[i].name, next: 0, inPlay: false, finished: false, rank: null })),
    turn: 0, strokes: 1, hit: [], phase: 'stroke', pending: null, send: null, order: [], winner: null, turns: 1, strokesPlayed: 0 };
}
export const target = (s, id = s.turn) => SEQ[s.players[id].next] || null;
/** "Wicket 3", "Far stake", "Home stake". */
export function targetName(s, id = s.turn) {
  const t = target(s, id), i = s.players[id].next;
  if (!t) return 'Finished';
  if (t.type === 'stake') return t.post === 'turn' ? 'Far stake' : 'Home stake';
  return `Wicket ${i < 7 ? i + 1 : i}`;   // 1 to 7 going out, 8 to 14 coming home
}
export const wicketsRun = p => SEQ.slice(0, p.next).filter(t => t.type === 'wicket').length;

/** The ball holding each place at the far stake, as far as it is certain: the last place is known once every other is taken. */
function places(s) {
  const n = s.players.length, at = s.order.slice(), left = s.players.filter(p => p.rank === null);
  if (left.length === 1 && n > 1) at[n - 1] = left[0].id;
  return at;
}
/** This ball's partner, once that is certain (teams only): the ball in the mirror place at the far stake. */
export function partnerOf(s, id) {
  if (s.mode !== 'teams') return null;
  const at = places(s), k = at.indexOf(id);
  if (k < 0) return null;
  const mate = at[s.players.length - 1 - k];
  return mate === undefined || mate === id ? null : mate;
}
/** The pairs that are certain, as [better place, worse place], in order of the better place. */
export function teams(s) {
  if (s.mode !== 'teams') return [];
  const at = places(s), n = s.players.length, out = [];
  for (let k = 0; k < n / 2; k++) { const a = at[k], b = at[n - 1 - k]; if (a !== undefined && b !== undefined && a !== b) out.push([a, b]); }
  return out;
}
/** The winner once ball id has gone out: that ball in a race; in teams its pair, if the partner is out too. */
function winnerWith(s, id) {
  if (s.mode !== 'teams') return [id];
  const pair = teams(s).find(t => t.includes(id));
  return pair && pair.every(k => s.players[k].finished) ? pair : null;
}

/**
 * Score one shot. events: the physics events in order (gate runs already netted, see netGateRuns):
 *   { type: 'gate', ball, gate, dir }, { type: 'post', ball, post }, { type: 'hit', a, b }  (ball ids are player ids).
 * Returns what happened, for the HUD: wickets and stake are the striker's own; hit is the ball the striker hit (or null);
 * others are balls knocked on to their next target; ranked reached the far stake and out went out, in the order it happened.
 */
export function resolveStroke(s, events) {
  if (s.phase !== 'stroke') throw new Error('not waiting for a shot');
  const me = s.turn, out = { wickets: 0, stake: null, hit: null, others: [], ranked: [], out: [], turnOver: false, earned: 0 };
  // In a send the two balls start in contact, so touching that ball again is not a new hit.
  const sent = s.send ? s.send.ball : null;
  s.strokesPlayed += 1; s.send = null;
  for (const e of events) {
    if (e.type === 'gate' || e.type === 'post') {
      const q = s.players[e.ball], t = q && SEQ[q.next]; if (!q || !t || q.finished) continue;
      const ok = e.type === 'gate' ? (t.type === 'wicket' && t.gate === e.gate && t.dir === e.dir) : (t.type === 'stake' && t.post === e.post);
      if (!ok) continue;
      if (q.id === me && out.hit !== null) continue;   // once the striker's ball has hit another, nothing it does later in the shot counts
      if (q.next === FAR) { q.rank = s.order.length; s.order.push(q.id); out.ranked.push(q.id); }
      q.next += 1;
      if (q.next >= SEQ.length) { q.finished = true; out.out.push(q.id); if (s.winner === null) s.winner = winnerWith(s, q.id); }
      if (q.id === me) { if (e.type === 'gate') out.wickets += 1; else out.stake = t.post; }
      else out.others.push(q.id);
    } else if (e.type === 'hit') {
      const other = e.a === me ? e.b : e.b === me ? e.a : null;
      if (other === null || other === sent || out.hit !== null || s.hit.includes(other) || !s.players[other] || s.players[other].finished) continue;
      out.hit = other; s.hit.push(other);
    }
  }
  if (s.winner !== null) { s.phase = 'over'; out.turnOver = true; return out; }
  if (s.players[me].finished) { endTurn(s); out.turnOver = true; return out; }   // out of the game: the turn goes with it
  out.earned = out.hit !== null ? 1 : Math.min(2, out.wickets + (out.stake === 'turn' ? 1 : 0));
  s.strokes -= 1;
  if (out.earned > 0) s.strokes = out.earned;
  // the choice needs the other ball on the lawn: one knocked out by this very shot leaves a plain shot instead
  if (out.hit !== null && !s.players[out.hit].finished) { s.phase = 'choose'; s.pending = { ball: out.hit }; return out; }
  if (s.strokes <= 0) { endTurn(s); out.turnOver = true; }
  return out;
}

/** After a hit: one of OPTIONS. Either way the striker has one shot; for 'foot' and 'roll' that shot is the send. Returns the ball that was hit. */
export function chooseAfterHit(s, option) {
  if (s.phase !== 'choose') throw new Error('no hit to choose after');
  if (!OPTIONS.includes(option)) throw new Error(`not an option: ${option}`);
  const ball = s.pending.ball;
  s.phase = 'stroke'; s.pending = null; s.strokes = 1;
  s.send = option === 'foot' || option === 'roll' ? { kind: option, ball } : null;
  return ball;
}

export function endTurn(s) {
  let k = s.turn;
  for (let i = 0; i < s.players.length; i++) { k = (k + 1) % s.players.length; if (!s.players[k].finished) break; }
  s.turn = k; s.strokes = 1; s.hit = []; s.phase = 'stroke'; s.pending = null; s.send = null; s.turns += 1;
  return s;
}
