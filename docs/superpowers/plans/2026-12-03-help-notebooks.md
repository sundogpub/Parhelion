# Help Notebooks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Parhelion's documentation as notebooks: a tour and reference pages, opened from a Help menu, with Restore original for any notebook opened by a link.

**Architecture:** Each page is a readable source file in `app/help-src/`; `src/help/source.ts` converts source ⇄ notebook; `scripts/help.mjs` writes the notebooks into `web/help/` and `release/help/` during the build, and converts a notebook back to a source with `--from`. The Help menu is built from one list, `src/help/pages.ts`. A unit test evaluates every page headlessly and checks that only the marked cells show a problem.

**Tech Stack:** TypeScript (Node 24 type stripping), esbuild, node:test, playwright-core with Chrome/Chromium.

**Spec:** `docs/superpowers/specs/2026-12-03-help-notebooks-design.md`

## Global Constraints

- Help pages open by link, `?open=help/<file>.smnb`, in a new tab; never in the reader's tab.
- Restore original's confirmation reads exactly: `Discard your changes and restore the original?`
- Generated notebooks are not committed (`web/help/` ignored; `release/` is already ignored).
- `phase0/` is never imported. Dependency versions stay pinned.
- On this machine run e2e with `CHROME_PATH=$HOME/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome`.

## Review Focus

1. A page whose math source MathLive rewrites on load (the stored source differs from what the editor keeps): the reader's first keystroke would change unrelated text. Pinned by the e2e page check (Task 5).
2. Restore original after a reload that restored the reader's edits from autosave: must still ask, then fetch. Pinned in Task 4.
3. Restore original when the fetch fails (offline, 404): the failure dialog shows and the reader's notebook stays as it was. Pinned in Task 4.
4. A link from one help page to another that names a missing page. Pinned by the unit page check (Task 2).
5. The Help menu staying open over the notebook, or Settings and Help both open at once. Pinned in Task 3.

---

### Task 1: Source format converter

**Files:**
- Create: `app/src/help/source.ts`
- Test: `app/test/help-source.test.ts`

**Interfaces:**
- Produces: `parseHelpSource(text: string, nextId: IdFactory): { notebook: Notebook; expected: Set<string> }` (expected: ids of math cells that show a problem on purpose); `writeHelpSource(nb: Notebook, expected: ReadonlySet<string>): string`; `class HelpSourceError extends Error` (message names the line number or the cell).

The format, line based. A directive is a line starting with `%%`.

```
%% page origin=0          optional, first directive only: the notebook's index origin (0; 1 is the default and is never written)
%% markdown               the lines up to the next directive are one Markdown cell
%% raw                    the same, one raw-text cell
%% math                   each non-blank line up to the next directive is one math cell (its LaTeX source, as stored)
%% expect                 as %% math, and each of these cells shows an error or warning on purpose
%% try                    one empty math cell, for the reader to type into
%% section <title>        a section break with that title
```

Markdown and raw bodies: leading and trailing blank lines are dropped; inner lines are kept exactly. Anything before the first directive other than blank lines is an error. `writeHelpSource` groups consecutive math cells with the same expected status into one block, separates blocks with one blank line, ends with a newline, and throws `HelpSourceError` for what the format cannot hold: attachments, unit-table changes, modules, module info, a math source containing a newline, a text cell with a line starting `%%`, an empty Markdown or raw cell.

- [ ] **Step 1: Write the failing tests** in `test/help-source.test.ts`:
  - `parses each directive`: a source using all seven directives gives cells of types markdown, raw, math (×2 from one block), math with source `''` (try), section with its title, and `indexOrigin: 0`; `expected` holds exactly the ids of the `%% expect` cells.
  - `math block: one cell per non-blank line`: `'%% math\na\\coloneq2\n\na=\n'` → sources `['a\\coloneq2', 'a=']`.
  - `markdown keeps inner blank lines, trims outer`: body `'\n# T\n\npara\n\n'` → `'# T\n\npara'`.
  - `round trip source → notebook → source` is byte-identical for a canonical source (the fixture from the first test, written canonically).
  - `round trip notebook → source → notebook` keeps types, sources, titles, origin and expected marks (compare without ids).
  - `rejects`: text before the first directive; unknown directive; `%% page` not first; writing a notebook with attachments, units, modules, or a multi-line math source (each `assert.throws(..., HelpSourceError)`).
- [ ] **Step 2: Run** `cd app && node --test test/help-source.test.ts` — Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `src/help/source.ts` as specified.
- [ ] **Step 4: Run** the test and `npm run typecheck` — Expected: PASS, no type errors.
- [ ] **Step 5: Commit** `feat: help page source format (help notebooks)`.

### Task 2: Page list, build step, reverse converter, page checks

**Files:**
- Create: `app/src/help/pages.ts`, `app/scripts/help.mjs`, `app/help-src/tour.md` (a first short page: a heading, one definition, one display, one try), `app/test/help-pages.test.ts`
- Modify: `app/scripts/build.mjs` (development and release both run the help step), `.gitignore` (add `web/help/`)

