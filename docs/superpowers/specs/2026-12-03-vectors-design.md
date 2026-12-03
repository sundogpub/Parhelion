# Vectors and matrices — design

Status: owner's decisions from the conversation of 2026-12-03; Claude's calls are marked. The owner asked for implementation to proceed overnight after a reviewed plan, with the branch left unmerged for a morning trial.

## Intent

Homework exercises use vectors and small matrices: positions, velocities, forces and fields as vectors with one unit; small linear systems; data series that later become plots. The goal is the common needs of homework, not a general array language (owner).

## Goals

- Enter column vectors and matrices with MathLive's matrix template; define them, display them, use their elements.
- Units: one unit for the whole object; elements are numbers, or quantities that all have the same dimension (owner, settled).
- `_` is always an index into a vector or matrix, never part of a name (owner). Assigning `x_2:5` is an error unless a vector `x` with an element 2 exists.
- Index origin is a per-notebook setting, 1 by default; 0 is available (owner).
- Operations: add, subtract, negate; multiply or divide by a number or a scalar quantity; dot product (`·`), cross product (`×`); length `|x|`; transpose `x^T`; matrix × matrix and matrix × vector; determinant `det(M)` and `|M|`; inverse `M^{-1}`, so `M^{-1}·b` solves a linear system.

## Non-goals (deferred)

Slicing (`M_{:,2}`, `x_{1..3}`); ranges (`0..10`, needed for plots, next); functions applied element by element or taking vector parameters; vectors and matrices in modules; elements with different dimensions; matrices of matrices; complex elements; powers of matrices other than −1.

## Anti-goals

