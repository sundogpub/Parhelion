// Space in a math cell marks the group just left of the caret, and each further Space a larger one (D045):
// the operand, its product, the terms, then the enclosing group as a whole and outward. The mark is MathLive's
// selection, so what is highlighted is what / and ^ take. Only MathLive's public API is used (F021).
import type { MathfieldElement, Offset } from 'mathlive';
import { scopeTokens, isTopLevelSuffix, scopeLevels } from '../lang/scope.ts';

interface Marking {
  origin: Offset;          // the caret before the first Space, where the cycle ends
  anchor: Offset;          // the right end of the mark
  starts: Offset[];        // the left end of each level at this anchor, nearest first
  operand: Offset | null;  // the left end of the single operand at this anchor, if any
  index: number;           // the level shown now
}

const MODIFIERS: ReadonlySet<string> = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock']);

export class ScopeKey {
  private marking: Marking | null = null;
  private readonly mf: MathfieldElement;

  constructor(mf: MathfieldElement) { this.mf = mf; }

  // True when the key was handled here (the caller stops); false to let it go on as usual.
  handle(e: KeyboardEvent): boolean {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || this.mf.mode !== 'math') return false;
    if (MODIFIERS.has(e.key)) return false;
    if (e.key === ' ') { this.stop(e); this.widen(); return true; }
    const m = this.current();
    if (!m) return false;
    const [start, end] = [m.starts[m.index], m.anchor];
    if (e.key === '/') { this.marking = null; return false; } // MathLive's / puts the selection in the numerator (F048)
    if (e.key === '^') {
      this.stop(e);
      const single = start === m.operand;
      this.marking = null;
      this.mf.insert(single ? '#@^{#?}' : '\\left(#@\\right)^{#?}', { selectionMode: 'placeholder' });
      return true;
    }
    this.marking = null;
    if (e.key === 'Backspace' || e.key === 'Delete') return false; // MathLive deletes the selection
    this.mf.position = end;
    if (e.key === 'Escape' || e.key === 'ArrowLeft') { this.stop(e); return true; }
    return false; // any other key acts after the group, which is kept
  }

  private stop(e: KeyboardEvent): void {
    e.preventDefault();
    e.stopPropagation();
  }

  // The marking, if the field still shows it: a click or Shift+arrow since the last Space ends it.
  private current(): Marking | null {
    const m = this.marking;
    if (!m) return null;
    const [range] = this.mf.selection.ranges;
    const shown = range && Math.min(...range) === m.starts[m.index] && Math.max(...range) === m.anchor;
    if (!shown) this.marking = null;
    return shown ? m : null;
  }

  private widen(): void {
    let m = this.current();
    if (!m) {
      const origin = this.mf.position;
      m = { origin, ...this.levelsAt(origin), index: -1 };
    }
    while (m.index + 1 >= m.starts.length) { // no larger level here: the enclosing group, or back to the start
      const out = this.after(m.anchor);
      if (out === null) {
        this.marking = null;
        this.mf.position = m.origin;
        return;
      }
      m = { origin: m.origin, ...this.levelsAt(out), index: -1 };
    }
    m.index++;
    this.marking = m;
    this.mf.selection = { ranges: [[m.starts[m.index], m.anchor]], direction: 'backward' };
  }

  // The levels whose marks end at offset p, from the tokens of p's group left of p.
  private levelsAt(p: Offset): { anchor: Offset; starts: Offset[]; operand: Offset | null } {
    const mf = this.mf;
    mf.position = p;
    mf.executeCommand('extendToGroupStart');
    const g = Math.min(...mf.selection.ranges[0]);
    mf.position = p;
    const whole = scopeTokens(mf.getValue(g, p, 'latex'));
    if (!whole) return { anchor: p, starts: [], operand: null };
    // A start s counts only if the text before it and after it together give back the group: an offset inside a
    // nested atom (a fraction's denominator, or the parts of the := symbol) reads as a plausible suffix but is
    // not a boundary, and a selection from it would take part of that atom with it.
    const byCount = new Map<number, Offset>(); // tokens to the right of s → the smallest such s
    const exact = JSON.stringify(whole);
    for (let s = p - 1; s >= g; s--) {
      const part = scopeTokens(mf.getValue(s, p, 'latex'));
      if (!part || part.length === 0 || !isTopLevelSuffix(whole, part)) continue;
      const before = scopeTokens(mf.getValue(g, s, 'latex'));
      if (before && JSON.stringify([...before, ...part]) === exact) byCount.set(part.length, s);
    }
    const counts = scopeLevels(whole);
    const starts = counts.map((n) => byCount.get(n)).filter((s): s is Offset => s !== undefined);
    return { anchor: p, starts, operand: byCount.get(counts[0]) ?? null };
  }

  // The offset just after the atom enclosing p's group (a fraction, a root, parentheses), or null at the top.
  private after(p: Offset): Offset | null {
    const mf = this.mf;
    mf.position = p;
    mf.executeCommand('moveToGroupEnd');
    const end = mf.position;
    if (end >= mf.lastOffset) { mf.position = p; return null; } // the top level: past its end is the next cell
    mf.executeCommand('moveToNextChar');
    const out = mf.position;
    mf.position = p;
    return out === end ? null : out;
  }
}
