// The Units dialog (D031), opened from Settings › Units…: the notebook's unit table as cells. Two parts:
// the notebook's own units (math cells, and Markdown comments), and the defaults, each editable,
// deletable and resettable. Units from the notebook's modules are listed with the defaults, marked with
// their module's name (D033), and are edited and deleted the same way (by symbol). Every change is
// applied at once, so the notebook re-evaluates as you type.
// Default entries are drawn as static math; an editable field is created only when one is clicked
// (some 100 live fields would be slow to set up, and clicks before they are ready are lost).
import type { Cell, IdFactory, UnitChanges } from '../notebook/model.ts';
import { DEFAULT_UNITS_VERSION } from '../eval/default-units.ts';
import { evaluateUnitTable, tableCells, NO_CHANGES, type UnitLayer } from '../eval/unit-table.ts';
import type { CellResult } from '../eval/evaluate.ts';
import { CellView, type CellHandlers, type MoveDirection } from './cell-view.ts';
import { TextView } from './text-view.ts';
import { convertLatexToMarkup } from 'mathlive';
import { SAFE_MACROS } from '../notebook/safe-latex.ts';

type View = CellView | TextView;

export interface UnitsDialogOptions {
  nextId: IdFactory;
  changes(): UnitChanges | undefined;   // the notebook's current changes (undefined: none)
  apply(changes: UnitChanges): void;    // store new changes in the notebook and re-evaluate
  layers(): UnitLayer[];                // the unit-table layers of the notebook's modules, in order
}

// An entry the notebook can edit, delete and reset: a default unit, or a unit from a module.
interface BaseEntry { id: string; symbol: string; source: string; origin: string }

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

export class UnitsDialog {
  private readonly dialog: HTMLDialogElement;
  private readonly opts: UnitsDialogOptions;
  private state: UnitChanges = NO_CHANGES;
  private layers: UnitLayer[] = [];
  private base: BaseEntry[] = [];
  private readonly views = new Map<string, View>();       // by table cell id (default:<symbol> or own id)
  private readonly rows = new Map<string, HTMLElement>(); // default rows by symbol
  private readonly messages = new Map<string, HTMLElement>(); // message lines of default rows not being edited
  private own!: HTMLElement;
  private search!: HTMLInputElement;

  constructor(dialog: HTMLDialogElement, opts: UnitsDialogOptions) {
    this.dialog = dialog;
    this.opts = opts;
    dialog.addEventListener('close', () => { this.dialog.replaceChildren(); this.views.clear(); this.rows.clear(); this.messages.clear(); });
  }

  open(): void {
    this.state = this.opts.changes() ?? { ...NO_CHANGES };
    this.layers = this.opts.layers();
    const { cells, origin, symbols } = tableCells(this.layers);
    this.base = cells.flatMap((c, i) => {
      const symbol = symbols[i];
      return c.type || symbol === null ? [] : [{ id: c.id, symbol, source: c.source, origin: origin[i] }];
    });
    this.build();
    this.dialog.showModal();
    this.search.focus();
    this.refresh();
  }

  private handlers(kind: 'own' | 'default', symbol?: string): CellHandlers {
    return {
      onInput: (id, source) => this.onInput(kind, id, source, symbol),
      onKey: (id, e) => this.onKey(kind, id, e),
      onMoveOut: (id, direction) => this.onMoveOut(id, direction),
      onFocus: () => {},
      onNewCell: (id) => this.addOwn(id),
      onImage: () => {},
    };
  }

