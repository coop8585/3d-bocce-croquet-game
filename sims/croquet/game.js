// Nine-wicket croquet in 3D on a graded lawn, for up to eight balls: each player on their own phone, or sharing one.
// The rules live in rules.js, the course and ball physics in course.js, and placing and launching the balls in shots.js;
// this file draws the lawn, takes the shot from the player's finger, and walks the turn through wickets, hits on other
// balls, the choice after a hit, and the stakes.
import { THREE, mat, mesh, grassTexture } from '../../lib/stage.js';
import { Figure } from '../../lib/figure.js';
import { ftIn, mph } from '../../lib/units.js';
import { netGateRuns, rollout } from '../common/world.js';
import { AimLine, ballMesh, stand, malletMesh, aimMallet, V3, clamp, lerp, ease, heading, headingOf, Clock, label } from '../common/kit.js';
import * as rules from './rules.js';
import * as shots from './shots.js';
import { botMove } from './bot.js';
import { LAWN, R, MASS, WICKET, WICKETS, STAKES, STAKE_R, SEQ, START, COLORS, heightOn, surfaceOf, makeWorld as makeCourseWorld, speedFor, reach as courseReach } from './course.js';
import * as backYard from './scene.js';
import * as turfYard from './scene-turf.js';
import { cleanCourt, courtOf } from '../common/courts.js';

// the stroke: a centre-stance pendulum. The mallet swings about a point just above the hands.
const ZB = 0.3, PY = 1.08, RT = PY - R, HEAD_HALF = 0.115, ZC = ZB - R - HEAD_HALF, TOP_DEG = 38, REACH = 0.82;
const rad = d => d * Math.PI / 180;
const topDeg = f => -TOP_DEG * Math.pow(clamp(f, 0, 1), 0.8);
const tipLocal = th => [0, Math.max(R * 0.8, PY - RT * Math.cos(rad(th))), ZC + RT * Math.sin(rad(th))];
const onShaft = (th, d) => [0, PY - (RT - d) * Math.cos(rad(th)), ZC + (RT - d) * Math.sin(rad(th))];
function joints(th, amp) {
  const s = th / TOP_DEG, lift = Math.max(0, s) * amp * 5;
  return { pelvis: [32, 0, 0], spine: [11 - lift * 0.5, 0, 0], chest: [11 - lift * 0.5, 0, 0], neck: [-8, 0, 0], head: [lift, 0, 0],
    shoulderL: [20, -4, -35], elbowL: [98, 0, 0], wristL: [0, 0, 0], shoulderR: [16, -4, -35], elbowR: [90, 0, 0], wristR: [0, 0, 0],
    hipL: [50, 6, 6], hipR: [50, 6, 6], kneeL: [40, 0, 0], kneeR: [40, 0, 0], ankleL: [8, 0, 0], ankleR: [8, 0, 0] };
}

/**
 * players: one { name, look } for every ball, in seat order (1 to 8).
 * net: null to play on this device, or { mine: [seat, ...], send(event) } when the other players are on their own phones.
 * mode: 'teams' (partners set at the far stake) or 'race' (every player for themselves).
 * bots: the seats a bot plays. Their turns are played on one phone, the one holding the lowest seat that is not a bot, and
 * reach the others as moves like anyone's. rng: where a bot's swing error comes from (numbers in [0, 1)).
 */
