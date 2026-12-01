// A cell's kind and its parts, parsed to MathJSON (CELL_LANGUAGE.md §2, §4, §7).
import type { ComputeEngine } from '@cortex-js/compute-engine';
import { lex, print, type Token } from './lexer.ts';
import { lex as lexInner } from './lexer.ts';
import { resolveNames, internalName, displayName, ENGINE_RESERVED, FUNCTIONS, type IndexEvaluator } from './names.ts';
import { CellError } from './errors.ts';
import { scanCalls, parseFunctionHead, mentions, type FunctionTable } from './functions.ts';

export type CellKind = 'empty' | 'definition' | 'function-definition' | 'display' | 'display-in-units' | 'comparison' | 'expression';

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
}

const UNSUPPORTED_CMDS: Record<string, string> = {
  int: 'integrals', iint: 'integrals', iiint: 'integrals', oint: 'integrals',
  sum: 'sums', prod: 'products', lim: 'limits',
};

function rejectUnsupported(tokens: Token[]): void {
  for (const tok of tokens) {
    if (tok.t === 'env') throw new CellError('unsupported', /matrix$/.test(tok.name) ? 'matrices' : `"${tok.name}" environments`);
    if (tok.t === 'cmd' && UNSUPPORTED_CMDS[tok.name]) throw new CellError('unsupported', UNSUPPORTED_CMDS[tok.name]);
    if (tok.t === 'group') rejectUnsupported(tok.tokens);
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

interface Side { json: unknown; raw: unknown }

function parseSide(tokens: Token[], ce: ComputeEngine, evalIndex: IndexEvaluator): Side {
  if (tokens.length === 0) throw new CellError('unparseable');
  const latex = resolveNames(tokens, evalIndex);
  const raw = ce.parse(latex, { form: 'raw' }); // not canonicalized: implied products are still visible
  if (containsInvisibleOperator(raw.json)) throw new CellError('implied-multiplication');
  const expr = ce.parse(latex);
  if (!raw.isValid || !expr.isValid) throw new CellError('unparseable');
  return { json: expr.json, raw: raw.json };
}

function checkTargetName(target: string, builtins: ReadonlySet<string>): void {
  if (builtins.has(target) || FUNCTIONS.has(target)) throw new CellError('builtin-redefinition', displayName(target));
  if (ENGINE_RESERVED.has(target)) throw new CellError('engine-reserved', displayName(target));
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
                            evalIndex: IndexEvaluator, builtins: ReadonlySet<string>, fns: FunctionTable): ParsedCell {
  const { name } = head;
  checkTargetName(name, builtins);
  const params = head.params.map((slice) => internalName(slice, evalIndex));
  // A subscript is resolved once, when the body is parsed, so it cannot depend on a parameter.
  const bodyIndex: IndexEvaluator = (inner) => {
    if (params.some((p) => p !== null && mentions(lexInner(inner), p, bodyIndex))) throw new CellError('subscript-parameter', inner);
    return evalIndex(inner);
  };
  if (mentions(body, name, bodyIndex)) throw new CellError('recursive-function', displayName(name));
  const valid = params.every((p): p is string => p !== null && !builtins.has(p) && !fns.has(p) && !ENGINE_RESERVED.has(p))
    && new Set(params).size === params.length;
  if (!valid) throw new CellError('function-parameters', displayName(name));
  const hidden = new Set(params as string[]);
  const calls = scanCalls(body, fns, bodyIndex, hidden);
  const s = parseSide(body, ce, bodyIndex);
  return { kind: 'function-definition', target: name, params: params as string[], rhs: s.json,
           names: symbolsOf(s.raw).filter((n) => !hidden.has(n)), calls };
}

// Precondition: every name in functions is bound in ce to a Function. The engine's raw parse reads
// f(3)^2 or f\left(3\right) as a call only when it knows f as a function (F035).
export function parseCell(source: string, ce: ComputeEngine, evalIndex: IndexEvaluator,
                          builtins: ReadonlySet<string>, functions: FunctionTable = new Map()): ParsedCell {
  const tokens = lex(source);
  if (tokens.length === 0) return { kind: 'empty', names: [], calls: [] };
  rejectUnsupported(tokens);

  const relations = tokens.flatMap((tok, i) =>
    tok.t === 'define' || tok.t === 'compare' || (tok.t === 'char' && tok.ch === '=') ? [i] : []);
  const defines = relations.filter((i) => tokens[i].t === 'define').length;
  if (defines > 0 && relations.length > 1) throw new CellError('define-combined');
  if (relations.length > 1) throw new CellError('multiple-equals');

  const calls = new Set<string>();
  const side = (toks: Token[]): Side => {
    for (const c of scanCalls(toks, functions, evalIndex)) calls.add(c);
    return parseSide(toks, ce, evalIndex);
  };
  const called = (): string[] => [...calls].sort();

  if (relations.length === 0) { const s = side(tokens); return { kind: 'expression', lhs: s.json, names: symbolsOf(s.raw), calls: called() }; }
  const r = relations[0];
  const left = tokens.slice(0, r);
  const right = tokens.slice(r + 1);
  const op = tokens[r];
  if (op.t === 'define') {
    const head = parseFunctionHead(left, evalIndex);
    if (head) return functionDefinition(head, right, ce, evalIndex, builtins, functions);
    const target = definitionTarget(left, evalIndex, builtins);
    const s = side(right);
    return { kind: 'definition', target, rhs: s.json, names: symbolsOf(s.raw), calls: called() };
  }
  const l = side(left);
  if (op.t === 'char' && right.length === 0) return { kind: 'display', lhs: l.json, names: symbolsOf(l.raw), calls: called() };
  const r2 = side(right);
  const names = symbolsOf(r2.raw, symbolsOf(l.raw));
  if (op.t === 'compare') return { kind: 'comparison', lhs: l.json, rhs: r2.json, names, calls: called() };
  return { kind: 'display-in-units', lhs: l.json, rhs: r2.json, lhsLatex: print(left), rhsLatex: print(right), names, calls: called() };
}
