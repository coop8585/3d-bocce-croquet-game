import { test } from 'node:test';
import assert from 'node:assert/strict';
import { api, saveSeat, loadSeat, clearSeat } from '../lib/net.js';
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
