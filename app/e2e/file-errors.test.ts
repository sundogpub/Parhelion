import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, typeInto, waitForSources } from './harness.ts';

// Simulated File System Access API whose writes and opens fail (permission revoked, blocked).
const FAILING_PICKERS = `
  window.showSaveFilePicker = async () => ({ name: 'notebook.smnb',
    createWritable: async () => { throw new DOMException('denied', 'NotAllowedError'); } });
  window.showOpenFilePicker = async () => { throw new DOMException('blocked', 'SecurityError'); };
`;
let app: { page: Page; close(): Promise<void> } | undefined;
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };

test('a failed Save or Open says so and keeps the work marked unsaved (review #4)', opts, async () => {
  app = await startApp('', FAILING_PICKERS);
  const page = app.page;
  await typeInto(page, 0, 'x:1');
  await waitForSources(page, ['x\\coloneq1']);
  await page.keyboard.press('Meta+KeyS');
  await page.waitForFunction(() => document.getElementById('status')?.textContent === 'Could not save notebook.smnb: denied');
  assert.match(await page.title(), /•/);
  page.once('dialog', (d) => void d.accept()); // discard unsaved changes
  await page.locator('#open').click();
  await page.waitForFunction(() => document.getElementById('status')?.textContent === 'Could not open the file: blocked');
});
