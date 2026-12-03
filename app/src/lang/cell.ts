// A cell's kind and its parts, parsed to MathJSON (CELL_LANGUAGE.md §2, §4, §7).
import type { ComputeEngine } from '@cortex-js/compute-engine';
import { lex, print, type Token } from './lexer.ts';
import { lex as lexInner } from './lexer.ts';
import { resolveNames, internalName, displayName, FUNCTIONS, type IndexEvaluator } from './names.ts';
import { CellError } from './errors.ts';
import { scanCalls, parseFunctionHead, mentions, readParens, isOpenParen, type FunctionTable } from './functions.ts';
import { commentText } from './comment.ts';

export type CellKind = 'empty' | 'definition' | 'function-definition' | 'display' | 'display-in-units' | 'comparison' | 'expression' | 'plot';

export type PlotKeyword = 'xlabel' | 'ylabel' | 'title';
const PLOT_KEYWORDS: readonly PlotKeyword[] = ['xlabel', 'ylabel', 'title'];

export interface ParsedCell {
  kind: CellKind;
  target?: string;     // definition: engine symbol of the left side (function-definition: the function)
  params?: string[];   // function-definition: parameter names (engine symbols)
  lhs?: unknown;       // MathJSON (canonical) of the left side / whole expression
  rhs?: unknown;       // MathJSON of the right side (definition value, display unit, compared expression)
  names: string[];     // engine symbols used, from the unsimplified parse (so x/x still uses x); never parameters
  calls: string[];     // user-defined functions called (engine symbols, sorted)
  lhsLatex?: string;   // display-in-units: the LaTeX left of '='
  rhsLatex?: string;   // display-in-units: the LaTeX right of '=' (the requested unit)
  // A side that uses a vector or matrix (D038) keeps the engine's raw parse, with \times as Star (the cross
  // product): the canonical form would reorder products. array is true if any side does.
  array?: boolean;
  // plot (D039): each positional argument's raw array-side JSON (the first is x) and its LaTeX as typed;
  // keyword labels as plain text.
  curves?: unknown[];
  curveLatex?: string[];
  keywords?: Partial<Record<PlotKeyword, string>>;
}

const UNSUPPORTED_CMDS: Record<string, string> = {
  int: 'integrals', iint: 'integrals', iiint: 'integrals', oint: 'integrals',
  sum: 'sums', prod: 'products', lim: 'limits',
};

function rejectUnsupported(tokens: Token[]): void {
  for (const tok of tokens) {
    if (tok.t === 'env') throw new CellError('unsupported', /matrix$/.test(tok.name) ? 'matrices' : `"${tok.name}" environments`);
    if (tok.t === 'cmd' && UNSUPPORTED_CMDS[tok.name]) throw new CellError('unsupported', UNSUPPORTED_CMDS[tok.name]);
    if (tok.t === 'text') throw new CellError('text-not-label');
    if (tok.t === 'group') rejectUnsupported(tok.tokens);
    if (tok.t === 'matrix') tok.rows.flat().forEach(rejectUnsupported);
  }
}

// Engine symbols that are constants or special values, not names a student defines.
const NOT_NAMES = new Set(['Pi', 'ExponentialE', 'ImaginaryUnit', 'PositiveInfinity', 'NegativeInfinity',
  'ComplexInfinity', 'NaN', 'True', 'False', 'Nothing', 'Half', 'Indeterminate', 'Undefined']);

// Symbols used in a MathJSON expression (function heads excluded), sorted.
export function symbolsOf(json: unknown, into: string[] = []): string[] {
  const out = new Set(into);
  const walk = (j: unknown): void => {
    if (typeof j === 'string' && !j.startsWith("'") && !NOT_NAMES.has(j)) out.add(j);
    else if (Array.isArray(j)) j.slice(1).forEach(walk);
  };
  walk(json);
  return [...out].sort();
}

export function containsInvisibleOperator(json: unknown): boolean {
  return Array.isArray(json) && (json[0] === 'InvisibleOperator' || json.slice(1).some(containsInvisibleOperator));
}

interface Side { json: unknown; raw: unknown; array: boolean }

// True if raw MathJSON has a matrix literal or one of the given array names (D038).
function usesArrayNames(json: unknown, arrays: ReadonlySet<string>): boolean {
  if (typeof json === 'string') return arrays.has(json);
  return Array.isArray(json) && (json[0] === 'Matrix' || json[0] === 'linspace' || json.slice(1).some((j) => usesArrayNames(j, arrays)));
}

// \times as \star, so that the raw parse of an array side tells the cross product from the dot product.
const timesAsStar = (tokens: Token[]): Token[] => tokens.map((t): Token =>
  t.t === 'cmd' && t.name === 'times' ? { t: 'cmd', name: 'star' }
    : t.t === 'group' ? { t: 'group', tokens: timesAsStar(t.tokens) }
    : t.t === 'matrix' ? { ...t, rows: t.rows.map((r) => r.map(timesAsStar)) } : t);

