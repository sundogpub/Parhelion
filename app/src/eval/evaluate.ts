// Notebook evaluation: replay all cells top to bottom (D001), on a fresh engine for each section (D029), binding definitions
// ourselves (D002) and building the text each cell displays (D012, D015, D019, D020, D022).
import { isFunction, type ComputeEngine, type BoxedExpression } from '@cortex-js/compute-engine';
import { lex } from '../lang/lexer.ts';
import { resolveNames, internalName, displayName, type IndexEvaluator } from '../lang/names.ts';
import { parseCell, symbolsOf, containsInvisibleOperator, type CellKind } from '../lang/cell.ts';
import { CellError, type ErrorCode } from '../lang/errors.ts';
import { parseFunctionHead, containsCall, type FunctionTable } from '../lang/functions.ts';
import { numText } from '../lang/format.ts';
import { createEngine, unitLatex, valueLatex } from './units.ts';

export interface CellSource { id: string; source: string; type?: 'raw' | 'markdown' | 'section' }

export type DiagnosticCode = 'undefined-symbol' | 'not-bound' | 'comparison-undecided' | 'not-a-number';
export interface Diagnostic { code: DiagnosticCode; message: string; symbol?: string }

export interface CellResult {
  id: string;
  kind: CellKind | 'invalid' | 'section' | 'text';
  error?: { code: ErrorCode; message: string };  // present iff kind === 'invalid'
  diagnostics: Diagnostic[];
  defines: string[];       // student spelling
  references: string[];    // student spelling, sorted
  displayLatex?: string;   // full text for the read-only result view (D021); absent if nothing to show
  value?: unknown;         // exact MathJSON value (definitions, displays)
}

