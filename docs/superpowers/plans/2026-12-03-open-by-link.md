# Open a Notebook by Link — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `?open=<path or https URL>` opens Parhelion with that notebook loaded, with clear failure dialogs and the safety guards of the design.

**Architecture:** A pure platform module (`open-link.ts`) resolves and vets the link, fetches with a size cap and classifies failures; `NotebookApp` gains a start path that restores the tab's own autosave or opens the fetched text through the same code as Open; a small dialog module renders failures. The math-cell styling guard is decided by a browser probe first.

**Tech Stack:** TypeScript, MathLive 0.111.0, node:test, Playwright-core driving Chrome (e2e).

**Spec:** `docs/superpowers/specs/2026-12-03-open-by-link-design.md`

## Global Constraints

- Accept only `https:` URLs and paths on the Parhelion site; `http:` only when the page itself is served over `http:` (the e2e and dev servers). Everything else is refused.
- Other sites are fetched with `credentials: 'omit'`; the Parhelion site with `'same-origin'`.
- Size limit 20 MB (`20_000_000` bytes), from `Content-Length` when present and from the text received.
- A link never adopts autosaved work from a closed tab.
- No dependency changes; versions stay pinned.
- Failure copy is exactly the spec's wording (Task 1 lists it).
- Comments follow the code base: short, explaining why, citing D041.

## Review Focus

1. An external URL that has its own `?…&…` query, pasted unencoded: the browser splits it at `&`, which the app cannot undo. Encoded URLs work and a URL's own `#fragment` is ignored. → Task 1 test "keeps the URL's own fragment out"; Task 4 uses an encoded URL; Task 6 Step 3 tells link authors to encode URLs that have their own query.
2. The user starts typing while the file is still arriving: nothing typed is lost or merged. → Task 3 makes the cells inert while fetching; Task 4 test "cells are inert while opening".
3. A link to a module file (`.smmod`): opens as Open does (as a notebook to edit). → Task 4 test.
4. A notebook from a newer app version: its own message ("newer format"), not "not a Parhelion notebook". → Task 1 test.
5. A link whose path ends in `/` or has no file name: the title and download name fall back to `notebook.smnb`. → Task 1 test.

---

### Task 0: Make the end-to-end tests run on this machine

The e2e tests are skipped when Chrome is missing (`e2e/harness.ts`, `CHROME_PATH`, default is the macOS path). This server has no Chrome.

- [ ] **Step 1:** In `app/`, run `npx playwright-core install chromium` (downloads into `~/.cache/ms-playwright`, no root).
- [ ] **Step 2:** Find the binary: `ls ~/.cache/ms-playwright/chromium-*/chrome-linux*/chrome`. Run `CHROME_PATH=<that path> npm run e2e`.
  Expected: the existing e2e suite runs (not skipped) and passes. If Chromium fails to start for missing system libraries, stop and ask the owner (installing them needs `sudo`). Do not commit anything in this task.
- [ ] **Step 3:** Add one line to `app/README.md` (or the e2e section of it, wherever `CHROME_PATH` is described; else under a new "End-to-end tests" heading): how to run e2e on Linux with a Playwright-downloaded Chromium. Commit.

### Task 1: Link resolution, fetching and failure messages

**Files:**
- Create: `app/src/platform/open-link.ts`
- Test: `app/test/open-link.test.ts`

