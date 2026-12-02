# Cell Types (Raw Text, Markdown) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cells can be switched between math, Markdown and raw text from a toolbar menu; Markdown shows Jupyter-style math and images embedded in the notebook file.

**Architecture:** The cell `type` (D029) gains `raw` and `markdown`, and Markdown cells gain `attachments` (image `data:` URLs). Evaluation skips text cells. A pure function turns Markdown plus attachments into safe HTML, using markdown-it for Markdown and MathLive's static renderer for `$…$` / `$$…$$`. The UI adds a `TextView` (a plain text area, plus a formatted view for Markdown), a "Cell" type menu, an "Insert image…" button with paste and drop, and a crash-protection warning for notebooks too large for browser storage.

**Tech Stack:** TypeScript, MathLive `0.111.0` (its `convertLatexToMarkup` also runs in Node through the package's `node` export), Compute Engine `0.148.0`, **markdown-it `15.0.3` (new; ships its own types)**, Node's test runner, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-02-cell-types-design.md` (approved by the owner 2026-12-02).

## Global Constraints

- One new dependency, `markdown-it` at exactly `15.0.3` (no `^`); no others.
- Layers: `src/notebook` and `src/eval` stay free of DOM code. The Markdown renderer is pure (string in, HTML string out) and lives in `src/notebook/markdown.ts`. Image scaling (canvas) lives in `src/ui/images.ts`.
- In memory, `type` is absent on math cells; present as `'raw' | 'markdown' | 'section'` otherwise. `attachments` exists only on Markdown cells (in memory it may linger on a switched cell until saved; see Task 1).
- On disk: `type` ∈ `"math" | "raw" | "markdown" | "section"`; `attachments` only on `"markdown"` cells, each value matching `^data:image/(png|jpeg|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$`. Anything else → `not-a-notebook`. `formatVersion` stays 1.
- Exact texts:
  - type menu label `Cell`, options `Math`, `Markdown`, `Raw text` (values `math`, `markdown`, `raw`);
  - button `Insert image…`;
  - empty Markdown placeholder `Empty Markdown cell`;
  - unsupported file: `Only PNG, JPEG, GIF and SVG images can be added.`;
  - crash protection: `This notebook is too large for crash protection. Save it to keep your changes.`
- Image size setting: `export const SETTINGS = { maxImageSide: 800 } as const;` in `app/src/settings.ts` (owner: 800; a later settings menu will expose it).
- Math pairing is Jupyter's (owner): `$$…$$` then `$…$`, simple left-to-right pairing; `\$` is a literal dollar; no math inside code spans or fenced/indented code; an unclosed `$` is literal.
- Raw HTML in Markdown is never rendered (`html: false`); links get `target="_blank" rel="noopener noreferrer"`.

## Review Focus

1. **Switching type keeps the text exactly**, including math → Markdown → math with no edit in between (the math field must not write a normalised value back). Test in Task 3.
2. **Math finding at the edges:** `$` inside code spans and code blocks, `\$`, an unclosed `$`, `$$` next to text, `_` and `*` inside math, an unknown command (`$\foo$` shows its source). Test in Task 2.
3. **Hostile content in a notebook file:** `<img src=x onerror=…>` and `<script>` in Markdown, `[x](javascript:alert(1))`, an attachment that is not an image `data:` URL, an SVG attachment containing a script. Expected: shown as text / not linked / file refused / drawn only via `<img>`. Test in Tasks 1 and 2.
4. **Attachments over a cell's life:** delete the reference then save → attachment gone; switch Markdown → raw → Markdown before saving → picture back; two images with the same name → `-2` suffix. Test in Task 1 (model) and Task 4 (browser).
5. **Crash protection quota:** a notebook too large for browser storage shows the message instead of failing silently, the stale entry is not restored later, and the message clears after a successful write or a save. Test in Task 5.

---

### Task 1: Types, attachments and evaluation skipping

**Files:**
- Modify: `app/src/notebook/model.ts`, `app/src/notebook/file-format.ts`, `app/src/eval/evaluate.ts`
- Test: `app/test/model.test.ts`, `app/test/file-format.test.ts`, `app/test/cell-types.test.ts` (new)

**Interfaces:**
- Produces (`model.ts`):
  - `export type CellType = 'math' | 'raw' | 'markdown' | 'section'`; `export type Attachments = Readonly<Record<string, string>>`.
  - `export interface Cell { id: string; source: string; type?: 'raw' | 'markdown' | 'section'; attachments?: Attachments }`.
  - `setCellType(nb, id, type: 'math' | 'raw' | 'markdown'): Notebook` — keeps `source` and `attachments`; a math result has no `type` key.
  - `attachmentName(cell: Cell, wanted: string): string` — `wanted` with spaces replaced by `-`; if taken in this cell, `base-2.ext`, `base-3.ext`, …
  - `addAttachment(nb, id, name, dataUrl): Notebook`.
  - `referencedAttachments(cell: Cell): Attachments` — the attachments of a Markdown cell whose name occurs in its source as `attachment:<name>`; `{}` for any other type.
- Produces (`file-format.ts`): `serializeNotebook` writes `attachments` (only when `referencedAttachments` is non-empty) after `source`; `parseNotebookFile` validates per Global Constraints.
- Produces (`evaluate.ts`): `CellSource` = `{ id; source; type?: CellType }` (a `Cell` is assignable). `CellResult.kind` gains `'text'`; a raw or Markdown cell's result is `{ id, kind: 'text', diagnostics: [], defines: [], references: [] }` and does not affect names or sections.

- [ ] **Step 1: Write the failing tests**

`test/model.test.ts`:
```ts
test('setCellType switches between math, raw and markdown, keeping source and attachments', () => {
  const nb: Notebook = { cells: [{ id: 'a', source: 'x\\coloneq3' }] };
  const md = setCellType(nb, 'a', 'markdown');
  assert.deepEqual(md.cells[0], { id: 'a', source: 'x\\coloneq3', type: 'markdown' });
  const withImg = addAttachment(md, 'a', 'd.png', 'data:image/png;base64,AA==');
  assert.deepEqual(setCellType(setCellType(withImg, 'a', 'raw'), 'a', 'markdown').cells[0].attachments, { 'd.png': 'data:image/png;base64,AA==' });
  assert.equal('type' in setCellType(md, 'a', 'math').cells[0], false);
});

test('attachmentName avoids names already used in the cell', () => {
  const cell: Cell = { id: 'a', source: '', type: 'markdown', attachments: { 'image.png': 'x', 'image-2.png': 'y' } };
  assert.equal(attachmentName(cell, 'image.png'), 'image-3.png');
  assert.equal(attachmentName(cell, 'my diagram.png'), 'my-diagram.png');
});

test('only referenced attachments of markdown cells count', () => {
  const att = { 'a.png': 'data:image/png;base64,AA==', 'b.png': 'data:image/png;base64,AA==' };
  assert.deepEqual(Object.keys(referencedAttachments({ id: 'x', type: 'markdown', source: '![a](attachment:a.png)', attachments: att })), ['a.png']);
  assert.deepEqual(referencedAttachments({ id: 'x', type: 'raw', source: '![a](attachment:a.png)', attachments: att }), {});
});
```
`test/file-format.test.ts`:
```ts
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
test('raw and markdown cells round-trip; only referenced attachments are written', () => {
  const nb: Notebook = { cells: [
    { id: 'r', source: 'x  :  3\n\tend', type: 'raw' },
    { id: 'm', source: 'See ![d](attachment:d.png)', type: 'markdown', attachments: { 'd.png': PNG, 'old.png': PNG } },
    { id: 's', source: 'was markdown', type: 'raw', attachments: { 'e.png': PNG } }] };
  const json = JSON.parse(serializeNotebook(nb));
  assert.deepEqual(json.cells.map((c: { type: string }) => c.type), ['raw', 'markdown', 'raw']);
  assert.deepEqual(json.cells[1].attachments, { 'd.png': PNG });
  assert.equal('attachments' in json.cells[2], false);
  const back = parseNotebookFile(serializeNotebook(nb), counter()).notebook;
  assert.deepEqual(back.cells[0], nb.cells[0]);
  assert.deepEqual(back.cells[1], { ...nb.cells[1], attachments: { 'd.png': PNG } });
});

test('attachments must be image data URLs on markdown cells', () => {
  const md = (attachments: unknown, type = 'markdown') => file({ cells: [{ id: 'a', type, source: 'x', attachments }] });
  assertFileError(md({ 'a.png': 'https://example.com/a.png' }), 'not-a-notebook');
  assertFileError(md({ 'a.html': 'data:text/html;base64,PHNjcmlwdD4=' }), 'not-a-notebook');
  assertFileError(md({ 'a.png': PNG }, 'raw'), 'not-a-notebook');
  assertFileError(md('nope'), 'not-a-notebook');
});
```
`test/cell-types.test.ts`:
```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNotebook } from '../src/eval/evaluate.ts';

test('raw and markdown cells are never evaluated and do not start a section', () => {
  const r = evaluateNotebook([
    { id: 'a', source: 'a\\coloneq3' },
    { id: 'r', source: 'b\\coloneq4', type: 'raw' },
    { id: 'm', source: '$c\\coloneq5$', type: 'markdown' },
    { id: 'd', source: 'a=' },
    { id: 'e', source: 'b=' }]);
  assert.deepEqual([r[1].kind, r[2].kind], ['text', 'text']);
  assert.deepEqual([r[1].diagnostics, r[2].diagnostics], [[], []]);
  assert.equal(r[3].displayLatex, 'a=3');
  assert.deepEqual(r[4].diagnostics.map((d) => d.message), ['b is not defined']);
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd app && node --test test/model.test.ts test/file-format.test.ts test/cell-types.test.ts`
Expected: FAIL (missing exports; `raw` rejected as unknown type; text cells evaluated).

- [ ] **Step 3: Implement** the Interfaces above. Update header comments in all three files (D030).

- [ ] **Step 4: Run every suite and typecheck**

Run: `cd app && npm test && npm run typecheck`
Expected: all pass, clean.

- [ ] **Step 5: Commit**

```bash
git add app/src/notebook app/src/eval/evaluate.ts app/test
git commit -m "Cell types: raw and markdown cells, attachments, evaluation skips text"
```

---

### Task 2: Markdown renderer with Jupyter-style math

**Files:**
- Modify: `app/package.json`, `app/package-lock.json` (`npm install --save-exact markdown-it@15.0.3`)
- Create: `app/src/notebook/markdown.ts`
- Test: `app/test/markdown.test.ts`

**Interfaces:**
- Consumes: `Attachments` (Task 1).
- Produces: `export function renderMarkdown(source: string, attachments: Attachments = {}): string` — HTML for the formatted view.
  - Math is located first (Global Constraints) and replaced by letter-only placeholders that Markdown leaves alone, then substituted after markdown-it renders. Inline math → `<span class="math">MARKUP</span>`; display math → `<span class="math display">MARKUP</span>`, where MARKUP is `convertLatexToMarkup(latex, { defaultMode: 'inline-math' | 'math' })` from `mathlive`. If the markup contains `ML__error`, the math is shown instead as the escaped source with its delimiters, in `<span class="math-source">`.
  - markdown-it: `new MarkdownIt({ html: false, linkify: false })`; `link_open` adds `target="_blank" rel="noopener noreferrer"`; `image` with a `src` of `attachment:<name>` uses `attachments[name]`, or renders the escaped alt text if there is none.

- [ ] **Step 1: Install the dependency and write the failing tests**

Run: `cd app && npm install --save-exact markdown-it@15.0.3`. Check that `package.json` reads `"markdown-it": "15.0.3"`.

`test/markdown.test.ts` (Node; MathLive resolves to its SSR build):
```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown } from '../src/notebook/markdown.ts';

const maths = (html: string) => [...html.matchAll(/<span class="math( display)?">/g)].map((m) => (m[1] ? 'display' : 'inline'));

test('inline and display math are drawn by MathLive', () => {
  const html = renderMarkdown('The speed $v^2$ is\n\n$$E=m\\cdot c^2$$');
  assert.deepEqual(maths(html), ['inline', 'display']);
  assert.match(html, /ML__latex/);
});

test('Markdown does not touch math', () => {
  assert.doesNotMatch(renderMarkdown('$a_1 * b_2 * c$'), /<em>/);
});

test('dollar signs pair the Jupyter way; \\$ is literal; unclosed $ is literal', () => {
  assert.deepEqual(maths(renderMarkdown('costs $5 and $10')), ['inline']); // owner: as in Jupyter
  assert.deepEqual(maths(renderMarkdown('costs \\$5 and \\$10')), []);
  assert.match(renderMarkdown('costs \\$5'), /costs \$5/);
  assert.deepEqual(maths(renderMarkdown('only $ one')), []);
});

test('no math inside code', () => {
  assert.deepEqual(maths(renderMarkdown('`$x$` and\n\n```\n$y$\n```\n\n    $z$')), []);
});

test('math MathLive cannot draw shows its source', () => {
  const html = renderMarkdown('see $\\foo{x}$ here');
  assert.match(html, /<span class="math-source">\$\\foo\{x\}\$<\/span>/);
});

test('raw HTML is text, javascript links are not links, links open in a new tab', () => {
  const html = renderMarkdown('<img src=x onerror=alert(1)> <script>alert(1)</script>\n\n[bad](javascript:alert(1)) [good](https://example.com)');
  assert.doesNotMatch(html, /<img|<script/);
  assert.doesNotMatch(html, /href="javascript/);
  assert.match(html, /<a href="https:\/\/example.com" target="_blank" rel="noopener noreferrer">good<\/a>/);
});

test('attachment images use the embedded data; a missing one shows its alt text', () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgo=';
  assert.match(renderMarkdown('![d](attachment:d.png)', { 'd.png': PNG }), new RegExp(`<img src="${PNG}" alt="d">`));
  const missing = renderMarkdown('![a diagram](attachment:gone.png)');
  assert.doesNotMatch(missing, /<img/);
  assert.match(missing, /a diagram/);
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd app && node --test test/markdown.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `renderMarkdown`** per Interfaces.

- [ ] **Step 4: Run every suite and typecheck**

Run: `cd app && npm test && npm run typecheck`
Expected: all pass, clean. (If `markdown-it`'s bundled types do not resolve under `nodenext`, record a ruling and add `@types/markdown-it` pinned exactly.)

- [ ] **Step 5: Commit**

```bash
git add app/package.json app/package-lock.json app/src/notebook/markdown.ts app/test/markdown.test.ts
git commit -m "Cell types: Markdown renderer with Jupyter-style math (markdown-it 15.0.3 + MathLive)"
```

---

### Task 3: Text cells and the type menu in the browser

**Files:**
- Create: `app/src/ui/text-view.ts`
- Modify: `app/src/ui/app.ts`, `app/src/ui/cell-view.ts` (handler type only), `app/src/ui/section-view.ts` (handler type only), `app/src/main.ts`, `app/web/index.html`, `app/e2e/harness.ts`
- Test: `app/e2e/cell-types.test.ts` (new)

**Interfaces:**
- Consumes: Task 1 model (`setCellType`, `CellType`, `cellType`), Task 2 `renderMarkdown`.
- Produces:
  - `CellHandlers` gains `onNewCell(id: string): void` (insert a math cell below and focus it; the app's existing `insertAfter`).
  - `class TextView` (`text-view.ts`), `new TextView(cell, handlers)` for `raw` and `markdown` cells, with the same members the app uses on `SectionView` (`id`, `root`, `focus(at)`, `blur()`, `show(result)` no-op, `isMounted` true, `inLatexMode` false), plus `textarea: HTMLTextAreaElement` and `setAttachments(a: Attachments): void` (re-renders).
  - DOM: `div.cell.text.raw` or `div.cell.text.markdown` with `data-id`; a `textarea.source` that grows to fit its content; for Markdown also `div.rendered` holding `renderMarkdown(source, attachments)`, or `<span class="placeholder">Empty Markdown cell</span>` when the source is empty. Markdown shows the textarea only while focused (class `editing` on the root), else `div.rendered`. Raw always shows the textarea: monospace, `white-space: pre-wrap`, faint grey background, `tab-size: 4`.
  - Clicking `div.rendered` focuses the textarea at the end, except on an `<a>` (the link opens).
  - Keys in the textarea: Enter (no modifiers) types a newline and is not passed to the app. Shift+Enter → `preventDefault`, `onNewCell(id)`. Backspace → `onKey(id, e)` (deletes an empty cell). Tab / Shift+Tab → `preventDefault`, `onMoveOut` `'forward'` / `'backward'`. ArrowUp with the caret before the first `\n` (or no `\n`) → `'upward'`; ArrowDown with the caret after the last `\n` → `'downward'`; ArrowLeft at 0 → `'backward'`; ArrowRight at the end → `'forward'` (collapsed caret, no Shift; `preventDefault`).
  - Toolbar: `<label>Cell <select id="cell-type"><option value="math">Math</option><option value="markdown">Markdown</option><option value="raw">Raw text</option></select></label>`. `Chrome` gains `cellType: HTMLSelectElement`. The app keeps it showing `cellType` of the current cell, and disabled when there is none or it is a section. On `change`, `NotebookApp.setCurrentType(type)`: `setCellType`, replace that cell's view in place with one of the new type, re-evaluate, focus the new view at the end.
  - `index.html` loads `/node_modules/mathlive/mathlive-static.css` (fonts for MathLive's static markup) and styles `.cell.text`, `.rendered` (`.math.display` is a centred block).
  - `window.__load` accepts `{ raw: string }` and `{ markdown: string, attachments?: Record<string, string> }` besides strings and `{ section }`; harness `LoadCell` matches; harness `focusCell` clicks `textarea.source` for raw, and `div.rendered` (or the textarea if editing) for Markdown.

- [ ] **Step 1: Write the failing E2E tests** in `e2e/cell-types.test.ts` (set-up as in `e2e/sections.test.ts`):
  - `the Cell menu shows the current cell's type and is disabled on a section`: load `['x\\coloneq1', { markdown: 'Hi' }, { section: 'S' }]`; focus 0 → `#cell-type` value `math`, enabled; focus 1 → `markdown`; focus 2 → disabled.
  - `switching math → Markdown → math keeps the text and re-evaluates`: load `['a\\coloneq3', 'a=']`; focus 0; select `markdown` → cell 0 has class `markdown`, `message(page, 1)` = `a is not defined`; select `math` → `sources` = `['a\\coloneq3', 'a=']`, cell 1 shows `a=3`.
  - `a raw cell keeps spacing and lines, and Enter adds a line`: load `[{ raw: 'a  b' }]`; focus 0 (caret at the end); press Enter; type `c`; `sources` = `['a  b\nc']`; the textarea's computed `font-family` contains `mono`.
  - `Shift+Enter in a text cell starts a math cell below; Backspace in an empty text cell deletes it`: load `[{ raw: '' }]`; focus 0; Shift+Enter → 2 cells, cell 1 math and focused; load `['x\\coloneq1', { raw: '' }]`; focus 1; Backspace → 1 cell.
  - `a Markdown cell shows formatted text and math when not selected`: load `[{ markdown: '# Title\n\nSpeed $v^2$ and <b>x</b>' }, 'y\\coloneq1']`; click outside; cell 0's `.rendered` has an `h1` with text `Title`, a `.math .ML__latex`, no `b` element, and contains the text `<b>x</b>`; focus 0 → textarea visible with the source.
  - `an empty Markdown cell shows its placeholder`: load `[{ markdown: '' }, 'x\\coloneq1']`; click outside; text of cell 0 is `Empty Markdown cell`.
  - `arrows leave a text cell at its first and last lines`: load `['x\\coloneq1', { raw: 'one\ntwo' }, 'y\\coloneq2']`; focus 1 (caret at end) → ArrowUp stays in 1 (caret moves to line 1) → ArrowUp → cell 0 focused; focus 1 → ArrowDown → cell 2 focused.

- [ ] **Step 2: Run to verify they fail**

Run: `cd app && node --test e2e/cell-types.test.ts`
Expected: FAIL (no menu, no text views; `__load` rejects the new objects).

- [ ] **Step 3: Implement** the Interfaces above.

- [ ] **Step 4: Run all suites and typecheck**

Run: `cd app && npm run typecheck && npm test && npm run e2e`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add app/src app/web/index.html app/e2e
git commit -m "Cell types: raw and Markdown cells and the Cell menu in the browser"
```

---

### Task 4: Images in Markdown cells

**Files:**
- Create: `app/src/settings.ts`, `app/src/ui/images.ts`
- Modify: `app/src/ui/text-view.ts`, `app/src/ui/app.ts`, `app/src/main.ts`, `app/web/index.html`
- Test: `app/e2e/images.test.ts` (new)

**Interfaces:**
- Consumes: `attachmentName`, `addAttachment` (Task 1); `TextView.setAttachments` (Task 3); `SETTINGS.maxImageSide`.
- Produces:
  - `prepareImage(file: File, maxSide: number): Promise<{ name: string; dataUrl: string }>` in `images.ts`: refuses types other than `image/png`, `image/jpeg`, `image/gif`, `image/svg+xml` by throwing `Error('Only PNG, JPEG, GIF and SVG images can be added.')`; PNG and JPEG whose longer side exceeds `maxSide` are drawn onto a canvas scaled to `maxSide` and re-encoded in their own type; GIF, SVG and small images are read unchanged as `data:` URLs; `name` is `file.name`, or `image.<ext>` when empty.
  - `CellHandlers` gains `onImage(id: string, file: File): void`. A Markdown `TextView` calls it for each image file in a `paste` (`clipboardData.files`) or `drop` (`dataTransfer.files`), with `preventDefault`; it also handles `dragover` with `preventDefault` so drops are allowed. `TextView.insertAtCaret(text: string)` inserts text at the caret and fires `input` (so the source updates through `onInput`).
  - `NotebookApp.onImage`: `prepareImage(file, SETTINGS.maxImageSide)` → `attachmentName` → `addAttachment` → `view.setAttachments(...)` → `view.insertAtCaret('![<name>](attachment:<name>)')`. A refused file sets the status line to the error's message (kind `error`).
  - `NotebookApp.insertImage()`: if the current cell is Markdown, opens a hidden `<input type="file" accept="image/png,image/jpeg,image/gif,image/svg+xml">` and passes the chosen file to `onImage`, then refocuses the cell. Toolbar button `<button id="insert-image" type="button">Insert image…</button>`, in `Chrome` as `insertImage: HTMLButtonElement`, disabled unless the current cell is Markdown.

- [ ] **Step 1: Write the failing E2E tests** in `e2e/images.test.ts`. A page helper creates a PNG `File` of a given size from a canvas and dispatches a `ClipboardEvent('paste', { clipboardData })` or `DragEvent('drop', { dataTransfer })` built from a `DataTransfer` on cell i's textarea.
  - `pasting a large PNG into a Markdown cell embeds it scaled to 800 pixels`: load `[{ markdown: 'Fig: ' }]`; focus 0; caret at end; paste a 2000×1000 PNG named `diagram.png`. Assert the source is `Fig: ![diagram.png](attachment:diagram.png)`; `__notebook().cells[0].attachments['diagram.png']` decodes (via `Image`) to 800×400; after clicking outside, `.rendered img` has that `src`.
  - `a second image with the same name gets a suffix, and dropping works`: continuing, drop another `diagram.png` (100×100) → the source ends `![diagram-2.png](attachment:diagram-2.png)` and the image is stored unscaled (100×100).
  - `a non-image file is refused with a message`: paste a `text/plain` File → `#status` text = `Only PNG, JPEG, GIF and SVG images can be added.`, source unchanged.
  - `Insert image… is enabled only for Markdown cells`: load `['x\\coloneq1', { markdown: '' }]`; focus 0 → `#insert-image` disabled; focus 1 → enabled.
  - `the saved file keeps only referenced images`: with a Markdown cell holding attachments `a.png` (referenced) and `b.png` (not), `?files=download` save (as in `e2e/files.test.ts`) → the downloaded JSON's cell has only `a.png`.

- [ ] **Step 2: Run to verify they fail**

Run: `cd app && node --test e2e/images.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement** the Interfaces above.

- [ ] **Step 4: Run all suites and typecheck**

Run: `cd app && npm run typecheck && npm test && npm run e2e`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add app/src app/web/index.html app/e2e
git commit -m "Cell types: images embedded in Markdown cells (paste, drop, Insert image…)"
```

---

### Task 5: Crash-protection warning for large notebooks

**Files:**
- Modify: `app/src/platform/autosave.ts`, `app/src/ui/app.ts`
- Test: `app/e2e/autosave-quota.test.ts` (new)

**Interfaces:**
- Produces: `AutosaveStore.write(entry): 'ok' | 'too-large' | 'unavailable'` — `'too-large'` when `setItem` throws a `DOMException` named `QuotaExceededError`; on `'too-large'` the store also removes its own old entry, so a stale notebook is never restored later. The app shows the crash-protection message (kind `error`) after a `'too-large'` write, and clears it (only that message) after an `'ok'` write or a successful save. `'unavailable'` stays silent.

- [ ] **Step 1: Write the failing E2E test.** `startApp('', init)` with an init script that wraps `Storage.prototype.setItem` to throw `new DOMException('full', 'QuotaExceededError')` for keys starting `smnb.autosave` while `window.__full === true`.
  - `a notebook too large for crash protection says so, and the message clears when storage works again`: set `__full = true`; type `x:1` in cell 0 → `#status` = the crash-protection message; and no `smnb.autosave.*` key holds `x` (`localStorage` scan). Set `__full = false`; type `+1` in cell 0 → `#status` = `''`.

- [ ] **Step 2: Run to verify it fails**

Run: `cd app && node --test e2e/autosave-quota.test.ts`
Expected: FAIL (status stays empty).

- [ ] **Step 3: Implement** per Interfaces.

- [ ] **Step 4: Run all suites and typecheck**

Run: `cd app && npm run typecheck && npm test && npm run e2e`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add app/src/platform/autosave.ts app/src/ui/app.ts app/e2e/autosave-quota.test.ts
git commit -m "Crash protection: say when a notebook is too large for browser storage"
```

---

### Task 6: Documentation

**Files:** `DECISIONS.md`, `CELL_LANGUAGE.md`, `TODO.md`, `PROJECT.md`

- [ ] **Step 1: Record D030** (template as D029): cell types math/raw/markdown (+ section, D029); menu only, no shortcuts (owner; Ctrl+Shift+R clash); raw behaviour; Markdown with Jupyter math pairing (owner, incl. `$5 and $10`), markdown-it `html: false`, links in a new tab; images embedded as attachments (Jupyter's `attachment:` form), PNG/JPEG/GIF/SVG, scaled to 800 px (owner; `SETTINGS.maxImageSide`), unreferenced ones dropped on save; file format; the crash-protection message. Alternatives: KaTeX, hand-written Markdown, keyboard shortcuts, the stricter Pandoc dollar rule, images by link only. Link spec and plan.
- [ ] **Step 2: `CELL_LANGUAGE.md`:** §1/§2 (cell types; text cells never evaluated), §8 (keys in raw and Markdown cells: Enter, Shift+Enter, Backspace, Tab, arrows).
- [ ] **Step 3: `TODO.md`:** close "Cell types" (→ D030); keep as ideas: values inside Markdown, KaTeX if MathLive's coverage is not enough; add "A settings menu (image size limit, display precision)". `PROJECT.md`: Immediate Next Task.
- [ ] **Step 4: Verify**

Run: `cd app && npm test`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add DECISIONS.md CELL_LANGUAGE.md TODO.md PROJECT.md
git commit -m "D030: cell types; docs"
```
