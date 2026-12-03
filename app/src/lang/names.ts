// Names (D004, D009, D016, F025): resolve the names in a cell's tokens to engine symbols.
//   plain name           x, meter, x2        -> u_x, u_meter, u_x2   (D028: the u_ marker)
//   Greek letter         \rho                -> rho__     (\pi is not renamed: it is the constant)
//   named subscript      x.abs, x_{\mathrm{abs}}  -> u_x_abs;  \rho.air -> rho___air;  \rho.0 -> rho___0
//   index (D038)         x_{j+1}, M_{i,j}    -> u_x__i<n>, u_M__i<r>_<c>: an element of a vector or matrix,
//                                               each index evaluated by evalIndex; a label may precede it
//   difference name      \Delta x, \delta q   -> Delta__x, delta__q   (D025; \Delta.x stays Delta___x)
// Students cannot type '_' inside a name, so internal names never collide with typed ones.
import { print, type Token } from './lexer.ts';
import { CellError } from './errors.ts';

export const FUNCTIONS: ReadonlySet<string> = new Set([
  'sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'ln', 'log', 'exp', 'arcsin', 'arccos', 'arctan',
  'sinh', 'cosh', 'tanh', 'min', 'max', 'det', 'linspace', 'plot',
]);

// Built-in names with no LaTeX command of their own, written \operatorname{name} (D039).
const OPERATOR_NAMES: ReadonlySet<string> = new Set(['linspace', 'plot']);

// The LaTeX for a built-in function name: \sin, or \operatorname{linspace}.
export function functionLatex(name: string): string {
  return OPERATOR_NAMES.has(name) ? `\\operatorname{${name}}` : `\\${name}`;
}

export const GREEK: ReadonlySet<string> = new Set([
  'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', 'theta', 'iota', 'kappa', 'lambda', 'mu', 'nu',
  'xi', 'rho', 'sigma', 'tau', 'upsilon', 'phi', 'chi', 'psi', 'omega',
  'Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Upsilon', 'Phi', 'Psi', 'Omega',
  'varepsilon', 'vartheta', 'varphi', 'varrho', 'varsigma',
]);

// D028: every student name is marked inside the engine, so it can never collide with an engine name
// (Power, N, lb, Pi, e, ...). Greek and Δ names carry their own "__" marker instead.
export const MARK = 'u_';
export const mark = (name: string): string => MARK + name;

export type IndexEvaluator = (innerLatex: string) => number; // throws CellError

const GREEK_MARK = '__';

// D025: these letters directly followed by a name form one name (Δx, Δt, δq).
const PREFIX_LETTERS: ReadonlySet<string> = new Set(['Delta', 'delta']);

// A base name starting at tokens[i]: its internal base and the index after it, or null.
function readBase(tokens: Token[], i: number): { base: string; next: number } | null {
  const tok = tokens[i];
  if (tok?.t === 'name' && !FUNCTIONS.has(tok.text)) return { base: mark(tok.text), next: i + 1 };
  const following = tokens[i + 1];
  if (tok?.t === 'cmd' && PREFIX_LETTERS.has(tok.name) && following?.t === 'name')
    return { base: tok.name + GREEK_MARK + following.text, next: i + 2 };
  if (tok?.t === 'cmd' && GREEK.has(tok.name)) return { base: tok.name + GREEK_MARK, next: i + 1 };
  if (tok?.t === 'cmd' && (tok.name === 'mathrm' || tok.name === 'operatorname')) {
    const g = tokens[i + 1];
    if (g?.t === 'group' && g.tokens.length === 1 && g.tokens[0].t === 'name') return { base: mark(g.tokens[0].text), next: i + 2 };
  }
  return null;
}

// An optional label at tokens[j] (.abs, _{\mathrm{abs}}) and the index after it.
function readLabel(tokens: Token[], j: number): { label: string | null; next: number } {
  const tok = tokens[j];
  const after = tokens[j + 1];
  if (tok?.t === 'char' && tok.ch === '.' && after?.t === 'name') return { label: after.text, next: j + 2 };
  if (tok?.t === 'char' && tok.ch === '_' && after?.t === 'group') {
    const [a, b] = after.tokens;
    if (after.tokens.length === 2 && a.t === 'cmd' && a.name === 'mathrm' && b.t === 'group'
        && b.tokens.length === 1 && b.tokens[0].t === 'name') return { label: b.tokens[0].text, next: j + 2 };
  }
  return { label: null, next: j };
}

