import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, typeInto, loadSources, waitForSources } from './harness.ts';

// Browser storage that is full for autosave keys while window.__full is true.
const FULL_STORAGE = `
  const setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (window.__full && String(key).startsWith('smnb.autosave')) throw new DOMException('full', 'QuotaExceededError');
    return setItem.call(this, key, value);
  };`;

let app: { page: Page; close(): Promise<void> };
let page: Page;
before(async () => { if (!skipWithoutChrome) { app = await startApp('', FULL_STORAGE); page = app.page; } });
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };

const MESSAGE = 'This notebook is too large for crash protection. Save it to keep your changes.';
const status = () => page.locator('#status').textContent();
const storedTexts = () => page.evaluate(() => Object.keys(localStorage)
  .filter((k) => k.startsWith('smnb.autosave.') && !k.includes('.tab.')).map((k) => localStorage.getItem(k) ?? ''));

test('a notebook too large for crash protection says so, and the message clears when storage works again (D030)', opts, async () => {
  await loadSources(page, ['']);
  await typeInto(page, 0, 'y:2');          // an autosave entry exists before storage fills up
  await waitForSources(page, ['y\\coloneq2']);
  assert.ok((await storedTexts()).some((t) => t.includes('coloneq2')));
  await page.evaluate(() => { (window as unknown as { __full: boolean }).__full = true; });
  await page.keyboard.type('+1');
  await waitForSources(page, ['y\\coloneq2+1']);
  assert.equal(await status(), MESSAGE);
  assert.deepEqual(await storedTexts(), []); // the stale entry is gone, so it can never be restored
  await page.evaluate(() => { (window as unknown as { __full: boolean }).__full = false; });
  await page.keyboard.type('+1');
  await waitForSources(page, ['y\\coloneq2+1+1']);
  assert.equal(await status(), '');
});

test('in download mode a save does not bring the too-large message back (review #4)', opts, async () => {
  const dl = await startApp('files=download', FULL_STORAGE);
  try {
    const p = dl.page;
    await p.evaluate(() => (window as unknown as { __load(s: string[]): void }).__load(['']));
    await typeInto(p, 0, 'y:2');
    await waitForSources(p, ['y\\coloneq2']);
    await p.evaluate(() => { (window as unknown as { __full: boolean }).__full = true; });
    await p.keyboard.type('+1');
    await waitForSources(p, ['y\\coloneq2+1']);
    assert.equal(await p.locator('#status').textContent(), MESSAGE);
    const download = p.waitForEvent('download');
    await p.keyboard.press('Meta+KeyS');
    await download;
    await p.waitForFunction(() => !document.title.includes('•'));
    assert.equal(await p.locator('#status').textContent(), '');
  } finally { await dl.close(); }
});
