# Phase 1a — Cell Language Core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A headless, fully tested TypeScript library that takes a notebook's cell sources (MathLive LaTeX) and returns, per cell, its kind, errors, diagnostics, defined/referenced names and the text to display, exactly as `CELL_LANGUAGE.md` specifies.

**Architecture:** Own the lexing, let the engine parse and compute. Each cell's LaTeX is tokenized by our lexer, split into its parts (left side, relation, right side), names are resolved to engine symbols by our name layer, and the resulting LaTeX is parsed by the Compute Engine into MathJSON. A pure function `evaluateNotebook` replays all cells top to bottom on a fresh engine, binding definitions itself (D002) and formatting results (D019, D020, D022). No DOM, no MathLive, no I/O in this plan.

**Tech Stack:** TypeScript (type-checked with `tsc --noEmit`, run directly by Node 25 type stripping), Node's built-in test runner (`node:test`), `@cortex-js/compute-engine` 0.148.0.

**Spec:** `CELL_LANGUAGE.md` (sections 1–8, 10). Decisions D001–D024 in `DECISIONS.md` hold the reasons. Reference behavior (not to be imported): `phase0/normalize.mjs`, `phase0/replay.mjs`.

**Later plans (not this one):** Phase 1b — notebook model, file save/load (D017), MathLive UI with the read-only result view (D021), key bindings (D013, D015, D018), limited menu/keyboard (D023). Phase 1c — user-defined functions (D024).

## Global Constraints

- All code lives in `app/`. Nothing imports from `phase0/` (CLAUDE.md).
- Dependency versions pinned exactly (`--save-exact`): `@cortex-js/compute-engine` `0.148.0`; dev: `typescript` `7.0.2`, `@types/node` `25.9.12`. No other dependencies, no UI framework.
- TypeScript must be erasable-only (Node type stripping): no `enum`, no `namespace`, no constructor parameter properties. Relative imports use the `.ts` extension.
- Each `evaluateNotebook` call creates its own engine; no module-level mutable state (PROJECT.md: replay over hidden state).
- The cell source is never modified by this library (D001).
- Error and diagnostic messages are the exact strings listed in Task 4 and Task 6 (copied from `CELL_LANGUAGE.md` §7 where it gives them).

## Review Focus

1. **Student spelling in messages.** Diagnostics and `defines`/`references` must show `\rho`, `v.max`, `x_2`, never internal names like `rho__` or `v_max` (F025 noted this leak). Tested in Task 3 (`displayName`) and Task 6.
2. **What MathLive actually produces.** `\left(…\right)` parentheses, `\coloneq=` when a student types `:=`, `\cdot`, stray spaces, `\frac`, and empty cells must all work. Tested in Tasks 2, 4 and 6.
3. **Results that are not finite numbers** (`\frac{1}{0}=`, `meter+second=`, display of an undefined name) must not throw; they give a diagnostic and no display. Tested in Task 6.
4. **Upstream edits.** Redefining a name later, deleting the defining cell, or editing a value must change downstream results on the next call, and two calls must not share state. Tested in Task 6.
5. **Number format boundaries**, including negative, zero, complex and non-finite values. Tested in Task 1.

---

## File Structure

```
app/
  package.json            scripts: test, typecheck; pinned deps
  tsconfig.json
  README.md               how to run tests; layer overview
  src/lang/format.ts      formatNumber, numText (D020)
  src/lang/lexer.ts       Token type, lex, print
  src/lang/names.ts       name resolution to engine LaTeX, reserved sets, displayName
  src/lang/errors.ts      CellError class, ErrorCode, messages
  src/lang/cell.ts        splitCell, parseCell
  src/eval/units.ts       UNITS table, createEngine, unitLatex, valueLatex
  src/eval/evaluate.ts    evaluateNotebook, CellResult
  test/*.test.ts          one test file per src file
```

---

### Task 1: Project scaffold and number format

**Files:**
- Create: `app/package.json`, `app/tsconfig.json`, `app/README.md`, `app/src/lang/format.ts`
- Test: `app/test/format.test.ts`

**Interfaces:**
- Produces: `formatNumber(x: number): string` and `numText(json: unknown): string | null` from `app/src/lang/format.ts`.

