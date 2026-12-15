// The menu's icons, drawn here as small SVGs so they look the same on every phone (no emoji, no icon font, no requests).
// Each is 24 x 24 and takes its colours from CSS: --i1 the main fill, --i2 the second colour, currentColor the line.
const svg = body => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false">${body}</svg>`;

export const ICONS = {
  // a market stall: striped awning over a counter
  shop: svg('<path d="M4 10v9h16v-9" fill="var(--i2,#fff)"/><path d="M3 5h18l1 4a2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0z" fill="var(--i1,#e5483a)"/><path d="M10 19v-5h4v5"/>'),
  // two crossed mallets
  equipment: svg('<path d="M6 19 16.5 8.5M18 19 7.5 8.5"/><rect x="14.2" y="3.2" width="6.6" height="3.6" rx="1" transform="rotate(45 17.5 5)" fill="var(--i1,#c98a3c)"/><rect x="3.2" y="3.2" width="6.6" height="3.6" rx="1" transform="rotate(-45 6.5 5)" fill="var(--i1,#c98a3c)"/>'),
  // a wicket with a ball in front of it
  play: svg('<path d="M6 20V9a6 6 0 0 1 12 0v11" stroke-width="2.2"/><circle cx="14" cy="17" r="4" fill="var(--i1,#ffc533)"/>'),
  // a trophy
  leaders: svg('<path d="M8 4h8v5a4 4 0 0 1-8 0z" fill="var(--i1,#ffc533)"/><path d="M8 5H5a3 3 0 0 0 3 4M16 5h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4"/>'),
  // three people
  social: svg('<circle cx="12" cy="8" r="3.2" fill="var(--i1,#3d8bea)"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0z" fill="var(--i1,#3d8bea)"/><circle cx="5" cy="10" r="2.2"/><circle cx="19" cy="10" r="2.2"/><path d="M1.8 18.5a4 4 0 0 1 3.4-3.9M22.2 18.5a4 4 0 0 0-3.4-3.9"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  back: svg('<path d="M14 6l-6 6 6 6"/>'),
  // the four tiles on the Play screen
  croquet: svg('<path d="M5 20V10a5 5 0 0 1 10 0v10" stroke-width="2.2"/><path d="M19 4v16"/><path d="M17.6 7h2.8M17.6 10h2.8" stroke="var(--i1,#e5483a)" stroke-width="2.4"/>'),
  bocce: svg('<circle cx="9" cy="13" r="5.5" fill="var(--i1,#e5483a)"/><path d="M5.2 10.5c2.6 1.4 5 1.4 7.6 0M5.2 15.5c2.6-1.4 5-1.4 7.6 0"/><circle cx="18.5" cy="17.5" r="2.5" fill="var(--i2,#ffc533)"/>'),
  bot: svg('<rect x="5" y="8" width="14" height="11" rx="3" fill="var(--i2,#fff)"/><path d="M12 8V4.5"/><circle cx="12" cy="3.6" r="1.1" fill="var(--i1,#3d8bea)"/><circle cx="9.3" cy="13" r="1.3" fill="currentColor"/><circle cx="14.7" cy="13" r="1.3" fill="currentColor"/><path d="M9.5 16.3h5M3 12.5v3M21 12.5v3"/>'),
  join: svg('<rect x="3" y="7" width="18" height="10" rx="2" fill="var(--i2,#fff)"/><path d="M7 10.5v3M10.3 10.5v3M13.6 10.5v3M17 10.5v3" stroke-width="2.2"/>'),
  share: svg('<path d="M12 15V4M8 7.5 12 3.5l4 4M5 12v7h14v-7"/>'),
  phone: svg('<rect x="7" y="2.8" width="10" height="18.4" rx="2.2"/><path d="M11 18h2"/>'),
  check: svg('<path d="m5 12.5 4.5 4.5L19 7.5" stroke-width="2.4"/>'),
  lock: svg('<rect x="5.5" y="10.5" width="13" height="9.5" rx="2" fill="var(--i2,#fff)"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.2" stroke-width="2.2"/>'),
  // the screens behind the tabs (ui/equipment.js, shop.js, leaders.js, social.js, settings.js)
  mallet: svg('<path d="M12 21V9"/><rect x="4.5" y="3.5" width="15" height="5.5" rx="1.6" fill="var(--i1,#c98a3c)"/><path d="M8 3.8v5M16 3.8v5" stroke="var(--i2,#fff)" stroke-width="2"/>'),
  clubhouse: svg('<path d="M4 20v-9l8-6 8 6v9z" fill="var(--i2,#fff)"/><path d="M2.5 11.5 12 4.5l9.5 7"/><path d="M10 20v-5h4v5" fill="var(--i1,#3d8bea)"/><path d="M12 4.5V2.2h3.2l-1 1.1 1 1.2H12" fill="var(--i1,#e5483a)"/>'),
  vibrate: svg('<rect x="8" y="3.5" width="8" height="17" rx="2" fill="var(--i2,#fff)"/><path d="M4.5 8.5v7M2 10.5v3M19.5 8.5v7M22 10.5v3"/>'),
  motion: svg('<circle cx="15.5" cy="12" r="5" fill="var(--i1,#ffc533)"/><path d="M2.5 8.5h6M2 12h5M2.5 15.5h6"/>'),
  book: svg('<path d="M4 5.5c2.8-1.2 5.4-1.2 8 .4v13.6c-2.6-1.6-5.2-1.6-8-.4z" fill="var(--i2,#fff)"/><path d="M20 5.5c-2.8-1.2-5.4-1.2-8 .4v13.6c2.6-1.6 5.2-1.6 8-.4z" fill="var(--i2,#fff)"/>'),
  trash: svg('<path d="M6.5 7.5 7.4 20h9.2l.9-12.5" fill="var(--i2,#fff)"/><path d="M4 7.5h16M9.5 7.5V4.5h5v3M10 11v5.5M14 11v5.5"/>'),
  open: svg('<path d="M9 6l6 6-6 6"/>'),
};
