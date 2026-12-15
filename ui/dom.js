// Small DOM helpers shared by the shell (app.js) and the menu screens (ui/*.js).
import { ICONS } from './icons.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
export const btn = (cls, text, onClick) => { const b = /** @type {HTMLButtonElement} */ (el('button', cls, text)); b.type = 'button'; b.onclick = onClick; return b; };
/** What this phone remembers, as JSON in localStorage. A phone in private mode remembers nothing and nothing breaks. */
export const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  remove(k) { try { localStorage.removeItem(k); } catch { /* private mode */ } },
};
/** One of the drawn icons (ui/icons.js) as a decorative element. */
export function icon(name, cls = 'ico') {
  const s = el('span', cls); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICONS[name] || ''; return s;
}
export const radio = (b, on) => { b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(on)); return b; };
let calm = false;
/** The Reduce motion setting: on, motion is reduced whatever the phone says (html.calm is the same thing for the stylesheets). */
export function setCalm(on) { calm = !!on; document.documentElement.classList.toggle('calm', calm); }
/** Reduced motion: the phone asks for it, or the player did in Settings. */
export const reduceMotion = () => calm || !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
/** Rebuild a container and keep the reader's place in it and the keyboard focus (the menus are redrawn on every choice). */
export function keepPlace(box, render) {
  const y = box.scrollTop, items = 'button,input,summary,a[href]', at = [...box.querySelectorAll(items)].indexOf(/** @type {Element} */ (document.activeElement));
  box.textContent = ''; render();
  box.scrollTop = y;
  if (at >= 0) { const f = /** @type {HTMLElement} */ (box.querySelectorAll(items)[at]); if (f) f.focus({ preventScroll: true }); }
}