- [ ] **Step 1: Scaffold `app/`.** `package.json`: `"type": "module"`, `"private": true`, scripts `"test": "node --test 'test/**/*.test.ts'"` and `"typecheck": "tsc --noEmit"`. Install with `npm install --save-exact @cortex-js/compute-engine@0.148.0` and `npm install --save-exact --save-dev typescript@7.0.2 @types/node@25.9.12`. `tsconfig.json`: `strict`, `module` and `moduleResolution` `nodenext`, `target` `es2023`, `noEmit`, `allowImportingTsExtensions`, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `include: ["src", "test"]`. `README.md`: one paragraph on what `app/` is, the two npm commands, and the layer list from this plan's File Structure.

- [ ] **Step 2: Write the failing tests** in `test/format.test.ts`:

```ts
const cases: [number, string][] = [
  [0.1234, '0.1234'], [0.01234, '1.234\\times10^{-2}'], [0.1, '0.1'], [0.09, '9\\times10^{-2}'],
  [0.099996, '0.1'], [0.0999949, '9.999\\times10^{-2}'], [1.23456, '1.235'], [7, '7'], [3.5, '3.5'],
  [9999, '9999'], [9999.4, '9999'], [9999.5, '1\\times10^{4}'], [12345, '1.235\\times10^{4}'],
  [101325, '1.013\\times10^{5}'], [6.674e-11, '6.674\\times10^{-11}'], [-0.5, '-0.5'],
  [-12345, '-1.235\\times10^{4}'], [0, '0'], [1177.2, '1177'], [125663.70614359171, '1.257\\times10^{5}'],
];
test('formatNumber: 4 significant figures, plain iff within 4 decimal places', () => {
  for (const [x, want] of cases) assert.equal(formatNumber(x), want, String(x));
});
test('formatNumber: non-finite', () => {
  assert.equal(formatNumber(NaN), '\\mathrm{NaN}');
  assert.equal(formatNumber(Infinity), '\\infty');
  assert.equal(formatNumber(-Infinity), '-\\infty');
});
test('numText: engine number forms', () => {
  assert.equal(numText(3.14159), '3.142');
  assert.equal(numText({ num: '3.141592653589793238462643' }), '3.142');
  assert.equal(numText(['Rational', 1, 3]), '0.3333');
  assert.equal(numText(['Complex', 0, 2]), '2\\,\\imaginaryI');
  assert.equal(numText(['Complex', 0, -1]), '-\\imaginaryI');
  assert.equal(numText(['Complex', 1.5, 2]), '1.5+2\\,\\imaginaryI');
  assert.equal(numText('x'), null);
});
```

- [ ] **Step 3: Run** `npm test` in `app/`. Expected: FAIL (module `format.ts` not found).

- [ ] **Step 4: Implement `format.ts`.** Same algorithm as `phase0/normalize.mjs` `formatNumber`/`numText` (D020): round with `toExponential(3)`, choose plain notation iff the rounded exponent is −1…3, trim trailing zeros, scientific form `a.bcd\times10^{n}`. `numText` accepts JS numbers, `{num: string}` (strip a leading `+`), `['Rational', p, q]`, `['Complex', re, im]` and the symbols `PositiveInfinity`, `NegativeInfinity`, `NaN`; anything else returns `null`.

- [ ] **Step 5: Run** `npm test` and `npm run typecheck`. Expected: all pass, no type errors.

- [ ] **Step 6: Commit** `app/` (excluding `node_modules`, which `.gitignore` already covers): `git commit -m "Phase 1a: app scaffold and number format (D020)"`.

---

### Task 2: Lexer

**Files:**
- Create: `app/src/lang/lexer.ts`
- Test: `app/test/lexer.test.ts`

**Interfaces:**
- Produces:

```ts
export type Token =
  | { t: 'name'; text: string }              // letter-initial run of [A-Za-z0-9]: "x", "x2", "meter"
  | { t: 'number'; text: string }            // digits with at most one '.': "3", "1.5"
  | { t: 'cmd'; name: string }               // "\cdot" -> "cdot", "\," -> ","
  | { t: 'group'; tokens: Token[] }          // {...}
  | { t: 'env'; name: string; raw: string }  // \begin{name}...\end{name}, kept opaque
  | { t: 'define' }                          // ':'  ':='  '\coloneq'  '\coloneq='
  | { t: 'compare' }                         // \mathrel{\bm{=}}, \mathrel{\mathbf{=}}, \bm{=}, \mathbf{=}, \boldsymbol{=}
  | { t: 'char'; ch: string };               // any other single character: = + - * / ( ) ^ _ . , | & etc.
export function lex(latex: string): Token[];
export function print(tokens: Token[]): string;
```

