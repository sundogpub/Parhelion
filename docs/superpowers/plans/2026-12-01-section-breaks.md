# Section Breaks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A section-break cell makes the cells below it start from scratch: nothing a student defined above it is visible, and the break is shown as an unmistakable bar with an optional title.

**Architecture:** A cell gains an optional `type`; a section break is a cell with `type: 'section'` whose source is its title. `evaluateNotebook` starts a fresh engine and a fresh scope at each break, so no state crosses it. The UI shows a section cell with a new `SectionView` (a plain text input inside a bar), and the app adds breaks from a toolbar button and Ctrl+Shift+Enter.

**Tech Stack:** TypeScript, Compute Engine `0.148.0`, MathLive `0.111.0`, Node's test runner, Playwright (E2E). No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-01-section-breaks-design.md` (approved by the owner 2026-12-01).

## Global Constraints

- No new dependencies; versions stay pinned.
- Layers: `src/notebook` and `src/eval` stay free of DOM code; only `src/ui` and `src/main.ts` touch the DOM.
- Nothing crosses a break: evaluation keeps no memory of earlier sections, not even to choose a message (owner).
- Message wording, exactly:
  - below at least one break: `v is not defined in this section` and `v is not defined in this section: its latest definition has an error`;
  - above any break: unchanged (`v is not defined`, `v is not defined: its latest definition has an error`);
  - calls are unchanged everywhere: `f is not a function. For a product, use f*(…)`.
- Reminder line text, exactly: `Starts fresh. Nothing defined above is used here.` Placeholder for an empty title: `New section`. Mark: `⟲`.
- File format stays `formatVersion: 1`. No migration code (no legacy files exist).
- In memory, `type` is present only on section cells (`{ id, source, type: 'section' }`); a math cell has no `type`. On disk every cell has `type` (`"math"` or `"section"`).

## Review Focus

1. **Deleting a break merges two sections.** Definitions that were legal in separate sections may now collide (`f(x):x` in both → the lower one becomes `function-redefined`; `a:1` used by a function above, `a:2` below → `variable-used-by-function`). Expected: the lower cell shows that error immediately after the break is removed. Test in Task 3 (E2E).
2. **Breaks in odd places:** a break as the first cell, as the last cell, two breaks in a row, a section with no math cells. Expected: no errors from the breaks themselves, and the "in this section" wording only below a break. Test in Task 2.
3. **Subscripts after a break** (`n:2` above, `x_{n}:5` below). Expected: the subscript error for an undefined `n`, never the old value. Test in Task 2.
4. **Ctrl+Shift+Enter while typing in a math field and while in a title.** Expected: a break is added below the current cell in both cases, and MathLive does not also act on the key. Test in Task 3.
5. **Title edits count as changes:** typing in a title marks the notebook unsaved, survives Save/Open, and a title such as `x:3` is never evaluated. Test in Tasks 1 (file round trip, never evaluated) and 3 (unsaved marker).

---

### Task 1: Cell type in the model and the file format

**Files:**
- Modify: `app/src/notebook/model.ts`
- Modify: `app/src/notebook/file-format.ts`
- Test: `app/test/model.test.ts`, `app/test/file-format.test.ts`

**Interfaces:**
- Produces:
  - `export type CellType = 'math' | 'section'` in `model.ts`.
  - `export interface Cell { id: string; source: string; type?: 'section' }` (absent = math).
  - `export const cellType = (c: Cell): CellType => c.type ?? 'math'`.
  - `insertCellAfter(nb, afterId, nextId, source = '', type: CellType = 'math'): { notebook; id }`; the new cell has `type: 'section'` only for sections.
  - `updateCell(nb, id, source)` keeps the cell's `type`.
  - `serializeNotebook` writes each cell as `{ id, type, source }` with `type` `"math"` or `"section"`.
  - `parseNotebookFile`: `type` missing or `"math"` → math cell (no `type` in memory); `"section"` → section cell; anything else → `FileFormatError('not-a-notebook')`.

- [ ] **Step 1: Write the failing tests**

