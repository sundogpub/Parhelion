import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, typeInto, clickOutside, loadSources, sources, shown, waitForSources, waitForFocusedCell } from './harness.ts';
import { parseNotebookFile } from '../src/notebook/file-format.ts';

let app: { page: Page; close(): Promise<void> };
let page: Page;
before(async () => { if (!skipWithoutChrome) { app = await startApp('files=download'); page = app.page; } });
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };
const dir = mkdtempSync(join(tmpdir(), 'smnb-e2e-'));
let savedPath = '';

const status = async (): Promise<string> => (await page.locator('#status').textContent()) ?? '';
const counter = () => { let n = 0; return () => `n${++n}`; };

// Click New, accepting the discard prompt if (and only if) one appears during this click.
async function clickNew(): Promise<void> {
  const accept = (d: { accept(): Promise<void> }): void => void d.accept();
  page.on('dialog', accept);
  await page.locator('#new').click();
  await page.waitForTimeout(50);
  page.off('dialog', accept);
}

async function openFile(path: string): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#open').click();
  await (await chooser).setFiles(path);
}

test('Cmd+S saves the notebook as a file and clears the unsaved marker', opts, async () => {
  await loadSources(page, ['']);
  await typeInto(page, 0, 'x:3');
  await page.keyboard.press('Enter');
  await waitForFocusedCell(page, 1); // the new cell's field mounts asynchronously
  await page.keyboard.type('x=');
  await waitForSources(page, ['x\\coloneq3', 'x=']);
  assert.match(await page.title(), /•/);
  const download = page.waitForEvent('download');
  await page.keyboard.press('Meta+KeyS');
  const d = await download;
  assert.equal(d.suggestedFilename(), 'notebook.smnb');
  savedPath = join(dir, 'saved.smnb');
  await d.saveAs(savedPath);
  const parsed = parseNotebookFile(readFileSync(savedPath, 'utf8'), counter());
  assert.deepEqual(parsed.notebook.cells.map((c) => c.source), ['x\\coloneq3', 'x=']);
  await page.waitForFunction(() => !document.title.includes('•'));
  await page.keyboard.type('1');
  await page.waitForFunction(() => document.title.includes('•'));
});

test('Open restores a saved notebook and shows its file name', opts, async () => {
  await clickNew(); // discards the unsaved edit from the previous test
  await waitForSources(page, ['']);
  await openFile(savedPath);
  await waitForSources(page, ['x\\coloneq3', 'x=']);
  await clickOutside(page);
  assert.equal(await shown(page, 1), 'x=3');
  assert.match(await page.title(), /^saved\.smnb — /);
  assert.ok(!(await page.title()).includes('•'));
});

test('a bad file shows a message and leaves the notebook and its name alone', opts, async () => {
  const cases: [string, string][] = [
    ['not json', 'This file is not a notebook (it is not valid JSON).'],
    ['{"a":1}', 'This file is not a semantic math notebook.'],
    [JSON.stringify({ format: 'semantic-math-notebook', formatVersion: 2, cells: [] }),
      'This notebook was saved by a newer version of the app. Update the app to open it.'],
  ];
  for (const [i, [content, msg]] of cases.entries()) {
    const path = join(dir, `bad${i}.smnb`);
    writeFileSync(path, content);
    await openFile(path);
    await page.waitForFunction((m) => document.getElementById('status')?.textContent === m, msg);
    assert.deepEqual(await sources(page), ['x\\coloneq3', 'x=']);
    assert.match(await page.title(), /^saved\.smnb — /);
  }
});

test('New with unsaved changes asks first', opts, async () => {
  await typeInto(page, 0, '1');
  page.once('dialog', (d) => { assert.equal(d.type(), 'confirm'); void d.dismiss(); });
  await page.locator('#new').click();
  await page.waitForTimeout(100);
  assert.equal((await sources(page)).length, 2);
  await clickNew();
  await waitForSources(page, ['']);
  assert.match(await page.title(), /^Untitled — /);
});

test('unsaved work survives a reload; a saved notebook is not restored', opts, async () => {
  await typeInto(page, 0, 'y:5');
  await waitForSources(page, ['y\\coloneq5']);
  await page.reload();
  await waitForSources(page, ['y\\coloneq5']);
  assert.equal(await status(), 'Restored unsaved work from your last session.');
  const download = page.waitForEvent('download');
  await page.keyboard.press('Meta+KeyS');
  await download;
  await page.waitForFunction(() => !document.title.includes('•'));
  // Download mode cannot know the download succeeded, so the notebook is kept, shown as saved (review #5).
  await page.reload();
  await waitForSources(page, ['y\\coloneq5']);
  assert.ok(!(await page.title()).includes('•'));
  assert.equal(await status(), '');
});

test('undoing back to the saved state does not leave stale work to restore (review #2)', opts, async () => {
  await clickNew();
  await typeInto(page, 0, 'x');
  await waitForSources(page, ['x']);
  const download = page.waitForEvent('download');
  await page.keyboard.press('Meta+KeyS');
  await download;
  await page.waitForFunction(() => !document.title.includes('•'));
  await page.keyboard.type('1');
  await waitForSources(page, ['x1']);
  await page.keyboard.press('Backspace');
  await waitForSources(page, ['x']);
  await page.reload();
  await waitForSources(page, ['x']);
  assert.ok(!(await page.title()).includes('•'));
});

test('a second tab does not take or erase the first tab\'s unsaved work (review #3)', opts, async () => {
  await clickNew();
  await typeInto(page, 0, 'a:1');
  await waitForSources(page, ['a\\coloneq1']);
  const other = await page.context().newPage();
  await other.goto(page.url());
  await other.waitForFunction(() => document.querySelectorAll('#cells .cell math-field.edit').length > 0);
  await other.waitForTimeout(300);
  assert.deepEqual(await sources(other), ['']);
  await other.close();
  await page.reload();
  await waitForSources(page, ['a\\coloneq1']);
});
