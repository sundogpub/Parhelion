// A section break's DOM (D029): a full-width bar with the mark, the title (plain text, never
// evaluated) and a reminder line that CSS shows only while the bar is selected.
import type { Cell } from '../notebook/model.ts';
import type { CellResult } from '../eval/evaluate.ts';
import type { CellHandlers } from './cell-view.ts';

export const SECTION_REMINDER = 'Starts fresh. Nothing defined above is used here.';

export class SectionView {
  readonly id: string;
  readonly root: HTMLElement;
  readonly input: HTMLInputElement;
  readonly isMounted = true;
  readonly inLatexMode = false;

  constructor(cell: Cell, handlers: CellHandlers) {
    this.id = cell.id;
    this.root = document.createElement('div');
    this.root.className = 'cell section';
    this.root.dataset.id = cell.id;
    const bar = document.createElement('div');
    bar.className = 'bar';
    const mark = document.createElement('span');
    mark.className = 'mark';
    mark.textContent = '⟲';
    mark.title = SECTION_REMINDER;
    this.input = document.createElement('input');
    this.input.type = 'text';
    this.input.className = 'title';
    this.input.placeholder = 'New section';
    this.input.value = cell.source;
    this.input.setAttribute('aria-label', 'Section title');
    bar.append(mark, this.input);
    const reminder = document.createElement('div');
    reminder.className = 'reminder';
    reminder.textContent = SECTION_REMINDER;
    this.root.append(bar, reminder);
    // Clicking anywhere on the bar edits the title.
    this.root.addEventListener('pointerdown', (e) => { if (e.target !== this.input) { e.preventDefault(); void this.focus('end'); } });

    this.input.addEventListener('input', () => handlers.onInput(this.id, this.input.value));
    this.input.addEventListener('focus', () => handlers.onFocus(this.id));
    this.input.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      const { selectionStart: from, selectionEnd: to, value } = this.input;
      const collapsed = from === to;
      const out = e.key === 'ArrowUp' ? 'upward' : e.key === 'ArrowDown' ? 'downward'
        : e.key === 'ArrowLeft' && collapsed && from === 0 && !e.shiftKey ? 'backward'
        : e.key === 'ArrowRight' && collapsed && to === value.length && !e.shiftKey ? 'forward' : null;
      if (out) { e.preventDefault(); handlers.onMoveOut(this.id, out); return; }
      handlers.onKey(this.id, e); // Enter and Backspace on an empty title, as for math cells
    });
  }

  show(_result: CellResult): void { /* a section break has no result to show */ }

  focus(at: 'start' | 'end'): Promise<void> {
    this.input.focus();
    const pos = at === 'end' ? this.input.value.length : 0;
    this.input.setSelectionRange(pos, pos);
    return Promise.resolve();
  }

  blur(): void { this.input.blur(); }
}