In `test/model.test.ts`:
```ts
test('insertCellAfter can add a section cell; updateCell keeps the type', () => {
  const { notebook, id } = insertCellAfter(nb3, 'a', counter(), 'Part 2', 'section');
  assert.deepEqual(notebook.cells[1], { id, source: 'Part 2', type: 'section' });
  assert.deepEqual(updateCell(notebook, id, 'Part B').cells[1], { id, source: 'Part B', type: 'section' });
  assert.equal('type' in insertCellAfter(nb3, 'a', counter()).notebook.cells[1], false); // math cells carry no type
});
```
In `test/file-format.test.ts`, change the existing `serialize writes exactly the D017 header and the cells` assertion on `json.cells` to `nb.cells.map((c) => ({ id: c.id, type: 'math', source: c.source }))`, and add:
```ts
test('section cells round-trip; every cell is written with its type', () => {
  const withSection: Notebook = { cells: [{ id: 'a', source: 'x\\coloneq3' }, { id: 's', source: 'Part 2', type: 'section' }] };
  const json = JSON.parse(serializeNotebook(withSection));
  assert.deepEqual(json.cells.map((c: { type: string }) => c.type), ['math', 'section']);
  assert.deepEqual(parseNotebookFile(serializeNotebook(withSection), counter()).notebook, withSection);
});

test('a cell without type is math; an unknown type is not a notebook', () => {
  assert.deepEqual(parseNotebookFile(file({ cells: [{ id: 'a', source: 'x' }] }), counter()).notebook.cells, [{ id: 'a', source: 'x' }]);
  assertFileError(file({ cells: [{ id: 'a', type: 'markdown', source: 'x' }] }), 'not-a-notebook');
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd app && node --test test/model.test.ts test/file-format.test.ts`
Expected: FAIL (the 5-argument `insertCellAfter` is ignored, cells are written without `type`, `markdown` is accepted).

- [ ] **Step 3: Implement** the Interfaces above in `model.ts` and `file-format.ts`. Update the header comments (cells now store a type as well as the source).

- [ ] **Step 4: Run to verify they pass, plus the whole suite and typecheck**

Run: `cd app && npm test && npm run typecheck`
Expected: all pass, typecheck clean.

- [ ] **Step 5: Commit**

```bash
git add app/src/notebook app/test/model.test.ts app/test/file-format.test.ts
git commit -m "Section breaks: cell type in the model and file format"
```

---

### Task 2: Evaluation starts fresh at each break

**Files:**
- Modify: `app/src/eval/evaluate.ts`
- Test: `app/test/sections.test.ts` (new)

**Interfaces:**
- Consumes: `CellType`, `Cell.type` from Task 1.
- Produces:
  - `CellSource` becomes `{ id: string; source: string; type?: 'section' }` (a `Cell` is a `CellSource`).
  - `CellResult.kind` becomes `CellKind | 'invalid' | 'section'`. A section cell's result is `{ id, kind: 'section', diagnostics: [], defines: [], references: [] }`; its title is never parsed.
  - At each section cell, evaluation continues with a fresh `createEngine()`, a fresh `Scope`, and an `evalIndex` closed over those. Cells below at least one break get the "in this section" wording (Global Constraints) for `undefined-symbol`, including the broken-call variant.

