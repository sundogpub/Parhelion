# Phase 1b — Notebook, Files and MathLive UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A usable browser notebook: a vertical list of MathLive cells evaluated top to bottom with the Phase 1a core, results shown in a read-only view, Mathcad-style keys, a limited menu and keyboard, and open/save of notebook files on the user's own disk with autosave.

**Architecture:** Three layers on top of `app/src/lang` and `app/src/eval`. A pure notebook model and file format (`src/notebook/`, Node-tested). A platform adapter for files and autosave (`src/platform/`) that is the only code touching pickers, downloads and `localStorage`. A UI layer (`src/ui/`) that owns the DOM and MathLive: it renders the model, re-runs `evaluateNotebook` on every change, and never writes a result into an editable field (D021). Browser behavior is tested end to end with Playwright driving Google Chrome against an esbuild dev server.

**Tech Stack:** TypeScript, MathLive `0.111.0`, esbuild `0.28.2` (bundle and dev server), Playwright Core `1.63.0` with the system Google Chrome, Node's test runner. No UI framework.

**Spec:** `CELL_LANGUAGE.md` §1, §2, §8; `DECISIONS.md` D001, D012–D018, D021, D023; file handling D017. Reference behavior (not imported): `phase0/sandbox/main.js`, `phase0/greek-keys.mjs`.

**Not in this plan:** user-defined functions (Phase 1c, D024); Windows/Linux key variants; MathJSON in saved files.

## Global Constraints

- New dependencies pinned exactly: `mathlive` `0.111.0`; dev: `esbuild` `0.28.2`, `playwright-core` `1.63.0`. Nothing else.
- Layer rule: `src/notebook` and `src/lang`/`src/eval` never touch the DOM, MathLive or browser storage; only `src/platform` touches files and storage; only `src/ui` touches MathLive and the DOM.
- The editable field only ever contains the cell source; results are rendered in a separate read-only element (D021). No code path writes a computed result into an editable field.
- The model never has zero cells; a new notebook has one empty cell.
- File format (D017): JSON with `format`, `formatVersion`, `app`, `engine`, `cells:[{id, source}]`; no derived results stored.
- E2E tests find Chrome at `process.env.CHROME_PATH`, defaulting to `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`; if absent they are skipped with a message, never failed.
- Keys (CELL_LANGUAGE §8): `:` → `\coloneq`, `*` → `\cdot`, typed `sqrt` → `\sqrt{}`; Option+letter Greek (phonetic layout of `phase0/greek-keys.mjs`); Shift+Option+E → `\exponentialE`, Shift+Option+I → `\imaginaryI`; Ctrl+= → `\mathrel{\bm{=}}`; MathLive's other word shortcuts off.

## Review Focus

1. **Undo never changes meaning.** After a result has been displayed, Cmd+Z / Shift+Cmd+Z in that cell only step through typing; the stored source never contains the displayed value (F030). Tested in Task 2.
2. **A bad file never costs the open notebook.** Opening non-JSON, a foreign JSON file, or a newer-format file shows a message and leaves the current notebook and its file name untouched. Tested in Tasks 1 and 5.
3. **No silent data loss.** Reload after typing restores the work (autosave); New or Open with unsaved changes asks first; leaving the page with unsaved changes warns. Tested in Task 5.
4. **Cell structure edits keep focus sane.** Backspace deletes only an empty cell; the last remaining cell is never deleted; Enter in the middle of the list inserts directly below. Tested in Task 3.
5. **Evaluation stays responsive.** A 100-cell notebook evaluates in under 300 ms in Node. Tested in Task 1.

---

## File Structure

