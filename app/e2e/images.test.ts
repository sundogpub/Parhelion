import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, focusCell, clickOutside, loadSources, sources } from './harness.ts';

let app: { page: Page; close(): Promise<void> };
let page: Page;
before(async () => { if (!skipWithoutChrome) { app = await startApp('files=download'); page = app.page; } });
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const cells = () => page.locator('#cells .cell');

// Paste or drop a file onto cell i's text area: a w×h PNG drawn on a canvas, or a small text file.
async function sendFile(i: number, kind: 'paste' | 'drop', name: string, type: string, w = 0, h = 0): Promise<void> {
  await page.evaluate(async ({ i, kind, name, type, w, h }) => {
    let file: File;
    if (type === 'image/png') {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      (c.getContext('2d') as CanvasRenderingContext2D).fillRect(0, 0, w, h);
      const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b as Blob), 'image/png'));
      file = new File([blob], name, { type });
    } else file = new File(['hello'], name, { type });
    const dt = new DataTransfer();
    dt.items.add(file);
    const area = document.querySelectorAll('#cells .cell')[i].querySelector('textarea.source') as HTMLTextAreaElement;
    area.dispatchEvent(kind === 'paste'
      ? new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })
      : new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, { i, kind, name, type, w, h });
}

const attachments = (i: number) => page.evaluate((n) =>
  (window as unknown as { __notebook(): { cells: { attachments?: Record<string, string> }[] } }).__notebook().cells[n].attachments ?? {}, i);
const imageSize = (url: string) => page.evaluate((u) => new Promise<[number, number]>((resolve) => {
  const img = new Image(); img.onload = () => resolve([img.naturalWidth, img.naturalHeight]); img.src = u;
}), url);
const waitForSource = (i: number, re: RegExp) => page.waitForFunction(({ n, src }) =>
  new RegExp(src).test((window as unknown as { __notebook(): { cells: { source: string }[] } }).__notebook().cells[n].source), { n: i, src: re.source });

test('pasting a large PNG into a Markdown cell embeds it scaled to 800 pixels (D030)', opts, async () => {
  await loadSources(page, [{ markdown: 'Fig: ' }]);
  await focusCell(page, 0);
  await cells().nth(0).locator('textarea.source').evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(el.value.length, el.value.length));
  await sendFile(0, 'paste', 'diagram.png', 'image/png', 2000, 1000);
  await waitForSource(0, /attachment:diagram\.png/);
  assert.deepEqual(await sources(page), ['Fig: ![diagram.png](attachment:diagram.png)']);
  const data = (await attachments(0))['diagram.png'];
  assert.deepEqual(await imageSize(data), [800, 400]);
  await clickOutside(page);
  assert.equal(await cells().nth(0).locator('.rendered img').getAttribute('src'), data);
});

test('a second image with the same name gets a suffix, and dropping works', opts, async () => {
  await loadSources(page, [{ markdown: '![diagram.png](attachment:diagram.png)', attachments: { 'diagram.png': PNG } }]);
  await focusCell(page, 0);
  await cells().nth(0).locator('textarea.source').evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(el.value.length, el.value.length));
  await sendFile(0, 'drop', 'diagram.png', 'image/png', 100, 100);
  await waitForSource(0, /diagram-2/);
  assert.match((await sources(page))[0], /!\[diagram-2\.png\]\(attachment:diagram-2\.png\)$/);
  assert.deepEqual(await imageSize((await attachments(0))['diagram-2.png']), [100, 100]);
});

test('a non-image file is refused with a message', opts, async () => {
  await loadSources(page, [{ markdown: 'x' }]);
  await focusCell(page, 0);
  await sendFile(0, 'paste', 'notes.txt', 'text/plain');
  await page.waitForFunction(() => document.getElementById('status')?.textContent !== '');
  assert.equal(await page.locator('#status').textContent(), 'Only PNG, JPEG, GIF and SVG images can be added.');
  assert.deepEqual(await sources(page), ['x']);
});

test('Insert image… is enabled only for Markdown cells', opts, async () => {
  await loadSources(page, ['x\\coloneq1', { markdown: '' }]);
  await focusCell(page, 0);
  assert.equal(await page.locator('#insert-image').isEnabled(), false);
  await focusCell(page, 1);
  assert.equal(await page.locator('#insert-image').isEnabled(), true);
});

test('the saved file keeps only referenced images', opts, async () => {
  await loadSources(page, [{ markdown: 'See ![a](attachment:a.png)', attachments: { 'a.png': PNG, 'b.png': PNG } }]);
  await focusCell(page, 0);
  await page.keyboard.type(' ');
  const download = page.waitForEvent('download');
  await page.keyboard.press('Meta+KeyS');
  const saved = JSON.parse(readFileSync(await (await download).path(), 'utf8'));
  assert.deepEqual(saved.cells[0].attachments, { 'a.png': PNG });
});

const PNG_FILE = { name: 'pic.png', mimeType: 'image/png',
  buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64') };

test('Insert image… puts the reference at the caret (review #3)', opts, async () => {
  await loadSources(page, [{ markdown: 'AB' }]);
  await focusCell(page, 0);
  await cells().nth(0).locator('textarea.source').evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(1, 1));
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#insert-image').click();
  await (await chooser).setFiles(PNG_FILE);
  await waitForSource(0, /pic\.png/);
  assert.deepEqual(await sources(page), ['A![pic.png](attachment:pic.png)B']);
});

test('dropping an image on a formatted Markdown cell adds it; a drop elsewhere never leaves the app (review)', opts, async () => {
  await loadSources(page, [{ markdown: 'Text' }, 'x\\coloneq1']);
  await clickOutside(page);
  await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 10; c.height = 10;
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b as Blob), 'image/png'));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'dropped.png', { type: 'image/png' }));
    document.querySelector('#cells .cell .rendered')?.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  });
  await waitForSource(0, /dropped\.png/);
  assert.match((await sources(page))[0], /^Text!\[dropped\.png\]\(attachment:dropped\.png\)$/);
  const prevented = await page.evaluate(() => {
    const dt = new DataTransfer(); dt.items.add(new File(['x'], 'a.png', { type: 'image/png' }));
    const over = new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true });
    const drop = new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true });
    document.body.dispatchEvent(over); document.body.dispatchEvent(drop);
    return [over.defaultPrevented, drop.defaultPrevented];
  });
  assert.deepEqual(prevented, [true, true]);
});
