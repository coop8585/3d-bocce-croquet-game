// The local development server (scripts/dev-server.mjs) hands out the site's own files and nothing else, and answers
// only a browser on this computer that asked for it by this computer's name.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { connect } from 'node:net';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { devServer } from '../scripts/dev-server.mjs';

// a small site, with the kinds of thing that must never be served lying beside it
const base = mkdtempSync(join(tmpdir(), 'bocce-croquet-dev-')), root = join(base, 'site'), outside = join(base, 'outside');
for (const dir of [root, join(root, 'sub'), join(root, '.git'), join(root, 'sub', '.hidden'), outside]) mkdirSync(dir, { recursive: true });
writeFileSync(join(root, 'index.html'), '<!doctype html><title>home</title>');
writeFileSync(join(root, 'app.js'), 'export const a = 1;');
writeFileSync(join(root, 'sub', 'page.html'), '<!doctype html><title>page</title>');
writeFileSync(join(root, 'sub', 'clip.mp4'), 'a video');
writeFileSync(join(root, 'netlify.toml'), '[build]');
writeFileSync(join(root, '.env'), 'SECRET=1');
writeFileSync(join(root, '.git', 'config'), '[remote]');
writeFileSync(join(root, '.git', 'hooks.js'), 'secret');
writeFileSync(join(root, 'sub', '.hidden', 'x.js'), 'secret');
writeFileSync(join(outside, 'secret.js'), 'secret');
// folder links: one out of the site, one into a hidden folder ('junction' needs no special rights on Windows; elsewhere it is a plain link)
symlinkSync(outside, join(root, 'out'), 'junction');
symlinkSync(join(root, '.git'), join(root, 'pub'), 'junction');

const server = devServer(root);
await new Promise(done => server.listen(0, '127.0.0.1', () => done(null)));
const port = /** @type {import('node:net').AddressInfo} */ (server.address()).port;
after(() => { server.closeAllConnections(); server.close(); rmSync(base, { recursive: true, force: true }); });

/** One request, with the path and the headers exactly as given. */
function ask(path, { method = 'GET', host = `127.0.0.1:${port}`, headers = {}, body = undefined } = {}) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method, agent: false, headers: { Host: host, ...headers } }, res => {
      let text = ''; res.setEncoding('utf8'); res.on('data', c => { text += c; });
      res.on('end', () => resolve({ status: res.statusCode, type: String(res.headers['content-type'] || ''), text }));
    });
    req.on('error', reject); req.end(body);
  });
}

/** One request written out by hand, for what an HTTP library will not send. Returns the status. */
function raw(text) {
  return new Promise((resolve, reject) => {
    let got = ''; const sock = connect(port, '127.0.0.1', () => sock.write(text));
    sock.setEncoding('utf8'); sock.on('data', c => { got += c; }); sock.on('error', reject);
    sock.on('close', () => resolve(Number((/^HTTP\/1\.1 (\d+)/.exec(got) || [])[1])));
  });
}

test('serves the site\'s own files with their types', async () => {
  const home = await ask('/'); assert.equal(home.status, 200); assert.match(home.type, /^text\/html/); assert.match(home.text, /home/);
  const js = await ask('/app.js'); assert.equal(js.status, 200); assert.match(js.type, /^text\/javascript/); assert.equal(js.text, 'export const a = 1;');
  const page = await ask('/sub/page.html?x=1'); assert.equal(page.status, 200); assert.match(page.text, /page/);
  const head = await ask('/app.js', { method: 'HEAD' }); assert.equal(head.status, 200); assert.equal(head.text, '');
  assert.equal((await ask('/nothing.js')).status, 404);
  assert.equal((await ask('/app.js', { method: 'POST', body: 'x' })).status, 405);
  assert.equal((await ask('/app.js', { host: `localhost:${port}` })).status, 200);
});

test('refuses hidden files and folders, however the path is written', async () => {
  for (const path of ['/.env', '/.git/config', '/.git/hooks.js', '/sub/.hidden/x.js', '/%2Eenv', '/%2egit/hooks.js',
    '/%5C.git%5Chooks.js', '/sub%5C.hidden%5Cx.js', '/sub%5C..%5C.git%5Chooks.js', '/sub/%5C.hidden/x.js', '/app.js%00.html', '/%E0%A4%A']) {
    const r = await ask(path);
    assert.equal(r.status, 403, `${path} answered ${r.status}`); assert.doesNotMatch(r.text, /secret|SECRET|remote/);
  }
});

test('refuses anything outside the site folder', async () => {
  for (const path of ['/../outside/secret.js', '/%2e%2e/outside/secret.js', '/..%2Foutside%2Fsecret.js', '/sub/..%2F..%2Foutside/secret.js', '/..%5Coutside%5Csecret.js']) {
    const r = await ask(path);
    assert.notEqual(r.status, 200, `${path} was served`); assert.doesNotMatch(r.text, /secret/);
  }
});

test('refuses a folder link that leads out of the site or into a hidden folder', async () => {
  for (const path of ['/out/secret.js', '/pub/hooks.js']) {
    const r = await ask(path);
    assert.equal(r.status, 403, `${path} answered ${r.status}`); assert.doesNotMatch(r.text, /secret/);
  }
});

test('serves the site\'s video clips (the home screen\'s opening shot and the croquet win)', async () => {
  const clip = await ask('/sub/clip.mp4'); assert.equal(clip.status, 200); assert.match(clip.type, /^video\/mp4/); assert.equal(clip.text, 'a video');
});

test('refuses file kinds the site does not use', async () => {
  const r = await ask('/netlify.toml');
  assert.equal(r.status, 403); assert.doesNotMatch(r.text, /build/);
});

test('refuses a request made under another site\'s name', async () => {
  for (const host of ['evil.example', `evil.example:${port}`, `127.0.0.1.evil.example:${port}`, '127.0.0.1', `localhost:${port + 1}`]) {
    const file = await ask('/app.js', { host }); assert.equal(file.status, 403, `file as ${host}: ${file.status}`); assert.doesNotMatch(file.text, /export/);
    const room = await ask('/api/room?code=ABCDE', { host }); assert.equal(room.status, 403, `room as ${host}: ${room.status}`);
  }
  // no name at all, or an empty one
  assert.equal(await raw('GET /app.js HTTP/1.1\r\nHost:\r\nConnection: close\r\n\r\n'), 403);
  assert.notEqual(await raw('GET /app.js HTTP/1.1\r\nConnection: close\r\n\r\n'), 200);
  assert.equal(await raw(`GET /app.js HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n\r\n`), 200);
});

test('the room function answers this computer\'s own pages only', async () => {
  const json = { 'Content-Type': 'application/json' };
  // reached the room function: it says the body is not JSON
  const own = await ask('/api/room', { method: 'POST', body: 'zz', headers: { ...json, Origin: `http://127.0.0.1:${port}` } });
  assert.equal(own.status, 400); assert.match(own.type, /^application\/json/);
  const bare = await ask('/api/room', { method: 'POST', body: 'zz', headers: json });   // no Origin: a script on this computer, such as a test
  assert.equal(bare.status, 400);
  const local = await ask('/api/room', { method: 'POST', body: 'zz', host: `localhost:${port}`, headers: { ...json, Origin: `http://localhost:${port}` } });
  assert.equal(local.status, 400);
  for (const origin of ['http://evil.example', `http://evil.example:${port}`, `https://127.0.0.1:${port}`, 'null']) {
    const r = await ask('/api/room', { method: 'POST', body: 'zz', headers: { ...json, Origin: origin } });
    assert.equal(r.status, 403, `origin ${origin}: ${r.status}`);
  }
});
