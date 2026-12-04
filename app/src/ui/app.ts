// The notebook UI: renders the model as cell views, re-evaluates the whole notebook on every change,
// and runs the file commands (New, Open, Save, Save As) with unsaved-change tracking and autosave (D017).
import { newNotebook, updateCell, insertCellAfter, deleteCell, setCellType, cellType, attachmentName, addAttachment, type Cell, type CellType, type IdFactory,
         type Notebook } from '../notebook/model.ts';
import { serializeNotebook, parseNotebookFile, FileFormatError } from '../notebook/file-format.ts';
import { evaluateNotebook, defaultEnvironment, tableEnvironment, type Environment } from '../eval/evaluate.ts';
import { evaluateUnitTable, NO_CHANGES, type UnitLayer } from '../eval/unit-table.ts';
import { evaluateEnvironment } from '../eval/modules.ts';
import { parseModuleFile, buildModule, notebookFromModule, newModuleId, serializeModule, MODULE_NAME, MODULE_FORMAT } from '../notebook/module-file.ts';
import { askModuleName, showProblems } from './modules-dialog.ts';
import { resolveModules } from '../notebook/resolve-modules.ts';
import type { ModuleLibrary } from '../platform/module-library.ts';
import type { ModuleFile, ModuleInfo, ModuleRef } from '../notebook/model.ts';
import type { FileAccess } from '../platform/files.ts';
import type { AutosaveEntry, AutosaveStore, WriteResult } from '../platform/autosave.ts';
import { fetchLink, failureMessage, type Link, type LinkFailure } from '../platform/open-link.ts';
import { showLinkFailure } from './open-link-dialog.ts';
import { CellView, type CellHandlers, type MoveDirection } from './cell-view.ts';
import { SectionView } from './section-view.ts';
import { TextView } from './text-view.ts';
import { prepareImage, IMAGE_TYPES } from './images.ts';
import { SETTINGS } from '../settings.ts';
import { EvalScheduler } from './scheduler.ts';

type View = CellView | SectionView | TextView; // a math cell, a section break (D029), or a raw or Markdown cell (D030)
function viewFor(cell: Cell, handlers: CellHandlers): View {
  const type = cellType(cell);
  if (type === 'section') return new SectionView(cell, handlers);
  if (type === 'raw' || type === 'markdown') return new TextView(cell, handlers);
  return new CellView(cell, handlers);
}

// link: the notebook named by ?open= (D041); 'bad-link' when that is not a link Parhelion opens.
export interface AppOptions { nextId: IdFactory; files: FileAccess; autosave: AutosaveStore; library: ModuleLibrary;
  link?: Link | 'bad-link' | null }
// The toolbar elements the app writes to; cellType is the Cell menu, insertImage the "Insert image…" button (D030).
// moduleProblems: the dialog listing why Save as module… was refused (D033). source: the "Opened from …" line and
// linkFailure: the dialog for a link that cannot be opened (D041).
export interface Chrome { fileName: HTMLElement; status: HTMLElement; cellType: HTMLSelectElement; insertImage: HTMLButtonElement;
  moduleProblems: HTMLDialogElement; source: HTMLElement; linkFailure: HTMLDialogElement;
  restore: HTMLButtonElement }

const DEFAULT_NAME = 'notebook.smnb';

const isModuleText = (text: string): boolean => {
  try { return (JSON.parse(text) as { format?: unknown } | null)?.format === MODULE_FORMAT; } catch { return false; }
};
const RESTORED = 'Restored unsaved work from your last session.';
const TOO_LARGE = 'This notebook is too large for crash protection. Save it to keep your changes.';
const UNITS_CHANGED = "The app's default units have changed since this notebook was saved. Results may differ.";

