import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, loadSources, shown, message, focusCell, sources, waitForSources, cellCount } from './harness.ts';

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

test('Ctrl+M inserts a column vector; arrows move between its entries (D038)', opts, async () => {
  await loadSources(page, ['', 'x=']);
  await focusCell(page, 0);
  await page.keyboard.type('x:');
  await page.keyboard.press('Control+KeyM');
  await page.keyboard.type('3');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.type('4');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type('*m');
  await waitForSources(page, ['x\\coloneq\\begin{pmatrix}3\\\\ 4\\end{pmatrix}\\cdot m', 'x=']);
  await page.waitForFunction(() => document.querySelectorAll('#cells .cell .slot.showing-view').length >= 1);
  assert.equal(await shown(page, 1), 'x=\\begin{pmatrix}3\\\\4\\end{pmatrix}\\cdot \\mathrm{m}');
});

test('Alt+Enter adds a row and Alt+Tab a column, without starting a new cell; Enter after the matrix still does', opts, async () => {
  await loadSources(page, ['']);
  await focusCell(page, 0);
  await page.keyboard.type('M:');
  await page.keyboard.press('Control+KeyM');
  await page.keyboard.type('1');
  await page.keyboard.press('Alt+Enter');
  await page.keyboard.type('2');
  await page.waitForTimeout(100);
  assert.equal((await sources(page))[0].match(/\\\\/g)?.length, 2, (await sources(page))[0]); // three rows
  await page.keyboard.press('Alt+Tab');
  await page.waitForTimeout(100);
  assert.match((await sources(page))[0], /&/);
  assert.equal(await cellCount(page), 1);
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('#cells .cell').length === 2);
});

test('det(M) typed as letters is the determinant', opts, async () => {
  await loadSources(page, ['M\\coloneq\\begin{pmatrix}2 & 0\\\\ 0 & 4\\end{pmatrix}', '']);
  await focusCell(page, 1);
  await page.keyboard.type('det(M)=');
  await page.locator('header h1').click();
  await page.waitForFunction(() => document.querySelectorAll('#cells .cell .slot.showing-view').length === 2);
  assert.match((await shown(page, 1)) ?? '', /=8$/);
});

test("the cell menu offers MathLive's matrix items", opts, async () => {
  const ids = await page.evaluate(() => {
    const out: string[] = [];
    const walk = (items: readonly { id?: string; submenu?: readonly unknown[] }[]): void => {
      for (const i of items) { if (i.id) out.push(i.id); if (i.submenu) walk(i.submenu as { id?: string }[]); }
    };
    walk((document.querySelector('#cells math-field.edit') as unknown as { menuItems: { id?: string }[] }).menuItems);
    return out;
  });
  for (const id of ['insert-matrix', 'insert-matrix-2x1', 'add-row-below', 'add-column-after', 'delete-row']) assert.ok(ids.includes(id), id);
});
