# x–y plots — design

Status: owner's decisions from the conversation of 2026-12-03; Claude's calls are marked. To be recorded as D039 when implemented.

## Intent

Homework produces data series and functions that students need to see: a trajectory, a decay curve, measured data against a model. A plot should be one line in the notebook, stay in step with the cells above it like any result, and work equally for measured (discrete) data and for functions (owner). The goal is the common needs of homework, not a plotting package.

## Goals

- `linspace(a, b, n)` makes a vector of evenly spaced values, numpy's meaning (owner: named `linspace`, not Python's `range`, so that the excluded stop value cannot confuse).
- Functions apply element by element to vectors: `sin(x)`, `f(x)`, `y := f(x)`. This is what lets a function be plotted over a vector, and is useful on its own.
- `plot(x, y1, y2, …)` in a math cell draws one curve per y against x, below the cell (owner: a command in a math cell, not a new cell type; several curves as further arguments).
- Keyword arguments `xlabel`, `ylabel`, `title` set the labels as text (owner). A label that is given is shown exactly as typed; the student writes any unit into it (owner: flexibility wins, e.g. `plot(t/minute, v, xlabel="Time (min)")`).

## Non-goals (deferred)

- A step-based range (`arange(0, 10, 0.5)`, stop excluded, numpy's meaning). Add if students ask.
- `xunit=minute` / `yunit=…` keywords that divide by a unit and write it into the default label, as `x=cm` does for a result.
- Renaming curves in the legend (a keyword taking a list of texts); dots-only or marker styles for data; log axes; axis limits; two vertical axes; a plot cell type with boxes beside the axes (Mathcad style).
- Element-by-element operators: `x^2` or `x·x` over a vector keeps its D038 meaning (unsupported, or the dot product). The way to square every element is a function: `g(t) := t^2`, then `g(x)`.
- Plots of functions of two variables, parametric plots beyond what two vectors already give, animation, export of a plot as an image file.

## Anti-goals

- A plot whose *default* labels drop, invent or misstate units: a default label carries the unit of the data it labels, or none if the data are pure numbers. A label the student types is theirs (owner: flexibility wins), so it is shown as typed with no check against the data and no warning; `plot(t, v, xlabel="Time (min)")` with t in seconds is the student's mistake to see, as a mislabelled hand-drawn graph would be. The way to plot in minutes is to plot `t/minute`.
- A plot that is stored and goes stale: a plot is drawn from the cells each time, like any result; the file keeps only the `plot(…)` source.
- Breaking D038's meanings of `·`, `×`, `^` on vectors.

## Approaches considered

1. **A `plot(…)` command in a math cell** (chosen by the owner, Claude's recommendation). Plain text like every cell: saves, copies, and is checked like one; `plot(x, f(x))` works directly because functions apply element by element; more curves are more arguments.
2. A Plot cell type (Cell menu) with boxes for the x and y expressions beside the axes, as in Mathcad. Looks more like a graph while editing, but needs its own editor and file form, and more curves mean more boxes. Could later be another way to enter approach 1.
3. A function and an interval (`plot f from 0 to 10`): cannot plot discrete data (owner's objection), so dropped as the base; approach 1 covers it with `plot(x, f(x))`.

Drawing: **plain SVG** (Claude's call, owner delegated): no new dependency to pin, prints cleanly, follows the light/dark theme.

## Design

### `linspace`

- `linspace(a, b, n)`: n evenly spaced values from a to b, both included, as a column vector (n×1). `linspace(a, b)`: n = 50 (numpy's default). Values: `a + k·(b − a)/(n − 1)` for k = 0…n−1, with the last set exactly to b.
- a and b are numbers or quantities of the same dimension; the result has that dimension (`linspace(0*s, 10*s, 21)` is a time vector). Different dimensions: `the ends of linspace must have the same units; here they are in s and m`.
- n must be a whole number from 2 to 10 000 (Claude's call; the cap bounds evaluation time, see Performance): otherwise `the number of points in linspace must be a whole number from 2 to 10000`. a = b and a > b are allowed (constant or descending values).
- `linspace` is a reserved built-in name (D005): it cannot be defined, and `linspace` typed as letters is the function (it joins `FUNCTIONS`), shown upright in the result view like other built-ins.
- A cell using `linspace` is an array cell (D038): `x := linspace(0, 10, 21)` defines a vector; `linspace(0, 1, 3)=` displays it.

### Functions of vectors (element by element)

Changes D038's "functions of vectors and matrices are not supported yet" for calls; function *definitions* whose body uses a whole array stay unsupported.

- A call of a built-in function that takes one number (sin, cos, tan, sec, csc, cot, arcsin, arccos, arctan, sinh, cosh, tanh, exp, ln, log, √) or of a user function, where one or more arguments is a vector or matrix, is evaluated once per element: the result has the shape of the array arguments, and element k is the call with element k of each array argument. Scalar arguments are used unchanged for every element (Claude's call: `f(t, v0)` with t a vector and v0 a number works).
- All array arguments must have the same shape: `the vectors given to f must have the same length (21 and 20)`.
- The elements of the result must all have the same dimension (one unit per array, D038); a function whose result's units depend on the argument's value is an error: `f(x) gives elements with different units (m and s)`.
- An element whose call is not a real number (`ln(0)`, `1/0`, `sqrt(-1)`) becomes NaN, as in numpy and matplotlib (owner). The cell is not an error; it gets a diagnostic naming the first such element and how many there are: `ln(x) is not a real number for x_1 = 0 (1 element is NaN)` (index in the notebook's origin). A vector holding NaN can be defined, displayed (the element shows as NaN) and plotted; arithmetic on it gives NaN in the same places. The dimension of the result comes from its real elements; if no element is real, the cell is an error: `ln(x) is not a real number for any element of x`. The dimensionless-argument rule applies as for scalars and is an error, not NaN: `the argument of sin must be dimensionless; here it is in m`.
- *Claude's call:* the same diagnostic is given when a D038 array operation produces NaN (such as `x/0`), which settles the deferred minor in which `x/0` showed NaN with no message.
- min, max and det are not element-wise (min and max of a vector: deferred; det keeps its D038 meaning). `|x|` keeps its D038 meaning (length).
- Element-wise calls nest and combine with D038 operations: `2*sin(x) + 1*m` is fine if the units agree; `sin(x)·sin(x)` is a dot product.
- Display, definitions and comparisons of the results are as for any D038 array.

### `plot`

**Form.** A math cell whose whole content is `plot(` arguments `)`, optionally followed by a `#` comment (D037). The arguments are separated by top-level commas: first the x expression, then one or more y expressions, then any keyword arguments `name = "text"`.

- `plot` is a reserved built-in name. Using it anywhere else (`y := plot(x, y)`, `plot(x, y) =`, `2*plot(…)`) is an error: `plot(…) must be the whole cell`.
- Inside a plot cell, `=` after a keyword name sets that keyword; it is not a display. The cell's usual "more than one =" and `:=` rules do not apply inside `plot(…)`.
- Keywords: `xlabel`, `ylabel`, `title`. The value must be text. Errors: an unknown keyword (`plot has no keyword colour; use xlabel, ylabel or title`), a keyword given twice, a keyword before the last curve (`keywords come after the curves`), a value that is not text (`xlabel needs text in quotes, like xlabel="Time (s)"`).
- **Text.** Typing `"` in a math cell switches MathLive to text mode and a second `"` switches back (MathLive's own keys on English layouts); the stored form is `\text{…}`. This is the first place text has a meaning in the cell language. `\text{…}` anywhere other than a plot keyword value is an error: `text is only allowed as a plot label`. If the `"` key does not switch to text mode on the owner's Mac layout, the builder binds it (a probe settles this; record as a finding).
- Errors on the curves: fewer than two expressions (`plot needs x and at least one y: plot(x, y)`); an argument that is not a vector (`the arguments of plot must be vectors; v0 is a number`, a matrix with more than one row and column likewise); different lengths (`x has 21 values but f(x) has 20`); fewer than 2 points; y curves of different dimensions (`the curves of a plot must have the same units; here they are in m and s`, owner agreed: no second axis). A row vector (1×n) is accepted like a column (Claude's call).
- Everything else about an argument (undefined names, units in sin, an index out of range) is reported exactly as in any cell.

**Result.** The cell's result view shows the plot command (upright functions and units as usual, `\text{…}` as text) and, below it, the chart. *Claude's call:* the chart stays visible while the cell is being edited. While the cell has focus and its text is in an error state (as it is for most keystrokes mid-edit: `plot(x, f(`, an unclosed quote), the last successful chart stays, dimmed, with the error message below it as for any cell; when the cell is left with an error, the chart is removed. A chart that has never succeeded is simply absent.

`CellResult` gains `plot?: PlotData`, plain data for the view to draw:

```ts
interface PlotData {
  x: number[];               // SI magnitudes
  ys: number[][];            // one array per curve, same length as x
  xLabel: Label;             // default or keyword
  yLabel: Label;
  title?: string;            // text, as typed
  curves: string[];          // LaTeX of each y argument as typed, for the legend
}
type Label = { text: string } | { latex: string; unit?: string }; // keyword text, or the typed expression and the unit text
```

**Labels.**
- Default x label: the first argument as typed, then the unit of its data in parentheses if it has one, e.g. `t (s)`. Default y label with one curve: the curve as typed plus its unit, `f(x) (m/s)`; with several curves: the unit alone, `(m/s)`, or none if they are pure numbers. Units are chosen and written as in results (D036 named units, `kg/m^3` style via the existing `dimText`, table symbols).
- A keyword label replaces the default and is shown exactly as typed, with no unit added (owner).
- Legend: shown only with two or more curves; each entry is the curve as typed (`y1`, `f(x)`), drawn as math.
- Typed expressions in labels and the legend are drawn as math with MathLive's static renderer (HTML positioned beside the SVG, or in `foreignObject`; builder's choice). Keyword texts are plain text.

**Drawing** (Claude's calls; the builder follows the `dataviz` skill for marks, colours and type):
- Width: the cell's width; height about 0.6 × width, within sensible minimum and maximum sizes.
- Axes scaled to the data with a small margin; "nice" tick values (1, 2, 5 × 10ⁿ steps, about 5–8 ticks per axis); tick labels in the D020 number format. A range of zero (all values equal) gets a symmetric range around the value. The origin is not forced into view.
- Data are plotted as SI magnitudes; because D036 always chooses a coherent SI unit, the numbers on the axes are in the unit shown in the default label.
- Curves are polylines joining the points in order (no sorting, so a parametric x works). A point whose x or y is NaN is not plotted and breaks the line there, as in matplotlib (owner); a curve with no plottable point is an error: `f(x) has no values that can be plotted`. The axis ranges use only plottable points. Up to 6 curves get distinct colours from a palette defined as CSS tokens for both themes, with distinct dash patterns as well so curves are distinguishable in print and without colour; more than 6 reuse them.
- Light and dark theme via the app's existing CSS tokens; the chart prints with the notebook.

### Evaluation

- The plot cell is parsed into its curve expressions and keywords before the usual relation checks; each curve expression is evaluated like the side of an array cell (D038 evaluator, with element-wise calls), so a scalar or array result is known for each.
- A plot cell defines nothing, uses the names its arguments use (D027, D032 and undefined-name diagnostics as for any cell), and is evaluated in order like any cell.
- Modules: a notebook with a plot cell can be saved as a module only if its other cells allow it; the plot cell itself contributes nothing and is not an error (Claude's call). `linspace` and element-wise calls in a module's definitions are refused like vectors are today.

### Performance

Measured (Compute Engine 0.148, this machine): about 0.09 ms per call of a user function with units, 0.01 ms per built-in call; a 1000-point curve of a user function costs about 90 ms. The notebook re-evaluates on edits, so the n ≤ 10 000 cap bounds a curve at about one second. Requirement: a plot of three 1000-point curves of user functions updates within half a second of an edit. If the engine path is too slow, built-in functions of plain numbers may be computed with `Math` directly, keeping the units logic.

Typing must stay responsive in a notebook that contains a heavy plot (today every keystroke re-evaluates the whole notebook synchronously, so a 300 ms plot would lag every key). *Claude's call:* evaluation stays a full replay (D001 unchanged), but it is scheduled: if the previous evaluation took under 50 ms, the next runs at once, as today; otherwise it runs 150 ms after the last keystroke, so keys are never blocked by a slow notebook. A notebook with no slow cells behaves exactly as now, so existing end-to-end tests are unaffected; a test covers a slow notebook. Recorded in D039.

## Left to the builder

Module layout (a `plot` parser in the language layer, a renderer in the UI layer); the nice-ticks algorithm; how MathLive renders math in labels; chart sizes in pixels; test names. Record the `"` text-mode probe and any engine behaviour relied on as findings, and the design as D039 (superseding D038's sentence on functions of vectors), with CELL_LANGUAGE updated.
