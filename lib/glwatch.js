// Losing the 3D view and getting it back. A phone short of memory (an iPhone above all) may take the WebGL context away
// from a page: everything on the graphics card is gone and the canvas goes black. The browser only gives the context back
// to a page that asked to keep it, by cancelling the "lost" event; then "restored" arrives and the scene can be drawn again.
// This file is the bookkeeping for that, kept apart from the stage so it can be tested without a browser.

/**
 * Watch a canvas for its WebGL context being lost and restored.
 * gl(): the canvas's WebGL context (asked for only by lose(), so a canvas without one can still be watched).
 * onLost() is called once when the context goes, onRestored() once when it is back; never twice in a row.
 * Returns { lost, losses, lose(), restore(), dispose() }. lose() and restore() are for tests: they take the context away
 * and give it back through the WEBGL_lose_context extension, and the two events follow as they would on a phone.
 * Each returns false when it could do nothing. restore() only brings back a context that lose() took: one the phone took
 * comes back when the phone decides.
 */
export function watchContext(canvas, { gl = () => null, onLost = () => {}, onRestored = () => {} } = {}) {
  let lost = false, losses = 0, forced = null;
  const down = e => {
    if (e && e.preventDefault) e.preventDefault();   // without this the browser never restores the context
    if (lost) return;
    lost = true; losses++; onLost();
  };
  const up = () => { if (!lost) return; lost = false; forced = null; onRestored(); };
  canvas.addEventListener('webglcontextlost', down, false);
  canvas.addEventListener('webglcontextrestored', up, false);
  return {
    get lost() { return lost; },
    /** How many times the context has been lost since the page loaded. */
    get losses() { return losses; },
    lose() {
      if (lost || forced) return false;
      let ext = null; try { const c = gl(); ext = c ? c.getExtension('WEBGL_lose_context') : null; } catch { ext = null; }
      if (!ext) return false;
      forced = ext; ext.loseContext(); return true;   // the extension is kept: a lost context hands out no extensions
    },
    restore() {
      if (!forced) return false;
      const ext = forced; forced = null;
      try { ext.restoreContext(); } catch { return false; }
      return true;
    },
    dispose() { canvas.removeEventListener('webglcontextlost', down, false); canvas.removeEventListener('webglcontextrestored', up, false); },
  };
}