  private build(): void {
    const header = el('header');
    header.append(el('h2', undefined, 'Units'));
    const close = el('button', 'close', '✕');
    close.type = 'button';
    close.title = 'Close';
    close.addEventListener('click', () => this.dialog.close());
    header.append(close);
    this.search = el('input');
    this.search.id = 'units-search';
    this.search.type = 'text'; // not 'search': there Esc clears the text instead of closing the dialog
    this.search.placeholder = 'Search units';
    this.search.addEventListener('input', () => this.filter());

    const ownPart = el('section', 'part');
    ownPart.append(el('h3', undefined, "This notebook's units"));
    this.own = el('div', 'own');
    for (const c of this.state.cells) this.own.append(this.ownView(c).root);
    const addUnit = el('button', 'add-unit', '+ unit');
    addUnit.type = 'button';
    addUnit.addEventListener('click', () => this.addOwn(null));
    const addComment = el('button', 'add-comment', '+ comment');
    addComment.type = 'button';
    addComment.addEventListener('click', () => this.addOwn(null, 'markdown'));
    ownPart.append(this.own, addUnit, addComment);

    const defaultsPart = el('section', 'part');
    defaultsPart.append(el('h3', undefined, 'Default units'));
    const list = el('div', 'defaults');
    for (const e of this.base) list.append(this.defaultRow(e));
    const resetAll = el('button', 'reset-all', 'Reset to defaults');
    resetAll.type = 'button';
    resetAll.addEventListener('click', () => {
      this.state = { ...this.state, edits: {}, removed: [] };
      for (const e of this.base) {
        this.views.delete(e.id);
        this.messages.delete(e.id);
        this.rows.get(e.symbol)?.replaceWith(this.defaultRow(e));
      }
      this.commit();
    });
    defaultsPart.append(list, resetAll);
    this.dialog.replaceChildren(header, this.search, ownPart, defaultsPart);
  }

  private ownView(cell: Cell): View {
    const view = cell.type === 'markdown' || cell.type === 'raw' ? new TextView(cell, this.handlers('own')) : new CellView(cell, this.handlers('own'));
    this.views.set(cell.id, view);
    return view;
  }

  private defaultRow(e: BaseEntry): HTMLElement {
    const { symbol, id } = e;
    const row = el('div', 'unit-row');
    row.dataset.symbol = symbol;
    const removed = this.state.removed.includes(symbol);
    const edited = symbol in this.state.edits;
    row.classList.toggle('changed', removed || edited);
    if (removed) {
      row.classList.add('deleted');
      row.append(el('span', 'deleted-text', `${symbol} (deleted)`));
    } else {
      const source = this.state.edits[symbol] ?? e.source;
      const entry = el('div', 'entry');
      entry.tabIndex = 0;
      entry.innerHTML = convertLatexToMarkup(source, { macros: SAFE_MACROS }); // a notebook's own text (F042)
      const message = el('div', 'message');
      const box = el('div', 'cell');
      box.dataset.id = id;
      box.append(entry, message);
      this.messages.set(id, message);
      const startEditing = (): void => {
        if (this.views.has(id)) return;
        const view = new CellView({ id, source: this.state.edits[symbol] ?? e.source }, this.handlers('default', symbol));
        this.views.set(id, view);
        this.messages.delete(id);
        box.replaceWith(view.root);
        this.refresh();
        void view.focus('end');
      };
      entry.addEventListener('click', startEditing);
      entry.addEventListener('keydown', (k) => { if (k.key === 'Enter') { k.preventDefault(); startEditing(); } });
      row.append(box);
      if (e.origin !== 'default') row.append(el('span', 'from-module', `from ${e.origin}`));
      const del = el('button', 'delete', '🗑');
      del.type = 'button';
      del.title = `Delete ${symbol}`;
      del.addEventListener('click', () => {
        const { [symbol]: _gone, ...edits } = this.state.edits;
        this.state = { ...this.state, edits, removed: [...this.state.removed, symbol] };
        this.replaceRow(e);
      });
      row.append(del);
    }
    if (removed || edited) {
      const reset = el('button', 'reset', '↺');
      reset.type = 'button';
      reset.title = `Reset ${symbol} to the default`;
      reset.addEventListener('click', () => {
        const { [symbol]: _gone, ...edits } = this.state.edits;
        this.state = { ...this.state, edits, removed: this.state.removed.filter((s) => s !== symbol) };
        this.replaceRow(e);
      });
      row.append(reset);
    }
    this.rows.set(symbol, row);
    return row;
  }

  private replaceRow(e: BaseEntry): void {
    this.views.delete(e.id);
    this.messages.delete(e.id);
    this.rows.get(e.symbol)?.replaceWith(this.defaultRow(e));
    this.commit();
  }

