// A raw or Markdown cell's DOM (D030). Both edit their text in a plain text area. A raw cell always
// shows that area (monospace, exactly as typed). A Markdown cell shows it only while selected and
// otherwise shows the formatted result, the way a math cell swaps its source for its result (D021).
import type { Attachments, Cell } from '../notebook/model.ts';
import { cellType } from '../notebook/model.ts';
import { renderMarkdown } from '../notebook/markdown.ts';
import type { CellResult } from '../eval/evaluate.ts';
import type { CellHandlers, MoveDirection } from './cell-view.ts';

export class TextView {
  readonly id: string;
  readonly root: HTMLElement;
  readonly textarea: HTMLTextAreaElement;
  readonly isMounted = true;
  readonly inLatexMode = false;
  private readonly rendered: HTMLElement | null;
  private attachments: Attachments;

  constructor(cell: Cell, handlers: CellHandlers) {
    const markdown = cellType(cell) === 'markdown';
    this.id = cell.id;
    this.attachments = cell.attachments ?? {};
    this.root = document.createElement('div');
    this.root.className = `cell text ${markdown ? 'markdown' : 'raw'}`;
    this.root.dataset.id = cell.id;
    this.textarea = document.createElement('textarea');
    this.textarea.className = 'source';
    this.textarea.rows = 1;
    this.textarea.spellcheck = markdown;
    this.textarea.value = cell.source;
    this.textarea.setAttribute('aria-label', markdown ? 'Markdown cell' : 'Raw text cell');
    this.root.append(this.textarea);
    this.rendered = markdown ? document.createElement('div') : null;
    if (this.rendered) {
      this.rendered.className = 'rendered';
      this.root.append(this.rendered);
      // Clicking the formatted text edits the cell; a click on a link opens the link instead.
      this.rendered.addEventListener('pointerdown', (e) => {
        if ((e.target as Element).closest('a')) return;
        e.preventDefault();
        void this.focus('end');
      });
      this.render();
    }

    this.textarea.addEventListener('input', () => { this.fit(); handlers.onInput(this.id, this.textarea.value); });
    this.textarea.addEventListener('focus', () => {
      this.root.classList.add('editing');
      this.fit();
      handlers.onFocus(this.id);
    });
    this.textarea.addEventListener('blur', () => { this.root.classList.remove('editing'); this.fit(); this.render(); });
    this.textarea.addEventListener('keydown', (e) => {
      if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Enter') {
        if (e.shiftKey) { e.preventDefault(); handlers.onNewCell(this.id); } // else: a new line in the cell
        return;
      }
      if (e.key === 'Tab') { e.preventDefault(); handlers.onMoveOut(this.id, e.shiftKey ? 'backward' : 'forward'); return; }
      const out = this.edgeMove(e);
      if (out) { e.preventDefault(); handlers.onMoveOut(this.id, out); return; }
      if (e.key === 'Backspace') handlers.onKey(this.id, e); // deletes an empty cell, as for math cells
    });
    // Images pasted or dropped into a Markdown cell are added to it (D030); other pastes are ordinary text.
    if (markdown) {
      const images = (files: FileList | undefined | null): File[] => [...(files ?? [])];
      this.textarea.addEventListener('paste', (e) => {
        const files = images(e.clipboardData?.files);
        if (!files.length) return;
        e.preventDefault();
        for (const f of files) handlers.onImage(this.id, f);
      });
      // Drops are taken on the whole cell, so an image can be dropped on the formatted text too.
      this.root.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
      this.root.addEventListener('drop', (e) => {
        const files = images(e.dataTransfer?.files);
        if (!files.length) return;
        e.preventDefault();
        for (const f of files) handlers.onImage(this.id, f);
      });
    }
    // The area can only measure its content once it is in the document.
    requestAnimationFrame(() => this.fit());
  }

  // Arrows leave the cell at its edges: ↑ on the first line, ↓ on the last, ← at the start, → at the end.
  private edgeMove(e: KeyboardEvent): MoveDirection | null {
    if (e.shiftKey) return null;
    const { selectionStart: from, selectionEnd: to, value } = this.textarea;
    if (from !== to) return null;
    if (e.key === 'ArrowUp' && !value.slice(0, from).includes('\n')) return 'upward';
    if (e.key === 'ArrowDown' && !value.slice(to).includes('\n')) return 'downward';
    if (e.key === 'ArrowLeft' && from === 0) return 'backward';
    if (e.key === 'ArrowRight' && to === value.length) return 'forward';
    return null;
  }

  // Grow the text area to fit its content. A Markdown cell's area while not editing is a 1px hidden box: measured there, its
  // text wraps a character a line and the height runs to thousands of pixels, stretching the page (F045).
  private fit(): void {
    if (this.rendered && !this.root.classList.contains('editing')) { this.textarea.style.height = ''; return; }
    this.textarea.style.height = 'auto';
    this.textarea.style.height = `${this.textarea.scrollHeight}px`;
  }

  private render(): void {
    if (!this.rendered) return;
    const source = this.textarea.value;
    if (source.trim() === '') { this.rendered.innerHTML = '<span class="placeholder">Empty Markdown cell</span>'; return; }
    try {
      this.rendered.innerHTML = renderMarkdown(source, this.attachments);
    } catch { // never let one cell's text break the notebook: show it unformatted
      const pre = document.createElement('pre');
      pre.textContent = source;
      this.rendered.replaceChildren(pre);
    }
  }

  setAttachments(attachments: Attachments): void {
    this.attachments = attachments;
    this.render();
  }

  // Insert text at the caret, as if typed (the source updates through the input event).
  insertAtCaret(text: string): void {
    this.textarea.setRangeText(text, this.textarea.selectionStart, this.textarea.selectionEnd, 'end');
    this.textarea.dispatchEvent(new Event('input', { bubbles: true }));
  }

  show(_result: CellResult): void { /* text cells have no result */ }

  focus(at: 'start' | 'end'): Promise<void> {
    this.textarea.focus();
    const pos = at === 'end' ? this.textarea.value.length : 0;
    this.textarea.setSelectionRange(pos, pos);
    return Promise.resolve();
  }

  blur(): void { this.textarea.blur(); }
}
