import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveLink, fetchLink, failureMessage, LINK_SIZE_LIMIT, type Link } from '../src/platform/open-link.ts';

const page = new URL('https://parhelion.sdplearning.com/');
const must = (l: Link | null): Link => { assert.ok(l); return l; };

test('a path resolves on the Parhelion site', () => {
  const l = must(resolveLink('help/plotting.smnb', page));
  assert.equal(l.sameSite, true);
  assert.equal(l.url.href, 'https://parhelion.sdplearning.com/help/plotting.smnb');
  assert.equal(l.host, "Parhelion's own site");
  assert.equal(l.fileName, 'plotting.smnb');
});

test('a full URL is another site', () => {
  const l = must(resolveLink('https://coursesite.edu/physics101/hw3.smnb', page));
  assert.equal(l.sameSite, false);
  assert.equal(l.host, 'coursesite.edu');
  assert.equal(l.fileName, 'hw3.smnb');
});

test('the file name is decoded, and falls back to notebook.smnb', () => {
  assert.equal(must(resolveLink('https://coursesite.edu/a%20b.smnb', page)).fileName, 'a b.smnb');
  assert.equal(must(resolveLink('https://coursesite.edu/dir/', page)).fileName, 'notebook.smnb');
  assert.equal(must(resolveLink('https://coursesite.edu/%E0%A4%A.smnb', page)).fileName, '%E0%A4%A.smnb');
});

test("keeps the URL's own fragment out", () => {
  assert.equal(must(resolveLink('https://x.edu/hw.smnb#part2', page)).fileName, 'hw.smnb');
});

test('links that are not https or a path are refused', () => {
  for (const bad of ['http://coursesite.edu/hw.smnb', 'data:application/json,{}', 'javascript:alert(1)', 'blob:https://x/1', 'file:///tmp/a.smnb'])
    assert.equal(resolveLink(bad, page), null, bad);
});

test('http is accepted when the page itself is served over http', () => {
  const dev = new URL('http://127.0.0.1:8000/web/index.html');
  const l = must(resolveLink('http://127.0.0.1:9000/a.smnb', dev));
  assert.equal(l.sameSite, false);
  assert.equal(l.host, '127.0.0.1:9000');
  assert.equal(must(resolveLink('../e2e/fixtures/a.smnb', dev)).url.href, 'http://127.0.0.1:8000/e2e/fixtures/a.smnb');
});

const other = must(resolveLink('https://coursesite.edu/hw3.smnb', page));
const own = must(resolveLink('help/a.smnb', page));
const fake = (respond: () => Response | Promise<Response>, seen: RequestInit[] = []): typeof fetch =>
  (async (_url: unknown, init?: RequestInit) => { seen.push(init ?? {}); return respond(); }) as typeof fetch;
const failing: typeof fetch = (async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch;

test('fetchLink returns the text', async () => {
  assert.deepEqual(await fetchLink(other, fake(() => new Response('{"x":1}')), true), { text: '{"x":1}' });
});

test('fetchLink reports an HTTP error', async () => {
  assert.deepEqual(await fetchLink(other, fake(() => new Response('no', { status: 404 })), true), { kind: 'http', status: 404 });
});

test('fetchLink refuses a file declared too large without reading it', async () => {
  let read = false;
  const body = new ReadableStream({ pull() { read = true; } }, { highWaterMark: 0 }); // pulled only when read
  const r = await fetchLink(other, fake(() => new Response(body, { headers: { 'Content-Length': String(LINK_SIZE_LIMIT + 1) } })), true);
  assert.deepEqual(r, { kind: 'too-large', bytes: 20_000_001 });
  assert.equal(read, false);
});

test('fetchLink refuses a file that turns out too large', async () => {
  const r = await fetchLink(other, fake(() => new Response('x'.repeat(LINK_SIZE_LIMIT + 1))), true);
  assert.deepEqual(r, { kind: 'too-large', bytes: 20_000_001 });
});

test('a failed fetch: offline, unreachable (own site) or blocked (other site)', async () => {
  assert.deepEqual(await fetchLink(other, failing, false), { kind: 'offline' });
  assert.deepEqual(await fetchLink(own, failing, true), { kind: 'unreachable' });
  assert.deepEqual(await fetchLink(other, failing, true), { kind: 'blocked' });
});

test('no cookies are sent to another site', async () => {
  const seen: RequestInit[] = [];
  await fetchLink(other, fake(() => new Response(''), seen), true);
  await fetchLink(own, fake(() => new Response(''), seen), true);
  assert.equal(seen[0].credentials, 'omit');
  assert.equal(seen[1].credentials, 'same-origin');
});

test('the failure messages', () => {
  assert.deepEqual(failureMessage({ kind: 'bad-link' }, null),
    { heading: 'This link does not point to a notebook Parhelion can open.', body: '', download: false });
  assert.deepEqual(failureMessage({ kind: 'blocked' }, other),
    { heading: 'coursesite.edu does not allow this notebook to be opened directly from a link.',
      body: 'This is a setting of that website, not a problem with Parhelion.', download: true });
  assert.deepEqual(failureMessage({ kind: 'http', status: 404 }, other),
    { heading: 'coursesite.edu has no notebook at this link (error 404).',
      body: 'The link may be mistyped or out of date. Ask whoever gave it to you for a new one.', download: false });
  assert.match(failureMessage({ kind: 'http', status: 404 }, own).heading, /^Parhelion's own site has no notebook at this link/);
  assert.deepEqual(failureMessage({ kind: 'not-notebook' }, other),
    { heading: 'The file at this link is not a Parhelion notebook.', body: 'Ask whoever gave you the link to check it.', download: false });
  assert.deepEqual(failureMessage({ kind: 'format', message: 'Newer.' }, other), { heading: 'Newer.', body: '', download: false });
  assert.deepEqual(failureMessage({ kind: 'offline' }, other),
    { heading: 'You appear to be offline, so the notebook could not be fetched.', body: 'Reconnect, then reload this page.', download: false });
  assert.deepEqual(failureMessage({ kind: 'unreachable' }, own),
    { heading: "Parhelion's own site could not be reached.", body: 'Try again later.', download: false });
  assert.deepEqual(failureMessage({ kind: 'too-large', bytes: 23_456_789 }, other),
    { heading: 'This notebook is too large to open from a link (23.5 MB; the limit is 20 MB).', body: '', download: false });
});

test('a fetch that never answers gives up after the time limit, as blocked or unreachable', async () => {
  const hang: typeof fetch = ((_u: unknown, init?: RequestInit) => new Promise<Response>((_r, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
  })) as typeof fetch;
  assert.deepEqual(await fetchLink(other, hang, true, 50), { kind: 'blocked' });
  assert.deepEqual(await fetchLink(own, hang, true, 50), { kind: 'unreachable' });
});