**Interfaces (Produces):**
```ts
export const LINK_SIZE_LIMIT = 20_000_000;
export interface Link { url: URL; sameSite: boolean; host: string; fileName: string }
export function resolveLink(param: string, page: URL): Link | null;
export type LinkFailure =
  | { kind: 'bad-link' } | { kind: 'offline' } | { kind: 'blocked' } | { kind: 'unreachable' }
  | { kind: 'http'; status: number } | { kind: 'too-large'; bytes: number }
  | { kind: 'not-notebook' } | { kind: 'format'; message: string };
export function fetchLink(link: Link, fetchFn: typeof fetch, online: boolean): Promise<{ text: string } | LinkFailure>;
export interface FailureMessage { heading: string; body: string; download: boolean }
export function failureMessage(f: LinkFailure, link: Link | null): FailureMessage;
```
- `host`: `url.host` for another site, the words `Parhelion's own site` for the same origin.
- `fileName`: last path segment, percent-decoded (raw if decoding fails), `notebook.smnb` if empty.
- `fetchLink`: a thrown fetch → `offline` if `!online`, else `unreachable` (same site) or `blocked` (other site). `response.ok` false → `http`. Too large → `too-large`. Never throws.
- `not-notebook` and `format` are produced by the caller (Task 3) from `FileFormatError`; they live here so all copy is in one place.

- [ ] **Step 1: Write the failing tests** in `app/test/open-link.test.ts`, with `page = new URL('https://parhelion.sdplearning.com/')`:
  - `resolveLink('help/plotting.smnb', page)`: `sameSite` true, `url.href` `https://parhelion.sdplearning.com/help/plotting.smnb`, `host` `Parhelion's own site`, `fileName` `plotting.smnb`.
  - `resolveLink('https://coursesite.edu/physics101/hw3.smnb', page)`: `sameSite` false, `host` `coursesite.edu`, `fileName` `hw3.smnb`.
  - `resolveLink('https://coursesite.edu/a%20b.smnb', page).fileName` is `a b.smnb`; `.../dir/` gives `notebook.smnb`.
  - keeps the URL's own fragment out: `resolveLink('https://x.edu/hw.smnb#part2', page).fileName` is `hw.smnb`.
  - refused (null): `http://coursesite.edu/hw.smnb`, `data:application/json,{}`, `javascript:alert(1)`, `blob:https://x/1`, `file:///tmp/a.smnb`.
  - `http:` accepted when the page is `http://127.0.0.1:8000/web/index.html`.
  - `fetchLink` with fake fetches (use `new Response(...)`): ok text → `{ text }`; status 404 → `{ kind: 'http', status: 404 }`; `Content-Length: 20000001` → `{ kind: 'too-large', bytes: 20000001 }` without reading the body; a body of 20 000 001 characters and no length header → `too-large`; a rejecting fetch with `online=false` → `offline`, same site → `unreachable`, other site → `blocked`.
  - `fetchLink` passes `credentials: 'omit'` for another site and `'same-origin'` for the same site (record the init the fake receives).
  - `failureMessage` copy, exactly:
    - `bad-link`: heading `This link does not point to a notebook Parhelion can open.`, body `''`, download false.
    - `blocked` (coursesite.edu): heading `coursesite.edu does not allow this notebook to be opened directly from a link.`, body `This is a setting of that website, not a problem with Parhelion.`, download true.
    - `http` 404 other site: heading `coursesite.edu has no notebook at this link (error 404).`, body `The link may be mistyped or out of date. Ask whoever gave it to you for a new one.`; same site: heading starts `Parhelion's own site has no notebook at this link`.
    - `not-notebook`: heading `The file at this link is not a Parhelion notebook.`, body `Ask whoever gave you the link to check it.`
    - `format` (message M): heading M, body `''`.
    - `offline`: heading `You appear to be offline, so the notebook could not be fetched.`, body `Reconnect, then reload this page.`
    - `unreachable`: heading `Parhelion's own site could not be reached.`, body `Try again later.`
    - `too-large` 23 456 789 bytes: heading `This notebook is too large to open from a link (23.5 MB; the limit is 20 MB).`, body `''`.
- [ ] **Step 2:** `cd app && node --test test/open-link.test.ts` — FAIL (module not found).
- [ ] **Step 3:** Implement `app/src/platform/open-link.ts` per the Interfaces. MB shown as `(bytes / 1e6).toFixed(1)`.
- [ ] **Step 4:** `node --test test/open-link.test.ts` — PASS; `npm run typecheck` — clean.
- [ ] **Step 5:** Commit `feat: resolve, fetch and explain notebook links (D041)`.

