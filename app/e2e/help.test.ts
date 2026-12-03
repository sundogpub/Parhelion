// Help (D042): the Help menu, Restore original, and every help page as it opens in the editor.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, TIMEOUT, sources, loadSources } from './harness.ts';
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