// An optional index at tokens[j]: _2, _j, _{j+1}, _{i,j} (D038). Each index is a non-negative integer.
function readIndex(tokens: Token[], j: number, evalIndex: IndexEvaluator): { index: number[] | null; next: number } {
  const tok = tokens[j];
  if (tok?.t !== 'char' || tok.ch !== '_') return { index: null, next: j };
  const after = tokens[j + 1];
  if (!after) throw new CellError('unparseable');
  const inner = after.t === 'group' ? after.tokens : [after];
  const parts: Token[][] = [[]];
  for (const t of inner) {
    if (t.t === 'char' && t.ch === ',') parts.push([]);
    else parts[parts.length - 1].push(t);
  }
  const index = parts.map((part) => {
    if (part.length === 0) throw new CellError('unparseable');
    const v = part.length === 1 && part[0].t === 'number' && /^\d+$/.test(part[0].text) ? Number(part[0].text) : evalIndex(print(part));
    if (v < 0) throw new CellError('index-negative', print(part));
    return v;
  });
  return { index, next: j + 2 };
}

const INDEX_MARK = '__i';

// The engine symbol of an element: the base name, then __i and the indices joined by _ (u_M__i1_2).
export function elementSymbol(base: string, index: readonly number[]): string {
  return `${base}${INDEX_MARK}${index.join('_')}`;
}

// The base name and indices of an element symbol, or null. Only a well-formed base counts, so labels
// that look like indices (x.i2 -> u_x_i2, \rho.i2 -> rho___i2, \Delta i2 -> Delta__i2) are not elements.
const ELEMENT = /^(u_[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)?|(?:Delta|delta)__[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)?|[A-Za-z]+__(?:_[A-Za-z0-9]+)?)__i(\d+)(?:_(\d+))?$/;
export function elementOf(internal: string): { base: string; index: number[] } | null {
  const m = ELEMENT.exec(internal);
  if (!m) return null;
  return { base: m[1], index: m[3] === undefined ? [Number(m[2])] : [Number(m[2]), Number(m[3])] };
}

export function readName(tokens: Token[], i: number, evalIndex: IndexEvaluator): { internal: string; next: number } | null {
  const b = readBase(tokens, i);
  if (!b) return null;
  const l = readLabel(tokens, b.next);
  const named = l.label === null ? b.base : `${b.base}_${l.label}`;
  const x = readIndex(tokens, l.next, evalIndex);
  return { internal: x.index === null ? named : elementSymbol(named, x.index), next: x.next };
}

// A superscript T (^T, ^{T}) is the transpose, not the unit tesla (D038).
const isTransposeT = (tok: Token | undefined): boolean =>
  (tok?.t === 'name' && tok.text === 'T') || (tok?.t === 'group' && tok.tokens.length === 1 && tok.tokens[0].t === 'name' && tok.tokens[0].text === 'T');

// transpose: a superscript T is the transpose (only on a side that uses vectors or matrices, D038).
function resolveTokens(tokens: Token[], evalIndex: IndexEvaluator, transpose = false): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; ) {
    const tok = tokens[i];
    if (transpose && tok.t === 'char' && tok.ch === '^' && isTransposeT(tokens[i + 1])) {
      out.push(tok, { t: 'group', tokens: [{ t: 'cmd', name: 'top' }] });
      i += 2;
      continue;
    }
    const n = readName(tokens, i, evalIndex);
    if (n) {
      out.push({ t: 'cmd', name: 'operatorname' }, { t: 'group', tokens: [{ t: 'name', text: n.internal }] });
      i = n.next;
    } else if (tok.t === 'name') { // a function word: sin -> \sin, linspace -> \operatorname{linspace}
      if (OPERATOR_NAMES.has(tok.text)) out.push({ t: 'cmd', name: 'operatorname' }, { t: 'group', tokens: [tok] });
      else out.push({ t: 'cmd', name: tok.text });
      i++;
    } else if (tok.t === 'group') {
      out.push({ t: 'group', tokens: resolveTokens(tok.tokens, evalIndex, transpose) });
      i++;
    } else if (tok.t === 'matrix') {
      out.push({ ...tok, rows: tok.rows.map((r) => r.map((c) => resolveTokens(c, evalIndex, transpose))) });
      i++;
    } else {
      out.push(tok);
      i++;
    }
  }
  return out;
}

