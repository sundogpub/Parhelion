// Names (D004, D009, D016, F025): resolve the names in a cell's tokens to engine symbols.
//   plain name           x, meter, x2        -> u_x, u_meter, u_x2   (D028: the u_ marker)
//   Greek letter         \rho                -> rho__     (\pi is not renamed: it is the constant)
//   named subscript      x.abs, x_{\mathrm{abs}}  -> u_x_abs;  \rho.air -> rho___air
//   index subscript      x_{j+1}             -> u_x_<integer>, the subscript evaluated by evalIndex
//   difference name      \Delta x, \delta q   -> Delta__x, delta__q   (D025; \Delta.x stays Delta___x)
// Students cannot type '_' inside a name, so internal names never collide with typed ones.
import { print, type Token } from './lexer.ts';
import { CellError } from './errors.ts';

export const FUNCTIONS: ReadonlySet<string> = new Set([
  'sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'ln', 'log', 'exp', 'arcsin', 'arccos', 'arctan',
  'sinh', 'cosh', 'tanh', 'min', 'max',
]);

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

// An optional subscript at tokens[j]: its suffix (without '_') and the index after it.
function readSub(tokens: Token[], j: number, evalIndex: IndexEvaluator): { suffix: string | null; next: number } {
  const tok = tokens[j];
  const after = tokens[j + 1];
  if (tok?.t === 'char' && tok.ch === '.' && after?.t === 'name') return { suffix: after.text, next: j + 2 };
  if (tok?.t !== 'char' || tok.ch !== '_') return { suffix: null, next: j };
  if (!after) throw new CellError('unparseable');
  const inner = after.t === 'group' ? after.tokens : [after];
  const [a, b] = inner;
  if (inner.length === 2 && a.t === 'cmd' && a.name === 'mathrm' && b.t === 'group'
      && b.tokens.length === 1 && b.tokens[0].t === 'name') return { suffix: b.tokens[0].text, next: j + 2 };
  if (inner.length === 1 && a.t === 'number' && /^\d+$/.test(a.text)) return { suffix: a.text, next: j + 2 };
  return { suffix: String(evalIndex(print(inner))), next: j + 2 };
}

export function readName(tokens: Token[], i: number, evalIndex: IndexEvaluator): { internal: string; next: number } | null {
  const b = readBase(tokens, i);
  if (!b) return null;
  const s = readSub(tokens, b.next, evalIndex);
  return { internal: s.suffix === null ? b.base : `${b.base}_${s.suffix}`, next: s.next };
}

function resolveTokens(tokens: Token[], evalIndex: IndexEvaluator): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; ) {
    const tok = tokens[i];
    const n = readName(tokens, i, evalIndex);
    if (n) {
      out.push({ t: 'cmd', name: 'operatorname' }, { t: 'group', tokens: [{ t: 'name', text: n.internal }] });
      i = n.next;
    } else if (tok.t === 'name') { // a function word: sin -> \sin
      out.push({ t: 'cmd', name: tok.text });
      i++;
    } else if (tok.t === 'group') {
      out.push({ t: 'group', tokens: resolveTokens(tok.tokens, evalIndex) });
      i++;
    } else if (tok.t === 'matrix') {
      out.push({ ...tok, rows: tok.rows.map((r) => r.map((c) => resolveTokens(c, evalIndex))) });
      i++;
    } else {
      out.push(tok);
      i++;
    }
  }
  return out;
}

// Engine-ready LaTeX: every name wrapped as \operatorname{internal}.
export function resolveNames(tokens: Token[], evalIndex: IndexEvaluator): string {
  return print(resolveTokens(tokens, evalIndex));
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
  const delta = /^(Delta|delta)__([A-Za-z][A-Za-z0-9]*)(?:_([A-Za-z0-9]+))?$/.exec(internal);
  if (delta) {
    const [, letter, name, suffix] = delta;
    const head = `${greekLetter(letter)}${deltaGap}${name}`;
    if (suffix === undefined) return head;
    return /^\d+$/.test(suffix) ? `${head}_${suffix}` : `${head}.${suffix}`;
  }
  if (internal.startsWith(MARK)) {
    const p = /^([A-Za-z][A-Za-z0-9]*?)(?:_([A-Za-z0-9]+))?$/.exec(internal.slice(MARK.length));
    if (!p) return internal.slice(MARK.length);
    const [, base, suffix] = p;
    if (suffix === undefined) return base;
    return /^\d+$/.test(suffix) ? `${base}_${suffix}` : `${base}.${suffix}`;
  }
  // Unmarked: a Greek name (rho__), or an engine name that reached a message (Pi, Ln, ...).
  const m = /^([A-Za-z][A-Za-z0-9]*?)(__)?(?:_([A-Za-z0-9]+))?$/.exec(internal);
  if (!m) return internal;
  const [, base, greek, suffix] = m;
  // Engine names that can reach a message: the constant Pi and function heads (Ln, Sin, Max, ...).
  const engineWord = base === 'Pi' ? greekLetter('pi') : FUNCTIONS.has(base.toLowerCase()) && base !== base.toLowerCase() ? base.toLowerCase() : null;
  const head = greek ? greekLetter(base) : engineWord ?? base;
  if (suffix === undefined) return head;
  return /^\d+$/.test(suffix) ? `${head}_${suffix}` : `${head}.${suffix}`;
}
