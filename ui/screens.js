// The screens behind the tabs other than Play. Each is a function (view, ctx) that draws into the emptied view.
// ctx (from app.js): { shell, me(): {name, look}, credits: string, version: string, playFriends(), joinWithCode() }.
// Nothing here costs money or changes how a ball rolls: the game is friends-first, and what a purchase unlocks is not decided yet.
import { el, btn, icon } from './dom.js';

/** A screen's heading: the ribbon across the top of every screen. */
export function heading(view, title, sub) {
  const h = el('header', 'm-head'); h.append(el('h1', null, title)); if (sub) h.append(el('p', null, sub)); view.append(h); return h;
}
/** A white card with an optional title. */
export function card(title, cls = '') {
  const c = el('section', `m-card ${cls}`.trim()); if (title) c.append(el('h2', null, title)); return c;
}
function soon(view, title, lines, ctx) {
  heading(view, title);
  const c = card('Coming soon'); for (const l of lines) c.append(el('p', null, l));
  const b = btn('m-btn m-btn-blue', null, () => ctx.shell.show('play')); b.append(icon('play'), el('span', null, 'Back to Play')); c.append(b);
  view.append(c);
}

export const SCREENS = {
  shop: (view, ctx) => soon(view, 'Shop', ['The Clubhouse is on its way: extra courts and colours for your mallet and ball.', 'Friends you invite always play free.'], ctx),
  equipment: (view, ctx) => soon(view, 'Equipment', ['Pick the colours of your mallet and ball here.', 'Every mallet hits the same: a match is won on the lawn.'], ctx),
  leaders: (view, ctx) => soon(view, 'Leaders', ['Your record against your friends will be kept here.'], ctx),
  social: (view, ctx) => {
    heading(view, 'Social', 'Play with friends, each on your own phone.');
    const c = card('Invite friends');
    c.append(el('p', null, 'Start a game and text the link. They tap it, pick a player and they are in.'));
    const a = btn('m-btn m-btn-green', null, ctx.playFriends); a.append(icon('share'), el('span', null, 'Start a game and invite')); c.append(a);
    const j = btn('m-btn m-btn-white', null, ctx.joinWithCode); j.append(icon('join'), el('span', null, 'Join with a code')); c.append(j);
    view.append(c);
  },
  settings: (view, ctx) => {
    heading(view, 'Settings');
    const you = card('You'), p = ctx.me();
    you.append(el('p', null, p.name ? `Playing as ${p.name}.` : 'You have not picked a name yet.'));
    const e = btn('m-btn m-btn-white', null, ctx.editProfile); e.append(icon('edit'), el('span', null, 'Change your name and player')); you.append(e);
    const about = card('About');
    about.append(el('p', null, 'BackYard Bocce & Croquet'), el('p', 'm-muted', ctx.credits), el('p', 'm-muted', `Version ${ctx.version}`));
    view.append(you, about);
  },
};
