# Decisions

This file records project-level technical and architectural decisions that may affect future implementation.

Do not record trivial code-level choices here.

Each decision should include:

- the decision;
- why it was made;
- alternatives considered, if relevant;
- evidence supporting the decision;
- conditions under which it should be reconsidered.

## Decision Template

### DXXX — Short decision title

**Decision:**  
Describe the decision.

**Reason:**  
Explain why this choice was made.

**Evidence / context:**  
Record relevant tests, findings, constraints, or implementation experience.

**Alternatives considered:**  
- Alternative A
- Alternative B

**Revisit if:**  
Describe conditions that would justify reconsidering the decision.

---

## Decisions

### D001 — Notebook source of truth is LaTeX per cell; evaluation is full replay on a fresh engine

**Decision:**  
A notebook serializes as `{cells:[{id, source}]}` with `source` the MathLive LaTeX. Evaluation replays all cells top-to-bottom on a new `ComputeEngine` each time. Semantic form and results are derived, not stored (they may be exported for inspection).

**Reason:**  
Matches PROJECT.md ("preserve the student's original source", "avoid hidden mutable global state where replay can provide clearer semantics"). MathLive 0.111 offers no MathJSON export, so LaTeX is the only editor-side interface.

**Evidence / context:**  
F001, F008: identical results after JSON round-trip; ~9 ms per engine; engines are isolated.

**Alternatives considered:**  
- Persist MathJSON too (not needed for restore; revisit for AI snapshots / engine upgrades).
- One long-lived engine with incremental updates (no need shown).

**Revisit if:**  
Notebooks get large enough that replay latency is felt, or engine upgrades change parse output for saved sources.

---

### D002 — Wrap the engine's assignment with eager binding and our own reference analysis

**Decision:**  
Do not rely on `Assign.evaluate()` for definitions. For a definition cell, evaluate the RHS, check that every referenced symbol was defined by an earlier cell, then bind with `ce.assign(name, value)`. Extract defined/referenced symbols by walking MathJSON (units excluded).

**Reason:**  
The engine binds lazily (forward refs silently work), does not bind subscripted names, and `freeVariables` drops subscripts (F004).

**Evidence / context:**  
`phase0/replay.mjs`; probes 06, 07, 08.

