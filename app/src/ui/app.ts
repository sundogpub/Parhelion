// The notebook UI: renders the model as cell views, re-evaluates the whole notebook on every change,
// and runs the file commands (New, Open, Save, Save As) with unsaved-change tracking and autosave (D017).
import { newNotebook, updateCell, insertCellAfter, deleteCell, type IdFactory, type Notebook } from '../notebook/model.ts';
import { serializeNotebook, parseNotebookFile, FileFormatError } from '../notebook/file-format.ts';
import { evaluateNotebook } from '../eval/evaluate.ts';
import type { FileAccess } from '../platform/files.ts';
import type { AutosaveStore } from '../platform/autosave.ts';
import { CellView, type CellHandlers, type MoveDirection } from './cell-view.ts';

export interface AppOptions { nextId: IdFactory; files: FileAccess; autosave: AutosaveStore }
export interface Chrome { fileName: HTMLElement; status: HTMLElement } // the toolbar elements the app writes to

const DEFAULT_NAME = 'notebook.smnb';
const RESTORED = 'Restored unsaved work from your last session.';

export class NotebookApp {
  private nb: Notebook;
  private fileName: string | null = null;
  private handle: unknown | null = null;
  private savedText: string; // serialized notebook at the last New, Open or Save
  private readonly views = new Map<string, CellView>();
  private readonly host: HTMLElement;
  private readonly chrome: Chrome;
  private readonly opts: AppOptions;
  private readonly handlers: CellHandlers = {
    onInput: (id, source) => this.onInput(id, source),
    onKey: (id, e) => this.onKey(id, e),
    onMoveOut: (id, direction) => this.onMoveOut(id, direction),
  };

  constructor(host: HTMLElement, chrome: Chrome, opts: AppOptions) {
    this.host = host;
    this.chrome = chrome;
    this.opts = opts;
    this.nb = newNotebook(opts.nextId);
    this.savedText = serializeNotebook(this.nb);
    this.restoreAutosave();
    this.render();
    this.views.get(this.nb.cells[0].id)?.focus('end');
    window.addEventListener('keydown', (e) => this.onGlobalKey(e), true);
    window.addEventListener('beforeunload', (e) => { if (this.dirty) e.preventDefault(); });
  }

  get notebook(): Notebook { return this.nb; }

  private get dirty(): boolean { return serializeNotebook(this.nb) !== this.savedText; }

  // Show a notebook as opened: not dirty, autosave cleared.
  load(nb: Notebook, fileName: string | null, handle: unknown | null = null): void {
    this.nb = nb;
    this.fileName = fileName;
    this.handle = handle;
    this.savedText = serializeNotebook(nb);
    this.opts.autosave.clear();
    this.render();
  }

  newNotebook(): void {
    if (this.dirty && !window.confirm('Discard unsaved changes?')) return;
    this.load(newNotebook(this.opts.nextId), null);
    this.setStatus('');
    this.views.get(this.nb.cells[0].id)?.focus('end');
  }

  async open(): Promise<void> {
    if (this.dirty && !window.confirm('Discard unsaved changes?')) return;
    const file = await this.opts.files.open();
    if (!file) return;
    try {
      const { notebook, savedEngine, engineChanged } = parseNotebookFile(file.text, this.opts.nextId);
      this.load(notebook, file.name, file.handle);
      this.setStatus(engineChanged ? `This notebook was saved with a different math engine version (${savedEngine}). Results may differ.` : '');
    } catch (e) {
      if (!(e instanceof FileFormatError)) throw e;
      this.setStatus(e.message, 'error'); // the open notebook is left as it was
    }
  }

  async save(asNew = false): Promise<void> {
    const text = serializeNotebook(this.nb);
    const result = await this.opts.files.save(text, asNew ? null : this.handle, this.fileName ?? DEFAULT_NAME);
    if (!result) return;
    this.fileName = result.name;
    this.handle = result.handle;
    this.savedText = text;
    this.opts.autosave.clear();
    this.setStatus('');
    this.updateTitle();
  }

  // Append an empty cell at the end and focus it.
  appendCell(): void {
    this.insertAfter(this.nb.cells[this.nb.cells.length - 1].id);
  }

  private restoreAutosave(): void {
    const saved = this.opts.autosave.load();
    if (!saved) return;
    try {
      this.nb = parseNotebookFile(saved.text, this.opts.nextId).notebook;
      this.fileName = saved.name;
      this.savedText = ''; // restored work is unsaved
      this.setStatus(RESTORED);
    } catch {
      this.opts.autosave.clear();
    }
  }

  private setStatus(text: string, kind: 'note' | 'error' = 'note'): void {
    this.chrome.status.textContent = text;
    this.chrome.status.className = kind;
  }

  private updateTitle(): void {
    const name = this.fileName ?? 'Untitled';
    const mark = this.dirty ? ' •' : '';
    this.chrome.fileName.textContent = name + mark;
    document.title = `${name}${mark} — Notebook`;
  }

  // Every change to the model: re-evaluate, autosave, update the unsaved marker.
  private changed(): void {
    this.evaluate();
    if (this.dirty) this.opts.autosave.write(serializeNotebook(this.nb), this.fileName);
    this.updateTitle();
  }

  private insertAfter(afterId: string): void {
    const { notebook, id } = insertCellAfter(this.nb, afterId, this.opts.nextId);
    this.nb = notebook;
    const view = new CellView({ id, source: '' }, this.handlers);
    this.views.set(id, view);
    this.views.get(afterId)?.root.after(view.root);
    this.changed();
    view.focus('end');
  }

  private remove(id: string): void {
    const { notebook, focusId } = deleteCell(this.nb, id, this.opts.nextId);
    this.nb = notebook;
    this.views.get(id)?.root.remove();
    this.views.delete(id);
    this.changed();
    this.views.get(focusId)?.focus('end');
  }

  private neighbour(id: string, step: -1 | 1): CellView | undefined {
    const cell = this.nb.cells[this.nb.cells.findIndex((c) => c.id === id) + step];
    return cell ? this.views.get(cell.id) : undefined;
  }

  private render(): void {
    this.host.replaceChildren();
    this.views.clear();
    for (const cell of this.nb.cells) {
      const view = new CellView(cell, this.handlers);
      this.views.set(cell.id, view);
      this.host.append(view.root);
    }
    this.evaluate();
    this.updateTitle();
  }

  private evaluate(): void {
    for (const r of evaluateNotebook(this.nb.cells)) this.views.get(r.id)?.show(r);
  }

  private onInput(id: string, source: string): void {
    this.nb = updateCell(this.nb, id, source);
    this.changed();
  }

  // Cmd/Ctrl+S save, Shift+Cmd/Ctrl+S save as, Cmd/Ctrl+O open; the browser's own actions are prevented.
  private onGlobalKey(e: KeyboardEvent): void {
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 's') { e.preventDefault(); e.stopPropagation(); void this.save(e.shiftKey); }
    else if (key === 'o' && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); void this.open(); }
  }

  // Enter: new cell below. Backspace in an empty cell: delete it (never the only cell).
  private onKey(id: string, e: KeyboardEvent): void {
    if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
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
    this.neighbour(id, back ? -1 : 1)?.focus(back ? 'end' : 'start');
  }
}