  private onInput(kind: 'own' | 'default', id: string, source: string, symbol?: string): void {
    if (kind === 'default' && symbol) {
      const entry = this.base.find((b) => b.symbol === symbol) as BaseEntry;
      const { [symbol]: _old, ...rest } = this.state.edits;
      const edits = source === entry.source ? rest : { ...rest, [symbol]: source };
      this.state = { ...this.state, edits };
      const row = this.rows.get(symbol);
      const hadReset = !!row?.querySelector('button.reset');
      if (row && hadReset !== symbol in edits) { // add or drop the reset button without disturbing the field
        if (symbol in edits) {
          const reset = el('button', 'reset', '↺');
          reset.type = 'button';
          reset.title = `Reset ${symbol} to the default`;
          reset.addEventListener('click', () => {
            const { [symbol]: _gone, ...e } = this.state.edits;
            this.state = { ...this.state, edits: e };
            this.replaceRow(entry);
          });
          row.append(reset);
        } else row.querySelector('button.reset')?.remove();
      }
      row?.classList.toggle('changed', symbol in edits);
    } else {
      this.state = { ...this.state, cells: this.state.cells.map((c) => (c.id === id ? { ...c, source } : c)) };
    }
    this.commit();
  }

  // Enter in an own unit cell adds one below; Backspace in an empty own cell deletes it.
  private onKey(kind: 'own' | 'default', id: string, e: KeyboardEvent): void {
    if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey || kind !== 'own') return;
    const view = this.views.get(id);
    if (view?.inLatexMode) return;
    if (e.key === 'Enter' && !e.shiftKey && view instanceof CellView) {
      e.preventDefault(); e.stopPropagation();
      this.addOwn(id);
    } else if (e.key === 'Backspace' && !e.shiftKey && this.state.cells.find((c) => c.id === id)?.source === '') {
      e.preventDefault(); e.stopPropagation();
      const at = this.state.cells.findIndex((c) => c.id === id);
      this.state = { ...this.state, cells: this.state.cells.filter((c) => c.id !== id) };
      view?.root.remove();
      this.views.delete(id);
      this.commit();
      const prev = this.state.cells[Math.max(0, at - 1)];
      if (prev) void this.views.get(prev.id)?.focus('end');
    }
  }

  private onMoveOut(id: string, direction: MoveDirection): void {
    const order = [...this.dialog.querySelectorAll<HTMLElement>('.cell')].filter((c) => !c.closest('[hidden]'));
    const at = order.findIndex((c) => c.dataset.id === id);
    const back = direction === 'upward' || direction === 'backward';
    const next = order[at + (back ? -1 : 1)];
    if (next?.dataset.id) void this.views.get(next.dataset.id)?.focus(back ? 'end' : 'start');
  }

  private addOwn(afterId: string | null, type?: 'markdown'): void {
    const cell: Cell = type ? { id: this.opts.nextId(), source: '', type } : { id: this.opts.nextId(), source: '' };
    const at = afterId === null ? this.state.cells.length : this.state.cells.findIndex((c) => c.id === afterId) + 1;
    this.state = { ...this.state, cells: [...this.state.cells.slice(0, at), cell, ...this.state.cells.slice(at)] };
    const view = this.ownView(cell);
    const before = this.own.children[at];
    if (before) before.before(view.root); else this.own.append(view.root);
    this.commit();
    void view.focus('end');
  }

  private filter(): void {
    const q = this.search.value.trim().toLowerCase();
    for (const [symbol, row] of this.rows) {
      const source = this.state.edits[symbol] ?? '';
      row.hidden = q !== '' && !symbol.toLowerCase().includes(q) && !row.textContent?.toLowerCase().includes(q)
        && !source.toLowerCase().includes(q)
        && !(this.base.find((b) => b.symbol === symbol)?.source ?? '').toLowerCase().includes(q);
    }
  }

  // Store the changes in the notebook and show each entry's errors.
  private commit(): void {
    this.state = { ...this.state, version: DEFAULT_UNITS_VERSION };
    this.opts.apply(this.state);
    this.refresh();
  }

  private refresh(): void {
    const results = evaluateUnitTable([...this.layers, this.state]).results;
    const byId = new Map<string, CellResult>(results.map((r) => [r.id, r]));
    for (const [id, view] of this.views) {
      const r = byId.get(id);
      if (r) view.show({ ...r, displayLatex: undefined });
    }
    for (const [id, line] of this.messages) {
      const r = byId.get(id);
      const text = r?.error ? r.error.message : (r?.diagnostics ?? []).map((d) => d.message).join('; ');
      line.textContent = text;
      line.className = `message${r?.error ? ' error' : text ? ' diagnostic' : ''}`;
    }
  }
}