- A vector result that silently loses or invents units.
- A `·` between matrices whose meaning depends on operand order being changed by simplification (the engine's canonical form sorts products, so it must not be used for arrays).

## Constraints (from probes, Compute Engine 0.148)

- The engine computes plain-number vectors and matrices correctly, but fails with units in every form (a vector times a unit or a quantity with a vector magnitude gives `NaN`; dot products, norms and determinants of quantity lists stay unevaluated). The app must evaluate arrays itself.
- The engine's raw parse keeps operand order and gives: `Matrix` for `pmatrix`/`bmatrix`/`matrix`; `Multiply` for both `\cdot` and `\times`; `Star` for `\star`; `Abs`, `Norm`, `Transpose` (for `^{T}` and `^{\top}`), `Power(M, Negate(1))`, `Determinant`, `Delimiter`, `Divide`, `Negate`, `Subtract`, `Sqrt`.
- MathLive adds a matrix row with Alt+Enter (also Ctrl/Cmd+Enter) and a column with Alt+Tab, but has no key to insert a matrix.

## Approaches considered

1. **The app evaluates array expressions itself** (chosen, Claude's recommendation; the owner approved the unit rule that makes it simple). Numbers are kept in SI; because every engine unit is coherent SI, the magnitudes of any dimensionally consistent expression are exact without unit conversion, and the app tracks the dimension (the engine's 8-exponent `UnitDimension`) alongside. Scalar sub-expressions without arrays are still evaluated by the engine.
2. Bind vectors in the engine as plain-number matrices and compute units in a second pass over the same expression: two evaluations that must agree, and the engine's canonical form reorders matrix products. Dropped.
3. Lists of quantities in the engine: dot products, norms and determinants do not evaluate. Dropped.

## Design

### Values

An array value is `{ rows, cols, data: number[] (row-major, SI magnitudes), dim: number[8] }`. A vector is a column (n×1); a 1×n matrix is a row vector. A scalar in the array evaluator is `{ mag: number, dim }`. A 1×1 result (as from `x^T·y`) is a scalar.

### Names and indices (changes D009 and D035)

- `x_j`, `x_{j+1}`, `x_2`: an index, evaluated when the cell is parsed (as today: an integer; undefined names, calls and function parameters in it are errors). Matrices take two: `M_{i,j}`.
- Internal symbol of an element: the base name plus `__i<n>` (vector) or `__i<r>_<c>` (matrix), e.g. `u_x__i2`, `rho____i0`, `u_M__i1_2`. Messages spell them `x_2`, `M_{1,2}`.
- Labels are unchanged (`x.abs`, `\rho.0`, `X.12`) but are now always different names from indexed elements: `\rho.0` is a name, `\rho_0` is element 0 of the vector ρ. D035's "an all-digit label is the same name as the numbered subscript" is withdrawn. (Both still draw as ρ₀; digits are upright either way.)
- `x_{\mathrm{abs}}` stays a label (MathLive's form of `x.abs`).

### Using an element

Before a cell is evaluated, each element it uses is checked and bound in the engine as a scalar: the base must be a vector or matrix defined above; the number of indices must match (one for a vector, two for a matrix); each must be in range for the notebook's origin. Messages (Claude's wording):
- `x is not a vector or matrix; for a name with a subscript, use x.2`
- `x has 3 elements, numbered from 1; x_5 does not exist` (origin 0: "numbered from 0")
- `M is a matrix: give a row and a column, M_{i,j}` / `x is a vector: give one index, x_i`
- `M has 2 rows and 3 columns, numbered from 1; M_{3,1} does not exist`

An element use counts as a use of the base name for D027 (functions) and D032 (redefinition warnings).

### Assigning an element

`x_2:5` replaces element 2 of an existing vector. It is a redefinition of `x` (D032 warnings and D027 apply to `x`). The value must have the vector's dimension: `the elements of x are in m; 5 s has different units`. A base that is not a vector gives the first message above ("x is not a vector or matrix; …").

### Array expressions

A cell is evaluated by the app's array evaluator when it uses an array name or contains a matrix literal; otherwise exactly as today. The evaluator works on the raw parse with `\times` rewritten to `\star`, so `×` is the cross product and products keep their order.

| Form | Meaning | Result dimension |
|---|---|---|
| matrix literal | elements evaluated by the engine; all the same dimension (a plain 0 fits any) | that dimension |
| `a + b`, `a - b`, `-a` | element-wise; same shape and dimension | same |
| `s·a`, `a·s`, `a/s` | scale by a scalar (number or quantity) | sum / difference |
| `x·y` (two vectors of equal length) | dot product, a scalar | sum |
| `A·B`, `A·x`, `x^T·A` | matrix product (columns of A = rows of B) | sum |
| `x×y` (two 3-vectors) | cross product | sum |
| `\|x\|`, `\|\|x\|\|` (vector) | length | same |
| `\|M\|`, `det(M)` (square matrix) | determinant | n × dim |
| `x^T`, `x^{\top}` | transpose | same |
| `M^{-1}` (square, det ≠ 0) | inverse | −dim |
| `\sqrt{s}`, `s^n` on an array-derived scalar | as for scalars | |

Anything else involving an array (a function of a vector, `x^2`, adding a number to a vector) is an error with a specific message where cheap (Claude's call): `cannot add a number to a vector or matrix`, `units do not match: m and s`, `x·y needs vectors of the same length (3 and 2)`, `A·B needs as many columns in A as rows in B`, `× needs two vectors of 3 elements`, `M is singular (its determinant is 0) and has no inverse`, otherwise `this operation is not supported for vectors and matrices yet`.

A user function's body may use elements (`x_2`) but not a whole array or a matrix literal: `functions of vectors and matrices are not supported yet`. Calling a function with an array argument gives the same message.

### Display

`x=` shows the array as a `pmatrix` of numbers (D020 format) followed by the unit chosen from the dimension (D036); a scalar result as today. `x=cm` divides by the requested quantity and shows the leftover unit (D015, D036). `x \mathrel{\bm{=}} y` compares shapes, dimensions and every element (relative tolerance 1e-12).

### Index origin

`Notebook.indexOrigin?: 0` (absent means 1), written to the file only when 0. Settings menu item "Indices start at 1" / "Indices start at 0" toggles it and re-evaluates (Claude's call: a toggle, not a dialog). Modules cannot contain vectors yet, so the origin never crosses a module boundary.

### Entry

- Ctrl+M inserts a two-element column vector with placeholders (Claude's call, as in Mathcad); Alt+Enter adds a row and Alt+Tab a column (MathLive's own keys, which the app must not intercept).
- The lexer reads `pmatrix`, `bmatrix` and `matrix` environments into rows of cells of tokens, so names inside are resolved like any other. Other environments stay "not supported yet"; `vmatrix` too (use `det(M)` or `|M|`).

### Modules

Save as module… refuses a notebook that defines a vector or matrix: `Cell n: vectors and matrices cannot be in a module yet`.

## Left to the builder

Exact module layout of the array evaluator; numeric methods (Gaussian elimination with partial pivoting for det and inverse is enough); test names.