**Alternatives considered:**  
- Use `Assign` as-is and accept forward references (contradicts the project's evaluation rules).
- Replace the engine (not justified; the wrapper is ~30 lines).

**Revisit if:**  
A later CE release fixes subscript assignment and makes binding eager.

---

### D003 — Dimensional diagnostics are our own code, not the engine's

**Decision:**  
Plan for a dedicated dimension checker in the evaluation layer, using the engine's `UnitDimension` vectors, rather than expecting errors from the engine.

**Reason:**  
F003: the engine returns unevaluated expressions without any error for invalid unit operations.

**Evidence / context:**  
probes 03, 06. The Phase 0 detector in `replay.mjs` is a heuristic and must not be promoted as-is.

**Alternatives considered:**  
- Pint/SymPy via Pyodide (not demonstrated necessary: the engine already supplies correct dimension vectors).

**Revisit if:**  
The checker needs semantics (affine units, logarithmic units, non-integer exponents) that the engine's unit table cannot supply.

---

### D004 — Mathcad-1990s entry conventions (user-directed)

**Decision:**  
(1) `:` alone is the definition operator, shown as `:=`. (2) Multiplication is always explicit (`*` → `\cdot`); a run of letters/digits is one identifier; juxtaposition is diagnosed, not interpreted. (3) Units are ordinary named quantities bound in the environment; applying a unit is multiplication; users may define units (`cm := 0.01*u.meter`). *(Refined by D007: implied products are errors; D008: unit names are `u.`-prefixed full names.)*

**Reason:**  
Requested by the project owner for a Mathcad-like, less ambiguous student experience. Also removes the unit-entry gap in F005.

**Evidence / context:**  
F010–F012; `phase0/normalize.mjs`, `phase0/replay.mjs` (mathcad mode), probes 12–17. All three are achievable on MathLive + Compute Engine without a custom editor.

**Alternatives considered:**  
- Engine's `\mathrm{…}` Quantity syntax (F005: many spellings fail and students cannot type it).
- MathLive default shortcuts and implicit products (F011: `second` → `\sec ond`, `ab` = a·b).

**Revisit if:**  
Novice testing shows multi-letter names or `*` are confusing, or the unit-name/variable-name collision (F012) causes real errors that diagnostics cannot catch.

---

### D005 — We own a lexing/normalization layer between MathLive and the engine

**Decision:**  
Cell LaTeX is normalized (identifiers, functions, Greek, `:=`) before engine parsing. MathLive word shortcuts are disabled. This stays inside the math/evaluation layer, preserving the original LaTeX as the stored source (D001).

**Reason:**  
D004 (2) cannot be obtained from either library alone (F011).

**Evidence / context:**  
`phase0/normalize.mjs` (about 30 lines) plus `implicit-multiplication` diagnostics.

**Revisit if:**  
The lexer grows beyond identifiers/functions/Greek (e.g. multi-letter subscripts, function application `f(x)`), which would mean a real parser is needed.

---

### D006 — Display units default to SI; override mechanism deferred (decided)

**Decision:**  
All quantities are stored and displayed in SI (coherent derived units where the engine simplifies, e.g. Pa). A per-result/per-session display-unit override is a later feature. Temperature: Kelvin only; Celsius/Fahrenheit deferred.

**Reason:**  
Project owner's direction; resolves the display-unit gap in F012. Avoids affine-unit complexity (F012/F014).

**Evidence / context:**  
F014: prelude stores units as SI multiples; results display in SI.

**Revisit if:**  
Students need to see answers in the units they entered before the override exists.

---

### D007 — No implied multiplication; syntax error instead of diagnostic (decided; refines D004 (2))

**Decision:**  
Juxtaposition of factors is a syntax error. Names are letter-initial; `2a` is "invalid variable name"/"implied multiplication" error. Multiplication requires `*` (`\cdot`).

**Reason:**  
Project owner's direction; matches 1990s Mathcad strictness.

**Evidence / context:**  
F013.

**Revisit if:**  
User-defined function application `f(x)` or novice testing shows the errors are unhelpful.

---

### D008 — Unit names are full, `u.`-prefixed names; abbreviations are user-defined (SUPERSEDED by D011)

**Decision:**  
Built-in units are named `u.meter`, `u.kilogram`, … (stored as symbols `u_meter`, …). Short forms (`m := u.meter`) are the user's choice and risk. Unit names share the variable namespace.

**Reason:**  
Project owner's direction: collisions with student variables become unlikely.

**Evidence / context:**  
F014. A literal `u_meter` is not typeable as a name because `_` in MathLive opens a subscript, and subscripts now have the meanings in D009; the dot form is the named-subscript syntax, rendering as `u` with an upright `meter` subscript.

**Alternatives considered:**  
- Literal underscore (conflicts with index subscripts); no prefix (collisions, F012).

**Revisit if:**  
The `u.` notation reads badly to students; a different separator can be swapped in without changing the symbol model.

---

### D009 — Two subscript kinds (decided)

**Decision:**  
(1) Named: `x.abs` or `x_{\mathrm{abs}}`, a label, renders upright. *(In `app/`, 2026-12-02: the field shows `x.abs` as typed while it is edited; the cell's read-only view, D021, shows it as `x_{\mathrm{abs}}`. The stored source is never rewritten.)* (2) Index: `x_j` / `x_{expr}`, the expression must evaluate to an integer using symbols defined in earlier cells, otherwise an error; ~~`x_j` denotes the same variable as the literal `x_<value>`~~ **SUPERSEDED by D038 (2026-12-03):** an index now selects an element of a vector or matrix `x`; `x_2` is no longer a name of its own. Both are resolved to flat symbols by our normalization layer (D005).

**Reason:**  
Project owner's direction. The engine's native subscript handling is unusable for definitions (F004).

**Evidence / context:**  
F015.

**Alternatives considered:**  
- Engine `Subscript` nodes (do not bind, F004).

**Revisit if:**  
Arrays/vectors/matrices arrive (Phase 7), since indexed variables may then want a real array type. The typed-`.` editor conversion (blur-time) may need a custom editor hook.

---

### D010 — Multi-letter names should render upright (open, low priority)

**Decision:**  
Not yet implemented. Rendering of multi-letter identifiers as upright roman (instead of spaced italic letters) is acknowledged as desirable, to be done later (probably a blur-time rewrite to `\mathrm{…}`, as for named subscripts).

---

### D011 — Built-in units are plain full SI names and are immutable (decided; supersedes D008)

**Decision:**  
The default unit set uses full names without a prefix (`meter`, `kilogram`, `second`, `newton`, `pascal`, …). Redefining a built-in name is an error. Abbreviations and other names are the user's to define.

**Reason:**  
Project owner's direction after noticing that `u_meter` collides with MathLive's `_` subscript. Immutability keeps unit semantics trustworthy; plain full names are the least surprising.

**Evidence / context:**  
F017. The collision risk with variable names (D008's motivation) is accepted: students define `m`, `g`, `h`, but long full names rarely collide, and a built-in cannot be shadowed.

**Alternatives considered:**  
- `u.`-prefix (D008): extra notation for little gain once built-ins cannot be overwritten.

**Revisit if:**  
Students want a name that a built-in already has (e.g. `second`, `bar`, `mole` as variable names) and the error proves hostile; a namespace could be reintroduced then.

---

### D012 — `expr=` is a display cell; displayed value is not part of the cell source (decided)

**Decision:**  
A cell of the form `<expression>=` (empty right-hand side) displays the value of the expression after the `=` sign, in SI with the full unit names. `<expression>=<expression>` remains a relation. The stored source is `x=`; the value is derived and shown only as a rendering.

**Reason:**  
Project owner's request (Mathcad-style evaluation). Storing the value in the source would change the cell's meaning (F017) and would go stale.

**Evidence / context:**  
F017: probes 23, 24.

**Alternatives considered:**  
- Rendering the result in a separate output pane only (currently also shown there as JSON, for the probe).

**Revisit if:**  
Phase 1 UI work finds the focus/blur swap of source and decoration confusing (e.g. cursor jumps) or a custom MathLive node is needed.

---

### D013 — Greek letters are entered with Option/Alt+letter; Greek spellings are reserved (decided; reservation SUPERSEDED by D016, the Alt chords stand)

**Decision:**  
Greek letters come from Option/Alt chords on the Mathcad phonetic layout (Alt+a α, Alt+q θ, Alt+w ω, Shift for capitals), bound by physical key. Typing the *name* of a Greek letter as an identifier (`rho`, `theta`, `pi`) is a syntax error that points to the chord. MathLive's conflicting default chords (`alt+d`, `shift+alt+d`) are removed.

**Reason:**  
Project owner's direction. Reserving the spellings avoids two entry routes silently meaning the same symbol (F018: the engine aliases `\rho` with `rho`), consistent with the no-ambiguity direction of D004/D007.

**Evidence / context:**  
F018; `phase0/greek-keys.mjs`, probes 25–27.

**Alternatives considered:**  
- Allow word aliases (`rho` ≡ ρ): convenient but ambiguous.
- Treat the word as a distinct identifier from the letter: would need an internal renaming layer; revisit if reserving proves too restrictive for words like `mu`, `nu`, `eta`, `chi`, `phi`.

**Revisit if:**  
Real Mac testing shows Option composition/dead-key trouble, Windows/Linux Alt chords clash with browser menus (a different modifier or a Ctrl+G-then-letter chord, as in Mathcad itself, could replace it), or students hit the reserved-name error often.

---

### D014 — Letter shape style is MathLive's default `tex` (decided)

**Decision:**  
Keep `letterShapeStyle = 'tex'`: Latin and lowercase Greek italic, capital Greek upright.

**Reason:**  
Project owner's choice; it is MathLive's default, so no configuration is needed.

**Evidence / context:**  
F020 (the four styles were compared).

**Revisit if:**  
A course convention (ISO, French) is required, or if the display-time rewrite for upright names (D010) makes the global shape style moot.

---

### D015 — Plain `=` evaluates/displays; a bold `=` (Ctrl+=) is the comparison (decided; refines D012)

**Decision:**  
Plain `=` is always the Mathcad-style evaluate/display operator: `x=` shows the value in SI; `x=<quantity>` shows the value in units of that quantity (value ÷ quantity, with leftover units still shown). Any quantity may serve as the display unit; units are not detected, since a unit is a coefficient times a base quantity (owner's principle, `TODO.md`). Comparison uses a different keystroke (Ctrl+`=`) and a visibly bold `=`, stored as `\mathrel{\bm{=}}` (the spellings `\mathbf{=}` and `\boldsymbol{=}` are also accepted).

**Reason:**  
Project owner's direction; matches Mathcad (modifier key for the boolean equals). Resolves the syntax question of F022.

**Evidence / context:**  
F023; probes 33–35. Plain `=` with a right side no longer means a relation.

**Alternatives considered:**  
- Separate display operator (`x->kilometer`) keeping `=` for relations (listed in the TODO).
- Strict right-side rule (needs unit detection that the owner's principle rules out).

**Revisit if:**  
Students write equations with plain `=` often enough (e.g. `p = rho*g*h` in exercises) that the ratio display confuses them; PROJECT.md's "contextual interpretation of `=`" could then be tried.

---

### D016 — Greek letters require a backslash; plain spellings are ordinary names (decided; supersedes the reservation in D013)

**Decision:**  
A Greek letter is always written with a backslash (typed `\psi` or entered with Option/Alt+letter). The plain spellings `psi`, `rho`, `pi`, `theta`, … are ordinary identifiers, distinct from the letters. Internally each Greek command has its own ASCII name (`psi__`); `\pi` remains the constant π. `Pi` stays reserved (engine constant).

**Reason:**  
Project owner's direction. It removes the reserved-name error that blocked `psi` as a unit abbreviation (F024) while keeping the letters and the words unambiguous.

**Evidence / context:**  
F025; probes 40–44.

**Alternatives considered:**  
- Reserved Greek spellings (D013): blocked common abbreviations.
- Aliasing words to letters: ambiguous.

**Revisit if:**  
Students confuse `psi` and ψ (they render differently, but italic Latin letters in a name can look like the Greek letter); a diagnostic or visual cue could be added.

---

### D017 — Notebook files are versioned JSON on the user's own filesystem, behind a thin I/O adapter (decided; refines D001)

**Decision:**  
(1) A notebook file is plain JSON with its own extension (tentatively `.smnb`): a header with `formatVersion`, the app version and the Compute Engine version that wrote it, then `cells:[{id, source}]` as in D001. Derived results are not stored; an optional `derived` block may be added later (AI snapshots, instructor review) but is never required for loading.  
(2) Loading is tolerant: a cell whose source no longer parses still loads with its source intact and an error shown on the cell. A file with a newer `formatVersion` than the app understands is refused with a clear message, not partially loaded.  
(3) Files live on the user's own filesystem; no accounts or cloud storage (deferred, Phase 8). Where the File System Access API exists (Chromium browsers), Open/Save/Save As use real file handles so Save overwrites in place. Elsewhere (Safari, Firefox), Open uses a file input or drag-and-drop and Save downloads a file.  
(4) The notebook is autosaved to browser storage as crash protection, unsaved changes are tracked, and leaving the page with unsaved changes warns. Cmd/Ctrl+S is handled by the app.  
(5) Serialization is pure functions in the notebook layer with round-trip tests; file pickers, downloads and browser storage live in a separate platform adapter. The notebook model never touches the DOM or filesystem APIs.

**Reason:**  
Save/load is in the Phase 1 scope. Browsers differ in what they allow, so isolating I/O keeps the model testable and lets a later desktop wrapper (Tauri) swap in native file access. Recording the engine version lets us detect the parse drift that D001 lists as a reason to revisit.

**Evidence / context:**  
F008: identical results after a JSON round-trip of `{cells:[{id, source}]}`. Browser support for `showSaveFilePicker` is Chromium-only as far as known; confirm against current Safari and Firefox before building.

**Alternatives considered:**  
- Download-only saving everywhere: simpler, but no overwrite-in-place even where the browser allows it.
- Browser storage as the primary store: work is invisible outside the browser and lost when site data is cleared.
- Storing derived results: stale after edits or engine upgrades (D001).

**Revisit if:**  
Student testing shows that download-style saving in Safari/Firefox loses work or confuses students; instructor-supplied exercises (Phase 4) need loading from a URL; or a desktop wrapper is adopted. (Loading from a URL: decided in D041.)

---

### D018 — Plain `e` and `i` are ordinary names; the constants are entered with Shift+Option+E / Shift+Option+I (decided; chord changed from Cmd+E / Cmd+I, F029)

**Decision:**  
`e` and `i` typed as plain letters are ordinary student variables, like any other single-letter name. Euler's number and the imaginary unit are entered with Shift+Option+E and Shift+Option+I (Shift+Alt on other platforms), stored as `\exponentialE` and `\imaginaryI`, and rendered upright. π is unchanged: it is the Greek letter `\pi` (Option+P), which is already the constant (D016). Option/Alt is the modifier for special symbols: Greek letters, and these two constants in the Shift+Option slots that the Greek-capitals layout leaves free (capital Epsilon and Iota are Latin look-alikes). Cmd chords are left to the browser.

The chord was first Cmd+E / Cmd+I. In real Chrome, Cmd+E was taken by a browser extension's shortcut before the page saw it (F029), and no page can override that.

**Reason:**  
Project owner's direction. A reserved `i` blocks `x_i` indexing (D009) and a reserved `e` blocks a common variable name. A modifier key keeps the constants one keystroke away without making the letters ambiguous, consistent with D013/D016 (Greek by modifier, plain spellings free).

**Evidence / context:**  
F026, F029; probes 46, 47. Implemented in `phase0/replay.mjs` (two `ce.declare` calls per engine) and `phase0/greek-keys.mjs` (`constantBindings`). In `app/`, D028 replaced the `ce.declare` calls: student `e` and `i` are the marked names `u_e` and `u_i`, which the engine never reads as the constants.

**Alternatives considered:**  
- Keep `e`/`i` reserved with a clear error: blocks indexing.
- Option+E / Option+I: taken by ε and ι in the Greek layout.
- Cmd+E / Cmd+I (first choice): can be claimed by browser extensions or browser menus (F029).
- Ctrl+E / Ctrl+I on macOS: would remove MathLive's Ctrl+E (move to end), and Ctrl+E is the browser search bar on Windows/Linux.
- Backslash commands only (`\exponentialE`): not typeable by students.

**Revisit if:**  
Real-browser testing shows Shift+Option+E or Shift+Option+I cannot be captured reliably in Safari or Firefox, or Shift+Alt+letter clashes with Windows/Linux keyboard-layout switching. In either case another chord can be substituted without changing the stored form. A way to enter the constants that needs no shortcut (a symbol button or the MathLive virtual keyboard) is still worth adding for students whose setup claims the chord. Also revisit if students do not notice the upright/italic difference and confuse the constant with a variable `e`.

---

### D019 — `=` always displays a number; stored results stay exact (decided)

**Decision:**  
A display cell (`x=` or `x=<quantity>`) always shows a numeric value: constants (π, e, i), rationals, roots and functions of exact arguments are evaluated numerically for display. The value bound by a definition is not changed; whatever the engine holds (exact for unitless values, numeric for quantities) stays as it is. Complex results display numerically as well.

**Reason:**  
Project owner's direction; matches Mathcad, where `=` always gives a number. Students using `=` want the answer, and a display of `x=π` reads as no answer.

**Evidence / context:**  
F027; probe 48. One `.N()` on the displayed value in `phase0/replay.mjs`.

**Alternatives considered:**  
- Show exact forms when available (`x=π`, `1/3=1/3`): CAS-style, but not what the worksheet model promises.
- Make definitions numeric too: loses exactness that later symbolic features (Phase 7) might use, and gains nothing for display.

**Revisit if:**  
Exercises need exact answers (fractions, surds) to be shown; a separate exact-display operator could then be added without changing `=`.

---

### D020 — Display numbers with 4 significant figures; scientific notation unless they fit within four decimal places (decided)

**Decision:**  
Displayed numbers are rounded to 4 significant figures. Plain notation is used if and only if those 4 figures fit within at most four decimal places, which means a rounded magnitude from 0.1 to 9999. Everything else is shown as `a.bcd × 10ⁿ`. The decision uses the value *after* rounding (9999.5 → 1×10⁴). Trailing zeros after the decimal point are trimmed. Complex results format each part the same way (`2 i`, `1.5 + 2 i`). Stored values keep full precision; only the display is rounded.

**Reason:**  
Project owner's direction. Significant figures, not decimal places, are the right criterion for physical quantities, which span many orders of magnitude (6.674×10⁻¹¹, 1.013×10⁵).

**Evidence / context:**  
F028; probes 48, 49. `formatNumber` / `numText` in `phase0/normalize.mjs`.

**Alternatives considered:**  
- Fixed decimal places (early Mathcad's 3): shows 0.000 for small values and spurious digits for large ones.
- Raw engine precision: inconsistent (17–25 digits) and noisy (F027).
- Tracking significant figures of entered numbers and limiting displayed results to them (e.g. `10·kilopascal` shown as `1.0×10⁴·pascal`, `1 + 0.01 = 1`): considered and dropped by the owner (2026-11-30). Exact numbers (the 2 in `2·π·r`, exponents, counts) cannot be told apart from measured ones without extra notation or guessing; conventions for counting significant figures differ (`10` is 1 figure by the usual rule); and significant-figure arithmetic is only a rough stand-in for uncertainty. Mathcad does not do it either. If ever wanted, it would fit better as an optional diagnostic in sig-fig exercises (Phase 4+) than as a display rule.

**Revisit if:**  
Exercises need a different precision, or teaching significant figures calls for keeping trailing zeros (`7.000`, `0.5000`). The owner expects to add user options later for display precision (default 4 significant figures) and trailing zeros (default trimmed); this decision fixes the defaults.

---

### D022 — A comparison cell shows "true" or "false" (decided)

**Decision:**  
A comparison (bold `=`, D015) shows its result after the expression as the word **true** or **false**: `x = y   true`. If the comparison cannot be decided (incompatible quantities, symbolic leftovers), nothing is shown and the cell gets a diagnostic.

**Reason:**  
Project owner's choice. Words are clearer to students than Mathcad's 1/0 or the engine's ⊤/⊥.

**Evidence / context:**  
F032; probe 51. `displayLatex` for relations in `phase0/replay.mjs`.

**Alternatives considered:**  
- 1/0 (Mathcad): compact, but reads as a number.
- ⊤/⊥ (engine LaTeX): unfamiliar to most students.

**Revisit if:**  
Comparisons are used inside larger expressions (booleans as values), where a numeric or symbolic form may be needed.

---

### D023 — Editor offers only what the cell language supports; long-term, support as much of MathLive as possible (decided)

**Decision:**  
(1) In Phase 1, MathLive's menu (☰) and virtual keyboard (⌨) are limited to constructs the cell language supports (Greek letters, fractions, powers, roots, built-in functions, units). (2) Anything unsupported that still reaches a cell (for example pasted LaTeX) gets a specific error naming the construct ("matrices are not supported yet"), not "cannot parse this expression". (3) Long-term goal: support as many of MathLive's constructs as possible. Each time the language gains a construct (matrices, sums, integrals, derivatives, …), the matching menu and keyboard entries are turned back on.

**Reason:**  
Project owner's direction. Offering students inputs that then fail is confusing, but the restriction is a stage, not a boundary: the owner wants the notebook to grow toward MathLive's full repertoire.

**Evidence / context:**  
F032: the Compute Engine already parses and evaluates matrices (`det` = −2), nth roots and `d/dx`; the failures were in our normalizer (environment names, big-operator limits). Much of the later work is therefore in our lexing layer, not in the engine.

**Alternatives considered:**  
- Leave the menu and keyboard fully open, with generic errors for unsupported input.
- Keep a permanently small language (PROJECT.md's earlier "do not aim to become a general-purpose CAS"); the owner prefers broad support over time, still added deliberately and tested.

**Revisit if:**  
Students need a construct before its phase, or MathLive's menu/keyboard cannot be customized finely enough.

---

### D024 — User-defined functions: syntax and semantics (decided; implemented in Phase 1c)

**Decision:**  
(1) A name directly followed by `(` is always function syntax, since implied multiplication never exists (D007). `f(x):x^2` defines; `f(2)` calls. (2) Parameters are local and hide outer names. (3) Other names in the body must be defined **above the definition** (otherwise an error at the definition, catching typos early), but they take their values **at the call**, as in common programming languages: with `a:=2`, `f(x):=a·x`, `f(3)` gives 6; after a later `a:=5`, `f(3)` gives 15. (4) No recursion: a function may not refer to itself. (5) Wrong use is an error naming the arity: `f=` or `f(1,2)` for a one-argument `f` gives "f requires 1 argument"; `a(b)` with `a` not a function gives "a is not a function. For a product, use a*(b)". Units pass through functions.

**Reason:**  
Project owner's direction (2026-11-30). Call-time values match what students know from programming and calculators; recursion has little use in the intended exercises.

**Implementation note (Phase 1c):** undefined body names are reported on the definition cell as the usual "is not defined" diagnostics, and the function is not defined, rather than as a cell error. D026 and D027 extend this decision: under D027 the call-time rule can no longer give a different value from the definition.

**Evidence / context:**  
F033; probe 52. The engine provides parsing, binding, call-time lookup, parameter scoping and units. Our layer adds reference analysis that excludes parameters, the arity errors, and the recursion check.

**Alternatives considered:**  
- Values fixed at the definition: closer to a strict top-to-bottom reading, but differs from programming languages.
- Body names required only above each call: more flexible, but a typo in the body would surface only when the function is used.
- `name(` as a call only when `name` is a known function (earlier proposal): needs the environment to parse, and gives a worse error for a forgotten `*`.

**Revisit if:**  
Call-time values confuse students (a function's results change because of a cell far below its definition), or exercises need recursion.

*Note (D033, 2026-12-02): a module's function bodies refer to the module's private names, so a section's redefinition of a module constant or unit never changes a module function.*

---

### D025 — Δ and δ directly followed by a name form one name (decided)

**Decision:**  
`\Delta` or `\delta` directly followed by a name is a single name: `\Delta x`, `\Delta t`, `\delta q`. It is distinct from Δ, from x, and from `\Delta.x` (Δ with the label "x"), and it can take subscripts (`\Delta x_1`, `\Delta x.max`). Messages spell it as typed (`\Delta x`). Any other Greek letter followed by a name (`\omega t`) remains an implied-multiplication error.

**Reason:**  
Project owner's direction (2026-11-30). Implied multiplication never exists (D007), so `\Delta x` has no competing meaning, the same argument as for `name(` (D024). Δx, Δt and Δv are everyday physics notation. Limiting it to Δ and δ keeps the more helpful "implied multiplication" error for a forgotten `*` after other letters (ω·t).

**Evidence / context:**  
Raised by the Phase 1a final review. Implemented in `app/src/lang/names.ts` (internal name `Delta__x`, distinct from `Delta___x` for `\Delta.x`); tests in `app/test/names.test.ts` and `app/test/evaluate.test.ts`.

**Alternatives considered:**  
- Keep `\Delta x` an error (previous behavior).
- Any Greek letter followed by a name forms a name: a forgotten `*` (`\omega t`) would then report "ωt is not defined" instead of the real mistake.

**Revisit if:**  
Other prefix conventions are needed (for example ∂ or a differential d), or students confuse Δx with Δ·x.

---

### D026 — A function is defined once; its name cannot also be a variable (decided; extends D024; implemented in Phase 1c)

**Decision:**  
(1) A function name may be defined only once in a notebook. To change a function, the student edits its definition cell. A second definition anywhere below is an error on the later cell: "f is already defined as a function above. Edit that definition instead." This holds even if the first definition has an error. (2) A name used for a function cannot be used as a variable, in either order: `f(x):x^2` then `f:3` is an error, and so is `y:2` then `y(t):2*t`. (3) Variables stay redefinable (D002), and parameters are unaffected. (4) D024 is otherwise unchanged: the other names in a function body take their values at the call.

**Reason:**  
Project owner's direction (2026-11-30). Redefining a function below a cell that uses it silently changes the earlier cell's meaning, and no use for it could be found. Combined with D024's rule that a body may use only functions defined above it, a single definition per function makes cycles between functions impossible. That removes the need for cycle detection and for tracking functions whose later redefinition breaks. Only direct self-reference (`f(x):f(x)+1`) still needs a check. One sentence ("a function is defined once") is easier for students than a rule that depends on which other functions use it.

**Evidence / context:**  
Raised during review of the Phase 1c plan (`docs/superpowers/plans/2026-11-30-phase1c-functions.md`). The plan's cycle example was `g(t):t+1`, `f(t):2*g(t)`, then `g(t):f(t)-1`. Without this rule, it needed cycle detection to keep the engine from looping forever.

**Alternatives considered:**  
- Allow redefinition, and detect cycles and broken dependencies (the first draft of the Phase 1c plan).
- Forbid redefining only a function that another function uses: whether a cell is allowed would depend on cells elsewhere.
- Mathcad's behavior: redefinition allowed, with a warning.

**Revisit if:**  
Students need to explore "what if" variants of a function in one notebook (the workaround is a new name, such as `f2`), or notebooks are assembled from parts that define the same helper function.

---

### D027 — A variable a function uses cannot be redefined below that function (decided; extends D024; implemented in Phase 1c)

**Decision:**  
(1) A variable used in a function's body (an "outside variable", not a parameter) cannot be defined again in any cell below the function's definition. The later definition is an error on its own cell, for example: "a is used by the function g above and cannot be redefined. Pass it as a parameter, g(x, a), or edit the definition of a above." This applies even if the redefinition would itself fail, and it applies to indexed names (`x_1`) after the index is resolved. (2) Redefinitions of the variable above the function are unaffected; the function uses the latest of them. (3) D024's call-time rule is kept as written. Under this rule, the value at any call always equals the value at the definition, so the two readings can no longer differ.

**Reason:**  
Project owner's direction (2026-11-30). With call-time values, a redefinition far below a function silently changes what the function computes, and the student must keep track of which value is current. This is the scope problem the owner ran into in Mathcad. Forbidding the redefinition removes that problem. The workaround, passing the value as a parameter, is also the better habit to teach.

**Evidence / context:**  
Raised during review of the Phase 1c plan, together with D026.

**Alternatives considered:**  
- Allow the redefinition, with a warning on the redefining cell and on affected calls. This keeps "what if" exploration, but the warnings are easy to miss in a long notebook.
- Values fixed at the definition (D024's alternative). The student still has to know which value was current at the definition.

**Revisit if:**  
The lost freedom to reuse a name later in a notebook (for example `a` for acceleration, then for area) proves costly. A notebook "clear" or section reset (TODO.md) is the owner's suggested remedy.

---

### D028 — Student names carry a marker inside the engine, so they never collide with engine names (decided; implemented)

**Decision:**  
Every name a student or the unit table defines is given the prefix `u_` before it reaches the Compute Engine: `x` → `u_x`, `KE` → `u_KE`, `v.max` → `u_v_max`, `x_1` → `u_x_1`, `meter` → `u_meter`. Greek names and Δ/δ names keep their existing `__` marker (`rho__`, `Delta__x`), which already never collides with an engine name. `\pi` and the constants `\exponentialE` and `\imaginaryI` are not student names and are not marked. Students never see the marker: messages convert names back to their spelling (`displayName`).

**Reason:**  
Project owner's direction (2026-11-30). Collisions are then impossible by construction, instead of prevented by lists of forbidden names. This removes three workarounds: the list of engine words that could not be variables (`lb`, `deg`, `mod`, `Pi`, …; F024, `ENGINE_RESERVED`), the Phase 1c check that refused function names such as `Power`, `N` and `D`, and the rule that single-letter names are passed to the engine unwrapped because `\operatorname{e}` reads as the constant e (D018). Students cannot type `_` in a name, so a marked name can never be confused with a typed one.

**Evidence / context:**  
Raised by the owner after the Phase 1c final review found that a student function named `Power` replaced the engine's own Power. F036 (probe 54) checks that marked names parse back as single symbols in every position.

**Alternatives considered:**  
- Keep lists of forbidden names (`ENGINE_RESERVED`, the Phase 1c engine-function check): every engine upgrade can add names, and useful names (`lb`, `deg`, `N`, `D`) stay forbidden.
- Mark Greek names too: unnecessary, since `__` already keeps them apart (checked: the engine's Greek names are `Beta`, `Gamma`, `Zeta` and `Pi`).

**Revisit if:**  
A future engine version gives `_` a special meaning inside `\operatorname{…}`, or another symbol source (MathJSON in saved files, AI output) needs to name student variables directly.

---

### D029 — Section breaks: the notebook starts from scratch below a break (decided; implemented)

**Decision:**  
A notebook can contain **section-break cells**. Each one starts a fresh set of names: nothing a student defined above a break (variables or functions) is visible below it, and nothing carries across, not even to choose a message. Built-in units, built-in functions and the constants are available in every section. D026 and D027 apply within a section, so a later section may define `a` or `f(x)` again.
- A break is shown as a full-width bar with the mark ⟲ and an optional plain-text title, which is never evaluated. While the bar is selected (and right after it is added) a line under the title reads "Starts fresh. Nothing defined above is used here."; it is also the tooltip of the mark.
- It is added with the toolbar button "New section" or Ctrl+Shift+Enter (Control on every platform), below the current cell, with the cursor in its title. Enter in the title starts a math cell below; Backspace in an empty title removes the break (the two sections merge); arrows leave the title as they leave a math field.
- Below a break, a missing name is reported as "v is not defined in this section" (or "…in this section: its latest definition has an error"), whether or not an earlier section defined it. Above any break the wording is unchanged. Calls are unchanged everywhere: a function from an earlier section gets "f is not a function. For a product, use f*(…)".
- On disk every cell has a `type`, `"math"` or `"section"`; a section's `source` is its title. A missing `type` reads as math, any other value makes the file "not a notebook". `formatVersion` stays 1.
- *Note (D033, 2026-12-02): module names, like built-ins, are available in every section, and every section starts from the unmodified modules.*

**Reason:**  
Project owner's direction (2026-11-30, designed 2026-12-01): a notebook often holds several unrelated problems, and without a reset a later problem inherits or collides with earlier names, the scope trap familiar from Mathcad. Under D026 and D027, reusing a name across problems would otherwise be forbidden outright. The owner chose a cell over a typed keyword so that a break cannot be made by accident and no name is taken from students; nothing carries over so that each section reads correctly on its own; calls keep "not a function" for simplicity (students learn it quickly). The reminder shows while selected rather than for a few seconds, so someone reopening the notebook can still see it.

**Evidence / context:**  
Design: `docs/superpowers/specs/2026-12-01-section-breaks-design.md`; plan: `docs/superpowers/plans/2026-12-01-section-breaks.md`. Implemented in `app/` with a fresh engine per section (`evaluateNotebook`), `SectionView` (`app/src/ui/section-view.ts`) and the cell `type` in `model.ts` and `file-format.ts`. No migration: no legacy files exist (owner, 2026-12-01).

**Alternatives considered:**  
- The word `clear` typed in a math cell: takes the name `clear` from students, a typo silently becomes an undefined name, and it looks like a variable.
- An escaped command `\clear`: MathLive treats unknown commands as errors while typing; a command found nowhere else in the cell language.
- A setup area seen by every section, or a list of names to keep: convenient, but a section then depends on something far away. Named blocks of common definitions that a section imports are recorded in `TODO.md` as a possible future feature.
- Remembering earlier sections' function names to say "f is not defined in this section" for calls: more precise, but keeps state across sections that are meant to be independent.

**Revisit if:**  
Students repeatedly misread "f is not a function" after a break, or the cell-types work (`TODO.md`) changes how non-math cells are stored or added.

---

### D030 — Cell types: raw text and Markdown alongside math (decided; implemented)

**Decision:**  
A cell is **math** (computable), **Markdown** or **raw text**; a section break (D029) stays a separate kind. A toolbar menu, "Cell", shows the selected cell's type and changes it, keeping the text exactly; there are no keyboard shortcuts for it. Raw and Markdown cells are never evaluated and do not start a section.
- **Raw:** the text exactly as typed, monospace on a faint grey background, edited in a plain text area.
- **Markdown:** the source while selected, the formatted result otherwise. markdown-it formats it with raw HTML shown as text (`html: false`); links open in a new tab. Math as in Jupyter: `$…$` inline, `$$…$$` displayed, paired the simple Jupyter way (so "costs $5 and $10" makes `5 and ` math; money is written `\$5`); no math in code; MathLive draws it, and math it cannot draw shows its source.
- **Images:** pasted or dropped into a Markdown cell, or added with "Insert image…", are embedded in the cell as attachments (`![name](attachment:name)`, Jupyter's form) and saved in the `.smnb` file, which stays self-contained. PNG, JPEG, GIF and SVG; PNG and JPEG larger than 800 pixels on a side are scaled down (`SETTINGS.maxImageSide`). Attachments the text no longer refers to are dropped on save.
- **Keys in text cells:** Enter is a new line; Shift+Enter starts a math cell below; Backspace in an empty cell deletes it; Tab and the arrows at the text's edges move between cells.
- **File:** `type` is `"math"`, `"raw"`, `"markdown"` or `"section"`; a Markdown cell may have `attachments` (name → image `data:` URL). Anything else is "not a notebook".
- **Crash protection:** a notebook too large for browser storage shows "This notebook is too large for crash protection. Save it to keep your changes." instead of losing protection silently.

**Reason:**  
Project owner's direction (raised 2026-11-30, designed 2026-12-02): notebooks need problem statements, explanations and notes beside the computation. The owner wants raw text unformatted and monospace, and Markdown chiefly for Jupyter-style math; Jupyter's dollar pairing so that Jupyter users meet no surprises; embedded images so that one file is a whole assignment and works offline; an 800-pixel limit (to become a setting); the menu alone, since a shortcut (Ctrl+Shift+R) would clash with Chrome's hard reload on Windows and Linux. HTML is never rendered because notebooks pass between teacher and students.

**Evidence / context:**  
Design: `docs/superpowers/specs/2026-12-02-cell-types-design.md`; plan: `docs/superpowers/plans/2026-12-02-cell-types.md`. New dependency `markdown-it` 15.0.3 (pinned). Implemented in `app/src/notebook/markdown.ts` (renderer), `app/src/ui/text-view.ts`, `app/src/ui/images.ts`, `app/src/settings.ts`, the model and file format.

**Alternatives considered:**  
- KaTeX for math in Markdown: broader LaTeX, but a second dependency and formulas that look different from math cells.
- A hand-written Markdown subset: no dependency, but every Markdown corner case becomes ours.
- Keyboard shortcuts for cell types (Ctrl+Shift+M/R/E): Ctrl+Shift+R is Chrome's hard reload outside macOS.
- The stricter Pandoc dollar rule (no space inside, no digit after): money would just work, but Jupyter users would meet different behaviour.
- Images shown by link only: no files embedded, but notebooks would not be self-contained.

**Revisit if:**  
Students' Markdown needs LaTeX MathLive cannot draw (switch the math step to KaTeX), embedded images make files unwieldy, or a settings menu is added (the image size limit becomes a setting).

---

### D031 — The unit table: an immutable core and editable default symbols, shown upright (decided; implemented)

**Decision:**  
- **Core:** a fixed set of units by full name that can never be redefined (D011 stays): every SI unit of the BIPM SI Brochure, every SI prefix with them generated by rule (`kilonewton`, `microsecond`, …), the non-SI units accepted for use with the SI, and widely used customary units from NIST SP 811 with its exact factors (`app/src/eval/core-units.ts`, about 700 names). Angles are plain numbers (radian = 1, degree = π/180).
- **Default table:** about 100 standard symbols, each an ordinary definition from the core (`m:meter`, `kPa:kilopascal`, `psi:poundforce/inch^2`; `app/src/eval/default-units.ts`, with a version number). No symbol for minute (`min` is the min function) or ohm (Ω is a Greek name); micro symbols use `u` (`um`, `us`), F037.
- **Each notebook** may edit, delete and add units (with Markdown comments) in the **Units dialog** (Settings › Units…). The notebook file stores only these changes and always the defaults version; changes saved against other defaults are carried forward (an edit of a symbol the defaults no longer have becomes an own unit; a deletion of one is dropped; an own unit wins over a new default of the same symbol), and opening such a file says "The app's default units have changed since this notebook was saved. Results may differ."
- **Checking:** the table is evaluated once, as a chain of cells with the ordinary rules (each entry a definition, from numbers, core units and entries above it; each symbol once), and its values are bound into every section (D029: every section starts from the core and the unmodified table).
- **Display:** results show units upright, with the section's table symbol for each unit (`1177·Pa`, `9.81·m/s²`), or the core full name where the section has no symbol for it. Unit names typed in a cell are upright in its read-only view, which every valid math cell now has (definitions included, D021); a function's parameters are never drawn as units. The editable field is unchanged.
- **Override:** a section may use a table symbol as its own variable or function (`m:3`), from that cell down in that section only; core names never. A table unit used by a function above cannot be overridden below it (D027).

**Reason:**  
Project owner's direction (2026-12-02): units should look like units, which needs the app to know what is a unit; the app must serve any discipline and any user, with or without a teacher, so the defaults come from authoritative general sources and every user can change them; built-ins stay immutable; overrides stay in their section; upright in results only; only changes are stored so that fixes to the defaults reach every notebook; symbols in results with a full-name fallback.

**Evidence / context:**  
F037; design `docs/superpowers/specs/2026-12-02-unit-table-design.md`; plan `docs/superpowers/plans/2026-12-02-unit-table.md`. Core and table units are bound into a section's engine on first use (about 700 core names). Modules (shared constants, functions and units) are the next design (`TODO.md`).

**Alternatives considered:**  
- Recognising units students define in cells: a unit looks like any other definition there.
- The engine's whole catalogue as the core under its symbols: would forbid most single letters for good, and change with engine upgrades.
- Binding the table straight into each engine (separate checking code), or replaying it in every section (slow).
- Storing each notebook's full table: frozen and reproducible, but fixes to the defaults would never reach it.
- Full names in results (`3·meter`): unambiguous but long; symbols chosen, with the fallback.

**Revisit if:**  
Modules need units of their own (they will add to the table), users want a personal default table, or Celsius and Fahrenheit (offset units, D006) are added.

*Note (D033, 2026-12-02): modules add their units to the table, between the defaults and the notebook's own changes, and a module constant wins over a default unit of the same name.*

---

### D032 — Redefining a name used earlier in the same section gives a warning (decided; implemented; refines D002)

**Decision:**  
When a cell redefines a name (a variable, or a table unit) that a cell above it in the same section has already used, the cell shows a warning and still evaluates: "x was used above in this section; cells above keep its earlier value", or for a table unit "m is used as a unit above in this section; from here on m is a variable". "Used" means referenced by a cell above in the same section: in an expression, a definition, a function body, a call or a display unit; a cell with an error uses nothing. Redefining a name nothing above has used is silent, and editing a definition in place is never a redefinition. D026 and D027 remain errors.

**Reason:**  
Project owner's choice (2026-12-02) among: warning only for predefined names, warning on every redefinition, or warning when the name was used above. This one catches the Mathcad trap (earlier lines silently reading an older value) for units, module names and the student's own variables alike, without flagging a redefinition nothing depends on.

**Evidence / context:**  
`app/src/eval/evaluate.ts` (`redefine`, diagnostic `redefined-after-use`); tests in `app/test/redefinition.test.ts`.

**Alternatives considered:**  
- Warn only when a table unit or module name is overwritten: misses the same trap with ordinary variables.
- Warn on every redefinition: noisy in worksheets that update a value step by step.

**Revisit if:**  
Students find the warning noisy in legitimate step-by-step work, or modules (next design) need a different rule for their names.

---

### D033 — Modules: shared constants, functions and units, written once and used by many notebooks (decided; implemented)

**Decision:**  
- **Writing a module.** Any notebook becomes a module with the toolbar's **Save as module…**. The module keeps the notebook's definitions, function definitions and comments (Markdown and raw cells, in order) and its unit-table changes (as the module's units). Display, comparison and expression cells are checks while writing and are left out. Save as module is refused, with a list headed "This notebook cannot be saved as a module yet:", when the notebook has a section break ("Remove the section breaks: a module is one set of names."), any cell with an error or an undefined name ("Cell 3: y is not defined"), or any such cell among its own units ("Unit cell 1: w is not defined"; also shown under the module in the Modules dialog). A notebook that uses modules records their names as the new module's **requires**.
- **Identity and version.** The first Save as module asks for a name (letters, digits and `-`, starting with a letter) and gives the module a random hidden **id** (32 hex digits), never shown or typed. The id is the module's identity: two authors' `physics101` are different modules, and copies replace each other only within one id. The version is a whole number set by the app: one more than the higher of the notebook's last version and the installed copy of the same module, so saving again from an older copy of the source never reuses a number. The notebook remembers the name, id and version. Each Save as module writes `<name>.smmod` (JSON, `format: "semantic-math-module"`, format version 1) and installs it in the author's library.
- **Using modules: Settings › Modules…, also opened by Use module… on the toolbar.** The notebook's modules are listed in order with their version and source (`installed`, `from URL` or `embedded`), and can be reordered (↑ ↓) and removed (✕). Add from library, from a file (which also installs it) or from a URL (kept with the notebook). A notebook uses at most one module of each name ("This notebook already uses a module named physics101."). Problems are shown in the dialog, once, under their module: a name two modules define ("g is also defined by si-extras; physics101's g is used"), a required module missing or listed below ("physics101 requires si-extras, which is not listed above it"), and module cells that fail to evaluate. The library on this browser lists installed modules, with Install from file… and Remove from library; a newer installed version of the same module is never replaced by an older one ("A newer physics101 (v5) is already installed."), and another module of the same name is refused ("A different module named physics101 is already installed.").
- **Which copy is used.** Every notebook embeds a copy of each module it uses, so it stays one self-contained file. When a notebook is opened or restored, each module is taken from the newest of: its URL's copy (fetched in the background; the notebook re-evaluates if it brings a newer one), the installed copy and the embedded copy; only copies with the module's id count. The embedded copy is then replaced, which leaves the notebook unsaved. The status line says "This notebook used physics101 v4; v5 is now used. Results may differ." when the version changes, "physics101 could not be loaded from its URL; the copy saved in this notebook (v4) is used." when a URL fails, and "Two different copies of physics101 v5 exist; the installed one is used." when copies of one version differ (compared by contents). Removing a module from the library never breaks a notebook. There is no signing: a hand-edited module is its editor's responsibility.
- **Names and precedence**, lowest to highest: core units (never overridable, D011); default units (D031); each module's units and definitions in list order (a later module wins); the notebook's own unit changes (D031); the notebook's own cells, per section. Module names appear directly (no `physics101.g`: `.` is a label, D009) in every section, as if defined at its top, and every section starts from the unmodified modules (D029). A module constant named like a default unit wins over it (`g` for gravity; gram stays `gram`). An edit of a unit counts at the level of the layer that made it: the notebook's edit of default `g` wins over a module's `g`. Module units join the unit table, are upright, and appear in the Units dialog marked "from physics101", where a notebook can edit or delete them like defaults.
- **Evaluation.** Modules are evaluated once whenever the module list, a module or the notebook's units change: in order, each with the core, the default units, the units of the modules up to it and the definitions of the modules above it, never with the notebook's own unit changes.
- **Module functions keep their module's values.** Every module definition is also bound under a private name `p_<module>__<name>` (students cannot type `_` inside a name, so it never meets a marked student name, D028); module function bodies refer only to private names (their module's, earlier modules', and the table units they use, bound with the values the module was evaluated with). So `weight(m):m*g` in physics101 always uses physics101's `g`, even after a section defines its own `g`, `s` or `kg`.
- **Overrides of any kind:** a section may redefine a module name as a variable or a function, with any number of parameters. D026 counts only the notebook's own definitions. D032 warns when the name was used above in the section, and D027 still applies to the notebook's own functions: a module name (constant or function) or table unit that a notebook function above uses or calls cannot be redefined below it, as a variable or as a function.

**Reason:**  
Project owner's direction (2026-12-02): instructors, or any user, give a course or discipline its constants, functions and units once, and every notebook using them gets later corrections, without a server. Embedded copy, library and optional URL were chosen so that notebooks stay self-contained and work offline while updates still propagate. Discipline constants and functions belong in modules, units may too. Module definitions must be overridable, module functions must use their module's values, and each section starts from the unmodified modules. The hidden id (owner, 2026-12-02) keeps two authors' modules with the same name apart; "If students modify a module, that's on them."

**Evidence / context:**  
Design `docs/superpowers/specs/2026-12-02-modules-design.md`; plan `docs/superpowers/plans/2026-12-02-modules.md`. Code: `app/src/eval/modules.ts` (evaluation, private names, precedence), `app/src/notebook/module-file.ts` (file, Save as module rules), `app/src/notebook/resolve-modules.ts`, `app/src/platform/module-library.ts` (local storage key `smnb.modules`), `app/src/ui/modules-dialog.ts`. Tests: `app/test/modules.test.ts`, `module-file.test.ts`, `resolve-modules.test.ts`, `app/e2e/modules.test.ts`, `modules-url.test.ts`.

**Alternatives considered:**  
- Substituting values into module function bodies when loading: awkward for functions that call each other.
- A separate engine per module: full isolation, but values cannot pass between engines directly.
- Qualified names (`physics101.g`): `.` already means a label.
- Identity by name only: another author's module of the same name would silently replace a notebook's module.
- A content hash as the identity: it changes with every edit, so versions of one module could not be compared; contents are compared only between copies of one version.
- A server or registry: not wanted (owner).

**Revisit if:**  
Instructors need updates to reach students who do nothing (that needs a server), modules need sections or results, or name clashes between modules become common enough to need qualified names.

---

### D034 — A function that does not use one of its parameters gets a warning (decided; implemented)

**Decision:**  
A function definition whose body does not use one of its parameters shows a warning, one per parameter, and the function is still defined: "weight does not use its parameter m". Separately, the name a cell defines is always drawn as a variable in its read-only view, even where it was a table unit until that cell (`g:9.81*m/s^2` shows an italic g; D031 says the override applies from that cell down).

**Reason:**  
Project owner's choice (2026-12-02), after a trial where `weight(m):mg` silently meant milligram (`mg` is one name, and a default unit symbol) and `weight(2*kg)=` showed 1×10⁻⁶·kg. A function that ignores a parameter is almost always a typo in its body, and the warning catches this trap and others like it without flagging intended unit names elsewhere (`ms`, `cm`).

**Evidence / context:**  
`app/src/eval/evaluate.ts` (diagnostic `unused-parameter`; the upright predicate excludes the cell's target); tests in `app/test/functions-eval.test.ts` and `app/test/upright.test.ts`.

**Alternatives considered:**  
- Warning when a unit name is spelled by names defined here (`mg` with `m` and `g` defined): catches the trap outside functions too, but is noisy for intended units such as `ms` and `mm`.

**Revisit if:**  
Students meet the same trap outside functions (`F:mg`), or intentionally unused parameters become common.

---

### D035 — Labels may contain digits; a backslash command ends at the first non-letter; messages show Greek letters (decided; implemented; extends D009)

**Decision:**  
- **Labels:** any run of letters and digits after `.` (directly after a name or a Greek letter) is a label: `\rho.0`, `X.12`, `T.2b`, `v.max`. ~~A label of digits only is the same name as that numbered subscript (`\rho.0` is `\rho_0`, both shown ρ₀); a label with a letter in it can never meet an index.~~ **SUPERSEDED by D038 (2026-12-03):** a label is always a different name from an indexed element; `\rho.0` is a name, `\rho_0` is element 0 of the vector ρ.
- **Backslash commands** end, as in TeX, at the first key that is not a letter: `\rho(` gives ρ followed by "(", and `.`, `_`, `:`, digits and operators work the same way. Space and Enter end it as before; `{` stays part of the command (`\mathbf{…}`).
- **Messages** spell Greek names with Greek letters (ρ, Δt, π_1), never backslash commands.

**Reason:**  
Project owner's trial (2026-12-02): `\rho.0` (ρ with the label 0, a baseline value rather than the first of a series) was read as ρ times .0, and the cell got a misleading recursion error that also showed `\rho`; and typing `\rho(Z):…` without a space after `\rho` put every following key into the command, so editing a cell that starts with a Greek letter seemed erratic. The owner asked for any string after `.` to be a label; an all-digit label equals the numbered subscript because both are drawn the same, and two names that look identical would invite "not defined" under a visible ρ₀ (Claude's recommendation, accepted).

**Evidence / context:**  
`app/src/lang/lexer.ts` (label after a name or Greek letter), `app/src/lang/names.ts` (`displayName` with Greek letters; `sourceName` keeps the typed spelling for the unit table's keys), `app/src/lang/upright.ts`, `app/src/ui/cell-view.ts` (`endCommand`). Tests in `app/test/names.test.ts`, `evaluate.test.ts` and `app/e2e/keys.test.ts`. After `_`, MathLive keeps typing in the subscript until →, for Greek and Latin alike (unchanged).

**Alternatives considered:**  
- A digit label as a different name from the numbered subscript: matches the reading "0 is part of the symbol", but both look like ρ₀.
- Keeping `_0` as the only way, with a clearer error for `\rho.0`.

**Revisit if:**  
Students need a label and an index on the same name, or a command that takes arguments other than with `{`.

---

### D036 — A result's unit is chosen from its dimension: one listed named unit, else SI base units (decided; implemented; refines D006)

**Decision:**  
- A result shown with `=` (and the unit left over after a requested display unit, D015) is shown in a unit chosen from its dimension, not in the unit the engine returns.
- If the dimension is exactly that of one of N, J, W, Pa, C, V, Ω, F, Wb, T or H, that unit is shown: `kg·m/s²` → N, `N·m` → J.
- Otherwise the result is shown in SI base units, in the order kg, m, s, A, K, mol, cd: `kg/m³`, `m/s²` (never N/kg), `m²/s²`, `1/s`, `kg/s³` for W/m², `m²/(s²·K)` for J/(kg·K). Gy, Sv, Bq and Hz are never chosen.
- The value is unchanged (every engine unit is coherent SI). Any other unit can be asked for by writing it after `=` (D015): `F=W/m^2`.

**Reason:**  
Project owner's trial (2026-12-02): the ideal-gas density came out as `1.161·Pa/Gy`, because the engine names every m²/s² result a gray (F038), so a speed squared or R·T reads as a radiation dose. Of three options (ban Gy and Sv only; choose from the dimension; also allow a named unit mixed with base units when shorter), the owner chose this one: a predictable rule matters more for students than the occasional less tidy unit.

**Evidence / context:**  
F038, F002. `app/src/eval/units.ts` (`displayUnit`, `resultUnitLatex`), `app/src/eval/evaluate.ts` (`inUnitsLatex`). Tests in `app/test/units.test.ts` and `app/test/evaluate.test.ts`.

**Alternatives considered:**  
- Replace only Gy and Sv by base units: `Pa·s²/m²` for the density, correct but odd.
- Also allow one named unit times base units when shorter (W/m², J/(kg·K)): reads better more often, but the winner is harder to predict, and accelerations would show as N/kg.

**Revisit if:**  
Students find base units unreadable for common quantities (fluxes, specific heats); a per-notebook preferred-units setting could come with the settings menu.

---

### D037 — `#` starts a comment that runs to the end of a math cell (decided; implemented)

**Decision:**  
- In a math cell, `#` starts a comment that runs to the end of the cell, as in Python. Typing `#` inserts `\#` and switches the field to text mode, so spaces and plain letters work; the source is `x\coloneq2\#\text{ initial value}`. The comment is part of the cell's source: the file format does not change, and the comment moves, copies and is deleted with its cell.
- Only the math before `\#` is evaluated (the lexer stops there). A cell holding only a comment is allowed and shows no message. `\#` inside a group (only possible by pasting) is an error.
- `#` typed anywhere in the math goes to the end of the cell: it starts the comment there, or moves into the comment the cell already has. A comment is never inside a fraction or subscript.
- The read-only view shows the comment as plain text, starting at a fixed column (24rem) to the right of the math, or further right when the math is wider, and wrapping; on a narrow screen it moves below. While a cell is edited, its comment shows inline after `#`. MathLive's text escapes are shown as typed (`\_` as `_`, `\textasciicircum` as `^`); a `$` typed in a comment is dropped by MathLive.

**Reason:**  
Owner's request (TODO, 2026-12-02): short comments to the right of math, as in Mathcad worksheets. The owner proposed `#` as in Python, with the comment stored in the cell and evaluation stopping at it (2026-12-03), over a separate comment field. Moving `#` to the end of the cell is Claude's call, so a comment never ends up inside a structure.

**Evidence / context:**  
Probe (2026-12-03): MathLive stores a typed `#` as `\#` and, in math mode, drops spaces and italicises the words after it; in text mode it writes `\text{…}` with escapes. `app/src/lang/comment.ts`, `app/src/lang/lexer.ts`, `app/src/eval/evaluate.ts` (`CellResult.comment`), `app/src/ui/cell-view.ts` (`startComment`). Tests in `app/test/comment.test.ts`, `evaluate.test.ts` and `app/e2e/comments.test.ts`. Design: `docs/superpowers/specs/2026-12-03-comments-design.md`.

**Alternatives considered:**  
- A separate comment field beside the math: its own keys and focus; the owner preferred the comment in the source.
- A key to leave the comment and return to math (comments in the middle of a cell): more to learn, little use.

**Revisit if:**  
Students want math or Markdown in comments, or comments in the middle of a cell.

---

### D039 — `linspace`, functions applied element by element, and `plot(x, y1, …)` in a math cell (decided; implemented; supersedes D038's "functions of vectors" limit)

**Decision:**  
- **`linspace(a, b, n)`**: n evenly spaced values from a to b, both included, as a column vector; `linspace(a, b)` gives 50 (numpy's meaning). The ends may be quantities of one dimension. n is a whole number from 2 to 10000. Named `linspace`, not `range`, so that Python's excluded stop cannot confuse (owner).
- **Functions of vectors.** A built-in one-argument function (sin … tanh, exp, ln, log, √) or a user function called with a vector or matrix argument is applied element by element; scalar arguments are the same for every element; vector arguments must have the same length; the elements of the result must share one unit. An element whose value is not a real number (ln 0, √−1, 1/0) is NaN, as in numpy (owner): the cell gets a diagnostic naming the first such element ("ln(x) is not a real number for x_1 = 0 (1 element is NaN)"); with no real element at all it is an error. Units in a function's argument are still an error. A function *definition* whose body uses a whole vector is still not supported ("a function's definition cannot use a whole vector or matrix yet; a function can be called with one"); NaN carried from a vector above is reported only where it was made; `x^2` of a vector is still not supported (`g(t):=t^2`, then `g(x)`).
- **`plot(x, y1, y2, …, xlabel="…", ylabel="…", title="…")`** is a whole math cell (owner: a command, not a new cell type; several curves as further arguments). Each argument is a vector expression of equal length; the curves share one unit (no second axis). Keyword labels are text typed between `"` and `"`; the quote marks stay visible in the cell, as a programmer expects (owner), and are stored inside the text (`\text{"Time (s)"}`); the label is shown on the chart exactly as typed, without them; without a keyword, a label is the expression as typed plus its unit, `t (s)` (owner: flexibility over automatic units). Text is allowed only as a plot label. A legend names the curves when there are two or more.
- **Drawing** (Claude's calls): SVG drawn by the app; round 1-2-5 ticks; points joined in order; a NaN point is skipped and breaks the line (owner, as matplotlib); six colours from the dataviz reference palette with a dash pattern each; the chart is as wide as the cell. While a plot cell is being edited into an error, the last chart stays, dimmed; it goes when the cell is left with the error.
- **Scheduling** (Claude's call): evaluation is still a full replay (D001), but if the last evaluation took 50 ms or more, typing waits for a 150 ms pause before the next one.

**Reason:**  
Project owner, 2026-12-03: homework plots both measured data and functions; two vectors cover both once functions apply to vectors; `linspace` avoids the range-stop question; labels must be free text because the unit shown is often not the data's SI unit (`plot(t/minute, v, xlabel="Time (min)")`).

**Evidence / context:**  
F040, F041. Design: `docs/superpowers/specs/2026-12-03-plots-design.md`; plan: `docs/superpowers/plans/2026-12-03-plots.md`. Code: `app/src/eval/arrays.ts` (`linspace`, element-wise calls), `app/src/eval/plot.ts`, `app/src/lang/cell.ts` (`plot` cells), `app/src/lang/lexer.ts` (text token), `app/src/ui/plot-view.ts`, `app/src/ui/ticks.ts`, `app/src/ui/scheduler.ts`. Tests: `app/test/linspace.test.ts`, `elementwise.test.ts`, `plot-parse.test.ts`, `plot-eval.test.ts`, `ticks.test.ts`, `scheduler.test.ts`, `app/e2e/plots.test.ts`.

**Alternatives considered:**  
- A Plot cell type with boxes beside the axes (Mathcad style): its own editor and file form; could later be another way to enter the same command.
- Plotting a function over an interval: cannot plot discrete data.
- `range` with Python's excluded stop; the unit added to a typed label; an error for a non-real element (rather than NaN).

**Revisit if:**  
Students try `x^2` on a vector often (element-wise operators), want `arange`, `xunit=`, legend names, markers for data, log axes or axis limits; or a dark theme arrives (curve colours are tokens with light values only).

---

### D038 — Vectors and matrices: one unit per array, `_` is always an index, a per-notebook index origin (decided; implemented; supersedes parts of D009 and D035)

**Decision:**  
- **Values.** A vector is a column (n×1); a matrix is r×c; a 1×n matrix is a row vector. Every element has the same dimension: elements are entered as numbers (`[3, 4]·m`) or as quantities that all have the same dimension (`[1 m, 20 cm]` is `[1, 0.2]·m`); a plain 0 fits any unit. Mixed dimensions are an error ("units do not match: m and s").
- **Entry.** MathLive's matrix template: Ctrl+M inserts a two-element column vector, Alt+Enter adds a row, Alt+Tab a column; the cell menu's Insert Matrix and its row and column items are offered. Ctrl+8 inserts × (Mathcad's cross product key). The virtual keyboard's 123 tab has a column of vector keys: |□|, ×, □ᵀ and a two-element column vector (owner's request, 2026-12-03). `pmatrix`, `bmatrix` and `matrix` are accepted; other environments are not yet.
- **`_` is always an index** into a vector or matrix, never part of a name: `x_2`, `x_j`, `x_{j+1}`; `M_{i,j}` for a matrix. Indices are evaluated when the cell is parsed (as D009). `x_2=` shows an element; `x_2:5` replaces one element of an existing vector (its units must match), which is a redefinition of `x` (D027, D032). A subscript on something that is not a vector or matrix says what to write instead ("x is not a vector or matrix; for a name with a subscript, use x.2"). Labels (`x.abs`, `\rho.0`) are names, always different from indexed elements.
- **Index origin** is a per-notebook setting, saved in the file only when 0: Settings › "Indices start at 1/0" switches it. Messages state the origin ("x has 3 elements, numbered from 1; x_5 does not exist").
- **Operations:** `+`, `−`, negation; multiplying or dividing by a number or a scalar quantity; `x·y` of two vectors is the dot product; `A·B`, `A·x`, `x^T·A` matrix products (a 1×1 result is a scalar); `x×y` the cross product of two 3-vectors; `|x|` and `‖x‖` the length; `|M|` and `det(M)` the determinant; `x^T` (also `x^{\top}`) the transpose — only in an expression that uses a vector or matrix; elsewhere `2^T` is a power of the name or unit T; `M^{-1}` the inverse, so `M^{-1}·b` solves a linear system. Units follow (det of an n×n matrix in m is in mⁿ). Anything else on an array is an error ("this operation is not supported for vectors and matrices yet").
- **Display:** a `pmatrix` of numbers (D020) followed by the unit chosen from the dimension (D036). `x=cm` and the bold `=` work as for scalars.
- **Not yet:** ~~user functions taking or using whole arrays ("functions of vectors and matrices are not supported yet"; elements are fine), element-wise functions~~ (SUPERSEDED by D039: functions apply element by element; definitions using whole arrays are still not supported), slicing, ~~ranges~~ (`linspace`, D039), arrays in modules (Save as module… refuses them), mixed units.

**Reason:**  
Project owner, 2026-12-03: homework needs vectors and small matrices; elements are pure numbers times one unit for the whole object; `_` should always mean an index; the index origin is a setting, 1 by default, because a series' constant term is often numbered 0. The engine cannot compute arrays with units (F039), so the app evaluates array expressions itself on the raw parse, keeping SI magnitudes and the dimension; scalar parts still go to the engine. Ctrl+M, the messages and the deferred list are Claude's calls.

**Evidence / context:**  
F039. Design: `docs/superpowers/specs/2026-12-03-vectors-design.md`; plan (with review amendments): `docs/superpowers/plans/2026-12-03-vectors.md`. Code: `app/src/eval/arrays.ts`, `app/src/lang/lexer.ts` (matrix tokens), `app/src/lang/names.ts` (`elementOf`, `elementSymbol`, `__i` encoding, transpose T, `det`), `app/src/lang/cell.ts` (array sides keep the raw parse with `\times` as `\star`), `app/src/eval/evaluate.ts`, `app/src/eval/units.ts` (dimension helpers). Tests: `app/test/arrays.test.ts`, `vectors.test.ts`, `app/e2e/vectors.test.ts`.

**Alternatives considered:**  
- Elements with different units: needed for state vectors and mixed-unit linear systems, which are rarer in homework; the engine supports neither form, so it would be the app's own work either way.
- `x_2` as a separate name (D009 before): conflicts with indexing.
- Binding vectors in the engine as plain matrices and computing units in a second pass: two evaluations that must agree, and the engine's canonical form reorders matrix products.

**Revisit if:**  
Students need slicing, ranges (plots will), functions of vectors, vectors in modules or mixed units. On Windows and Linux, Alt+Tab belongs to the operating system: a column is added there from the cell menu (Insert Matrix, or Add Column After inside a matrix).

---

### D040 — The app is named Parhelion, MIT licensed, branded for Sundog Publishing, and deployed as a static site (decided; implemented)

**Decision:**  
- **Name.** The app is **Parhelion** (the scientific name of a sundog), presented as "Parhelion by Sundog Publishing". The header shows the name and version at the left and Sundog Publishing's mark at the right, linking to sundogpublishing.com; the words "Sundog Publishing" beside the mark are shown only on wide windows. Below the last cell a colophon reads "Parhelion *version* · © Sundog Publishing, LLC · sundogpublishing.com". Branding lives in the page, never in notebook files.
- **Printing.** A print stylesheet prints the notebook alone: no header, dialogs or "+ cell", no math-field controls, the colophon as the last line. Before printing, the cell being edited is left, so it prints as its result view (D021).
- **License.** The code is MIT licensed, copyright Sundog Publishing, LLC (`LICENSE`). "Sundog Publishing" and its logo are trademarks and are excluded (`app/web/brand/NOTICE.md`, README). The logo files are the owner's SVG (`sundog-publishing-logo.svg`) and, for small sizes, `sundog-publishing-mark.svg`: the same drawing without its lettering (which cannot be read at header size) and with its lines thickened by a 20-unit stroke, because the halo's original lines (about 6 units in 1024) vanish below 40 pixels (owner, 2026-12-03). The halo is open at the bottom by design; in the full logo the lettering fills the gap. Brand blue `#0066B3`, brand font Verdana (the owner's brand notes).
- **Build.** `scripts/build.mjs` copies MathLive's stylesheet and fonts into `vendor/` next to the page, in development (`web/vendor/`) and release builds alike, and the page refers to them by relative paths (`fontsDirectory` is resolved against the page). The page therefore never refers to `node_modules` and works at a site's root or under a path. `npm run release` writes a minified, self-contained `app/release/` whose script name carries a content hash.
- **Deployment.** The release folder is served as static files by Caddy on the owner's VPS (sdplearning.com, HTTPS from Let's Encrypt). The VPS pulls from GitHub and runs `deploy/deploy.sh` (pull, `npm ci`, unit tests, release build, rsync into `/var/www/parhelion` keeping the old version whole until the new one is complete). `deploy/Caddyfile.example` caches the hashed script for a year, `vendor/` and `brand/` for a week, and the page not at all. Steps are in `docs/deploying.md`.

**Reason:**  
Owner's direction (2026-12-03): MIT licensing, visible but unobtrusive Sundog Publishing branding, the name and version in the header or footer, deployment from GitHub to the existing Ubuntu VPS with Caddy. The name was checked against the USPTO (only a wine mark) and the EUIPO (a lamp maker's word mark covering warning-beacon lamps; a solar company's figurative "PARHELION ENERGY" whose classes 41 and 42 are solar education and software services), and judged clear by the owner; tying it to the trademarked Sundog Publishing wordmark adds distance. The printed colophon carries the branding into work students hand in. Copying the vendor files in both builds keeps development and production on the same paths, so a path error shows up in the end-to-end tests.

**Evidence / context:**  
Release build checked in Chrome (no failed requests or console errors; header at 900 and 1300 pixels; print to PDF). Minified script ≈5.1 MB, ≈1.5 MB gzipped. Unit and end-to-end tests pass on the development build with the new paths.

**Alternatives considered:**  
- "Sundog Notebook": clearest and protected by the trademark, but merges the product into the company name.
- Building on the owner's computer and copying with rsync: no Node on the server, but deployment would not come from git.
- Building with GitHub Actions: cleanest, more setup than needed now.
- Branding inside notebook files: notebooks are the users' own data.

**Revisit if:**  
The app needs offline loading (a service worker), a second deployment target, or the EU becomes a commercial market for Sundog (then have a trademark attorney confirm the name).

---

### D041 — Notebooks open from a link, `?open=<path or URL>` (decided; implemented)

**Decision:**  
- **Links.** `https://parhelion.sdplearning.com/?open=help/plotting.smnb` opens a notebook on the Parhelion site; `?open=https://coursesite.edu/physics101/hw3.smnb` one on another site, where that site lets browsers read it. The browser fetches the file itself; the Parhelion server never sees it, and stays a static site (D040).
- **A copy.** The notebook opens as Open would (a module too), titled with its file name and with no file handle, so the first Save asks where to put it on the user's computer. The address keeps `?open=`, so it can be copied and shared.
- **Autosave.** A tab started from a link restores its own unsaved work only if that work was made under the same link (a reload); work from another link or a plain start in the same tab is moved aside for the next plain start to adopt, and the new link opens. It never adopts work left by a closed tab, which stays for the next plain start (`AutosaveStore.load({ adopt: false, link })`; entries record the tab's link). The cells take no input while the file arrives ("Opening hw3.smnb…"); if another notebook is opened, or this one changes, meanwhile, the link is not applied ("hw3.smnb was not opened: this tab's notebook changed while it was arriving."). A site that has not answered in 30 s is reported as refusing (Parhelion's own site: unreachable).
- **Failures** get a dialog that says whose problem it is: another site that does not let browsers read the file ("coursesite.edu does not allow this notebook to be opened directly from a link. This is a setting of that website, not a problem with Parhelion."), with a link to the file and an Open… button; an HTTP error; not a notebook; a newer format; offline; Parhelion's own site unreachable; too large; a link that is not one Parhelion opens. Copy in `app/src/platform/open-link.ts`.
- **Safety.** A link puts someone else's content under the Parhelion address in one click, so: only `https:` URLs and paths on the Parhelion site (`http:` only when the page itself is `http:`, in development); no cookies sent to other sites; 20 MB at most; a notebook from another site shows "Opened from coursesite.edu" under the header until it is saved, replaced, or New; and MathLive's `\htmlStyle`, `\cssId`, `\class` and `\htmlData` draw only their content wherever math is drawn: math-fields, plot labels and legends, Markdown, and the Units dialog (F042, `app/src/notebook/safe-latex.ts`).
- **Hosting.** Help notebooks ship in the build. Other notebooks never go in `/var/www/parhelion` (each deploy replaces it); the owner's own exercises live on `sdplearning.com`, which needs an `Access-Control-Allow-Origin` header for their folder (`docs/deploying.md`).

**Reason:**  
Owner's direction (2026-12-03): opening a prepared notebook took three steps (download it, open Parhelion, Open the file); it should take one click, for instructors' exercises, a book's exercises, and the help notebooks to come. The owner chose links to any site that allows it over links to the Parhelion site only, and asked that a refusal make plain the problem lies with the other site.

**Evidence / context:**  
Unit tests `app/test/open-link.test.ts`; end-to-end `app/e2e/open-link.test.ts` (each kind of failure, reload, closed-tab work, a slow fetch, a module link, F042). F042 for the styling commands. Design `docs/superpowers/specs/2026-12-03-open-by-link-design.md`; plan `docs/superpowers/plans/2026-12-03-open-by-link.md`.

**Alternatives considered:**  
- A relay on the Parhelion server that fetches files for the browser: avoids refusals, but makes the site a service, needs limits against being an open relay, lets the server see what people open, and still cannot read files behind a course-site login.
- Links to the Parhelion site only: simplest, but instructors could not link to their own files.
- A list of approved hosts, or signed notebooks: would defeat instructors hosting their own files, or add much complexity for little protection.

**Revisit if:**  
Instructors keep meeting hosts that refuse; accounts or a server arrive (Phase 8); or Markdown images from other sites (which let that site see who opened a notebook, as with Open) become a concern.

---

### D042 — Help is a set of notebooks, opened from a Help menu; Restore original (decided; implemented)

**Decision:**  
- **Help is notebooks.** Parhelion's only published documentation: a tour (`tour`) and one reference notebook per top-level topic (math entry, units, functions, sections, text cells, vectors and matrices, plotting, files and modules, keyboard shortcuts, messages), and About. Each feature is explained, shown working, then followed by a **Try this**: an instruction and a math cell to change or type into. Some cells show an error on purpose, to teach the message.
- **Help menu.** In the header, after Settings; each item opens its page by link (`?open=help/<page>.smnb`, D041) in a new tab, so the reader's own notebook is never touched. The list is `HELP_PAGES` in `app/src/help/pages.ts`; links between pages are Markdown links `?open=help/<page>.smnb`.
- **Restore original.** A header button, shown while the tab holds the notebook its link opened (including this tab's unsaved work on it, restored after a reload); hidden after New or Open and on a plain start. It applies to any notebook opened by a link. If the notebook has changed it asks "Discard your changes and restore the original?", then fetches the link again; a failure shows the link's failure dialog and leaves the notebook as it was. Reload still keeps the reader's edits (D041).
- **Sources.** Each page is `app/help-src/<page>.md` in a line-based format (`%% markdown`, `%% raw`, `%% math` one cell per line, `%% expect` for cells that show a problem on purpose, `%% try` for an empty cell, `%% section <title>`, `%% page origin=0`), converted by `app/scripts/help.mjs` during the build into `web/help/` and `release/help/` (not committed). `help.mjs --from <file.smnb>` converts a notebook back, marking the cells that show a problem.
- **Checks.** Unit: every listed page has a source and the reverse; only `%% expect` cells show an error or warning, and each of them does; links name existing pages. End-to-end: the Help menu, Restore original, and every page opened in the editor with each math source kept exactly by MathLive.

**Reason:**  
Owner's direction (2026-12-03): the help notebooks are the sole documentation, for students and instructors new to Parhelion and for anyone who has forgotten a seldom-used command; a short tour and a comprehensive reference by top-level category; "try this" at the point each feature is introduced; edits never affect the server copy, and the original can be restored. The owner chose an explicit Restore original over making reload discard edits, and left the authoring method to Claude, asking for a reverse converter if sources are the authority.

**Evidence / context:**  
Design `docs/superpowers/specs/2026-12-03-help-notebooks-design.md`; plan `docs/superpowers/plans/2026-12-03-help-notebooks.md`. Tests `app/test/help-source.test.ts`, `app/test/help-pages.test.ts`, `app/e2e/help.test.ts`. Writing the pages found F043.

**Alternatives considered:**  
- Help pages never autosaved, so a reload restores the original: simpler, but one stray reload discards the reader's experiments.
- Writing the notebook JSON directly: no tooling, but math is escaped LaTeX inside JSON strings, hard to review.
- Typing each page into Parhelion: what readers see, but authored through browser automation, and stored as JSON anyway.

**Revisit if:**  
Readers need search across help, help needs pictures (the format has no attachments), or the cell language changes faster than the pages can follow (the checks fail first).

---

### D043 — Math is drawn at the text's size; plots scale with it (decided; implemented)

**Decision:**  
- Math cells (edit field and result view) use the page text's size (15px), the same as a Markdown cell's text and math.
- A plot's title, axis labels and legend are also at the text's size, and its tick numbers 12.5px. The frame is three quarters of the cell's width, with the same height-to-width ratio as before, so text and frame keep their proportion. The chart is only as wide as its frame.
- Readers who want everything larger use the browser's zoom, which scales all of it uniformly.

**Reason:**  
The owner found the contrast between 20px math cells and 15px Markdown cells ugly (F047), and math cells already take a disproportionate share of the page. The plot labels had been made large to suit the frame; the owner asked that the frame shrink in proportion with the labels rather than keep labels large.

**Evidence / context:**  
F047. Owner's choice, 2026-12-03. Implemented in `app/web/index.html` and `app/src/ui/plot-view.ts`.

**Alternatives considered:**  
- Raise Markdown math to the math cells' size: math the same everywhere, but it stands out from the sentence around it.
- Math cells slightly larger than the text (about 17–18px): the conventional worksheet look, but still a visible mismatch.

**Revisit if:**  
Students find math cells hard to read or to click into at this size, or a setting for the math size is wanted.

---

### D044 — Desktops and tablets are supported; the virtual keyboard has letters (decided; implemented)

**Decision:**  
- Parhelion is meant for desktops, laptops and tablets. Phones are not a target, and nothing is done to block them.
- MathLive's virtual keyboard offers the app's numeric layout, MathLive's full letter layout (`'alphabetic'`) and its Greek layout, so a tablet without a hardware keyboard can type names, units and functions.
- The toolbar wraps onto a second row on a narrow screen, so no button is off the edge.

**Reason:**  
The owner found the app unusable on a phone: the keyboard had only digits and Greek letters (raised 2026-12-04). Few students would do homework on a phone, and college STEM students almost always have a computer; tablets are the intermediate case, and the owner judged that a full virtual keyboard satisfies them. At a portrait tablet's width (820px) the Help button sat past the right edge.

**Evidence / context:**  
Owner's choice, 2026-12-04. Letter layout checked in Chromium at 820px; the Help button measured at 824–876px in an 820px window before the toolbar wrapped. Not yet tried on a real tablet. Implemented in `app/src/ui/menu.ts` and `app/web/index.html`; test "the virtual keyboard has the notebook layout, letters and Greek letters (D044)" in `app/e2e/menu.test.ts`.

**Alternatives considered:**  
- Desktop only, with a notice on small touch screens: simpler, but tablets are close to usable.
- Full phone support: the `"` text switch (F040), moving between cells, dialogs, plots and comments at phone width and touch selection would all need work and device testing.

**Revisit if:**  
Students report using phones, or testing on a real tablet finds problems (touch selection, the keyboard covering the cell being edited, dialogs).

---

### D045 — Space marks a widening group that `/` and `^` take (decided; implemented)

**Decision:**  
In a math cell, Space marks the group just left of the caret, and each further Space a larger one: the operand (a name with its label, power or subscript; a number; a call such as `sin(t)`; parentheses, a fraction, a root, a matrix), then its product, then the terms back to `:=`, `=`, the bold comparison or a comma, then the enclosing group as a whole and outward from it. A press past the widest group drops the mark and puts the caret back. The mark is MathLive's selection. With a group marked, `/` makes it the numerator (MathLive's own `/`), `^` makes it the base of a power (in parentheses when it is more than one operand), Backspace and Delete remove it, Esc and ← drop the mark, and any other key types after it. Chords (Ctrl, Cmd, Alt) leave the mark alone. Space in text (comments, plot labels) and while a `\` command name is typed is unchanged (D035).

**Reason:**  
`/` took only the last factor, so `a·b` on top needed cutting and pasting, worse for nested fractions (F048). The owner asked for Mathcad's way: a key that grows the "editing lines" one group at a time, with a visible mark. Space was the owner's choice: it did nothing in a math cell, and → already leaves a group and moves between cells.

**Evidence / context:**  
F048; probes of 2026-12-04 (MathLive 0.111.0): MathLive's own selection commands step by characters and split `sin` into letters, so the groups are found on the cell language's tokens (`app/src/lang/scope.ts`); offsets inside an atom (a fraction's parts, the parts of `:=`) read as plausible text, so a start must rebuild the group with the text before it. Implemented in `app/src/ui/scope-key.ts`; tests in `app/test/scope.test.ts` and `app/e2e/scope-key.test.ts`. Design: `docs/superpowers/specs/2026-12-04-scope-key-design.md`. Owner's choice, 2026-12-04.

**Alternatives considered:**  
- → (owner's first idea): it already leaves a group and, at the end of a cell, moves to the next cell.
- A chord such as Ctrl+Space: harder to find and to press repeatedly; some systems switch input language with it.
- A Mathcad-style box drawn by the app: more code; the selection already shows exactly what will be taken.

**Revisit if:**  
The highlight is too faint for students to notice, students want to mark to the right of the caret (Mathcad's Insert key), or `√` and `_` should take the mark too.

---

### D021 — Results are shown in a read-only view, never written into the editable field (decided; refines D012)

**Decision:**  
The editable field of a cell only ever contains the cell's source. The value after `=` is rendered in a separate read-only element. *(Extended 2026-12-02: every valid math cell, definitions and expressions included, has this read-only view while it is not edited, showing named subscripts as labels (D009) and units upright (D031); a cell with an error shows its source as typed.)* While a display cell is not being edited, that view stands in for the field; focusing the cell (click, Tab, or arriving from another cell) shows the editable source. No code path writes a computed result into the editable field.

**Reason:**  
F030: writing results into the field let an ordinary Cmd+Z put the result into the stored source, which silently changed the cell's meaning (`2·3=` became a display-unit request `2·3=6`) and was saved. Keeping results out of the field also fixes copying an unfocused cell (F021).

**Evidence / context:**  
F030, F031; probe 50. Implemented in `phase0/sandbox/main.js` and `index.html` (an `.edit` and a read-only `.view` math-field per cell). Owner's choice; confirmed by the owner's hands-on trial in Chrome (2026-11-30).

**Alternatives considered:**  
- Keep the in-field swap and strip it from MathLive's undo history and input events: depends on MathLive internals we do not control (F021).
- Result purely beside the field: does not work for display-unit cells (`A=centimeter^2`), where the number belongs between `=` and the unit.

**Revisit if:**  
The owner's trial or student testing shows focus or layout problems with the view/field switch, or a later MathLive version offers a supported way to show non-editable content inside a field.

---

_No change to the core stack (MathLive + Compute Engine, no SymPy, no custom editor, no framework) has been made._
