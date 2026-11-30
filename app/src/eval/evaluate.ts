// Notebook evaluation: replay all cells top to bottom on a fresh engine (D001), binding definitions
// ourselves (D002) and building the text each cell displays (D012, D015, D019, D020, D022).
import { isFunction, type ComputeEngine, type BoxedExpression } from '@cortex-js/compute-engine';
import { lex } from '../lang/lexer.ts';
import { resolveNames, internalName, displayName, type IndexEvaluator } from '../lang/names.ts';
import { parseCell, symbolsOf, containsInvisibleOperator, type CellKind } from '../lang/cell.ts';
import { CellError, type ErrorCode } from '../lang/errors.ts';
import { numText } from '../lang/format.ts';
import { createEngine, unitLatex, valueLatex } from './units.ts';

export interface CellSource { id: string; source: string }

export type DiagnosticCode = 'undefined-symbol' | 'not-bound' | 'comparison-undecided' | 'not-a-number';
export interface Diagnostic { code: DiagnosticCode; message: string; symbol?: string }

export interface CellResult {
  id: string;
  kind: CellKind | 'invalid';
  error?: { code: ErrorCode; message: string };  // present iff kind === 'invalid'
  diagnostics: Diagnostic[];
  defines: string[];       // student spelling
  references: string[];    // student spelling, sorted
  displayLatex?: string;   // full text for the read-only result view (D021); absent if nothing to show
  value?: unknown;         // exact MathJSON value (definitions, displays)
}

const diag = {
  undefinedSymbol: (s: string, broken: boolean): Diagnostic => ({
    code: 'undefined-symbol', symbol: s,
    message: broken ? `${s} is not defined: its latest definition has an error` : `${s} is not defined`,
  }),
  notBound: (s: string): Diagnostic =>
    ({ code: 'not-bound', symbol: s, message: `${s} was not defined because this cell uses undefined names` }),
  undecided: (): Diagnostic => ({ code: 'comparison-undecided', message: 'this comparison cannot be decided' }),
  notANumber: (): Diagnostic => ({ code: 'not-a-number', message: 'this does not evaluate to a number' }),
};

// Display of value / requested unit (D015): the magnitude, the unit as typed, then any leftover unit.
function inUnitsLatex(ratio: BoxedExpression, lhsLatex: string, rhsLatex: string): string | null {
  if (isFunction(ratio) && ratio.operator === 'Quantity') {
    const [mag, unit] = ratio.ops;
    const m = numText(mag.json);
    return m === null ? null : `${lhsLatex}=${m}\\cdot ${rhsLatex}\\cdot ${unitLatex(unit.json, unit.latex)}`;
  }
  const m = numText(ratio.json);
  return m === null ? null : `${lhsLatex}=${m}\\cdot ${rhsLatex}`;
}

// Names known so far: those with a value, and those whose latest definition failed (so that later
// uses are flagged instead of silently using an older value).
interface Scope { defined: Set<string>; broken: Set<string>; builtins: ReadonlySet<string> }

function markBroken(scope: Scope, target: string | null): void {
  if (target === null || scope.builtins.has(target)) return;
  scope.defined.delete(target);
  scope.broken.add(target);
}

// The definition target of a cell that failed to parse, if its left side is still a name.
function targetOf(source: string, evalIndex: IndexEvaluator): string | null {
  try {
    const tokens = lex(source);
    const d = tokens.findIndex((t) => t.t === 'define');
    return d > 0 ? internalName(tokens.slice(0, d), evalIndex) : null;
  } catch {
    return null;
  }
}

export function evaluateNotebook(cells: CellSource[]): CellResult[] {
  const { ce, builtins } = createEngine();
  const scope: Scope = { defined: new Set(builtins), broken: new Set(), builtins };

  const evalIndex: IndexEvaluator = (inner) => {
    const latex = resolveNames(lex(inner), evalIndex);
    const raw = ce.parse(latex, { form: 'raw' });
    if (containsInvisibleOperator(raw.json)) throw new CellError('implied-multiplication');
    const missing = symbolsOf(raw.json).filter((s) => !scope.defined.has(s));
    if (missing.length) throw new CellError('subscript-undefined', missing.map(displayName).join(', '));
    const v = ce.parse(latex).evaluate().N().re;
    if (!Number.isInteger(v)) throw new CellError('subscript-not-integer', inner);
    return v;
  };

  return cells.map((cell) => {
    const out: CellResult = { id: cell.id, kind: 'invalid', diagnostics: [], defines: [], references: [] };
    try {
      evaluateCell(cell, out, ce, scope, evalIndex);
    } catch (e) {
      const err = e instanceof CellError ? e : new CellError('unparseable');
      Object.assign(out, { kind: 'invalid', defines: [], diagnostics: [], error: { code: err.code, message: err.message } });
      markBroken(scope, targetOf(cell.source, evalIndex));
    }
    return out;
  });
}

function evaluateCell(cell: CellSource, out: CellResult, ce: ComputeEngine, scope: Scope,
                      evalIndex: IndexEvaluator): void {
  const p = parseCell(cell.source, ce, evalIndex, scope.builtins);
  out.kind = p.kind;
  if (p.kind === 'empty') return;

  out.references = p.names.map(displayName).sort();
  const missing = p.names.filter((s) => !scope.defined.has(s));
  for (const s of missing) out.diagnostics.push(diag.undefinedSymbol(displayName(s), scope.broken.has(s)));
  const box = (json: unknown): BoxedExpression => ce.box(json as never);

  switch (p.kind) {
    case 'definition': {
      const target = p.target as string;
      out.defines = [displayName(target)];
      if (missing.length) {
        out.diagnostics.push(diag.notBound(displayName(target)));
        markBroken(scope, target);
        return;
      }
      const value = box(p.rhs).evaluate();
      ce.assign(target, value);
      scope.defined.add(target);
      scope.broken.delete(target);
      out.value = value.json;
      return;
    }
    case 'display': {
      if (missing.length) return;
      const value = box(p.lhs).evaluate();
      out.value = value.json;
      const shown = valueLatex(value.N());
      if (shown === null) out.diagnostics.push(diag.notANumber());
      else out.displayLatex = `${cell.source}${shown}`;
      return;
    }
    case 'display-in-units': {
      if (missing.length) return;
      const value = box(p.lhs).evaluate();
      out.value = value.json;
      const ratio = ce.box(['Divide', value.json, box(p.rhs).evaluate().json] as never).evaluate().N();
      const shown = inUnitsLatex(ratio, p.lhsLatex as string, p.rhsLatex as string);
      if (shown === null) out.diagnostics.push(diag.notANumber());
      else out.displayLatex = shown;
      return;
    }
    case 'comparison': {
      if (missing.length) return;
      const res = ce.box(['Equal', p.lhs, p.rhs] as never).evaluate().json;
      if (res === 'True' || res === 'False')
        out.displayLatex = `${cell.source}\\quad\\text{${res === 'True' ? 'true' : 'false'}}`;
      else out.diagnostics.push(diag.undecided());
      return;
    }
    case 'expression':
      return; // checked for errors and undefined names; nothing is shown
  }
}