```
app/
  package.json              + scripts build, serve, e2e; + mathlive, esbuild, playwright-core
  web/index.html            page shell, styles, toolbar, #cells container
  src/version.ts            APP_VERSION, ENGINE_VERSION
  src/notebook/model.ts     Cell, Notebook, newNotebook, insertCellAfter, updateCell, deleteCell
  src/notebook/file-format.ts  serializeNotebook, parseNotebookFile, FileFormatError
  src/platform/files.ts     FileAccess: open/save via File System Access API or input/download
  src/platform/autosave.ts  loadAutosave, writeAutosave, clearAutosave (localStorage)
  src/ui/keys.ts            GREEK_LOWER, GREEK_UPPER, keybindingsFor, INLINE_SHORTCUTS
  src/ui/menu.ts            notebookMenuItems, NOTEBOOK_KEYBOARD_LAYOUTS
  src/ui/cell-view.ts       CellView: one cell's DOM (edit field, result view, message line)
  src/ui/app.ts             NotebookApp: model <-> views, evaluation, navigation, file commands
  src/main.ts               entry: configure MathLive, start NotebookApp
  test/model.test.ts, test/file-format.test.ts
  e2e/harness.ts            start esbuild server + Chrome, page helpers
  e2e/cells.test.ts, e2e/keys.test.ts, e2e/menu.test.ts, e2e/files.test.ts
```

---

### Task 1: Notebook model and file format

**Files:**
- Create: `app/src/version.ts`, `app/src/notebook/model.ts`, `app/src/notebook/file-format.ts`
- Test: `app/test/model.test.ts`, `app/test/file-format.test.ts`

**Interfaces:**
- Consumes: `evaluateNotebook` (Phase 1a) for the performance test only.
- Produces:

```ts
// version.ts
export const APP_VERSION = '0.1.0';
export const ENGINE_VERSION: string;          // `version` exported by @cortex-js/compute-engine
// model.ts (all functions return new objects; inputs are not mutated)
export interface Cell { id: string; source: string }
export interface Notebook { cells: Cell[] }
export type IdFactory = () => string;
export function newNotebook(nextId: IdFactory): Notebook;                       // one empty cell
export function insertCellAfter(nb: Notebook, afterId: string | null, nextId: IdFactory, source?: string): { notebook: Notebook; id: string }; // null = at the top
export function updateCell(nb: Notebook, id: string, source: string): Notebook;
export function deleteCell(nb: Notebook, id: string, nextId: IdFactory): { notebook: Notebook; focusId: string }; // focus: previous cell, else next; deleting the only cell leaves one new empty cell
// file-format.ts
export const FORMAT = 'semantic-math-notebook';
export const FORMAT_VERSION = 1;
export type FileErrorCode = 'not-json' | 'not-a-notebook' | 'newer-format';
export class FileFormatError extends Error { readonly code: FileErrorCode }
export function serializeNotebook(nb: Notebook): string; // 2-space JSON: {format, formatVersion, app, engine, cells}
export function parseNotebookFile(text: string, nextId: IdFactory): { notebook: Notebook; savedEngine: string | null; engineChanged: boolean };
```

`FileFormatError` messages (exact): `not-json` → `This file is not a notebook (it is not valid JSON).`; `not-a-notebook` → `This file is not a semantic math notebook.`; `newer-format` → `This notebook was saved by a newer version of the app. Update the app to open it.`

- [ ] **Step 1: Write the failing tests.**
  - model: `newNotebook` has one cell with source `''`; `insertCellAfter(nb, 'a', …)` puts the new cell directly after `a`, `null` puts it first; `updateCell` changes only that cell and returns a new object (the input is unchanged); `deleteCell` on the middle of `[a,b,c]` gives `[a,c]` with `focusId` `a`, on `a` gives focus `b`, on the only cell gives one new empty cell with that cell's id as `focusId`.
  - file format: round trip `parseNotebookFile(serializeNotebook(nb))` gives the same cells; the serialized JSON has `format` `semantic-math-notebook`, `formatVersion` 1, `app` `0.1.0`, `engine` equal to `ENGINE_VERSION`, and no other top-level keys; cells with unparseable sources (`'\\frac{'`) load unchanged; a cell without `id` gets one from `nextId`; `cells: []` loads as one empty cell; `'{'` throws `not-json`; `'{"a":1}'` and a cell whose `source` is a number throw `not-a-notebook`; `formatVersion: 2` throws `newer-format`; `engine: '0.1.0'` gives `engineChanged: true` and `savedEngine: '0.1.0'`.
  - performance: `evaluateNotebook` on 100 cells (`x_1 := 1`, then `x_k := x_{k-1}+1` written with literal indices, ending with `x_{100}=`) finishes in under 300 ms and the last cell displays `x_{100}=100`.

