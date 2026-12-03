import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, shown } from './harness.ts';
import { serializeNotebook } from '../src/notebook/file-format.ts';
import { NO_CHANGES } from '../src/eval/unit-table.ts';
import type { ModuleFile } from '../src/notebook/model.ts';

let app: { page: Page; close(): Promise<void> };
let page: Page;
before(async () => {
  if (skipWithoutChrome) return;
  app = await startApp('files=download');
  page = app.page;
  page.on('dialog', (d) => void d.accept()); // discard unsaved changes when opening the next notebook
});
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };
const dir = mkdtempSync(join(tmpdir(), 'smnb-e2e-'));

const status = async (): Promise<string> => (await page.locator('#status').textContent()) ?? '';
// The copy embedded in the notebook: version 1 of the fixture's module, with g = 1.
const V1: ModuleFile = { name: 'physics101', id: 'f'.repeat(32), version: 1, date: '2026-12-01', requires: [], units: NO_CHANGES,
  cells: [{ id: 'm1', source: 'g\\coloneq1' }] };

async function openNotebook(url: string): Promise<void> {
  const path = join(dir, `${url.replace(/\W/g, '')}.smnb`);
  writeFileSync(path, serializeNotebook({ cells: [{ id: 'a', source: 'g=' }], modules: [{ url, embedded: V1 }] }));
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#open').click();
  await (await chooser).setFiles(path);
}

test("a module's URL brings a newer version: it is used, the notebook says so and is unsaved", opts, async () => {
  await openNotebook('/e2e/fixtures/physics101.smmod');
  await page.waitForFunction(() => document.getElementById('status')?.textContent?.includes('v2 is now used'));
  assert.equal(await status(), 'This notebook used physics101 v1; v2 is now used. Results may differ.');
  assert.match((await shown(page, 0)) ?? '', /^g=9\.81/);
  assert.match((await page.locator('#file-name').textContent()) ?? '', /•$/);
  const used = await page.evaluate(() => (window as unknown as { __notebook(): { modules: { embedded: { version: number } }[] } }).__notebook().modules[0].embedded.version);
  assert.equal(used, 2);
});

test('a URL that cannot be loaded: the embedded copy is used, and the notebook says so', opts, async () => {
  await openNotebook('/e2e/fixtures/missing.smmod');
  await page.waitForFunction(() => document.getElementById('status')?.textContent?.includes('could not be loaded'));
  assert.equal(await status(), 'physics101 could not be loaded from its URL; the copy saved in this notebook (v1) is used.');
  assert.equal(await shown(page, 0), 'g=1');
  assert.doesNotMatch((await page.locator('#file-name').textContent()) ?? '', /•$/);
});

test('a URL serving another module with the same name is not used', opts, async () => {
  await openNotebook('/e2e/fixtures/physics101-other.smmod');
  await page.waitForFunction(() => document.getElementById('status')?.textContent?.includes('could not be loaded'));
  assert.equal(await shown(page, 0), 'g=1');
});
