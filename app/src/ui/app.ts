// The notebook UI: renders the model as cell views and re-evaluates the whole notebook on every change.
import { newNotebook, updateCell, type IdFactory, type Notebook } from '../notebook/model.ts';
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

  private onKey(_id: string, _e: KeyboardEvent): void {}

  private onMoveOut(_id: string, _direction: MoveDirection): void {}
}
