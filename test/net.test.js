import { test } from 'node:test';
import assert from 'node:assert/strict';
import { api, saveSeat, loadSeat, clearSeat, Outbox } from '../lib/net.js';
import { CROQUET_VERSION } from '../sims/common/version.js';

// the two browser things the room client touches, stood in for here
const kept = new Map();
globalThis.localStorage = { getItem: k => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: k => { kept.delete(k); } };
const sent = [];
globalThis.fetch = async (url, o) => { sent.push({ url, body: o.body ? JSON.parse(o.body) : null }); return { ok: true, status: 200, json: async () => ({}) }; };

test('a saved seat remembers that its player left, and only then', () => {
  saveSeat({ code: 'ABCDE', seat: 2, token: 't' });
  assert.deepEqual(loadSeat(), { code: 'ABCDE', seat: 2, token: 't' });
  saveSeat({ code: 'ABCDE', seat: 2, token: 't', left: true });
  assert.deepEqual(loadSeat(), { code: 'ABCDE', seat: 2, token: 't', left: true });
  saveSeat({ code: 'ABCDE', seat: 2, token: 't', left: false });
  assert.deepEqual(loadSeat(), { code: 'ABCDE', seat: 2, token: 't' });
  kept.set('sf.room', JSON.stringify({ code: 'ABCDE', seat: 2, token: 't', left: 'yes', extra: 1 }));   // nothing but the seat is trusted
  assert.deepEqual(loadSeat(), { code: 'ABCDE', seat: 2, token: 't' });
  clearSeat(); assert.equal(loadSeat(), null);
});
test('making a room, joining one and every move carry the croquet rules version', async () => {
  await api.create({ game: 'croquet', mode: 'teams', seats: 4 });
  await api.join({ code: 'ABCDE' });
  await api.send({ code: 'ABCDE', token: 't', seq: 0, event: { t: 'rematch' } });
  await api.start({ code: 'ABCDE', token: 't' });
  assert.deepEqual(sent.map(r => [r.body.op, r.body.v]), [['create', CROQUET_VERSION], ['join', CROQUET_VERSION], ['event', CROQUET_VERSION], ['start', undefined]]);
  assert.equal(sent[0].body.mode, 'teams');
});

// ---- the moves a phone has made and the room has not stored yet ----
// answers: what the room says to each attempt in turn ('ok', or the code it refuses with; 'network' = no connection).
function outbox(answers) {
  const tried = [], dropped = [], timers = [];
  let heard = 0;
  const box = new Outbox({
    send: ev => { const how = answers.shift() || 'ok'; tried.push(`${ev.n} ${how}`); return how === 'ok' ? Promise.resolve({}) : Promise.reject(Object.assign(new Error(how), { code: how })); },
    heard: () => heard,
    onDrop: (code, ev) => dropped.push(`${ev.n} ${code}`),
    later: (fn, ms) => timers.push({ fn, ms }),
  });
  const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); };
  /** Let every answer arrive and every wait run out, until nothing is left to do. */
  const run = async () => { await settle(); while (timers.length) { timers.shift().fn(); await settle(); } };
  return { box, tried, dropped, timers, settle, run, hear: n => { heard += n; } };
}
test('moves reach the room in the order they were made, even when the connection is down for the first of them', async () => {
  const o = outbox(['network', 'network', 'ok', 'ok', 'ok']);
  o.box.push({ n: 1 }); o.box.push({ n: 2 }); o.box.push({ n: 3 });
  await o.settle();
  assert.deepEqual(o.tried, ['1 network']);   // 2 and 3 wait behind 1: nothing overtakes
  assert.equal(o.timers[0].ms, 2000);
  await o.run();
  assert.deepEqual(o.tried, ['1 network', '1 network', '1 ok', '2 ok', '3 ok']);
  assert.deepEqual(o.dropped, []);
  assert.equal(o.box.size, 0);
});
test('a move that has to be sent again is dropped once a move has come from the room; one made after that still goes', async () => {
  const o = outbox(['network', 'ok']);
  o.box.push({ n: 1 });
  await o.settle();
  o.hear(1);              // the room played on: this phone has taken the room's lie
  o.box.push({ n: 2 });   // and this move was made from that lie
  await o.run();
  assert.deepEqual(o.tried, ['1 network', '2 ok']);
  assert.deepEqual(o.dropped, ['1 stale']);
});
test('a move that waited behind another is dropped unsent when the room has played on meanwhile', async () => {
  const o = outbox(['network', 'ok', 'ok']);
  o.box.push({ n: 1 }); o.box.push({ n: 2 });
  await o.settle();
  o.hear(1);
  await o.run();
  assert.deepEqual(o.tried, ['1 network']);
  assert.deepEqual(o.dropped, ['1 stale', '2 stale']);
  assert.equal(o.box.size, 0);
});
test('a move refused as out of date is sent again while no move has come from the room, eight times at most', async () => {
  const a = outbox(['stale', 'stale', 'ok']);   // someone left or came back in between: the move still stands
  a.box.push({ n: 1 });
  await a.settle();
  assert.equal(a.timers[0].ms, 300);
  await a.run();
  assert.deepEqual(a.tried, ['1 stale', '1 stale', '1 ok']);
  assert.deepEqual(a.dropped, []);

  const b = outbox(Array(12).fill('stale'));
  b.box.push({ n: 1 }); b.box.push({ n: 2 });
  await b.run();
  assert.equal(b.tried.filter(t => t === '1 stale').length, 9);   // the first try and eight more
  assert.equal(b.dropped[0], '1 stale');

  const c = outbox(['stale', 'ok']);
  c.box.push({ n: 1 });
  c.hear(1);              // a move came from the room before the refusal arrived: the room has moved past this one
  await c.run();
  assert.deepEqual(c.tried, ['1 stale']);
  assert.deepEqual(c.dropped, ['1 stale']);
});
test('a move the room will not take from this phone is dropped and the next one goes; other rules end the lot with one notice', async () => {
  const a = outbox(['not-driver', 'away', 'ok']);
  a.box.push({ n: 1 }); a.box.push({ n: 2 }); a.box.push({ n: 3 });
  await a.run();
  assert.deepEqual(a.tried, ['1 not-driver', '2 away', '3 ok']);
  assert.deepEqual(a.dropped, ['1 not-driver', '2 away']);

  const b = outbox(['old-app', 'ok']);
  b.box.push({ n: 1 }); b.box.push({ n: 2 });
  await b.run();
  assert.deepEqual(b.tried, ['1 old-app']);
  assert.deepEqual(b.dropped, ['1 old-app']);
  assert.equal(b.box.size, 0);
});
test('with no connection a move is tried forty more times, two seconds apart, then everything waiting is given up', async () => {
  const o = outbox(Array(60).fill('network'));
  o.box.push({ n: 1 }); o.box.push({ n: 2 });
  await o.run();
  assert.equal(o.tried.length, 41);
  assert.ok(o.tried.every(t => t === '1 network'));
  assert.deepEqual(o.dropped, ['1 network']);
  assert.equal(o.box.size, 0);
});
test('nothing more is sent once the phone has left the room', async () => {
  const o = outbox(['network', 'ok', 'ok']);
  o.box.push({ n: 1 }); o.box.push({ n: 2 });
  await o.settle();
  o.box.stop();
  o.box.push({ n: 3 });
  await o.run();
  assert.deepEqual(o.tried, ['1 network']);
  assert.deepEqual(o.dropped, []);
  assert.equal(o.box.size, 0);
});