### Task 2: Autosave without adoption, and the notebook's source

**Files:** Modify `app/src/platform/autosave.ts`.

**Interfaces (Produces):**
```ts
export interface AutosaveEntry { text: string; name: string | null; saved: boolean; from?: string | null } // from: host shown in "Opened from …"
export interface AutosaveStore { load(opts?: { adopt?: boolean }): Promise<AutosaveEntry | null>; write(entry: AutosaveEntry): WriteResult; clear(): void }
```
- `adopt` defaults to `true` (today's behaviour); `false` returns only the tab's own entry. `read()` keeps `from` when it is a string, else `null`.
- [ ] **Step 1:** Implement. This module touches `localStorage`, `sessionStorage` and Web Locks and has no unit tests; it is covered by Task 4's e2e tests (own entry restored on reload; orphan not adopted by a link, still adopted by a plain start).
- [ ] **Step 2:** `npm run typecheck && npm test` — clean, all pass.
- [ ] **Step 3:** Commit `feat: autosave can skip adopting closed tabs' work and records a notebook's source (D041)`.

### Task 3: Opening a link in the app

**Files:**
- Create: `app/src/ui/open-link-dialog.ts`
- Modify: `app/src/ui/app.ts` (constructor, `load`, `open`, `restoreAutosave`, `save`, `updateAutosave`, `Chrome`, `AppOptions`), `app/src/main.ts`, `app/web/index.html`

**Interfaces:**
- Consumes: Task 1 (`resolveLink`, `fetchLink`, `failureMessage`, `Link`), Task 2 (`load({ adopt })`, `from`).
- Produces:
  - `AppOptions.link?: Link | 'bad-link' | null` — `main.ts` computes it from `new URLSearchParams(location.search).get('open')`: absent → `null`; present but `resolveLink` gives null → `'bad-link'`.
  - `Chrome.source: HTMLElement` (`<p id="source" hidden>` directly after `</header>`), `Chrome.linkFailure: HTMLDialogElement` (`<dialog id="link-failure" aria-label="Could not open the link">`).
  - `showLinkFailure(dialog: HTMLDialogElement, m: FailureMessage, link: Link | null, open: () => void): void` in `open-link-dialog.ts`: header (title = `m.heading`, ✕ close, same look as the modules dialog's `header`), `m.body` as a paragraph when non-empty; when `m.download`, an ordered list: `Download it:` + `<a href={link.url} download={link.fileName} target="_blank" rel="noopener">{fileName}</a>`, and `Click Open… and choose the file you downloaded.` followed by an **Open…** button that closes the dialog and calls `open`.

- [ ] **Step 1: Refactor** `open()`: move everything after the picker returns `file` into `private openText(text: string, name: string, handle: unknown | null): void`, which throws `FileFormatError` to its caller. `open()` keeps its own catch and status message. Run `npm test` and `CHROME_PATH=… npm run e2e` — all pass (no behaviour change). Commit `refactor: Open's parsing and notices in openText`.
- [ ] **Step 2: Start path.** Replace the constructor's `void this.restoreAutosave()` with `void this.start()`:
  - no link → `restoreAutosave()` exactly as today.
  - `'bad-link'` → `showLinkFailure(..., failureMessage({ kind: 'bad-link' }, null), null, () => void this.open())`.
  - a `Link` → `autosave.load({ adopt: false })`; an entry is restored as today (factor the restore body into `private restore(entry: AutosaveEntry)`, which also sets `this.from = entry.from ?? null`). Otherwise: `this.host.inert = true`, status `Opening ${link.fileName}…`, `fetchLink(link, fetch, navigator.onLine)`, then `inert = false` and status cleared; on text, `openText(text, link.fileName, null)` then `this.from = link.sameSite ? null : link.host`; `FileFormatError` with code `not-json`, `not-a-notebook` or `not-a-module` → `not-notebook`, any other code → `{ kind: 'format', message: e.message }`; failures → `showLinkFailure` with `() => void this.open()`.
- [ ] **Step 3: The source line.** Field `private from: string | null = null`. `load()` sets it to `null` (New, Open). A successful `save()` sets it to `null`. `updateAutosave()` writes `from: this.from`. A private `showSource()`, called from `render()` or wherever `updateTitle()` is called, sets `chrome.source.hidden = this.from === null` and its text to `Opened from ${this.from}`. Style it in `index.html` like the status line (muted, small), not as an error.
- [ ] **Step 4:** `main.ts`: compute `link` (above), pass it and the two new chrome elements. Add `#link-failure` styles next to `dialog#modules` (reuse its header styles).
- [ ] **Step 5:** `npm run typecheck && npm test` — clean, pass. Commit `feat: ?open= opens a notebook from a link, with failure dialogs and its source shown (D041)`.

### Task 4: End-to-end tests for links

**Files:** Create `app/e2e/open-link.test.ts`, fixtures `app/e2e/fixtures/linked.smnb` (cells `a\coloneq2`, `a=`, written once with `serializeNotebook`), `app/e2e/fixtures/not-a-notebook.smnb` (text `hello`).

Set-up: a `node:http` server on a random port (`127.0.0.1`) serving `/allowed.smnb` (the linked notebook, header `Access-Control-Allow-Origin: *`), `/blocked.smnb` (same body, no header), `/missing.smnb` (404). It is a different origin from the app's esbuild server. Each test calls `startApp(query)` itself, since the query differs (close it in `finally`). Links are relative to `/web/index.html`, so same-site fixtures are `../e2e/fixtures/…`; external URLs go in `encodeURIComponent`.

- [ ] **Step 1: Write the tests:**
  - same-site path `files=download&open=../e2e/fixtures/linked.smnb`: sources `['a\\coloneq2', 'a=']`, `a=` shows `a=2`, `#file-name` `linked.smnb`, `#source` hidden; Meta+S fires a download named `linked.smnb`.
  - external allowed URL (encoded): opens; `#source` text `Opened from 127.0.0.1:<port>`.
  - edits survive a reload: type into cell 0, reload, sources keep the edit, `#source` still shown; after Meta+S (download mode), `#source` hidden; open the link again, then New: `#source` hidden.
  - unedited link: reload fetches again (sources equal the fixture, status not "Restored…").
  - orphan: tab A (plain app) types `z:9` and closes; tab B opens a link: shows the linked notebook, not `z\coloneq9`; tab C (plain app) restores `z\coloneq9`.
  - failures, each checking `#link-failure[open]` and its `h2` text from Task 1: `/blocked.smnb` (and the dialog has an `a[download]` and an **Open…** button that fires a `filechooser` event when clicked; use `files=` default mode for this one), `/missing.smnb` (404), `../e2e/fixtures/not-a-notebook.smnb`, `open=data:application/json,%7B%7D` (bad link).
  - offline: `startApp(query, init)` with init script `Object.defineProperty(navigator, 'onLine', { get: () => false })` and the `/blocked.smnb` link → the offline heading (the fetch fails as blocked, and the browser reports offline).
  - cells are inert while opening: serve `/slow.smnb` delayed 1 s; while waiting, `#cells` has `inert` and the status reads `Opening slow.smnb…`.
  - a module link: `open=../e2e/fixtures/si-extras.smmod` opens it as a notebook, title `si-extras.smnb`.
- [ ] **Step 2:** `CHROME_PATH=… node --test e2e/open-link.test.ts` — expect PASS (Task 3 is done); fix what fails.
- [ ] **Step 3:** Full `npm test` and `CHROME_PATH=… npm run e2e` — all pass. Commit `test: end-to-end tests for opening notebooks by link (D041)`.

### Task 5: The HTML-styling guard in math cells (probe first)

**Files:** Probe in `phase0/probes/` (disposable, per `CLAUDE.md`); finding in `FINDINGS.md` (next number, F042); code only if the probe says so.

- [ ] **Step 1: Probe.** A Playwright script in `phase0/probes/` (Chrome path from Task 0) loads the dev app (`npm run serve` in `app/`), uses `__load(['\\htmlStyle{position:fixed;top:0;left:0;width:100vw;height:100vh;background:red}{x}'])`, and records: does an element with that inline style exist in the page (including inside math-field shadow roots) with a bounding box covering the viewport, for the edit field, the result view (`x=` cell form), and a plot label (`plot(x, y, xlabel="…")` using the same LaTeX if labels accept LaTeX). Repeat for `\cssId`, `\class`, `\htmlData`. Then repeat with macros set on each math-field before its value (`mf.macros = { ...mf.macros, htmlStyle: { args: 2, def: '#2' }, cssId: { args: 2, def: '#2' }, class: { args: 2, def: '#2' }, htmlData: { args: 2, def: '#2' } }`) and with the same `macros` option passed to `convertLatexToMarkup`: is the style gone and the content still drawn?
- [ ] **Step 2: Record F042** with the probe and its results, following the template.
- [ ] **Step 3: Decide by the result:**
  - styles never reach the page → no code; F042 says so; the design's guard 5 is satisfied.
  - styles reach the page and the macros neutralize them → put the four macro definitions in one exported constant `SAFE_MACROS` in a new `app/src/ui/safe-latex.ts`; apply it to both math-fields in `cell-view.ts` (on `mount`, merged with existing macros), and pass `{ macros: SAFE_MACROS }` wherever `convertLatexToMarkup` is called (`plot-view.ts`, `notebook/markdown.ts` keeps its show-as-source rule as well). Add an e2e test in `app/e2e/open-link.test.ts`: a linked notebook containing the `\htmlStyle{position:fixed…}` cell leaves no element covering the viewport. Commit `fix: math cells and plot labels cannot style the page (D041, F042)`.
  - styles reach the page and the macros do not help → stop and bring F042 to the owner with the options; do not improvise.

### Task 6: Documentation and decision record

**Files:** `DECISIONS.md` (D041), `TODO.md`, `docs/notebooks-and-the-app.md`, `docs/deploying.md`, `CLAUDE.md`'s Phase 0 note only if the probe added a command.

- [ ] **Step 1:** D041 "Notebooks open from a link (`?open=`)": the decision (the spec's Behaviour and Safety sections, condensed), reason (owner, 2026-12-03: one-click opening for exercises and help), alternatives (relay; same-site only), revisit-if (instructors keep hitting hosts that refuse; accounts or a server arrive). Mark D017's "Revisit if … loading from a URL" as answered by D041.
- [ ] **Step 2:** `TODO.md`: change the item "Settle the file extension … and whether files should also open from a URL" to keep only the extension question, noting the URL half is decided in D041.
- [ ] **Step 3:** `docs/notebooks-and-the-app.md`: a short "Opening a notebook from a link" section: what the link looks like (an external URL with its own `?…&…` query must be encoded), that it is a copy saved to the user's own computer, that some sites refuse and what the user then does.
- [ ] **Step 4:** `docs/deploying.md`: "Hosting notebooks for links": help ships in the build; never put files in `/var/www/parhelion`; book exercises on `sdplearning.com` need `header /atmos-rad/hw/* Access-Control-Allow-Origin https://parhelion.sdplearning.com` in `sdplearning.caddy`, then validate and reload; hosts that work as they are (GitHub Pages, raw GitHub files).
- [ ] **Step 5:** Commit `docs: D041 open by link; hosting notebooks for links`.
