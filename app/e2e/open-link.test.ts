// Opening a notebook from a link, ?open= (D041).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serializeNotebook } from '../src/notebook/file-format.ts';
import { fileURLToPath } from 'node:url';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, TIMEOUT, shown, sources, typeInto, waitForSources } from './harness.ts';

const LINKED = readFileSync(fileURLToPath(new URL('fixtures/linked.smnb', import.meta.url)), 'utf8');
const LINKED_SOURCES = ['a\\coloneq2', 'a='];

let app: { page: Page; close(): Promise<void> };
let base = '';      // the app's page, without a query
let other = '';     // another site (another port is another origin), serving notebooks
let server: Server;
let releaseSlow: () => void = () => {};
before(async () => {
  if (skipWithoutChrome) return;
  server = createServer((req, res) => {
    const send = (status: number, body: string, cors: boolean) => {
      res.writeHead(status, cors ? { 'Access-Control-Allow-Origin': '*' } : {});
      res.end(body);
    };
    if (req.url === '/allowed.smnb') send(200, LINKED, true);
    else if (req.url === '/blocked.smnb') send(200, LINKED, false);
    else if (req.url === '/slow.smnb') releaseSlow = () => send(200, LINKED, true); // held until the test releases it
    else send(404, 'not found', true);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  other = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  app = await startApp();
  base = app.page.url().split('?')[0];
});
after(async () => { await app?.close(); server?.close(); });
const opts = { skip: skipWithoutChrome };

// Each case gets a new tab: a tab keeps its own autosave across navigations, as a reload does.
async function openTab(query: string, init?: string): Promise<Page> {
  const tab = await app.page.context().newPage();
  tab.setDefaultTimeout(TIMEOUT);
  if (init) await tab.addInitScript(init);
  await tab.goto(`${base}?${query}`);
  await tab.waitForFunction(() => document.querySelectorAll('#cells .cell math-field.edit').length > 0);
  return tab;
}
const external = (path: string): string => `open=${encodeURIComponent(other + path)}`;
const sourceLine = async (tab: Page): Promise<string | null> =>
  tab.locator('#source').evaluate((el) => ((el as HTMLElement).hidden ? null : el.textContent));
const failure = async (tab: Page): Promise<string> => {
  await tab.waitForSelector('#link-failure[open]');
  return (await tab.locator('#link-failure h2').textContent()) ?? '';
};
const waitShown = (tab: Page, i: number, latex: string) => tab.waitForFunction(
  ([n, l]) => {
    const el = document.querySelectorAll('#cells .cell')[n as number];
    return el?.querySelector('.slot')?.classList.contains('showing-view')
      && (el.querySelector('math-field.view') as unknown as { value: string }).value === l;
  }, [i, latex]);

test('a path on the Parhelion site opens; Save writes it under its own name', opts, async () => {
  const tab = await openTab('files=download&open=../e2e/fixtures/linked.smnb');
  await waitForSources(tab, LINKED_SOURCES);
  await waitShown(tab, 1, 'a=2');
  assert.equal(await tab.locator('#file-name').textContent(), 'linked.smnb');
  assert.equal(await sourceLine(tab), null);
  const download = tab.waitForEvent('download');
  await tab.keyboard.press('Meta+KeyS');
  assert.equal((await download).suggestedFilename(), 'linked.smnb');
  await tab.close();
});

test('a notebook on another site opens and says where it came from', opts, async () => {
  const tab = await openTab(external('/allowed.smnb'));
  await waitForSources(tab, LINKED_SOURCES);
  assert.equal(await sourceLine(tab), `Opened from ${other.slice('http://'.length)}`);
  assert.equal(await tab.locator('#file-name').textContent(), 'allowed.smnb');
  await tab.close();
});

test('edits survive a reload, with the source line; saving or New removes the line', opts, async () => {
  const tab = await openTab(`files=download&${external('/allowed.smnb')}`);
  await waitForSources(tab, LINKED_SOURCES);
  await typeInto(tab, 0, '1');
  await waitForSources(tab, ['a\\coloneq21', 'a=']);
  await tab.reload();
  await waitForSources(tab, ['a\\coloneq21', 'a=']);
  assert.match(await sourceLine(tab) ?? '', /^Opened from /);
  const download = tab.waitForEvent('download');
  await tab.keyboard.press('Meta+KeyS');
  await download;
  await tab.waitForFunction(() => (document.getElementById('source') as HTMLElement).hidden);
  await tab.close();

  const again = await openTab(external('/allowed.smnb'));
  await waitForSources(again, LINKED_SOURCES);
  assert.notEqual(await sourceLine(again), null);
  await again.locator('#new').click();
  await again.waitForFunction(() => (document.getElementById('source') as HTMLElement).hidden);
  await again.close();
});

test('an unedited link fetches the notebook again on reload', opts, async () => {
  const tab = await openTab('open=../e2e/fixtures/linked.smnb');
  await waitForSources(tab, LINKED_SOURCES);
  await tab.reload();
  await waitForSources(tab, LINKED_SOURCES);
  assert.notEqual(await tab.locator('#status').textContent(), 'Restored unsaved work from your last session.');
  await tab.close();
});

test("a link never takes over a closed tab's unsaved work; a plain start still does", opts, async () => {
  const closed = await openTab('');
  // Earlier tests leave their tabs' notebooks in storage; start from none, so only this tab's work is left.
  await closed.evaluate(() => localStorage.clear());
  await closed.reload();
  await closed.waitForFunction(() => document.querySelectorAll('#cells .cell math-field.edit').length > 0);
  await typeInto(closed, 0, 'z:9');
  await waitForSources(closed, ['z\\coloneq9']);
  await closed.close();
  const linked = await openTab('open=../e2e/fixtures/linked.smnb');
  await waitForSources(linked, LINKED_SOURCES);
  await linked.close();
  const plain = await openTab('');
  await waitForSources(plain, ['z\\coloneq9']);
  await plain.close();
});

test('another site that does not allow reading: the refusal, a download link and Open…', opts, async () => {
  // Download mode: Open uses a file input, whose chooser the test can see (the native picker it cannot).
  const tab = await openTab(`files=download&${external('/blocked.smnb')}`);
  assert.equal(await failure(tab), `${other.slice('http://'.length)} does not allow this notebook to be opened directly from a link.`);
  assert.equal(await tab.locator('#link-failure a[download]').getAttribute('href'), `${other}/blocked.smnb`);
  const chooser = tab.waitForEvent('filechooser');
  await tab.locator('#link-failure button', { hasText: 'Open…' }).click();
  await chooser;
  await tab.close();
});

test('the other failures each say what happened', opts, async () => {
  const cases: [string, string, string?][] = [
    [external('/missing.smnb'), `${other.slice('http://'.length)} has no notebook at this link (error 404).`],
    ['open=../e2e/fixtures/not-a-notebook.smnb', 'The file at this link is not a Parhelion notebook.'],
    ['open=data%3Aapplication%2Fjson%2C%7B%7D', 'This link does not point to a notebook Parhelion can open.'],
    [external('/blocked.smnb'), 'You appear to be offline, so the notebook could not be fetched.',
      "Object.defineProperty(navigator, 'onLine', { get: () => false })"],
  ];
  for (const [query, heading, init] of cases) {
    const tab = await openTab(query, init);
    assert.equal(await failure(tab), heading, query);
    assert.deepEqual(await sources(tab), [''], query);
    await tab.close();
  }
});

test('the cells take no input while the notebook is being fetched', opts, async () => {
  const tab = await openTab(external('/slow.smnb'));
  assert.equal(await tab.locator('#cells').evaluate((el) => (el as HTMLElement).inert), true);
  assert.equal(await tab.locator('#status').textContent(), 'Opening slow.smnb…');
  releaseSlow();
  await waitForSources(tab, LINKED_SOURCES);
  assert.equal(await tab.locator('#cells').evaluate((el) => (el as HTMLElement).inert), false);
  await tab.close();
});

test('a link to a module opens it as a notebook, as Open does', opts, async () => {
  const tab = await openTab('open=../e2e/fixtures/si-extras.smmod');
  await tab.waitForFunction(() => document.getElementById('file-name')?.textContent === 'si-extras.smnb');
  assert.ok((await sources(tab)).length > 0);
  await tab.close();
});

test('the shown result uses the linked definitions', opts, async () => {
  const tab = await openTab('open=../e2e/fixtures/linked.smnb');
  await waitShown(tab, 1, 'a=2');
  assert.equal(await shown(tab, 1), 'a=2');
  await tab.close();
});

// F042: a notebook's math cannot lay anything over the page, or give it ids, classes or data.
test('LaTeX in a linked notebook cannot restyle the page (F042)', opts, async () => {
  const tab = await openTab('open=../e2e/fixtures/styled.smnb');
  await tab.waitForFunction(() => document.querySelectorAll('#cells .cell').length === 4);
  await tab.waitForFunction(() => document.querySelectorAll('#cells math-field.edit').length === 4);
  await tab.locator('header h1').click();
  await tab.waitForTimeout(500);
  const found = await tab.evaluate(() => {
    const hits: string[] = [];
    const walk = (root: Document | ShadowRoot) => {
      for (const el of root.querySelectorAll('*')) {
        const r = el.getBoundingClientRect();
        if (getComputedStyle(el).position === 'fixed' && r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9) hits.push(`covers:${el.tagName}`);
        if (el.id === 'probe-id' || el.classList.contains('probe-class') || el.hasAttribute('data-probe')) hits.push(`marked:${el.tagName}`);
        if (el.shadowRoot) walk(el.shadowRoot);
      }
    };
    walk(document);
    return hits;
  });
  assert.deepEqual(found, []);
  assert.match((await sources(tab))[0], /^\\htmlStyle/); // the source itself is kept
  await tab.close();
});

const coveredOrMarked = (tab: Page): Promise<string[]> => tab.evaluate(() => {
  const hits: string[] = [];
  const walk = (root: Document | ShadowRoot) => {
    for (const el of root.querySelectorAll('*')) {
      const r = el.getBoundingClientRect();
      if (getComputedStyle(el).position === 'fixed' && r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9) hits.push(`covers:${el.tagName}`);
      if (el.id === 'probe-id' || el.classList.contains('probe-class') || el.hasAttribute('data-probe')) hits.push(`marked:${el.tagName}`);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };
  walk(document);
  return hits;
});

test("a notebook's unit table cannot restyle the page in Settings › Units (F042)", opts, async () => {
  const tab = await openTab('open=../e2e/fixtures/styled-units.smnb');
  await waitForSources(tab, ['x']);
  await tab.locator('#settings').click();
  await tab.locator('#open-units').click();
  await tab.waitForSelector('dialog#units[open] .entry');
  await tab.waitForTimeout(300);
  // The dialog itself is a full-window modal backdrop, not content: only count what is inside the entries.
  const hits = (await coveredOrMarked(tab)).filter((h) => h !== 'covers:DIALOG');
  assert.deepEqual(hits, []);
  await tab.close();
});

test('a file opened while the link is still arriving is kept; the link is not applied over it', opts, async () => {
  const own = join(mkdtempSync(join(tmpdir(), 'smnb-link-')), 'mine.smnb');
  writeFileSync(own, serializeNotebook({ cells: [{ id: 'q', source: 'q\\coloneq5' }] }));
  const tab = await openTab(`files=download&${external('/slow.smnb')}`);
  assert.equal(await tab.locator('#status').textContent(), 'Opening slow.smnb…');
  const chooser = tab.waitForEvent('filechooser');
  await tab.locator('#open').click();
  await (await chooser).setFiles(own);
  await waitForSources(tab, ['q\\coloneq5']);
  releaseSlow();
  await tab.waitForTimeout(1500);
  assert.deepEqual(await sources(tab), ['q\\coloneq5']);
  assert.equal(await tab.locator('#cells').evaluate((el) => (el as HTMLElement).inert), false);
  await tab.close();
});

test('a different link in the same tab opens; the work that tab had is kept for the next plain start', opts, async () => {
  const tab = await openTab('');
  await tab.evaluate(() => localStorage.clear());
  await tab.reload();
  await tab.waitForFunction(() => document.querySelectorAll('#cells .cell math-field.edit').length > 0);
  await typeInto(tab, 0, 'k:7');
  await waitForSources(tab, ['k\\coloneq7']);
  await tab.goto(`${base}?open=../e2e/fixtures/linked.smnb`);
  await waitForSources(tab, LINKED_SOURCES);
  await tab.close();
  const plain = await openTab('');
  await waitForSources(plain, ['k\\coloneq7']);
  await plain.close();
});