- [ ] **Step 1: Write the failing tests** in `test/lexer.test.ts`:
  - `lex('x2\\cdot3')` → `[name 'x2', cmd 'cdot', number '3']`.
  - `lex('2a')` → `[number '2', name 'a']` (no merging across a digit-initial run).
  - `lex('x\\coloneq=3')`, `lex('x:=3')`, `lex('x:3')` each → `[name 'x', define, number '3']`.
  - `lex('x\\mathrel{\\bm{=}}y')` and `lex('x\\mathbf{=}y')` → `[name 'x', compare, name 'y']`.
  - `lex('\\frac{1}{3}')` → `[cmd 'frac', group [number '1'], group [number '3']]`.
  - `lex('\\left(1+2\\right)')` → `[cmd 'left', char '(', number '1', char '+', number '2', cmd 'right', char ')']`.
  - `lex('A\\coloneq\\begin{pmatrix}1 & 2\\\\ 3 & 4\\end{pmatrix}')` → third token is `{t:'env', name:'pmatrix'}`.
  - `lex('  x  ')` → `[name 'x']`; `lex('')` → `[]`.
  - Round trip: for each source above, `lex(print(lex(s)))` deep-equals `lex(s)`.
  - `print` never glues a command to a following letter: `print(lex('\\cdot a'))` contains `\\cdot a` or `\\cdot{a}`, not `\\cdota`.

- [ ] **Step 2: Run** `npm test`. Expected: FAIL (module not found).

- [ ] **Step 3: Implement `lex` and `print`.** Single left-to-right scan; whitespace is skipped. Recognize the `compare` spellings and `\coloneq` (with an optional following `=`) and `:` (with an optional following `=`) before general commands. `\begin{X}` scans to the matching `\end{X}` (nesting by name) into one `env` token. Unbalanced braces or an unterminated environment throw `CellError('unparseable')` from Task 4's `errors.ts`; create `errors.ts` here with just the `CellError` class and the `unparseable` code, and Task 4 extends it. `print` writes `\coloneq` for `define` and `\mathrel{\bm{=}}` for `compare`.

- [ ] **Step 4: Run** `npm test` and `npm run typecheck`. Expected: pass.

- [ ] **Step 5: Commit** `git commit -m "Phase 1a: LaTeX lexer"`.

---

### Task 3: Names

**Files:**
- Create: `app/src/lang/names.ts`
- Test: `app/test/names.test.ts`

**Interfaces:**
- Consumes: `Token`, `print` (Task 2).
- Produces:

```ts
export const FUNCTIONS: ReadonlySet<string>;        // sin cos tan sec csc cot ln log exp arcsin arccos arctan sinh cosh tanh min max
export const GREEK: ReadonlySet<string>;            // the 39 commands of GREEK_CMDS in phase0/normalize.mjs
export const ENGINE_RESERVED: ReadonlySet<string>;  // abs and arg cdf cov cth deg det dim erf gcd hom hsl hsv ker lb lcm lg li mod not or pdf rank rgb sgn tr var Pi
export type IndexEvaluator = (innerLatex: string) => number; // throws CellError
export function resolveNames(tokens: Token[], evalIndex: IndexEvaluator): string; // engine-ready LaTeX
export function internalName(tokens: Token[], evalIndex: IndexEvaluator): string;  // a definition target -> engine symbol
export function displayName(internal: string): string;                             // engine symbol -> student spelling
```

Internal naming (D009, D016, F025): a plain name is itself (`meter`, `x2`); a Greek command `\rho` is `rho__` (`\pi` is not renamed: it stays the constant); a named subscript `x.abs` or `x_{\mathrm{abs}}` is `x_abs`, and on a Greek base `\rho.air` is `rho___air`; an index subscript `x_{j+1}` is `x_<integer>` using `evalIndex`. `displayName` inverts this: `rho__` → `\rho`, `x_abs` → `x.abs`, `rho___air` → `\rho.air`, `x_2` → `x_2`, `meter` → `meter`.