function parseSide(tokens: Token[], ce: ComputeEngine, evalIndex: IndexEvaluator, arrays: ReadonlySet<string> = new Set(),
                   forceArray = false): Side {
  if (tokens.length === 0) throw new CellError('unparseable');
  const latex = resolveNames(tokens, evalIndex);
  const raw = ce.parse(latex, { form: 'raw' }); // not canonicalized: implied products are still visible
  if (containsInvisibleOperator(raw.json)) throw new CellError('implied-multiplication');
  if (!raw.isValid) throw new CellError('unparseable');
  if (forceArray || usesArrayNames(raw.json, arrays)) {
    // On an array side, \times is the cross product and ^T the transpose (D038); elsewhere T is a name.
    const starred = ce.parse(resolveNames(timesAsStar(tokens), evalIndex, { transpose: true }), { form: 'raw' });
    if (!starred.isValid) throw new CellError('unparseable');
    return { json: starred.json, raw: raw.json, array: true };
  }
  const expr = ce.parse(latex);
  if (!expr.isValid) throw new CellError('unparseable');
  return { json: expr.json, raw: raw.json, array: false };
}

const mentionsPlot = (tokens: Token[]): boolean => tokens.some((t) =>
  (t.t === 'name' && t.text === 'plot') || (t.t === 'group' && mentionsPlot(t.tokens)) || (t.t === 'matrix' && t.rows.flat().some(mentionsPlot)));

// plot(x, y1, y2, …, xlabel="…", ylabel="…", title="…") as the whole cell (D039). Inside it, "=" after a
// keyword sets that keyword; every positional argument is parsed as an array side.
function plotCell(tokens: Token[], ce: ComputeEngine, evalIndex: IndexEvaluator, functions: FunctionTable,
                  arrays: ReadonlySet<string>): ParsedCell {
  const first = tokens[0];
  if (first?.t === 'name' && first.text === 'plot' && tokens[1]?.t === 'define') throw new CellError('builtin-redefinition', 'plot');
  if (first?.t !== 'name' || first.text !== 'plot' || !isOpenParen(tokens, 1)) throw new CellError('plot-whole-cell');
  const { args, next } = readParens(tokens, 1);
  if (next !== tokens.length) throw new CellError('plot-whole-cell');
  const positional: Token[][] = [];
  const keywords: Partial<Record<PlotKeyword, string>> = {};
  for (const arg of args) {
    const [k, eq, value] = arg;
    if (k?.t === 'name' && eq?.t === 'char' && eq.ch === '=') {
      const key = PLOT_KEYWORDS.find((w) => w === k.text);
      if (!key) throw new CellError('plot-keyword', `plot has no keyword ${k.text}; use xlabel, ylabel or title`);
      if (keywords[key] !== undefined) throw new CellError('plot-keyword', `${key} is given twice`);
      if (arg.length !== 3 || value?.t !== 'text') throw new CellError('plot-keyword', `${key} needs text in quotes, like ${key}="Time (s)"`);
      keywords[key] = commentText(value.raw).replace(/^"([\s\S]*)"$/, '$1'); // the " typed around a label are shown, not part of it
      continue;
    }
    if (Object.keys(keywords).length > 0) throw new CellError('plot-keyword', 'keywords come after the curves');
    positional.push(arg);
  }
  if (positional.length < 2) throw new CellError('plot-arguments', 'plot needs x and at least one y: plot(x, y)');
  const calls = new Set<string>();
  const names: string[] = [];
  const curves = positional.map((arg) => {
    rejectUnsupported(arg);
    for (const c of scanCalls(arg, functions, evalIndex)) calls.add(c);
    const s = parseSide(arg, ce, evalIndex, arrays, true);
    names.push(...symbolsOf(s.raw));
    return s.json;
  });
  return { kind: 'plot', curves, curveLatex: positional.map(print), keywords, names: [...new Set(names)].sort(),
           calls: [...calls].sort(), array: true };
}

function checkTargetName(target: string, builtins: ReadonlySet<string>): void {
  if (builtins.has(target)) throw new CellError('builtin-redefinition', displayName(target));
}

function definitionTarget(tokens: Token[], evalIndex: IndexEvaluator, builtins: ReadonlySet<string>): string {
  if (tokens[0]?.t === 'number') throw new CellError('name-starts-with-digit');
  const only = tokens.length === 1 ? tokens[0] : null;
  if (only?.t === 'name' && FUNCTIONS.has(only.text)) throw new CellError('builtin-redefinition', only.text);
  const target = internalName(tokens, evalIndex);
  if (target === null) throw new CellError('invalid-definition-target');
  checkTargetName(target, builtins);
  return target;
}

