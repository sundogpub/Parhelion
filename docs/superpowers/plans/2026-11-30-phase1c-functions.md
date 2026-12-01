# Phase 1c — User-Defined Functions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Students can define and call their own functions: `f(x):x^2`, then `f(2)=` shows 4, following D024, D026 and D027.

**Architecture:** The Compute Engine binds and calls the functions (F033). Our layer checks every call at the token level before the engine parses the cell:
- the name is a function;
- the argument count is right;
- the function does not use itself;
- no function name is used bare.

The evaluator binds each definition with `ce.assign(name, ['Function', body, ...params])`. It also enforces the two once-only rules: a function is defined once and its name is never a variable (D026), and a variable a function uses is not redefined below it (D027). Because of D026 and D027, nothing a function depends on can change after its definition. So no cycle detection and no call-time dependency checks are needed; a call only needs to know whether the function's own definition worked.

**Tech Stack:** TypeScript, Compute Engine `0.148.0`, MathLive `0.111.0`, Node's test runner, Playwright (E2E). No new dependencies.

**Spec:** `DECISIONS.md` D024, D026, D027 (and D002, D007, D025); `CELL_LANGUAGE.md` §7, §9; `FINDINGS.md` F033.

**Engine facts this plan relies on.** These are from probes run while writing it (2026-11-30, engine 0.148.0). Task 3 records them as F035.
- The **raw** parse of a call depends on whether the engine already knows the name as a function.
  - With `f` unknown, `f(2)` parses as `["f",2]`. But `f(3)^2`, `2\cdot f(3)` and every `f\left(…\right)` (MathLive's form) parse as `["InvisibleOperator","f",["Delimiter",…]]`, which our implied-multiplication check would reject.
  - Once `f` is bound with `ce.assign(f, ['Function', …])`, all of these parse as calls (`["Power",["f",3],2]`, `["Multiply",2,["f",3]]`).
  - `f\left(3\right)\left(2\right)` is still caught as implied multiplication.
- `ce.declare(name, 'function')` makes raw parsing call-aware, but it locks the type: a later `ce.assign(name, 3)` produces an `incompatible-type` error. **Never use `declare` for functions.**
- Parameters hide globals: `h(x):=x+1` gives `h(2)=3` with a global `x=100`. Units pass through: `KE(2 kilogram, 3 meter/second)` gives `["Quantity",9,"J"]`. A function's body can call another bound function.

**Not in this plan:**
- The "clear" or section reset (TODO.md).
- Calls inside index subscripts (`x_{f(1)}`); they keep today's implied-multiplication error.
- Functions as arguments.
- Showing a function's formula in messages.
- Any change to the file format.

## Global Constraints

- **No new dependencies;** versions stay pinned.
- **Layers:** `src/lang` stays pure (it may use the engine only through the `ce` passed in). The UI needs no change beyond what an E2E test proves.
- **D024 semantics:**
  - A name directly followed by `(` or `\left(` is always function syntax.
  - Parameters are local and hide outer names.
  - Names in the body other than parameters must be defined above the definition.
  - A function may not refer to itself.
  - Units pass through.
- **D026:**
  - A function name is defined once. A later definition of the same name, as a function or as a variable, is an error, even if the first definition failed.
  - A name already defined as a variable cannot become a function.
- **D027:**
  - A variable used in a function body cannot be defined in any cell below that function, even if the redefinition would itself fail.
  - This applies to indexed names after resolution (`x_1`).
- **Messages:** exact copy, with names in student spelling (`displayName`), and a parameter list joined with `", "`:
  - `f requires 1 argument` / `KE requires 2 arguments`
  - `a is not a function. For a product, use a*(…)`
  - `f cannot refer to itself (recursive functions are not supported)`
  - `the parameters of f must be different names, none of them a unit or a function`
  - `f is already defined as a function above. Edit that definition instead.` (D026, for a second function definition and for `f:3`)
  - `y is already defined as a variable above, so it cannot also be a function` (D026)
  - `a is used by the function g above and cannot be redefined. Pass it as a parameter, g(x, a), or edit the definition of a above.` (D027; `x` stands for g's own parameters)
- **Undefined names in a function body:** these are reported on the definition cell with the existing `undefined-symbol` diagnostics plus `not-bound`, exactly as for value definitions. The function is not defined, but its name still counts as defined for D026.
- **Purity:** `evaluateNotebook` stays deterministic and builds a fresh engine per run (D001).

## Review Focus

1. **A blocked redefinition must not break the variable.** With `a:2`, then `g(x):a*x`, then `a:z+1` (z undefined), the third cell must show the D027 error, not "z is not defined". Afterwards, `g(3)=` and `a=` must still show 6 and 2. The current failure path (`markBroken`) would otherwise mark `a` broken. This is tested in Task 2.
2. **D026 holds after a failed first definition.** With `f(x):z`, then `f(x):x^2`, the second cell is the D026 error, and `f(2)=` shows "f is not defined: its latest definition has an error". This also holds when the first definition failed to parse at all (`f(2):3`). This is tested in Task 2.
3. **A name cannot be both a function and a variable, in either order.** The blocked definition leaves the original intact: after `f(x):x^2` and `f:3`, `f(2)=` still shows 4. This is tested in Task 2.
4. **Calls to a function whose definition failed still parse as calls.** `f(x):=z`, then `2*f(3)=`, must show the "not defined" diagnostic, not an implied-multiplication error. This needs the placeholder binding in Task 2 and is tested there.
5. **MathLive's real LaTeX.** Typing `f(x):x^2` and `f(2)=` in the browser produces `\left(…\right)` forms and still evaluates. This is tested in Task 3 (E2E).

---

## File Structure

```
app/src/lang/names.ts        export readName (already written; now used by functions.ts)
app/src/lang/functions.ts    NEW: FunctionTable, scanCalls, parseFunctionHead, isOpenParen
app/src/lang/errors.ts       replace 'function-syntax' with the new codes
app/src/lang/cell.ts         'function-definition' kind; calls checked on every parsed side
app/src/eval/evaluate.ts     function scope, binding, D026/D027 checks, placeholder for failed functions
app/test/functions.test.ts   NEW: lang-level tests
app/test/functions-eval.test.ts  NEW: notebook-level tests
app/test/cell.test.ts        drop the old 'function-syntax' test
app/e2e/functions.test.ts    NEW: typing a function in the browser
CELL_LANGUAGE.md, DECISIONS.md (D024/D026/D027 status), FINDINGS.md (F035), PROJECT.md (next task)
phase0/probes/53-function-calls.mjs   NEW probe behind F035
```

---

### Task 1: Function syntax in the cell language

**Files:**
- Create: `app/src/lang/functions.ts`, `app/test/functions.test.ts`
- Modify: `app/src/lang/names.ts` (export `readName`), `app/src/lang/errors.ts`, `app/src/lang/cell.ts`, `app/test/cell.test.ts` (delete the test `a name followed by ( is function notation`; its cases move to `functions.test.ts` with the new messages)

**Interfaces:**
- Produces, in `functions.ts`:
  - `type FunctionTable = ReadonlyMap<string, number>`: an internal name mapped to its parameter count.
  - `isOpenParen(tokens: Token[], i: number): boolean`, moved from `cell.ts`.
  - `scanCalls(tokens: Token[], fns: FunctionTable, evalIndex: IndexEvaluator, hidden?: ReadonlySet<string>): string[]`:
    - returns the sorted, unique internal names of the functions called;
    - throws `not-a-function` or `function-arity`;
    - recurses into `group` tokens;
    - `hidden` names (parameters) are never treated as functions.
  - `parseFunctionHead(left: Token[], evalIndex: IndexEvaluator): { name: string; params: Token[][] } | null`:
    - returns `null` unless `left` is exactly one name followed by one parenthesised list;
    - `params` holds the comma-separated token slices, which are not yet validated.
- Produces, in `cell.ts`:
  - `CellKind` gains `'function-definition'`.
  - `ParsedCell` gains `params?: string[]` (internal names) and `calls: string[]`.
  - The new signature is `parseCell(source, ce, evalIndex, builtins, functions: FunctionTable = new Map())`.
  - **Precondition (document it on `parseCell`):** every name in `functions` is bound in `ce` to a `Function`, because raw parsing depends on it.
- Produces, in `errors.ts`:
  - `'function-syntax'` is removed.
  - It is replaced by `'not-a-function'`, `'function-arity'`, `'recursive-function'` and `'function-parameters'`, with the messages from Global Constraints.
  - `function-arity` takes the finished sentence as its detail: `(d) => d`.

- [ ] **Step 1: Write the failing tests** in `app/test/functions.test.ts`.

Set up a fresh `ComputeEngine`. Bind `f` to `['Function',['Power','x',2],'x']` and `KE` to a two-parameter `Function`. Use `fns = new Map([['f',1],['KE',2]])`, `builtins = new Set(['meter'])`, and a `noIndex` that throws. Define `parse = (s) => parseCell(s, ce, noIndex, builtins, fns)` and an `assertError(source, code, message)` like the one in `cell.test.ts`.

```ts
test('calls are recognised in MathLive and plain forms, nested and inside fractions', () => {
  for (const s of ['f\\left(2\\right)=', 'f(2)=', '2\\cdot f\\left(3\\right)^2=', '\\frac{f\\left(2\\right)}{3}=', 'f\\left(f\\left(2\\right)\\right)='])
    assert.deepEqual(parse(s).calls, ['f'], s);
  assert.deepEqual(parse('KE\\left(\\frac{1}{2},3\\right)=').calls, ['KE']);
  assert.deepEqual(parse('x\\coloneq f\\left(2\\right)').calls, ['f']);
});

test('a call needs a function with the right number of arguments (D024)', () => {
  assertError('a\\left(b\\right)', 'not-a-function', 'a is not a function. For a product, use a*(…)');
  assertError('a(b)', 'not-a-function', 'a is not a function. For a product, use a*(…)');
  assertError('meter\\left(2\\right)=', 'not-a-function', 'meter is not a function. For a product, use meter*(…)');
  assertError('\\rho\\left(2\\right)=', 'not-a-function', '\\rho is not a function. For a product, use \\rho*(…)');
  assertError('f\\left(1,2\\right)=', 'function-arity', 'f requires 1 argument');
  assertError('f\\left(\\right)=', 'function-arity', 'f requires 1 argument');
  assertError('KE\\left(2\\right)=', 'function-arity', 'KE requires 2 arguments');
  assertError('f=', 'function-arity', 'f requires 1 argument');
  assertError('x\\coloneq f+1', 'function-arity', 'f requires 1 argument');
});

test('implied multiplication is still caught next to a call', () => {
  assertError('f\\left(3\\right)\\left(2\\right)=', 'implied-multiplication');
});

test('built-in functions are unaffected', () => {
  assert.equal(parse('\\sin\\left(x\\right)').kind, 'expression');
  assert.equal(parse('sin(x)').kind, 'expression');
});

test('a function definition has a name, parameters, body names and calls', () => {
  const g = parse('g\\left(x\\right)\\coloneq a\\cdot x');
  assert.equal(g.kind, 'function-definition');
  assert.equal(g.target, 'g');
  assert.deepEqual(g.params, ['x']);
  assert.deepEqual(g.names, ['a']);           // parameters are not names the body needs
  assert.deepEqual(g.calls, []);
  const ke = parse('KE\\left(m,v\\right)\\coloneq\\frac{m\\cdot v^2}{2}');
  assert.deepEqual([ke.params, ke.names], [['m', 'v'], []]);
  const q = parse('q\\left(\\rho\\right)\\coloneq f\\left(\\rho\\right)+1');
  assert.deepEqual([q.params, q.calls], [['rho__'], ['f']]);
  // A second definition of f parses; D026 is enforced by the evaluator, which knows the notebook.
  assert.equal(parse('f\\left(t\\right)\\coloneq3\\cdot t').kind, 'function-definition');
});

test('a function may not use itself', () => {
  const msg = (n: string) => `${n} cannot refer to itself (recursive functions are not supported)`;
  assertError('r\\left(n\\right)\\coloneq n\\cdot r\\left(n-1\\right)', 'recursive-function', msg('r'));
  assertError('f\\left(x\\right)\\coloneq f\\left(x\\right)+1', 'recursive-function', msg('f'));
  assertError('f\\left(x\\right)\\coloneq f+x', 'recursive-function', msg('f'));
});

test('parameters must be distinct plain names, not units or functions', () => {
  const msg = 'the parameters of h must be different names, none of them a unit or a function';
  for (const s of ['h\\left(2\\right)\\coloneq3', 'h\\left(x,x\\right)\\coloneq x', 'h\\left(meter\\right)\\coloneq meter',
                   'h\\left(f\\right)\\coloneq f+1', 'h\\left(x+1\\right)\\coloneq x'])
    assertError(s, 'function-parameters', msg);
  assertError('meter\\left(x\\right)\\coloneq x', 'builtin-redefinition', 'cannot redefine built-in name "meter"');
});
```

- [ ] **Step 2: Run them and watch them fail.**
Run: `cd app && node --test test/functions.test.ts`
Expected: the run fails because `parseCell` returns no `calls`, `assertError` gets `function-syntax`, and so on.

- [ ] **Step 3: Implement.**
- In `names.ts`, export `readName`.
- In `functions.ts`, write `scanCalls` and `parseFunctionHead`:
  - A call is a `readName` match that is not in `hidden` and is followed by `isOpenParen`.
  - Find the matching close by counting `(`/`)` **char** tokens. `\left` and `\right` are separate `cmd` tokens, so the count is the same for both spellings.
  - The argument count is the number of top-level commas plus 1, or 0 for empty parentheses.
  - A name in `fns` that is not followed by a parenthesis is a bare use: throw `function-arity`.
  - A name followed by a parenthesis but not in `fns` throws `not-a-function`.
  - Function words (`sin`, …) need no special case, because `readName` returns `null` for them.
- In `cell.ts`, delete `rejectFunctionSyntax`. Run `scanCalls` on every side before `parseSide`, and collect the result into `calls`. A definition (`:=`) whose left side is not a single name but matches `parseFunctionHead` becomes `function-definition`, checked in this order:
  1. Validate the name with the same checks as `definitionTarget` (built-in, function word, engine-reserved).
  2. Recursion: any `readName` in the body equal to the name throws `recursive-function`. This check comes before `scanCalls`, so `r(n-1)` with `r` unknown reports recursion, not "not a function".
  3. Each parameter slice must be exactly one name (`internalName`). The names must be distinct, and none may be in `builtins` or in `fns`. Otherwise throw `function-parameters` with the function's display name.
  4. Call `scanCalls(body, fns, evalIndex, new Set(params))`.
  5. Parse the body with `parseSide`. Set `names` to the body's `symbolsOf(raw)` minus the params, `rhs` to the canonical body, and `params` and `calls` as above.

- [ ] **Step 4: Run all unit tests.**
Run: `cd app && npm test && npm run typecheck`
Expected: all pass, including the existing `cell.test.ts` and `evaluate.test.ts`. `evaluate.ts` still compiles because the new `parseCell` argument has a default.

- [ ] **Step 5: Commit.** The message is `Phase 1c: function syntax in the cell language (D024)`.

---

### Task 2: Evaluating functions (D024, D026, D027)

**Files:**
- Create: `app/test/functions-eval.test.ts`
- Modify: `app/src/eval/evaluate.ts`, `app/src/lang/errors.ts` (three codes: `'function-redefined'`, `'variable-not-function'`, `'variable-used-by-function'`; the last takes the finished sentence as its detail)

**Interfaces:**
- Consumes: `parseCell(..., functions)`, `ParsedCell.params` and `.calls`, the `'function-definition'` kind, and `parseFunctionHead` (Task 1).
- Produces:
  - `CellResult.kind` may be `'function-definition'`.
  - Its `defines` is `[displayName(target)]`.
  - Its `references` is the body names plus the called functions, in student spelling, sorted.
  - It has no `displayLatex`.
  - Calls add the called functions to `references`.

- [ ] **Step 1: Write the failing tests** in `app/test/functions-eval.test.ts`. Use the `run`, `last` and `codes` helpers from `evaluate.test.ts`.

```ts
const NOT_DEFINED = (n: string) => `${n} is not defined: its latest definition has an error`;

test('define and call; units pass through (D024)', () => {
  assert.equal(last(run('f\\left(x\\right)\\coloneq x^2', 'f\\left(2\\right)=')).displayLatex, 'f\\left(2\\right)=4');
  assert.equal(last(run('f\\left(x\\right)\\coloneq x^2', '2\\cdot f\\left(3\\right)=')).displayLatex, '2\\cdot f\\left(3\\right)=18');
  const ke = run('KE\\left(m,v\\right)\\coloneq\\frac{m\\cdot v^2}{2}', 'KE\\left(2\\cdot kilogram,3\\cdot\\frac{meter}{second}\\right)=');
  assert.equal(ke[0].kind, 'function-definition');
  assert.deepEqual(ke[0].defines, ['KE']);
  assert.equal(ke[0].displayLatex, undefined);
  assert.equal(ke[1].displayLatex, 'KE\\left(2\\cdot kilogram,3\\cdot\\frac{meter}{second}\\right)=9\\cdot joule');
  assert.equal(last(run('f\\left(x\\right)\\coloneq x^2', 'y\\coloneq f\\left(3\\right)', 'y=')).displayLatex, 'y=9');
});

test('a function uses the latest value above it; parameters hide outer names; functions call functions', () => {
  assert.equal(last(run('a\\coloneq2', 'a\\coloneq3', 'g\\left(x\\right)\\coloneq a\\cdot x', 'g\\left(3\\right)=')).displayLatex, 'g\\left(3\\right)=9');
  assert.equal(last(run('x\\coloneq100', 'h\\left(x\\right)\\coloneq x+1', 'h\\left(2\\right)=')).displayLatex, 'h\\left(2\\right)=3');
  assert.equal(last(run('f\\left(x\\right)\\coloneq x^2', 'q\\left(x\\right)\\coloneq f\\left(x\\right)+1', 'q\\left(2\\right)=')).displayLatex, 'q\\left(2\\right)=5');
  assert.equal(last(run('x\\coloneq100', 'h\\left(x\\right)\\coloneq x+1', 'x\\coloneq5', 'x=')).displayLatex, 'x=5'); // a parameter is not a used variable (D027)
});

test('body names must be defined above the definition', () => {
  const r = run('g\\left(x\\right)\\coloneq a\\cdot x', 'a\\coloneq2', 'g\\left(3\\right)=');
  assert.deepEqual(codes(r[0]), ['undefined-symbol', 'not-bound']);
  assert.equal(r[0].diagnostics[0].message, 'a is not defined');
  assert.equal(r[2].displayLatex, undefined);
  assert.equal(r[2].diagnostics[0].message, NOT_DEFINED('g'));
});

test('a variable a function uses cannot be redefined below it (D027, review focus 1)', () => {
  const msg = 'a is used by the function g above and cannot be redefined. Pass it as a parameter, g(x, a), or edit the definition of a above.';
  const r = run('a\\coloneq2', 'g\\left(x\\right)\\coloneq a\\cdot x', 'a\\coloneq5', 'g\\left(3\\right)=', 'a=');
  assert.equal(r[2].error?.code, 'variable-used-by-function');
  assert.equal(r[2].error?.message, msg);
  assert.deepEqual([r[3].displayLatex, r[4].displayLatex], ['g\\left(3\\right)=6', 'a=2']);
  const failing = run('a\\coloneq2', 'g\\left(x\\right)\\coloneq a\\cdot x', 'a\\coloneq z+1', 'g\\left(3\\right)=', 'a=');
  assert.equal(failing[2].error?.message, msg);
  assert.deepEqual([failing[3].displayLatex, failing[4].displayLatex], ['g\\left(3\\right)=6', 'a=2']);
  const indexed = run('x_1\\coloneq2', 'g\\left(t\\right)\\coloneq x_1\\cdot t', 'i\\coloneq1', 'x_i\\coloneq5');
  assert.equal(indexed[3].error?.code, 'variable-used-by-function');
  const twoParams = run('a\\coloneq2', 'KE\\left(m,v\\right)\\coloneq a\\cdot m\\cdot v', 'a\\coloneq1');
  assert.match(twoParams[2].error?.message ?? '', /Pass it as a parameter, KE\(m, v, a\),/);
});

test('a function is defined once, even if the first definition failed (D026, review focus 2)', () => {
  const twice = run('f\\left(x\\right)\\coloneq x^2', 'f\\left(t\\right)\\coloneq t^3', 'f\\left(2\\right)=');
  assert.equal(twice[1].error?.message, 'f is already defined as a function above. Edit that definition instead.');
  assert.equal(twice[2].displayLatex, 'f\\left(2\\right)=4');
  const brokenFirst = run('f\\left(x\\right)\\coloneq z', 'f\\left(x\\right)\\coloneq x^2', 'f\\left(2\\right)=');
  assert.equal(brokenFirst[1].error?.code, 'function-redefined');
  assert.equal(brokenFirst[2].diagnostics[0].message, NOT_DEFINED('f'));
  const unparsedFirst = run('f\\left(2\\right)\\coloneq3', 'f\\left(x\\right)\\coloneq x^2');
  assert.equal(unparsedFirst[0].error?.code, 'function-parameters');
  assert.equal(unparsedFirst[1].error?.code, 'function-redefined');
});

test('a name cannot be both a function and a variable (D026, review focus 3)', () => {
  const r = run('f\\left(x\\right)\\coloneq x^2', 'f\\coloneq3', 'f\\left(2\\right)=');
  assert.equal(r[1].error?.message, 'f is already defined as a function above. Edit that definition instead.');
  assert.equal(r[2].displayLatex, 'f\\left(2\\right)=4');
  const v = run('y\\coloneq2', 'y\\left(t\\right)\\coloneq2\\cdot t', 'y=');
  assert.equal(v[1].error?.message, 'y is already defined as a variable above, so it cannot also be a function');
  assert.equal(v[2].displayLatex, 'y=2');
  assert.equal(last(run('f\\left(x\\right)\\coloneq x^2', 'f=')).error?.message, 'f requires 1 argument');
});

test('calls to a function whose definition failed are diagnostics, not parse errors (review focus 4)', () => {
  const r = run('f\\left(x\\right)\\coloneq z', '2\\cdot f\\left(3\\right)=');
  assert.equal(r[1].kind, 'display');
  assert.equal(r[1].diagnostics[0].message, NOT_DEFINED('f'));
  const chain = run('g\\left(x\\right)\\coloneq z', 'f\\left(x\\right)\\coloneq g\\left(x\\right)', 'f\\left(1\\right)=');
  assert.equal(chain[1].diagnostics[0].message, NOT_DEFINED('g'));
  assert.equal(chain[2].diagnostics[0].message, NOT_DEFINED('f'));
});

test('a function defined below its call is not yet known', () => {
  assert.equal(run('f\\left(2\\right)=', 'f\\left(x\\right)\\coloneq x^2')[0].error?.code, 'not-a-function');
});
```

- [ ] **Step 2: Run them and watch them fail.**
Run: `cd app && node --test test/functions-eval.test.ts`
Expected: the run fails because `evaluateNotebook` never binds functions, so the calls report `not-a-function`.

- [ ] **Step 3: Implement** in `evaluate.ts`.
- **Scope:** add `functions: Map<string, { params: string[]; ok: boolean }>` and `usedBy: Map<string, string>`, which maps a variable to the first function that uses it. Pass `parseCell` a `FunctionTable` (name → `params.length`) built from all entries, including those that are not `ok`.
- **Function definition** (`p.kind === 'function-definition'`):
  1. If `target` is already in `functions`, throw `function-redefined`. If it is in `scope.defined` or `scope.broken` and is not a built-in, throw `variable-not-function`.
  2. Body names not in `scope.defined` get the existing `undefined-symbol` diagnostics. Called functions whose entry is not `ok` get `undefinedSymbol(name, true)`. If either happened, also add `not-bound`, record the entry with `ok:false`, and bind the placeholder.
  3. Otherwise:
     - call `ce.assign(target, ce.box(['Function', rhs, ...params]))`;
     - record the entry with `ok:true`;
     - for each body name not yet in `usedBy`, set `usedBy[name] = target`.
- **Value definition:**
  - If `target` is in `functions`, throw `function-redefined`.
  - If `target` is in `usedBy`, throw `variable-used-by-function`. Its detail is built from the function's display name and its parameters plus the variable, joined with `", "`.
  - Both checks run **before** the missing-names check, so a redefinition that would fail anyway still reports D027.
- **Failed cells** (the `catch` in `evaluateNotebook`):
  - `markBroken` must leave alone any name in `functions` or in `usedBy`.
  - Extend `targetOf`: when the failed cell's left side matches `parseFunctionHead`, and the name is in neither `functions` nor `scope.defined`, record the entry `{ params: <slice count, named p1…pN>, ok:false }` and bind the placeholder.
- **Every cell with `calls`:** before evaluating, each called function that is not `ok` adds `undefinedSymbol(name, true)`. This is treated like `missing`: nothing is displayed, and a definition is not bound.
- **Placeholder:** `ce.assign(name, ce.box(['Function', 0, ...params]))`. It exists only so later raw parses see calls; calls to it are never evaluated, because the call check flags them first. Never use `ce.declare`.
- **References:** add the called functions to `references`, in student spelling.

- [ ] **Step 4: Run all unit tests.**
Run: `cd app && npm test && npm run typecheck`
Expected: all pass. The 100-cell performance test still runs in under 300 ms.

- [ ] **Step 5: Commit.** The message is `Phase 1c: evaluate user-defined functions (D024, D026, D027)`.

---

### Task 3: Browser check and documentation

**Files:**
- Create: `app/e2e/functions.test.ts`, `phase0/probes/53-function-calls.mjs`
- Modify: `CELL_LANGUAGE.md` §7 and §9, `DECISIONS.md` (status lines of D024, D026, D027), `FINDINGS.md` (F035), `PROJECT.md` (Immediate Next Task)

- [ ] **Step 1: Write the E2E test** in `app/e2e/functions.test.ts`, using the same harness as `keys.test.ts`.

```ts
test('typing a function definition and a call shows the value (review focus 5)', opts, async () => {
  await loadSources(page, ['']);
  await typeInto(page, 0, 'f(x):x^2');
  await page.keyboard.press('Enter');
  await waitForFocusedCell(page, 1);
  await page.keyboard.type('f(2)=');
  await clickOutside(page);
  assert.match((await shown(page, 1)) ?? '', /=4$/);
  assert.equal(await message(page, 0), '');
});
```

If MathLive's paren auto-close makes the typed `)` produce a doubled parenthesis, rule on it, ledger the ruling, and assert on the actual source with `waitForSources`.

- [ ] **Step 2: Run it.**
Run: `cd app && node --test e2e/functions.test.ts`
Expected: it passes. Task 2 already implements the behavior, so a pass here confirms MathLive's real LaTeX works; this test is a check, not a TDD step. If it fails, debug the cause and do not weaken the assertion.

- [ ] **Step 3: Write the probe and the documentation.**
- Write `phase0/probes/53-function-calls.mjs`, with plain engine calls only, following the style of probe 52. It covers:
  - the raw parse of `f\left(3\right)^2`, `2\cdot f\left(3\right)` and `f(2)`, before and after `ce.assign('f', Function)`;
  - that `ce.declare('f','function')` followed by `ce.assign('f', 3)` produces an error.
- Record **F035** in `FINDINGS.md`, using the template, with the engine facts listed at the top of this plan.
- Update `CELL_LANGUAGE.md`:
  - §9: drop "Planned" from the heading; add D026 and D027 with examples; add the undefined-body-name behavior; replace the call-time example (`a:=5` after the function), which is now a D027 error.
  - §7 table: replace the "Function notation" row with one row per new error code.
- In `DECISIONS.md`, set the status of D024, D026 and D027 to "implemented (Phase 1c)". Add to D024 that undefined body names are diagnostics on the definition cell.
- In `PROJECT.md` "Immediate Next Task", say that Phase 1c is done and that the next step is the owner's trial of functions.

- [ ] **Step 4: Run everything.**
Run: `cd app && npm run typecheck && npm test && npm run e2e`
Expected: all pass, with 0 failures.

- [ ] **Step 5: Commit.** The message is `Phase 1c: functions in the browser; docs (F035, D024/D026/D027 implemented)`.
