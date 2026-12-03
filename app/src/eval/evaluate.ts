// Notebook evaluation: replay all cells top to bottom (D001), on a fresh engine for each section (D029), binding definitions
// ourselves (D002) and building the text each cell displays (D012, D015, D019, D020, D022).
import { isFunction, type ComputeEngine, type BoxedExpression } from '@cortex-js/compute-engine';
import { lex } from '../lang/lexer.ts';
import { resolveNames, internalName, displayName, type IndexEvaluator } from '../lang/names.ts';
import { parseCell, symbolsOf, containsInvisibleOperator, type CellKind } from '../lang/cell.ts';
import { CellError, type ErrorCode } from '../lang/errors.ts';
import { parseFunctionHead, containsCall, type FunctionTable } from '../lang/functions.ts';
import { numText } from '../lang/format.ts';
import { splitComment } from '../lang/comment.ts';
import { createEngine, resultUnitLatex, valueLatex } from './units.ts';
import { defaultUnitTable, type UnitTable } from './unit-table.ts';
import type { ModuleReport } from './modules.ts';
import { uprightUnits } from '../lang/upright.ts';

export interface CellSource { id: string; source: string; type?: 'raw' | 'markdown' | 'section' }

export type DiagnosticCode = 'undefined-symbol' | 'not-bound' | 'comparison-undecided' | 'not-a-number' | 'redefined-after-use'
  | 'unused-parameter';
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
  binding?: Binding;       // what a successful definition bound (internal names), for modules (D033)
  comment?: string;        // the cell's comment as plain text (D037), shown beside the view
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

// Every section starts from the core, the unmodified unit table and the unmodified modules (D029, D031,
// D033). Table units and module constants are bound on first use, and never after the section has
// defined the name itself.
function newSection(belowBreak: boolean, env: Environment): Section {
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
    ce.assign(name, ce.box((d.params ? ['Function', d.body, ...d.params] : d.value) as never));
  };
  // Core units in module function bodies are bound now: no cell of the section may ever name them.
  bindCore([...env.privates.values(), ...env.functions.values()].flatMap((d) => (d.params ? symbolsIn(d.body) : [])));
  for (const [n, d] of env.privates) assignDef(n, d);
  for (const [n, d] of env.functions) assignDef(n, d);
  const scope: Scope = {
    defined: new Set([...builtins, ...env.values.keys()]), broken: new Set(), builtins, usedBy: new Map(),
    functions: new Map([...env.functions].map(([n, d]) => [n, { params: d.params as string[], ok: true }])),
    belowBreak, units: new Set(env.units), modules: new Set(env.publicNames), displayFor: env.table.displayFor, used: new Set(),
    bind, settle: (n) => { settled.add(n); },
  };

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

export function evaluateNotebook(cells: CellSource[], environment: Environment | UnitTable = defaultEnvironment()): CellResult[] {
  const env = 'bindings' in environment ? tableEnvironment(environment) : environment;
  let section = newSection(false, env);
  return cells.map((cell) => {
    // A section break starts from scratch: nothing defined above it is visible below it (D029).
    if (cell.type === 'section') {
      section = newSection(true, env);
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
  const p = parseCell(cell.source, ce, evalIndex, scope.builtins, table);
  out.kind = p.kind;
  if (p.kind === 'empty') return [];
  scope.bind(p.names);
  // Only names defined when this cell uses them count as used (D032): a forward reference has no earlier value.
  const uses = [...p.names, ...p.calls].filter((n) => scope.defined.has(n) || scope.functions.has(n));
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
      ce.assign(target, ce.box(['Function', p.rhs, ...params] as never));
      scope.functions.set(target, { params, ok: true });
      out.binding = { name: target, params, body: p.rhs };
      for (const n of [...p.names, ...p.calls]) if (!scope.usedBy.has(n)) scope.usedBy.set(n, target);
      return uses;
    }
    case 'definition': {
      const target = p.target as string;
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
      const value = box(p.rhs).evaluate();
      ce.assign(target, value);
      scope.defined.add(target);
      scope.broken.delete(target);
      out.value = value.json;
      out.binding = { name: target, value: value.json };
      return uses;
    }
    case 'display': {
      if (blocked) return uses;
      const value = box(p.lhs).evaluate();
      out.value = value.json;
      const shown = valueLatex(value.N(), names);
      if (shown === null) out.diagnostics.push(diag.notANumber());
      else out.displayLatex = `${upright(cell.source)}${shown}`;
      return uses;
    }
    case 'display-in-units': {
      if (blocked) return uses;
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
      const res = ce.box(['Equal', p.lhs, p.rhs] as never).evaluate().json;
      if (res === 'True' || res === 'False')
        out.displayLatex = `${upright(cell.source)}\\quad\\text{${res === 'True' ? 'true' : 'false'}}`;
      else out.diagnostics.push(diag.undecided());
      return uses;
    }
    case 'expression':
      return uses; // checked for errors and undefined names; nothing is shown
  }
}

// A cell is about to define target: warn if a cell above in this section used it (D032), and from here
// on a table unit of that name is the section's own variable (D031).
function redefine(scope: Scope, target: string, out: CellResult): void {
  if (scope.used.has(target)) out.diagnostics.push(diag.redefinedAfterUse(displayName(target), scope.units.has(target)));
  scope.units.delete(target);
  scope.modules.delete(target);
  scope.settle(target);
}