// name(p1, …) := body (D024). Recursion is checked before calls, so r(n-1) inside r reports recursion.
function functionDefinition(head: { name: string; params: Token[][] }, body: Token[], ce: ComputeEngine,
                            evalIndex: IndexEvaluator, builtins: ReadonlySet<string>, fns: FunctionTable,
                            arrays: ReadonlySet<string>): ParsedCell {
  const { name } = head;
  checkTargetName(name, builtins);
  const params = head.params.map((slice) => internalName(slice, evalIndex));
  // A subscript is resolved once, when the body is parsed, so it cannot depend on a parameter.
  const bodyIndex: IndexEvaluator = (inner) => {
    if (params.some((p) => p !== null && mentions(lexInner(inner), p, bodyIndex))) throw new CellError('subscript-parameter', inner);
    return evalIndex(inner);
  };
  if (mentions(body, name, bodyIndex)) throw new CellError('recursive-function', displayName(name));
  const valid = params.every((p): p is string => p !== null && !builtins.has(p) && !fns.has(p))
    && new Set(params).size === params.length;
  if (!valid) throw new CellError('function-parameters', displayName(name));
  const hidden = new Set(params as string[]);
  const calls = scanCalls(body, fns, bodyIndex, hidden);
  // A parameter hides a vector of the same name (D024), so the body is not an array side because of it.
  const s = parseSide(body, ce, bodyIndex, new Set([...arrays].filter((n) => !hidden.has(n))));
  if (s.array) throw new CellError('array-function'); // elements (x_2) are fine; whole arrays are not yet (D038)
  return { kind: 'function-definition', target: name, params: params as string[], rhs: s.json,
           names: symbolsOf(s.raw).filter((n) => !hidden.has(n)), calls };
}

// Precondition: every name in functions is bound in ce to a Function. The engine's raw parse reads
// f(3)^2 or f\left(3\right) as a call only when it knows f as a function (F035).
// arrays: the names that are vectors or matrices at this point (D038).
export function parseCell(source: string, ce: ComputeEngine, evalIndex: IndexEvaluator,
                          builtins: ReadonlySet<string>, functions: FunctionTable = new Map(),
                          arrays: ReadonlySet<string> = new Set()): ParsedCell {
  const tokens = lex(source);
  if (tokens.length === 0) return { kind: 'empty', names: [], calls: [] };
  if (mentionsPlot(tokens)) return plotCell(tokens, ce, evalIndex, functions, arrays);
  rejectUnsupported(tokens);

  const relations = tokens.flatMap((tok, i) =>
    tok.t === 'define' || tok.t === 'compare' || (tok.t === 'char' && tok.ch === '=') ? [i] : []);
  const defines = relations.filter((i) => tokens[i].t === 'define').length;
  if (defines > 0 && relations.length > 1) throw new CellError('define-combined');
  if (relations.length > 1) throw new CellError('multiple-equals');

  const calls = new Set<string>();
  const side = (toks: Token[]): Side => {
    for (const c of scanCalls(toks, functions, evalIndex)) calls.add(c);
    const s = parseSide(toks, ce, evalIndex, arrays);
    if (s.array) array = true;
    return s;
  };
  let array = false;
  const withArray = (c: ParsedCell): ParsedCell => (array ? { ...c, array } : c);
  const called = (): string[] => [...calls].sort();

  if (relations.length === 0) { const s = side(tokens); return withArray({ kind: 'expression', lhs: s.json, names: symbolsOf(s.raw), calls: called() }); }
  const r = relations[0];
  const left = tokens.slice(0, r);
  const right = tokens.slice(r + 1);
  const op = tokens[r];
  if (op.t === 'define') {
    const head = parseFunctionHead(left, evalIndex);
    if (head) return functionDefinition(head, right, ce, evalIndex, builtins, functions, arrays);
    const target = definitionTarget(left, evalIndex, builtins);
    const s = side(right);
    return withArray({ kind: 'definition', target, rhs: s.json, names: symbolsOf(s.raw), calls: called() });
  }
  const l = side(left);
  if (op.t === 'char' && right.length === 0) return withArray({ kind: 'display', lhs: l.json, names: symbolsOf(l.raw), calls: called() });
  const r2 = side(right);
  const names = symbolsOf(r2.raw, symbolsOf(l.raw));
  if (op.t === 'compare') return withArray({ kind: 'comparison', lhs: l.json, rhs: r2.json, names, calls: called() });
  return withArray({ kind: 'display-in-units', lhs: l.json, rhs: r2.json, lhsLatex: print(left), rhsLatex: print(right), names, calls: called() });
}
