// Notebook evaluation: replay all cells top to bottom (D001), on a fresh engine for each section (D029), binding definitions
// ourselves (D002) and building the text each cell displays (D012, D015, D019, D020, D022).
import { isFunction, type ComputeEngine, type BoxedExpression } from '@cortex-js/compute-engine';
import { lex } from '../lang/lexer.ts';
import { resolveNames, internalName, displayName, elementOf, elementSymbol, type IndexEvaluator } from '../lang/names.ts';
import { parseCell, symbolsOf, containsInvisibleOperator, type CellKind } from '../lang/cell.ts';
import { CellError, type ErrorCode } from '../lang/errors.ts';
import { parseFunctionHead, containsCall, type FunctionTable } from '../lang/functions.ts';
import { numText } from '../lang/format.ts';
import { splitComment } from '../lang/comment.ts';
import { createEngine, resultUnitLatex, valueLatex, scalarOf, quantityJson, dimLatex, dimText, dimensionedArgument, resolveMinMax, imaginaryTimesUnit } from './units.ts';
import { evalArray, type ArrayValue, type ArrayContext, type Val } from './arrays.ts';
import { plotData, type PlotData } from './plot.ts';
import { defaultUnitTable, type UnitTable } from './unit-table.ts';
import type { ModuleReport } from './modules.ts';
import { uprightUnits } from '../lang/upright.ts';

export interface CellSource { id: string; source: string; type?: 'raw' | 'markdown' | 'section' }

export type DiagnosticCode = 'undefined-symbol' | 'not-bound' | 'comparison-undecided' | 'not-a-number' | 'redefined-after-use'
  | 'unused-parameter' | 'not-real';
export interface Diagnostic { code: DiagnosticCode; message: string; symbol?: string }

export interface CellResult {
  id: string;
  kind: CellKind | 'invalid' | 'section' | 'text';
  error?: { code: ErrorCode; message: string };  // present iff kind === 'invalid'
  diagnostics: Diagnostic[];
  defines: string[];       // student spelling
  references: string[];    // student spelling, sorted
  displayLatex?: string;
  plot?: PlotData;         // a plot cell's chart (D039)   // full text for the read-only result view (D021); absent if nothing to show
  value?: unknown;         // exact MathJSON value (definitions, displays)
  binding?: Binding;       // what a successful definition bound (internal names), for modules (D033)
  comment?: string;        // the cell's comment as plain text (D037), shown beside the view
  array?: true;            // the cell defines a vector or matrix, or assigns one of its elements (D038)
}

// A value, or a function's parameters and body (MathJSON, internal names).
export interface Binding { name: string; value?: unknown; params?: string[]; body?: unknown }
export type Def = Omit<Binding, 'name'>;

// What every section starts from (D029, D031, D033): names bound on first use (table units and module
// constants, already resolved by precedence), which of them are units, module functions (bound at once,
// they must be known before parsing, F035), the modules' private names (bound at once: module function
// bodies use only these), and the public names that come from modules.
export interface Environment {
  table: UnitTable;
  values: ReadonlyMap<string, unknown>;
  units: ReadonlySet<string>;
  functions: ReadonlyMap<string, Def>;
  privates: ReadonlyMap<string, Def>;
  publicNames: ReadonlySet<string>;
  reports: readonly ModuleReport[];
}

// The environment of a unit table and no modules.
export function tableEnvironment(table: UnitTable): Environment {
  return { table, values: table.bindings, units: new Set(table.symbols), functions: new Map(), privates: new Map(), publicNames: new Set(), reports: [] };
}

let cachedDefault: Environment | null = null;
export function defaultEnvironment(): Environment {
  cachedDefault ??= tableEnvironment(defaultUnitTable());
  return cachedDefault;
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
  // D032: a name redefined after a cell above in the same section used it.
  // D034: almost always a typo in the body, such as mg (milligram) for m*g.
  unusedParameter: (f: string, p: string): Diagnostic =>
    ({ code: 'unused-parameter', symbol: p, message: `${f} does not use its parameter ${p}` }),
  redefinedAfterUse: (s: string, unit: boolean): Diagnostic => ({
    code: 'redefined-after-use', symbol: s,
    message: unit ? `${s} is used as a unit above in this section; from here on ${s} is a variable`
      : `${s} was used above in this section; cells above keep its earlier value`,
  }),
};