- [ ] **Step 1: Write the failing tests:**
  - `resolveNames(lex('ab\\cdot x2'), noIndex)` parses in the engine to `['Multiply','ab','x2']` (two symbols, not four). Use `new ComputeEngine().parse(s).json` in the assertion.
  - `resolveNames(lex('\\sin\\left(x\\right)'), noIndex)` parses to `['Sin','x']`; `resolveNames(lex('sin(x)'), noIndex)` parses to `['Sin','x']` (the word `sin` becomes the function).
  - `\\rho` and `rho` resolve to the different symbols `rho__` and `rho`; `\\pi` stays `Pi`.
  - `x.abs`, `x_{\\mathrm{abs}}` → symbol `x_abs`; `\\rho.air` → `rho___air`.
  - `x_{j+1}` with `evalIndex` returning 3 → symbol `x_3`; `x_2` → `x_2` without calling `evalIndex` for a literal integer.
  - `displayName` round trips: `rho__`→`\\rho`, `x_abs`→`x.abs`, `rho___air`→`\\rho.air`, `x_2`→`x_2`, `meter`→`meter`.

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.

- [ ] **Step 3: Implement.** Engine-ready LaTeX wraps every resolved symbol as `\operatorname{internal}`; function words become their command (`sin` → `\sin`). A subscript is `char '_'` after a `name` or Greek `cmd`, followed by a `group` or a single token; it is named if its content is exactly `cmd mathrm` + `group [name]`, otherwise it is an index passed to `evalIndex` as printed LaTeX (literal integer tokens skip the call). A `name` followed by `char '.'` and a `name` is a named subscript.

- [ ] **Step 4: Run** `npm test`, `npm run typecheck`. Expected: pass.

- [ ] **Step 5: Commit** `git commit -m "Phase 1a: name resolution (Greek, subscripts, functions)"`.

---

### Task 4: Cell parsing and errors

**Files:**
- Modify: `app/src/lang/errors.ts`
- Create: `app/src/lang/cell.ts`
- Modify: `CELL_LANGUAGE.md` §7 (one new row and one changed row, Step 6)
- Test: `app/test/cell.test.ts`

**Interfaces:**
- Consumes: `lex`, `print` (Task 2); `resolveNames`, `internalName`, `ENGINE_RESERVED`, `FUNCTIONS`, `IndexEvaluator` (Task 3).
- Produces:

```ts
// errors.ts
export type ErrorCode = 'implied-multiplication' | 'name-starts-with-digit' | 'builtin-redefinition'
  | 'engine-reserved' | 'multiple-equals' | 'define-combined' | 'subscript-undefined'
  | 'subscript-not-integer' | 'unparseable' | 'function-syntax' | 'unsupported' | 'invalid-definition-target';
export class CellError extends Error { readonly code: ErrorCode; constructor(code: ErrorCode, message?: string) }
export const ERROR_MESSAGES: Record<ErrorCode, (detail?: string) => string>;

// cell.ts
export type CellKind = 'empty' | 'definition' | 'display' | 'display-in-units' | 'comparison' | 'expression';
export interface ParsedCell {
  kind: CellKind;
  target?: string;     // definition: engine symbol of the left side
  lhs?: unknown;       // MathJSON (canonical) of the left side / whole expression
  rhs?: unknown;       // MathJSON of the right side (definition value, display unit, compared expression)
  lhsLatex?: string;   // the student's raw LaTeX left of the relation (for display-in-units)
  rhsLatex?: string;   // the student's raw LaTeX right of the relation
}
export function parseCell(source: string, ce: ComputeEngine, evalIndex: IndexEvaluator,
                          builtins: ReadonlySet<string>): ParsedCell; // throws CellError
```

Messages (exact; `detail` shown as `${d}`):

| Code | Message |
|---|---|
| implied-multiplication | `implied multiplication is not allowed (use * between factors); names cannot start with a digit` |
| name-starts-with-digit | `invalid variable name (names cannot start with a digit)` |
| builtin-redefinition | `cannot redefine built-in name "${d}"` |
| engine-reserved | `"${d}" is a built-in function or word of the math engine and cannot be a variable name` |
| multiple-equals | `more than one "=": use the bold = (Ctrl+=) for comparisons` |
| define-combined | `":=" and "=" cannot be combined in one cell` |
| subscript-undefined | `subscript uses undefined variable ${d}` |
| subscript-not-integer | `subscript "${d}" is not an integer` |
| unparseable | `cannot parse this expression` |
| function-syntax | `${d}(…) is function notation, and user-defined functions are not supported yet. For a product, use ${d}*(…)` |
| unsupported | `${d} are not supported yet` (d ∈ `matrices`, `integrals`, `sums`, `products`, `limits`) |
| invalid-definition-target | `the left side of := must be a name` |

