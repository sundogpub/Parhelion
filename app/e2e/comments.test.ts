import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, typeInto, focusCell, clickOutside, loadSources, shown, message, waitForSources } from './harness.ts';

let app: { page: Page; close(): Promise<void> };
let page: Page;
before(async () => { if (!skipWithoutChrome) { app = await startApp(); page = app.page; } });
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };
const comment = (i: number) => page.locator('#cells .cell').nth(i).locator('.comment');

test('# starts a comment in text mode; it is shown beside the math (D037)', opts, async () => {
  await loadSources(page, ['']);
  await typeInto(page, 0, 'x:2# initial value, in m');
  await waitForSources(page, ['x\\coloneq2\\#\\text{ initial value, in m}']);
  await clickOutside(page);
  assert.equal(await shown(page, 0), 'x\\coloneq2');
  await comment(0).waitFor({ state: 'visible' });
  assert.equal(await comment(0).textContent(), 'initial value, in m');
});

test('typing at the end of a comment continues it', opts, async () => {
  await focusCell(page, 0);
  await page.keyboard.press('End');
  await page.keyboard.type(' squared');
  await waitForSources(page, ['x\\coloneq2\\#\\text{ initial value, in m squared}']);
});

test('# typed inside the math starts the comment at the end of the cell', opts, async () => {
  await loadSources(page, ['']);
  await typeInto(page, 0, 'x:2+3');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.type('# five');
  await waitForSources(page, ['x\\coloneq2+3\\#\\text{ five}']);
});

test('# typed in the math of a cell that has a comment moves into that comment', opts, async () => {
  await loadSources(page, ['x\\coloneq2\\#\\text{ note}']);
  await focusCell(page, 0);
  await page.keyboard.press('Home');
  await page.keyboard.type('# more');
  await waitForSources(page, ['x\\coloneq2\\#\\text{ note more}']);
});

test('a cell with only a comment shows it, with no message', opts, async () => {
  await loadSources(page, ['\\#\\text{ Part 1: the gas law}', 'y=']);
  await comment(0).waitFor({ state: 'visible' });
  assert.equal(await comment(0).textContent(), 'Part 1: the gas law');
  assert.equal(await message(page, 0), '');
});
