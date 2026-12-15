// Losing the 3D view and getting it back (lib/glwatch.js, and what the stage does about it), run without a browser:
// a stand-in canvas that sends the two events, and a stand-in WebGL context with the extension that takes it away.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { watchContext } from '../lib/glwatch.js';

globalThis.document = globalThis.document || /** @type {any} */ ({});   // stage.js is only loaded here, never given a screen
const { Stage } = await import('../lib/stage.js');

/** A canvas whose context can be lost: by the phone (drop(), back()) or through the WEBGL_lose_context extension. */
function canvas() {
  const c = /** @type {any} */ (new EventTarget());
  c.isLost = false; c.asked = 0; c.kept = [];
  c.drop = () => { c.isLost = true; const e = new Event('webglcontextlost', { cancelable: true }); c.dispatchEvent(e); c.kept.push(e.defaultPrevented); };
  c.back = () => { c.isLost = false; c.dispatchEvent(new Event('webglcontextrestored')); };
  const ext = { loseContext: () => c.drop(), restoreContext: () => { if (!c.isLost) throw new Error('INVALID_OPERATION'); c.back(); } };
  c.gl = { getExtension: name => { c.asked++; return name === 'WEBGL_lose_context' && !c.isLost ? ext : null; } };   // a lost context hands out no extensions
  return c;
}
function watched() {
  const c = canvas(), seen = [];
  const w = watchContext(c, { gl: () => c.gl, onLost: () => seen.push('lost'), onRestored: () => seen.push('restored') });
  return { c, w, seen };
}

test('a context the phone takes is asked back (the event is cancelled) and reported once', () => {
  const { c, w, seen } = watched();
  assert.equal(w.lost, false); assert.equal(w.losses, 0);
  c.drop();
  assert.deepEqual(c.kept, [true], 'the lost event was not cancelled: the browser would never restore the context');
  assert.equal(w.lost, true); assert.equal(w.losses, 1);
  c.drop();   // heard twice: still one loss
  assert.deepEqual(seen, ['lost']); assert.equal(w.losses, 1);
  assert.deepEqual(c.kept, [true, true]);
});
test('when the phone gives it back that is reported once, and a second loss counts again', () => {
  const { c, w, seen } = watched();
  c.back();   // restored without ever being lost: nothing to do
  assert.deepEqual(seen, []);
  c.drop(); c.back(); c.back();
  assert.deepEqual(seen, ['lost', 'restored']); assert.equal(w.lost, false);
  c.drop(); c.back();
  assert.deepEqual(seen, ['lost', 'restored', 'lost', 'restored']); assert.equal(w.losses, 2);
});
test('the test hooks take the context away and bring it back through the extension', () => {
  const { w, seen } = watched();
  assert.equal(w.restore(), false, 'nothing was taken: nothing to give back');
  assert.equal(w.lose(), true); assert.equal(w.lost, true);
  assert.equal(w.lose(), false, 'already lost');
  assert.equal(w.restore(), true); assert.equal(w.lost, false);   // the extension was kept from before the loss
  assert.equal(w.restore(), false);
  assert.equal(w.lose(), true); assert.equal(w.restore(), true);
  assert.deepEqual(seen, ['lost', 'restored', 'lost', 'restored']);
});
test('the test hook leaves a context the phone took for the phone to give back', () => {
  const { c, w, seen } = watched();
  c.drop();
  assert.equal(w.restore(), false); assert.equal(w.lose(), false);
  assert.equal(w.lost, true); assert.deepEqual(seen, ['lost']);
  c.back(); assert.equal(w.lost, false);
});
test('a browser without the extension, or with no context at all, is left alone', () => {
  const c = canvas(); c.gl = { getExtension: () => null };
  assert.equal(watchContext(c, { gl: () => c.gl }).lose(), false);
  assert.equal(watchContext(canvas(), { gl: () => null }).lose(), false);
  assert.equal(watchContext(canvas(), { gl: () => { throw new Error('no WebGL'); } }).lose(), false);
  const bare = canvas(), w = watchContext(bare);   // no callbacks given
  bare.drop(); bare.back(); assert.equal(w.losses, 1);
});
test('after dispose the canvas is no longer listened to', () => {
  const { c, w, seen } = watched();
  w.dispose(); c.drop();
  assert.deepEqual(seen, []); assert.deepEqual(c.kept, [false]);
});

/** Just enough of a stage to run what it does when the view goes and comes back. */
function stageLike(post) {
  const calls = [], told = [];
  const s = { post, need: 0, renderer: { shadowMap: { needsUpdate: false } }, resize: () => calls.push('resize'), invalidate: Stage.prototype.invalidate, onContext: lost => told.push(lost), calls, told };
  return s;
}
test('the stage lets go of the lens pass when the view is lost, so the next draw builds a new one', () => {
  const s = stageLike({ rt: {} });
  Stage.prototype.contextLost.call(s);
  assert.equal(s.post, undefined); assert.deepEqual(s.told, [true]);
  const off = stageLike(null);   // a lens pass that could not be set up stays off
  Stage.prototype.contextLost.call(off);
  assert.equal(off.post, null);
});
test('when the view is back the stage sizes it again, redoes the shadows and asks for a draw', () => {
  const s = stageLike(undefined);
  Stage.prototype.contextRestored.call(s);
  assert.deepEqual(s.calls, ['resize']);
  assert.equal(s.renderer.shadowMap.needsUpdate, true);
  assert.ok(s.need >= 2, 'no draw was asked for');
  assert.deepEqual(s.told, [false]);
  const quiet = stageLike({ rt: {} }); quiet.onContext = null;   // nobody listening, and a restore with no loss seen
  Stage.prototype.contextRestored.call(quiet);
  assert.equal(quiet.post, undefined);
});
test('a lost stage draws nothing', () => {
  let rendered = 0;
  const s = { context: { lost: true }, renderer: { render: () => rendered++ }, post: null, scene: {}, camera: {} };
  Stage.prototype.draw.call(s);
  assert.equal(rendered, 0);
  s.context.lost = false; Stage.prototype.draw.call(s);
  assert.equal(rendered, 1);
});