- [ ] **Step 1: Write the failing tests** (`ce` = fresh engine, `builtins` = `new Set(['meter'])`, `noIndex` throws):
  - kinds: `''` and `'  '` → `empty`; `x\\coloneq3` → `definition` with `target` `x`, `rhs` `3`; `x=` → `display`; `x=centimeter` → `display-in-units` with `lhsLatex` `x`, `rhsLatex` `centimeter`; `x\\mathrel{\\bm{=}}y` → `comparison`; `x+1` → `expression`.
  - `x\\coloneq=3` and `x:=3` parse like `x\\coloneq3`.
  - `\\left(1+2\\right)\\cdot3` → `expression`, `lhs` evaluates to 9.
  - errors, each asserting `code`: `2a`, `2\\left(a+b\\right)`, `\\left(a+b\\right)\\left(a-b\\right)`, `a\\ b` → `implied-multiplication`; `3a\\coloneq4` → `name-starts-with-digit`; `meter\\coloneq3` → `builtin-redefinition`; `sin\\coloneq3` → `builtin-redefinition`; `lb\\coloneq2` → `engine-reserved`; `b=b=` and `a\\mathrel{\\bm{=}}b\\mathrel{\\bm{=}}c` → `multiple-equals`; `b\\coloneq3=` and `b\\coloneq c\\mathrel{\\bm{=}}d` → `define-combined`; `a\\left(b\\right)` and `a(b)` → `function-syntax` with message containing `a(…)`; `\\begin{pmatrix}1\\end{pmatrix}` → `unsupported` `matrices are not supported yet`; `\\int_0^1x` → `integrals`; `\\sum_{n=1}^3n` → `sums`; `x+1\\coloneq3` → `invalid-definition-target`; `\\frac{` → `unparseable`.
  - `\\sin\\left(x\\right)` is **not** `function-syntax` (built-in function).

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.

- [ ] **Step 3: Implement `parseCell`.** Order: lex; empty → `empty`; reject `env` tokens and the commands `int iint iiint oint sum prod lim` anywhere (`unsupported`); find top-level `define`, `compare` and `char '='` tokens and apply the relation rules (a `define` with any other relation token or a second `define` → `define-combined`; otherwise more than one relation token → `multiple-equals`); a `name` or Greek `cmd` token directly followed by `char '('` or by `cmd left` + `char '('`, where the name is not in `FUNCTIONS`, → `function-syntax`; definition target must be one name with optional subscript (leading `number` → `name-starts-with-digit`; otherwise `invalid-definition-target`), checked against `builtins`, `FUNCTIONS` (`builtin-redefinition`) and `ENGINE_RESERVED` (`engine-reserved`); each side: `resolveNames`, `ce.parse(latex, { canonical: false })`, any `InvisibleOperator` node → `implied-multiplication`, an invalid parse → `unparseable`, then the canonical parse `ce.parse(latex)` gives `lhs`/`rhs`.

- [ ] **Step 4: Run** `npm test`, `npm run typecheck`. Expected: pass.

- [ ] **Step 5: Commit** `git commit -m "Phase 1a: cell parsing and errors (D007, D015, D023)"`.

- [ ] **Step 6: Update `CELL_LANGUAGE.md` §7.** Change the implied-multiplication row's example to `2a`, `2(a+b)`; add rows: `a(b)` → the `function-syntax` message (error); a pasted matrix → `matrices are not supported yet` (error); `x+1:3` → `the left side of := must be a name` (error). Commit `git commit -m "CELL_LANGUAGE: error rows for function syntax, unsupported constructs"`.

---

### Task 5: Engine and units

**Files:**
- Create: `app/src/eval/units.ts`
- Test: `app/test/units.test.ts`

**Interfaces:**
- Consumes: `formatNumber`, `numText` (Task 1).
- Produces:

```ts
export const UNITS: ReadonlyArray<readonly [name: string, factor: number, si: unknown]>; // the 25 entries of UNIT_PRELUDE in phase0/normalize.mjs, verbatim
export function createEngine(): { ce: ComputeEngine; builtins: ReadonlySet<string> };
export function unitLatex(unit: unknown): string;   // engine unit MathJSON -> full-name LaTeX
export function valueLatex(value: BoxedExpression): string | null; // numeric display of a numeric or Quantity value; null if not numeric
```

