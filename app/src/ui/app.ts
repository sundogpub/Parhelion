// The notebook UI: renders the model as cell views and re-evaluates the whole notebook on every change.
import { newNotebook, updateCell, insertCellAfter, deleteCell, type IdFactory, type Notebook } from '../notebook/model.ts';
import { evaluateNotebook } from '../eval/evaluate.ts';
import { CellView, type CellHandlers, type MoveDirection } from './cell-view.ts';

export class NotebookApp {
  private nb: Notebook;
  private readonly views = new Map<string, CellView>();
  private readonly handlers: CellHandlers = {
    onInput: (id, source) => this.onInput(id, source),
    onKey: (id, e) => this.onKey(id, e),
    onMoveOut: (id, direction) => this.onMoveOut(id, direction),
  };

  private readonly host: HTMLElement;
  private readonly opts: { nextId: IdFactory };

  constructor(host: HTMLElement, opts: { nextId: IdFactory }) {
    this.host = host;
    this.opts = opts;
    this.nb = newNotebook(opts.nextId);
    this.render();
    this.views.get(this.nb.cells[0].id)?.focus('end');
  }

  get notebook(): Notebook { return this.nb; }

  load(nb: Notebook, _fileName: string | null): void {
    this.nb = nb;
    this.render();
  }

  // Append an empty cell at the end and focus it.
  appendCell(): void {
    this.insertAfter(this.nb.cells[this.nb.cells.length - 1].id);
  }

  private insertAfter(afterId: string): void {
    const { notebook, id } = insertCellAfter(this.nb, afterId, this.opts.nextId);
    this.nb = notebook;
    const view = new CellView({ id, source: '' }, this.handlers);
    this.views.set(id, view);
    this.views.get(afterId)?.root.after(view.root);
    this.evaluate();
    view.focus('end');
  }

  private remove(id: string): void {
    const { notebook, focusId } = deleteCell(this.nb, id, this.opts.nextId);
    this.nb = notebook;
    this.views.get(id)?.root.remove();
    this.views.delete(id);
    this.evaluate();
    this.views.get(focusId)?.focus('end');
  }

  private neighbour(id: string, step: -1 | 1): CellView | undefined {
    const i = this.nb.cells.findIndex((c) => c.id === id) + step;
    const cell = this.nb.cells[i];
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
  }

  private evaluate(): void {
    for (const r of evaluateNotebook(this.nb.cells)) this.views.get(r.id)?.show(r);
  }

  private onInput(id: string, source: string): void {
    this.nb = updateCell(this.nb, id, source);
    this.evaluate();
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