- [ ] **Step 1: Write the failing tests** in `test/sections.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNotebook, type CellResult } from '../src/eval/evaluate.ts';

type C = string | { section: string };
const run = (...cells: C[]): CellResult[] => evaluateNotebook(cells.map((c, i) =>
  typeof c === 'string' ? { id: `c${i}`, source: c } : { id: `c${i}`, source: c.section, type: 'section' as const }));
const msgs = (r: CellResult): string[] => [...r.diagnostics.map((d) => d.message), ...(r.error ? [r.error.message] : [])];
const BREAK = { section: 'Part 2' };

test('nothing defined above a break is visible below it', () => {
  const r = run('a\\coloneq3', BREAK, 'a=');
  assert.equal(r[1].kind, 'section');
  assert.deepEqual(msgs(r[1]), []);
  assert.deepEqual(msgs(r[2]), ['a is not defined in this section']);
});

test('names can be defined again after a break, functions included (D026/D027 per section)', () => {
  const r = run('a\\coloneq1', 'f\\left(x\\right)\\coloneq a\\cdot x', BREAK,
                'a\\coloneq2', 'f\\left(x\\right)\\coloneq x+a', 'f\\left(1\\right)=');
  for (const c of r) assert.deepEqual(msgs(c), [], c.id);
  assert.equal(r[5].displayLatex, 'f\\left(1\\right)=3');
});

test('above any break the wording is unchanged; broken definitions say "in this section" below a break', () => {
  assert.deepEqual(msgs(run('b=')[0]), ['b is not defined']);
  const r = run(BREAK, 'b\\coloneq\\frac{', 'b=');
  assert.deepEqual(msgs(r[2]), ['b is not defined in this section: its latest definition has an error']);
});

test('a call to a function from an earlier section is "not a function" (owner: calls unchanged)', () => {
  const r = run('f\\left(x\\right)\\coloneq x', BREAK, 'f\\left(2\\right)=');
  assert.deepEqual(msgs(r[2]), ['f is not a function. For a product, use f*(…)']);
});

test('breaks first, last, twice in a row, and with an empty title are harmless', () => {
  const r = run({ section: '' }, 'a\\coloneq1', BREAK, BREAK, 'a\\coloneq2', 'a=', { section: 'end' });
  for (const c of r) assert.deepEqual(msgs(c), [], c.id);
  assert.equal(r[5].displayLatex, 'a=2');
});

test('a title is never evaluated', () => {
  const r = run({ section: 'x\\coloneq3' }, 'x=');
  assert.deepEqual(msgs(r[1]), ['x is not defined in this section']);
});

test('subscripts after a break do not see names from above it', () => {
  const r = run('n\\coloneq2', BREAK, 'x_{n}\\coloneq5');
  assert.equal(r[2].kind, 'invalid');
  assert.equal(r[2].error?.code, 'subscript-undefined');
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd app && node --test test/sections.test.ts`
Expected: FAIL (the section's title is parsed as math, names from above remain visible, wording lacks "in this section").

- [ ] **Step 3: Implement** in `evaluate.ts`: move the engine, scope and `evalIndex` set-up into a helper that returns a fresh set; in `evaluateNotebook`, on a section cell push the section result, replace the set, and mark that later cells are below a break; pass that flag to the `undefinedSymbol` diagnostic. Update the file's header comment (replay is per section).

- [ ] **Step 4: Run to verify they pass, plus the whole suite and typecheck**

Run: `cd app && npm test && npm run typecheck`
Expected: all pass, typecheck clean.

- [ ] **Step 5: Commit**

```bash
git add app/src/eval/evaluate.ts app/test/sections.test.ts
git commit -m "Section breaks: evaluation starts fresh at each break"
```

---

### Task 3: Section bar in the browser

**Files:**
- Create: `app/src/ui/section-view.ts`
- Modify: `app/src/ui/cell-view.ts`, `app/src/ui/app.ts`, `app/src/main.ts`, `app/web/index.html`
- Modify: `app/e2e/harness.ts`
- Test: `app/e2e/sections.test.ts` (new)

**Interfaces:**
- Consumes: Task 1 model (`insertCellAfter(..., type)`, `cellType`), Task 2 results (`kind: 'section'`).
- Produces:
  - `CellHandlers` gains `onFocus(id: string): void`; both views call it when they gain focus. The app keeps the id of the last focused cell (`current`), which survives a click on the toolbar.
  - `CellView` gains `blur(): void` (blurs its field). `insertAfter` calls `blur()` on the previous view, whatever its type.
  - `class SectionView` in `section-view.ts`, constructed as `new SectionView(cell, handlers)`, with `id`, `root`, `focus(at: 'start' | 'end'): Promise<void>`, `blur()`, `show(result)` (no-op), `isMounted` (always `true`) and `inLatexMode` (always `false`), so the app treats both views alike through `type View = CellView | SectionView`. Typing-hold and key-replay in `insertAfter` apply only when the new view is a `CellView`.
  - DOM: `root` is `div.cell.section` with `data-id`; inside it `span.mark` (`⟲`, `title` = the reminder text), `input.title` (`type="text"`, `placeholder="New section"`, value = source), and `div.reminder` with the reminder text. CSS shows `.reminder` only while `.cell.section:focus-within`. The bar has a heavy rule above and below (a 3px solid border in `var(--ink)` is acceptable) and spans the cell column.
  - Keys in the title: `input` → `onInput(id, value)`. `keydown` → `onKey(id, e)` (the app's existing Enter and Backspace-on-empty handling then works unchanged). ArrowUp/ArrowDown → `onMoveOut` `'upward'`/`'downward'`; ArrowLeft at caret 0 → `'backward'`; ArrowRight at the end → `'forward'`; each with `preventDefault`.
  - `NotebookApp.insertSection(): void`: adds a break after `current` (or after the last cell if `current` is null or gone) and focuses its title. `onGlobalKey`: Ctrl+Shift+Enter (`e.ctrlKey && e.shiftKey && e.key === 'Enter'`, on every platform) → `preventDefault`, `stopPropagation`, `insertSection()`.
  - Toolbar: `<button id="new-section" type="button" title="New section (⌃⇧Enter)">New section</button>` after Save As, wired in `main.ts`.
  - `window.__load` accepts `(string | { section: string })[]`; harness `loadSources(page, list: (string | { section: string })[])`. Harness `focusCell` clicks `.slot` or, for a section, `input.title`.

- [ ] **Step 1: Write the failing E2E tests** in `e2e/sections.test.ts` (same set-up as `e2e/functions.test.ts`). Each test loads its own notebook. Section-cell helpers in the test file: `title(i)` = the value of cell i's `input.title`; `reminderVisible(i)` = whether cell i's `.reminder` is visible.

  - `Ctrl+Shift+Enter in a math cell adds a section below it, cursor in its title`: load `['a\\coloneq3']`; focus cell 0; press `Control+Shift+Enter`; wait for focus on cell 1; type `Part 2`. Assert `sources` = `['a\\coloneq3', 'Part 2']`, cell 1 has class `section`, cell 0's source unchanged (MathLive did not act on the key), `reminderVisible(1)` true.
  - `Enter in a title adds a math cell; a name from above is "not defined in this section"`: load `['a\\coloneq3', { section: 'Part 2' }]`; focus cell 1; press Enter; type `a=`; click outside. Assert `message(page, 2)` = `a is not defined in this section`; `reminderVisible(1)` false once nothing in it is focused.
  - `the toolbar button adds a section after the last focused cell`: load `['x\\coloneq1', 'y\\coloneq2']`; focus cell 0; click `#new-section`. Assert cell 1 is a section with focus and `sources` has 3 entries with the section second.
  - `Ctrl+Shift+Enter in a title adds another section below it`: load `[{ section: 'A' }]`; focus cell 0; press `Control+Shift+Enter`. Assert two section cells.
  - `Backspace in an empty title removes the break, and merged definitions now collide`: load `['f\\left(x\\right)\\coloneq x', { section: '' }, 'f\\left(x\\right)\\coloneq2\\cdot x']`; message of cell 2 is `''`; focus cell 1; press Backspace. Assert 2 cells remain and `message(page, 1)` = `f is already defined as a function above. Edit that definition instead.`
  - `arrows move between a title and its neighbours`: load `['x\\coloneq1', { section: 'T' }, 'y\\coloneq2']`; focus cell 1; ArrowDown → focus cell 2; ArrowUp → focus cell 1; ArrowUp → focus cell 0.
  - `editing a title marks the notebook unsaved`: load `[{ section: 'T' }]` (a load is clean); type `x` into the title; assert `#file-name` ends with ` •`.

- [ ] **Step 2: Run to verify they fail**

Run: `cd app && node --test e2e/sections.test.ts`
Expected: FAIL (no section view, no key, no button; `__load` rejects objects).

- [ ] **Step 3: Implement** the Interfaces above: `section-view.ts`; `onFocus`/`blur` in `cell-view.ts`; in `app.ts`, the `View` type, `current`, `render`/`insertAfter` choosing the view by `cellType`, `insertSection`, the Ctrl+Shift+Enter branch in `onGlobalKey`; the button and CSS in `index.html`; the button wiring and `__load` in `main.ts`; the harness changes.

- [ ] **Step 4: Run to verify they pass, plus every suite and typecheck**

Run: `cd app && npm run typecheck && npm test && npm run e2e`
Expected: typecheck clean; unit and E2E suites all pass (E2E count = 29 + the new tests).

- [ ] **Step 5: Commit**

```bash
git add app/src/ui app/src/main.ts app/web/index.html app/e2e
git commit -m "Section breaks: section bar, toolbar button and Ctrl+Shift+Enter"
```

---

### Task 4: Documentation

**Files:**
- Modify: `DECISIONS.md`, `CELL_LANGUAGE.md`, `TODO.md`, `PROJECT.md`

- [ ] **Step 1: Record D029** in `DECISIONS.md`, following the file's template: section breaks start a fresh scope; nothing carries across (owner); message wording (variables "in this section" below a break; calls unchanged, owner's choice for simplicity); the cell `type` field on disk (`math` | `section`, `formatVersion` 1, no migration since no legacy files exist); key Ctrl+Shift+Enter and the toolbar button; reminder line shown while selected rather than on a timer. Link the spec.

- [ ] **Step 2: Update `CELL_LANGUAGE.md`:** §1 (a notebook is divided into sections by section-break cells), §2 (the section-break cell: a title, never evaluated), §7 (the two "in this section" rows; note that calls keep "not a function"), §8 (Ctrl+Shift+Enter; Enter, Backspace and arrows in a title), §9 (D026 and D027 apply per section).

- [ ] **Step 3: Update `TODO.md`:** close the "clear" item (point to D029); add a future idea "named blocks of common definitions that a section can import" (owner, 2026-12-01); close the e/i-as-function-names question (ordinary names since D028; owner sees no reason for special handling); in the cell-types item, note that the `type` field now exists and that a Markdown or text type would add a value to it. Update `PROJECT.md` Immediate Next Task.

- [ ] **Step 4: Verify nothing else changed behaviour**

Run: `cd app && npm test`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add DECISIONS.md CELL_LANGUAGE.md TODO.md PROJECT.md
git commit -m "D029: section breaks; docs"
```