`createEngine` makes a new `ComputeEngine`, declares `e` and `i` as `'unknown'` (D018), and assigns each unit name to `['Quantity', factor, si]`; `builtins` is the set of unit names.

- [ ] **Step 1: Write the failing tests:**
  - `createEngine()` twice returns distinct engines; `builtins.has('kilopascal')`.
  - In a created engine, `ce.parse('e+i')` evaluates to symbols, not constants: assign `e`=3, `i`=2 → 5.
  - `unitLatex(['Divide','kg',['Power','m',3]])` → `\\frac{kilogram}{meter^{3}}`; `unitLatex(['Multiply','m','m'])` → `meter^{2}`; `unitLatex('Pa')` → `pascal`.
  - `valueLatex` of the evaluated `1177.2 Pa` quantity → `1177\\cdot pascal`; of `Pi` (after `.N()`) → `3.142`; of the symbol `x` → `null`; of `\\frac{1}{0}` evaluated and `.N()` → `null` or `\\infty` (assert it does not throw).

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.

- [ ] **Step 3: Implement.** `unitLatex` follows `phase0/normalize.mjs` `unitLatex` (merge repeated factors, negative exponents to a denominator, cancelled factor `1` ignored) and maps SI symbols to names via the factor-1 entries of `UNITS`; an unknown unit expression returns its engine LaTeX instead of throwing.

- [ ] **Step 4: Run** `npm test`, `npm run typecheck`. Expected: pass.

- [ ] **Step 5: Commit** `git commit -m "Phase 1a: engine setup, unit table and unit display"`.

---

### Task 6: Notebook evaluation

**Files:**
- Create: `app/src/eval/evaluate.ts`
- Test: `app/test/evaluate.test.ts`

**Interfaces:**
- Consumes: `parseCell`, `CellKind`, `CellError`, `ErrorCode`, `ERROR_MESSAGES` (Task 4); `createEngine`, `valueLatex`, `unitLatex` (Task 5); `lex`, `resolveNames`, `displayName` (Tasks 2, 3); `numText` (Task 1).
- Produces:

```ts
export interface CellSource { id: string; source: string }
export type DiagnosticCode = 'undefined-symbol' | 'not-bound' | 'comparison-undecided' | 'not-a-number';
export interface Diagnostic { code: DiagnosticCode; message: string; symbol?: string }
export interface CellResult {
  id: string;
  kind: CellKind | 'invalid';
  error?: { code: ErrorCode; message: string };  // present iff kind === 'invalid'
  diagnostics: Diagnostic[];
  defines: string[];       // student spelling (displayName)
  references: string[];    // student spelling, sorted
  displayLatex?: string;   // full text for the read-only result view (D021); absent if nothing to show
  value?: unknown;         // exact MathJSON value (definitions, displays)
}
export function evaluateNotebook(cells: CellSource[]): CellResult[];
```

Diagnostic messages (exact): `undefined-symbol` → `${name} is not defined`; `not-bound` → `${name} was not defined because this cell uses undefined names`; `comparison-undecided` → `this comparison cannot be decided`; `not-a-number` → `this does not evaluate to a number`.

Display text (exact forms): display → `${source}${valueLatex(value.N())}`; display-in-units → `${lhsLatex}=${mag}\\cdot ${rhsLatex}` plus `\\cdot ${unitLatex(leftover)}` when the ratio still has a unit; comparison → `${source}\\quad\\text{true}` or `\\text{false}`.

