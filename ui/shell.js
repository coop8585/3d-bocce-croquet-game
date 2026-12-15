// The menu shell: the bar across the top (who you are, settings), the screen in the middle, the five tabs fixed along
// the bottom, and the sheet that slides up over them. It knows nothing about rooms or matches: app.js gives it the
// screens to draw and is told when the player moves between them.
import { el, btn, icon, keepPlace } from './dom.js';

/** The tabs along the bottom, in order. Play is the middle one and the one the app opens on. */
export const TABS = [
  { id: 'shop', label: 'Shop', icon: 'shop' },
  { id: 'equipment', label: 'Equipment', icon: 'equipment' },
  { id: 'play', label: 'Play', icon: 'play' },
  { id: 'leaders', label: 'Leaders', icon: 'leaders' },
  { id: 'social', label: 'Social', icon: 'social' },
];
/** Screens that are not on the bar (reached from the top bar). */
export const EXTRA = ['settings'];
export const cleanTab = id => (TABS.some(t => t.id === id) || EXTRA.includes(id) ? id : 'play');

/**
 * parts: { top, view, tabs, sheet } elements. screens: { id: (view, shell) => void } draws a screen into the (emptied) view.
 * profile(): { name, faceStyle } for the chip. onProfile(), onShow(id).
 */
export function createShell(parts, { screens, profile, onProfile, onShow = () => {} }) {
  let current = 'play', /** @type {{title: string, build: Function, onClose?: Function}|null} */ sheet = null, lastFocus = null;
  const tabButtons = new Map();

  // ---- the tabs ----
  parts.tabs.textContent = '';
  for (const t of TABS) {
    const b = btn(`m-tab m-tab-${t.id}`, null, () => shell.show(t.id));
    b.append(icon(t.icon, 'ico m-tab-ico'), el('span', 'm-tab-label', t.id === 'play' ? 'PLAY' : t.label));
    tabButtons.set(t.id, b); parts.tabs.append(b);
  }
  function paintTabs() { for (const [id, b] of tabButtons) { if (id === current) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); } }

  // ---- the top bar ----
  function paintTop() {
    parts.top.textContent = '';
    const p = profile(), chip = btn('m-chip', null, onProfile);
    chip.setAttribute('aria-label', `${p.name || 'Your player'}. Change your name and player`);
    const face = el('span', 'm-face'); Object.assign(face.style, p.faceStyle || {});
    const who = el('span', 'm-who'); who.append(el('b', null, p.name || 'Your name'), el('small', null, p.sub || 'Tap to change'));
    chip.append(face, who, icon('edit', 'ico m-chip-edit'));
    const gear = btn('m-round', null, () => shell.show(current === 'settings' ? 'play' : 'settings')); gear.setAttribute('aria-label', 'Settings'); gear.setAttribute('aria-pressed', String(current === 'settings')); gear.append(icon('settings'));
    parts.top.append(chip, gear);
  }

  // ---- the sheet: one at a time, over everything, closed by its button, a tap outside it or Escape ----
  function paintSheet() {
    const s = sheet; if (!s) return;
    let body = /** @type {HTMLElement} */ (parts.sheet.querySelector('.sheet-body'));
    if (!body) {
      parts.sheet.textContent = '';
      const card = el('section', 'sheet-card'); card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-labelledby', 'sheet-title');
      const head = el('header', 'sheet-head'), h = el('h2', null, s.title); h.id = 'sheet-title';
      const x = btn('m-round sheet-x', null, () => shell.closeSheet()); x.setAttribute('aria-label', 'Close'); x.append(icon('close'));
      head.append(h, x); body = el('div', 'sheet-body'); card.append(head, body); parts.sheet.append(card);
      keepPlace(body, () => s.build(body, shell));
      const f = /** @type {HTMLElement} */ (body.querySelector('[data-autofocus]') || x); f.focus({ preventScroll: true });
      return;
    }
    parts.sheet.querySelector('#sheet-title').textContent = s.title;
    keepPlace(body, () => s.build(body, shell));
  }
  parts.sheet.addEventListener('pointerdown', e => { if (e.target === parts.sheet) shell.closeSheet(); });
  document.addEventListener('keydown', e => {
    if (!sheet || parts.sheet.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); shell.closeSheet(); return; }
    if (e.key !== 'Tab') return;   // keep the keyboard inside the sheet while it is open
    const items = [...parts.sheet.querySelectorAll('button,input,summary,a[href]')].filter(n => !(/** @type {any} */ (n)).disabled && (/** @type {HTMLElement} */ (n)).offsetParent !== null);
    if (!items.length) return;
    const first = /** @type {HTMLElement} */ (items[0]), last = /** @type {HTMLElement} */ (items[items.length - 1]);
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  const shell = {
    get current() { return current; },
    get sheetOpen() { return !!sheet; },
    /** Go to a screen (a tab, or settings). */
    show(id) {
      id = cleanTab(id);
      const moved = id !== current; current = id;
      if (moved) { parts.view.scrollTop = 0; onShow(id); }
      shell.repaint();
      if (moved) parts.view.focus({ preventScroll: true });
    },
    /** Draw the top bar, the screen and (if one is open) the sheet again, keeping the reader's place. */
    repaint() {
      paintTop(); paintTabs();
      parts.view.dataset.screen = current;
      keepPlace(parts.view, () => (screens[current] || screens.play)(parts.view, shell));
      paintSheet();
    },
    /** Open a sheet: build(body, shell) draws it, and is called again by repaint(). */
    openSheet(title, build, onClose) {
      if (!sheet) lastFocus = document.activeElement;
      sheet = { title, build, onClose }; parts.sheet.textContent = ''; parts.sheet.hidden = false; paintSheet();
    },
    closeSheet() {
      if (!sheet) return;
      const s = sheet; sheet = null; parts.sheet.hidden = true; parts.sheet.textContent = '';
      if (s.onClose) s.onClose();
      if (lastFocus instanceof HTMLElement && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
      lastFocus = null;
    },
  };
  return shell;
}