// Display of value / requested unit (D015): the magnitude, the unit as typed, then any leftover unit.
function inUnitsLatex(ratio: BoxedExpression, lhsLatex: string, rhsLatex: string, names: ReadonlyMap<string, string>): string | null {
  if (isFunction(ratio) && ratio.operator === 'Quantity') {
    const [mag, unit] = ratio.ops;
    const m = numText(mag.json);
    if (m === null) return null;
    const left = resultUnitLatex(unit, names);
    return `${lhsLatex}=${m}\\cdot ${rhsLatex}${left === '1' ? '' : `\\cdot ${left}`}`;
  }
  const m = numText(ratio.json);
  return m === null ? null : `${lhsLatex}=${m}\\cdot ${rhsLatex}`;
}

// Every string in a MathJSON expression: its symbols and operators.
const symbolsIn = (x: unknown): string[] => (typeof x === 'string' ? [x] : Array.isArray(x) ? x.flatMap(symbolsIn) : []);

// Names known so far: those with a value, and those whose latest definition failed (so that later
// uses are flagged instead of silently using an older value). Functions are defined once (D026);
// a function whose definition failed stays known (ok: false) so later calls report it. usedBy maps a
// variable to the first function whose body uses it: it cannot be redefined below that function (D027).
interface FunctionEntry { params: string[]; ok: boolean }
// belowBreak: this scope belongs to a section that starts at a section break (D029).
interface Scope {
  defined: Set<string>; broken: Set<string>; builtins: ReadonlySet<string>;
  functions: Map<string, FunctionEntry>; usedBy: Map<string, string>; belowBreak: boolean;
  bind(names: Iterable<string>): void; // binds core and table units on first use
  settle(name: string): void;          // the section defines this name itself: never bind the table's value
  units: Set<string>;  // table units not overridden in this section so far (D031)
  modules: Set<string>; // module names not overridden in this section so far (D033)
  displayFor: ReadonlyMap<string, string>; // engine unit symbol -> table name (from the unit table)
  used: Set<string>;   // names used by cells above in this section (D032)
  arrays: Map<string, ArrayValue>; // names that are vectors or matrices now (D038); the engine never sees them
  origin: 0 | 1;       // the number of the first element (D038)
}