- [ ] **Step 2: Run** `npm test` in `app/`. Expected: FAIL (modules not found).

- [ ] **Step 3: Implement** `version.ts`, `model.ts`, `file-format.ts` to the interfaces above.

- [ ] **Step 4: Run** `npm test` and `npm run typecheck`. Expected: all pass.

- [ ] **Step 5: Commit** `git commit -m "Phase 1b: notebook model and file format (D017)"`.

---

### Task 2: Page, build and cell views with results (D021)

**Files:**
- Modify: `app/package.json` (deps, scripts), `app/tsconfig.json` (`lib` adds `dom`, `include` adds `e2e`)
- Create: `app/web/index.html`, `app/src/main.ts`, `app/src/ui/cell-view.ts`, `app/src/ui/app.ts`, `app/e2e/harness.ts`
- Test: `app/e2e/cells.test.ts`

**Interfaces:**
- Consumes: model and `serializeNotebook` (Task 1); `evaluateNotebook`, `CellResult` (Phase 1a).
- Produces:

```ts
// cell-view.ts
export class CellView {
  readonly id: string;
  readonly root: HTMLElement;        // .cell, with data-id
  readonly edit: MathfieldElement;   // .edit — holds only the source
  readonly view: MathfieldElement;   // .view, read-only — holds displayLatex
  constructor(cell: Cell, handlers: CellHandlers);
  show(result: CellResult): void;    // view text, whether the view stands in for the field, message line
  focus(at: 'start' | 'end'): void;
}
export interface CellHandlers { onInput(id: string, source: string): void; onKey(id: string, e: KeyboardEvent): void; onMoveOut(id: string, direction: 'upward' | 'downward' | 'forward' | 'backward'): void }
// app.ts
export class NotebookApp {
  constructor(host: HTMLElement, opts: { nextId: IdFactory }); // Task 5 adds files: FileAccess and autosave: AutosaveStore to opts
  get notebook(): Notebook;
  load(nb: Notebook, fileName: string | null): void;
}
// e2e/harness.ts
export async function startApp(query?: string): Promise<{ page: Page; close(): Promise<void> }>; // builds, serves app/ with esbuild, opens /web/index.html?<query>
export async function typeInto(page: Page, cellIndex: number, keys: string): Promise<void>;
export async function sources(page: Page): Promise<string[]>;            // model sources via window.__notebook
export async function loadSources(page: Page, sources: string[]): Promise<void>; // via window.__load
export async function shown(page: Page, cellIndex: number): Promise<string | null>; // view LaTeX if the view is showing, else null
export async function message(page: Page, cellIndex: number): Promise<string>;    // text of the cell's message line
```

Scripts: `"build": "esbuild src/main.ts --bundle --format=esm --outfile=web/dist/app.js"`, `"serve": "npm run build && esbuild src/main.ts --bundle --format=esm --outfile=web/dist/app.js --servedir=. --serve=8766"` (open `http://localhost:8766/web/`), `"e2e": "node --test 'e2e/**/*.test.ts'"`. `web/dist/` is git-ignored. `main.ts` sets `MathfieldElement.fontsDirectory = '/node_modules/mathlive/fonts'` and `soundsDirectory = null`, and exposes, for tests only, `window.__notebook = () => app.notebook` and `window.__load = (sources: string[]) => app.load(…, null)`.