// Engine-ready LaTeX: every name wrapped as \operatorname{internal}.
export function resolveNames(tokens: Token[], evalIndex: IndexEvaluator, options: { transpose?: boolean } = {}): string {
  return print(resolveTokens(tokens, evalIndex, options.transpose));
}

// The internal name of a definition target, or null if the tokens are not exactly one name.
export function internalName(tokens: Token[], evalIndex: IndexEvaluator): string | null {
  const n = readName(tokens, 0, evalIndex);
  return n && n.next === tokens.length ? n.internal : null;
}

// Greek letters as students see them in messages.
const GREEK_LETTER: Readonly<Record<string, string>> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'ϕ', chi: 'χ', psi: 'ψ',
  omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ',
  Psi: 'Ψ', Omega: 'Ω', varepsilon: 'ε', vartheta: 'ϑ', varphi: 'φ', varrho: 'ϱ', varsigma: 'ς', pi: 'π',
};

// The student's spelling of an internal name, for messages: Greek as letters (ρ.air, Δx, π).
export function displayName(internal: string): string {
  return spell(internal, (letter) => GREEK_LETTER[letter] ?? `\\${letter}`, '');
}

// The spelling as typed in a cell's source (\rho.air, \Delta x): the unit table's keys.
export function sourceName(internal: string): string {
  return spell(internal, (letter) => `\\${letter}`, ' ');
}

function spell(internal: string, greekLetter: (name: string) => string, deltaGap: string): string {
  const element = elementOf(internal);
  if (element) {
    const base = spellName(element.base, greekLetter, deltaGap);
    return element.index.length === 1 ? `${base}_${element.index[0]}` : `${base}_{${element.index.join(',')}}`;
  }
  return spellName(internal, greekLetter, deltaGap);
}

// A name without an index; a label is always spelled with "." (D038).
function spellName(internal: string, greekLetter: (name: string) => string, deltaGap: string): string {
  const delta = /^(Delta|delta)__([A-Za-z][A-Za-z0-9]*)(?:_([A-Za-z0-9]+))?$/.exec(internal);
  if (delta) {
    const [, letter, name, suffix] = delta;
    const head = `${greekLetter(letter)}${deltaGap}${name}`;
    if (suffix === undefined) return head;
    return `${head}.${suffix}`;
  }
  if (internal.startsWith(MARK)) {
    const p = /^([A-Za-z][A-Za-z0-9]*?)(?:_([A-Za-z0-9]+))?$/.exec(internal.slice(MARK.length));
    if (!p) return internal.slice(MARK.length);
    const [, base, suffix] = p;
    if (suffix === undefined) return base;
    return `${base}.${suffix}`;
  }
  // Unmarked: a Greek name (rho__), or an engine name that reached a message (Pi, Ln, ...).
  const m = /^([A-Za-z][A-Za-z0-9]*?)(__)?(?:_([A-Za-z0-9]+))?$/.exec(internal);
  if (!m) return internal;
  const [, base, greek, suffix] = m;
  // Engine names that can reach a message: the constant Pi and function heads (Ln, Sin, Max, ...).
  const engineWord = base === 'Pi' ? greekLetter('pi') : FUNCTIONS.has(base.toLowerCase()) && base !== base.toLowerCase() ? base.toLowerCase() : null;
  const head = greek ? greekLetter(base) : engineWord ?? base;
  if (suffix === undefined) return head;
  return greek ? `${head}.${suffix}` : `${head}_${suffix}`; // an engine name's own subscript (Pi_1) keeps "_"
}
