// Units drawn upright in a cell's result view (D031): every plain name that is a unit in this section
// is wrapped in \mathrm{…}. Everything else is kept byte for byte; nothing inside \operatorname, \mathrm,
// \text and similar, nothing in a subscript, and no command name is touched.
import { mark } from './names.ts';

const VERBATIM_ARG = new Set(['operatorname', 'mathrm', 'text', 'textrm', 'mathit', 'mathbf', 'mathsf', 'mathtt', 'bm', 'boldsymbol']);

// The index just after the {…} group starting at s[i] (s[i] === '{'), or s.length if unclosed.
function groupEnd(s: string, i: number): number {
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '\\') { j++; continue; }
    if (s[j] === '{') depth++;
    else if (s[j] === '}' && --depth === 0) return j + 1;
  }
  return s.length;
}

// A name is only a unit on its own: not the base of a subscripted name (m_{air}), not either part of a
// labelled name (m.air, x.m), and not the name after Δ or δ (Δt is one name, D025).
export function uprightUnits(latex: string, isUnit: (internal: string) => boolean): string {
  let out = '';
  let i = 0;
  let afterDelta = false;
  while (i < latex.length) {
    const c = latex[i];
    if (c === '\\') {
      const cmd = /^\\([A-Za-z]+|.)/.exec(latex.slice(i))?.[0] ?? '\\';
      out += cmd;
      i += cmd.length;
      afterDelta = cmd === '\\Delta' || cmd === '\\delta';
      if (VERBATIM_ARG.has(cmd.slice(1))) {
        while (latex[i] === ' ') out += latex[i++];
        if (latex[i] === '{') { const end = groupEnd(latex, i); out += latex.slice(i, end); i = end; }
      }
      continue;
    }
    if (c === '_') { // a subscript: an index or a label, never a unit
      out += c;
      i++;
      if (latex[i] === '{') { const end = groupEnd(latex, i); out += latex.slice(i, end); i = end; }
      else if (i < latex.length) out += latex[i++];
      continue;
    }
    const name = /^[A-Za-z][A-Za-z0-9]*/.exec(latex.slice(i))?.[0];
    if (name) {
      const next = latex[i + name.length];
      const labelled = (next === '.' && /[A-Za-z]/.test(latex[i + name.length + 1] ?? '')) || (latex[i - 1] === '.' && /[A-Za-z0-9]/.test(latex[i - 2] ?? ''));
      const unit = !afterDelta && next !== '_' && !labelled && isUnit(mark(name));
      out += unit ? `\\mathrm{${name}}` : name;
      i += name.length;
      afterDelta = false;
      continue;
    }
    if (c !== ' ') afterDelta = false;
    out += c;
    i++;
  }
  return out;
}
