// End-to-end harness: serve app/ with esbuild (bundling src/main.ts in memory) and drive Google Chrome.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import * as esbuild from 'esbuild';
import { chromium, type Page } from 'playwright-core';

const APP_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// E2E_TIMEOUT (ms, default 10 000): raise it on a slow machine, where loading the app can take most of 10 s.
export const TIMEOUT = Number(process.env.E2E_TIMEOUT ?? 10_000);
export const CHROME_PATH = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
// Pass as a test option: tests are skipped (not failed) when Chrome is not installed.
export const skipWithoutChrome: string | false = existsSync(CHROME_PATH) ? false : `Google Chrome not found at ${CHROME_PATH} (set CHROME_PATH)`;

// init: a script run in the page before the app loads (for example, to simulate file-picker failures).
export async function startApp(query = '', init?: string): Promise<{ page: Page; close(): Promise<void> }> {
  const ctx = await esbuild.context({
    entryPoints: [resolve(APP_DIR, 'src/main.ts')], bundle: true, format: 'esm',
    outfile: resolve(APP_DIR, 'web/dist/app.js'), logLevel: 'silent',
  });
  const { port } = await ctx.serve({ servedir: APP_DIR, host: '127.0.0.1' });
  const browser = await chromium.launch({ executablePath: CHROME_PATH });
  const close = async (): Promise<void> => { await browser.close(); await ctx.dispose(); };
  try {
    const page = await (await browser.newContext()).newPage(); // a context, so tests can open a second tab
    page.setDefaultTimeout(TIMEOUT);
    if (init) await page.addInitScript(init);
    await page.goto(`http://127.0.0.1:${port}/web/index.html${query ? `?${query}` : ''}`);
    await page.waitForFunction(() => document.querySelectorAll('#cells .cell math-field.edit').length > 0);
    return { page, close };
  } catch (e) {
    await close(); // never leave a browser or server running when setup fails
    throw e;
  }
}

const cell = (page: Page, i: number) => page.locator('#cells .cell').nth(i);

// MathLive moves focus asynchronously, so helpers wait for focus to settle before returning.
const waitForFocus = (page: Page, i: number) => page.waitForFunction(
  (n) => [...document.querySelectorAll('#cells .cell')].findIndex((c) => c.contains(document.activeElement)) === n, i);

// Click into cell i (its result view if showing, else its field; a section's title) and wait until it has focus.
export async function focusCell(page: Page, i: number): Promise<void> {
  const c = cell(page, i);
  const kind = await c.evaluate((el) => (el.classList.contains('section') ? 'section' : el.classList.contains('raw') ? 'raw'
    : el.classList.contains('markdown') ? (el.classList.contains('editing') ? 'raw' : 'markdown') : 'math'));
  const target = { section: 'input.title', raw: 'textarea.source', markdown: '.rendered', math: '.slot' }[kind];
  await c.locator(target).click();
  await waitForFocus(page, i);
}

export async function typeInto(page: Page, i: number, keys: string): Promise<void> {
  await focusCell(page, i);
  await page.keyboard.type(keys);
}

// Move focus away from every cell.
export async function clickOutside(page: Page): Promise<void> {
  await page.locator('header h1').click();
  await waitForFocus(page, -1);
}

export async function waitForFocusedCell(page: Page, i: number): Promise<void> {
  await waitForFocus(page, i);
}

export async function sources(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { __notebook(): { cells: { source: string }[] } }).__notebook().cells.map((c) => c.source));
}

// A string is a math cell's source; { section } is a section break with that title (D029);
// { raw } and { markdown, attachments? } are text cells (D030).
export type LoadCell = string | { section: string } | { raw: string } | { markdown: string; attachments?: Record<string, string> };
export async function loadSources(page: Page, list: LoadCell[]): Promise<void> {
  await page.evaluate((l) => (window as unknown as { __load(s: LoadCell[]): void }).__load(l), list);
}

// The result view's LaTeX if the view is standing in for the field, else null.
export async function shown(page: Page, i: number): Promise<string | null> {
  return cell(page, i).evaluate((el) => (el.querySelector('.slot')?.classList.contains('showing-view')
    ? (el.querySelector('math-field.view') as unknown as { value: string }).value : null));
}

export async function message(page: Page, i: number): Promise<string> {
  return (await cell(page, i).locator('.message').textContent()) ?? '';
}

export async function cellCount(page: Page): Promise<number> {
  return page.locator('#cells .cell').count();
}

// Index of the cell whose edit field has focus, or -1.
export async function focusedCell(page: Page): Promise<number> {
  return page.evaluate(() => [...document.querySelectorAll('#cells .cell')].findIndex((c) => c.contains(document.activeElement)));
}

// Wait until the model's sources equal the expected list (MathLive applies keystrokes asynchronously).
export async function waitForSources(page: Page, expected: string[]): Promise<void> {
  await page.waitForFunction(
    (e) => JSON.stringify((window as unknown as { __notebook(): { cells: { source: string }[] } }).__notebook().cells.map((c) => c.source)) === JSON.stringify(e),
    expected);
}
