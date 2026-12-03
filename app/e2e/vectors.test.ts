import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, loadSources, shown, message } from './harness.ts';

let app: { page: Page; close(): Promise<void> };
let page: Page;
before(async () => { if (!skipWithoutChrome) { app = await startApp(); page = app.page; } });
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };
const X = 'x\\coloneq\\begin{pmatrix}3\\\\ 4\\end{pmatrix}';

test('Settings › Indices start at … switches the notebook between 1 and 0 (D038)', opts, async () => {
  await loadSources(page, [X, 'x_1=']);
  await page.waitForFunction(() => document.querySelectorAll('#cells .cell .slot.showing-view').length === 2);
  assert.equal(await shown(page, 1), 'x_1=3');
  await page.locator('#settings').click();
  assert.equal(await page.locator('#index-origin').textContent(), 'Indices start at 1');
  await page.locator('#index-origin').click();
  await page.waitForFunction(() => (window as unknown as { __notebook(): { indexOrigin?: number } }).__notebook().indexOrigin === 0);
  assert.equal(await shown(page, 1), 'x_1=4');
  await page.locator('#settings').click();
  assert.equal(await page.locator('#index-origin').textContent(), 'Indices start at 0');
  await page.locator('#index-origin').click();
  await page.waitForFunction(() => (window as unknown as { __notebook(): { indexOrigin?: number } }).__notebook().indexOrigin === undefined);
  assert.equal(await shown(page, 1), 'x_1=3');
  assert.equal(await message(page, 1), '');
});
