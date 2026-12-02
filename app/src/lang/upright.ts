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

export function uprightUnits(latex: string, isUnit: (internal: string) => boolean): string {
  let out = '';
  let i = 0;
  while (i < latex.length) {
    const c = latex[i];
    if (c === '\\') {
      const cmd = /^\\([A-Za-z]+|.)/.exec(latex.slice(i))?.[0] ?? '\\';
      out += cmd;
      i += cmd.length;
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
      out += isUnit(mark(name)) ? `\\mathrm{${name}}` : name;
      i += name.length;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}
