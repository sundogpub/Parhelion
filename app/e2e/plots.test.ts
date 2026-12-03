import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, loadSources, focusCell, waitForSources } from './harness.ts';

let app: { page: Page; close(): Promise<void> };
let page: Page;
before(async () => { if (!skipWithoutChrome) { app = await startApp(); page = app.page; } });
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };

test('" switches to text and back (F040)', opts, async () => {
  await loadSources(page, ['']);
  await focusCell(page, 0);
  await page.keyboard.type('a');
  await page.keyboard.press('Shift+Quote'); // a real " (Playwright's type('"') sends no Shift)
  await page.keyboard.type('Time (s)');
  await page.keyboard.press('Shift+Quote');
  await page.keyboard.type('+1');
  await waitForSources(page, ['a\\text{Time (s)}+1']);
  assert.ok(true);
});
