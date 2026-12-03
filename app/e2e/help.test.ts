// Help (D042): the Help menu, Restore original, and every help page as it opens in the editor.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, TIMEOUT, sources, loadSources, typeInto, waitForSources } from './harness.ts';
import { HELP_PAGES } from '../src/help/pages.ts';

let app: { page: Page; close(): Promise<void> };
before(async () => { if (!skipWithoutChrome) app = await startApp(); });
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };
const menuShown = (page: Page, id: string) => page.locator(`#${id}`).evaluate((el) => !(el as HTMLElement).hidden);

test('Help lists every page in order', opts, async () => {
  const { page } = app;
  await page.locator('#help').click();
  const titles = await page.locator('#help-menu button[data-help]').allTextContents();
  assert.deepEqual(titles, HELP_PAGES.map((p) => p.title));
  await page.locator('#help').click();
  assert.equal(await menuShown(page, 'help-menu'), false);
});

test('a Help item opens the page in a new tab, leaving this one alone', opts, async () => {
  const { page } = app;
  await loadSources(page, ['k\\coloneq5']);
  await page.locator('#help').click();
  const [tab] = await Promise.all([page.context().waitForEvent('page'), page.locator('#help-menu button[data-help="tour"]').click()]);
  tab.setDefaultTimeout(TIMEOUT);
  await tab.waitForFunction(() => document.querySelectorAll('#cells .cell.markdown').length > 0);
  assert.match(tab.url(), /\?open=help\/tour\.smnb$/);
  assert.equal(await tab.locator('#file-name').textContent(), 'tour.smnb');
  await tab.close();
  assert.deepEqual(await sources(page), ['k\\coloneq5']);
  assert.equal(await menuShown(page, 'help-menu'), false);
});

test('Help and Settings close each other, and a click elsewhere closes Help', opts, async () => {
  const { page } = app;
  await page.locator('#settings').click();
  await page.locator('#help').click();
  assert.deepEqual([await menuShown(page, 'help-menu'), await menuShown(page, 'settings-menu')], [true, false]);
  await page.locator('#settings').click();
  assert.deepEqual([await menuShown(page, 'help-menu'), await menuShown(page, 'settings-menu')], [false, true]);
  await page.locator('#help').click();
  await page.locator('main').click({ position: { x: 5, y: 5 } });
  assert.equal(await menuShown(page, 'help-menu'), false);
});

// Restore original (D042): any notebook opened by a link can be fetched again.
const LINKED = ['a\\coloneq2', 'a='];
const EDITED = ['a\\coloneq21', 'a='];
async function openTab(query: string): Promise<Page> {
  const tab = await app.page.context().newPage();
  tab.setDefaultTimeout(TIMEOUT);
  await tab.goto(`${app.page.url().split('?')[0]}${query ? `?${query}` : ''}`);
  await tab.waitForFunction(() => document.querySelectorAll('#cells .cell').length > 0); // a help page may have no math cell
  return tab;
}
const restoreShown = (tab: Page) => tab.locator('#restore-original').evaluate((el) => !(el as HTMLElement).hidden);
async function linkedAndEdited(): Promise<Page> {
  const tab = await openTab('open=../e2e/fixtures/linked.smnb');
  await waitForSources(tab, LINKED);
  await typeInto(tab, 0, '1');
  await waitForSources(tab, EDITED);
  return tab;
}
const CONFIRM = 'Discard your changes and restore the original?';

test('Restore original is hidden on a plain start and shown for a link', opts, async () => {
  const plain = await openTab('');
  assert.equal(await restoreShown(plain), false);
  await plain.close();
  const tab = await openTab('open=../e2e/fixtures/linked.smnb');
  await waitForSources(tab, LINKED);
  assert.equal(await restoreShown(tab), true);
  await tab.close();
});

test('after an edit Restore original asks; Cancel keeps the edit, OK restores', opts, async () => {
  const tab = await linkedAndEdited();
  let asked = '';
  tab.once('dialog', (d) => { asked = d.message(); void d.dismiss(); });
  await tab.locator('#restore-original').click();
  await tab.waitForFunction(() => true);
  assert.equal(asked, CONFIRM);
  assert.deepEqual(await sources(tab), EDITED);
  tab.once('dialog', (d) => void d.accept());
  await tab.locator('#restore-original').click();
  await waitForSources(tab, LINKED);
  assert.equal(await restoreShown(tab), true);
  await tab.close();
});

test('after a reload that restored edits, Restore original still asks and restores', opts, async () => {
  const tab = await linkedAndEdited();
  await tab.reload();
  await waitForSources(tab, EDITED);
  assert.equal(await restoreShown(tab), true);
  let asked = '';
  tab.once('dialog', (d) => { asked = d.message(); void d.accept(); });
  await tab.locator('#restore-original').click();
  await waitForSources(tab, LINKED);
  assert.equal(asked, CONFIRM);
  await tab.close();
});

test('Restore original is hidden after New', opts, async () => {
  const tab = await openTab('open=../e2e/fixtures/linked.smnb');
  await waitForSources(tab, LINKED);
  await tab.locator('#new').click();
  await tab.waitForFunction(() => (document.getElementById('restore-original') as HTMLElement).hidden);
  await tab.close();
});

test('a failed restore shows why and keeps the edits', opts, async () => {
  const tab = await linkedAndEdited();
  await tab.route('**/linked.smnb', (r) => r.fulfill({ status: 404, body: 'gone' }));
  tab.once('dialog', (d) => void d.accept());
  await tab.locator('#restore-original').click();
  await tab.waitForSelector('#link-failure[open]');
  assert.deepEqual(await sources(tab), EDITED);
  await tab.close();
});

// Every help page as it opens: the editor keeps each math cell's source exactly (a source MathLive rewrites
// would change under the reader's first keystroke), and nothing fails to open.
for (const p of HELP_PAGES) {
  test(`help page ${p.file} opens, and the editor keeps every source`, opts, async () => {
    const tab = await openTab(`open=help/${p.file}.smnb`);
    await tab.waitForFunction(() => document.getElementById('file-name')?.textContent?.endsWith('.smnb'));
    const fields = await tab.evaluate(() => {
      const nb = (window as unknown as { __notebook(): { cells: { source: string; type?: string }[] } }).__notebook();
      const kept = [...document.querySelectorAll('#cells .cell')].map((c) => (c.querySelector('math-field.edit') as unknown as { value: string } | null)?.value ?? null);
      return nb.cells.map((c, i) => ({ stored: c.source, kept: (c.type ?? 'math') === 'math' ? kept[i] : c.source }));
    });
    assert.deepEqual(fields.filter((f) => f.kept !== f.stored), []);
    assert.equal(await tab.locator('#link-failure[open]').count(), 0);
    await tab.close();
  });
}
