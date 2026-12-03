import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, loadSources, shown } from './harness.ts';

let app: { page: Page; close(): Promise<void> };
let page: Page;
before(async () => {
  if (skipWithoutChrome) return;
  app = await startApp('files=download');
  page = app.page;
});
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };
const fixture = (name: string): string => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const dialog = () => page.locator('dialog#modules');
const row = (name: string) => dialog().locator(`.module-row[data-name="${name}"]`);

type Lib = { name: string; version: number }[];
const library = (): Promise<Lib> => page.evaluate(() => (window as unknown as { __library(): Lib }).__library());

async function openModules(): Promise<void> {
  await page.locator('#settings').click();
  await page.locator('#open-modules').click();
  await dialog().waitFor({ state: 'visible' });
}

async function closeModules(): Promise<void> {
  await dialog().locator('button.close').click();
  await dialog().waitFor({ state: 'hidden' });
}

// Answer Save as module…'s name box.
async function nameModule(name: string): Promise<void> {
  const box = page.locator('dialog#module-problems input.module-name');
  await box.fill(name);
  await box.press('Enter');
}

async function chooseFile(button: string, path: string): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await dialog().getByRole('button', { name: button, exact: true }).click();
  await (await chooser).setFiles(path);
}

test('installing a module and adding it from the library makes its names usable', opts, async () => {
  await loadSources(page, ['weight\\left(2\\cdot kg\\right)=newton', 'g=']);
  await openModules();
  await chooseFile('Install from file…', fixture('physics101.smmod'));
  await dialog().locator('.library-row[data-name="physics101"]').waitFor();
  assert.deepEqual(await library(), [{ name: 'physics101', version: 2 }]);
  await chooseFile('Install from file…', fixture('physics101-other.smmod'));
  await assert.doesNotReject(dialog().locator('.modules-message', { hasText: 'A different module named physics101 is already installed.' }).waitFor());
  await dialog().getByRole('button', { name: 'Add from library', exact: true }).click();
  await dialog().locator('.library-choice[data-name="physics101"]').click();
  await row('physics101').waitFor();
  assert.equal(await row('physics101').locator('.module-version').textContent(), 'v2 · installed');
  await closeModules();
  assert.match((await shown(page, 0)) ?? '', /19\.62\\cdot \\mathrm\{newton\}/);
  assert.match((await shown(page, 1)) ?? '', /^g=9\.81/);
});

test('module order decides clashes and shows a note', opts, async () => {
  await openModules();
  await chooseFile('Add from file…', fixture('si-extras.smmod')); // also installs it
  await row('si-extras').waitFor();
  assert.deepEqual((await library()).map((m) => m.name).sort(), ['physics101', 'si-extras']);
  assert.equal(await row('si-extras').locator('.module-notes').textContent(), "g is also defined by physics101; si-extras's g is used");
  assert.match((await shown(page, 1)) ?? '', /^g=9\.8\\cdot/);
  await row('si-extras').locator('button.up').click();
  await page.waitForFunction(() => document.querySelector('dialog#modules .module-row')?.getAttribute('data-name') === 'si-extras');
  assert.match((await shown(page, 1)) ?? '', /^g=9\.81/);
  assert.equal(await row('physics101').locator('.module-notes').textContent(), "g is also defined by si-extras; physics101's g is used");
  await closeModules();
});

test('Use module… on the toolbar opens the Modules dialog', opts, async () => {
  await page.locator('#use-module').click();
  await dialog().waitFor({ state: 'visible' });
  await closeModules();
});

test('the Units dialog marks units from a module', opts, async () => {
  await page.locator('#settings').click();
  await page.locator('#open-units').click();
  const entry = page.locator('dialog#units .unit-row[data-symbol="inH2O"]');
  await entry.waitFor();
  assert.equal(await entry.locator('.from-module').textContent(), 'from si-extras');
  await page.locator('dialog#units button.close').click();
});

test('removing a module from the library keeps the notebook working', opts, async () => {
  await openModules();
  await dialog().locator('.library-row[data-name="physics101"]').getByRole('button', { name: 'Remove from library' }).click();
  await page.waitForFunction(() => document.querySelector('dialog#modules .module-row[data-name="physics101"] .module-version')?.textContent === 'v2 · embedded');
  await row('physics101').locator('button.remove').click();
  await row('physics101').waitFor({ state: 'detached' });
  await closeModules();
  assert.match((await shown(page, 1)) ?? '', /^g=9\.8\\cdot/);
  assert.equal(await shown(page, 0), null); // weight is no longer defined
});

test('Save as module… writes a .smmod, installs it, and raises the version each time', opts, async () => {
  await loadSources(page, ['h\\coloneq2\\cdot g', 'h=', { markdown: 'Twice g' }]);
  let download = page.waitForEvent('download');
  await page.locator('#save-module').click();
  await nameModule('mechanics');
  let d = await download;
  assert.equal(d.suggestedFilename(), 'mechanics.smmod');
  let json = JSON.parse(readFileSync(await d.path(), 'utf8'));
  assert.deepEqual([json.format, json.name, json.version, json.cells.length], ['semantic-math-module', 'mechanics', 1, 2]);
  assert.deepEqual((await library()).find((m) => m.name === 'mechanics'), { name: 'mechanics', version: 1 });
  download = page.waitForEvent('download');
  await page.locator('#save-module').click();
  d = await download;
  json = JSON.parse(readFileSync(await d.path(), 'utf8'));
  assert.equal(json.version, 2);
  assert.deepEqual((await library()).find((m) => m.name === 'mechanics'), { name: 'mechanics', version: 2 });
});

test('Save as module… refuses a notebook with errors or sections, listing what to fix', opts, async () => {
  await loadSources(page, ['x\\coloneq y', { section: 'Part' }]);
  await page.locator('#save-module').click();
  await nameModule('broken');
  const problems = page.locator('dialog#module-problems');
  await problems.waitFor({ state: 'visible' });
  assert.equal(await problems.locator('h2').textContent(), 'This notebook cannot be saved as a module yet:');
  assert.deepEqual(await problems.locator('li').allTextContents(),
    ['Remove the section breaks: a module is one set of names.', 'Cell 1: y is not defined']);
  await problems.locator('button.close').click();
  assert.equal((await library()).some((m) => m.name === 'broken'), false);
});

test('a module file opens as a notebook that keeps its identity', opts, async () => {
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#open').click();
  await (await chooser).setFiles(fixture('physics101.smmod'));
  await page.waitForFunction(() => (window as unknown as { __notebook(): { cells: unknown[] } }).__notebook().cells.length === 3);
  const info = await page.evaluate(() => (window as unknown as { __notebook(): { moduleInfo?: object } }).__notebook().moduleInfo);
  assert.deepEqual(info, { name: 'physics101', id: 'f'.repeat(32), version: 2 });
});
