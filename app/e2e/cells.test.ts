import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, typeInto, focusCell, clickOutside, sources, loadSources, shown, message, waitForFocusedCell, waitForSources } from './harness.ts';

let app: { page: Page; close(): Promise<void> };
let page: Page;
before(async () => { if (!skipWithoutChrome) { app = await startApp(); page = app.page; } });
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };

test('the page starts with one empty, focused cell', opts, async () => {
  assert.deepEqual(await sources(page), ['']);
  await waitForFocusedCell(page, 0);
});

test('a display cell shows its result when not focused, and its source when focused', opts, async () => {
  await loadSources(page, ['x\\coloneq3', 'x=']);
  assert.equal(await shown(page, 1), 'x=3');
  await focusCell(page, 1);
  assert.equal(await shown(page, 1), null);
  await clickOutside(page);
  assert.equal(await shown(page, 1), 'x=3');
});

test('typing into a cell evaluates the notebook', opts, async () => {
  await loadSources(page, ['', '']);
  await typeInto(page, 0, 'x:3');
  await typeInto(page, 1, 'x=');
  await clickOutside(page);
  assert.equal(await shown(page, 1), 'x=3');
});

test('undo after a result was shown never changes the source (F030)', opts, async () => {
  await loadSources(page, ['']);
  await typeInto(page, 0, '2*3=');
  await clickOutside(page);
  assert.equal(await shown(page, 0), '2\\cdot3=6');
  await focusCell(page, 0);
  const seen: string[] = [];
  for (const key of ['Meta+KeyZ', 'Meta+KeyZ', 'Meta+KeyZ', 'Shift+Meta+KeyZ', 'Shift+Meta+KeyZ', 'Shift+Meta+KeyZ']) {
    await page.keyboard.press(key);
    await page.waitForTimeout(60); // MathLive applies undo/redo asynchronously; read the settled source
    seen.push((await sources(page))[0]);
  }
  assert.ok(seen.every((s) => !s.includes('=6')), seen.join(' | '));
  assert.equal(seen[seen.length - 1], '2\\cdot3=');
  await clickOutside(page);
  assert.deepEqual(await sources(page), ['2\\cdot3=']);
});

test('errors and diagnostics are shown on the cell', opts, async () => {
  await loadSources(page, ['y\\coloneq z+1', '2a']);
  assert.match(await message(page, 0), /z is not defined/);
  assert.equal(await message(page, 1), 'implied multiplication is not allowed (use * between factors); names cannot start with a digit');
});

test('editing an upstream cell updates a downstream result', opts, async () => {
  await loadSources(page, ['x\\coloneq3', 'x=']);
  await focusCell(page, 0);
  await page.keyboard.press('End');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('4');
  await waitForSources(page, ['x\\coloneq4', 'x=']);
  assert.equal(await shown(page, 1), 'x=4');
});

test('a definition shows labels and units upright when not edited, and its source while edited (D009, D031)', opts, async () => {
  await loadSources(page, ['m.air\\coloneq10\\cdot kg']);
  await clickOutside(page);
  assert.equal(await shown(page, 0), 'm_{\\mathrm{air}}\\coloneq10\\cdot\\mathrm{kg}'); // as MathLive holds it
  await focusCell(page, 0);
  assert.equal(await shown(page, 0), null);
  assert.deepEqual(await sources(page), ['m.air\\coloneq10\\cdot kg']);
});