- [ ] **Step 1: Write the failing tests** (helper `run(...sources)` maps sources to cells `c0, c1, …` and calls `evaluateNotebook`):
  - Demo (sources from `phase0/sandbox/main.js` `DEMO`): last cell `displayLatex` = `p=1177\\cdot pascal`. With the `\\rho` cell changed to `1000`: `p=9.81\\times10^{5}\\cdot pascal`.
  - Display in units: after the demo, `p=kilopascal` → `p=1.177\\cdot kilopascal`; `L\\coloneq3\\cdot meter`, `L=second` → `L=3\\cdot second\\cdot \\frac{meter}{second}`; `L=centimeter` → `L=300\\cdot centimeter`; with a student unit `cm\\coloneq0.01\\cdot meter`, `L=cm` → `L=300\\cdot cm`.
  - Always numeric (D019): `x\\coloneq\\pi`, `x=` → `x=3.142`; `\\frac{1}{3}=` → `\\frac{1}{3}=0.3333`; `\\sqrt{-4}=` → `\\sqrt{-4}=2\\,\\imaginaryI`; `\\sin\\left(\\frac{\\pi}{6}\\right)=` → `…=0.5`; `6.674\\cdot10^{-11}=` → `…=6.674\\times10^{-11}`; the definition's `value` stays exact (`'Pi'`).
  - Constants (D018): `e\\coloneq3`, `i\\coloneq2`, `x_i\\coloneq5`, `x_2=` → `x_2=5`; `\\exponentialE^{\\imaginaryI\\cdot\\pi}=` → `…=-1`.
  - Comparisons (D022): `x\\coloneq1`, `y\\coloneq1`, `x\\mathrel{\\bm{=}}y` → `…\\quad\\text{true}`; `L\\coloneq3\\cdot meter`, `L\\mathrel{\\bm{=}}300\\cdot centimeter` → true; `L\\mathrel{\\bm{=}}3\\cdot second` → no `displayLatex`, diagnostic `comparison-undecided`.
  - Names: `\\rho\\coloneq1`, `rho\\coloneq2`, `\\rho=` → `\\rho=1`, `rho=` → `rho=2`; `v.max\\coloneq3`, `v_{\\mathrm{max}}=` → `…=3`; `defines` of the first cell is `['\\rho']`, of `v.max\\coloneq3` is `['v.max']`.
  - Index errors: `x_j` with `j` undefined → `subscript-undefined` message `subscript uses undefined variable j`; `j\\coloneq1.5`, `x_j` → `subscript-not-integer`.
  - Undefined and order: `y\\coloneq z+1` → diagnostics `undefined-symbol` (symbol `z`, message `z is not defined`) and `not-bound` (symbol `y`); a later `y=` → `undefined-symbol` for `y`, no `displayLatex`. Forward reference: `a=` before `a\\coloneq1` → `undefined-symbol`.
  - Greek in messages: `\\psi=` with `\\psi` undefined → message `\\psi is not defined` (never `psi__`).
  - Redefinition: `a\\coloneq1`, `a=`, `a\\coloneq2`, `a=` → `a=1` then `a=2`.
  - Built-ins stay intact: `meter\\coloneq3` is invalid and a later `2\\cdot meter=` → `2\\cdot meter=2\\cdot meter`.
  - Not a number: `\\frac{1}{0}=` and `meter+second=` → no `displayLatex`, diagnostic `not-a-number`, no throw.
  - Invalid cell: `2a` → `kind` `invalid`, `error.code` `implied-multiplication`, and later cells still evaluate.
  - Empty cell: `''` → `kind` `empty`, no diagnostics.
  - Purity: two consecutive calls, the first defining `a\\coloneq1`, the second only `a=`; the second reports `undefined-symbol`.

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.

- [ ] **Step 3: Implement `evaluateNotebook`.** One `createEngine()` per call; a `Map` of defined engine symbols to values (units pre-filled). Per cell, inside `try`: `parseCell` with an `evalIndex` that resolves the index LaTeX through `resolveNames`, rejects undefined names (`subscript-undefined`, names in student spelling joined by `, `) and non-integers (`subscript-not-integer`); collect references by walking the MathJSON for symbols (excluding `Pi`, `ExponentialE`, `ImaginaryUnit` and function heads), report undefined ones; for a definition with no undefined references evaluate `rhs` and bind with `ce.assign(target, value)` (D002), else add `not-bound`; build `displayLatex` per the forms above, using `valueLatex`, and add `not-a-number` when it returns `null`. A `CellError` becomes `kind: 'invalid'`; any other exception becomes `invalid` with code `unparseable`, so one bad cell never stops the notebook.

- [ ] **Step 4: Run** `npm test`, `npm run typecheck`. Expected: all tests pass, no type errors.

- [ ] **Step 5: Commit** `git commit -m "Phase 1a: notebook evaluation (D002, D015, D019, D022)"`.

- [ ] **Step 6: Update docs.** In `PROJECT.md` "Immediate Next Task", note that the Phase 1 language core is in `app/` and that Phase 1b (notebook model, save/load, UI) is next. Commit `git commit -m "PROJECT: Phase 1a core done; 1b next"`.
