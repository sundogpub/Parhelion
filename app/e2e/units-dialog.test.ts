import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, loadSources, message, shown, clickOutside } from './harness.ts';

let app: { page: Page; close(): Promise<void> };
let page: Page;
before(async () => { if (!skipWithoutChrome) { app = await startApp('files=download'); page = app.page; } });
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };

interface Changes { edits: Record<string, string>; removed: string[]; cells: { source: string }[] }
const units = () => page.evaluate(() => (window as unknown as { __units(): Changes }).__units());
const dialog = () => page.locator('dialog#units');
const row = (symbol: string) => dialog().locator(`.unit-row[data-symbol="${symbol}"]`);

async function openUnits(): Promise<void> {
  await page.locator('#settings').click();
  await page.locator('#open-units').click();
  await page.waitForSelector('dialog#units[open]');
}
const closeUnits = () => dialog().locator('button.close').click();

// Type into the newest of the notebook's own unit cells (just added with + unit).
async function addOwnUnit(text: string): Promise<void> {
  await dialog().locator('button.add-unit').click();
  await page.waitForFunction(() => document.activeElement?.closest('dialog#units .own') !== null);
  await page.keyboard.type(text);
}

test('Settings › Units… opens the dialog with both parts and the defaults (D031)', opts, async () => {
  await loadSources(page, ['']);
  await openUnits();
  assert.deepEqual(await dialog().locator('h3').allTextContents(), ["This notebook's units", 'Default units']);
  assert.equal(await row('psi').count(), 1);
  await closeUnits();
  assert.equal(await dialog().evaluate((d) => (d as HTMLDialogElement).open), false);
});

test('adding an own unit makes it usable in the notebook and upright in results', opts, async () => {
  await loadSources(page, ['p\\coloneq2\\cdot inH2O', 'p=pascal']);
  assert.match(await message(page, 0), /inH2O is not defined/);
  await openUnits();
  await addOwnUnit('inH2O:249.0889*pascal');
  await page.waitForFunction(() => (window as unknown as { __units(): Changes }).__units().cells.length === 1);
  await closeUnits();
  await clickOutside(page);
  assert.equal(await message(page, 0), '');
  assert.match((await shown(page, 1)) ?? '', /^p=498\.2\\cdot \\mathrm\{pascal\}$/);
  assert.match((await page.title()), /•/);
});

test('editing and resetting a default', opts, async () => {
  await loadSources(page, ['']);
  await openUnits();
  await row('psi').locator('.entry').click(); // a default becomes editable when clicked
  await page.waitForFunction(() => document.activeElement?.closest('.unit-row[data-symbol="psi"]') != null);
  await page.keyboard.press('Meta+KeyA');
  await page.keyboard.type('psi:2*pascal');
  await page.waitForFunction(() => 'psi' in (window as unknown as { __units(): Changes }).__units().edits);
  assert.equal(await row('psi').evaluate((el) => el.classList.contains('changed')), true);
  await row('psi').locator('button.reset').click();
  assert.deepEqual((await units()).edits, {});
  assert.equal(await row('psi').evaluate((el) => el.classList.contains('changed')), false);
  await closeUnits();
});

test('deleting a default, and Reset to defaults', opts, async () => {
  await loadSources(page, ['x\\coloneq3\\cdot ft']);
  await openUnits();
  await row('ft').locator('button.delete').click();
  assert.deepEqual((await units()).removed, ['ft']);
  await closeUnits();
  assert.match(await message(page, 0), /ft is not defined/);
  await openUnits();
  await dialog().locator('button.reset-all').click();
  assert.deepEqual((await units()).removed, []);
  await closeUnits();
  assert.equal(await message(page, 0), '');
});

test('a faulty entry shows its error and cells using it say not defined', opts, async () => {
  await loadSources(page, ['x\\coloneq q']);
  await openUnits();
  await addOwnUnit('q:zzz');
  await page.waitForFunction(() => /zzz is not defined/.test(document.querySelector('dialog#units .own .message')?.textContent ?? ''));
  await closeUnits();
  assert.match(await message(page, 0), /q is not defined/);
});

test('search filters the entries; Esc closes the dialog', opts, async () => {
  await loadSources(page, ['']);
  await openUnits();
  await dialog().locator('#units-search').fill('psi');
  const visible = await dialog().locator('.defaults .unit-row').evaluateAll((rows) => rows.filter((r) => !(r as HTMLElement).hidden).length);
  assert.equal(visible, 1);
  await page.keyboard.press('Escape');
  assert.equal(await dialog().evaluate((d) => (d as HTMLDialogElement).open), false);
});

test('opening a file saved with other default units says so', opts, async () => {
  const text = JSON.stringify({ format: 'semantic-math-notebook', formatVersion: 1, app: '0.1.0', engine: '0.148.0',
    cells: [{ id: 'a', type: 'math', source: 'x' }], units: { version: 99, edits: {}, removed: [], cells: [] } });
  page.once('dialog', (d) => void d.accept()); // "Discard unsaved changes?"
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#open').click();
  await (await chooser).setFiles({ name: 'old.smnb', mimeType: 'application/json', buffer: Buffer.from(text) });
  await page.waitForFunction(() => /default units have changed/.test(document.getElementById('status')?.textContent ?? ''));
  assert.match((await page.locator('#status').textContent()) ?? '', /The app's default units have changed since this notebook was saved\. Results may differ\./);
});