export function createCroquet({ stage, hud, players, onExit, net = null, court: courtId = '', mode = 'race', bots = [], rng = Math.random }) {
  // the court: its surface sets the ball physics and the grade (course.js) and its yard the scene
  const court = cleanCourt('croquet', courtId), place = courtOf('croquet', court), turf = court === 'turf';
  const { buildYard, MOOD, CAMERA_BOX, CANOPY = null, LAWN_LOOK = {}, LOOK_UP = 0 } = /** @type {any} */ (turf ? turfYard : backYard);
  const makeWorld = () => makeCourseWorld(court), reach = p => courseReach(p, court), height = heightOn(court), surface = surfaceOf(court);
  const teamGame = mode === 'teams';
  const newGame = () => rules.newMatch({ names: players.map(p => p.name), count: players.length, mode });
  // how the lawn itself is drawn: grass colours, how far the skirt runs out and how far it drops to meet the yard
  const look = { a: '#6aa946', b: '#5e9c3d', stripes: 10, noise: 0.05, repeat: [4, 7], skirt: 5, drop: -0.35, rough: 0.95, line: 0xf6f6ee, ...LAWN_LOOK };
  const S = stage.scene, clock = new Clock(), root = new THREE.Group(); S.add(root);
  let s = newGame();
  /** @type {any[]} */ const queue = [];
  let stance = { x: START.x, z: START.z }, step = 'aim', shot = null, playing = null;
  let world = makeWorld();
  let phase = 'idle';          // aim | swing | roll | pause | choose | wait | bot | over
  // step, while aiming: place (moving the ball round the one it hit, a mallet head away) | aim | power.
  // want is the line the player asks for; aim is the line the shot is on (a send steps round anything in the way of the ball).
  // placing: { ball, side } while the striker's ball is being set a mallet head from the ball it hit. follow: the ball the camera rolls with.
  let aim = 0, want = 0, pull = 0, anim = null, camMode = 'behind', disposed = false, placing = null, rollT = 0, struck = 0, follow = 0;
  const hAt = (x, z) => height(x, z).h;

  // ---- the lawn ----
  stage.controls.enabled = false;
  // the yard round the lawn (scene.js: Coop's backyard on a summer afternoon; scene-turf.js: the beach club at night)
  stage.setMood(MOOD);
  const yard = buildYard(); root.add(yard.group);
  { // the graded lawn, with a skirt that runs out to the yard so the grade reads against the horizon
    const M = look.skirt, w = LAWN.half * 2 + M * 2, l = LAWN.len + M * 2, g = new THREE.PlaneGeometry(w, l, 96, 160); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i) + LAWN.len / 2, ex = Math.max(0, Math.abs(x) - LAWN.half), ez = Math.max(0, -z, z - LAWN.len), out = clamp(Math.hypot(ex, ez) / M, 0, 1);
      p.setXYZ(i, x, lerp(hAt(clamp(x, -LAWN.half, LAWN.half), clamp(z, 0, LAWN.len)), look.drop, ease(out)), z);
    }
    g.computeVertexNormals();
    const t = grassTexture(look.a, look.b, look.stripes, look.noise); t.repeat.set(look.repeat[0], look.repeat[1]);
    const turf = mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: look.rough }), { cast: false, receive: true }); root.add(turf);
    // boundary string
    const pts = []; const edge = (x0, z0, x1, z1) => { for (let i = 0; i <= 40; i++) { const x = lerp(x0, x1, i / 40), z = lerp(z0, z1, i / 40); pts.push(V3(x, hAt(x, z) + 0.02, z)); } };
    edge(-LAWN.half, 0, LAWN.half, 0); edge(LAWN.half, 0, LAWN.half, LAWN.len); edge(LAWN.half, LAWN.len, -LAWN.half, LAWN.len); edge(-LAWN.half, LAWN.len, -LAWN.half, 0);
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: look.line })));
  }
  const wire = mat(0xf4f3ef, { rough: 0.4, metal: 0.2 });
  for (const w of WICKETS) {
    const g = new THREE.Group(), y = hAt(w.x, w.z), half = WICKET.width / 2, leg = WICKET.height - half;
    for (const sx of [-1, 1]) { const c = mesh(new THREE.CylinderGeometry(WICKET.wire, WICKET.wire, leg + 0.08, 8), wire); c.position.set(sx * half, leg / 2 - 0.04, 0); g.add(c); }
    const arch = mesh(new THREE.TorusGeometry(half, WICKET.wire, 8, 20, Math.PI), wire); arch.position.y = leg; g.add(arch);
    g.position.set(w.x, y, w.z); root.add(g);
  }
  for (const id of ['start', 'turn']) {
    const st = STAKES[id], y = hAt(st.x, st.z), g = new THREE.Group();
    const post = mesh(new THREE.CylinderGeometry(STAKE_R, STAKE_R, 0.46, 12), mat(0xf2ead8, { rough: 0.6 })); post.position.y = 0.23; g.add(post);
    COLORS.slice(0, players.length).forEach((c, i) => { const band = mesh(new THREE.CylinderGeometry(STAKE_R + 0.002, STAKE_R + 0.002, 0.045, 12), mat(c.hex, { rough: 0.5 })); band.position.y = 0.42 - i * 0.05; g.add(band); });
    g.position.set(st.x, y, st.z); root.add(g);
  }
  // the next target: a ring on the turf, an arrow showing which way to run it, and its number
  const mark = new THREE.Group(); root.add(mark);
  const ringM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.25, 32).rotateX(-Math.PI / 2), ringM); mark.add(ring);
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 3).rotateX(Math.PI / 2), ringM); mark.add(arrow);
  const num = label('1', { size: 0.22 }); mark.add(num);

  const aimLine = new AimLine(root, 30);
  // one figure for each look in the game, built the first time that look plays: only the striker is ever on the lawn
  /** @type {Map<string, Figure>} */ const figs = new Map();
  function figOf(id = s.turn) {
    const key = players[id].look || '';
    let f = figs.get(key);
    if (!f) { f = new Figure({ look: players[id].look }); f.root.visible = false; root.add(f.root); figs.set(key, f); }
    return f;
  }
  const mallet = malletMesh(); mallet.visible = false; root.add(mallet);
  /** @type {(THREE.Mesh|null)[]} */ const meshes = players.map(() => null);
  const body = id => world.get(id);
  // who plays each ball: a person on this phone, a person on another phone, or a bot
  const botSeats = new Set(bots.filter(i => Number.isInteger(i) && i >= 0 && i < players.length));
  const isBot = id => botSeats.has(id);
  /** The seat whose phone plays the bots' turns: the lowest seat that is not a bot (null when every seat is a bot). */
  const driverSeat = () => { for (let i = 0; i < players.length; i++) if (!isBot(i)) return i; return null; };
  const drivesBots = () => !net || net.mine.includes(driverSeat());
  /** A player's name as shown: a bot's says so. */
  const shown = id => { const n = s.players[id].name; return isBot(id) && !n.endsWith(' (bot)') ? `${n} (bot)` : n; };
  const mine = (id = s.turn) => !isBot(id) && (!net || net.mine.includes(id));
  function syncMeshes() { for (const b of world.balls) { const m = meshes[b.id]; if (m) m.position.set(b.x, hAt(b.x, b.z) + b.r, b.z); } }
  function targetPoint(id = s.turn) {
    const t = rules.target(s, id); if (!t) return null;
    if (t.type === 'stake') return { x: STAKES[t.post].x, z: STAKES[t.post].z, dir: 0 };
    const w = WICKETS.find(q => q.id === t.gate); return { x: w.x, z: w.z, dir: t.dir };
  }
  const wicketNo = i => (i < 7 ? i + 1 : i);   // 1 to 7 going out, 8 to 14 coming home
  function placeMark() {
    const p = targetPoint(); mark.visible = !!p && phase !== 'over'; if (!p) return;
    const y = hAt(p.x, p.z); ringM.color.set(COLORS[s.turn].name === 'Black' ? '#ffffff' : COLORS[s.turn].hex);   // a black ring would not show on the grass
    ring.position.set(p.x, y + 0.015, p.z);
    arrow.visible = p.dir !== 0; arrow.position.set(p.x, y + 0.03, p.z - p.dir * 0.42); arrow.rotation.y = p.dir > 0 ? 0 : Math.PI;
    num.position.set(p.x, y + (p.dir === 0 ? 0.66 : 0.52), p.z);
    num.userData.set(p.dir === 0 ? '★' : wicketNo(s.players[s.turn].next), COLORS[s.turn].hex, COLORS[s.turn].ink);
  }

  // ---- camera: on the line of aim, with the point being aimed at in the centre of the screen ----
  const turnTo = (a, b) => ((a - b + 540) % 360) - 180;   // signed degrees from b to a
  /** How far ahead the view centres: the next target when the aim is on it (or near it), otherwise a few paces. */
  function aimDist() {
    const b = body(s.turn), p = targetPoint(); if (!b || !p) return 4;
    const d = Math.hypot(p.x - b.x, p.z - b.z);
    return Math.abs(turnTo(aim, headingOf(p.x - b.x, p.z - b.z))) < 14 ? clamp(d, 1.2, 16) : clamp(d, 3, 6);
  }
  function cameraFor(b, a, d = 3) {
    const u = heading(a), k = stage.camera.aspect < 0.8 ? 1.12 : 1, y = hAt(b.x, b.z), high = camMode === 'high';
    const back = (high ? 2.5 + 0.5 * d : 3.4 + 0.75 * d) * k, up = (high ? 7 + 0.55 * d : 2.0 + 0.2 * d) * k;
    const tx = clamp(b.x + u.x * d, -LAWN.half - 2, LAWN.half + 2), tz = clamp(b.z + u.z * d, -2, LAWN.len + 2);
    // never through the fence or into a house: the camera stays inside the yard
    const cx = clamp(b.x - u.x * back, CAMERA_BOX.x0, CAMERA_BOX.x1); let cz = clamp(b.z - u.z * back, CAMERA_BOX.z0, CAMERA_BOX.z1);
    if (CANOPY && cx > CANOPY.x && cz < CANOPY.z) cz = CANOPY.z;
    // LOOK_UP (a yard may set it) lifts the low view's aim point so the sky and the yard beyond the lawn are in the picture
    return { pos: V3(cx, y + up, cz), tgt: V3(tx, hAt(clamp(tx, -LAWN.half, LAWN.half), clamp(tz, 0, LAWN.len)) + 0.1 + (high ? 0 : LOOK_UP), tz) };
  }
  const glide = (c, dur = 0.8) => stage.goTo({ pos: c.pos.toArray(), target: c.tgt.toArray() }, { dur });

  // ---- the striker: stands where the ball lay when the stroke was set up, and stays there ----
  function pose(th, a) {
    const f = figOf(), u = heading(a), ox = stance.x - u.x * ZB, oz = stance.z - u.z * ZB, g = hAt(ox, oz);
    const W = stand(f, { x: ox, z: oz, ground: g, yaw: a, pelvis: [0, 0.83, -0.25], joints: joints(th, clamp(pull, 0.3, 1)),
      feet: { L: [0.21, 0, 0], R: [-0.21, 0, 0] }, hands: { L: [0.012, ...onShaft(th, REACH).slice(1)], R: [-0.012, ...onShaft(th, REACH - 0.11).slice(1)] } });
    aimMallet(mallet, W(tipLocal(th)), W([0, PY, ZC]), V3(Math.cos(rad(a)), 0, -Math.sin(rad(a))));
  }
  function showStriker(on = true) {
    const me = on ? figOf() : null;
    for (const f of figs.values()) f.root.visible = f === me;
    if (me) { me.setGrip('L', 0.9); me.setGrip('R', 0.9); }
    mallet.visible = on;
  }
  /** While aiming, the striker is drawn see-through so the ball, the line and the wicket stay in view. */
  const solid = new Map();
  function ghost(on) {
    for (const [m, v] of solid) { m.transparent = v[0]; m.opacity = v[1]; m.depthWrite = v[2]; m.needsUpdate = true; }
    solid.clear(); if (!on) return;
    for (const o of [figOf().root, mallet]) o.traverse(n => {
      const m = /** @type {any} */ (n).material; if (!m || Array.isArray(m) || solid.has(m)) return;
      solid.set(m, [m.transparent, m.opacity, m.depthWrite]); m.transparent = true; m.opacity = 0.28; m.depthWrite = false; m.needsUpdate = true;
    });
  }

  // ---- HUD ----
  const P = (id = s.turn) => s.players[id];
  const colour = id => COLORS[id].name;
  const ordinal = n => `${n}${['th', 'st', 'nd', 'rd'][n < 4 ? n : 0]}`;   // 1st to 8th
  /**
   * The score chips. Teams: the pairs that are certain first, each joined; then the balls that have reached the far stake
   * and wait for a partner, in the order they got there; then the rest. With more than four balls there is no room for names.
   */
  function chips() {
    const small = players.length > 4;
    const chip = (p, more = {}) => ({ name: small ? '' : shown(p.id), color: COLORS[p.id].hex, value: rules.wicketsRun(p), ...more });
    if (!teamGame) return s.players.map(p => chip(p, { sub: p.finished ? 'home' : '' }));
    const pairs = rules.teams(s), paired = pairs.flat(), rest = s.players.filter(p => !paired.includes(p.id));
    return [...pairs.flatMap((pair, k) => pair.map(id => chip(P(id), { pair: k, tag: P(id).finished ? 'out' : '' }))),
      ...rest.filter(p => p.rank !== null).sort((a, b) => a.rank - b.rank).map(p => chip(p, { tag: p.finished ? 'out' : ordinal(p.rank + 1) })),
      ...rest.filter(p => p.rank === null).map(p => chip(p))];
  }
  function paint() {
    hud.score(chips(), teamGame ? 'Wickets run · both partners must hit the home stake to win' : 'Wickets run · 14 and both stakes to win');
    if (phase !== 'over') {
      const hit = s.hit.map(i => shown(i)).join(', '), mate = rules.partnerOf(s, s.turn);
      const team = !teamGame ? '' : mate !== null ? ` · partner: ${colour(mate)}` : ' · partners set at the far stake';
      hud.turn({ name: mine() && net ? `${shown(s.turn)} (you)` : shown(s.turn), color: COLORS[s.turn].hex, detail: `${rules.targetName(s)} · ${s.strokes} shot${s.strokes === 1 ? '' : 's'}${team}${hit ? ` · already hit: ${hit}` : ''}` });
    }
    hud.stats([{ title: 'Players', rows: s.players.map(p => {
      const mate = rules.partnerOf(s, p.id);
      return { name: shown(p.id), color: COLORS[p.id].hex, cells: [colour(p.id), p.finished ? (teamGame ? 'Out' : 'Finished') : `Next: ${rules.targetName(s, p.id)}`, `${rules.wicketsRun(p)} of 14`,
        teamGame && p.rank !== null ? `${ordinal(p.rank + 1)} at the far stake` : '', mate !== null ? `Partner: ${colour(mate)}` : ''] };
    }) }]);
    hud.map(drawMap);
  }
  /** The compass (which way the shot points, and how far off the next target) above a plan of the lawn. */
  function drawMap(g, w, h) {
    g.clearRect(0, 0, w, h);
    const b = body(s.turn), tp = targetPoint(), live = phase === 'aim' || phase === 'wait' || phase === 'choose' || phase === 'bot';
    // compass: up is toward the far stake
    const cr = Math.min(30, w / 2 - 14), cx = w / 2, cy = cr + 8;
    g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(cx, cy, cr, 0, 7); g.stroke();
    g.fillStyle = '#ffffff'; g.font = '700 10px Archivo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', cx, cy - cr + 8);
    for (let i = 1; i < 4; i++) { const a = i * Math.PI / 2; g.beginPath(); g.moveTo(cx + Math.sin(a) * cr, cy - Math.cos(a) * cr); g.lineTo(cx + Math.sin(a) * (cr - 5), cy - Math.cos(a) * (cr - 5)); g.stroke(); }
    let note = '';
    if (b && live) {
      const dirTo = a => [-Math.sin(rad(a)), -Math.cos(rad(a))];   // the plan is drawn as seen from the start: +x to the left
      if (tp) { const tb = headingOf(tp.x - b.x, tp.z - b.z), [tx, ty] = dirTo(tb); g.fillStyle = '#ffe14a'; g.beginPath(); g.arc(cx + tx * (cr - 1), cy + ty * (cr - 1), 4.5, 0, 7); g.fill();
        const off = turnTo(aim, tb); note = Math.abs(off) < 0.75 ? 'On target' : `${Math.abs(off).toFixed(0)}° ${off > 0 ? 'left' : 'right'}`; }
      const [nx, ny] = dirTo(aim); g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx - nx * 6, cy - ny * 6); g.lineTo(cx + nx * (cr - 7), cy + ny * (cr - 7)); g.stroke();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx, cy, 2.5, 0, 7); g.fill();
    }
    g.fillStyle = note === 'On target' ? '#ffe14a' : '#ffffff'; g.font = '700 11px Archivo, sans-serif'; g.fillText(note, cx, cy + cr + 11);
    // plan of the lawn
    const top = cy + cr + 24, pad = 7;
    if (h < top + 90) return;   // too short for the plan (a phone on its side): the compass alone
    const k = Math.min((w - pad * 2) / (LAWN.half * 2), (h - top - pad) / LAWN.len), X = x => w / 2 - x * k, Z = z => top + (LAWN.len - z) * k;
    g.fillStyle = turf ? '#2a9a3a' : '#2f7a35'; g.fillRect(X(LAWN.half), Z(LAWN.len), LAWN.half * 2 * k, LAWN.len * k);
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1; g.strokeRect(X(LAWN.half), Z(LAWN.len), LAWN.half * 2 * k, LAWN.len * k);
    // each wicket carries the number of this player's next visit to it; the one to run now is ringed
    const me = P(), visit = {};
    for (let i = SEQ.length - 1; i >= me.next; i--) if (SEQ[i].type === 'wicket') visit[SEQ[i].gate] = i;
    g.font = '700 9px Archivo, sans-serif'; g.lineCap = 'butt';
    for (const wk of WICKETS) {
      const x = X(wk.x), z = Z(wk.z), half = Math.max(5, 0.42 * k), now = tp && tp.dir !== 0 && wk.x === tp.x && wk.z === tp.z, todo = visit[wk.id] != null;
      g.strokeStyle = now ? '#ffe14a' : todo ? '#ffffff' : 'rgba(255,255,255,.4)'; g.lineWidth = now ? 4 : 3; g.beginPath(); g.moveTo(x - half, z); g.lineTo(x + half, z); g.stroke();
      if (todo) { g.fillStyle = now ? '#ffe14a' : 'rgba(255,255,255,.85)'; const lefty = wk.x > 0.5; g.textAlign = lefty ? 'right' : 'left'; g.fillText(String(wicketNo(visit[wk.id])), lefty ? x - half - 3 : x + half + 3, z); }
    }
    g.textAlign = 'center';
    for (const id of ['start', 'turn']) { const x = X(STAKES[id].x), z = Z(STAKES[id].z), now = tp && tp.dir === 0 && tp.z === STAKES[id].z;
      g.fillStyle = now ? '#ffe14a' : '#f2ead8'; g.strokeStyle = '#b3261e'; g.lineWidth = 2; g.beginPath(); g.arc(x, z, now ? 5 : 4, 0, 7); g.fill(); g.stroke(); }
    if (tp) { g.strokeStyle = '#ffe14a'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(tp.x), Z(tp.z), 9, 0, 7); g.stroke(); }
    if (b && phase === 'aim') { const u = heading(aim), l = shotLine(), len = step === 'power' && pull > 0 ? l.far(pull) : Math.max(2, aimDist()); g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X(l.from.x), Z(l.from.z)); g.lineTo(X(l.from.x + u.x * len), Z(l.from.z + u.z * len)); g.stroke(); g.setLineDash([]); }
    for (const o of world.balls) { const cur = o.id === s.turn; g.fillStyle = COLORS[o.id].hex; g.strokeStyle = '#ffffff'; g.lineWidth = cur ? 2 : 1; g.beginPath(); g.arc(X(o.x), Z(o.z), cur ? 5 : 4, 0, 7); g.fill(); g.stroke(); }
  }
  function actions() {
    if (phase === 'choose') {
      hud.actions([{ label: 'Send, foot on', primary: true, onClick: () => choose('foot') }, { label: 'Send, no foot', onClick: () => choose('roll') },
        { label: 'Mallet head away', onClick: () => choose('mallet') }, { label: 'Play it here', onClick: () => choose('lie') }]); return;
    }
    if (phase !== 'aim') { hud.actions([]); return; }
    const turn = k => n => { const by = k * Math.min(3, 0.25 + n * 0.08); if (step === 'place' && placing) placing.side += by * 3; else want += by; replace(); refresh(true); };
    hud.actions(step === 'place'
      ? [{ label: '◀', hold: turn(1), aria: 'Move your ball left' }, { label: '▶', hold: turn(-1), aria: 'Move your ball right' },
        { label: 'Aim from here', primary: true, onClick: () => setStep('aim'), aria: 'Leave the ball here and aim' }]
      : step === 'aim'
      ? [{ label: '◀', hold: turn(1), aria: 'Turn left' }, { label: '▶', hold: turn(-1), aria: 'Turn right' },
        { label: 'Target', onClick: () => { autoAim(); replace(); refresh(true); }, aria: 'Aim at the next target' },
        { label: 'Set power', primary: true, onClick: () => setStep('power'), aria: 'Lock the aim and set the power' }]
      : [{ label: 'Back to aim', onClick: () => setStep('aim') },
        { label: camMode === 'behind' ? 'High view' : 'Low view', onClick: () => { camMode = camMode === 'behind' ? 'high' : 'behind'; refresh(true); actions(); }, aria: 'Change the view' }]);
  }

  // ---- a turn: aim first, then power ----
  /** The send being lined up, if the shot in hand is one: { kind: 'foot' | 'roll', ball }. */
  const sendOf = () => (s.send && body(s.send.ball) ? s.send : null);
  /** What the aim line shows: where it starts, and how far and how fast the ball it is drawn for goes at a pull. In a send that is the ball being sent. */
  function shotLine() {
    const send = sendOf();
    return send ? { from: body(send.ball), far: p => rollout(shots.sendSpeed(p, send.kind), surface), fast: p => shots.sendSpeed(p, send.kind) }
      : { from: body(s.turn), far: reach, fast: speedFor };
  }
  function autoAim() {
    const b = body(s.turn), p = targetPoint(); if (!p || !b) return;
    const from = sendOf() ? body(s.send.ball) : b;   // a send is lined up from the ball being sent
    want = aim = headingOf(p.x - from.x, p.z - from.z);
  }
  /**
   * Put the striker's ball where the shot in hand needs it, and settle the line of the shot. Placing: a mallet head from the
   * ball it hit, on the side asked for, looking at the next target. A send: against the ball being sent, behind it on the line
   * asked for (or the nearest line that is free). Otherwise the ball stays where it lies.
   */
  function replace() {
    const b = body(s.turn), send = sendOf();
    if (step === 'place' && placing && body(placing.ball)) {
      shots.placeMalletHead(world, b, body(placing.ball), placing.side);
      const p = targetPoint(); if (p) want = headingOf(p.x - b.x, p.z - b.z); aim = want;
    } else if (send) aim = shots.placeAgainst(world, b, body(send.ball), want);
    else aim = want;
    syncMeshes(); stance = { x: b.x, z: b.z };
  }
  function hintFor(to) {
    if (to === 'place') return `Drag left or right to move your ball round ${shown(placing.ball)}'s, a mallet head away`;
    if (to === 'power') return 'Pull down for power and let go to strike';
    const send = sendOf();
    if (send) return send.kind === 'foot' ? `Foot on your ball. Drag left or right to choose where ${shown(send.ball)} goes` : 'No foot: both balls roll. Drag left or right to choose the line';
    return 'Drag left or right to aim, then set the power';
  }
  function setStep(to) {
    if (phase !== 'aim') return;
    if (to !== 'place') placing = null;   // the ball stays where it was put
    step = to; pull = 0; actions();
    hud.hint(hintFor(to));
    refresh(true);
  }
  function refresh(moveCam = false) {
    if (phase !== 'aim') return;
    const b = body(s.turn), u = heading(aim), power = step === 'power', l = shotLine();
    pose(topDeg(power ? pull : 0), aim);
    aimLine.set(l.from.x, l.from.z, u.x, u.z, power && pull > 0 ? Math.max(0.8, l.far(pull)) : Math.max(2, aimDist()), hAt, power && pull > 0);
    hud.power(power ? { value: pull, text: pull > 0 ? `${mph(l.fast(pull))} · about ${ftIn(l.far(pull))} on the level` : 'Pull down to set the power' } : null);
    hud.map(drawMap);
    if (moveCam) glide(cameraFor(b, aim, aimDist()), 0.18);
    stage.shadowFocus(V3(b.x, hAt(b.x, b.z), b.z), 8); stage.invalidate();
  }
  function showBall(id) { if (!meshes[id]) { const m = ballMesh(R, COLORS[id].hex); root.add(m); meshes[id] = m; } syncMeshes(); }
  function hideBall(id) { if (meshes[id]) { root.remove(meshes[id]); meshes[id] = null; } }
  /** A ball comes into play in front of the start stake, beside any ball already lying there. */
  function enter(p) { shots.enter(s, world, p.id); showBall(p.id); }
  function addBall(id, x, z) {
    if (!body(id)) world.add(id, x, z, R, MASS); else { const b = body(id); b.x = x; b.z = z; }
    showBall(id);
  }
  /** Whatever comes next: the win, the choice after a hit, the next shot, or waiting for someone else's. */
  function proceed(first = true) {
    if (disposed) return;
    ghost(false); paint(); placeMark();
    if (s.phase === 'over') { phase = 'over'; showStriker(false); mark.visible = false; aimLine.hide(); hud.turn(null); hud.actions([]); hud.power(null); hud.hint('');
      hud.banner({ title: teamGame ? `${s.winner.map(id => COLORS[id].name).join(' and ')} win!` : `${shown(s.winner[0])} wins!`,
        lines: [teamGame ? `Both hit the home stake in ${s.turns} turns.` : `All 14 wickets and both stakes in ${s.turns} turns`], actions: [{ label: 'Rematch', primary: true, onClick: () => { rematch(); if (net) net.send({ t: 'rematch' }); } }, { label: net ? 'Leave' : 'Change game', onClick: onExit }] }); pump(); return; }
    if (queue.length) return wait();   // shots from the room still to show
    if (isBot(s.turn)) return drivesBots() ? botTurn() : wait();   // a bot: this phone plays its turn, or the phone that does will send it
    if (!mine()) return wait();   // someone else's turn, on their own phone
    if (s.phase === 'choose') { phase = 'choose'; showStriker(false); aimLine.hide(); hud.power(null); actions();
      const hit = s.pending.ball, o = body(hit); hud.hint(`You hit ${COLORS[hit].name} (${shown(hit)}).`);
      if (o) glide(cameraFor(o, aim, 3), 0.7);
      if (net) hud.attention('Your turn');
      return; }
    beginStroke(first);
  }
  function wait() { // someone else's turn, on their own phone
    phase = 'wait'; anim = null; aimLine.hide(); hud.power(null); hud.actions([]);
    const p = P(); if (!p.inPlay) enter(p);
    const b = body(s.turn); stance = { x: b.x, z: b.z }; autoAim(); showStriker(); pose(0, aim);
    glide(cameraFor(b, aim, aimDist()), 0.9); paint(); placeMark();
    hud.hint(isBot(p.id) ? `${shown(p.id)} plays` : `Waiting for ${shown(p.id)} to play`); stage.invalidate();
    pump();
  }
  /** A bot's turn, played on this phone: it steps up, and after a moment takes its shot. No buttons, no aim line, no power bar. */
  let botJob = null;
  function botTurn() {
    phase = 'bot'; anim = null; aimLine.hide(); hud.power(null); hud.actions([]);
    const p = P(); if (!p.inPlay || !body(p.id)) enter(p);
    const b = body(s.turn); stance = { x: b.x, z: b.z }; autoAim(); showStriker(); pose(0, aim);
    glide(cameraFor(b, aim, aimDist()), 0.9); paint(); placeMark();
    hud.hint(`${shown(s.turn)} plays`); stage.invalidate();
    const job = botJob = clock.after(0.6, () => { if (job === botJob) botAct(); });
  }
  /** The bot makes its choice after a hit, if one is waiting, and swings. The shot then runs like anyone's and goes to the room the same way. */
  function botAct() {
    botJob = null;
    if (disposed || phase !== 'bot' || !isBot(s.turn) || s.phase === 'over') return;   // the room moved on first: nothing to play
    const id = s.turn; if (!P().inPlay || !body(id)) enter(P());
    const was = { x: body(id).x, z: body(id).z }, other = s.phase === 'choose' ? s.pending.ball : null;
    const move = botMove(s, world, court, rng);
    if (other !== null) hud.log(choiceLine(shown(id), shown(other), move.k || (Math.hypot(move.from.x - was.x, move.from.z - was.z) > 0.001 ? 'mallet' : 'lie')));
    syncMeshes(); stance = { x: move.from.x, z: move.from.z };
    swing(move); showStriker(); hud.hint(`${shown(id)} plays`);
    glide(cameraFor(body(id), aim, 4), 0.5);
  }
  /** A shot on this phone. fresh: start pointed at the next target (after a choice the line it set is kept). */
  function beginStroke(fresh = false) {
    if (disposed) return;
    const p = P(); if (!p.inPlay || !body(p.id)) enter(p);
    phase = 'aim'; step = placing ? 'place' : 'aim'; pull = 0; anim = null;
    if (fresh) autoAim();
    replace(); showStriker(); ghost(true); placeMark(); paint();
    glide(cameraFor(body(s.turn), aim, aimDist()), fresh ? 1.0 : 0.7);
    if (net) hud.attention('Your turn');
    setStep(step);
  }
  /** The player lets go: the move is the line, the pull, where the ball lies, and for a send its kind and the ball sent. */
  function release(power) {
    if (phase !== 'aim') return;
    if (step === 'place') setStep('aim');
    replace(); const b = body(s.turn), send = sendOf();
    swing({ by: s.turn, a: aim, p: clamp(power, 0.04, 1), from: { x: b.x, z: b.z }, ...(send ? { k: send.kind, o: send.ball } : {}) });
  }
  /** Start the swing for a move: this phone's own, or one played elsewhere and shown here. */
  let undo = null;   // the lawn as it was before a shot played on this phone, kept until the shot has stopped
  function swing(move) {
    undo = net && !playing ? snap() : null;
    phase = 'swing'; aim = want = move.a; pull = move.p; ghost(false); aimLine.hide(); hud.power(null); hud.actions([]); hud.hint('');
    anim = { t: 0, move, hit: false };
  }
  /** The mallet meets the ball: the move is launched, the same way on every phone. */
  function strike(move) {
    shot = { t: 'stroke', by: move.by, a: move.a, p: move.p, from: { x: move.from.x, z: move.from.z }, ...(move.k ? { k: move.k, o: move.o } : {}) };
    shots.launch(world, move); syncMeshes();
    follow = move.k ? move.o : move.by;   // in a send the camera goes with the ball that was sent
    phase = 'roll'; rollT = 0; struck = move.k ? shots.sendSpeed(move.p, move.k) : speedFor(move.p); placing = null;
  }
  function settled() {
    if (playing) { // someone else's stroke, shown here: take their result as it stands
      const ev = playing; playing = null; applySnap(ev.after); hud.log(ev.line); hud.toast(ev.toast); phase = 'pause';
      clock.after(0.9, () => { if (queue.length) { phase = 'wait'; pump(); } else proceed(true); }); return;
    }
    // The room played on while this shot was in the air (a bot's shot for someone who came back and has already played, or two phones out of step):
    // the room's lie stands. This shot is taken back and never sent, so it cannot wipe out the one that landed.
    if (undo && queue.some(e => e.t === 'stroke' || e.t === 'rematch')) { applySnap(undo); undo = null; phase = 'wait'; showStriker(false); pump(); return; }
    undo = null;
    const me = s.turn, name = shown(me), events = netGateRuns(world.events);
    const before = P().next, turnsBefore = s.turns, pairsBefore = rules.teams(s).map(String);
    const r = rules.resolveStroke(s, events), again = s.turns === turnsBefore;
    for (const id of shots.removeOut(s, world)) hideBall(id);   // a ball that hit the home stake is out: it leaves the lawn
    const moved = shots.bringIn(world);   // a ball off the lawn comes back a mallet head inside the boundary
    syncMeshes();
    const bits = [], more = r.hit === null;   // after a hit the choice takes the place of any shots a wicket earned
    if (r.wickets) bits.push(r.wickets === 2 ? `Two wickets in one shot${more ? ': two more shots' : ''}` : `Through wicket ${wicketNo(before)}${more ? ': one more shot' : ''}`);
    if (r.stake === 'turn') bits.push(`Hit the far stake${teamGame ? ` ${ordinal(P(me).rank + 1)}` : ''}${more ? ': one more shot' : ''}`);
    if (r.hit !== null) bits.push(s.phase === 'choose' ? `Hit ${shown(r.hit)}: send them, set up, or play it here` : `Hit ${shown(r.hit)}: one more shot`);
    for (const id of r.others) if (!r.out.includes(id)) bits.push(`${shown(id)} was knocked on to the next target`);
    for (const pair of rules.teams(s)) if (!pairsBefore.includes(String(pair))) bits.push(`${colour(pair[0])} and ${colour(pair[1])} are partners`);
    for (const id of r.out) bits.push(id === me ? (teamGame ? `${name} hit the home stake and is out` : `${name} hits the home stake`)
      : `${shown(id)} was knocked into the home stake${teamGame ? ' and is out' : ''}`);
    if (moved.length) bits.push(`${moved.map(id => shown(id)).join(' and ')} went off the lawn and comes back in`);
    const line = `${name}: ${mph(struck)}${bits.length ? ' · ' + bits.join(' · ') : again ? ' · one shot left' : ' · turn over'}`;
    const toast = bits.length ? bits.join('. ') + '.' : (again ? `${name}: one shot left` : players.length === 1 ? 'Turn over. New turn: one shot' : `${shown(s.turn)} to play`);
    hud.log(line); hud.toast(toast);
    if (net) net.send({ ...shot, line, toast, after: snap() });
    phase = 'pause'; showStriker(false); paint(); placeMark();
    clock.after(s.phase === 'stroke' ? (r.turnOver ? 1.4 : 0.8) : 0.5, () => proceed(true));
  }
  const choiceLine = (name, other, option) => (option === 'foot' ? `${name} sends ${other} away, foot on` : option === 'roll' ? `${name} sends ${other}, no foot`
    : option === 'mallet' ? `${name} sets up a mallet head from ${other}` : `${name} plays it from where it lies`);
  /** After a hit: 'foot' or 'roll' (send the other ball), 'mallet' (set up a mallet head from it) or 'lie' (play from where the ball stopped). */
  function choose(option) {
    if (phase !== 'choose' || !rules.OPTIONS.includes(option)) return;
    const ball = rules.chooseAfterHit(s, option), o = body(ball), mineT = targetPoint(), theirs = targetPoint(ball);
    hud.log(choiceLine(shown(s.turn), shown(ball), option));
    const to = (from, p) => headingOf(p.x - from.x, p.z - from.z);
    placing = null;
    // mallet head: start on the side of the next target. No foot: both balls start toward the striker's next target.
    // Foot on: an opponent starts pointed straight away from the target it wants, a partner straight at it.
    if (option === 'mallet') placing = { ball, side: mineT ? to(o, mineT) : aim };
    else if (option === 'roll') want = mineT ? to(o, mineT) : aim;
    else if (option === 'foot') want = !theirs ? aim : rules.partnerOf(s, s.turn) === ball ? to(o, theirs) : to(theirs, o);
    beginStroke(option === 'lie');
  }
  function rematch() {
    hud.banner(null); clock.clear(); queue.length = 0; playing = null; anim = null; for (const m of meshes) if (m) root.remove(m); meshes.fill(null);
    world = makeWorld(); s = newGame(); placing = null; want = aim = 0; hud.log('New match'); proceed(true);
  }

  // ---- playing with people on other phones: every shot travels as its aim, its power and the lie it left ----
  const snap = () => ({ s: JSON.parse(JSON.stringify(s)), balls: world.balls.map(b => ({ id: b.id, x: b.x, z: b.z })) });
  function applySnap(o) {
    s = JSON.parse(JSON.stringify(o.s)); world = makeWorld(); placing = null;
    meshes.forEach((m, id) => { if (m && !o.balls.some(b => b.id === id)) hideBall(id); });
    for (const b of o.balls) addBall(b.id, b.x, b.z);
  }
  /** Shots arriving from the room. One at a time they are shown as they were played; a backlog is skipped to its last lie. */
  const playable = ev => ev.from && Number.isFinite(ev.from.x) && Number.isFinite(ev.from.z) && Number.isFinite(ev.a) && Number.isFinite(ev.p) && (!ev.k || !!body(ev.o));
  /** Someone walked out of an online match, or came back: a bot plays the ball of a seat with nobody in it. True when it changed who plays what. */
  const seatEvent = e => e.t === 'left' || e.t === 'back';
  function seatChange(ev) {
    const id = ev.seat, away = ev.t === 'left';
    if (!Number.isInteger(id) || id < 0 || id >= players.length || away === botSeats.has(id)) return false;   // no such seat, or nothing new
    const name = s.players[id].name, line = away ? `${name} left. A bot is playing ${colour(id)} for now.` : `${name} is back on ${colour(id)}.`;
    if (away) botSeats.add(id); else botSeats.delete(id);
    hud.log(line); hud.toast(line); return true;
  }
  function pump() {
    if (disposed || !queue.length || playing || (phase !== 'wait' && phase !== 'over')) return;
    if (queue.length > 1 || queue[0].t !== 'stroke') {
      const all = queue.splice(0), reset = all.map(e => e.t).lastIndexOf('rematch'), last = all.filter((e, i) => i > reset && e.t === 'stroke').pop();
      if (reset >= 0) { hud.banner(null); world = makeWorld(); s = newGame(); meshes.forEach((m, id) => { if (m) { root.remove(m); meshes[id] = null; } }); hud.log('New match'); }
      if (last) { applySnap(last.after); hud.log(last.line); }
      // who left and who came back, every one of them, in the order it happened (a backlog skips the shots between, never these)
      for (const e of all) if (seatEvent(e)) seatChange(e);
      if (reset < 0 && !last) {   // (also when the news changed nothing here: this phone stopped to listen, so it must start again)
        if (s.phase === 'over') { paint(); stage.invalidate(); return; }   // a finished match: the result stays up, with the names as they now are
        proceed(true); return;   // the same lawn, but someone else may act now: a bot for the one who left, or the one who came back
      }
      hud.banner(null); proceed(true); return;
    }
    const ev = queue.shift();
    if (ev.by !== s.turn || s.phase === 'over' || !playable(ev)) { applySnap(ev.after); hud.log(ev.line); proceed(true); return; }   // out of step: take their lie
    if (s.phase === 'choose' && s.pending) {   // the shot after a hit says which choice was made: a send names its kind, a mallet head moved the ball
      const b = body(ev.by), moved = !!b && Math.hypot(b.x - ev.from.x, b.z - ev.from.z) > 0.001;
      hud.log(choiceLine(shown(s.turn), shown(s.pending.ball), ev.k || (moved ? 'mallet' : 'lie')));
    }
    playing = ev; P().inPlay = true; addBall(ev.by, ev.from.x, ev.from.z); stance = { x: ev.from.x, z: ev.from.z };
    swing(ev); showStriker(); hud.hint(`${shown(s.turn)} plays`);
    glide(cameraFor(body(ev.by), aim, 4), 0.5);
  }

  // ---- the frame loop ----
  function frame(dt) {
    if (disposed) return;
    clock.tick(dt);
    if (anim) {
      anim.t += dt; const { a, p: v } = anim.move, top = topDeg(v), TF = 0.16 + 0.1 * (1 - v), fin = 12 + 26 * v, TT = 0.3 + 0.2 * v;
      let th;
      if (anim.t < TF) { const u = anim.t / TF; th = top * (1 - u * u); }
      else { if (!anim.hit) { anim.hit = true; strike(anim.move); } const u = clamp((anim.t - TF) / TT, 0, 1); th = fin * (1 - (1 - u) * (1 - u)); }
      if (figOf().root.visible) pose(th, a);   // the striker finishes the swing where they stand; only the ball travels
      stage.invalidate();
      if (anim.t > TF + TT + 0.5) anim = null;
    }
    if (phase === 'roll') {
      shots.advance(world, Math.max(1, Math.round(dt / world.dt)));
      syncMeshes(); rollT += dt;
      const b = body(follow) || body(s.turn), sp = Math.hypot(b.vx, b.vz), k = 1 - Math.pow(0.06, dt);
      if (sp > 0.3) { const c = cameraFor(b, headingOf(b.vx, b.vz), 3); stage.place(c.pos, c.tgt, k * 0.6); } else stage.place(stage.camera.position, V3(b.x, hAt(b.x, b.z), b.z), k);
      stage.shadowFocus(V3(b.x, 0, b.z), 8); stage.invalidate();
      if (!world.moving || rollT > 30) { world.halt(); settled(); }
    }
  }
  const off = stage.onFrame(frame);
  let from = 0;
  const drag = hud.drag({
    enabled: () => phase === 'aim',
    onStart() { from = step === 'place' && placing ? placing.side : want; },
    onMove(d) {
      if (phase !== 'aim') return;   // the turn moved on under the finger
      if (step === 'place') { if (placing) { placing.side = from - d.dx * 240; replace(); refresh(true); } }
      else if (step === 'aim') { want = from - d.dx * 80; replace(); refresh(true); }
      else { pull = clamp(d.py / Math.min(280, d.h * 0.36), 0, 1); refresh(); }
    },
    onEnd(d, ok) { if (phase !== 'aim' || step !== 'power') return; if (ok && pull >= 0.06) release(pull); else { pull = 0; refresh(); } },
    onKey(key) {
      if (step === 'place') {
        if ((key === 'ArrowLeft' || key === 'ArrowRight') && placing) { placing.side += key === 'ArrowLeft' ? 5 : -5; replace(); refresh(true); return true; }
        if (key === 'Enter') { setStep('aim'); return true; }
      } else if (step === 'aim') {
        if (key === 'ArrowLeft' || key === 'ArrowRight') { want += key === 'ArrowLeft' ? 1 : -1; replace(); refresh(true); return true; }
        if (key === 'Enter') { setStep('power'); return true; }
      } else {
        if (key === 'ArrowDown' || key === 'ArrowUp') { pull = clamp(pull + (key === 'ArrowDown' ? 0.05 : -0.05), 0, 1); refresh(); return true; }
        if (key === 'Enter' && pull >= 0.06) { release(pull); return true; }
        if (key === 'Escape') { setStep('aim'); return true; }
      }
      return false;
    },
  });
  hud.howTo([['Aim', 'Drag left or right on the lawn, or hold the arrows, to turn. Your next wicket starts in the middle of the screen; Target puts it back there.'],
    ['Power', 'Tap Set power, then pull down and let go. The further you pull, the harder the shot.'],
    ['Compass and map', 'The yellow dot on the compass is your next wicket; the white needle is your aim. The map numbers the wickets in the order you still have to run them.'],
    ['Wickets', 'Run your next wicket the way the arrow points for one more shot. Two in one shot gives two. The far stake gives one.'],
    ['Hitting a ball', 'Hit another ball and you pick one of four. Send it away with your foot on your own ball, which stays put. Send it with no foot, and both balls roll. Either send is your shot. Or set your ball a mallet head from it, or play from where you stopped, and take one shot.'],
    ['Once per turn', 'Each other ball earns you that once in a turn. Running a wicket does not give you another go at a ball you have already hit.'],
    ...(teamGame ? [['Teams', 'Everyone plays alone as far as the far stake. The order you hit it sets the partners: first there with last, second with second to last. A ball that hits the home stake after all 14 wickets is out. A team wins when both partners are out. You may hold off a stake on purpose, but anyone can knock you into it.']] : []),
    ['The lawn', `${place.name}: ${place.surface.toLowerCase()}. ${turf ? 'It is level and fast: a ball runs a long way and keeps its line.' : 'The long grass slows every ball, so strike firmly. The lawn is graded: balls curve down the mounds and into the hollows.'} A ball that leaves the lawn comes back a mallet head inside. ${teamGame ? '' : 'Hit the home stake after all 14 wickets to win.'}`.trim()]]);
  hud.log(teamGame ? `Croquet Teams: ${players.length} balls, nine wickets, ${ftIn(LAWN.len)} lawn` : `Croquet: ${players.length} player${players.length === 1 ? '' : 's'}, nine wickets, ${ftIn(LAWN.len)} lawn`);
  hud.log(`${place.name}: ${place.surface.toLowerCase()}, ${place.pace.toLowerCase()}`);
  hud.map(drawMap, { open: true });
  { const c = cameraFor(START, 0, 4); stage.goTo({ pos: c.pos.toArray(), target: c.tgt.toArray() }, { instant: true }); }
  clock.after(0.2, () => proceed(true));

  return {
    id: 'croquet', court, mode, get figures() { return figs.size; }, get bots() { return [...botSeats].sort((a, b) => a - b); }, get state() { return s; }, get phase() { return phase; }, get step() { return step; }, get aim() { return aim; }, world: () => world,
    tick(sec) { for (let t = 0; t < sec; t += 1 / 60) { frame(1 / 60); stage.stepAnim(1 / 60); } stage.invalidate(); },
    /** Tests: set the power without a finger. */
    pull(p) { if (phase !== 'aim' || step === 'place') return; if (step !== 'power') setStep('power'); pull = p; refresh(); },
    /** Tests: aim (degrees, or null to keep the aim) and strike. */
    stroke(power, aimDeg) { if (phase !== 'aim') return; if (step === 'place') setStep('aim'); if (aimDeg != null) { want = aimDeg; replace(); } release(power); },
    /** Tests: in the mallet-head placing step, put the ball on that side of the ball it hit (degrees) and go on to aim. */
    place(sideDeg) { if (phase !== 'aim' || step !== 'place' || !placing) return; placing.side = sideDeg; replace(); setStep('aim'); },
    /** Tests: put a ball somewhere on the lawn, bringing it into play if it is not yet. */
    put(id, x, z) { if (!s.players[id] || s.players[id].finished) return; s.players[id].inPlay = true; addBall(id, x, z); if (phase === 'aim') { replace(); refresh(true); } stage.invalidate(); },
    choose, snapshot: snap,
    /** What happened on other phones, in order: shots, a rematch, and for an online match { t: 'left' | 'back', seat } when someone walks out or comes back. */
    remote(events) {
      // someone else leaving or coming back while a shot is in this player's hands changes nothing about that shot: note it and leave the aim alone
      if ((phase === 'aim' || phase === 'choose') && !queue.length && events.every(e => seatEvent(e) && e.seat !== s.turn)) {
        let seats = false; for (const e of events) seats = seatChange(e) || seats;
        if (seats) { paint(); stage.invalidate(); }
        return;
      }
      queue.push(...events);
      // the room is ahead of this phone (it rejoined, or fell out of step): stop waiting for a shot here and take the room's
      if (phase === 'aim' || phase === 'choose' || phase === 'bot') { botJob = null; ghost(false); aimLine.hide(); hud.power(null); hud.actions([]); phase = 'wait'; }
      pump();
    },
    dispose() { disposed = true; ghost(false); off(); drag(); clock.clear(); hud.banner(null); hud.map(null); S.remove(root); yard.dispose(); stage.resetMood(); },
  };
}
