// The groups that Space marks, one level per press (D045): the operand just left of the caret, the product
// it belongs to, then the terms back to a relation or comma. Read on the cell language's own tokens (D004),
// so a typed name such as sin is one operand, not three letters as MathLive's words would have it.
import { lex, type Token } from './lexer.ts';
import { GREEK } from './names.ts';

// Lexed, with a one-token power or subscript wrapped as a group: MathLive prints a^2 in some ranges and
// a^{2} in others, and both must compare equal. Null when the LaTeX is a fragment the lexer refuses.
export function scopeTokens(latex: string): Token[] | null {
  try {
    return normalize(lex(latex));
  } catch {
    return null;
  }
}

function normalize(tokens: Token[]): Token[] {
  const out: Token[] = [];
  tokens.forEach((t, k) => {
    const prev = tokens[k - 1];
    const script = prev?.t === 'char' && (prev.ch === '^' || prev.ch === '_');
    if (t.t === 'group') out.push({ t: 'group', tokens: normalize(t.tokens) });
    else if (script) out.push({ t: 'group', tokens: [t] });
    else out.push(t);
  });
  return out;
}

// Whether part is exactly the last tokens of whole: a range that starts inside a nested group (a
// fraction's denominator, say) is not, since that group is a single token of whole.
export function isTopLevelSuffix(whole: Token[], part: Token[]): boolean {
  if (part.length > whole.length) return false;
  return JSON.stringify(whole.slice(whole.length - part.length)) === JSON.stringify(part);
}

const CONSTANTS: ReadonlySet<string> = new Set(['pi', 'exponentialE', 'imaginaryI']);
const PRODUCT: ReadonlySet<string> = new Set(['cdot', 'times']);
const NOT_A_FUNCTION: ReadonlySet<string> = new Set([...PRODUCT, 'frac', 'sqrt', 'left', 'right', 'operatorname']);

const isChar = (t: Token | undefined, ...chs: string[]): boolean => t?.t === 'char' && chs.includes(t.ch);
const isCmd = (t: Token | undefined, ...names: string[]): boolean => t?.t === 'cmd' && names.includes(t.name);

// Where the \left that matches the \right at index right stands, or -1.
function matchingLeft(tokens: Token[], right: number): number {
  let depth = 0;
  for (let k = right; k >= 0; k--) {
    if (isCmd(tokens[k], 'right')) depth++;
    else if (isCmd(tokens[k], 'left') && --depth === 0) return k;
  }
  return -1;
}

// A function name ending just before index k (sin, ln, a typed name, \operatorname{f}, \log_{10}): its start.
function functionNameStart(tokens: Token[], k: number): number | null {
  let j = k;
  if (tokens[j - 1]?.t === 'group' && isChar(tokens[j - 2], '_')) j -= 2; // \log_{10}
  const t = tokens[j - 1];
  if (t?.t === 'name') return j - 1;
  if (t?.t === 'cmd' && !NOT_A_FUNCTION.has(t.name)) return j - 1;
  if (t?.t === 'group' && isCmd(tokens[j - 2], 'operatorname')) return j - 2;
  return null;
}

// The start of the primary (no powers, subscripts or labels) ending just before index end, or null.
function primaryStart(tokens: Token[], end: number): number | null {
  const t = tokens[end - 1];
  if (!t) return null;
  if (t.t === 'name' || t.t === 'number' || t.t === 'matrix' || t.t === 'env') return end - 1;
  if (t.t === 'cmd') return GREEK.has(t.name) || CONSTANTS.has(t.name) ? end - 1 : null;
  if (t.t === 'group') {
    if (tokens[end - 2]?.t === 'group' && isCmd(tokens[end - 3], 'frac')) return end - 3;
    if (isCmd(tokens[end - 2], 'sqrt', 'operatorname')) return end - 2;
    if (isChar(tokens[end - 2], ']')) { // \sqrt[n]{…}
      for (let k = end - 3; k >= 1; k--) if (isChar(tokens[k], '[')) return isCmd(tokens[k - 1], 'sqrt') ? k - 1 : null;
      return null;
    }
    return end - 1;
  }
  if (isCmd(tokens[end - 2], 'right')) {
    const left = matchingLeft(tokens, end - 2);
    if (left < 0) return null;
    return functionNameStart(tokens, left) ?? left;
  }
  return null;
}

// The start of the operand ending just before index end: a primary with any powers, subscripts and labels.
function operandStart(tokens: Token[], end: number): number | null {
  let j = end;
  for (;;) {
    if (tokens[j - 1]?.t === 'group' && isChar(tokens[j - 2], '^', '_')) { j -= 2; continue; }
    const label = tokens[j - 1];
    if ((label?.t === 'name' || label?.t === 'number') && isChar(tokens[j - 2], '.') && j - 2 > 0) { j -= 2; continue; }
    break;
  }
  return primaryStart(tokens, j);
}

// The start of the product ending at end: operands joined by · or × or written side by side.
function productStart(tokens: Token[], end: number): number | null {
  let start = operandStart(tokens, end);
  if (start === null) return null;
  for (;;) {
    const joined = tokens[start - 1]?.t === 'cmd' && PRODUCT.has((tokens[start - 1] as { name: string }).name);
    const next = operandStart(tokens, joined ? start - 1 : start);
    if (next === null) return start;
    start = next;
  }
}

// The start of the terms ending at end: back to a relation or comma outside parentheses, or the start.
function termsStart(tokens: Token[], end: number): number {
  let depth = 0;
  for (let k = end - 1; k >= 0; k--) {
    const t = tokens[k];
    if (isCmd(t, 'right')) depth++;
    else if (isCmd(t, 'left')) depth--;
    else if (depth === 0 && (t.t === 'define' || t.t === 'compare' || isChar(t, '=', ','))) return k + 1;
  }
  return 0;
}

// How many tokens left of the caret each Space marks: operand, product, terms; increasing, no repeats.
export function scopeLevels(tokens: Token[]): number[] {
  const end = tokens.length;
  const operand = operandStart(tokens, end);
  if (operand === null) return [];
  const starts = [operand, productStart(tokens, end) ?? operand, termsStart(tokens, end)];
  const counts: number[] = [];
  for (const s of starts) {
    const n = end - s;
    if (n > 0 && (counts.length === 0 || n > counts[counts.length - 1])) counts.push(n);
  }
  return counts;
}
