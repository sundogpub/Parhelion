import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, loadSources, focusCell, shown } from './harness.ts';

let app: { page: Page; close(): Promise<void> };
let page: Page;
before(async () => { if (!skipWithoutChrome) { app = await startApp(); page = app.page; } });
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };

interface Item { id?: string; type?: string; submenu?: Item[] }
const ids = (items: Item[]): string[] => items.filter((i) => i.type !== 'divider' && i.type !== 'heading').map((i) => i.id ?? '?');

test('the edit field menu offers only supported constructs (D023)', opts, async () => {
  await loadSources(page, ['x']);
  await focusCell(page, 0);
  const menu = await page.locator('#cells .cell').nth(0).locator('math-field.edit').evaluate(
    (mf) => JSON.parse(JSON.stringify((mf as unknown as { menuItems: unknown[] }).menuItems)) as Item[]);
  // The row and column items are listed always; MathLive shows them only inside a matrix (D038).
  assert.deepEqual(ids(menu), ['add-row-above', 'add-row-below', 'add-column-before', 'add-column-after', 'delete-row', 'delete-column',
    'insert-matrix', 'insert', 'cut', 'copy', 'paste', 'select-all']);
  assert.deepEqual(ids(menu.find((i) => i.id === 'insert')?.submenu ?? []), ['insert-abs', 'insert-nth-root']);
});

test('the read-only result view has no menu', opts, async () => {
  await loadSources(page, ['x\\coloneq1', 'x=']);
  await page.waitForTimeout(100);
  const n = await page.locator('#cells .cell').nth(1).locator('math-field.view').evaluate((mf) => (mf as unknown as { menuItems: unknown[] }).menuItems.length);
  assert.equal(n, 0);
});

test('the virtual keyboard has the notebook layout, letters and Greek letters (D044)', opts, async () => {
  const layouts = await page.evaluate(() => (window as unknown as { mathVirtualKeyboard: { layouts: unknown[] } }).mathVirtualKeyboard.layouts
    .map((l) => (typeof l === 'string' ? l : (l as { label?: string }).label)));
  assert.deepEqual(layouts, ['123', 'alphabetic', 'greek']);
});

test('absolute value (offered in the menu) works end to end', opts, async () => {
  await loadSources(page, ['x\\coloneq-3', '\\left|x\\right|=']);
  assert.equal(await shown(page, 1), '\\left|x\\right|=3');
});
