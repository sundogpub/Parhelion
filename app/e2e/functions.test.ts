import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, typeInto, clickOutside, loadSources, shown, message, sources, waitForFocusedCell } from './harness.ts';

let app: { page: Page; close(): Promise<void> };
let page: Page;
before(async () => { if (!skipWithoutChrome) { app = await startApp(); page = app.page; } });
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };

test('typing a function definition and a call shows the value (D024)', opts, async () => {
  await loadSources(page, ['']);
  await typeInto(page, 0, 'f(x):x^2');
  await page.keyboard.press('Enter');
  await waitForFocusedCell(page, 1);
  await page.keyboard.type('f(2)=');
  await clickOutside(page);
  assert.match((await shown(page, 1)) ?? '', /=4$/, JSON.stringify(await sources(page)));
  assert.equal(await message(page, 0), '');
});
