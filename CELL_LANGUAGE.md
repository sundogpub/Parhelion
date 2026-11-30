# Cell Language

What a student can type in a notebook cell, what each form means, how results are shown, and what errors are reported.

This document gathers the current (non-superseded) rules from `DECISIONS.md` (D001–D021) into one place. It is the contract for the Phase 1 parser and evaluator, and the source of their test cases. Each rule cites the decision it comes from; the decision records hold the reasons and evidence. When a rule changes, change the decision record and this document together.

Status (2026-11-30): all rules below are implemented in the Phase 0 sandbox (`phase0/`) unless marked **planned** or **open**.

---

## 1. Notebook and cells

- A notebook is an ordered list of cells, evaluated top to bottom on every change (D001).
- A cell's **source** is the LaTeX produced by the MathLive field. Only the source is saved; values, semantic forms and diagnostics are recomputed (D001, D017).
- A cell may use names defined in **earlier** cells only. Forward references are errors (D002).
- A name may be redefined by a later cell; cells below the redefinition see the new value (D002).
- The editable field only ever contains the source. Results are shown in a separate read-only view (D021).

## 2. Kinds of cell

| Kind | Typed as | Shown as | Meaning | Source |
|---|---|---|---|---|
| Definition | `x:3*meter` | x := 3·meter | Binds `x` to the value of the right side | D004 |
| Display | `x=` | x = 3·meter | Shows the value of the left side | D012, D015 |
| Display in units | `x=centimeter` | x = 300·centimeter | Shows the value in units of the right side | D015 |
| Comparison | `x` Ctrl+= `y` | x **=** y   true | Tests equality; shows true or false | D015, D022 |
| Expression | `x+1` | x + 1 | Evaluated and checked; nothing is shown | — |

Rules:

- `:` is the definition operator and renders as `:=`. Typing `:=` is also accepted (D004).
- Plain `=` is **never** an equation. With nothing after it, it displays the value. With a quantity after it, it displays the value in units of that quantity (D015).
- Equations and equality tests use the bold `=` (Ctrl+=), stored as `\mathrel{\bm{=}}` (D015).
- A cell may contain at most one plain `=`, and may not combine `:=` with `=` (D015).
- Display in units divides the value by the right-hand quantity. If the result is a plain number, it is shown with the requested unit. If units remain, the leftover is shown after it: `L=second` with L = 3 m shows `3·second·meter/second`. Any quantity may be the display unit, including a student's own variable (`L=h` shows `0.03·h`), because a unit is just a coefficient times a base quantity (D015).

## 3. Names

- A name starts with a letter and continues with letters and digits: `x`, `v0`, `rho`, `meter`, `x2`. A run of letters and digits is **one** name, never a product: `ab` is the name *ab*, not a·b (D004, D005).
- Names are case-sensitive: `PSI` and `psi` are different (D016).
- Names that start with a digit are errors: `2a` (D007).
- **Greek letters** are written with a backslash and are entered with Option+letter (D013, D016). A plain spelling is an ordinary name: `\rho` (ρ) and `rho` are different names.
- **`e` and `i`** are ordinary names. Euler's number and the imaginary unit are separate symbols, entered with Shift+Option+E and Shift+Option+I, and drawn upright (D018).
- **π** is the Greek letter `\pi` (Option+P), which is the constant (D016).
- **Δx, Δt, δq:** Δ or δ directly followed by a name is one name, distinct from Δ and from x (D025). Any other Greek letter followed by a name (`\omega t`) is an implied-multiplication error.

### Subscripts (D009)

| Kind | Typed as | Meaning |
|---|---|---|
| Named | `x.abs` (shown as x with upright subscript "abs") | A label; part of the name. `x.abs` and `x` are different names. |
| Index | `x_j`, `x_{j+1}`, `x_2` | The subscript is evaluated now and must be an integer; `x_j` with j = 2 is the same name as `x_2`. |

Named subscripts work on Greek letters too: `\rho.air`. An index subscript may only use names defined in earlier cells.

### Reserved and built-in names

