// One cell's DOM: the editable field (source only), the read-only result view (D021), and a message line.
import { MathfieldElement } from 'mathlive';
import { renderPlot } from './plot-view.ts';
import type { Cell } from '../notebook/model.ts';
import type { CellResult } from '../eval/evaluate.ts';
import { INLINE_SHORTCUTS, keybindingsFor } from './keys.ts';
import { notebookMenuItems } from './menu.ts';
import { commentStart } from '../lang/comment.ts';
import { SAFE_MACROS } from '../notebook/safe-latex.ts';
import { ScopeKey } from './scope-key.ts';

export type MoveDirection = 'upward' | 'downward' | 'forward' | 'backward';
export interface CellHandlers {
  onInput(id: string, source: string): void;
  onKey(id: string, e: KeyboardEvent): void;
  onMoveOut(id: string, direction: MoveDirection): void;
  onFocus(id: string): void; // the cell gained focus (the app remembers it as the current cell)
  onNewCell(id: string): void; // start a new math cell below (Shift+Enter in a text cell, D030)
  onImage(id: string, file: File): void; // an image pasted or dropped into a Markdown cell (D030)
}

// MathLive's macros can only be read once a field is mounted. The field is drawn again with them, so styling
// commands in a notebook's math never reach the page (F042).
function safeMacros(mf: MathfieldElement): void {
  mf.macros = { ...mf.macros, ...SAFE_MACROS };
  const value = mf.value;
  mf.value = '';
  mf.value = value;
}

export class CellView {
  readonly id: string;
  readonly root: HTMLElement;
  readonly edit: MathfieldElement;
  private readonly scope: ScopeKey;
  readonly view: MathfieldElement;
  private readonly slot: HTMLElement;
  private readonly messageLine: HTMLElement;
  private readonly comment: HTMLElement; // the comment beside the view (D037)
  private focused = false;
  private mounted = false;
  private pendingFocus: 'start' | 'end' | null = null;
  private focusWaiters: (() => void)[] = [];
  private result: CellResult | null = null;

  constructor(cell: Cell, handlers: CellHandlers) {
    this.id = cell.id;
    this.root = document.createElement('div');
    this.root.className = 'cell';
    this.root.dataset.id = cell.id;
    this.slot = document.createElement('div');
    this.slot.className = 'slot';
    this.edit = new MathfieldElement();
    this.edit.className = 'edit';
    this.scope = new ScopeKey(this.edit);
    this.edit.value = cell.source;
    this.view = new MathfieldElement();
    this.view.className = 'view';
    this.view.setAttribute('read-only', '');
    this.view.tabIndex = -1;
    this.messageLine = document.createElement('div');
    this.messageLine.className = 'message';
    this.comment = document.createElement('div');
    this.comment.className = 'comment';
    this.slot.append(this.edit, this.view, this.comment);
    this.root.append(this.slot, this.messageLine);

    // MathLive sets a field up asynchronously; focusing before 'mount' does nothing, so it is deferred.
    this.edit.addEventListener('mount', () => {
      this.mounted = true;
      // Shortcuts and bindings can only be set once the field is mounted (F010).
      this.edit.inlineShortcuts = { ...INLINE_SHORTCUTS };
      this.edit.keybindings = keybindingsFor(this.edit.keybindings);
      this.edit.menuItems = notebookMenuItems(this.edit.menuItems);
      if (this.pendingFocus) this.focus(this.pendingFocus);
    });
    this.edit.addEventListener('input', () => handlers.onInput(this.id, this.edit.value));
    this.edit.addEventListener('focusin', () => {
      this.focused = true;
      handlers.onFocus(this.id);
      this.applyView();
      for (const resolve of this.focusWaiters.splice(0)) resolve();
    });
    this.edit.addEventListener('focusout', () => {
      this.focused = false;
      if (this.chart?.classList.contains('stale')) this.setChart(null); // left with an error: the old chart goes (D039)
      this.applyView();
    });
    this.edit.addEventListener('keydown', (e) => { // before MathLive's own handling
      this.endCommand(e);
      if (this.scope.handle(e)) return; // Space marks a widening group for / and ^ (D045)
      if (this.startComment(e) || this.quote(e)) { handlers.onInput(this.id, this.edit.value); return; }
      handlers.onKey(this.id, e);
    }, true);
    this.edit.addEventListener('move-out', (e) => handlers.onMoveOut(this.id, (e as CustomEvent<{ direction: MoveDirection }>).detail.direction));
    this.view.addEventListener('mount', () => { this.view.menuItems = []; safeMacros(this.view); });
    this.edit.addEventListener('mount', () => safeMacros(this.edit));
    // Clicking the result view edits the cell; the view itself never takes focus.
    this.view.addEventListener('pointerdown', (e) => { e.preventDefault(); this.focus('end'); });
  }

