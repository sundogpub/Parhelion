import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, focusCell, clickOutside, loadSources, message, sources, shown, waitForFocusedCell } from './harness.ts';

let app: { page: Page; close(): Promise<void> };
let page: Page;
before(async () => { if (!skipWithoutChrome) { app = await startApp(); page = app.page; } });
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };

const cells = () => page.locator('#cells .cell');
const hasClass = (i: number, c: string) => cells().nth(i).evaluate((el, k) => el.classList.contains(k), c);
const menu = () => page.locator('#cell-type');
const caretToEnd = (i: number) => cells().nth(i).locator('textarea.source').evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(el.value.length, el.value.length));

test('the Cell menu shows the current cell\'s type and is disabled on a section (D030)', opts, async () => {
  await loadSources(page, ['x\\coloneq1', { markdown: 'Hi' }, { section: 'S' }]);
  await focusCell(page, 0);
  assert.equal(await menu().inputValue(), 'math');
  assert.equal(await menu().isEnabled(), true);
  await focusCell(page, 1);
  assert.equal(await menu().inputValue(), 'markdown');
  await focusCell(page, 2);
  assert.equal(await menu().isEnabled(), false);
});

test('switching math → Markdown → math keeps the text and re-evaluates', opts, async () => {
  await loadSources(page, ['a\\coloneq3', 'a=']);
  await focusCell(page, 0);
  await menu().selectOption('markdown');
  await waitForFocusedCell(page, 0);
  assert.equal(await hasClass(0, 'markdown'), true);
  assert.equal(await message(page, 1), 'a is not defined');
  await menu().selectOption('math');
  await waitForFocusedCell(page, 0);
  assert.deepEqual(await sources(page), ['a\\coloneq3', 'a=']);
  assert.match((await shown(page, 1)) ?? '', /^a=3$/);
});

test('a raw cell keeps spacing and lines, and Enter adds a line', opts, async () => {
  await loadSources(page, [{ raw: 'a  b' }]);
  await focusCell(page, 0);
  await caretToEnd(0);
  await page.keyboard.press('Enter');
  await page.keyboard.type('c');
  assert.deepEqual(await sources(page), ['a  b\nc']);
  const font = await cells().nth(0).locator('textarea.source').evaluate((el) => getComputedStyle(el).fontFamily);
  assert.match(font, /mono/i);
});

test('Shift+Enter in a text cell starts a math cell below; Backspace in an empty text cell deletes it', opts, async () => {
  await loadSources(page, [{ raw: '' }]);
  await focusCell(page, 0);
  await page.keyboard.press('Shift+Enter');
  await waitForFocusedCell(page, 1);
  assert.equal(await cells().count(), 2);
  assert.equal(await hasClass(1, 'text'), false);
  await loadSources(page, ['x\\coloneq1', { raw: '' }]);
  await focusCell(page, 1);
  await page.keyboard.press('Backspace');
  await waitForFocusedCell(page, 0);
  assert.equal(await cells().count(), 1);
});

test('a Markdown cell shows formatted text and math when not selected', opts, async () => {
  await loadSources(page, [{ markdown: '# Title\n\nSpeed $v^2$ and <b>x</b>' }, 'y\\coloneq1']);
  await clickOutside(page);
  const rendered = cells().nth(0).locator('.rendered');
  assert.equal(await rendered.locator('h1').textContent(), 'Title');
  assert.equal(await rendered.locator('.math .ML__latex').count(), 1);
  assert.equal(await rendered.locator('b').count(), 0);
  assert.match((await rendered.textContent()) ?? '', /<b>x<\/b>/);
  await focusCell(page, 0);
  const area = cells().nth(0).locator('textarea.source');
  assert.equal(await area.isVisible(), true);
  assert.equal(await area.inputValue(), '# Title\n\nSpeed $v^2$ and <b>x</b>');
});

test('an empty Markdown cell shows its placeholder', opts, async () => {
  await loadSources(page, [{ markdown: '' }, 'x\\coloneq1']);
  await clickOutside(page);
  assert.equal((await cells().nth(0).locator('.rendered').textContent())?.trim(), 'Empty Markdown cell');
});

test('arrows leave a text cell at its first and last lines', opts, async () => {
  await loadSources(page, ['x\\coloneq1', { raw: 'one\ntwo' }, 'y\\coloneq2']);
  await focusCell(page, 1);
  await caretToEnd(1); // caret at the very end
  await page.keyboard.press('ArrowUp');     // to line 1, still in the cell
  await waitForFocusedCell(page, 1);
  await page.keyboard.press('ArrowUp');
  await waitForFocusedCell(page, 0);
  await focusCell(page, 1);
  await caretToEnd(1);
  await page.keyboard.press('ArrowDown');
  await waitForFocusedCell(page, 2);
});

test('a Markdown cell not being edited adds no height to the page, and clicking it does not scroll (F045)', opts, async () => {
  const long = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(8);
  await loadSources(page, [{ markdown: long }, 'x\\coloneq1', { markdown: long }]);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); // after the area's first fit
  const tall = () => page.evaluate(() => {
    const last = document.querySelector('#cells .cell:last-child')!.getBoundingClientRect().bottom + window.scrollY;
    const hidden = [...document.querySelectorAll('.cell.markdown:not(.editing) textarea.source')].map((t) => t.getBoundingClientRect().height);
    return { overhang: document.documentElement.scrollHeight - last, hidden: Math.max(...hidden) };
  });
  const before = await tall();
  assert.ok(before.hidden < 50, `a hidden Markdown source is ${before.hidden}px tall`);
  assert.ok(before.overhang < 400, `the page runs ${before.overhang}px past the last cell`);
  await focusCell(page, 0);
  assert.equal(await page.evaluate(() => window.scrollY), 0);
  await clickOutside(page);
  assert.ok((await tall()).hidden < 50, 'the source keeps its editing height after blur');
});
