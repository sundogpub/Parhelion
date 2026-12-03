import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, loadSources } from './harness.ts';

// A save picker that, like Chrome's, refuses unless the page is handling a recent click or key press.
const PICKER = `
  window.__written = null;
  window.showOpenFilePicker = async () => { throw new DOMException('no', 'AbortError'); };
  window.showSaveFilePicker = async (o) => {
    if (!navigator.userActivation.isActive) throw new DOMException('Must be handling a user gesture to show a file picker.', 'SecurityError');
    return { name: o.suggestedName, getFile: async () => new File([], o.suggestedName),
      createWritable: async () => ({ write: async (t) => { window.__written = t; }, close: async () => {} }) };
  };`;

let app: { page: Page; close(): Promise<void> };
let page: Page;
before(async () => {
  if (skipWithoutChrome) return;
  app = await startApp('', PICKER);
  page = app.page;
});
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };
const ask = () => page.locator('dialog#module-problems');

test('Save as module… asks for the name in the page, so taking time to type it does not lose the save picker', opts, async () => {
  await loadSources(page, ['h\\coloneq2']);
  await page.locator('#save-module').click();
  await ask().locator('input.module-name').waitFor();
  await page.waitForTimeout(6000); // longer than Chrome keeps the toolbar click usable
  await ask().locator('input.module-name').fill('slow-typer');
  await ask().getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForFunction(() => (window as unknown as { __written: string | null }).__written !== null);
  assert.equal(await page.locator('#status').textContent(), 'Saved slow-typer v1 and installed it in this browser.');
  assert.equal(JSON.parse(await page.evaluate(() => (window as unknown as { __written: string }).__written)).name, 'slow-typer');
});

test('a name that is not allowed is explained in the box, which stays open', opts, async () => {
  await page.evaluate(() => (window as unknown as { __load(s: string[]): void }).__load(['h\\coloneq2']));
  await page.locator('#save-module').click();
  await ask().locator('input.module-name').fill('2 bad');
  await ask().locator('input.module-name').press('Enter');
  await ask().locator('.name-problem', { hasText: 'use letters, digits and -, starting with a letter' }).waitFor();
  await ask().locator('input.module-name').fill('good');
  await ask().locator('input.module-name').press('Enter');
  await ask().waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.querySelector('#status')?.textContent === 'Saved good v1 and installed it in this browser.');
});
