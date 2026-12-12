# Croquet Teams Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make croquet play by Cooper's backyard rules: a Teams game for 4, 6 or 8 balls with bots, four choices after hitting a ball, and a bot standing in for anyone who leaves an online match.

**Architecture:** Pure logic first, drawing last. `rules.js` (scoring, partners, the win), `shots.js` (placing balls, launching the three kinds of shot, playing a move to rest) and `bot.js` (bot decisions) import no DOM and no three.js, and are tested in Node. `game.js` stays the one file that draws and takes the finger; it calls those three. `room.mjs` learns modes, bot seats, who may play for a bot, leave and back, and a rules version.

**Tech Stack:** plain ES modules, three.js r160 (vendored), `node:test`, esbuild, one Netlify Function with Netlify Blobs.

**Spec:** `docs/superpowers/specs/2026-12-12-croquet-teams-design.md`. Read it first; this plan argues from it.

## Global Constraints

- Feet, inches and mph on screen. Never metric.
- The ball physics stays deterministic. A move travels as aim, power and a snapshot of the result; other phones replay it, then take the snapshot as the truth.
- Every new move field is added to the checks in `netlify/functions/room.mjs`.
- A normal shot must feel as it does today: do not change `speedFor`, `V_MAX`, the swing animation, or the aim-then-power steps.
- Nothing under `sims/bocce/` changes, and bocce rooms behave as they do today.
- Eight figures are never all built or drawn when one is on screen.
- Sharing one phone stays the side option on the home screen.
- On-screen croquet copy says "shot", "far stake" and "home stake". Button labels and messages are copied exactly from this plan.
- No new npm dependencies (a plan decision, not the spec's).
- `npm run check` passes at the end of every task. `npm ci` comes first: nothing is installed yet. Between Task 1 and Task 5 croquet is broken in the browser, because `game.js` still calls the old rules; the checks do not catch that, and it is expected on this branch.
- Work on branch `croquet-teams`. Commit locally at the end of each task, ending each message with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. The repo's git identity is already a GitHub no-reply address. Do not push, and never touch `upstream`: pushing and the pull request wait for Cooper's yes.

## Review Focus

Failure modes the spec implies that are most likely to bite a player. Each has its test in the task named.

1. A ball is hit and put out in the same shot (it rolls into the home stake). The striker gets one plain shot and no buttons, because the ball is no longer there to send. (Task 1)
2. Two balls reach the far stake in one shot, or one is knocked there by somebody else. Ranks follow the order it happened, and partners follow the ranks. (Task 1)
3. A ball is placed a mallet head away, or against another ball, right at the boundary or on top of a third ball or a wire. It ends up inside the lawn and clear of everything. (Task 2)
4. The phone playing the bots and a returning person both send a move for the same seat. Only one lands, and the other phone falls back to the room's state. (Tasks 4 and 9)
5. The phone that plays the bots reloads in the middle of a bot's turn, or everyone leaves and one person comes back. The bot's turn resumes and the match is not stuck. (Task 9)

## File Map

| File | Change | Responsibility |
|---|---|---|
| `sims/common/version.js` | create | `CROQUET_VERSION`, shared by the phone and the room function |
| `sims/croquet/course.js` | modify | eight ball colours |
| `sims/croquet/rules.js` | rewrite | turns, bonus shots, the four choices, far-stake order, partners, out, the win |
| `sims/croquet/shots.js` | create | entering a ball, placing, launching normal / foot / roll shots, rolling to rest, bringing balls in, `playMove` |
| `sims/croquet/bot.js` | create | what a bot does on its shot |
| `sims/croquet/game.js` | modify | drawing, the finger, the choice buttons, HUD, bot turns, leave and back |
| `netlify/functions/room.mjs` | modify | modes, seats, bots, driver rule, `k`/`o` checks, `left`/`back`, version |
| `lib/net.js` | modify | send the version; remember a seat that was left |
| `app.js`, `app.css` | modify | home screen, lobby, starting games, rejoin |
| `scripts/dev-server.mjs` | create | local static server with the room function in memory (dev only, not in the build) |
| `scripts/preview.html` | modify | `mode` and `bots` query parameters |
| `test/croquet-rules.test.js` | rewrite | rules |
| `test/croquet-shots.test.js`, `test/croquet-bot.test.js` | create | shots, bots |
| `test/room.test.js`, `test/physics.test.js` | modify | room contract; one test that reads `winner` |
| `README.md`, `CLAUDE.md` | modify | rules sections |

Browser checks in Tasks 5 to 9 use the `webapp-testing` skill (Playwright) against `node scripts/dev-server.mjs`. Scripts for those checks live in the session scratch folder and are not committed. `window.__game.tick(seconds)` fast-forwards the game clock.

---

### Task 1: Eight colours and the rules engine

**Files:**
- Create: `sims/common/version.js`
- Modify: `sims/croquet/course.js` (`COLORS`)
- Rewrite: `sims/croquet/rules.js`
- Rewrite: `test/croquet-rules.test.js`
- Modify: `test/physics.test.js:83-105`

**Interfaces:**
- Produces, `sims/common/version.js`: `export const CROQUET_VERSION = 2;`
- Produces, `course.js`: `COLORS` has eight entries `{ name, hex, ink }` in this order: Blue `#1f55d6`, Red `#d8261c`, Black `#1b1b1f`, Yellow `#f0c419` (unchanged), Green `#2ee66b`, Orange `#f07f1c`, Purple `#8b3fd9`, Pink `#ff6fb5`. `ink` is the text colour that reads on the ball colour: `#15211a` for Yellow, Green and Pink, `#ffffff` for the rest.
- Produces, `rules.js`:
  - `OPTIONS = ['foot', 'roll', 'mallet', 'lie']`
  - `newMatch({ names = [], count = names.length || 2, mode = 'race' })`, count clamped to 1..8. State: `{ mode, players: [{ id, name, color, next, inPlay, finished, rank }], turn, strokes, hit: [], phase: 'stroke'|'choose'|'over', pending: null|{ ball }, send: null|{ kind: 'foot'|'roll', ball }, order: [], winner: null|number[], turns, strokesPlayed }`. `rank` is the 0-based place in `order` (far-stake arrivals) or `null`. `hit` replaces `dead`. `send` replaces `croquetShot`/`croquetBall`.
  - `target(s, id)`, `wicketsRun(p)` as today. `targetName(s, id)` returns `'Far stake'` and `'Home stake'` for the stakes.
  - `resolveStroke(s, events)` returns `{ wickets, stake, hit, others, ranked, out, turnOver, earned }` (`hit`: ball id or null; `ranked`, `out`: ids, in the order it happened).
  - `chooseAfterHit(s, option)` returns the ball that was hit. Sets `phase = 'stroke'`, `strokes = 1`, and `send = { kind, ball }` for `foot`/`roll`, else `null`.
  - `endTurn(s)`, `partnerOf(s, id)` (id or null), `teams(s)` (the certain pairs as `[a, b]`, better rank first, pairs in rank order).

- [ ] **Step 1: Install and take a baseline**

Run: `npm ci` then `npm run check`
Expected: lint, typecheck, all tests and the build pass. Commit the two docs: `git add docs/superpowers && git commit -m "Croquet Teams: design and plan"`.

- [ ] **Step 2: Rewrite `test/croquet-rules.test.js`**

Keep the helpers `gate`, `hit`, `post` and these existing tests, adjusted to the new names: the course shape; rotation (now `['Blue','Red','Black','Yellow']` for `count: 4`, and all eight names for `count: 8`); one wicket earns one shot and two earn two; the wrong wicket or direction earns nothing; another ball knocked through its wicket scores but earns no shot; the home stake early does nothing. Replace the roquet and deadness tests with:

```js
const ranked = (s, ids) => { for (const id of ids) { s.players[id].next = 7; resolveStroke(s, [post(id, 'turn')]); s.turn = 0; s.strokes = 1; s.phase = 'stroke'; } };

test('a hit gives one thing: the four options, then one shot', () => {
  const s = newMatch({ count: 2 });
  const r = resolveStroke(s, [hit(0, 1)]);
  assert.equal(r.hit, 1); assert.equal(s.phase, 'choose'); assert.deepEqual(s.pending, { ball: 1 });
  assert.equal(chooseAfterHit(s, 'lie'), 1);
  assert.equal(s.phase, 'stroke'); assert.equal(s.strokes, 1); assert.equal(s.send, null);
  assert.equal(resolveStroke(s, []).turnOver, true); assert.equal(s.turn, 1);
});
test('a foot-on send is the shot: the turn ends, and the sent ball keeps what it scores', () => {
  const s = newMatch({ count: 2 });
  resolveStroke(s, [hit(0, 1)]); chooseAfterHit(s, 'foot');
  assert.deepEqual(s.send, { kind: 'foot', ball: 1 });
  const r = resolveStroke(s, [gate(1, 'w1', 1)]);
  assert.deepEqual(r.others, [1]); assert.equal(s.players[1].next, 1); assert.equal(r.turnOver, true); assert.equal(s.turn, 1);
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
  assert.deepEqual(r.ranked, [3, 2]); assert.deepEqual(s.order, [3, 2]); assert.equal(s.players[3].rank, 0);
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
  resolveStroke(s, [post(0, 'start')]);
  assert.deepEqual(s.winner, [0]); assert.equal(s.phase, 'over');
});
test('names and size: Far stake, Home stake, and eight players fit a move', () => {
  const s = newMatch({ count: 8, mode: 'teams', names: Array(8).fill('Fourteen chars') });
  s.players[0].next = 7; assert.equal(targetName(s), 'Far stake');
  s.players[0].next = 15; assert.equal(targetName(s), 'Home stake');
  assert.ok(JSON.stringify(s).length < 3000);
});
```

- [ ] **Step 3: Run it and see it fail**

Run: `node --test test/croquet-rules.test.js`
Expected: FAIL (`chooseAfterHit` is not exported).

- [ ] **Step 4: Write `version.js`, the eight colours, and the new `rules.js`**

The rule order inside `resolveStroke`, which the tests pin only in part:
1. Take `s.send` and clear it. A hit on `send.ball` is ignored for the whole shot.
2. Walk the events in order. A gate or post that matches a ball's next target advances that ball (any ball, whoever struck). The far stake gives it the next rank. Passing the last target sets `finished` and adds it to `out`. For the striker, a gate adds to `wickets` and the far stake sets `stake`, but nothing the striker's ball does after its own hit in the same shot counts.
3. A hit involving the striker counts once per shot, only on a ball not in `s.hit` and not finished. It is added to `s.hit`.
4. After each ball that goes out, check the win: in a race that ball wins; in Teams a certain pair with both out wins. First to happen wins.
5. If there is a winner: `phase = 'over'`, `turnOver = true`, stop.
6. If the striker went out: `endTurn`, `turnOver = true`, stop.
7. `earned` is 1 for a hit, else `min(2, wickets + (far stake ? 1 : 0))`. `strokes -= 1`; if `earned > 0`, `strokes = earned`.
8. A hit on a ball still on the lawn: `phase = 'choose'`, `pending = { ball }`. A hit on a ball that went out this shot: no choice, `strokes = 1`.
9. No strokes left: `endTurn`.

`endTurn` clears `hit`, `pending` and `send`, and skips finished players.

- [ ] **Step 5: Update `test/physics.test.js:104`**

`assert.equal(s.winner, 0)` becomes `assert.deepEqual(s.winner, [0])`. The rest of that test stands.

- [ ] **Step 6: Run the tests**

Run: `npm run check`
Expected: PASS. The build may warn that `chooseCroquet` is no longer exported: `game.js` still calls it until Task 5.

- [ ] **Step 7: Commit**

`git add sims/common/version.js sims/croquet/course.js sims/croquet/rules.js test/croquet-rules.test.js test/physics.test.js && git commit -m "Croquet rules: four choices after a hit, far-stake partners, out and the team win"`

---

### Task 2: The shots module

**Files:**
- Create: `sims/croquet/shots.js`
- Create: `test/croquet-shots.test.js`

**Interfaces:**
- Consumes: `course.js` (`makeWorld`, `R`, `MASS`, `START`, `LAWN`, `MALLET_HEAD`, `WICKETS`, `WICKET`, `STAKES`, `STAKE_R`, `speedFor`, `surfaceOf`, `inBounds`, `outOfBounds`), `world.js` (`netGateRuns`, `rollout`), `rules.js` (`resolveStroke`).
- Produces (must not import `kit.js`, `stage.js` or anything that touches the DOM):
  - `FOOT_SHARE = 0.9`, `ROLL_SHARE = { other: 0.85, striker: 0.5 }`: launch speeds as shares of `speedFor(power)`.
  - `dir(deg)`: unit vector `{ x: sin, z: cos }`, the same convention as `kit.js` `heading`.
  - `enter(s, world, id)`: brings ball `id` into play in front of the start stake, beside any ball lying there (moved from `game.js` `enter`), and sets `inPlay`.
  - `placeAgainst(world, striker, other, aimDeg)`: striker touching `other`, behind it on the line of aim (gap 0.0005 m, as today).
  - `placeMalletHead(world, striker, other, sideDeg)`: striker's edge `MALLET_HEAD` from `other`'s edge, on the side `sideDeg` points to from `other`. If that spot is off the lawn or overlaps a ball, wire or stake, step the side round in 5 degree steps, alternating left and right, until it is clear. Returns the side used.
  - `launch(world, move)`: `move = { by, a, p, from: { x, z }, k?, o? }`. Clears `world.events`, puts ball `by` at `from`, then: no `k`, strike it at `speedFor(p)` along `a`; `k: 'foot'`, strike only ball `o` at `FOOT_SHARE * speedFor(p)`; `k: 'roll'`, strike `o` at `ROLL_SHARE.other` and `by` at `ROLL_SHARE.striker` of it.
  - `sendSpeed(power, kind)`: the sent ball's launch speed (for the aim line and power text).
  - `advance(world, steps)`: up to `steps` steps; stops any ball more than 2.5 m outside the lawn (moved from the `game.js` frame loop). Returns whether anything still moves.
  - `bringIn(world)`: balls off the lawn come back a mallet head inside, clear of other balls (moved from `game.js` `settled`). Returns the ids moved.
  - `removeOut(s, world)`: removes the balls of finished players from the world. Returns the ids removed.
  - `playMove(s, world, move)`: `launch`, roll to rest (30 s cap, then `world.halt()`), `bringIn`, `resolveStroke(s, netGateRuns(world.events))`, `removeOut`. Returns `{ result, moved }`.

- [ ] **Step 1: Write `test/croquet-shots.test.js`**

Use the level `turf` court for distances. `two()` builds a world with ball 0 and ball 1 at `(0, 5)`.

```js
test('foot-on send: the striker does not move at all, the other ball goes down the line, and no hit is recorded', () => {
  const { w, a, b } = two(); placeAgainst(w, a, b, 0); const at = { x: a.x, z: a.z };
  launch(w, { by: 0, a: 0, p: 0.5, from: at, k: 'foot', o: 1 }); w.settle();
  assert.deepEqual({ x: a.x, z: a.z }, at); assert.ok(b.z > 6); assert.ok(Math.abs(b.x) < 0.01);
  assert.ok(!w.events.some(e => e.type === 'hit'));
});
test('no-foot send: both roll down the line and the sent ball goes about three times as far', () => {
  const { w, a, b } = two(); placeAgainst(w, a, b, 0); const a0 = a.z, b0 = b.z;
  launch(w, { by: 0, a: 0, p: 0.5, from: { x: a.x, z: a.z }, k: 'roll', o: 1 }); w.settle();
  const ratio = (b.z - b0) / (a.z - a0);
  assert.ok(a.z > a0 + 0.3); assert.ok(ratio > 2.2 && ratio < 3.8, `ratio ${ratio}`);
  assert.ok(!w.events.some(e => e.type === 'hit'));
});
test('a normal shot through launch is today\'s strike', () => { /* same end point as world.strike(b, 0, speedFor(0.6)) from the same spot */ });
test('the same move gives the same result', () => { /* two fresh worlds, deepEqual positions */ });
test('placeAgainst: touching, behind the other ball on the line of aim', () => { /* centre distance 2R + 0.0005 within 1e-9; striker.z < other.z for aim 0 */ });
test('placeMalletHead: nine inches clear on the side asked for', () => { /* edge gap equals MALLET_HEAD within 1e-9; for side 90 striker.x > other.x */ });
test('placeMalletHead at the boundary, on a third ball, or on a wire ends up inside the lawn and clear', () => {
  /* other at (LAWN.half - 0.05, 10), side 90: striker stays inside the lawn;
     a third ball sitting on the asked-for spot: centre distance to every ball >= 2R;
     other 0.15 m in front of wicket 1, side 0: clear of both wires by R + WICKET.wire */
});
test('bringIn: a ball off the lawn comes back a mallet head inside and clear of others, and reports who moved', () => {});
test('advance stops a ball that is 2.5 m past the boundary', () => {});
test('playMove scores through the rules: a straight ball from the start runs wicket 1', () => {
  const s = newMatch({ count: 1 }), w = makeWorld('yard'); enter(s, w, 0);
  const b = w.get(0), r = playMove(s, w, { by: 0, a: 0, p: 0.4, from: { x: b.x, z: b.z } });
  assert.equal(r.result.wickets, 1); assert.equal(s.players[0].next, 1);
});
test('removeOut takes a finished player\'s ball off the lawn', () => {});
```

- [ ] **Step 2: Run it and see it fail**

Run: `node --test test/croquet-shots.test.js`
Expected: FAIL (module not found).

- [ ] **Step 3: Write `sims/croquet/shots.js`** to the interfaces above. Add it to `jsconfig.json` `include` so it is typechecked.

- [ ] **Step 4: Run the tests**

Run: `node --test test/croquet-shots.test.js` and `npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

`git add sims/croquet/shots.js test/croquet-shots.test.js jsconfig.json && git commit -m "Croquet shots: foot-on and no-foot sends, placing, and playing a move to rest"`

---

### Task 3: The bot

**Files:**
- Create: `sims/croquet/bot.js`
- Create: `test/croquet-bot.test.js`

**Interfaces:**
- Consumes: Task 1 `rules.js`, Task 2 `shots.js`, `course.js`.
- Produces:
  - `seeded(seed)`: a small deterministic random source, `() => number` in `[0, 1)` (mulberry32).
  - `botMove(s, world, court, rng)`: decides the shot for `s.turn`. If the ball is not in play it calls `enter`. If `s.phase === 'choose'` it picks an option, calls `chooseAfterHit`, and does the placing (`placeAgainst` or `placeMalletHead`). Returns the move to play, `{ by, a, p, from, k?, o? }`. It does not launch anything.
  - `AIM_ERR = 1.2` (degrees), `POWER_ERR = 0.06` (share): the error added to the chosen shot, each as `(rng() * 2 - 1) * ERR`.

How it decides (the tests do not determine this, so it is given here; the numbers are starting points to tune):
- It builds candidate shots and tries each on a copy (`structuredClone(s)`, a fresh `makeWorld(court)` with the balls at their places, `playMove`), without error. It keeps the best score, then adds the error.
- Candidates for a plain shot: at its next target (three powers: level reach of the distance plus 0.5, 1.0 and 1.6 m); at a spot 0.9 m in front of its next wicket on the approach side, to stop there (used when the line to the wicket is more than 35 degrees off the wicket's run direction, or the ball is past it); at each ball within 6 m that is not in `s.hit` and not out (reach of the distance plus 1.5 m).
- Score: 100 for each of its own wickets or stakes made; 40 for a hit; minus 3 for each metre from where its ball stops to the approach spot of its next target; minus 30 if its ball had to be brought in; plus 15 for a certain partner's progress and minus 15 for an opponent's.
- After a hit: `lie` (best plain shot from where it lies); `mallet` (side toward the approach spot of its next target, then the best plain shot from there); `foot` away from the other ball's next target at power 0.9, scored by twice the metres it adds between that ball and its target. `foot` is considered only when the other ball is not its certain partner, and only when that ball lies within 2 m of the approach spot of its own next target or the bot's best own shot makes no progress. Bots do not use `roll`.
- No more than 24 candidates a decision.

- [ ] **Step 1: Write `test/croquet-bot.test.js`**

```js
function run({ count, mode, court, seed, cap }) {
  const s = newMatch({ count, mode }), w = makeWorld(court), rng = seeded(seed), moves = [];
  while (s.phase !== 'over' && s.turns <= cap) { const m = botMove(s, w, court, rng); moves.push(m); playMove(s, w, m); }
  return { s, moves };
}
for (const court of ['yard', 'turf']) {
  test(`a bot alone runs the whole course on ${court}`, () => {
    const { s } = run({ count: 1, mode: 'race', court, seed: 7, cap: 60 });
    assert.equal(s.phase, 'over'); assert.ok(s.turns <= 60, `${s.turns} turns`);
  });
  for (const count of [4, 6, 8]) test(`an all-bot Teams game of ${count} on ${court} reaches a winning pair`, () => {
    const { s } = run({ count, mode: 'teams', court, seed: 11, cap: 600 });
    assert.equal(s.phase, 'over'); assert.equal(s.winner.length, 2); assert.equal(partnerOf(s, s.winner[0]), s.winner[1]);
  });
}
test('the same seed gives the same game', () => {
  assert.deepEqual(run({ count: 4, mode: 'teams', court: 'yard', seed: 3, cap: 600 }).moves, run({ count: 4, mode: 'teams', court: 'yard', seed: 3, cap: 600 }).moves);
});
test('every bot move can be played: power in (0, 1], a finite aim, and a ball inside the lawn', () => { /* over the moves of one 8-ball game */ });
test('a bot never sends its partner', () => { /* teams of 4, pairs certain, state in the choose phase with pending = its partner: over seeds 1..20 the move has no k */ });
test('a bot sends an opponent that sits in front of its own wicket', () => { /* opponent 0.6 m in front of its next wicket, bot in the choose phase on it: move.k === 'foot' and move.o is that ball */ });
```

- [ ] **Step 2: Run it and see it fail**

Run: `node --test test/croquet-bot.test.js`
Expected: FAIL (module not found).

- [ ] **Step 3: Write `sims/croquet/bot.js`**. Add it to `jsconfig.json` `include`.

- [ ] **Step 4: Run the tests and tune**

Run: `node --test test/croquet-bot.test.js`
Expected: PASS, and the whole file in under 60 seconds. If a game hits its cap, tune the candidate set and scores, not the caps.

- [ ] **Step 5: Commit**

`git add sims/croquet/bot.js test/croquet-bot.test.js jsconfig.json && git commit -m "Croquet bot: plays its wicket, takes useful hits, sends opponents, never its partner"`

---

### Task 4: The room function

**Files:**
- Modify: `netlify/functions/room.mjs`
- Modify: `lib/net.js`
- Modify: `test/room.test.js`

**Interfaces:**
- Consumes: `CROQUET_VERSION` from `sims/common/version.js`.
- Produces, the room contract for croquet (bocce requests and replies do not change):
  - `create`: body may carry `mode` (`'teams'`, anything else is `'race'`) and `v`. Teams seats must be 4, 6 or 8; race seats 2, 3 or 4. `v` must equal `CROQUET_VERSION`, else `426 { error: 'old-app', message: 'Reload to get the latest version.' }`. The room stores `mode`, `v` and `bots: []`.
  - `publicRoom` for croquet adds `mode`, `v` and `bots` (sorted).
  - `join`: a croquet room with no `v` answers `410 { error: 'old-room', message: 'The game was updated. Start a new match.' }` to a body that carries `v`. A room with `v` answers `426 old-app` to a body whose `v` differs or is missing.
  - `start`: race as today (needs 2, trims seats). Teams needs only the host, keeps `seats`, and sets `bots` to every seat with no player.
  - `event`: for a croquet room with `v`, `body.v` must equal it (`426 old-app`).
    - Stroke fields: `k` is absent, `'foot'` or `'roll'`; with `k`, `o` must be an integer from 0 to 7. Otherwise `400 bad-event`.
    - New event type `back`, croquet only. Like `left`, it skips the `seq` check.
    - `left` in a started croquet room adds the sender's seat to `bots`. `back` removes it; from a seat that is not on the list it is answered `{ seq: -1, total }` and not stored.
    - A stroke or rematch from a seat that is on `bots`: `403 { error: 'away' }`.
    - A stroke whose `by` is a seat on `bots`: stored with that `by` only if the sender's seat is the driver, the lowest seat from 0 to `seats - 1` not on `bots`; from anyone else `403 { error: 'not-driver' }`. Any other `by` is overwritten with the sender's seat, as today.
- Produces, `lib/net.js`: `api.create`, `api.join` and `api.send` add `v: CROQUET_VERSION` to the body. `saveSeat({ code, seat, token, left })` and `loadSeat()` carry an optional boolean `left`.

- [ ] **Step 1: Add the failing tests to `test/room.test.js`**

Change the two existing croquet expectations that the new rules move: `seats: 5` is still 400; `create` for croquet now needs `v: 2` (add it to every existing croquet `create` and `event` body in the file, and to `started()` when `game === 'croquet'`). Add:

```js
const V = 2, teams = (s, seats = 4, now) => call(s, post({ op: 'create', game: 'croquet', mode: 'teams', seats, v: V, name: 'A' }), now);
const stroke = (by, extra = {}) => ({ t: 'stroke', by, a: 1, p: 0.5, after: {}, ...extra });
const ev = (s, code, token, seq, event) => call(s, post({ op: 'event', code, token, seq, v: V, event }));

test('croquet modes and seats', async () => {
  const s = memStore();
  assert.equal((await teams(s, 5)).status, 400); assert.equal((await teams(s, 2)).status, 400);
  const r = await teams(s, 6); assert.equal(r.status, 201);
  assert.equal(r.body.room.mode, 'teams'); assert.equal(r.body.room.v, 2); assert.deepEqual(r.body.room.bots, []);
  assert.equal((await call(s, post({ op: 'create', game: 'croquet', seats: 3, v: V }))).body.room.mode, 'race');
  assert.equal((await call(s, post({ op: 'create', game: 'croquet', seats: 6, v: V }))).status, 400);   // a race is 2 to 4
});
test('a Teams room starts with the host alone and every empty seat becomes a bot', async () => {
  const s = memStore(), c = await teams(s, 4); await call(s, post({ op: 'join', code: c.body.code, v: V }));
  const st = await call(s, post({ op: 'start', code: c.body.code, token: c.body.token }));
  assert.equal(st.body.room.seats, 4); assert.deepEqual(st.body.room.bots, [2, 3]);
});
test('only the driver plays a bot, and by is kept for a bot seat', async () => { /* seats 4, host + one guest, started:
  guest sends stroke(2) -> 403 not-driver; host sends stroke(2) -> stored with by 2, seat 0;
  host sends stroke(1) (a person's seat) -> stored with by 0 */ });
test('left makes the seat a bot, back makes it a person, and the driver moves on', async () => { /* seats 4, host + guest, started:
  host sends { t: 'left' } -> room.bots [0, 2, 3]; host stroke -> 403 away; guest sends stroke(0) -> stored with by 0 (guest is now the driver);
  host sends { t: 'back' } with a stale seq -> 200, room.bots [2, 3]; guest sends stroke(0) -> stored with by 1 (overwritten: seat 0 is a person again);
  back from a seat not on the list -> { seq: -1 } and total unchanged */ });
test('a bot move that lost the race is refused as stale', async () => { /* driver sends stroke(2) with seq 0 after another event took seq 0 -> 409 stale; total is 1 */ });
test('the shot kind is checked', async () => { /* k: 'foot', o: 1 ok; k: 'kick' 400; k: 'roll' with no o 400; o: 9 400 */ });
test('versions: an old phone is told to reload, an old room is told to start again, bocce does not care', async () => {
  /* create croquet with no v -> 426 old-app; join a v2 room with no v -> 426; an event with v: 1 -> 426;
     a croquet room stored with no v: join with v: 2 -> 410 old-room, and an event with no v is accepted as today;
     bocce create, join, start and event with no v -> as today */ });
test('bocce: left does not make a bot', async () => { /* started bocce room: left is stored, publicRoom has no bots key */ });
```

- [ ] **Step 2: Run and see them fail**

Run: `node --test test/room.test.js`
Expected: the new tests FAIL; the existing ones still pass.

- [ ] **Step 3: Change `room.mjs` and `lib/net.js`** to the contract above.

- [ ] **Step 4: Run the tests**

Run: `node --test test/room.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

`git add netlify/functions/room.mjs lib/net.js test/room.test.js && git commit -m "Rooms: croquet modes, bot seats and their driver, leave and back, rules version"`

---

### Task 5: The game on the new engine

After this task croquet is playable again on one phone by people only, in both modes, with the four choices. The Teams display comes in Task 6.

**Files:**
- Modify: `sims/croquet/game.js`
- Create: `scripts/dev-server.mjs`
- Modify: `scripts/preview.html`, `package.json` (script `"dev": "node scripts/dev-server.mjs"`), `app.css` (the action row wraps to two rows when it holds four buttons)

**Interfaces:**
- Consumes: Tasks 1 and 2.
- Produces:
  - `createCroquet({ stage, hud, players, onExit, net = null, court = '', mode = 'race', bots = [], rng = Math.random })`. `players` has one `{ name, look }` for every ball, in seat order (1 to 8). `bots` and `rng` are used from Task 7 on.
  - The returned object keeps `id`, `court`, `state`, `phase`, `step`, `aim`, `world()`, `tick`, `pull`, `stroke`, `snapshot`, `remote`, `dispose`, and gains: `choose(option)` with the four options; `place(sideDeg)` (test hook: set the side in the mallet-head placing step and confirm it).
  - A stroke event is `{ t: 'stroke', by, a, p, from, k?, o?, line, toast, after }`.
  - `scripts/dev-server.mjs`: `node scripts/dev-server.mjs [port]` (default 8888) serves the repo root with the right content types and answers `/api/room` with `handle(request, store)` over an in-memory store (the `memStore` shape from `test/room.test.js`). It refuses paths outside the repo root.
  - `scripts/preview.html` reads `mode` (`teams` or `race`) and `bots` (comma-separated seats) and has eight default names.

- [ ] **Step 1: Write `scripts/dev-server.mjs` and the `dev` script**

Run: `node scripts/dev-server.mjs` and fetch `http://127.0.0.1:8888/index.html` and `POST /api/room {"op":"create","game":"bocce","seats":2}`
Expected: 200 with `text/html`; 201 with a room code.

- [ ] **Step 2: Rewire `game.js`**

- `rules.newMatch({ names, count: players.length, mode })`.
- Replace the local `enter`, the off-lawn stop in the frame loop and the bring-in block in `settled` with `shots.enter`, `shots.advance`, `shots.bringIn`. After scoring, `shots.removeOut` and drop those meshes.
- At impact the swing calls `shots.launch(world, move)` for both a local shot and a replayed one. A local move is built from the aim, the pull and the placing; a replayed one is the event itself.
- The choice. In the `choose` phase the hint is `You hit ${colour} (${name}).` and the buttons are exactly `Send, foot on`, `Send, no foot`, `Mallet head away`, `Play it here` (the first is primary). They call `choose('foot' | 'roll' | 'mallet' | 'lie')`, which calls `rules.chooseAfterHit`.
  - `lie`: the ball stays; aim and power as a normal shot.
  - `mallet`: a placing step before the aim step. The side starts at the heading from the other ball to the striker's next target. Dragging left or right, or the arrow keys, turns the side; every change calls `placeMalletHead`. The primary button `Aim from here` (or Enter) goes on to the normal aim step. Hint: `Drag left or right to move your ball round ${name}'s, a mallet head away`.
  - `foot` and `roll`: as today's croquet stroke, the ball follows the aim through `placeAgainst`. The aim line starts at the other ball and its length is the level rollout of `sendSpeed(pull, kind)`. The power text shows that speed in mph and that distance in feet and inches. Hints: `Foot on your ball. Drag left or right to choose where ${name} goes` and `No foot: both balls roll. Drag left or right to choose the line`.
- Log lines for the choice: `${name} sends ${other} away, foot on`, `${name} sends ${other}, no foot`, `${name} sets up a mallet head from ${other}`, `${name} plays it from where it lies`.
- Copy: every croquet "stroke" on screen becomes "shot" (`1 shot`, `one more shot`, `two more shots`). The turn line shows `already hit: ${names}` where it showed `dead:`.
- Result lines in `settled` read from the new result: `Hit ${name}: send them, set up, or play it here` for a hit. The far stake, out and win lines come in Task 6; until then keep today's wording with the new stake names.
- Colour details: the target ring and label use `COLORS[id].ink` and a white ring for Black, instead of the two hard-coded checks.
- Update the how-to entries `Wickets`, `Roquet` (rename it `Hitting a ball`) and `Deadness` (rename it `Once per turn`) to the new rules, in plain words.

- [ ] **Step 3: Check it builds**

Run: `npm run check`
Expected: PASS, with no build warning about a missing export.

- [ ] **Step 4: Check it in a headless browser**

Serve with `node scripts/dev-server.mjs`; open `/scripts/preview.html?game=croquet&mode=race&players=3&tick=1`. Drive `window.__game`; set ball positions through `__game.world().get(id)` where needed. Expected:
1. `__game.state.players.length === 3` and `__game.phase === 'aim'`.
2. Put ball 1 two feet straight ahead of ball 0, `__game.stroke(0.35, 0)`, `__game.tick(8)`: `state.phase === 'choose'`, and the page shows the four buttons with the exact labels.
3. `__game.choose('foot')`, `__game.stroke(0.7, null)`, `__game.tick(10)`: ball 0 has not moved since it was placed, ball 1 is more than 10 ft further up the lawn, and `state.turn === 1`.
4. Fresh page, same hit, `choose('roll')`, stroke, tick: both balls moved up the lawn, ball 1 further.
5. Fresh page, same hit, `choose('mallet')`, `__game.place(90)`: the edge gap between the two balls is 9 in (within 0.01 in); then `stroke(0.3, 0)` plays a normal shot and `state.strokes` drops to 0 with the turn passing.
6. Fresh page, same hit, `choose('lie')`: ball 0 is where it stopped; one shot left.
7. No console errors on any page. Take one screenshot of the four buttons at 390 by 844 and confirm they fit in two rows without covering the turn line.

- [ ] **Step 5: Commit**

`git add sims/croquet/game.js scripts/dev-server.mjs scripts/preview.html package.json app.css && git commit -m "Croquet: four choices after a hit, with foot-on and no-foot sends"`

---

### Task 6: The Teams display

**Files:**
- Modify: `sims/croquet/game.js`, `app.js` (`hud.score` only), `app.css`

**Interfaces:**
- Consumes: `rules.teams`, `rules.partnerOf`, the result's `ranked` and `out`.
- Produces: `hud.score(items, sub)` accepts two new optional keys on an item: `pair` (a number: chips with the same number are drawn joined, in the order given) and `tag` (a short string after the value, such as `1st` or `out`). Bocce passes neither and looks as it does today.

- [ ] **Step 1: Draw up to eight balls**

Stakes carry one colour band for each ball in the game. Figures are built on first use and shared by look (a map from look to `Figure`), so at most six exist and only the striker's is visible.

- [ ] **Step 2: The Teams HUD**

- Turn line detail: `${targetName} · ${n} shot${s}`, then in Teams ` · partner: ${colour}` once certain or ` · partners set at the far stake` before, then ` · already hit: ${names}` when there are any.
- Score chips, Teams: certain pairs first (each pair joined), then balls that have a rank but no certain partner with the tag `1st`, `2nd` and so on, then the rest. A ball that is out carries the tag `out`. With more than four balls a chip shows the colour dot and the wicket count without the name. The sub line is `Wickets run · both partners must hit the home stake to win`.
- Scoreboard drawer rows: colour, next target or `Out`, `${n} of 14`, the rank at the far stake if any, and the partner's colour if certain.
- Result lines:
  - far stake, Teams: `Hit the far stake ${ordinal}: one more shot`; race: `Hit the far stake: one more shot`.
  - a pair becoming certain: `${A} and ${B} are partners` (colour names; one line for each new pair).
  - out by its own shot: `${name} hit the home stake and is out`; by someone else's: `${name} was knocked into the home stake and is out`.
- A ball that is out is removed from the lawn and from the map.
- The win banner in Teams: title `${A} and ${B} win!` (colour names), line `Both hit the home stake in ${turns} turns.`, buttons `Rematch` and `Leave` (`Change game` on one phone), as today. The race banner keeps today's wording.
- How-to gains `Teams`: partners are set at the far stake, first there with last; a team wins when both partners hit the home stake; you may hold off a stake on purpose, but anyone can knock you into it.
- The map draws every ball in play in its colour.

- [ ] **Step 3: Check it builds**

Run: `npm run check`
Expected: PASS.

- [ ] **Step 4: Check it in a headless browser**

Open `/scripts/preview.html?game=croquet&mode=teams&players=6&tick=1`. Expected:
1. Six balls enter as their turns come; six bands on each stake; `__stage.scene` holds at most six figure roots after every ball has had a turn (count them by a marker the figure root already has, or by `Figure` instances kept on a test hook).
2. Set every player's `next` to 7 through `__game.state` and knock four balls into the far stake over four shots: after the fourth, the page shows one joined pair of chips and the line `... are partners` in the key moments.
3. Set one certain pair to `next: 15`, hit the home stake with each: after the first, that ball is gone from `__game.world().balls` and the turn skips it; after the second, the banner reads `X and Y win!` with the two colour names.
4. Screenshots at 390 by 844 with 4, 6 and 8 balls: the chips sit in at most two rows and do not cover the turn line or the buttons.
5. No console errors.

- [ ] **Step 5: Commit**

`git add sims/croquet/game.js app.js app.css && git commit -m "Croquet Teams: partners, ranks, out balls and the team win on screen"`

---

### Task 7: Bots in the game

**Files:**
- Modify: `sims/croquet/game.js`

**Interfaces:**
- Consumes: `botMove`, `seeded` from Task 3; `bots` and `rng` from the Task 5 signature.
- Produces: the returned object gains `bots` (a getter: the sorted bot seats). Inside the game: `isBot(id)`; `driverSeat()` (the lowest seat that is not a bot, or `null`); `drivesBots()` (`true` with no `net`, else whether `net.mine` includes `driverSeat()`); `shown(id)` (the player's name, with ` (bot)` added when the seat is a bot and the name does not already end with it).

- [ ] **Step 1: Bot turns**

- `mine(id)` is true only for a seat that is not a bot and is on this phone.
- In `proceed`: a person's turn here goes to `beginStroke` or the choice as today; a bot's turn when `drivesBots()` schedules `botAct` on the game clock after 0.6 s; anything else waits.
- `botAct` calls `botMove(s, world, court, rng)` (which makes any choice and placing), sets the aim, shows the striker, and releases the swing with the move's power. The shot then runs the same path as a person's, and online it is sent with `by` set to the bot's seat.
- During a bot's turn there are no action buttons, no aim line and no power bar. The hint is `${shown(id)} plays`. `hud.attention` fires only for a person's turn on this phone.
- Every name on screen goes through `shown(id)`.
- If `botAct` comes due when it is no longer that bot's turn (a snapshot arrived first), it does nothing.

- [ ] **Step 2: Check it builds**

Run: `npm run check`
Expected: PASS.

- [ ] **Step 3: Check it in a headless browser**

1. `/scripts/preview.html?game=croquet&mode=teams&players=4&bots=1,2,3&tick=1`: play one shot for ball 0 with `__game.stroke(0.4, 0)`, then `__game.tick(60)`: the turn has come back to ball 0 (`state.turn === 0`, `phase === 'aim'`), balls 1 to 3 have moved, and the key moments name them with `(bot)`.
2. `...&players=8&bots=0,1,2,3,4,5,6,7`: `__game.tick(3600)` in slices of 300 until `state.phase === 'over'`: a pair wins. No console errors, and no slice passes with `state.strokesPlayed` unchanged (the game is never stuck).
3. On a fresh all-bot page, call `__game.tick(0.3)` and then `__game.tick(30)`: the first bot still plays (a bot's pending turn survives the clock being advanced in pieces). The reload case is checked online in Task 9.

- [ ] **Step 4: Commit**

`git add sims/croquet/game.js && git commit -m "Croquet: bots take their turns in the game"`

---

### Task 8: Home screen, lobby and online games with bots

**Files:**
- Modify: `app.js`, `app.css`

**Interfaces:**
- Consumes: the room contract (Task 4), `createCroquet` (Tasks 5 and 7), `LOOKS`, `LOOK_ORDER`.
- Produces: saved setup gains `croquetMode` (`'teams'` default, or `'race'`) and `balls` (4 default, 6 or 8). `DEFAULT_NAMES` and `setup.players` have eight entries. Bot players are `{ name: `${LOOKS[look].name} (bot)`, look }` with `look = LOOK_ORDER[seat % LOOK_ORDER.length]`.

- [ ] **Step 1: The home screen**

Under Game, for croquet: a two-way choice `Teams` | `Race`. For Teams a three-way choice `4 balls` | `6 balls` | `8 balls` and the line `Bots fill every seat a friend does not take.` For Race the line `Two to four players. Start once everyone you invited has joined.` (today's). The croquet blurb becomes `Nine wickets, partners set at the far stake. Bots fill the empty seats.` The share-one-phone picker for Teams offers 1 up to `balls` people (`1 player` to `8 players`); for Race 1 to 4 as today.

- [ ] **Step 2: Starting games**

- On one phone, Teams: the first `count` players are people, the rest bots; `begin` passes `mode: 'teams'` and `bots`. Race: as today with `mode: 'race'`.
- `createRoom` sends `mode` and `seats` (`balls` for Teams, 4 for Race).
- The lobby for Teams: heading `Players (${n} of ${seats}; bots fill the rest)`; an open seat reads `Open seat` / `a bot, unless a friend joins`; the host can start alone (`Start the match`).
- `startOnline` builds one player for every seat: the person in it, or a bot for a seat on `room.bots` that no person holds. It passes `mode: room.mode`, `bots: room.bots` and `net: { mine: [seat], send: sendMove }`.
- `begin` passes `mode` and `bots` through to `createCroquet`.

- [ ] **Step 3: Version messages**

- `WHY` gains `'old-app': 'Reload to get the latest version.'` and `'old-room': 'The game was updated. Start a new match.'`
- Walking into a croquet room whose `room.v` is not `CROQUET_VERSION` (from `enterRoom` or `rejoin`): do not start the game; clear the seat and show the home screen with `The game was updated. Start a new match.`
- A move refused with `old-app` shows a toast `Reload to get the latest version.` and is not retried.

- [ ] **Step 4: Check it builds**

Run: `npm run check`
Expected: PASS.

- [ ] **Step 5: Check it in a headless browser, two pages on the dev server**

1. Page A: pick croquet, Teams, 4 balls, start a room. The lobby shows four seats, three reading `a bot, unless a friend joins`.
2. Page B (a second browser context, so storage is separate): open the invite link and join. A shows two people and two open seats.
3. A starts. Both pages show four balls' worth of chips. A plays its shot; B sees it replayed and then plays its own; the two bots' shots appear on both pages, played by A.
4. After ten shots, `__game.snapshot()` gives the same ball positions and the same `s` on both pages.
5. On B, a stroke for a bot seat sent by hand (`fetch` to `/api/room` with B's token and `by: 2`) is refused with `not-driver`.
6. Local: share-one-phone, Teams, 6 balls, 1 player: the game starts with five bots.
7. A bocce room still creates, joins and plays one throw each way.
8. Screenshots of the home screen and the lobby at 390 by 844: nothing overlaps.

- [ ] **Step 6: Commit**

`git add app.js app.css && git commit -m "Croquet: Teams or Race on the home screen, bots in rooms, version messages"`

---

### Task 9: Leaving and coming back

**Files:**
- Modify: `app.js`, `sims/croquet/game.js`

**Interfaces:**
- Consumes: `left`/`back` in the room (Task 4), `saveSeat`/`loadSeat` with `left` (Task 4), `shown`, `driverSeat`, `drivesBots` (Task 7).
- Produces: `game.remote(events)` accepts `{ t: 'left', seat }` and `{ t: 'back', seat }` in the stream for croquet.

- [ ] **Step 1: The game takes `left` and `back`**

In `pump`, in stream order: `left` adds the seat to the bot set, `back` removes it. Each logs and toasts `${name} left. A bot is playing ${colour} for now.` or `${name} is back on ${colour}.` (the person's name without the bot suffix). After either, the game works out again who acts: if it is now a bot's turn and this phone drives the bots, it schedules the bot; if the seat that came back is on this phone and it is its turn, it begins the shot; a bot shot already in the air finishes first. When a backlog is skipped to its last snapshot, every `left` and `back` in it is still applied, in order.

- [ ] **Step 2: The shell**

- `enterRoom`'s `onEvents`: for a croquet room, `left` and `back` go to the game with the moves, in order, and `gone` is not set. For bocce nothing changes.
- The banner override for `gone` and the confirm text stay for bocce. For online croquet the confirm reads `Leave this match? A bot will play for you, and you can come back.`
- `leaveRoom` from a started croquet match: send `left` as today, stop the session, and keep the seat with `left: true` instead of clearing it. Before the start, and for bocce, as today.
- On load and on the home screen: a saved seat with `left: true` does not rejoin by itself. The home screen shows a block at the top: `Your croquet match is still going (room ${code}).` with the button `Rejoin your match` and the link `Forget this match` (clears the seat).
- `Rejoin your match`: poll the room. Gone: clear the seat and say `That match has closed.` Otherwise walk in as the reload path does. Once the game has started and taken the backlog, if this seat is on `room.bots`, send `{ t: 'back' }`; when the room accepts it, save the seat without `left` and hand `{ t: 'back', seat }` to `game.remote` (this phone does not see its own events come back). A network failure is retried as moves are.

- [ ] **Step 3: Check it builds**

Run: `npm run check`
Expected: PASS.

- [ ] **Step 4: Check it in a headless browser, three pages on the dev server**

Teams, 4 balls: A hosts, B and C join, A starts (one bot, played by A).
1. C leaves on its own turn. A and B show `... left. A bot is playing ... for now.`; the bot plays C's ball; play goes on.
2. C's home screen shows `Your croquet match is still going` with `Rejoin your match`. C rejoins: A and B show `... is back on ...`; on C's next turn C gets the aim buttons, and no bot shot for C's seat is stored after the `back` (check the room's events through `GET /api/room?code=...&since=0`).
3. A (the driver) leaves. B becomes the driver: bots' shots, including A's ball, now carry `seat` of B in the room's events, and play goes on.
4. Everyone leaves; the room's event count stops growing. B rejoins: B's `back` lands, and the bots start playing again.
5. Reload B's page in the middle of a bot's turn: after the reload the bot's shot is played and the turn moves on.
6. Ten shots after all that, `__game.snapshot()` is the same on every page that is in the match.
7. A bocce room: one player leaving still shows `... left the match` and ends it.

- [ ] **Step 5: Commit**

`git add app.js sims/croquet/game.js && git commit -m "Croquet: a bot plays for someone who leaves, and they can come back"`

---

### Task 10: Docs, the full check and the handoff

**Files:**
- Modify: `README.md` (the Croquet column of the table, the controls line, the `sims/croquet/` row), `CLAUDE.md` (the croquet bullets under `Game rules as built`, `Online play`, and `Not verified yet`)

- [ ] **Step 1: Update the two docs** to the rules as built: Teams and Race, eight colours, the four choices, each ball once per turn, partners at the far stake, out at the home stake, bots, the driver rule, `left`/`back`, `k`/`o` on a stroke, the rules version, and `npm run dev`. Add to `Not verified yet`: real-finger feel of the two sends and the placing step; an eight-phone Teams game on the live server; leaving and coming back on real phones.

- [ ] **Step 2: Run everything**

Run: `npm run check`
Expected: PASS, with the build written to `dist`. Run `git status` and expect a clean tree after the commit below. Run `git diff main --stat -- sims/bocce` and expect no output.

- [ ] **Step 3: Commit**

`git add README.md CLAUDE.md && git commit -m "Docs: croquet Teams, bots and the new shot rules"`

- [ ] **Step 4: Hand back to Cooper**

Report what was built and what the checks showed, including anything that could not be checked without real phones. Ask Cooper three things, and do none of them before he answers: whether to push `croquet-teams` to his fork; whether to open the pull request to Matthew's repo, and whether the two files under `docs/superpowers/` should go with it; and whether to put a preview on a throwaway site on his own Netlify account for phone testing.
