# Cell Language

What a student can type in a notebook cell, what each form means, how results are shown, and what errors are reported.

This document gathers the current (non-superseded) rules from `DECISIONS.md` (D001–D033) into one place. It is the contract for the Phase 1 parser and evaluator, and the source of their test cases. Each rule cites the decision it comes from; the decision records hold the reasons and evidence. When a rule changes, change the decision record and this document together.

Status (2026-11-30): all rules below are implemented in the Phase 0 sandbox (`phase0/`) unless marked **planned** or **open**.

---

## 1. Notebook and cells

- A notebook is an ordered list of cells, evaluated top to bottom on every change (D001).
- A cell's **source** is the LaTeX produced by the MathLive field. Only the source is saved; values, semantic forms and diagnostics are recomputed (D001, D017).
- A cell is **math** (everything in this document), **Markdown** or **raw text**, chosen with the toolbar menu "Cell" (D030). Markdown and raw cells are text: they are never evaluated, define nothing and do not start a section. Markdown shows `$…$` and `$$…$$` as drawn formulas (Jupyter's pairing; `\$` is a literal dollar) and may embed images; raw text is shown exactly as typed, monospace.
- A notebook is divided into **sections** by section-break cells (D029). Each section starts from scratch: a cell sees only built-in names and names defined earlier **in its own section**.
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
| Section break | toolbar "New section" or Ctrl+Shift+Enter, then a title | a full-width bar: ⟲ title | Starts a new section; the title is plain text and never evaluated | D029 |

Rules:

- `:` is the definition operator and renders as `:=`. Typing `:=` is also accepted (D004).
- Plain `=` is **never** an equation. With nothing after it, it displays the value. With a quantity after it, it displays the value in units of that quantity (D015).
- Equations and equality tests use the bold `=` (Ctrl+=), stored as `\mathrel{\bm{=}}` (D015).
- A cell may contain at most one plain `=`, and may not combine `:=` with `=` (D015).
- **Comments** (D037): `#` starts a comment that runs to the end of the cell, as in Python: `x:2# initial value`. It is typed in text mode (spaces and plain letters), stored in the source after `\#` (`x\coloneq2\#\text{ initial value}`), never evaluated, and shown as plain text to the right of the math (below it on a narrow screen). A cell may hold only a comment.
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
| Named | `x.abs`, `\rho.0`, `X.12`, `T.2b` (shown as x with upright subscript "abs" when the cell is not being edited) | A label: any run of letters and digits, part of the name. `x.abs` and `x` are different names (D035). |
| Index | `x_j`, `x_{j+1}`, `x_2`; `M_{i,j}` | An element of the vector `x` or the matrix `M` (D038). The subscript is evaluated now and must be a whole number, counted from the notebook's index origin (1, or 0). `x_2` is never a name of its own: `\rho.0` (a name) and `\rho_0` (element 0 of ρ) are different. |

Named subscripts work on Greek letters too: `\rho.air`. An index subscript may only use names defined in earlier cells.

### Reserved and built-in names

- **Built-in units** (section 5) cannot be redefined: `meter := 3` is an error (D011).
- **Function names** (`sin`, `cos`, `tan`, `sec`, `csc`, `cot`, `ln`, `log`, `exp`, `arcsin`, `arccos`, `arctan`, `sinh`, `cosh`, `tanh`, `min`, `max`, `det`) are functions, not names (D005). Typed as letters (`exp(3)`) or as a command (`\exp(3)`), a function is shown upright in the result view. `log` is the base-10 logarithm and is shown as log₁₀, so that it is not taken for `ln`. `min` and `max` take quantities of one dimension: `max(2*m, 30*cm)` is 2 m.
- **Engine words are ordinary names.** Inside the engine every student name carries a marker (D028), so words the engine uses itself, such as `lb`, `deg`, `mod`, `Pi`, `Power`, `N` and `D`, can be defined as variables or functions like any other name. (Before D028, the engine words listed in F024 could not be defined.)

## 4. Numbers, operators and functions

- Decimal numbers: `3`, `1.5`, `0.01`. Powers of ten are written as products: `6.674*10^-11`.
- Multiplication is always explicit: `*` is typed and renders as `·` (D004).
- **No implied multiplication.** `2a`, `a b`, `2(a+b)`, `(a+b)(a-b)`, `a(b)` and `2\pi` are errors (D007).
- `/` creates a fraction; press → to leave the denominator (MathLive behavior; accepted by the owner as Mathcad-like, F030).
- `^` creates a power; press → to leave the exponent.
- `+`, `-`, parentheses, `sqrt` (typed as a word) for the square root.
- Built-in functions are applied with parentheses or a following argument: `sin(x)`, `\sin x`. This is the only form of application until user-defined functions exist (section 9).

## 5. Units (D004, D006, D011, D031)

- Units are ordinary named quantities. Applying a unit is multiplication: `10*kPa`, `9.81*m/s^2`, `10*kilopascal`.
- **Core units** use full names and can never be redefined: every SI unit with every SI prefix (`meter`, `kilonewton`, `microsecond`), the non-SI units accepted for use with the SI (`minute`, `hour`, `liter`, `tonne`, `degree`, `electronvolt`, …) and common customary units (`inch`, `mile`, `pound`, `poundforce`, `atmosphere`, `torr`, `calorie`, `knot`, `gallon`, …). Angles are plain numbers: `degree` is π/180.
- **The unit table** gives symbols: `m`, `kg`, `s`, `N`, `Pa`, `J`, `W`, `km`, `cm`, `mm`, `kPa`, `MPa`, `kJ`, `kW`, `in`, `ft`, `mi`, `lb`, `lbf`, `psi`, `atm`, … (about 100; micro is `u`: `um`, `us`). Each notebook can edit, delete and add symbols in Settings › Units…, with Markdown comments. Table units are available in every section.
- A section may use a table symbol as its own variable or function (`m:3`); from that cell down, in that section only, it is no longer a unit. If a cell above in the section used it as a unit, the redefinition gives a warning (D032); if a function above uses it, it is an error (D027).
- Students may still define units as ordinary definitions (`cm := 0.01*meter`); they work, but are not drawn upright.
- All values are stored in SI. Temperatures are kelvin only; Celsius and Fahrenheit are not supported (D006).

## 6. How results are displayed

- `x=` shows the value in SI, using the unit table's symbols (`1177·Pa`, `9.81·m/s²`) or the full name where the section has none (D006, D012, D031). The unit is chosen from the dimension: N, J, W, Pa, C, V, Ω, F, Wb, T or H when it matches exactly one of them, otherwise SI base units (`1.161·kg/m³`, `86100·m²/s²`, `2·1/s`); never Gy, Sv, Bq or Hz. Write a unit after `=` for any other (D036, D015).
- Every valid math cell (definitions and expressions too) shows a read-only view while it is not edited: named subscripts as upright labels (`m.air` as m with subscript air), unit names upright (roman), and for `=` cells the result (D021, D009, D031). A function's parameters are never drawn as units. While edited, the field shows the source as typed; a cell with an error always shows its source.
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
| A function argument or exponent with units | `exp(m0)` with m0 = 2 kg; `2^{m0}` | the argument of exp must be dimensionless; here it is in kg (an exponent must be …) | error |
| min or max of different units | `max(x, 3*s)` with x = 2 m | the arguments of max must have the same units; here they are in m and s | error |
| More than one plain `=` | `x=y=` | more than one "=": use the bold = (Ctrl+=) for comparisons | error |
| `:=` and `=` together | `x:3=` | ":=" and "=" cannot be combined in one cell | error |
| Index uses an undefined name | `x_j` | subscript uses undefined variable j | error |
| Index is not an integer | `x_j`, j = 1.5 | subscript "j" is not an integer | error |
| Not a function | `a(b)`, `meter(2)` | a is not a function. For a product, use a*(…) | error |
| Wrong number of arguments | `f=`, `f(1,2)` for a one-argument f | f requires 1 argument | error |
| Function refers to itself | `r(n):n*r(n-1)` | r cannot refer to itself (recursive functions are not supported) | error |
| Bad parameters | `h(x,x):x`, `h(2):3`, `h(meter):1` | the parameters of h must be different names, none of them a unit or a function | error |
| Second definition of a function (D026) | `f(x):x^2`, then `f(t):t^3` or `f:3` | f is already defined as a function above. Edit that definition instead. | error |
| Variable reused as a function (D026) | `y:2`, then `y(t):2*t` | y is already defined as a variable above, so it cannot also be a function | error |
| Redefining a variable a function uses (D027) | `a:2`, `g(x):a*x`, then `a:5` | a is used by the function g above and cannot be redefined. Pass it as a parameter, g(x, a), or edit the definition of a above. | error |
| Subscript uses a function parameter | `g(n):x_{n}` | subscript "n" uses a parameter of the function, which is not allowed | error |
| Subscript calls a function | `x_{f(1)}` | subscript "f(1)" calls a function, which is not supported | error |
| Unsupported construct | a pasted matrix | matrices are not supported yet (also integrals, sums, products, limits) | error |
| Left side of `:=` not a name | `x+1:3` | the left side of := must be a name | error |
| Unparseable input | | cannot parse this expression | error |
| Undefined name | `y:z+1` | undefined-symbol z; y is not defined (not-bound) | diagnostic |
| Function does not use a parameter (D034) | `weight(m):mg` (`mg` is milligram, not m*g) | weight does not use its parameter m | diagnostic |
| Redefinition after use (D032) | `x:1`, `y:x+1`, `x:2` | x was used above in this section; cells above keep its earlier value (for a table unit: m is used as a unit above in this section; from here on m is a variable) | diagnostic |
| Unit table entry not a definition (D031) | `x=` in the Units dialog | each entry in the unit table must define a unit, like psi:poundforce/inch^2 | error |
| Unit table symbol defined twice (D031) | `q:meter`, then `q:second` in the Units dialog | q is already defined in the unit table | error |
| Undefined name below a section break (D029) | `a:3`, a break, then `a=` | a is not defined in this section (also when an earlier section defined it; a call `f(2)` still reports "f is not a function…") | diagnostic |
| Result is not a finite number | `meter+second=`, `\frac{0}{0}=`, `\frac{1}{0}\cdot meter=` | not-a-number (a real dimension check is Phase 2) | diagnostic |
| Name whose latest definition failed | `y:=1`, then `y:=z+1` with z undefined, then `y=`; also a call to a function whose definition failed | y is not defined: its latest definition has an error (below a break: y is not defined in this section: its latest definition has an error) | diagnostic |
| Comparison cannot be decided | `L` bold= `3*second` | comparison-undecided | diagnostic |

Message wording is Phase 0 text and needs rewriting for students. Errors and diagnostics are shown on the cell itself, under the field (Phase 1b).

## 7a. Vectors and matrices (D038)

- A vector is a column; enter it with Ctrl+M (two entries; Alt+Enter adds a row, Alt+Tab a column) or the cell menu's Insert Matrix. Elements are numbers, or quantities that all have the same units; one unit may multiply the whole: type `x:`, Ctrl+M, `3`, ↓, `4`, →, `*m` for x := (3, 4)·m. A plain 0 fits any unit.
- `x_2` is an element (see Subscripts); `x_2:5*m` replaces one element of an existing vector, with the same units.
- Settings › "Indices start at 1" switches this notebook between numbering from 1 (the default) and from 0.

| Typed | Meaning |
|---|---|
| `x+y`, `x-y`, `-x`, `2*x`, `x/2`, `3*N*x` | element-wise sums; scaling by a number or quantity |
| `x*y` (two vectors) | dot product, a number or quantity |
| `A*B`, `A*x`, `x^T*A` | matrix product |
| `x\times y` (two 3-vectors) | cross product |
| `\|x\|` | length of a vector; determinant of a square matrix |
| `det(M)` | determinant |
| `x^T` | transpose (in an expression with a vector or matrix; elsewhere `^T` is a power of T) |
| `M^{-1}` | inverse; `M^{-1}*b` solves M·x = b |

- `linspace(a, b, n)` is n evenly spaced values from a to b, both included (`linspace(a, b)`: 50); the ends may have units: `t:linspace(0*s, 10*s, 21)` (D039).
- Functions apply element by element: `sin(x)`, `exp(x)`, `sqrt(x)` and your own `f(x)` give vectors; `f(t, v0)` with t a vector uses v0 for every element. A value that is not a real number (ln 0, √−1, 1/0) becomes NaN with a warning naming the first one. To square every element, define `g(t):=t^2` and use `g(x)`: `x^2` of a vector is not supported.

Not yet: functions defined with whole vectors in their body, element-wise operators (`x^2`), slicing, vectors in modules, elements with different units.

## 7b. Plots (D039)

- `plot(x, y)` as a whole cell draws y against x below the cell; `plot(x, y1, y2, …)` draws several curves, with a legend. Every argument is a vector expression of the same length, such as `t`, `f(t)` or `2*v`; the curves share one unit.
- Keywords after the curves: `xlabel`, `ylabel`, `title`, each with text typed between `"` and `"`, which stay visible in the cell: `plot(t/minute, v, xlabel="Time (min)")`. A label you give is shown exactly as typed; without one, the label is what you typed for that axis plus its unit, `t (s)`.
- A point that is NaN is skipped and breaks the line. While you edit a plot cell, the last chart stays (dimmed if the cell has an error).

| Situation | Example | Reported | Kind |
|---|---|---|---|
| plot inside other math | `y:plot(x, y)` | plot(…) must be the whole cell | error |
| too few curves | `plot(x)` | plot needs x and at least one y: plot(x, y) | error |
| unknown keyword | `plot(x, y, colour="red")` | plot has no keyword colour; use xlabel, ylabel or title | error |
| a number, not a vector | `plot(t, v0)` | the arguments of plot must be vectors; v0 is a number | error |
| different lengths | `plot(t, linspace(0,1,4))` | t has 3 values but linspace(0,1,4) has 4 | error |
| curves in different units | `plot(t, t, t/s)` | the curves of a plot must have the same units; here they are in s and no unit | error |
| text elsewhere | `x:"abc"` | text is only allowed as a plot label | error |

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
| Space | mark the group left of the caret, a larger one at each press: the operand, its product, the terms (never past `:=`, `=` or a comma), then the enclosing group; `/` or `^` takes the marked group, Backspace deletes it, any other key types after it; a press past the widest group puts the caret back (D045) |
| `_` | index subscript (an element of a vector or matrix; `M_` then `i,j` for a matrix) |
| Ctrl+M | a two-element column vector (D038) |
| Ctrl+8 | × (cross product, as in Mathcad; D038) |
| `"` … `"` | a plot label: the quote marks stay visible, and the text between them is the label (D039) |
| Alt+Enter / Alt+Tab inside a matrix | add a row / a column (MathLive) |
| `.` after a name | named subscript (letters and digits) |
| `#` | starts the cell's comment at the end of the cell, or moves into the comment it already has; the rest is plain text (D037) |
| `\` then letters | a command such as `\rho`; it ends at the first key that is not a letter (`\rho(` is ρ then "("), or at space or Enter (D035) |
| Option+letter | Greek lowercase (Mathcad phonetic layout: a α, b β, d δ, q θ, r ρ, w ω, y ψ, …) |
| Shift+Option+letter | Greek capital where distinct from Latin (D Δ, G Γ, Q Θ, S Σ, W Ω, …) |
| Shift+Option+E | e (Euler's number) |
| Shift+Option+I | i (imaginary unit) |
| Enter | end the cell and start a new one below |
| Backspace in an empty cell | delete the cell (the last remaining cell is never deleted) |
| ↑ / ↓ (or ← / →) at the edge of a cell | move to the previous / next cell |
| Cmd+S / Shift+Cmd+S / Cmd+O | save / save as / open (Ctrl on other platforms) |
| Ctrl+Shift+Enter | add a section break below the current cell, cursor in its title (Control on every platform; D029) |
| Enter in a section title | start a math cell below the break |
| Backspace in an empty section title | remove the break (the two sections merge) |
| ↑ / ↓ in a title, ← / → at its edges | move to the previous / next cell |
| Enter in a raw or Markdown cell | a new line in the cell (D030) |
| Shift+Enter in a raw or Markdown cell | start a math cell below |
| Backspace in an empty raw or Markdown cell | delete the cell |
| Tab / Shift+Tab in a raw or Markdown cell | move to the next / previous cell |
| ↑ on the first line, ↓ on the last, ← at the start, → at the end of a raw or Markdown cell | move to the previous / next cell |
| Paste or drop an image into a Markdown cell | embed it (also the toolbar's "Insert image…") |

MathLive's own word shortcuts are switched off, so typing `second` or `min` stays as letters (D005).

## 9. User-defined functions (D024, D026, D027)

```
f(x):x^2        defines f
f(2)=           displays 4
```

- **Syntax:** a name directly followed by `(` is always function syntax, because implied multiplication never exists (D007). `name(p1, p2, …) := expression` defines; `name(arguments)` calls. Implied multiplication stays an error where no name precedes the parenthesis: `2(a+b)`, `(a+b)(a-b)`, `2a`.
- **Parameters** are local to the definition; they need not be defined earlier, and they hide any outer name with the same spelling (`x:100`, `h(x):x+1`, `h(2)=` shows 3). They must be different plain names, none of them a unit or a function.
- **Other names in the body** ("outside variables") must be defined above the definition. If one is not, the definition cell shows "a is not defined" and the function is not defined; calls to it then report "f is not defined: its latest definition has an error". A function uses the latest value above it: `a:2`, `a:3`, `g(x):a*x`, `g(3)=` shows 9.
- **An outside variable cannot be redefined below the function (D027).** `a:2`, `g(x):a*x`, then `a:5` is an error on the `a:5` cell: "a is used by the function g above and cannot be redefined. Pass it as a parameter, g(x, a), or edit the definition of a above." So the value at any call equals the value at the definition (D024's call-time rule can no longer make a difference).
- **Sections (D029):** these rules apply within a section. Below a section break a function or variable from an earlier section is unknown, so the section may define `f` or `a` again.
- **A function is defined once (D026).** To change it, edit its definition. A second definition below is an error, even if the first one failed. A name cannot be both a function and a variable, in either order (`f(x):x^2` then `f:3`; `y:2` then `y(t):2*t`).
- **Units** pass through: `KE(m, v) := m*v^2/2`, `KE(2*kilogram, 3*meter/second)=` shows 9·joule.
- **Every parameter should be used (D034).** A function whose body does not use a parameter still works, but gets a warning: `weight(m):mg` reads `mg` as one name (milligram), so it shows "weight does not use its parameter m"; `weight(m):m*g` was meant.
- **No recursion:** a function may not refer to itself. Recursion through other functions is impossible, because a body can only call functions defined above it and those can never be redefined (D026).
- **Errors:** `f=` or `f(1,2)` for a one-argument `f` → "f requires 1 argument". `a(b)` where `a` is not a function → "a is not a function. For a product, use a*(…)". The same applies to units: `meter(2)` is an error. A call above the function's definition is "not a function".

The Compute Engine binds and calls the functions (F033). Our layer checks calls at the token level before parsing, and binds a function as soon as it is defined: the engine reads `f\left(3\right)` as a call only when it already knows `f` (F035).

## 10. Modules (D033)

- A notebook may use **modules** (Use module… on the toolbar, or Settings › Modules…): shared constants, functions and units, made from any notebook with **Save as module…**. Their names appear directly (`g`, `weight(m)`) in every section, as if defined at its top; every section starts from the unmodified modules.
- **Precedence**, lowest to highest: core units, default units, each module's units and definitions in list order (a later module wins), the notebook's own unit changes, the notebook's own cells. A module constant named like a default unit (`g`) wins over it; the full name (`gram`) stays.
- A section may **override** any module name, as a variable or a function with any number of parameters (`g:1.62*m/s^2`, `weight:3`). D032 warns when the name was used above in the section. D027 still applies to the notebook's own functions: a module name or table unit that a function above uses or calls cannot be redefined below it, as a variable or a function (`h(x):weight(x)` then `weight(x):x` is an error). D026 ("a function is defined once") counts only the notebook's own definitions.
- **Module functions keep their module's values:** `weight(2*kg)=` uses the module's `g` even after a section's `g:1.62*m/s^2` (and the module's `kg` after a section's `kg:7`).
- Module constants are italic, module units upright, like other names and units (D031).
- Problems with modules (two modules defining a name, a missing required module, a module cell that fails) are shown in the Modules dialog, not on cells. A cell using a name no module provides gets the usual "is not defined".

## 11. Open questions

These affect the language and are tracked in `TODO.md`:

- **Comparison of incompatible quantities** (`L ≡ 3 second`) shows nothing and gets a `comparison-undecided` diagnostic; a student-readable dimension error is Phase 2 work.
- **Menu and virtual keyboard** (decided, D023): Phase 1 limits them to supported constructs; other input gets a specific "not supported yet" error. Long-term, the language grows toward MathLive's full set of constructs. Still to do: choose the exact menu and keyboard contents.
- **Dimension checking** is still a Phase 0 heuristic (D003); it is Phase 2 work.
- **Upright multi-letter names** (D010): `kilopascal` currently renders as italic letters, like a product of variables.
- **Unit table and abbreviations:** comprehensive set, naming of common abbreviations (`psi`, `lb`, `deg`).
- **Windows/Linux keys** for Greek letters, the constants and the bold `=`.