Message line (one per cell, under the field): the error message if the cell is invalid, else the diagnostic messages joined by `; `, else empty. Errors and diagnostics are styled distinctly (red / amber).

- [ ] **Step 1: Write the failing e2e tests** in `e2e/cells.test.ts`:
  - The page starts with one empty, focused cell; typing `x:3`, Enter, `x=` then clicking outside shows the second cell's view as `x=3`.
  - Clicking into a display cell shows the editable source `x=` (view hidden); clicking out shows the view again.
  - **Undo (F030):** in a new cell type `2*3=`, click out, click in, press Meta+Z three times and Shift+Meta+Z three times, click out: the model source is `2\cdot3=` at every step and never `2\cdot3=6`.
  - The message line shows `z is not defined` for `y:z+1`, and the implied-multiplication message for `2a`.
  - Editing an upstream cell updates a downstream view without focusing it (`x:3` → `x:4` makes `x=` show `x=4`).

- [ ] **Step 2: Run** `npm run e2e`. Expected: FAIL (no page / no `startApp`).

- [ ] **Step 3: Implement** `index.html`, `main.ts`, `cell-view.ts`, `app.ts` (rendering, `onInput` → `updateCell` → `evaluateNotebook` → `show` on every view), and `harness.ts` (esbuild `context().serve()` on a free port, Playwright `chromium.launch({ executablePath })`). The edit/view switch follows `phase0/sandbox/main.js` (D021): the view stands in for the field iff the cell is not focused and has `displayLatex`; clicking the view focuses the field.

- [ ] **Step 4: Run** `npm run e2e`, `npm test`, `npm run typecheck`. Expected: all pass.

- [ ] **Step 5: Commit** `git commit -m "Phase 1b: page, cell views and result display (D021)"`.

---

### Task 3: Keys and cell navigation

**Files:**
- Create: `app/src/ui/keys.ts`
- Modify: `app/src/ui/cell-view.ts`, `app/src/ui/app.ts`
- Test: `app/e2e/keys.test.ts`

**Interfaces:**
- Consumes: `CellView`, `NotebookApp` (Task 2); `insertCellAfter`, `deleteCell` (Task 1).
- Produces:

```ts
export const GREEK_LOWER: Readonly<Record<string, string>>;  // phase0/greek-keys.mjs GREEK_LOWER, verbatim
export const GREEK_UPPER: Readonly<Record<string, string>>;  // phase0/greek-keys.mjs GREEK_UPPER, verbatim
export const INLINE_SHORTCUTS: Readonly<Record<string, string>>; // { ':': '\\coloneq', '*': '\\cdot', sqrt: '\\sqrt{#?}' }
export function keybindingsFor(defaults: readonly Keybinding[]): Keybinding[]; // defaults minus clashing alt chords, plus Greek, constants, Ctrl+=
```

Cell navigation (in `NotebookApp.onKey` / `onMoveOut`): Enter (no modifiers) inserts an empty cell directly below and focuses it; Backspace in an empty cell deletes it and focuses the previous cell at its end (the only cell is never deleted); `move-out` `upward`/`backward` focuses the previous cell at its end, `downward`/`forward` the next cell at its start; a "+ cell" button below the list appends a cell and focuses it.

- [ ] **Step 1: Write the failing e2e tests** in `e2e/keys.test.ts`:
  - `:` gives `\coloneq`; `*` gives `\cdot`; typing `second` stays `second` (no `\sec`).
  - Alt+KeyR gives `\rho`; Shift+Alt+KeyD gives `\Delta`; Shift+Alt+KeyE gives `\exponentialE`; Shift+Alt+KeyI gives `\imaginaryI`; Control+Equal gives a source containing `\mathrel{\bm{=}}` or `\mathrel{\mathbf{=}}`, and `x:1`, `x` Ctrl+= `1` shows `true`.
  - Enter in cell 1 of 3 inserts a new cell at index 1 and focuses it; Backspace in that empty cell removes it and focuses cell 0; Backspace in a non-empty cell only deletes a character; Backspace in the only cell keeps one cell.
  - ArrowDown at the end of cell 0 focuses cell 1; ArrowUp at the start of cell 1 focuses cell 0.
  - The "+ cell" button appends a focused empty cell.