- **Built-in units** (section 5) cannot be redefined: `meter := 3` is an error (D011).
- **Function names** (`sin`, `cos`, `tan`, `sec`, `csc`, `cot`, `ln`, `log`, `exp`, `arcsin`, `arccos`, `arctan`, `sinh`, `cosh`, `tanh`, `min`, `max`) are functions, not names (D005).
- **Engine words** cannot be defined as names: `abs and arg cdf cov cth deg det dim erf gcd hom hsl hsv ker lb lcm lg li mod not or pdf rank rgb sgn tr var Pi` (F024).

## 4. Numbers, operators and functions

- Decimal numbers: `3`, `1.5`, `0.01`. Powers of ten are written as products: `6.674*10^-11`.
- Multiplication is always explicit: `*` is typed and renders as `·` (D004).
- **No implied multiplication.** `2a`, `a b`, `2(a+b)`, `(a+b)(a-b)`, `a(b)` and `2\pi` are errors (D007).
- `/` creates a fraction; press → to leave the denominator (MathLive behavior; accepted by the owner as Mathcad-like, F030).
- `^` creates a power; press → to leave the exponent.
- `+`, `-`, parentheses, `sqrt` (typed as a word) for the square root.
- Built-in functions are applied with parentheses or a following argument: `sin(x)`, `\sin x`. This is the only form of application until user-defined functions exist (section 9).

## 5. Units (D004, D006, D011)

- Units are ordinary named quantities. Applying a unit is multiplication: `10*kilopascal`, `9.81*meter/second^2`.
- Built-in units use full names. The current set is a placeholder: SI base units (`meter`, `kilogram`, `second`, `ampere`, `kelvin`, `mole`, `candela`), some derived units (`newton`, `pascal`, `joule`, `watt`, `hertz`, `volt`) and some common others (`kilometer`, `centimeter`, `millimeter`, `gram`, `minute`, `hour`, `inch`, `foot`, `liter`, `kilopascal`, `bar`, `atmosphere`). A comprehensive set is planned.
- Students define their own units and abbreviations as ordinary definitions: `cm := 0.01*meter`, `m := meter`.
- All values are stored in SI. Temperatures are kelvin only; Celsius and Fahrenheit are not supported (D006).

## 6. How results are displayed

- `x=` shows the value in SI, with full unit names, and derived units where the engine simplifies (`pascal`, `newton`, `joule`) (D006, D012).
- The displayed value is always a number: constants, fractions and roots are evaluated (`1/3=` shows 0.3333). Stored values are not rounded (D019).
- **Format** (D020): 4 significant figures. Plain notation if those figures fit within at most four decimal places (0.1 to 9999 after rounding); otherwise scientific notation `a.bcd × 10ⁿ`. Trailing zeros are trimmed (7, not 7.000).

| Value | Shown |
|---|---|
| 0.1234 | 0.1234 |
| 0.01234 | 1.234 × 10⁻² |
| 1177.2 | 1177 |
| 9999.5 | 1 × 10⁴ |
| 101325 | 1.013 × 10⁵ |
| √−4 | 2 i |

- User options for precision (default 4 significant figures) and trailing zeros (default trimmed) are **planned** (D020).

## 7. Errors and diagnostics

A cell with an **error** is not evaluated and defines nothing. A **diagnostic** is reported on a cell that still evaluates.

| Situation | Example | Reported | Kind |
|---|---|---|---|
| Implied multiplication | `2a`, `2(a+b)` | implied multiplication is not allowed (use * between factors); names cannot start with a digit | error |
| Name starts with a digit | `3a:4` | invalid variable name (names cannot start with a digit) | error |
| Redefining a built-in | `meter:3` | cannot redefine built-in name "meter" | error |
| Defining an engine word | `lb:2` | "lb" is a built-in function or word of the math engine and cannot be a variable name | error |
| More than one plain `=` | `x=y=` | more than one "=": use the bold = (Ctrl+=) for comparisons | error |
| `:=` and `=` together | `x:3=` | ":=" and "=" cannot be combined in one cell | error |
| Index uses an undefined name | `x_j` | subscript uses undefined variable j | error |
| Index is not an integer | `x_j`, j = 1.5 | subscript "j" is not an integer | error |
| Function notation | `a(b)` | a(…) is function notation, and user-defined functions are not supported yet. For a product, use a*(…) | error |
| Unsupported construct | a pasted matrix | matrices are not supported yet (also integrals, sums, products, limits) | error |
| Left side of `:=` not a name | `x+1:3` | the left side of := must be a name | error |
| Unparseable input | | cannot parse this expression | error |
| Undefined name | `y:z+1` | undefined-symbol z; y is not defined (not-bound) | diagnostic |
| Result is not a finite number | `meter+second=`, `\frac{0}{0}=`, `\frac{1}{0}\cdot meter=` | not-a-number (a real dimension check is Phase 2) | diagnostic |
| Name whose latest definition failed | `y:=1`, then `y:=z+1` with z undefined, then `y=` | y is not defined: its latest definition has an error | diagnostic |
| Comparison cannot be decided | `L` bold= `3*second` | comparison-undecided | diagnostic |