**Interfaces:**
- Consumes: Task 1's `parseHelpSource`, `writeHelpSource`; `serializeNotebook`, `parseNotebookFile` (`src/notebook/file-format.ts`); `evaluateNotebook`, `defaultEnvironment` (`src/eval/evaluate.ts`).
- Produces: `HELP_PAGES: readonly { file: string; title: string; group: 'tour' | 'reference' | 'about' }[]` (file without extension, e.g. `'tour'`; the menu order); `buildHelp(srcDir: string, outDir: string): string[]` exported from `scripts/help.mjs` (writes `<outDir>/help/<file>.smnb` for each page, returns the files written; removes the old `help/` first); `problemCells(nb: Notebook): Set<string>` in `src/help/source.ts` (ids of math cells whose result has `error` or a non-empty `diagnostics`, evaluated with the notebook's origin).

- [ ] **Step 1: Write the failing tests** in `test/help-pages.test.ts`, looping over `HELP_PAGES`:
  - `every listed page has a source, and every source is listed` (compare `readdirSync('help-src')` with the list).
  - `<file>: only the marked cells show a problem`: `assert.deepEqual([...problemCells(nb)].sort(), [...expected].sort())`, with a message naming each unexpected cell's source and its error message.
  - `<file>: links to help pages name pages that exist`: every `?open=help/<name>.smnb` in a Markdown cell has `<name>` in `HELP_PAGES`.
  - `the tour is first and About is last`.
- [ ] **Step 2: Run** `node --test test/help-pages.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `pages.ts` (only `tour` and `about` for now; `help-src/about.md`: name, the version shown beside it in the header, MIT licence, Sundog Publishing), `problemCells`, `scripts/help.mjs` (CLI: no arguments → `buildHelp` into `web/`; `--from <file.smnb> [--to <file.md>]` → parse the notebook, mark `problemCells` as expected, print or write the source), and call `buildHelp` from `build.mjs` for `web/` and `release/`.
- [ ] **Step 4: Run** the unit tests, `node scripts/build.mjs`, `ls web/help`, and a reverse round trip: `node scripts/help.mjs --from web/help/tour.smnb | diff - help-src/tour.md` — Expected: PASS, two files, no diff.
- [ ] **Step 5: Commit** `feat: build help notebooks from sources; reverse converter`.

### Task 3: Help menu

**Files:**
- Modify: `app/web/index.html` (a `.help` span after `.settings`, same styles: `<button id="help" aria-haspopup="menu">Help</button><span id="help-menu" role="menu" hidden>`), `app/src/main.ts`
- Test: `app/e2e/help.test.ts`

**Interfaces:**
- Consumes: `HELP_PAGES`.
- Produces: menu items `button[data-help="<file>"]`, dividers between groups; a click calls `window.open(helpLink(file), '_blank')` where `helpLink(file: string, page = location.href): string` (in `src/help/pages.ts`) is the page's address without its query plus `?open=help/<file>.smnb`.

- [ ] **Step 1: Write the failing e2e tests:**
  - `Help lists every page in order`: item texts equal `HELP_PAGES.map(p => p.title)`.
  - `a Help item opens the page in a new tab`: `const [tab] = await Promise.all([page.context().waitForEvent('page'), click item 'tour'])`; the tab's URL ends with `?open=help/tour.smnb`; its first cell is Markdown; the original tab's notebook is unchanged.
  - `Help and Settings menus close`: opening Help closes Settings and the reverse; a click on the notebook closes Help.
  - Unit (in `test/help-pages.test.ts`): `helpLink('tour', 'https://x.org/app/?open=a.smnb')` → `'https://x.org/app/?open=help/tour.smnb'`.
- [ ] **Step 2: Run** `CHROME_PATH=… node --test e2e/help.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the e2e file, `test/help-pages.test.ts`, `e2e/menu.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** `feat: Help menu opens help pages in a new tab`.

### Task 4: Restore original

**Files:**
- Modify: `app/src/ui/app.ts` (the link flow in `start()` moves into `private async openLink(link: Link): Promise<void>`, used by `start()` and `restoreOriginal()`), `app/web/index.html` (`<button id="restore-original" type="button" hidden title="Get the original of this notebook from its link again">Restore original</button>` in the nav), `app/src/main.ts`
- Test: `app/e2e/help.test.ts`

**Interfaces:**
- Produces: `NotebookApp.restoreOriginal(): Promise<void>`; `Chrome.restore: HTMLButtonElement`.

Behaviour: a private `linked` flag is true while the tab shows the notebook its link opened: set after the link opens and when `start()` restores this tab's own autosave under the link; cleared by `load()` (New, Open) before a link open sets it again. The button's `hidden` follows the flag. `restoreOriginal()`: if not linked, return; if dirty and `!confirm('Discard your changes and restore the original?')`, return; then `openLink(link)` (same failure dialogs; on failure the notebook is left as it was).

- [ ] **Step 1: Write the failing e2e tests** (open `e2e/fixtures/linked.smnb` by a relative `?open=` as `e2e/open-link.test.ts` does):
  - `Restore original is hidden on a plain start and shown for a link`.
  - `after an edit it asks, and Cancel keeps the edit` (`tab.once('dialog', d => d.dismiss())`; message equals the constraint's text).
  - `after an edit, OK shows the original`: sources equal `['a\\coloneq2', 'a=']`.
  - `after a reload that restored edits, it still asks and restores`.
  - `hidden after New`.
  - `a failed fetch leaves the edits` (route the file to 404 with `tab.route` after load; the failure dialog opens; sources still edited).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `e2e/help.test.ts` and `e2e/open-link.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** `feat: Restore original for a notebook opened by a link`.

### Task 5: The tour and the first reference pages; the live page check

**Files:**
- Create: `app/help-src/math-entry.md`, `app/help-src/units.md`; rewrite `app/help-src/tour.md`
- Modify: `app/src/help/pages.ts`, `app/e2e/help.test.ts`

Content rules for every page: written for a student or instructor new to Parhelion; short paragraphs; each feature as explanation → working example → **Try this** (a Markdown cell starting `**Try this:**`, then a `%% math` cell to change or a `%% try` cell). Keys as both Mac and Windows/Linux (Option/Alt). Facts come from `CELL_LANGUAGE.md`, the D-entries it cites, `app/src/ui/keys.ts`, and the app itself, never memory. Each reference page opens with what it covers and ends with links to related pages.

- Tour (~10 minutes): define with units, show with `=`, show in other units, change a value and see results update, a function, a plot, a Markdown note, saving (and that the help copy is theirs to change; Restore original), then links to every reference page.
- Math entry: `:` definitions, `=` display and display in units, bold `=` comparison (Ctrl+=), expressions, names (one name per run of letters, case), no implied multiplication (`*`), Greek (backslash; Option/Alt chords), `e`/`i`/π, Δ names, named subscripts (`.`), comments (`#`), number display (4 significant figures), order of cells and redefinition warning, cell editing keys.
- Units: full names, symbols and defaults, Settings › Units…, result units chosen by dimension, unit errors.

- [ ] **Step 1: Write the e2e page check** in `e2e/help.test.ts`: for each page in `HELP_PAGES`, open `?open=help/<file>.smnb` in a new tab and assert the editor's sources (harness `sources`) equal the generated notebook's math sources, and no failure dialog is open.
- [ ] **Step 2: Write the pages;** run `node scripts/build.mjs && node --test test/help-pages.test.ts` until it passes, fixing a page (never the check) when a cell shows an unexpected problem.
- [ ] **Step 3: Run** the e2e page check — Expected: PASS. Look at each page in the browser (screenshot) for layout.
- [ ] **Step 4: Commit** `docs: help tour, math entry and units pages`.

### Task 6: The remaining reference pages

**Files:**
- Create in `app/help-src/`: `functions.md`, `sections.md`, `text-cells.md`, `vectors.md`, `plotting.md`, `files.md`, `keys.md`, `messages.md`
- Modify: `app/src/help/pages.ts`

Coverage: Functions (D024, D026, D027, D034, upright names, built-in functions, element-wise use). Sections (D029). Text cells (D030: raw, Markdown, math in Markdown, images, links). Vectors and matrices (D038: entry, Ctrl+M, Alt+Enter/Alt+Tab, indices, origin setting, ×, operations). Plotting (D039: `linspace`, `plot(x, y1, …)`, labels and options as implemented in `src/eval/plot.ts`). Files (New, Open, Save, Save As, download mode, autosave and Restored work, print, opening by link and the "Opened from" line, Restore original, modules: Save as module…, Use module…, Settings › Modules…, URLs). Keyboard shortcuts (every binding in `keys.ts` and `cell-view.ts`/`app.ts` key handlers, one table). Messages (every `ErrorCode` and `DiagnosticCode` message, with an `%% expect` example each where one can be shown).

- [ ] **Step 1: Write the pages,** running `node scripts/build.mjs && node --test test/help-pages.test.ts` after each.
- [ ] **Step 2: Run** the full suites: `npm test`, `npm run typecheck`, `CHROME_PATH=… npm run e2e` — Expected: all PASS.
- [ ] **Step 3: Commit** `docs: help reference pages`.

### Task 7: Decision and docs

**Files:** `DECISIONS.md` (D042, template of D041), `docs/deploying.md` (help is generated into the build from `app/help-src/`), `docs/notebooks-and-the-app.md` (Restore original; editing help sources and `scripts/help.mjs --from`), `PROJECT.md` (progress line).

- [ ] **Step 1: Write the entries.**
- [ ] **Step 2: Commit** `docs: D042 help notebooks`.