export class NotebookApp {
  private nb: Notebook;
  private fileName: string | null = null;
  private handle: unknown | null = null;
  // The other site this notebook was opened from by a link, until it is saved or replaced (D041).
  private from: string | null = null;
  // The tab shows the notebook its link opened (or this tab's unsaved work on it), so Restore original can
  // fetch it again (D042). New and Open end that.
  private linked = false;
  private loads = 0; // counts New, Open, link and restore, so a link that arrives late never replaces what came meanwhile
  private savedText: string; // serialized notebook at the last New, Open or Save
  private saving = false;
  private savingModule = false;
  // A new cell whose field has not mounted yet, and the keys typed meanwhile (replayed into it).
  private pending: { view: CellView; keys: string[] } | null = null;
  private readonly views = new Map<string, View>();
  private current: string | null = null; // the last focused cell; survives a click on the toolbar
  // The unit table and modules, evaluated once per change of either (D031, D033).
  private env: { units: Notebook['units']; modules: Notebook['modules']; env: Environment } | null = null;
  // Modules as the notebook was opened, URL copies fetched since, and the list as last resolved (D033).
  private modulesOpened: readonly ModuleRef[] = [];
  private fetched = new Map<string, ModuleFile | 'failed'>();
  private modulesResolved: Notebook['modules'];
  private openNotices: string[] = [];   // shown in the status line with the module notices
  private moduleNotices: string[] = [];
  private readonly host: HTMLElement;
  private readonly chrome: Chrome;
  private readonly opts: AppOptions;
  private readonly handlers: CellHandlers = {
    onInput: (id, source) => this.onInput(id, source),
    onKey: (id, e) => this.onKey(id, e),
    onMoveOut: (id, direction) => this.onMoveOut(id, direction),
    onFocus: (id) => { this.current = id; this.updateMenu(); },
    onNewCell: (id) => this.insertAfter(id),
    onImage: (id, file) => void this.addImage(id, file),
  };

