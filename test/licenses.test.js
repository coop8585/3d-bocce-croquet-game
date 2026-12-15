// The licences page and the notices file name everything the game ships that someone else made, with the licence text
// where the licence asks for it, and the build puts the page (and the texts) in dist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { STATIC_FILES } from '../scripts/static-files.mjs';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const page = read('licenses.html'), notices = read('THIRD-PARTY-NOTICES.md');
/** Text as a reader sees it: tags gone, entities back, runs of white space as one space. */
const plain = s => s.replace(/<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&copy;/g, '©').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&larr;/g, '←').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const flat = s => s.replace(/\s+/g, ' ').trim();
const vendored = readdirSync(new URL('../lib/vendor/', import.meta.url)).filter(f => f.endsWith('.js'));
const fonts = readdirSync(new URL('../fonts/', import.meta.url)).filter(f => /\.woff2?$|\.[ot]tf$/.test(f));
const runtime = Object.keys(JSON.parse(read('package.json')).dependencies || {});

test('the build copies the licences page into dist, and the licence texts with it', () => {
  assert.ok(STATIC_FILES.includes('licenses.html'));
  for (const f of STATIC_FILES) assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), `${f} is in the build list but not in the repo`);
  const build = read('scripts/build.mjs');
  assert.match(build, /for \(const f of STATIC_FILES\) await cp\(/);
  assert.match(build, /THREE-LICENSE\.txt/);
  assert.match(build, /for \(const d of \[[^\]]*'fonts'/, 'the fonts folder (with OFL.txt in it) is no longer copied whole');
  assert.ok(existsSync(new URL('../fonts/OFL.txt', import.meta.url)));
});
test('every vendored file, font and runtime package is named on the page and in the notices file', () => {
  assert.ok(vendored.length >= 2 && fonts.length >= 1 && runtime.length >= 1);
  for (const name of [...vendored.map(f => `lib/vendor/${f}`), ...fonts.map(f => `fonts/${f}`), ...runtime]) {
    assert.ok(plain(page).includes(name), `licenses.html does not mention ${name}`);
    assert.ok(notices.includes(name), `THIRD-PARTY-NOTICES.md does not mention ${name}`);
  }
});
test('the page carries the full text of the licences that must travel with the game', () => {
  const text = plain(page);
  assert.ok(text.includes(flat(read('lib/vendor/THREE-LICENSE.txt'))), 'the three.js MIT licence is not on the page in full');
  assert.ok(text.includes(flat(read('fonts/OFL.txt'))), 'the SIL Open Font License is not on the page in full');
  assert.match(read('fonts/OFL.txt'), /^Copyright 2020 The Archivo Project Authors/);
});
test('the page stands alone: no scripts, nothing fetched, and a way back to the game', () => {
  assert.doesNotMatch(page, /<script|<link|<img|<iframe|@import|url\(/i);
  const targets = [...page.matchAll(/(?:href|src)="([^"]*)"/g)].map(m => m[1]);
  assert.deepEqual(targets, ['./']);
  assert.match(page, /<a class="back" href="\.\/">[^<]*Back to the game<\/a>/);
});
test('the page credits the game as the project does', () => {
  assert.ok(plain(page).includes('created by Matthew Norris, with contributors Coop Da Scoop and MegaWattMatt'));
});