  // A plot cell's chart sits between the field and the message line (D039).
  private chart: HTMLElement | null = null;

  private setChart(chart: HTMLElement | null): void {
    if (this.chart) this.chart.remove();
    this.chart = chart;
    if (chart) this.root.insertBefore(chart, this.messageLine);
  }

  show(result: CellResult): void {
    this.result = result;
    // While the cell is being edited, a result with no chart (an error, or a name not yet defined) keeps the
    // last chart, dimmed; otherwise the chart follows the result (D039).
    if (result.plot) this.setChart(renderPlot(result.plot, this.root.clientWidth || 640));
    else if (this.focused && this.chart) this.chart.classList.add('stale');
    else this.setChart(null);
    if (result.displayLatex !== undefined && this.view.value !== result.displayLatex) this.view.value = result.displayLatex;
    this.comment.textContent = result.comment ?? '';
    this.slot.classList.toggle('has-comment', !!result.comment);
    this.slot.classList.toggle('only-comment', result.displayLatex === '');
    const text = result.error ? result.error.message : result.diagnostics.map((d) => d.message).join('; ');
    this.messageLine.textContent = text;
    this.messageLine.className = `message${result.error ? ' error' : text ? ' diagnostic' : ''}`;
    this.applyView();
  }

  // Focus the field; resolves once it actually has focus (MathLive mounts and focuses asynchronously).
  focus(at: 'start' | 'end'): Promise<void> {
    const done = new Promise<void>((resolve) => this.focusWaiters.push(resolve));
    if (!this.mounted) { this.pendingFocus = at; return done; }
    this.pendingFocus = null;
    this.edit.focus();
    this.edit.position = at === 'end' ? this.edit.lastOffset : 0;
    if (this.focused) for (const resolve of this.focusWaiters.splice(0)) resolve();
    return done;
  }

  // Also cancels a focus requested before mounting, so a superseded new cell cannot take focus later.
  blur(): void { this.pendingFocus = null; this.edit.blur(); }

  get isMounted(): boolean { return this.mounted; }

  // As in TeX, a backslash command's name ends at the first character that is not a letter: \rho( is ρ
  // followed by "(", not a longer command. MathLive would otherwise keep every key in the command until a
  // space or Enter. "{" still belongs to the command (\mathbf{…}), and so does a lone "\".
  private commandLetters = 0;
  private endCommand(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (this.edit.mode !== 'latex') { this.commandLetters = 0; return; }
    if (/^[A-Za-z]$/.test(e.key)) { this.commandLetters++; return; }
    if (e.key === 'Backspace') { this.commandLetters = Math.max(0, this.commandLetters - 1); return; }
    if (e.key.length !== 1 || e.key === '{' || e.key === '\\' || e.key === ' ' || this.commandLetters === 0) return;
    this.edit.executeCommand('complete');
    this.commandLetters = 0;
  }

  // "#" starts a comment, as in Python (D037): it runs to the end of the cell and is typed in text mode, so
  // spaces and plain letters work. Typed anywhere in the math, it goes to the end of the cell, into the
  // comment already there or a new one. True if the key was handled here.
  private startComment(e: KeyboardEvent): boolean {
    if (e.key !== '#' || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || this.edit.mode !== 'math') return false;
    e.preventDefault();
    e.stopPropagation();
    const existing = commentStart(this.edit.value) >= 0;
    this.edit.position = this.edit.lastOffset;
    if (!existing) this.edit.insert('\\#');
    this.edit.mode = 'text';
    return true;
  }

  // " starts a plot label: text mode, with the " itself kept and shown; " in that text ends the label with
  // a visible " and returns to math (D039). In a comment (D037), " is MathLive's as before.
  private quote(e: KeyboardEvent): boolean {
    if (e.key !== '"' || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return false;
    const mode = this.edit.mode;
    if (mode === 'text' && commentStart(this.edit.getValue(0, this.edit.position)) >= 0) return false;
    if (mode !== 'math' && mode !== 'text') return false;
    e.preventDefault();
    e.stopPropagation();
    // switchMode inserts its prefix before the switch and its suffix after it, in the new mode.
    if (mode === 'math') this.edit.executeCommand(['switchMode', 'text', '', '"']);
    else this.edit.executeCommand(['switchMode', 'math', '"', '']);
    return true;
  }

  // True while the student is typing a \command; Enter and Backspace then belong to MathLive.
  get inLatexMode(): boolean { return this.edit.mode === 'latex'; }

  // The view stands in for the field iff the cell is not focused and has something to display.
  private applyView(): void {
    this.slot.classList.toggle('showing-view', !this.focused && this.result?.displayLatex !== undefined);
  }
}