  constructor(host: HTMLElement, chrome: Chrome, opts: AppOptions) {
    this.host = host;
    this.chrome = chrome;
    this.opts = opts;
    this.nb = newNotebook(opts.nextId);
    this.savedText = serializeNotebook(this.nb);
    this.render();
    void this.views.get(this.nb.cells[0].id)?.focus('end');
    void this.start();
    window.addEventListener('keydown', (e) => this.onGlobalKey(e), true);
    window.addEventListener('pointerdown', () => { this.pending = null; }, true); // a click ends any typing hold
    window.addEventListener('beforeunload', (e) => { if (this.dirty) e.preventDefault(); });
    // A file dropped outside a Markdown cell must not make the browser open it and leave the notebook.
    for (const type of ['dragover', 'drop'] as const)
      window.addEventListener(type, (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  }

  get notebook(): Notebook { return this.nb; }

  // The link this tab was started with: recorded with its autosave, so a reload restores the work and another link does not (D041).
  private get tabLink(): string | null { const l = this.opts.link; return l && l !== 'bad-link' ? l.url.href : null; }

  private get dirty(): boolean { return serializeNotebook(this.nb) !== this.savedText; }

  // Show a notebook as opened: not dirty, autosave cleared.
  load(nb: Notebook, fileName: string | null, handle: unknown | null = null): void {
    this.nb = nb;
    this.fileName = fileName;
    this.handle = handle;
    this.from = null;
    this.linked = false;
    this.loads++;
    this.host.inert = false;
    this.savedText = serializeNotebook(nb);
    this.opts.autosave.clear();
    this.openNotices = [];
    this.startModules();
    this.render();
  }

  newNotebook(): void {
    if (this.dirty && !window.confirm('Discard unsaved changes?')) return;
    this.load(newNotebook(this.opts.nextId), null);
    this.setStatus('');
    void this.views.get(this.nb.cells[0].id)?.focus('end');
  }

  async open(): Promise<void> {
    if (this.dirty && !window.confirm('Discard unsaved changes?')) return;
    let file;
    try {
      file = await this.opts.files.open();
    } catch (e) {
      this.setStatus(`Could not open the file: ${e instanceof Error ? e.message : String(e)}`, 'error');
      return;
    }
    if (!file) return;
    try {
      this.openText(file.text, file.name, file.handle);
    } catch (e) {
      if (!(e instanceof FileFormatError)) throw e;
      this.setStatus(e.message, 'error'); // the open notebook is left as it was
    }
  }

  // Show a file's text as opened (Open, or a link). Throws FileFormatError, and leaves the notebook alone, if
  // the text is not a notebook or module.
  private openText(text: string, name: string, handle: unknown | null): void {
    if (isModuleText(text)) { this.openModule(text); return; }
    const { notebook, savedEngine, engineChanged, unitsChanged } = parseNotebookFile(text, this.opts.nextId);
    this.load(notebook, name, handle);
    this.openNotices = [
      ...(engineChanged ? [`This notebook was saved with a different math engine version (${savedEngine}). Results may differ.`] : []),
      ...(unitsChanged ? [UNITS_CHANGED] : []),
    ];
    this.showNotices();
  }

  // A module opened with Open is shown as a notebook, to edit and save as a module again; the modules it
  // requires are taken from the library where installed (D033).
  private openModule(text: string): void {
    const m = parseModuleFile(text, this.opts.nextId);
    const refs = m.requires.flatMap((name) => {
      const installed = this.opts.library.get(name);
      return installed ? [{ embedded: installed }] : [];
    });
    this.load(notebookFromModule(m, refs, this.opts.nextId), `${m.name}.smnb`);
    this.showNotices();
  }

  // Save as module… (D033): the first time asks for the module's name and makes its hidden id. The version
  // is one more than the higher of this notebook's last one and the installed copy's. A notebook that
  // cannot be a module gets the list of what to fix; otherwise the module is saved as a file and installed.
  // A notebook saved as a module before keeps its name; otherwise the name is asked for first.
  saveAsModule(): void {
    if (this.savingModule) return;
    if (this.nb.moduleInfo) { void this.writeModule(this.nb.moduleInfo); return; }
    const stem = (this.fileName ?? '').replace(/\.[^.]*$/, '');
    askModuleName(this.chrome.moduleProblems, MODULE_NAME.test(stem) ? stem : '',
      (name) => (MODULE_NAME.test(name) ? null : `"${name}" cannot be a module name: use letters, digits and -, starting with a letter.`),
      (name) => void this.writeModule({ name, id: newModuleId(), version: 0 }));
  }

  // Everything up to the save picker runs at once, so the click that started it still allows the picker.
  private async writeModule(info: ModuleInfo): Promise<void> {
    if (this.savingModule) return;
    const installed = this.opts.library.get(info.name);
    const version = Math.max(info.version, installed?.id === info.id ? installed.version : 0) + 1;
    const built = buildModule(this.nb, { ...info, version }, new Date().toISOString().slice(0, 10),
      evaluateNotebook(this.nb.cells, this.environment(), { origin: this.indexOrigin }), this.environment().table.results);
    if ('problems' in built) { showProblems(this.chrome.moduleProblems, 'This notebook cannot be saved as a module yet:', built.problems); return; }
    this.savingModule = true;
    try {
      const saved = await this.opts.files.save(serializeModule(built.module), null, `${info.name}.smmod`, 'module');
      if (!saved) return;
      this.nb = { ...this.nb, moduleInfo: { name: info.name, id: info.id, version } };
      this.changed();
      const result = this.opts.library.install(built.module);
      if (result === 'different') this.setStatus(`A different module named ${info.name} is already installed.`, 'error');
      else if (result === 'unavailable') this.setStatus(`${info.name} v${version} was saved, but could not be installed in this browser.`, 'error');
      else this.setStatus(`Saved ${info.name} v${version} and installed it in this browser.`);
    } catch (e) {
      this.setStatus(`Could not save ${info.name}.smmod: ${e instanceof Error ? e.message : String(e)}`, 'error');
    } finally {
      this.savingModule = false;
    }
  }

  // The modules this notebook uses, in order (Settings › Modules…, D033).
  get moduleRefs(): readonly ModuleRef[] { return this.nb.modules ?? []; }

  setModules(refs: readonly ModuleRef[]): void {
    const { modules: _old, ...rest } = this.nb;
    this.nb = refs.length ? { ...rest, modules: [...refs] } : rest;
    this.changed();
  }

  // The unit-table layers the modules add, for the Units dialog.
  moduleLayers(): UnitLayer[] {
    return (this.nb.modules ?? []).map((r) => ({ changes: r.embedded.units, label: r.embedded.name }));
  }

  async save(asNew = false): Promise<void> {
    if (this.saving) return; // a picker or write is already in progress
    this.saving = true;
    this.scheduler.flush();
    const text = serializeNotebook(this.nb);
    const name = this.fileName ?? DEFAULT_NAME;
    try {
      const result = await this.opts.files.save(text, asNew ? null : this.handle, name);
      if (!result) return;
      this.fileName = result.name;
      this.handle = result.handle;
      this.from = null; // now the user's own file
      this.savedText = text;
      this.setStatus('');
      this.updateAutosave(); // edits typed during the save stay protected
      this.updateTitle();
    } catch (e) {
      this.setStatus(`Could not save ${name}: ${e instanceof Error ? e.message : String(e)}`, 'error');
    } finally {
      this.saving = false;
    }
  }

  // Append an empty cell at the end and focus it.
  appendCell(): void {
    this.insertAfter(this.nb.cells[this.nb.cells.length - 1].id);
  }

  // A plain start restores unsaved work, adopting a closed tab's. A link restores only this tab's own work
  // (a reload), else opens the link (D041).
  private async start(): Promise<void> {
    const link = this.opts.link ?? null;
    if (link === null) { const saved = await this.opts.autosave.load(); if (saved) this.restore(saved); return; }
    if (link === 'bad-link') { this.showLinkFailure({ kind: 'bad-link' }, null); return; }
    const saved = await this.opts.autosave.load({ adopt: false, link: link.url.href });
    if (saved) {
      const loads = this.loads;
      this.restore(saved);
      this.linked = this.loads !== loads;
      this.updateTitle();
      return;
    }
    await this.openLink(link);
  }

  // Restore original (D042): fetch the notebook this tab's link names again, discarding changes if the
  // reader agrees. A failure leaves the notebook as it is and says why, as the link does.
  async restoreOriginal(): Promise<void> {
    const link = this.opts.link;
    if (!this.linked || !link || link === 'bad-link') return;
    if (this.dirty && !window.confirm('Discard your changes and restore the original?')) return;
    await this.openLink(link);
  }

  // Fetch a link's notebook and open it (D041).
  private async openLink(link: Link): Promise<void> {
    const loads = this.loads;
    const before = serializeNotebook(this.nb);
    // Nothing typed while the file arrives could be kept, so the cells take no input meanwhile.
    this.host.inert = true;
    this.setStatus(`Opening ${link.fileName}…`);
    const got = await fetchLink(link, fetch, navigator.onLine);
    this.host.inert = false;
    // Another notebook was opened, or this one changed (units, modules), while the link was arriving: keep that.
    if (this.loads !== loads || serializeNotebook(this.nb) !== before) {
      this.setStatus(`${link.fileName} was not opened: this tab's notebook changed while it was arriving.`);
      return;
    }
    this.setStatus('');
    if (!('text' in got)) { this.showLinkFailure(got, link); return; }
    try {
      this.openText(got.text, link.fileName, null);
    } catch (e) {
      if (!(e instanceof FileFormatError)) throw e;
      const notNotebook = e.code === 'not-json' || e.code === 'not-a-notebook' || e.code === 'not-a-module';
      this.showLinkFailure(notNotebook ? { kind: 'not-notebook' } : { kind: 'format', message: e.message }, link);
      return;
    }
    this.from = link.sameSite ? null : link.host;
    this.linked = true;
    this.updateTitle();
  }

  private showLinkFailure(f: LinkFailure, link: Link | null): void {
    showLinkFailure(this.chrome.linkFailure, failureMessage(f, link), link, () => void this.open());
  }

  private restore(saved: AutosaveEntry): void {
    try {
      this.nb = parseNotebookFile(saved.text, this.opts.nextId).notebook;
    } catch {
      this.opts.autosave.clear();
      return;
    }
    this.fileName = saved.name;
    this.handle = null;
    this.from = saved.from ?? null;
    this.loads++;
    // Work saved by a download (which the app cannot confirm) is shown as saved; anything else as unsaved.
    this.savedText = saved.saved ? serializeNotebook(this.nb) : '';
    this.openNotices = saved.saved ? [] : [RESTORED];
    this.startModules();
    this.render();
    void this.views.get(this.nb.cells[0].id)?.focus('end');
  }

  // Unsaved work is always kept. In download mode the last saved text is kept too, because the app
  // cannot know whether the browser actually wrote the file. Otherwise a clean notebook needs no autosave.
  // A notebook too large for browser storage says so instead of losing crash protection silently (D030).
  private updateAutosave(): void {
    const text = serializeNotebook(this.nb);
    let result: WriteResult = 'ok';
    if (text !== this.savedText) result = this.opts.autosave.write({ text, name: this.fileName, saved: false, from: this.from, link: this.tabLink });
    // The copy kept after a download save is a convenience: the work is saved, so a refusal is not reported.
    else if (this.opts.files.mode === 'download') this.opts.autosave.write({ text, name: this.fileName, saved: true, from: this.from, link: this.tabLink });
    else this.opts.autosave.clear();
    if (result === 'too-large') this.setStatus(TOO_LARGE, 'error');
    else if (result === 'ok' && this.chrome.status.textContent === TOO_LARGE) this.setStatus('');
  }

  private showNotices(): void {
    this.setStatus([...this.openNotices, ...this.moduleNotices].join(' '));
  }

  // A notebook was opened or restored: use the newest copy of each module at hand now, then fetch the
  // modules that have a URL in the background and resolve again when they arrive (D033).
  private startModules(): void {
    const opened = this.nb.modules ?? [];
    this.modulesOpened = opened;
    this.fetched = new Map();
    this.moduleNotices = [];
    this.applyModules();
    for (const url of new Set(opened.flatMap((r) => (r.url === undefined ? [] : [r.url])))) void this.fetchModule(url, opened);
  }

  // Resolve the modules as opened against the library and the fetched copies. A newer copy replaces the
  // embedded one, which leaves the notebook unsaved.
  private applyModules(): boolean {
    const { refs, notices, changed } = resolveModules(this.modulesOpened, (n) => this.opts.library.get(n), this.fetched);
    this.moduleNotices = notices;
    if (changed) this.nb = { ...this.nb, modules: refs };
    this.modulesResolved = this.nb.modules;
    this.showNotices();
    return changed;
  }

  private async fetchModule(url: string, opened: readonly ModuleRef[]): Promise<void> {
    let result: ModuleFile | 'failed';
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(String(response.status));
      result = parseModuleFile(await response.text(), this.opts.nextId);
    } catch {
      result = 'failed';
    }
    // Another notebook was opened, or the module list was changed by hand, meanwhile.
    if (this.modulesOpened !== opened || this.nb.modules !== this.modulesResolved) return;
    this.fetched.set(url, result);
    if (this.applyModules()) this.changed();
  }

  private setStatus(text: string, kind: 'note' | 'error' = 'note'): void {
    this.chrome.status.textContent = text;
    this.chrome.status.className = kind;
  }

  private updateTitle(): void {
    this.chrome.source.hidden = this.from === null;
    this.chrome.restore.hidden = !this.linked;
    this.chrome.source.textContent = this.from === null ? '' : `Opened from ${this.from}`;
    const name = this.fileName ?? 'Untitled';
    const mark = this.dirty ? ' •' : '';
    this.chrome.fileName.textContent = name + mark;
    document.title = `${name}${mark} — Notebook`;
  }

  // Every change to the model: re-evaluate, autosave, update the unsaved marker.
  // The number of the first element of a vector or matrix in this notebook (D038).
  get indexOrigin(): 0 | 1 { return this.nb.indexOrigin ?? 1; }

  // Settings › Indices start at …: switch between 1 and 0, and evaluate again.
  toggleIndexOrigin(): void {
    const { indexOrigin: _old, ...rest } = this.nb;
    this.nb = this.indexOrigin === 1 ? { ...rest, indexOrigin: 0 } : rest;
    this.changed();
    this.setStatus(`Indices now start at ${this.indexOrigin}.`);
  }

  // Typing goes through the scheduler (D039: a slow notebook waits for a pause); other changes evaluate at once.
  private readonly scheduler = new EvalScheduler(() => this.evaluate());

  private changed(typing = false): void {
    if (typing) this.scheduler.request();
    else this.scheduler.runNow();
    this.updateAutosave();
    this.updateTitle();
  }

  // Add a section break after the current cell (else at the end) and put the cursor in its title (D029).
  // A math cell that is still mounting counts as current: it is where the student is typing.
  insertSection(): void {
    const current = this.pending?.view.id ?? this.current;
    const after = current !== null && this.views.has(current) ? current : this.nb.cells[this.nb.cells.length - 1].id;
    this.insertAfter(after, 'section');
  }

  private insertAfter(afterId: string, type: CellType = 'math'): void {
    this.pending = null; // a new insertion supersedes any cell still being set up (its held keys are dropped)
    const { notebook, id } = insertCellAfter(this.nb, afterId, this.opts.nextId, '', type);
    this.nb = notebook;
    const view = viewFor(notebook.cells.find((c) => c.id === id) as Cell, this.handlers);
    this.views.set(id, view);
    this.views.get(afterId)?.root.after(view.root);
    this.changed();
    this.views.get(afterId)?.blur();
    // A title or text area is a plain input that takes focus at once; keys typed next go straight to it.
    if (!(view instanceof CellView)) { void view.focus('end'); return; }
    // Until the new field has mounted, keys must not reach the old one (they would change its meaning):
    // take focus away from it, buffer what is typed, and replay it into the new cell.
    const pending = { view, keys: [] as string[] };
    this.pending = pending;
    const stop = (): void => { if (this.pending === pending) this.pending = null; };
    setTimeout(stop, 1000); // never hold keys for long, whatever happens to focus
    void view.focus('end').then(() => {
      if (this.pending !== pending) return;
      stop();
      for (const key of pending.keys) {
        if (key === 'Backspace') view.edit.executeCommand('deleteBackward');
        else view.edit.executeCommand(['typedText', key]);
      }
    });
  }

  private remove(id: string): void {
    const { notebook, focusId } = deleteCell(this.nb, id, this.opts.nextId);
    this.nb = notebook;
    this.views.get(id)?.root.remove();
    this.views.delete(id);
    this.changed();
    void this.views.get(focusId)?.focus('end');
  }

  private neighbour(id: string, step: -1 | 1): View | undefined {
    const cell = this.nb.cells[this.nb.cells.findIndex((c) => c.id === id) + step];
    return cell ? this.views.get(cell.id) : undefined;
  }

  private render(): void {
    this.host.replaceChildren();
    this.views.clear();
    this.current = null; // a reopened file may reuse cell ids; no cell is current until one is focused
    for (const cell of this.nb.cells) {
      const view = viewFor(cell, this.handlers);
      this.views.set(cell.id, view);
      this.host.append(view.root);
    }
    this.evaluate();
    this.updateTitle();
    this.updateMenu();
  }

  // The Cell menu shows the current cell's type; it is disabled with no current cell or on a section break (D030).
  private updateMenu(): void {
    const cell = this.nb.cells.find((c) => c.id === this.current);
    const type = cell ? cellType(cell) : null;
    this.chrome.cellType.disabled = type === null || type === 'section';
    this.chrome.cellType.value = type === null || type === 'section' ? 'math' : type;
    this.chrome.insertImage.disabled = type !== 'markdown';
  }

  // Add an image to a Markdown cell: scaled if large, stored in the cell, referenced at the caret (D030).
  private async addImage(id: string, file: File): Promise<void> {
    let image;
    try {
      image = await prepareImage(file, SETTINGS.maxImageSide);
    } catch (e) {
      this.setStatus(e instanceof Error ? e.message : String(e), 'error');
      return;
    }
    const cell = this.nb.cells.find((c) => c.id === id);
    const view = this.views.get(id);
    if (!cell || cellType(cell) !== 'markdown' || !(view instanceof TextView)) return; // the cell changed meanwhile
    const name = attachmentName(cell, image.name);
    this.nb = addAttachment(this.nb, id, name, image.dataUrl);
    view.setAttachments(this.nb.cells.find((c) => c.id === id)?.attachments ?? {});
    if (document.activeElement !== view.textarea) void view.focus('end'); // dropped on the formatted text: add at the end
    view.insertAtCaret(`![${name}](attachment:${name})`); // updates the source through onInput
  }

  // "Insert image…": pick an image file for the current Markdown cell (D030).
  insertImage(): void {
    const id = this.current;
    const view = id === null ? undefined : this.views.get(id);
    if (id === null || !(view instanceof TextView) || this.chrome.insertImage.disabled) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = IMAGE_TYPES.join(',');
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      view.textarea.focus(); // keeps the caret where it was, so the image goes there
      if (file) void this.addImage(id, file);
    });
    input.click();
  }

  // Switch the current cell to another type, keeping its text; its view is replaced in place (D030).
  setCurrentType(type: 'math' | 'raw' | 'markdown'): void {
    const old = this.current === null ? undefined : this.views.get(this.current);
    const cell = this.nb.cells.find((c) => c.id === this.current);
    if (!old || !cell || cellType(cell) === 'section') return;
    if (cellType(cell) === type) { void old.focus('end'); return; }
    this.nb = setCellType(this.nb, cell.id, type);
    const view = viewFor(this.nb.cells.find((c) => c.id === cell.id) as Cell, this.handlers);
    old.root.replaceWith(view.root);
    this.views.set(cell.id, view);
    this.changed();
    this.updateMenu();
    void view.focus('end');
  }

  // The notebook's changes to the unit table (Units dialog, D031). No changes are kept as none.
  get unitChanges(): Notebook['units'] { return this.nb.units; }

  setUnits(changes: NonNullable<Notebook['units']>): void {
    const none = !Object.keys(changes.edits).length && !changes.removed.length && !changes.cells.length;
    const { units: _old, ...rest } = this.nb;
    this.nb = none ? rest : { ...rest, units: changes };
    this.changed();
  }

  // The notebook's unit table and modules, re-evaluated only when either changes.
  environment(): Environment {
    const { units, modules } = this.nb;
    if (!this.env || this.env.units !== units || this.env.modules !== modules) {
      const env = modules?.length ? evaluateEnvironment(modules.map((r) => r.embedded), units ?? NO_CHANGES)
        : units ? tableEnvironment(evaluateUnitTable(units)) : defaultEnvironment();
      this.env = { units, modules, env };
    }
    return this.env.env;
  }

  private evaluate(): void {
    for (const r of evaluateNotebook(this.nb.cells, this.environment(), { origin: this.indexOrigin })) this.views.get(r.id)?.show(r);
  }

  private onInput(id: string, source: string): void {
    this.nb = updateCell(this.nb, id, source);
    this.changed(true);
  }

  // Cmd/Ctrl+S save, Shift+Cmd/Ctrl+S save as, Cmd/Ctrl+O open; the browser's own actions are prevented.
  private onGlobalKey(e: KeyboardEvent): void {
    if (this.pending) {
      // A new cell is still being set up: hold plain typing and Backspace for it, drop anything else.
      if (!e.metaKey && !e.ctrlKey && (e.key.length === 1 || e.key === 'Backspace')) this.pending.keys.push(e.key);
      if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); e.stopPropagation(); return; }
    }
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
    // Ctrl+Shift+Enter (Control on every platform): new section break below the current cell (D029).
    if (e.ctrlKey && e.shiftKey && !e.metaKey && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); this.insertSection(); return; }
    const key = e.key.toLowerCase();
    if (key === 's') { e.preventDefault(); e.stopPropagation(); void this.save(e.shiftKey); }
    else if (key === 'o' && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); void this.open(); }
  }

  // Enter: new cell below. Backspace in an empty cell: delete it (never the only cell).
  private onKey(id: string, e: KeyboardEvent): void {
    if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
    if (this.views.get(id)?.inLatexMode) return; // Enter/Backspace finish or edit a \command
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      this.insertAfter(id);
    } else if (e.key === 'Backspace' && !e.shiftKey && this.nb.cells.length > 1
               && this.nb.cells.find((c) => c.id === id)?.source === '') {
      e.preventDefault();
      e.stopPropagation();
      this.remove(id);
    }
  }

  // An arrow (or Tab) at the edge of a field moves to the neighbouring cell.
  private onMoveOut(id: string, direction: MoveDirection): void {
    const back = direction === 'upward' || direction === 'backward';
    void this.neighbour(id, back ? -1 : 1)?.focus(back ? 'end' : 'start');
  }
}