- [ ] **Step 2: Run** `npm run e2e`. Expected: the new tests FAIL.

- [ ] **Step 3: Implement** `keys.ts` (same binding approach as `phase0/greek-keys.mjs`: bind by physical key `alt+[KeyX]`, drop MathLive defaults on the same chords) and the navigation handlers. Set `inlineShortcuts` and `keybindings` after the field is mounted (F010).

- [ ] **Step 4: Run** `npm run e2e`, `npm test`, `npm run typecheck`. Expected: all pass.

- [ ] **Step 5: Commit** `git commit -m "Phase 1b: Mathcad-style keys and cell navigation"`.

---

### Task 4: Limited menu and virtual keyboard (D023)

**Files:**
- Create: `app/src/ui/menu.ts`
- Modify: `app/src/ui/cell-view.ts`, `app/src/main.ts`
- Test: `app/e2e/menu.test.ts`

**Interfaces:**
- Produces:

```ts
export const MENU_ALLOW: ReadonlySet<string>;     // 'insert', 'insert-abs', 'insert-nth-root', 'cut', 'copy', 'paste', 'select-all'
export function notebookMenuItems(defaults: readonly MenuItem[]): MenuItem[]; // keep allowed ids (submenus filtered), drop dividers left leading/trailing/doubled
export const NOTEBOOK_KEYBOARD_LAYOUTS: (VirtualKeyboardLayout | 'greek')[]; // [numeric layout below, 'greek']
```

The numeric layout (label `123`) has four rows: `7 8 9 \frac{#@}{#?} \sqrt{#0}`; `4 5 6 \cdot #@^{#?} (`; `1 2 3 - \coloneq )`; `0 . = + \pi \exponentialE`.

- [ ] **Step 1: Write the failing e2e tests:** the edit field's `menuItems` top-level ids are exactly `insert`, `cut`, `copy`, `paste`, `select-all` (dividers ignored) and `insert`'s submenu ids are `insert-abs`, `insert-nth-root`; the read-only view has no menu items; `window.mathVirtualKeyboard.layouts` has two entries, the first labelled `123`, the second `greek`; absolute value is supported end to end: `loadSources(['x\\coloneq-3', '\\left|x\\right|='])` shows `\\left|x\\right|=3` in cell 1's view.

- [ ] **Step 2: Run** `npm run e2e`. Expected: FAIL.

- [ ] **Step 3: Implement** `menu.ts`; apply `notebookMenuItems` to each edit field after mounting, set the view's `menuItems = []`, and set `mathVirtualKeyboard.layouts` once in `main.ts`.

- [ ] **Step 4: Run** `npm run e2e`, `npm test`, `npm run typecheck`. Expected: all pass.

- [ ] **Step 5: Commit** `git commit -m "Phase 1b: limited menu and virtual keyboard (D023)"`.

---

### Task 5: Files, unsaved changes and autosave (D017)

**Files:**
- Create: `app/src/platform/files.ts`, `app/src/platform/autosave.ts`
- Modify: `app/src/ui/app.ts` (constructor opts gain `files` and `autosave`), `app/web/index.html` (toolbar: New, Open, Save, Save As; file name and unsaved marker), `app/src/main.ts`
- Test: `app/e2e/files.test.ts`
- Modify docs: `CELL_LANGUAGE.md` §8, `TODO.md`, `PROJECT.md`, `app/README.md`

**Interfaces:**
- Consumes: `serializeNotebook`, `parseNotebookFile`, `FileFormatError` (Task 1); `NotebookApp` (Task 2).
- Produces:

```ts
// files.ts
export interface OpenedFile { name: string; text: string; handle: unknown | null }
export interface FileAccess {
  readonly mode: 'fs-access' | 'download';
  open(): Promise<OpenedFile | null>;                                          // null if cancelled
  save(text: string, handle: unknown | null, suggestedName: string): Promise<{ name: string; handle: unknown | null } | null>;
}
export function createFileAccess(forceDownload: boolean): FileAccess; // fs-access iff window.showSaveFilePicker exists and not forced
// autosave.ts
export interface AutosaveStore { load(): { text: string; name: string | null } | null; write(text: string, name: string | null): void; clear(): void }
export function localAutosave(key?: string): AutosaveStore; // default key 'smnb.autosave'; all storage access in try/catch
```

Behavior: Save writes to the current handle if any (overwrite in place), else acts as Save As; Save As always asks for a name (default `notebook.smnb`). In `download` mode, Open uses a hidden `<input type=file accept=".smnb,.json">` and Save triggers a download. The page title and toolbar show the file name (`Untitled` if none) and `•` when there are unsaved changes; unsaved = the current serialized notebook differs from the text last opened or saved. New and Open ask `window.confirm('Discard unsaved changes?')` when unsaved. `beforeunload` warns when unsaved. Cmd/Ctrl+S saves, Shift+Cmd/Ctrl+S saves as, Cmd/Ctrl+O opens (default browser actions prevented). Every model change writes the autosave; a successful Save or a New clears it. On start, an autosave is restored silently with the notice `Restored unsaved work from your last session.` in the toolbar. A `FileFormatError` shows its message in the toolbar and leaves the notebook untouched; `engineChanged` shows `This notebook was saved with a different math engine version (<v>). Results may differ.` The test page forces download mode with `?files=download`.

- [ ] **Step 1: Write the failing e2e tests** (all with `?files=download`):
  - Typing two cells and pressing Cmd+S produces a download named `notebook.smnb` whose JSON parses with `parseNotebookFile` to those sources; the title then has no `•`; typing again adds `•`.
  - Opening that file through the file chooser (`page.waitForEvent('filechooser')`) after New restores both cells and their displays.
  - Opening a file containing `not json`, one containing `{"a":1}`, and one with `formatVersion: 2` each shows the matching `FileFormatError` message, and the cells and file name stay as they were.
  - Reloading the page after typing restores the cells and shows the restore notice; after Cmd+S and reload, the page starts with the saved notebook not restored (autosave cleared → one empty cell).
  - New with unsaved changes triggers a confirm dialog; dismissing it keeps the cells.

- [ ] **Step 2: Run** `npm run e2e`. Expected: FAIL.

- [ ] **Step 3: Implement** `files.ts`, `autosave.ts`, the toolbar, dirty tracking, shortcuts and `beforeunload` in `app.ts`.

- [ ] **Step 4: Run** `npm run e2e`, `npm test`, `npm run typecheck`. Expected: all pass.

- [ ] **Step 5: Commit** `git commit -m "Phase 1b: open/save, unsaved changes and autosave (D017)"`.

- [ ] **Step 6: Update docs and commit.** `CELL_LANGUAGE.md` §8: add Backspace in an empty cell (delete it), arrow keys at a cell's edge (move between cells), Cmd+S / Shift+Cmd+S / Cmd+O. `TODO.md`: mark resolved the autosave-recovery item (silent restore with notice), the New/Open-with-unsaved-changes item (confirm), the menu/keyboard contents item (D023 lists), and on-cell error display. `PROJECT.md` Immediate Next Task: Phase 1b done; next is the owner's hands-on trial, then Phase 1c. `app/README.md`: `npm run serve`, `npm run e2e`, and the Chrome requirement. Commit `git commit -m "Docs: Phase 1b keys, files and status"`.
