import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, focusCell, clickOutside, loadSources, message, sources, waitForFocusedCell } from './harness.ts';

let app: { page: Page; close(): Promise<void> };
let page: Page;
before(async () => { if (!skipWithoutChrome) { app = await startApp(); page = app.page; } });
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };

const cells = () => page.locator('#cells .cell');
const isSection = (i: number) => cells().nth(i).evaluate((el) => el.classList.contains('section'));
const reminderVisible = (i: number) => cells().nth(i).locator('.reminder').isVisible();

test('Ctrl+Shift+Enter in a math cell adds a section below it, cursor in its title (D029)', opts, async () => {
  await loadSources(page, ['a\\coloneq3']);
  await focusCell(page, 0);
  await page.keyboard.press('Control+Shift+Enter');
  await waitForFocusedCell(page, 1);
  await page.keyboard.type('Part 2');
  assert.deepEqual(await sources(page), ['a\\coloneq3', 'Part 2']);
  assert.equal(await isSection(1), true);
  assert.equal(await reminderVisible(1), true);
});

test('Enter in a title adds a math cell; a name from above is "not defined in this section"', opts, async () => {
  await loadSources(page, ['a\\coloneq3', { section: 'Part 2' }]);
  await focusCell(page, 1);
  await page.keyboard.press('Enter');
  await waitForFocusedCell(page, 2);
  await page.keyboard.type('a=');
  await clickOutside(page);
  assert.equal(await message(page, 2), 'a is not defined in this section');
  assert.equal(await reminderVisible(1), false);
});

test('the toolbar button adds a section after the last focused cell', opts, async () => {
  await loadSources(page, ['x\\coloneq1', 'y\\coloneq2']);
  await focusCell(page, 0);
  await page.locator('#new-section').click();
  await waitForFocusedCell(page, 1);
  assert.equal((await sources(page)).length, 3);
  assert.equal(await isSection(1), true);
});

test('Ctrl+Shift+Enter in a title adds another section below it', opts, async () => {
  await loadSources(page, [{ section: 'A' }]);
  await focusCell(page, 0);
  await page.keyboard.press('Control+Shift+Enter');
  await waitForFocusedCell(page, 1);
  assert.deepEqual([await isSection(0), await isSection(1)], [true, true]);
});

test('Backspace in an empty title removes the break, and merged definitions now collide', opts, async () => {
  await loadSources(page, ['f\\left(x\\right)\\coloneq x', { section: '' }, 'f\\left(x\\right)\\coloneq2\\cdot x']);
  assert.equal(await message(page, 2), '');
  await focusCell(page, 1);
  await page.keyboard.press('Backspace');
  await waitForFocusedCell(page, 0);
  assert.equal((await sources(page)).length, 2);
  assert.equal(await message(page, 1), 'f is already defined as a function above. Edit that definition instead.');
});

test('arrows move between a title and its neighbours', opts, async () => {
  await loadSources(page, ['x\\coloneq1', { section: 'T' }, 'y\\coloneq2']);
  await focusCell(page, 1);
  await page.keyboard.press('ArrowDown');
  await waitForFocusedCell(page, 2);
  await page.keyboard.press('ArrowUp');
  await waitForFocusedCell(page, 1);
  await page.keyboard.press('ArrowUp');
  await waitForFocusedCell(page, 0);
});

test('editing a title marks the notebook unsaved', opts, async () => {
  await loadSources(page, [{ section: 'T' }]);
  assert.doesNotMatch((await page.locator('#file-name').textContent()) ?? '', / •$/);
  await focusCell(page, 0);
  await page.keyboard.type('x');
  assert.match((await page.locator('#file-name').textContent()) ?? '', / •$/);
});

test('a section added while a new math cell is still loading goes below that cell and keeps its title (review #1)', opts, async () => {
  await loadSources(page, ['a\\coloneq1']);
  await focusCell(page, 0);
  await page.keyboard.press('Enter');             // new math cell 1, still mounting
  await page.keyboard.press('Control+Shift+Enter'); // at once: a break below cell 1
  await page.keyboard.type('Part 2');
  await waitForFocusedCell(page, 2);
  assert.deepEqual(await sources(page), ['a\\coloneq1', '', 'Part 2']);
  assert.equal(await isSection(2), true);
  await new Promise((r) => setTimeout(r, 300));  // the math cell's late mount must not take focus back
  await waitForFocusedCell(page, 2);
});

test('after reopening a notebook, New section goes at the end until a cell is clicked', opts, async () => {
  await loadSources(page, ['x\\coloneq1', 'y\\coloneq2', 'z\\coloneq3']);
  await focusCell(page, 0);
  await page.evaluate(() => (window as unknown as { __reopen(): void }).__reopen());
  await page.locator('#new-section').click();
  await waitForFocusedCell(page, 3);
  assert.equal(await isSection(3), true);
});
