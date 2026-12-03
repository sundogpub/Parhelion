import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, typeInto, focusCell, clickOutside, sources, loadSources, shown, cellCount,
  waitForFocusedCell, waitForSources } from './harness.ts';

let app: { page: Page; close(): Promise<void> };
let page: Page;
before(async () => { if (!skipWithoutChrome) { app = await startApp(); page = app.page; } });
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };

async function pressInEmptyCell(...keys: string[]): Promise<string> {
  await loadSources(page, ['']);
  await focusCell(page, 0);
  for (const k of keys) await page.keyboard.press(k);
  await page.waitForTimeout(50);
  return (await sources(page))[0];
}

test('inline shortcuts: ":" defines, "*" multiplies, words stay words', opts, async () => {
  await loadSources(page, ['']);
  await typeInto(page, 0, 'x:2*second');
  await waitForSources(page, ['x\\coloneq2\\cdot second']);
});

test('Option+letter gives Greek letters; Shift+Option+E/I give the constants (D013, D018)', opts, async () => {
  assert.equal(await pressInEmptyCell('Alt+KeyR'), '\\rho');
  assert.equal(await pressInEmptyCell('Shift+Alt+KeyD'), '\\Delta');
  assert.equal(await pressInEmptyCell('Shift+Alt+KeyE'), '\\exponentialE');
  assert.equal(await pressInEmptyCell('Shift+Alt+KeyI'), '\\imaginaryI');
});

test('Ctrl+= gives the bold comparison equals (D015, D022)', opts, async () => {
  await loadSources(page, ['x\\coloneq1', '']);
  await typeInto(page, 1, 'x');
  await page.keyboard.press('Control+Equal');
  await page.keyboard.type('1');
  await page.waitForTimeout(50);
  assert.match((await sources(page))[1], /\\mathrel\{\\(bm|mathbf)\{=\}\}/);
  await clickOutside(page);
  assert.match((await shown(page, 1)) ?? '', /\\text\{true\}$/);
});

test('Enter inserts an empty cell directly below and focuses it', opts, async () => {
  await loadSources(page, ['a', 'b', 'c']);
  await focusCell(page, 0);
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await waitForSources(page, ['a', '', 'b', 'c']);
  await waitForFocusedCell(page, 1);
});

test('Backspace deletes an empty cell (never the last one) and only characters otherwise', opts, async () => {
  await loadSources(page, ['a', '', 'b']);
  await focusCell(page, 1);
  await page.keyboard.press('Backspace');
  await waitForSources(page, ['a', 'b']);
  await waitForFocusedCell(page, 0);
  await page.keyboard.press('End');
  await page.keyboard.press('Backspace');
  await waitForSources(page, ['', 'b']);
  assert.equal(await cellCount(page), 2);
  await loadSources(page, ['']);
  await focusCell(page, 0);
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(50);
  assert.equal(await cellCount(page), 1);
});

test('arrow keys at a cell edge move to the neighbouring cell', opts, async () => {
  await loadSources(page, ['a', 'b']);
  await focusCell(page, 0);
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowDown');
  await waitForFocusedCell(page, 1);
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowUp');
  await waitForFocusedCell(page, 0);
});

test('the "+ cell" button appends a focused empty cell', opts, async () => {
  await loadSources(page, ['a']);
  await page.locator('#add-cell').click();
  await waitForSources(page, ['a', '']);
  await waitForFocusedCell(page, 1);
});

// Final review fixes
test('typing straight after Enter goes into the new cell, never the one above (review #1)', opts, async () => {
  await loadSources(page, ['']);
  await typeInto(page, 0, 'x:3');
  await page.keyboard.press('Enter');
  await page.keyboard.type('y'); // no wait for the new field to mount
  await waitForSources(page, ['x\\coloneq3', 'y']);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(150);
  assert.deepEqual((await sources(page)).slice(0, 2), ['x\\coloneq3', 'y']);
});

test('Enter while typing a \\command finishes the command instead of losing it (review #7)', opts, async () => {
  await loadSources(page, ['']);
  await typeInto(page, 0, '\\alpha');
  await page.keyboard.press('Enter');
  await waitForSources(page, ['\\alpha']);
  assert.equal(await cellCount(page), 1);
});

test('a backslash command ends at the first character that is not a letter, as in TeX', opts, async () => {
  await loadSources(page, ['']);
  await typeInto(page, 0, '\\rho(Z):\\rho.0*Z');
  await waitForSources(page, ['\\rho\\left(Z\\right)\\coloneq\\rho.0\\cdot Z']);
  await loadSources(page, ['']);
  await typeInto(page, 0, '\\rho.0:2');
  await waitForSources(page, ['\\rho.0\\coloneq2']);
  await loadSources(page, ['']);
  await typeInto(page, 0, '\\Delta t:3');
  await waitForSources(page, ['\\Delta t\\coloneq3']);
});