Message wording is Phase 0 text and needs rewriting for students. Errors and diagnostics are shown on the cell itself, under the field (Phase 1b).

## 8. Keyboard entry

| Keys | Inserts |
|---|---|
| `:` | := (definition) |
| `*` | · (multiplication) |
| `=` | = (display) |
| Ctrl+= | bold = (comparison) |
| `/` | fraction |
| `^` | power |
| → | leave a fraction, power or subscript |
| `_` | index subscript |
| `.` after a name | named subscript |
| Option+letter | Greek lowercase (Mathcad phonetic layout: a α, b β, d δ, q θ, r ρ, w ω, y ψ, …) |
| Shift+Option+letter | Greek capital where distinct from Latin (D Δ, G Γ, Q Θ, S Σ, W Ω, …) |
| Shift+Option+E | e (Euler's number) |
| Shift+Option+I | i (imaginary unit) |
| Enter | end the cell and start a new one below |
| Backspace in an empty cell | delete the cell (the last remaining cell is never deleted) |
| ↑ / ↓ (or ← / →) at the edge of a cell | move to the previous / next cell |
| Cmd+S / Shift+Cmd+S / Cmd+O | save / save as / open (Ctrl on other platforms) |

MathLive's own word shortcuts are switched off, so typing `second` or `min` stays as letters (D005).

## 9. Planned: user-defined functions (D024)

```
f(x):x^2        defines f
f(2)=           displays 4
```

- **Syntax:** a name directly followed by `(` is always function syntax, because implied multiplication never exists (D007). `name(p1, p2, …) := expression` defines; `name(arguments)` calls. Implied multiplication stays an error where no name precedes the parenthesis: `2(a+b)`, `(a+b)(a-b)`, `2a`.
- **Parameters** are local to the definition; they need not be defined earlier, and they hide any outer name with the same spelling.
- **Other names in the body** must be defined above the definition (otherwise the definition is an error), and take their values at the call, as in common programming languages: with `a:=2`, `f(x):=a*x`, `f(3)=` shows 6; after a later `a:=5`, `f(3)=` shows 15.
- **Units** pass through: `KE(m, v) := m*v^2/2`, `KE(2*kilogram, 3*meter/second)=` shows 9·joule.
- **No recursion:** a function may not refer to itself.
- **Errors:** `f=` or `f(1,2)` for a one-argument `f` → "f requires 1 argument". `a(b)` where `a` is not a function → "a is not a function. For a product, use a*(b)". The same applies to units: `meter(2)` is an error.

The Compute Engine supports definition, calls, call-time values, parameter scoping and units natively (F033). Our layer adds reference analysis that excludes parameters, the arity errors and the recursion check.

## 10. Open questions

These affect the language and are tracked in `TODO.md`:

- **Comparison of incompatible quantities** (`L ≡ 3 second`) shows nothing and gets a `comparison-undecided` diagnostic; a student-readable dimension error is Phase 2 work.
- **Menu and virtual keyboard** (decided, D023): Phase 1 limits them to supported constructs; other input gets a specific "not supported yet" error. Long-term, the language grows toward MathLive's full set of constructs. Still to do: choose the exact menu and keyboard contents.
- **Dimension checking** is still a Phase 0 heuristic (D003); it is Phase 2 work.
- **Upright multi-letter names** (D010): `kilopascal` currently renders as italic letters, like a product of variables.
- **Unit table and abbreviations:** comprehensive set, naming of common abbreviations (`psi`, `lb`, `deg`).
- **Windows/Linux keys** for Greek letters, the constants and the bold `=`.
