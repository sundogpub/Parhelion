// A cell's kind and its parts, parsed to MathJSON (CELL_LANGUAGE.md §2, §4, §7).
import type { ComputeEngine } from '@cortex-js/compute-engine';
import { lex, print, type Token } from './lexer.ts';
import { resolveNames, internalName, displayName, ENGINE_RESERVED, FUNCTIONS, GREEK, type IndexEvaluator } from './names.ts';
import { CellError } from './errors.ts';

export type CellKind = 'empty' | 'definition' | 'display' | 'display-in-units' | 'comparison' | 'expression';

export interface ParsedCell {
  kind: CellKind;
  target?: string;     // definition: engine symbol of the left side
  lhs?: unknown;       // MathJSON (canonical) of the left side / whole expression
  rhs?: unknown;       // MathJSON of the right side (definition value, display unit, compared expression)
  names: string[];     // engine symbols used, from the unsimplified parse (so x/x still uses x)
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

const isOpenParen = (tokens: Token[], i: number): boolean => {
  const a = tokens[i];
  const b = tokens[i + 1];
  return (a?.t === 'char' && a.ch === '(') || (a?.t === 'cmd' && a.name === 'left' && b?.t === 'char' && b.ch === '(');
};

// D024: a name directly followed by '(' is function notation (not yet supported).
function rejectFunctionSyntax(tokens: Token[]): void {
  tokens.forEach((tok, i) => {
    const spelled = tok.t === 'name' && !FUNCTIONS.has(tok.text) ? tok.text
      : tok.t === 'cmd' && GREEK.has(tok.name) ? `\\${tok.name}` : null;
    if (spelled && isOpenParen(tokens, i + 1)) throw new CellError('function-syntax', spelled);
    if (tok.t === 'group') rejectFunctionSyntax(tok.tokens);
  });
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

function definitionTarget(tokens: Token[], evalIndex: IndexEvaluator, builtins: ReadonlySet<string>): string {
  if (tokens[0]?.t === 'number') throw new CellError('name-starts-with-digit');
  const only = tokens.length === 1 ? tokens[0] : null;
  if (only?.t === 'name' && FUNCTIONS.has(only.text)) throw new CellError('builtin-redefinition', only.text);
  const target = internalName(tokens, evalIndex);
  if (target === null) throw new CellError('invalid-definition-target');
  if (builtins.has(target) || FUNCTIONS.has(target)) throw new CellError('builtin-redefinition', displayName(target));
  if (ENGINE_RESERVED.has(target)) throw new CellError('engine-reserved', displayName(target));
  return target;
}

export function parseCell(source: string, ce: ComputeEngine, evalIndex: IndexEvaluator,
                          builtins: ReadonlySet<string>): ParsedCell {
  const tokens = lex(source);
  if (tokens.length === 0) return { kind: 'empty', names: [] };
  rejectUnsupported(tokens);

  const relations = tokens.flatMap((tok, i) =>
    tok.t === 'define' || tok.t === 'compare' || (tok.t === 'char' && tok.ch === '=') ? [i] : []);
  const defines = relations.filter((i) => tokens[i].t === 'define').length;
  if (defines > 0 && relations.length > 1) throw new CellError('define-combined');
  if (relations.length > 1) throw new CellError('multiple-equals');
  rejectFunctionSyntax(tokens);

  if (relations.length === 0) { const s = parseSide(tokens, ce, evalIndex); return { kind: 'expression', lhs: s.json, names: symbolsOf(s.raw) }; }
  const r = relations[0];
  const left = tokens.slice(0, r);
  const right = tokens.slice(r + 1);
  const op = tokens[r];
  if (op.t === 'define') {
    const target = definitionTarget(left, evalIndex, builtins);
    const s = parseSide(right, ce, evalIndex);
    return { kind: 'definition', target, rhs: s.json, names: symbolsOf(s.raw) };
  }
  const l = parseSide(left, ce, evalIndex);
  if (op.t === 'char' && right.length === 0) return { kind: 'display', lhs: l.json, names: symbolsOf(l.raw) };
  const r2 = parseSide(right, ce, evalIndex);
  const names = symbolsOf(r2.raw, symbolsOf(l.raw));
  if (op.t === 'compare') return { kind: 'comparison', lhs: l.json, rhs: r2.json, names };
  return { kind: 'display-in-units', lhs: l.json, rhs: r2.json, lhsLatex: print(left), rhsLatex: print(right), names };
}