function markBroken(scope: Scope, target: string | null): void {
  if (target === null || scope.builtins.has(target) || scope.functions.has(target) || scope.usedBy.has(target)) return;
  scope.defined.delete(target);
  scope.broken.add(target);
  scope.arrays.delete(target);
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
    // A failed element assignment leaves its vector as it was (D038).
    return name === null || elementOf(name) ? null : { name };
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

// Every section starts from the core, the unmodified unit table and the unmodified modules (D029, D031,
// D033). Table units and module constants are bound on first use, and never after the section has
// defined the name itself.
function newSection(belowBreak: boolean, env: Environment, origin: 0 | 1): Section {
  const { ce, builtins, bind: bindCore } = createEngine();
  const settled = new Set<string>(); // table names bound or overridden in this section
  const bind = (names: Iterable<string>): void => {
    const list = [...names];
    bindCore(list);
    for (const n of list) {
      if (settled.has(n) || !env.values.has(n)) continue;
      ce.assign(n, ce.box(env.values.get(n) as never));
      settled.add(n);
    }
  };
  const assignDef = (name: string, d: Def): void => {
    ce.assign(name, ce.box((d.params ? ['Function', ['N', d.body], ...d.params] : d.value) as never));
  };
  // Core units in module function bodies are bound now: no cell of the section may ever name them.
  bindCore([...env.privates.values(), ...env.functions.values()].flatMap((d) => (d.params ? symbolsIn(d.body) : [])));
  for (const [n, d] of env.privates) assignDef(n, d);
  for (const [n, d] of env.functions) assignDef(n, d);
  const scope: Scope = {
    defined: new Set([...builtins, ...env.values.keys()]), broken: new Set(), builtins, usedBy: new Map(),
    functions: new Map([...env.functions].map(([n, d]) => [n, { params: d.params as string[], ok: true }])),
    belowBreak, units: new Set(env.units), modules: new Set(env.publicNames), displayFor: env.table.displayFor, used: new Set(),
    arrays: new Map(), origin,
    bind, settle: (n) => { settled.add(n); },
  };

  const evalIndex: IndexEvaluator = (inner) => {
    if (containsCall(lex(inner), evalIndex)) throw new CellError('subscript-call', inner);
    const latex = resolveNames(lex(inner), evalIndex);
    const raw = ce.parse(latex, { form: 'raw' });
    if (containsInvisibleOperator(raw.json)) throw new CellError('implied-multiplication');
    const missing = symbolsOf(raw.json).filter((s) => !scope.defined.has(s));
    if (missing.length) throw new CellError('subscript-undefined', missing.map(displayName).join(', '));
    if (symbolsOf(raw.json).some((s) => scope.arrays.has(s))) throw new CellError('subscript-not-integer', inner);
    bind(symbolsOf(raw.json));
    const v = ce.parse(latex).evaluate().N().re;
    if (!Number.isInteger(v)) throw new CellError('subscript-not-integer', inner);
    return v;
  };
  return { ce, scope, evalIndex };
}

// origin: the number of the first element of a vector or matrix, 1 unless the notebook says 0 (D038).
export function evaluateNotebook(cells: CellSource[], environment: Environment | UnitTable = defaultEnvironment(),
                                 options: { origin?: 0 | 1 } = {}): CellResult[] {
  const env = 'bindings' in environment ? tableEnvironment(environment) : environment;
  const origin = options.origin ?? 1;
  let section = newSection(false, env, origin);
  return cells.map((cell) => {
    // A section break starts from scratch: nothing defined above it is visible below it (D029).
    if (cell.type === 'section') {
      section = newSection(true, env, origin);
      return { id: cell.id, kind: 'section', diagnostics: [], defines: [], references: [] };
    }
    // Raw and Markdown cells are text: never evaluated, no effect on names (D030).
    if (cell.type === 'raw' || cell.type === 'markdown') return { id: cell.id, kind: 'text', diagnostics: [], defines: [], references: [] };
    const { ce, scope, evalIndex } = section;
    const out: CellResult = { id: cell.id, kind: 'invalid', diagnostics: [], defines: [], references: [] };
    // Only the math before a comment is evaluated (D037).
    const { math, comment } = splitComment(cell.source);
    if (comment !== null) out.comment = comment;
    try {
      for (const n of evaluateCell({ ...cell, source: math }, out, ce, scope, evalIndex)) scope.used.add(n); // a cell with an error uses nothing
      if (out.kind === 'empty' && comment !== null) out.displayLatex = ''; // a comment alone still shows its view
    } catch (e) {
      const err = e instanceof CellError ? e : new CellError('unparseable');
      Object.assign(out, { kind: 'invalid', defines: [], diagnostics: [], displayLatex: undefined, error: { code: err.code, message: err.message } });
      const t = targetOf(math, evalIndex);
      if (t?.arity === undefined) markBroken(scope, t?.name ?? null);
      else if (!scope.functions.has(t.name) && !scope.defined.has(t.name) && !scope.broken.has(t.name)
               && bindPlaceholder(ce, t.name, t.arity)) {
        scope.functions.set(t.name, { params: Array.from({ length: t.arity }, (_, i) => `p${i + 1}`), ok: false });
      }
    }
    return out;
  });
}

// Evaluates one cell into out; returns the names it used (for D032).
function evaluateCell(cell: CellSource, out: CellResult, ce: ComputeEngine, scope: Scope,
                      evalIndex: IndexEvaluator): string[] {
  const table: FunctionTable = new Map([...scope.functions].map(([name, e]) => [name, e.params.length]));
  const p = parseCell(cell.source, ce, evalIndex, scope.builtins, table, new Set(scope.arrays.keys()));
  out.kind = p.kind;
  if (p.kind === 'empty') return [];
  // An element (x_2) is a use of its vector (D038): for binding, D027, D032 and undefined names.
  const bases = [...new Set(p.names.map((n) => elementOf(n)?.base ?? n))];
  scope.bind(bases);
  // Only names defined when this cell uses them count as used (D032): a forward reference has no earlier value.
  const uses = [...bases, ...p.calls].filter((n) => scope.defined.has(n) || scope.functions.has(n));
  // Results show units upright, with the table's symbols where the section still has them (D031).
  // A function's parameters hide units of the same name (D024), so they are never drawn as units.
  // The name a cell defines is a variable from this cell on, even if it was a unit until now (D031).
  const params = new Set(p.params ?? []);
  const target = p.kind === 'definition' || p.kind === 'function-definition' ? p.target : undefined;
  const upright = (latex: string): string =>
    uprightUnits(latex, (n) => !params.has(n) && n !== target && (scope.units.has(n) || scope.builtins.has(n)));
  const names = new Map([...scope.displayFor].filter(([, n]) => scope.units.has(n)).map(([sym, n]) => [sym, displayName(n)]));
  // Every valid math cell has a read-only view (D021): definitions and expressions show their source with
  // upright units and labels; displays and comparisons add their result below. A cell with an error has none.
  if (p.kind === 'definition' || p.kind === 'function-definition' || p.kind === 'expression') out.displayLatex = upright(cell.source);

  out.references = [...p.names, ...p.calls].map(displayName).sort();
  const missing = bases.filter((s) => !scope.defined.has(s));
  // Every element used must exist; it is bound in the engine as a scalar for this cell (D038).
  for (const n of p.names) {
    const el = elementOf(n);
    if (!el || !scope.defined.has(el.base)) continue;
    const arr = scope.arrays.get(el.base);
    if (!arr) throw notAnArray(el.base, el.index);
    ce.assign(n, ce.box(quantityJson(arr.data[elementAt(el.base, arr, el.index, scope.origin)], arr.dim) as never));
  }
  // A scalar expression for the engine; exp(2 kg) or 2^(3 m) is an error here, not a value that is not a number.
  // min and max of quantities are resolved first, since the engine leaves them unevaluated.
  const box = (source: unknown): BoxedExpression => {
    const evaluate = (j: unknown): BoxedExpression => ce.box(j as never).evaluate();
    const json = resolveMinMax(source, evaluate, names);
    const problem = dimensionedArgument(json, evaluate, names);
    if (problem !== null) throw new CellError('dimensioned-argument', problem);
    let value = ce.box(json as never).evaluate();
    // The engine's exact product of a quantity and a value it keeps as a formula (sin 1, ln 2, e⁻¹) reads the
    // value's precomputed number, which is NaN for such formulas, so the magnitude comes out NaN. The numeric
    // evaluation is right, and stays NaN when the value truly is (F043).
    if (isFunction(value) && value.operator === 'Quantity' && Number.isNaN(value.ops[0]?.re)) value = ce.box(json as never).N();
    // A zero quantity may be the engine's wrong value for an imaginary number times a unit (F041).
    const zero = isFunction(value) && value.operator === 'Quantity' && value.ops[0]?.re === 0;
    return zero && imaginaryTimesUnit(json, evaluate) ? ce.box('NaN') : value;
  };
  let notes = 0;
  const ctx: ArrayContext = { arrays: scope.arrays, functions: new Set(scope.functions.keys()),
    scalar: (j) => box(j).evaluate(), names, origin: scope.origin,
    note: (message) => { notes++; out.diagnostics.push({ code: 'not-real', message }); } };
  // An array expression's value; NaN elements that no function call explained (x/0, or NaN carried from
  // a vector above) get one general diagnostic (D039).
  const arrayValue = (json: unknown): Val => {
    const before = notes;
    const v = evalArray(json, ctx);
    const bad = (x: number): boolean => !Number.isFinite(x); // ±∞ (1/0) is shown and counted as NaN
    const nan = v.kind === 'array' ? v.data.filter(bad).length : bad(v.mag) ? 1 : 0;
    // A vector above that already holds NaN was reported where it was made, not again here.
    const carried = p.names.some((n) => scope.arrays.get(n)?.data.some(bad));
    if (nan > 0 && notes === before && !carried)
      out.diagnostics.push({ code: 'not-real', message: nan === 1 ? '1 element of the result is not a real number (NaN)' : `${nan} elements of the result are not real numbers (NaN)` });
    return v;
  };
  for (const s of missing) out.diagnostics.push(diag.undefinedSymbol(displayName(s), scope.broken.has(s), scope.belowBreak));
  const brokenCalls = p.calls.filter((c) => !scope.functions.get(c)?.ok);
  for (const c of brokenCalls) out.diagnostics.push(diag.undefinedSymbol(displayName(c), true, scope.belowBreak));
  const blocked = missing.length > 0 || brokenCalls.length > 0;

  // x_2 := value replaces one element of an existing vector or matrix (D038). It redefines x.
  const assignElement = (base: string, index: number[]): string[] => {
    if (scope.functions.has(base) && !scope.modules.has(base)) throw new CellError('function-redefined', displayName(base));
    const user = scope.usedBy.get(base);
    if (user !== undefined)
      throw new CellError('variable-used-by-function', usedByMessage(base, user, scope.functions.get(user) as FunctionEntry));
    const arr = scope.arrays.get(base);
    if (!arr) throw notAnArray(base, index);
    const at = elementAt(base, arr, index, scope.origin);
    redefine(scope, base, out);
    out.defines = [displayName(base)];
    if (blocked) { out.diagnostics.push(diag.notBound(displayName(base))); return uses; }
    const v: Val | null = p.array ? arrayValue(p.rhs) : (() => { const s = scalarOf(box(p.rhs).evaluate()); return s && { kind: 'scalar', ...s }; })();
    if (v === null || v.kind !== 'scalar') throw new CellError('array-unsupported');
    const plainZero = v.mag === 0 && v.dim.every((e) => e === 0);
    if (!plainZero && !v.dim.every((e, i) => e === arr.dim[i])) {
      const unit = (d: readonly number[]): string => (d.every((e) => e === 0) ? 'have no unit' : `are in ${dimText(d, names)}`);
      throw new CellError('element-units', `the elements of ${displayName(base)} ${unit(arr.dim)}; this value ${unit(v.dim).replace('have', 'has').replace('are', 'is')}`);
    }
    const data = [...arr.data];
    data[at] = v.mag;
    scope.arrays.set(base, { ...arr, data });
    out.array = true;
    return uses;
  };

  switch (p.kind) {
    case 'function-definition': {
      const target = p.target as string;
      const params = p.params as string[];
      // A module name may be overridden by anything (D033); D026 counts only the notebook's own definitions.
      const fromModule = scope.modules.has(target);
      if (scope.functions.has(target) && !fromModule) throw new CellError('function-redefined', displayName(target));
      // A table unit may be overridden as a function too (D031); a variable may not (D026).
      if (((scope.defined.has(target) && !scope.units.has(target)) || scope.broken.has(target)) && !fromModule)
        throw new CellError('variable-not-function', displayName(target));
      // D027: a name a function above uses (a module name or a table unit) cannot be redefined below it.
      const userOf = scope.usedBy.get(target);
      if (userOf !== undefined)
        throw new CellError('variable-used-by-function', usedByMessage(target, userOf, scope.functions.get(userOf) as FunctionEntry));
      redefine(scope, target, out);
      out.defines = [displayName(target)];
      const bodySymbols = new Set(symbolsIn(p.rhs));
      for (const param of params) if (!bodySymbols.has(param)) out.diagnostics.push(diag.unusedParameter(displayName(target), displayName(param)));
      if (blocked) {
        out.diagnostics.push(diag.notBound(displayName(target)));
        if (bindPlaceholder(ce, target, params.length)) scope.functions.set(target, { params, ok: false });
        return uses;
      }
      // The body is evaluated numerically: exactly, a unit times sin 1 or e⁻¹ comes out NaN (F043).
      ce.assign(target, ce.box(['Function', ['N', p.rhs], ...params] as never));
      scope.functions.set(target, { params, ok: true });
      out.binding = { name: target, params, body: p.rhs };
      for (const n of [...bases, ...p.calls]) if (!scope.usedBy.has(n)) scope.usedBy.set(n, target);
      return uses;
    }
    case 'definition': {
      const target = p.target as string;
      const element = elementOf(target);
      if (element) return assignElement(element.base, element.index);
      if (scope.functions.has(target) && !scope.modules.has(target)) throw new CellError('function-redefined', displayName(target));
      const user = scope.usedBy.get(target);
      if (user !== undefined)
        throw new CellError('variable-used-by-function', usedByMessage(target, user, scope.functions.get(user) as FunctionEntry));
      scope.functions.delete(target); // a variable over a module function (D033)
      redefine(scope, target, out);
      out.defines = [displayName(target)];
      if (blocked) {
        out.diagnostics.push(diag.notBound(displayName(target)));
        markBroken(scope, target);
        return uses;
      }
      let value: BoxedExpression;
      if (p.array) {
        const v = arrayValue(p.rhs);
        if (v.kind === 'array') {
          scope.arrays.set(target, { rows: v.rows, cols: v.cols, data: v.data, dim: v.dim });
          scope.defined.add(target);
          scope.broken.delete(target);
          out.array = true;
          return uses;
        }
        value = box(quantityJson(v.mag, v.dim)).evaluate();
      } else {
        value = box(p.rhs).evaluate();
      }
      scope.arrays.delete(target);
      ce.assign(target, value);
      scope.defined.add(target);
      scope.broken.delete(target);
      out.value = value.json;
      out.binding = { name: target, value: value.json };
      return uses;
    }
    case 'display': {
      if (blocked) return uses;
      if (p.array) { out.displayLatex = `${upright(cell.source)}${valLatex(arrayValue(p.lhs), names)}`; return uses; }
      const value = box(p.lhs).evaluate();
      out.value = value.json;
      const shown = valueLatex(value.N(), names);
      if (shown === null) out.diagnostics.push(diag.notANumber());
      else out.displayLatex = `${upright(cell.source)}${shown}`;
      return uses;
    }
    case 'display-in-units': {
      if (blocked) return uses;
      if (p.array) {
        const v = arrayValue(['Divide', p.lhs, p.rhs]);
        const left = dimLatex(v.dim, names);
        out.displayLatex = `${upright(p.lhsLatex as string)}=${valLatex({ ...v, dim: NO_DIM }, names)}\\cdot ${upright(p.rhsLatex as string)}${left === '1' ? '' : `\\cdot ${left}`}`;
        return uses;
      }
      const value = box(p.lhs).evaluate();
      out.value = value.json;
      const ratio = ce.box(['Divide', value.json, box(p.rhs).evaluate().json] as never).evaluate().N();
      const shown = inUnitsLatex(ratio, upright(p.lhsLatex as string), upright(p.rhsLatex as string), names);
      if (shown === null) out.diagnostics.push(diag.notANumber());
      else out.displayLatex = shown;
      return uses;
    }
    case 'comparison': {
      if (blocked) return uses;
      if (p.array) {
        const same = valsEqual(arrayValue(p.lhs), arrayValue(p.rhs));
        out.displayLatex = `${upright(cell.source)}\\quad\\text{${same ? 'true' : 'false'}}`;
        return uses;
      }
      const res = box(['Equal', p.lhs, p.rhs]).evaluate().json;
      if (res === 'True' || res === 'False')
        out.displayLatex = `${upright(cell.source)}\\quad\\text{${res === 'True' ? 'true' : 'false'}}`;
      else out.diagnostics.push(diag.undecided());
      return uses;
    }
    case 'plot': {
      out.displayLatex = upright(cell.source);
      if (blocked) return uses;
      const latex = p.curveLatex as string[];
      out.plot = plotData((p.curves as unknown[]).map(arrayValue), latex, latex.map(upright), p.keywords ?? {}, names);
      return uses;
    }
    case 'expression':
      if (!blocked && p.array) arrayValue(p.lhs); // checked like any other expression
      return uses; // checked for errors and undefined names; nothing is shown
  }
}

const NO_DIM: readonly number[] = [0, 0, 0, 0, 0, 0, 0, 0];

// x_i on something that is not a vector or matrix: say how to write a name with a subscript (D038).
function notAnArray(base: string, index: readonly number[]): CellError {
  const x = displayName(base);
  return new CellError('not-an-array', `${x} is not a vector or matrix; for a name with a subscript, use ${x}.${index.join('')}`);
}

// The position in arr.data of an element, checked against its shape and the origin (D038).
function elementAt(base: string, arr: ArrayValue, index: readonly number[], origin: 0 | 1): number {
  const x = displayName(base);
  const spelled = displayName(elementSymbol(base, index));
  const vector = arr.cols === 1 || arr.rows === 1;
  if (vector && index.length !== 1) throw new CellError('index-count', `${x} is a vector: give one index, ${x}_i`);
  if (!vector && index.length !== 2) throw new CellError('index-count', `${x} is a matrix: give a row and a column, ${x}_{i,j}`);
  if (vector) {
    const k = index[0] - origin;
    const n = arr.data.length;
    if (k < 0 || k >= n) throw new CellError('index-range', `${x} has ${n} element${n === 1 ? '' : 's'}, numbered from ${origin}; ${spelled} does not exist`);
    return k;
  }
  const [r, c] = [index[0] - origin, index[1] - origin];
  if (r < 0 || r >= arr.rows || c < 0 || c >= arr.cols)
    throw new CellError('index-range', `${x} has ${arr.rows} row${arr.rows === 1 ? '' : 's'} and ${arr.cols} column${arr.cols === 1 ? '' : 's'}, numbered from ${origin}; ${spelled} does not exist`);
  return r * arr.cols + c;
}

// LaTeX for a value from the array evaluator: a number or a pmatrix, then its unit (D036).
function valLatex(v: Val, names: ReadonlyMap<string, string>): string {
  const unit = dimLatex(v.dim, names);
  const tail = unit === '1' ? '' : `\\cdot ${unit}`;
  const num = (x: number): string => numText(x) ?? '\\mathrm{NaN}';
  if (v.kind === 'scalar') return `${num(v.mag)}${tail}`;
  const rows: string[] = [];
  for (let r = 0; r < v.rows; r++) rows.push(v.data.slice(r * v.cols, (r + 1) * v.cols).map(num).join('&'));
  return `\\begin{pmatrix}${rows.join('\\\\')}\\end{pmatrix}${tail}`;
}

// Bold = between values that involve arrays: same kind, shape and dimension, and every element equal.
function valsEqual(a: Val, b: Val): boolean {
  if (a.kind !== b.kind || !a.dim.every((e, i) => e === b.dim[i])) return false;
  const near = (x: number, y: number): boolean => Math.abs(x - y) <= 1e-12 * Math.max(1, Math.abs(x), Math.abs(y));
  if (a.kind === 'scalar' || b.kind === 'scalar') return near((a as { mag: number }).mag, (b as { mag: number }).mag);
  return a.rows === b.rows && a.cols === b.cols && a.data.every((x, i) => near(x, b.data[i]));
}

// A cell is about to define target: warn if a cell above in this section used it (D032), and from here
// on a table unit of that name is the section's own variable (D031).
function redefine(scope: Scope, target: string, out: CellResult): void {
  if (scope.used.has(target)) out.diagnostics.push(diag.redefinedAfterUse(displayName(target), scope.units.has(target)));
  scope.units.delete(target);
  scope.modules.delete(target);
  scope.settle(target);
}
