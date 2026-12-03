// A cell's source as its read-only view shows it (D021): every plain name that is a unit in this section
// is wrapped in \mathrm{…} (D031), and a named subscript typed as x.abs is shown as x with an upright
// subscript, x_{\mathrm{abs}} (D009), and a built-in function typed as letters (exp) is shown as its
// command (\exp), upright (D005); log is shown as log₁₀ so it is not taken for ln. Everything else is kept byte for byte; nothing inside \operatorname,
// \mathrm, \text and similar, nothing in a subscript, and no command name is touched.
import { mark, GREEK, FUNCTIONS, functionLatex } from './names.ts';

const LABEL = /^\.([A-Za-z0-9]+)/; // .abs or .0 after a name: a named subscript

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
      if (cmd === '\\log' && latex[i] !== '_') out += '_{10}'; // log is base 10; shown so it is not taken for ln
      afterDelta = cmd === '\\Delta' || cmd === '\\delta';
      const greekLabel = GREEK.has(cmd.slice(1)) ? LABEL.exec(latex.slice(i)) : null;
      if (greekLabel) { out += `_{\\mathrm{${greekLabel[1]}}}`; i += greekLabel[0].length; continue; }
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
      const label = LABEL.exec(latex.slice(i + name.length));
      if (label) { // a named subscript: never a unit, shown upright as a subscript
        out += `${name}_{\\mathrm{${label[1]}}}`;
        i += name.length + label[0].length;
        afterDelta = false;
        continue;
      }
      if (/^(xlabel|ylabel|title)$/.test(name) && /^\s*=/.test(latex.slice(i + name.length))) { // a plot keyword (D039)
        out += `\\mathrm{${name}}`;
        i += name.length;
        continue;
      }
      if (!afterDelta && FUNCTIONS.has(name)) { // a built-in function: upright, as its command
        out += `${functionLatex(name)}${name === 'log' && latex[i + name.length] !== '_' ? '_{10}' : ''}`;
        i += name.length;
        continue;
      }
      const unit = !afterDelta && latex[i + name.length] !== '_' && isUnit(mark(name));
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