const diag = {
  // Below a section break the message says where the name is missing (D029).
  undefinedSymbol: (s: string, broken: boolean, belowBreak: boolean): Diagnostic => {
    const base = `${s} is not defined${belowBreak ? ' in this section' : ''}`;
    return { code: 'undefined-symbol', symbol: s, message: broken ? `${base}: its latest definition has an error` : base };
  },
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
// uses are flagged instead of silently using an older value). Functions are defined once (D026);
// a function whose definition failed stays known (ok: false) so later calls report it. usedBy maps a
// variable to the first function whose body uses it: it cannot be redefined below that function (D027).
interface FunctionEntry { params: string[]; ok: boolean }
// belowBreak: this scope belongs to a section that starts at a section break (D029).
interface Scope {
  defined: Set<string>; broken: Set<string>; builtins: ReadonlySet<string>;
  functions: Map<string, FunctionEntry>; usedBy: Map<string, string>; belowBreak: boolean;
  bind(names: Iterable<string>): void; // binds core units on first use (units.ts)
}

function markBroken(scope: Scope, target: string | null): void {
  if (target === null || scope.builtins.has(target) || scope.functions.has(target) || scope.usedBy.has(target)) return;
  scope.defined.delete(target);
  scope.broken.add(target);
}

// The definition target of a cell that failed, if its left side is still a name, or a function head
// (then with its parameter count).
function targetOf(source: string, evalIndex: IndexEvaluator): { name: string; arity?: number } | null {
  try {
    const tokens = lex(source);
    const d = tokens.findIndex((t) => t.t === 'define');
    if (d <= 0) return null;
    const head = parseFunctionHead(tokens.slice(0, d), evalIndex);
    if (head) return { name: head.name, arity: head.params.length };
    const name = internalName(tokens.slice(0, d), evalIndex);
    return name === null ? null : { name };
  } catch {
    return null;
  }
}

// A stand-in binding for a function whose definition failed: later raw parses then read its calls as
// calls (F035). It is never evaluated: calls to a function that is not ok are flagged first, and
// subscripts cannot contain calls. Returns false if the engine refuses the binding.
function bindPlaceholder(ce: ComputeEngine, name: string, arity: number): boolean {
  try {
    ce.assign(name, ce.box(['Function', 0, ...Array.from({ length: arity }, (_, i) => `p${i + 1}`)] as never));
    return true;
  } catch {
    return false;
  }
}

// D027's message: the variable, the function that uses it, and that function with the variable added.
function usedByMessage(variable: string, fn: string, entry: FunctionEntry): string {
  const v = displayName(variable);
  const f = displayName(fn);
  const params = [...entry.params.map(displayName), v].join(', ');
  return `${v} is used by the function ${f} above and cannot be redefined. Pass it as a parameter, ${f}(${params}), or edit the definition of ${v} above.`;
}

// Everything one section evaluates in: an engine, the names known so far, and the index evaluator.
interface Section { ce: ComputeEngine; scope: Scope; evalIndex: IndexEvaluator }

function newSection(belowBreak: boolean): Section {
  const { ce, builtins, bind } = createEngine();
  const scope: Scope = { defined: new Set(builtins), broken: new Set(), builtins, functions: new Map(), usedBy: new Map(), belowBreak, bind };

  const evalIndex: IndexEvaluator = (inner) => {
    if (containsCall(lex(inner), evalIndex)) throw new CellError('subscript-call', inner);
    const latex = resolveNames(lex(inner), evalIndex);
    const raw = ce.parse(latex, { form: 'raw' });
    if (containsInvisibleOperator(raw.json)) throw new CellError('implied-multiplication');
    const missing = symbolsOf(raw.json).filter((s) => !scope.defined.has(s));
    if (missing.length) throw new CellError('subscript-undefined', missing.map(displayName).join(', '));
    bind(symbolsOf(raw.json));
    const v = ce.parse(latex).evaluate().N().re;
    if (!Number.isInteger(v)) throw new CellError('subscript-not-integer', inner);
    return v;
  };
  return { ce, scope, evalIndex };
}

export function evaluateNotebook(cells: CellSource[]): CellResult[] {
  let section = newSection(false);
  return cells.map((cell) => {
    // A section break starts from scratch: nothing defined above it is visible below it (D029).
    if (cell.type === 'section') {
      section = newSection(true);
      return { id: cell.id, kind: 'section', diagnostics: [], defines: [], references: [] };
    }
    // Raw and Markdown cells are text: never evaluated, no effect on names (D030).
    if (cell.type === 'raw' || cell.type === 'markdown') return { id: cell.id, kind: 'text', diagnostics: [], defines: [], references: [] };
    const { ce, scope, evalIndex } = section;
    const out: CellResult = { id: cell.id, kind: 'invalid', diagnostics: [], defines: [], references: [] };
    try {
      evaluateCell(cell, out, ce, scope, evalIndex);
    } catch (e) {
      const err = e instanceof CellError ? e : new CellError('unparseable');
      Object.assign(out, { kind: 'invalid', defines: [], diagnostics: [], error: { code: err.code, message: err.message } });
      const t = targetOf(cell.source, evalIndex);
      if (t?.arity === undefined) markBroken(scope, t?.name ?? null);
      else if (!scope.functions.has(t.name) && !scope.defined.has(t.name) && !scope.broken.has(t.name)
               && bindPlaceholder(ce, t.name, t.arity)) {
        scope.functions.set(t.name, { params: Array.from({ length: t.arity }, (_, i) => `p${i + 1}`), ok: false });
      }
    }
    return out;
  });
}

function evaluateCell(cell: CellSource, out: CellResult, ce: ComputeEngine, scope: Scope,
                      evalIndex: IndexEvaluator): void {
  const table: FunctionTable = new Map([...scope.functions].map(([name, e]) => [name, e.params.length]));
  const p = parseCell(cell.source, ce, evalIndex, scope.builtins, table);
  out.kind = p.kind;
  if (p.kind === 'empty') return;
  scope.bind(p.names);

  out.references = [...p.names, ...p.calls].map(displayName).sort();
  const missing = p.names.filter((s) => !scope.defined.has(s));
  for (const s of missing) out.diagnostics.push(diag.undefinedSymbol(displayName(s), scope.broken.has(s), scope.belowBreak));
  const brokenCalls = p.calls.filter((c) => !scope.functions.get(c)?.ok);
  for (const c of brokenCalls) out.diagnostics.push(diag.undefinedSymbol(displayName(c), true, scope.belowBreak));
  const blocked = missing.length > 0 || brokenCalls.length > 0;
  const box = (json: unknown): BoxedExpression => ce.box(json as never);

  switch (p.kind) {
    case 'function-definition': {
      const target = p.target as string;
      const params = p.params as string[];
      if (scope.functions.has(target)) throw new CellError('function-redefined', displayName(target));
      if (scope.defined.has(target) || scope.broken.has(target)) throw new CellError('variable-not-function', displayName(target));
      out.defines = [displayName(target)];
      if (blocked) {
        out.diagnostics.push(diag.notBound(displayName(target)));
        if (bindPlaceholder(ce, target, params.length)) scope.functions.set(target, { params, ok: false });
        return;
      }
      ce.assign(target, ce.box(['Function', p.rhs, ...params] as never));
      scope.functions.set(target, { params, ok: true });
      for (const n of p.names) if (!scope.usedBy.has(n)) scope.usedBy.set(n, target);
      return;
    }
    case 'definition': {
      const target = p.target as string;
      if (scope.functions.has(target)) throw new CellError('function-redefined', displayName(target));
      const user = scope.usedBy.get(target);
      if (user !== undefined)
        throw new CellError('variable-used-by-function', usedByMessage(target, user, scope.functions.get(user) as FunctionEntry));
      out.defines = [displayName(target)];
      if (blocked) {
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
      if (blocked) return;
      const value = box(p.lhs).evaluate();
      out.value = value.json;
      const shown = valueLatex(value.N());
      if (shown === null) out.diagnostics.push(diag.notANumber());
      else out.displayLatex = `${cell.source}${shown}`;
      return;
    }
    case 'display-in-units': {
      if (blocked) return;
      const value = box(p.lhs).evaluate();
      out.value = value.json;
      const ratio = ce.box(['Divide', value.json, box(p.rhs).evaluate().json] as never).evaluate().N();
      const shown = inUnitsLatex(ratio, p.lhsLatex as string, p.rhsLatex as string);
      if (shown === null) out.diagnostics.push(diag.notANumber());
      else out.displayLatex = shown;
      return;
    }
    case 'comparison': {
      if (blocked) return;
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
