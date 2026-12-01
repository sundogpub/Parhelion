import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, waitForSources } from './harness.ts';

// Simulated File System Access API that records the options Open passes to the picker.
const RECORDING_PICKER = `
  window.__openOptions = [];
  window.showSaveFilePicker = async () => { throw new DOMException('unused', 'AbortError'); };
  window.showOpenFilePicker = async (o) => {
    window.__openOptions.push(o ?? null);
    const text = JSON.stringify({ format: 'semantic-math-notebook', formatVersion: 1, cells: [{ id: 'a', source: 'x' }] });
    return [{ name: 'test.smnb', getFile: async () => new File([text], 'test.smnb') }];
  };
`;
let app: { page: Page; close(): Promise<void> } | undefined;
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };

// macOS Chrome sometimes greys out .smnb files in a filtered Open dialog (an unregistered file type),
// so Open shows every file; a file that is not a notebook is rejected with a message instead.
test('Open asks the picker for no type filter, so .smnb files are always selectable', opts, async () => {
  app = await startApp('', RECORDING_PICKER);
  const page = app.page;
  await page.locator('#open').click();
  await waitForSources(page, ['x']);
  const recorded = await page.evaluate(() => (window as unknown as { __openOptions: unknown[] }).__openOptions);
  assert.equal(recorded.length, 1);
  assert.equal((recorded[0] as { types?: unknown } | null)?.types, undefined);
});
