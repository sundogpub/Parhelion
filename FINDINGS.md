# Findings

This file records empirical findings from prototypes, experiments, library evaluation, testing, and implementation work.

Findings should describe what was actually observed rather than what was merely expected.

These findings may later support entries in `DECISIONS.md`.

## Finding Template

### FXXX — Short finding title

**Question:**  
What was being investigated?

**Test / experiment:**  
Describe what was tested.

**Result:**  
Describe what actually happened.

**Implication:**  
Explain what this result may mean for the project.

**Open questions:**  
Record anything that remains unresolved.

---

## Findings

Environment: mathlive 0.111.0, @cortex-js/compute-engine 0.148.0, Node 25, headless Chromium via Playwright. Code in `phase0/`; probe scripts are cited by number.

### F001 — Compute Engine has a built-in Quantity type; the PROJECT.md example works as written

**Question:** Does the demo notebook (`rho := 1.2 kg/m^3`, `g`, `h`, `p := rho*g*h`, `p`) evaluate with units?

**Test / experiment:** Parse LaTeX with `ce.parse`, `.evaluate()` each cell in order (probes 01, 02, 05).

**Result:** Yes. `\rho := 1.2\,\mathrm{kg/m^3}` parses to `["Assign","rho",["Quantity",1.2,["Divide","kg",["Power","m",3]]]]`. `p := \rho g h` evaluates to `["Quantity",1177.2,"Pa"]`: the engine simplified kg·m⁻¹·s⁻² to Pa on its own. Unit conversion (`UnitConvert`, km→m, atm→Pa, ft→m), compatible addition (`3 m + 2 ft` = `3.6096 m`), `m/m` → dimensionless `3`, and `2 kg · 3 m/s²` = `6 N` all work.

**Implication:** Phase 2 may not need a separate unit engine for basic cases. The unit set is limited (F005).

**Open questions:** Temperature offsets (°C), `psi`, `lbf` (F005).

### F002 — Dimensions are available programmatically, but only via `UnitDimension(<bare unit>)`

**Question:** Can the dimension of a result be inspected?

**Test / experiment:** probes 03, 04.

**Result:** `ce.box(["UnitDimension", unit]).evaluate().json` returns `["List", L, M, T, I, Θ, N, J, angle]` (8 exponents). Pa → `[-1,1,-2,0,0,0,0,0]`; `rho*g/h` → `[-3,1,-2,…]`, i.e. exactly the `M L^-3 T^-2` in PROJECT.md. It works only on a bare unit expression (the second operand of an evaluated `Quantity`); `UnitDimension(Quantity(...))` stays unevaluated. A Quantity has no `.unit`/`.dimension` property; the unit is `result.ops[1]`. Results sometimes keep unsimplified units (`kg/m^3 · m/s^2 / m`); the dimension is still right.

**Implication:** A thin adapter (Quantity → {value, unit, dimension vector}) is enough for Phase 3 instrumentation. Dimension vectors are comparable exactly.

**Open questions:** Whether `UnitDimension` is a documented/stable API (it is in 0.148 but I found it only by inspecting the bundle).

### F003 — The engine does not report dimensional errors; invalid operations silently stay unevaluated

**Question:** What happens on `m + m/s^2`, `m + 2`, `sin(3 m)`, `UnitConvert(m→s)`?

**Test / experiment:** probes 03, 06.

**Result:** `Add` of incompatible quantities, `Add(Quantity, 2)`, and `Sin(Quantity)` return the *unevaluated* expression with no Error node and no diagnostic. Only `UnitConvert(m→s)` returns `["Error","'incompatible-type'"]`. A malformed unit (`\mathrm{m}/\mathrm{s}^2`, see F005) yields `["Quantity","NaN",…]`.

**Implication:** Deterministic dimensional diagnostics (the project's core educational hook) must be written by us. `replay.mjs` detects these crudely (a result that is not a Quantity or number but whose inputs involve quantities → `quantity-op-unevaluated`; NaN → `nan-quantity`). A proper per-operator dimension checker is a Phase 2/4 task.

### F004 — Assignment is lazy in the engine and broken for subscripted names

**Question:** How does `:=` behave, and do definitions persist?

**Test / experiment:** probes 05, 06, 07, 08.

**Result:**
- `:=` (also `\coloneq`) parses to `Assign`; `=` parses to `Equal`; both are distinct from the start. `\gets`, `\leftarrow` do not parse. Definition vs. relation is therefore free.
- Evaluating `Assign` binds the symbol in the engine and it persists across later `parse().evaluate()` calls on the same engine. Separate `ComputeEngine` instances are isolated.
- **Binding is lazy:** `q := \rho h` before `\rho`, `h` exist, then defining them, makes a later `q` evaluate to a correct value. `y := 2x+1; x := 3; y` gives 7. This violates "no forward references" unless we enforce it.
- **`v_0 := 3` does not bind**: the result is `Nothing`, and later `v_0` stays symbolic. The RHS of such an Assign is also left non-canonical (`3 m/s` is not recognised as a Quantity). Text subscripts (`v_{\mathrm{in}}`) do bind. `ce.assign("v_0", value)` works and later `v_0` parses to the symbol `"v_0"`.
- `freeVariables` omits subscripted symbols (`v_0+1` → `[]`).
- Plain multi-letter names are products: `abc := 3` becomes a *function definition* `abc(a,b,c)`. `\mathrm{vel} := …` gives symbol `vel`. `\rho` and `\mathrm{rho}` are the same symbol `rho`.
- A mass symbol `m` and the unit `\mathrm{m}` do not collide (`m := 2 kg; d := 3 m; m d` → `6 kg·m`).

**Implication:** Our replay layer binds eagerly with `ce.assign(name, evaluatedRhs)` after a reference check. This is a thin wrapper, not an engine replacement. See D002.

### F005 — Unit entry is the biggest practical gap: only `\mathrm{…}` or `\text{…}` units parse, and the unit vocabulary is limited

**Question:** How are units entered and recognized?

**Test / experiment:** probes 01, 03, 10, 11, with real keystrokes in MathLive.

**Result:**
- Parse as units: `\mathrm{kg/m^3}`, `\mathrm{kg/m}^3` (what MathLive re-serialises to), `\text{m/s}^2`, `\mathrm{N\cdot m}`, `\mathrm{km/h}`, `kPa`, `mm`, `in`, `ft`, `atm`, `L`, `h`.
- Do **not** work: `\mathrm{kg}/\mathrm{m}^3`, `\mathrm{m}\cdot\mathrm{s}^{-2}`, `\mathrm{N}\cdot\mathrm{m}` (Quantity of NaN, or silent product with symbols), `\mathrm{m\,s^{-2}}` (Error), `\frac{\mathrm{m}}{\mathrm{s}^2}` (unitless product with symbols `m`, `s`), `\mu\mathrm{m}`, `^\circ C`, `psi`, `lbf`.
- Typed keystrokes: `3kg` → `3\operatorname{\mathrm{kg}}` (MathLive auto-wraps recognised multi-letter text) which the engine does **not** read as a unit. `3 m/s^2` → `\frac{3m}{s^2}` with `m`, `s` as plain symbols. Typing `\mathrm`, Enter, `{m}` did not yield a `\mathrm{m}` block (typed braces became literal `\lbrace…\rbrace`); `executeCommand(['insert','\mathrm{kg/m^3}'])` does work, so a unit button looks feasible.
- `MathfieldElement.getValue('math-json')` is not supported by mathlive 0.111 (console error); `.expression` is undefined. We use `.value` (LaTeX) and parse with our own CE.

**Implication:** Students will not produce parseable units by plain typing. Phase 1 or 2 needs a deliberate unit-entry mechanism (a unit button/palette that inserts `\mathrm{…}`; or a normalising pre-parser that rewrites unit-shaped tokens). This is an open UX/design decision, not a library failure: the representation (Quantity) is fine, the entry path is not. Do not decide it in the abstract; prototype the two options in Phase 1/2.

### F006 — MathLive keystroke behavior for novices

**Question:** Is cursor behaviour through fractions/subscripts acceptable?

**Test / experiment:** Playwright typed real keystrokes into `<math-field>` (probe 10). No humans yet.

**Result:** Cursor stays inside sub/superscripts and fractions until an explicit →: `v_0:=3` → `v_{0\coloneq3}`; `x:=3/4+1` → denominator swallows `4+1` unless → is pressed (with → it gives `\frac34+1`). `/` takes the preceding "run" of characters (`3m/s^2` → `\frac{3m}{s^2}`). `:=` is serialised as `\coloneq` and round-trips into the engine. `*` → `\cdot`. `rho `/`alpha ` + space or `\rho` + Enter yield Greek; `theta` auto-converts. typing `sqrt(4)` yields `\sqrt{\left(4\right)}`. `<=` → `\le`. Multiple fields work, with independent values and input events.

**Implication:** Everything needed is functional. Whether the → requirement is acceptable for novices is exactly the Phase 1 question; it can only be answered with real users. Nothing here argues for a custom editor.

**Open questions:** Mobile/touch; screen readers; the on-screen virtual keyboard (not tried).

### F007 — Numerics, symbolic equivalence

**Question:** Is numerical evaluation and expression comparison usable?

**Test / experiment:** probes 07, 08.

**Result:** `.evaluate()` keeps exact forms (`1/3+1/4` → `7/12`, `√2` stays `Sqrt(2)`); `.N()` gives `1.414213562373095048801689…` (arbitrary-precision decimal object `{num: "…"}`), so both exact and decimal results exist. `a.is(b)` returned true for `x(x+1)` vs `x²+x`, `2x` vs `x+x`, `(x+1)²` vs `x²+2x+1` and false for `x+1` vs `x+2`; `simplify` of `sin²x+cos²x` → `1`. (`isEqual`, `isSame` do not give usable results; `expand` is accessed via `["Expand", …]`.) `sin(30°)` with a `deg` Quantity stays unevaluated.

**Implication:** Basic symbolic equivalence needs no SymPy at this stage. Tested only on a handful of polynomial/trig cases.

### F008 — Reevaluation after upstream edit and serialization

**Question:** Does full replay work, and does the notebook survive serialize/restore?

**Test / experiment:** Notebook as plain JSON `{cells:[{id, source(LaTeX)}]}`; `replay()` makes a fresh engine and walks the cells (probe 05; browser probe 09 with edits and restore).

**Result:** Changing `rho` to `1000 kg/m^3` and replaying gives `p` = 981000 Pa in cells 4 and 5. Serialize → `JSON.parse` → replay gives byte-identical results (also in the browser: 329-byte JSON restored to the same `p`). A fresh engine costs ~9 ms. Replay in the browser on every `input` event was instantaneous for 5 cells. Redefinition (`h := 100 m` then `h := 5 m`) behaves sequentially.

**Implication:** Storing only LaTeX source is sufficient for restoration; the semantic form and results can be derived. Full replay is cheap enough that incremental evaluation is not warranted yet. See D001.

**Open questions:** Whether to persist the MathJSON alongside source (answers an open question in PROJECT.md): not needed for restoration; may be useful for AI snapshots and for guarding against engine-version drift. Stale-engine-version drift not yet tested.

### F009 — Environment/integration notes

**Result:** MathLive must be served over http (fonts load via fetch; file:// fails). Bundled (esbuild, no framework) it is 6.5 MB unminified. MathLive 0.111 and CE 0.148 combine without version problems when LaTeX is the interface. The CE's sub-pieces are not tree-shaken in this bundle (not investigated).

---

### F010 — Mathcad-style `:` entry is supported

**Question:** Can a bare `:` be typed and render as `:=`?

**Test / experiment:** probes 14, 15, 17 (Playwright keystrokes).

**Result:** Yes. Setting `mathfield.inlineShortcuts = {':': '\\coloneq'}` makes typing `x:10` produce `x\coloneq10`, which MathLive renders as `:=` and the engine parses as `Assign`. A `beforeinput` interception also works but is unnecessary. If a student types `:=` anyway the result is `\coloneq=`; the normalizer collapses that. Quirks: `inlineShortcuts` can only be set after the field is mounted in the DOM; replacing the table also removes MathLive's defaults, including `*` → `\cdot`, so `*` must be re-added.

**Implication:** Requirement #1 needs no custom editor.

### F011 — Explicit multiplication and no implied products: supported with a small lexing layer of our own

**Question:** Can multi-letter names be single identifiers, and juxtaposition rejected?

**Test / experiment:** `phase0/normalize.mjs`; probes 13, 16.

**Result:**
- MathLive stores `abc` as three letter atoms, and the engine reads `ab` as `a·b` (`InvisibleOperator`). So identifiers cannot come from either library as-is.
- MathLive's built-in word shortcuts are hostile to multi-letter names because they fire mid-word: `second` → `\sec ond`, `in` → `\in`, `min` → `\min`, `log` → `\log_{}`, `pi` also hits `spin` → `s\pi n`, and `kg`/`cm` are auto-wrapped as `\operatorname{…}`. With a minimal shortcut table (`:`, `*`, `sqrt`) all of these stay as typed letters.
- Our normalizer then does the lexing: a letter-initial run of letters/digits (`kg`, `meter`, `x2`) becomes one `\operatorname{…}` identifier (a single symbol in the engine); known function names (`sin`, `ln`…) and Greek names (`pi`, `rho`) are mapped to `\sin`, `\rho`; identifiers and Greek letters therefore share one namespace (`rho` ≡ `\rho`).
- Parsing with `{canonical:false}` exposes `InvisibleOperator` nodes. Reporting them gives an `implicit-multiplication` diagnostic for `a b`, `2a`, `2\pi`, while `a\cdot b`, `2\cdot\pi`, `ab` (one identifier) pass. Evaluation still proceeds; the diagnostic is advisory.
- Not handled: `f(x)` and `2(3+4)` also produce `InvisibleOperator` (function application vs. product is ambiguous); multi-letter subscripts (`x_{ab}`); how `abc` *looks* on screen (it renders as spaced italic letters, not a single upright word; display is an open UX question).

**Implication:** Requirement #2 is feasible, but only by owning the lexing between MathLive and the engine. It also supersedes the `\mathrm{…}` unit entry problems of F005.

### F012 — Units as data objects work, including user-defined units

**Question:** Can unit names be ordinary quantities, so `x := 10*kg` and `cm := 0.01*meter` work?

**Test / experiment:** probe 12, `UNIT_PRELUDE` in `normalize.mjs`, `replay(nb, {mathcad:true})`, probes 16/17.

**Result:** Yes. Binding each unit name as a symbol to `Quantity(1, base)` in the engine (`kg`, `meter`, `second`, `pascal`, …) makes everything above work as plain multiplication: `x := 10*kg` → `10 kg`; `cm := 0.01*meter` → `0.01 m`; `inch := 2.54*cm`; `12*inch` → `0.3048 m`; `rho := 1.2*kg/meter^3`; `p := rho*g*h` → `1177.2 Pa` with dimensions L⁻¹ M T⁻². Dimensions via `UnitDimension` still work on derived quantities, and `d + 3*cm` adds compatibly. Full keystroke path verified in the browser (`rho:1.2*kg/meter^3` … `p:rho*g*h`; editing `h` re-evaluates `p`).
Consequences observed:
- User-defined units are stored as a *multiple of the base unit*, so results are shown in base units (`inch` → `0.3048 m`, not `12 inch`). Choosing a display unit needs a separate mechanism (e.g. `UnitConvert` / a "display in" syntax). Float noise appears (`2.54*cm` = `0.025400000000000002 m`).
- Unit names share the variable namespace. `m := 2*kg` silently shadows the unit `m`; a following `d := 3*m` gave `6 kg`. This is inherent to the design (Mathcad had the same hazard); a "redefines a unit" diagnostic would be cheap.
- A typo (`metre`) yields an `undefined-symbol` diagnostic, instead of the previous silent mis-parse.
- Adding incompatible quantities (`d + 3*kg`) is still left unevaluated by the engine with no error (F003); the checker remains our responsibility.
- The engine's unit table limits the base units that can be bound (F005: no `psi`, `lbf`, °C) but custom units can fill gaps if they are linear (not °C).

**Implication:** Requirement #3 is supported, and it is also simpler than the `\mathrm{…}` route. The unit prelude (names and aliases) becomes a data table to design. Affine units (°C, °F) won't fit the "unit = multiplier" model.

### F013 — Implied multiplication can be a hard syntax error

**Question:** Can implied products be eliminated rather than diagnosed?

**Test / experiment:** probe 19; `findImplicitProducts` over a non-canonical parse (F011), now thrown as an error.

**Result:** `a b`, `2a`, `2\pi`, `2(a+b)`, `(a+b)(a-b)`, `\frac{1}{2}a`, `a(b)` all produce `syntax error: implied multiplication is not allowed…` and the cell is neither evaluated nor bound. `3a := 4` (engine returns an Error node) is reported as `invalid variable name (names cannot start with a digit)`. `ab` is one identifier. Built-in function application (`\sin a`, `\sin(a)`) is unaffected.

**Implication:** Cheap and complete for the current language. When user-defined functions arrive, `f(x)` will need explicit handling (it is also an `InvisibleOperator`). The error text for digit-first tokens is a heuristic and the messages need wording work for students.

### F014 — Prefixed, full-name, SI-valued unit prelude works; `u_meter` cannot be typed literally  *(prefix superseded by F017/D011)*

**Question:** Do prefixed full-name units (`u_meter`) avoid collisions, with SI as the default display?

**Test / experiment:** `UNIT_PRELUDE` in `normalize.mjs` (factor × SI unit), probes 19 and 17.

**Result:**
- Every prelude unit is stored as a quantity in SI, so all results come out in SI: `36 u.kilometer/u.hour` → `10 m/s`; `2 u.atmosphere` → `202650 Pa`; `2 u.liter` → `0.002 m³`; `12 u.inch` → `0.3048 m` (up to float noise: `0.30479999999999996`). Coherent derived units are simplified by the engine (`kg/(m·s²)` → `Pa`).
- The old short names (`kg`, `m`) are gone: `10*kg` and `10*m` now give `undefined-symbol` diagnostics, and `u.metre` (typo) likewise. Users can create abbreviations deliberately: `m := u.meter`, `cm := 0.01*m` works.
- **Conflict found:** typing `u_meter` in MathLive opens a subscript box, which under the new subscript rules is an *index* subscript (`meter` would have to be an integer variable). The same symbol is reachable by the *named-subscript* syntax instead: `u.meter` ≡ `u_{\mathrm{meter}}` ≡ internal symbol `u_meter`, rendered as `u` with an upright `meter` subscript.
- Kelvin only: `u.kelvin` exists, `T + 10*u.kelvin` works, and there is no Celsius/Fahrenheit (`u.celsius` is undefined).
- Prelude contents are placeholders: SI base + a few derived and common non-SI units.

**Implication:** Requests (a) full names and (b) prefix are satisfied. The prefix separator had to be the named-subscript dot (D008), not a literal underscore.

### F015 — Two kinds of subscript are implementable

**Question:** Can `x.abs` (label) and `x_j` (integer index) coexist?

**Test / experiment:** `rewriteSubscripts` in `normalize.mjs`; probes 18–22.

**Result:**
- The engine rejects `.` in symbol names but accepts `_` (`\operatorname{x_2}` → symbol `x_2`; `x_{\mathrm{abs}}` → `x_abs`), so both kinds map to flat symbols: named → `x_abs`; index → `x_<n>`.
- **Named:** `x.abs`, `x_{\mathrm{abs}}` and `\rho.air`/`\rho_{\mathrm{air}}` define and read back correctly, including with units (`v.max := 3 u.meter/u.second`).
- **Index:** the subscript expression is evaluated in the notebook so far and must be an integer. With `x_1 := 10`, `x_2 := 20`: `x_j` is an error until `j` is defined; with `j := 2` it gives 20; `x_{j}+x_{j-1}` = 30; `x_2` (literal) is the same symbol. Errors: undefined `j`, `j := 1.5` ("not an integer"), a unit-bearing `n` ("not an integer"), `x_{ab}` with `ab` undefined; the cell is not bound (also for assignments: `y_j := 99` with non-integer `j`). `j := 1; d_j := 3 m; j := 2; d_j := 4 m; d_1+d_2` = 7 m: assignment through an index works and respects sequential re-definition.
- `x_{j+1}` where `x_3` isn't defined is an `undefined-symbol` diagnostic, not a syntax error.
- **Editor:** a `.` shortcut with `after: 'letter'` (MathLive) fires only after a letter and leaves decimals alone (`1.5*x` intact), but MathLive **drops `\mathrm` on letters typed into a placeholder** (`x.abs` → `x_{abs}`), which would make a label indistinguishable from an index. Setting or inserting `\mathrm{…}` programmatically survives. Edits in the middle of an existing `\mathrm{…}` keep their style, but typing at its tail escapes it (`x_{\mathrm{abs}z}`). Workable approach (used in the sandbox): keep the raw `x.abs` while typing, rewrite it to `x_{\mathrm{abs}}` when the field loses focus. During editing the field shows `x.abs`; the upright subscript appears on blur/load.

**Implication:** Both subscript kinds are feasible. The in-editor live rendering of named subscripts is not (without custom handling) and is lower priority. Tail-edit escape of `\mathrm` needs a rule (e.g. merge trailing letters into the `\mathrm` group on blur) if it matters.

### F016 — Kelvin-only temperature, SI display default

**Result:** See F014. No affine-unit support was attempted; `u.celsius` is undefined by design.

### F017 — Plain full-name SI units, immutable; `x=` display cells

**Question:** Do plain full-name units (no prefix) work, can they be immutable, and can `x=` show the value of `x`?

**Test / experiment:** probes 19, 23, 24 (Node and real keystrokes in headless Chromium). Supersedes the `u.` prefix of F014; the rest of F014 (SI storage, Kelvin only, abbreviations by the user) stands.

**Result:**
- Units are now just `meter`, `kilogram`, `second`, `kilometer`, `hour`, `liter`, `atmosphere`, … bound as SI quantities. `meter := 3`, `kilogram := 2*meter` and `pascal := 1` are rejected with `cannot redefine built-in name "…"`; the cell is not bound, and later uses of `meter` still mean one meter. Abbreviations (`m := meter`) and suffixed names (`meter_1 := 4`) are allowed. Immutability is enforced by our replay layer (a set of builtin names), not by the engine, which would let the symbol be reassigned.
- A cell whose source ends in `=` with nothing after it is a *display* cell (kind `display`); `=` followed by an expression remains a relation (`x=2\cdot meter` → `True`). Any left-hand expression works: `x\cdot x=` → `4\cdot meter^{2}`; `p=` → `1177.2\cdot pascal`; `\rho=` → `1.2\cdot\frac{kilogram}{meter^{3}}`; `36\cdot\frac{kilometer}{hour}=` → `10\cdot\frac{meter}{second}`; `\frac{p}{pascal}=` → `1177.2`; `2+3=` → `5`; `\frac{1}{3}=` stays exact. An undefined LHS gives the usual undefined-symbol diagnostic and no value.
- Results are rendered in our own unit names. The engine's unit expressions are not directly usable: it leaves `m·m` unmerged, so `unitLatex` merges repeated factors into powers and moves negative exponents into a denominator. Derived units that the engine simplifies come out as `pascal`, `newton`, `joule`. Float noise is shown as is (`3.1927542840705043`), as accepted.
- **The value is a display decoration, not part of the source.** If the field's real text became `x=2\cdot meter` the cell would turn into a relation. The sandbox therefore keeps the true source in `el.dataset.src`; an unfocused display cell shows `source + value` in the MathLive field, focusing it restores the editable `x=`, `save` serializes only sources (verified: `['x=', 'rho=', 'y=', …]`), and an upstream edit (`x := 5*meter`) updates all displays (`y=` went 4 → 25 `meter^{2}`).

**Implication:** The `=` feature needs a "source vs. displayed" split at the cell level. This must exist in the notebook model (cell source vs. cell display), not be a UI-only hack. Open: should an *assignment* also echo its value; whether display should update live while a different cell is being edited (it does now, because replay runs on every input); display of non-SI preferred units and precision options (later, per owner).

### F018 — Greek letters by Option/Alt+letter work; Greek spellings must be reserved

**Question:** Can Greek letters be entered with Mathcad-style Option/Alt+letter chords without breaking MathLive's own keys?

**Test / experiment:** `phase0/greek-keys.mjs`; probes 25–27 (Playwright `Alt+…` key events in headless Chromium).

**Result:**
- MathLive exposes `mathfield.keybindings` (140 defaults) and accepts physical-key chords like `alt+[KeyQ]` (layout independent, needed because Option+letter on a Mac reports a composed character such as `å`). Defaults on chords we need: `alt+p` (→ `\pi`, already the same), `alt+d` (`\differentialD`), `shift+alt+d` (`\partial`). They are filtered out. Defaults left in place: `alt+v` (√), `alt+o` (∅), `shift+alt+t` (text mode), `shift+alt+k` (key caption), Alt+arrows/backspace (word movement), `alt+5/9/0` etc.
- Mapping (Mathcad "Symbol font" phonetic): a α, b β, c χ, d δ, e ε, f φ, g γ, h η, i ι, k κ, l λ, m μ, n ν, p π, q θ, r ρ, s σ, t τ, u υ, w ω, x ξ, y ψ, z ζ; with Shift: Δ Φ Γ Λ Π Θ Σ Υ Ω Ξ Ψ (D F G L P Q S U W X Y). Not bound: j, v, o, and capitals that look Latin (A, B, E, Z, H, I, K, M, N, O, T, X).
- Verified: each chord inserts the right command; `Alt+a`, `:2*`, `Alt+q` → `\alpha\coloneq2\cdot\theta`; `Alt+r` then `.air` → `\rho.air`; full run (`Alt+r:1.2*kilogram/meter^3`, …, `p:Alt+r*g*h`, `p=`, `Alt+Shift+d:3*meter`, `Alt+Shift+d=`) evaluated and displayed correctly (`p=1177.2\cdot pascal`, `\Delta=3\cdot meter`).
- **Aliasing leak found:** the engine maps `\rho` and the identifier `rho` to the same symbol, so with typed-word names allowed `rho := 5` silently redefined ρ (`\rho=` displayed 5). Fix: Greek spellings (`rho`, `theta`, `pi`, `lambda`, …) are reserved; using one as a name is a syntax error that names the keystroke (`"rho" is the name of a Greek letter … enter it with Option/Alt+r`). The earlier word→Greek aliasing in the normalizer was removed. `\pi` is the constant π; `pi` is an error.

**Not verified:** actual macOS Option behavior (composed characters, dead keys on Option+e/i/n/u/`), because the headless browser has no Mac keyboard layer. `[Key…]` bindings should sidestep that, but it must be tried on a real Mac keyboard. Also untested: Windows/Linux (Alt+letter can open browser/OS menus; AltGr layouts), non-US layouts, and the virtual keyboard.

**Implication:** Requirement is feasible entirely inside MathLive configuration plus one reserved-names rule. The key table is data (`greek-keys.mjs`) and easy to change.

### F019 — Constants (π, e, i): the engine keeps them symbolic; numeric resolution is available but unused; `e` and `i` are reserved

**Question:** (Owner note, for later) How should `\pi` and `e` resolve to numerical values, e.g. in `x=`?

**Test / experiment:** probe 28 (engine and notebook cells). No design change made.

**Result:**
- `evaluate()` keeps constants exact: `\pi` → `Pi`, `2\cdot\pi` → `2π`, `e^2` stays symbolic; `\sqrt{2}` stays `\sqrt{2}`. `.N()` gives numerics for all of them with arbitrary precision (`{num: "3.141592653589793238462643"}`, 25 digits; JS double 3.141592653589793). `\sin(\pi)` evaluates to exactly `0` either way.
- Today a display cell shows the symbolic form: `x := \pi; x=` displays `x=\pi` (see the screenshot), `2\cdot\pi=` → `2\pi`. The same cell becomes numeric when a unit is attached: `\pi\cdot r^2=` with `r = 2 meter` → `12.566370614359172\cdot meter^{2}`. So the display is inconsistent between unit-bearing and plain values.
- `valueLatex` falls back to the engine's LaTeX for non-numeric results; for `e` this is `\exponentialE` and for `i` `\imaginaryI`, which may not render in MathLive (not checked).
- **`e` and `i` are reserved by the engine, even as plain letters:** bare `e` parses to `ExponentialE` and bare `i` to the imaginary unit; `e := 3` and `i := 2` fail with `Cannot assign a value to the constant "e"`. Students will want `e` (error, energy, eccentricity) and `i` (index, current), and `i` is the natural index in `x_i`. Our lexer does not currently intercept this.

**Implication:** A policy is needed, not an engine change: (a) when `=` display should force numeric evaluation (probably always, as Mathcad did, with the precision options already deferred), versus exact symbolic display; (b) whether `e` and `i` should remain constants (as bare letters), be freed for student variables with the constants entered some other way (e.g. Alt+e is currently ε; a chord or name such as `euler`), or be handled by the same reserved-name error mechanism as Greek spellings (D013). Option (b) matters soon because of index subscripts.

**Open questions:** Which numeric precision and format the display uses; whether a result like `\sqrt{2}` should show `1.4142…`.

### F020 — Font and style control in MathLive fields

**Question:** Do we control roman vs. italic and other font characteristics (e.g. for units and names)?

**Test / experiment:** probe 30; computed CSS of rendered glyphs in a live `<math-field>`, plus the type definitions (`core-types.d.ts`). (An early run of the probe read the previous case's DOM because MathLive renders asynchronously; the results below are from the corrected run with a wait after each assignment.)

**Result:**
- Plain letters render italic (`KaTeX_Math`). `\mathrm{…}` and `\operatorname{…}` render upright (`KaTeX_Main`, normal); `\mathit` italic text font; `\mathbf` bold; `\mathsf` sans-serif; `\mathtt` typewriter; `\textcolor{red}{…}` colored (italic kept).
- `mathfield.applyStyle(style, {range})` works on a range and writes the style into the LaTeX: upright + green on `meter` gave `x\cdot\textcolor{#0a0}{\mathrm{meter}}`. Style is therefore part of the source string if applied this way.
- Global `letterShapeStyle`: `tex` (default; Latin and lowercase Greek italic, capital Greek upright), `iso` (all italic), `french` (Greek upright, Latin italic), `upright` (everything upright, including `x`).
- `Style` fields per the type definitions: `color`, `backgroundColor`, `fontSize` (levels 1–10), `variantStyle` (up/bold/italic/bolditalic), `fontShape`, `fontSeries`, `fontFamily` (only `roman`, `monospace`, `sans-serif`), and `variant` (calligraphic, fraktur, double-struck, script, sans-serif, monospace, …). Glyphs come from the bundled KaTeX fonts; arbitrary typefaces were not tried (probably means replacing the font files MathLive loads). The type definitions document only two CSS custom properties (`--hue`, `--first-col-width`); a wider search was not made.
- Typed letters lose `\mathrm` inside placeholders (F015), so upright names for typed text need a blur-time rewrite or a hook not yet found. Display-only decorations (F017) can emit `\mathrm{…}` at no cost.
- Not tested: undo behavior, copy/paste, and accessibility for display-time rewrites.

**Implication:** Roman vs. italic, bold, color and size are controllable; typeface choice is limited. Upright units in display output are cheap (emit `\mathrm{meter}` in `valueLatex`). Upright names in typed input (D010) still require a decision: source rewrite vs. display-only.

**Open questions:** Source rewrite vs. display-only styling; whether custom fonts are worth pursuing.

### F021 — How much control we have over stored vs. displayed cell content

**Question:** Can we directly control the relationship between a cell's stored source and what its field shows, including by overriding MathLive defaults?

**Test / experiment:** probe 31 (real keystrokes and DOM inspection) plus the type definitions (`options.d.ts`).

**Result:**
- **Our own split (used since F017):** the field content is just a string we may set (`mf.value = …`). Setting it is silent (no `input` event); `setValue(v, {silenceNotifications:false})` fires one. Any LaTeX MathLive can render is allowed. Costs we own: focus/blur swapping, and the items below.
- **`macros` (native, static):** with `macros = {meter: '\\mathrm{meter}'}`, `.value` stays `x\cdot\meter` while the field renders `meter` upright (glyph style `normal`), and `getValue('latex-expanded')` returns `x\cdot\mathrm{meter}`. So MathLive itself can keep one string in storage and show another, but only by fixed LaTeX substitution; it cannot depend on evaluation results.
- **`onExport(from, latex, range)` hook:** in this test it did **not** change `.value`, `getValue('latex')` or `getValue('latex-expanded')` (a rewrite of `\cdot` to `*` had no effect). It is probably for clipboard/export paths; not verified, so do not rely on it to filter stored content.
- **Typing-time control:** `inlineShortcuts`, `keybindings` and a capturing `beforeinput` listener can replace what a keystroke inserts with arbitrary LaTeX (typing `#` inserted `\mathrm{PLACEHOLDER}`), but the cursor lands inside the inserted group (the next typed letter went inside it). `onInlineShortcut` and `onInsertStyle` hooks also exist; not tried.
- **Rough edges of the swap (unresolved):** a programmatic content swap is a normal undo step: after typing `abc` and swapping in `abc=123`, Cmd+Z reverted to `abc`. Selecting and reading a decorated field returns the decorated LaTeX (`x=2\cdot meter`), not the source, so copy/paste from an unfocused cell would copy the display.
- **Not controllable by us:** MathLive's internal cursor navigation, how it groups atoms (fraction capture), and the layout/rendering engine; only interception of input and substitution of content.

**Implication:** The relationship between stored and displayed content is ours to define. Anything computed (values after `=`) must be our own swap; static styling (upright units/names) could use MathLive macros or our display formatter. The model should treat the cell source as the single truth and the field as a view of it, with the view function owning undo and clipboard behavior. Undo and copy need a policy before Phase 1.

### F022 — Mathcad-style display-unit request (`x=<unit>`) is computable; the open parts are syntax and unit-vs-variable detection

**Question:** Can we emulate Mathcad, where `x=` shows the SI value and the user can then enter a unit on the right-hand side to see the value in that unit, with unmatched units still displayed ("leftovers")?

**Test / experiment:** probe 32 (not integrated into `replay.mjs`). Algorithm: evaluate the left side `Q` and the requested unit expression `U` (both engine quantities), compute `Q / U`; if the result is a plain number it is the magnitude to show with `U`; if it is still a quantity, its magnitude is shown and its remaining unit is the leftover, appended after `U`.

**Result:**
- Works for compatible units: `p` (1177.2 Pa) with `kilopascal` → `1.1772·kilopascal`; `bar` → `0.011772`; `atmosphere` → `0.0116180606958`; `pascal` and `kilogram/(meter*second^2)` give 1177.2; `v` (10 m/s) with `kilometer/hour` → `36`; `L` (3 m) with `millimeter` → `3000`, `inch` → `118.11023622`, `foot` → `9.84251968504`; `d` (12 inch) with `centimeter` → `30.48`; `E` (5 J) with `watt*hour` → `0.00138888888889`; `F` (1000 N) with `kilogram*meter/second^2` → `1000`.
- Incompatible or partial units reproduce the leftover behavior: `L=second` → `3·second·\frac{meter}{second}`; `F=kilogram` → `1000·kilogram·\frac{newton}{kilogram}`; `v=hour` → `0.00277777777778·hour·\frac{meter}{second^{2}}`; `v=kilometer` → `0.01·kilometer·\frac{1}{second}`.
- A bug in the unit formatter (a factor that cancels to `1` crashed it) was fixed in `unitLatex`.
- Magnitudes in the probe were rounded to 12 significant digits for readability; raw engine output has float noise (accepted for now).
- A strict "unit expression" test (only products, quotients and integer powers of built-in unit names; no numbers, no `+`) separates `kilometer/hour` from `2*meter`, `meter+1`, `x`, `3`. A first, looser test (any expression containing only unit names) wrongly accepted `2*meter` and `meter+1`.
- Gaps seen: `kilowatt` is not in the placeholder unit table (probe case returned NaN until replaced by `watt*hour`).

**Implication:** The arithmetic is deterministic and straightforward. The hard parts are product decisions, not computation: (1) where the requested unit lives — natural candidate: it is part of the cell source (`x=kilometer`), shown after blur as `x=0.5·kilometer`, so it is stored, serialized and re-evaluated like any other source; (2) how to tell a unit request from a relation: built-in unit names are easy; **user-defined units (`cm := 0.01*meter`) cannot be distinguished from ordinary quantity variables (`h := 100*meter`)**, so either any quantity-valued name is accepted as a unit (`x=h` then means "x in multiples of h", which clashes with comparing x and h) or user units need an explicit declaration; (3) whether to show a placeholder cue after `=`, as Mathcad did; (4) the leftover rendering when units mismatch (kept separate here, not cancelled).

**Open questions:** items (1)–(4) above; whether this mechanism is the "display-unit override" promised in D006.

**Correction (owner, 2026-10-12):** point (2) is framed wrongly. A unit is a coefficient times a base quantity, so a unit is indistinguishable from any dimensioned variable, by design; there is nothing to detect. Any quantity can be the display unit. The real question is syntactic (how a display request differs from a comparison); see `TODO.md`.

### F023 — Plain `=` as evaluate/display and a bold `=` (Ctrl+=) as comparison work

**Question:** Can `=` be Mathcad-like (evaluate/display, with an optional unit on the right) while comparison gets its own keystroke and a visibly distinct bold glyph?

**Test / experiment:** probes 33–35 (rendering, keybinding, replay semantics, and real keystrokes in the sandbox). Follows F017 and F022 and the owner's choice of syntax (D015).

**Result:**
- **Glyph:** `\mathbf{=}`, `\boldsymbol{=}` and `\mathrel{\mathbf{=}}` render at font weight 700 with normal relation spacing (5.8 px each side, same as `=`). `\pmb{=}` is not supported by MathLive (shown as an error with broken spacing).
- **Keystroke:** a keybinding `ctrl+[Equal]` inserting `\mathrel{\mathbf{=}}` works (physical key, so layout independent). MathLive re-serializes it as `\mathrel{\bm{=}}`. Plain `=` is unchanged. Cmd+`=` (zoom) was not touched. Ctrl+`=` on a real Mac keyboard has not been tested.
- **Semantics (replay, mathcad mode):** the three bold spellings are converted to a private marker and then to the engine's `Equal`: `L ≡ 3 meter` → `True`, `L ≡ 4 meter` → `False`. Plain `=`: empty right side → display of the value (F017); a right side → display in units of that quantity (F022): `p=kilopascal` → `1.1772\cdot kilopascal`, `L=cm` → `300\cdot cm`, `L=h` (h = 100 meter) → `0.03\cdot h`, `v=kilometer` → `0.01\cdot kilometer\cdot\frac{1}{second}` (leftover), `L=second` → `3\cdot second\cdot\frac{meter}{second}`. Undefined names on either side give the usual diagnostic and no display. Cells with two plain `=` or with both `:=` and `=` are syntax errors that point to the bold `=`.
- **Consequence:** `F=m\cdot a` with plain `=` is now a display request: it shows `1\cdot m\cdot a` (F divided by m·a), not a relation. The equation reading needs the bold `=` (`F ≡ m·a` gives `True`). This is the cost anticipated for the dimensional-analysis exercises.
- **Display plumbing:** replay now returns `displayLatex` (the full text the field should show after blur); the sandbox uses it. In a request cell the source after the `=` is the unit text, which is kept in the display in the student's own words (`300\cdot cm`).
- **Still unverified/open:** a comparison of incompatible dimensions (`L ≡ 3 second`) stays an unevaluated `Equal` with only the generic diagnostic (F003). Float noise remains (`0.011772000000000001`). In the screenshot, bold vs plain `=` is visible but subtle at default size. `x ≡ 1 ≡ 2` (chained) returns `False` with an undefined-symbol note and is not handled.

**Implication:** Requirement is feasible within MathLive configuration and our replay layer. Equation-style cells in exercises must use the bold `=`, or "contextual interpretation of `=`" (mentioned in PROJECT.md) needs to be revisited.

### F024 — Why `p=psi` did not display: reserved names, not a missing unit mechanism

**Question:** An owner attempt to show pressure in psi (`lb := kilogram/2.2`, `ft := meter/3.28`, `psi := 14.7·lb/ft²`, `p=psi`) did not display. Is a "unit" mechanism missing?

**Test / experiment:** probes 36–39; a scan of 18,331 short names (probe 38).

**Result:** No mechanism is missing: D015 already lets any quantity be the display unit, and `p=PSI` with `PSI := 6894.757·pascal` shows `p=0.1707384321158817·PSI`. Three separate problems hid it:
- **`psi` is a reserved Greek spelling (D013)**, so `psi := …` and `p=psi` were syntax errors. The error text appeared only in the side panel.
- **`lb` is a function name in the engine**: `\operatorname{lb}` is read as `Log` base 2, so `lb := …` was parsed as `Log(…, 2)` and surfaced as the misleading "implied multiplication" error. The scan found 75 of 18,331 short names (2–3 letters plus a list of common words) that the engine does not accept as plain variable names. Beyond the Greek spellings and function names already handled (`sin`, `cos`, `ln`, `max`, …), they are: `abs and arg cdf cov cth deg det dim erf gcd hom hsl hsv ker lb lcm lg li mod not or pdf rank rgb sgn tr var`. `lb` (pound), `deg` (degree) and `psi` are real unit abbreviations students will try to define.
- **`lb := kilogram/2.2` is a mass.** `lb/ft²` is then mass per area (kg/m²), not a pressure, so even with legal names the request leaves a leftover (`16.376…·PSI·pascal·meter²/kilogram`) instead of converting. A pressure unit needs a force: with `pound := 0.45359237·kilogram`, `poundf := pound·9.80665·meter/second²` and `PSI := poundf/inch²` (a psi is per square *inch*), `p=PSI` shows `0.1707…·PSI` and `14.7·PSI=atmosphere` shows `1.00028…·atmosphere`.
- **Fix made:** assigning to an engine-reserved name now gives a clear error (`"lb" is a built-in function or word of the math engine and cannot be a variable name`). The reserved list is the constant `ENGINE_RESERVED` in `normalize.mjs`. Only assignment targets are checked; uses of such names in expressions (for example `abs(x)`) are not blocked because some of them work as functions.

**Implication:** Reserved-name collisions are a finite, enumerable set, but they hit unit abbreviations (`psi`, `lb`, `deg`) that students and instructors expect to use. Options for the unit table (Phase 2): define the common ones as built-in units (`poundf`, `psi`, `degree`), or free the names. Pound-force vs. pound-mass confusion is a genuine teaching point, and the notebook's leftover display already exposes it.

**Open questions:** Which common non-SI units to provide built-in; how to surface error text so it is visible next to the cell instead of only in the side panel (UI work).

**Update (2026-11-30):** D028 removed the name collisions: student names are marked (`lb` → `u_lb`), so all the engine words above are now ordinary names (F036). The pound-force vs. pound-mass point stands.

### F025 — Backslash-only Greek: plain spellings become ordinary names, kept distinct from the letters

**Question:** If Greek letters require a backslash (entered by Alt+letter or `\psi`), can `psi`, `rho`, `pi` be ordinary identifiers, and can `\psi` and `psi` coexist?

**Test / experiment:** probes 40–44, including real keystrokes in the sandbox.

**Result:**
- The engine aliases `\psi` and the name `psi` (F018), and it rejects non-ASCII symbol names (`\operatorname{ψ}` is read as a string; a raw `ψ` is converted to `psi`). Workaround: each Greek command gets a distinct ASCII internal name with a trailing double underscore (`\psi` → `psi__`, `\rho_{\mathrm{air}}` → `rho___air`). Students cannot type underscores in a name (`_` opens a subscript), so the internal names cannot collide with typed identifiers. `\pi` is left alone and remains the constant π.
- Of 40 Greek spellings tested as plain identifiers only `Pi` fails (it is the engine's constant, like `e` and `i`); `pi` (lowercase word) works as an ordinary name. `Pi` was added to `ENGINE_RESERVED`.
- A first version of the subscript rewrite gave the *word* `rho.air` the Greek internal name as well (aliasing `\rho.air` with `rho.air`, and `\theta_1` with `theta_1`); fixed by checking for the backslash. Now `\rho.air := 1.2` and `rho.air := 7` are separate, as are `\theta_1` and `theta_1`.
- Browser run: `psi := poundf/inch^2` with `pound := 0.45359237·kilogram`, `poundf := pound·9.80665·meter/second^2` and `p=psi` shows `p=0.1707384248560023·psi`. Alt+y then `:3` defines the Greek `ψ` separately, `psi ≡ ψ` is a comparison of a pressure with 3 (unevaluated, F003), `ψ=` shows 3 and `psi=` still shows 6894.757…·pascal. On screen, the word `psi` and the Greek ψ render differently.
- Diagnostics currently show the internal name (`psi__`) when a Greek variable is undefined; mapping it back to the letter is cosmetic work not done.
- `lb` (and the other engine words, F024) remain reserved: pound-mass cannot be named `lb` without a renaming layer.

**Implication:** The backslash rule is cheap and removes a family of confusing errors. It supersedes the reserved-spelling part of D013 (the Alt chords stay). Names are case-sensitive: `PSI` and `psi` are different names, so no technical complication arises from capitalization; `psi` is the conventional unit spelling.

### F026 — `e` and `i` can be freed as names; Cmd+E / Cmd+I enter the constants, which render upright

**Question:** Can plain `e` and `i` be ordinary student variables (so `x_i` indexing works) while the constants are entered with a modified keystroke, without clashing with the Option/Alt Greek layout?

**Test / experiment:** probe 46 (engine and full Mathcad-mode replay), probe 47 (real keystrokes in the sandbox, headless Chromium), and MathLive's default keybinding list (probe 25).

**Result:**
- No clash: Greek uses Option/Alt (Option+E is ε, Option+I is ι). MathLive has no default binding on Cmd+E or Cmd+I. Its only nearby defaults are Ctrl+E / Shift+Ctrl+E on macOS (move/extend to the end of the field), which matters only if non-Mac platforms use Ctrl for the constants.
- With `ce.declare('e','unknown')` and `ce.declare('i','unknown')` on each fresh engine, the replay accepts `e := 3` and `i := 2`, `x_i := 5` defines `x_2`, and `e+i=` shows 5. The constants stay separate: `\exponentialE` parses to `ExponentialE`, `\imaginaryI` to `["Complex",0,1]`, and `\exponentialE^{\imaginaryI\cdot\pi}=` gives −1 with `i` defined as 2.
- Bindings `meta+[KeyE]` → `\exponentialE` and `meta+[KeyI]` → `\imaginaryI` insert the constants. MathLive renders them **upright** while plain `e` and `i` stay italic (computed `font-style` `normal` vs `italic`), the ISO convention for constants vs variables.
- `\mathrm{e}` and `\mathrm{i}` also parse as the constants. Our normalizer produces `\mathrm{…}` for named subscripts (D009) and may for upright names (D010), so it must never emit a bare single-letter `\mathrm{e}` / `\mathrm{i}` that reaches the engine.
- Constants still stay symbolic in display cells (`2\cdot\exponentialE=` shows `2·e`, not 5.436…), the separate numeric-resolution item from F019.
- Not tested: real browsers with their menus. On macOS, Safari and Firefox use Cmd+I for page-level commands (mail page, page info) and Cmd+E is "use selection for find"; whether the field's handler pre-empts them is unverified. On Windows/Linux the Ctrl equivalents clash with browser shortcuts (Ctrl+E focuses the search bar).

**Implication:** The owner's preferred scheme works on the existing stack with two engine declarations and two keybindings, and it unblocks indexed variables. The upright rendering gives students a visible distinction. Remaining risk is browser shortcut interception, which only a real-browser check can settle. See D018.

### F027 — Always-numeric `=` display works with one `.N()`; number formatting becomes the visible problem

**Question:** Can every `=` display cell show a number (π, e, roots, rationals, trig of exact arguments) while definitions keep exact values?

**Test / experiment:** probe 48 (Mathcad-mode replay). `replay.mjs` now applies `.N()` to the value shown by `x=` and to the ratio in `x=<quantity>`; the stored `result` is untouched.

**Result:**
- All cases display numbers: `x := π; x=` → 3.14159…, `2·e=` → 5.43656…, `1/3=` → 0.333…, `√2=` → 1.41421…, `sin(π/6)=` → 0.5, `n/2=` with n = 7 → 3.5, `e·meter=` → 2.71828…·meter, `e^(iπ)=` → −1. The `result` field stays exact (`"Pi"`, `["Rational",1,3]`, `["Sqrt",2]`).
- Quantities were already numeric before this change: the engine folds π into a `Quantity` magnitude when a unit is present (`π·r^2` with r in meters is stored as 12.566…·m²). So for unit-bearing values the exact form is already lost at definition time; only unitless values keep exact forms.
- The display now exposes raw engine precision, and it is inconsistent: 25 digits for π, 21 for e and 1/3, 17 (double) for quantities, plus floating-point noise in conversions (`A=centimeter^2` → 125663.70614359171).
- Complex results display as `2.0\imaginaryI` for `√−4`, not `2i`.

**Implication:** The numeric policy itself costs nothing. A display number format (significant digits or decimal places, trailing zeros, exponent threshold) is now needed before students see results, so the deferred precision/format option must become a Phase 1 default. See D019.

### F028 — The 4-significant-figure display format is a small pure function

**Question:** Can display cells show 4 significant figures, in plain notation only when those figures fit within at most four decimal places, and in scientific notation otherwise?

**Test / experiment:** probe 49 (22 boundary cases for `formatNumber` in `phase0/normalize.mjs`) and probe 48 (display cells through the replay).

**Result:**
- Rounding to 4 significant figures first (`toExponential(3)`), then choosing the notation from the *rounded* exponent, handles the boundaries correctly: 9999.4 → `9999`, 9999.5 → `1×10⁴`, 0.099996 → `0.1`, 0.0999949 → `9.999×10⁻²`.
- Examples: 0.1234 → `0.1234`, 0.01234 → `1.234×10⁻²`, 12345 → `1.235×10⁴`, 101325 → `1.013×10⁵`, 6.674e-11 → `6.674×10⁻¹¹`, 1177.2 → `1177`.
- Through the replay: π → 3.142, 1/3 → 0.3333, π·(2 m)² → 12.57·meter², the same in cm² → 1.257×10⁵·centimeter² (the floating-point noise is gone), `√−4` → `2 i`, `e^(iπ)` → −1.
- Trailing zeros are trimmed (7 → `7`, sin(π/6) → `0.5`), so the number of digits shown is not always 4.
- The format applies to the magnitude of quantities and to the value in display-unit requests (`x=<quantity>`). Probe 32 uses its own older formatting and was not changed.

**Implication:** The display format is about 40 lines, independent of the engine, and easy to unit-test. It belongs in the Phase 1 display layer as a pure function. See D020.

### F029 — Browser extensions can take Cmd shortcuts before the page sees them; Shift+Option+E/I are free

**Question:** Do the D018 chords (Cmd+E / Cmd+I) work in a real browser, not only in headless Chromium (F026)?

**Test / experiment:** Owner's manual test in Google Chrome on macOS (2026-11-30); probe 47 rerun in headless Chromium and in headless Google Chrome; probe 25 for MathLive's default bindings.

**Result:**
- In the owner's Chrome, Cmd+E opened the Claude in Chrome extension instead of inserting the constant, and the cell then showed a parse error (its exact source was not captured). Extension shortcuts are handled by the browser before the page receives the key, so `preventDefault` in the page cannot reclaim them. Any student's extension set could claim any Cmd chord in the same way.
- Headless Google Chrome (no extensions) inserted `\exponentialE` for Cmd+E and evaluated it without error, which confirms the failure was the extension, not the sandbox.
- Shift+Option+E and Shift+Option+I are unused: our Greek-capitals layout leaves E and I unbound (Latin look-alikes) and MathLive has no default on either. Bound by physical key (`shift+alt+[KeyE]`), they insert `\exponentialE` / `\imaginaryI` in both headless browsers, with the adjacent Greek chords (Option+E → ε, Shift+Option+D → Δ) unaffected.
- Owner's manual test in real Google Chrome on macOS (with extensions installed): Shift+Option+E and Shift+Option+I insert the constants as intended. In the same browser, Shift+Cmd+I is claimed system-wide by a mail app, another example of Cmd chords being unavailable to the page.
- Not yet tested: Shift+Option+E/I in real Safari and Firefox, and Shift+Alt on Windows/Linux.

**Implication:** Cmd chords belong to the browser and its extensions and are unreliable for entry. The constants move to Shift+Option+E/I, keeping all special-symbol entry on the Option modifier. See D018 (updated).

### F030 — Owner's hands-on test: entry feel is fine; undo can write a displayed result into the cell source

**Question:** How do fraction navigation, the source/result swap and undo feel in real use, and is the undo quirk from F021 harmless?

**Test / experiment:** Owner's manual test of the sandbox in Google Chrome on macOS (2026-11-30); probe 50 (keystrokes in headless Google Chrome, reading the cell's stored source after each step).

**Result:**
- Owner: pressing → to leave a fraction "feels very Mathcad-like" and is fine. Clicking into a result cell (the value after `=` disappears while editing) and out again is fine. Cmd+Z and Shift+Cmd+Z work normally while typing.
- Owner observed that after clicking into a result cell, Cmd+Z makes the result reappear, and further Cmd+Z steps erase the typed expression. The owner judged this odd but acceptable.
- Probe 50 shows it is not only cosmetic. Typing `2*3=`, clicking out (shows `2·3=6`), clicking in, then one Cmd+Z puts `2\cdot3=6` back in the field. The undo fires an `input` event, so the sandbox copies it into the stored **source**. Clicking out then displays `2·3=1·6` and the notebook serializes `"source":"2\\cdot3=6"`. Under D015, `x=<quantity>` is a display-unit request, so the cell now means "2·3 in units of 6". With units, `p=` would become `p=1177\cdot pascal` and silently display p in units of 1177 Pa after any upstream edit.
- Cause: the displayed result is written into the editable MathLive field (D012, F021), so MathLive records the swap as an undoable edit and cannot tell it from typing.

**Implication:** Writing results into the editable field is unsafe: an ordinary undo can change a cell's meaning without the student noticing, and the change is saved. Phase 1 should keep the result out of the field's content (rendered beside it), or make the swap invisible to undo and input handling. The F021 copy problem (copying an unfocused cell copies the result) has the same cause.

### F031 — A read-only result view in place of the field keeps undo away from the source

**Question:** If the result is shown in a separate read-only element instead of being written into the editable field, does the F030 undo problem go away without changing how cells look or are entered?

**Test / experiment:** Sandbox change (D021): each cell has an editable `math-field` that only ever holds the source, and a read-only `math-field` view showing `displayLatex`, which stands in for the editable field while a display cell is not focused. Probe 50 rerun in headless Google Chrome.

**Result:**
- Typing `2*3=`, clicking out (view shows `2·3=6`), clicking in, then Cmd+Z three times steps back through the typing only (`2·3`, `2·`, `2*`). Shift+Cmd+Z three times restores `2·3=`. The stored source is never `2·3=6`, and the notebook serializes `"source":"2\\cdot3="`.
- Focusing by click (on the view) and by Tab from the cell above both show the editable source. The demo `p=` still shows `p=1177·pascal` when unfocused.
- The look is unchanged: the view uses the same MathLive rendering and box as the field.
- Probes 22, 24 and 31 read the displayed result from the editable field's value. They describe the pre-D021 sandbox and no longer apply as written.

**Implication:** Showing the result in a separate read-only element fixes the F030 undo problem and keeps the field's undo history purely the student's own typing. It also means copying from the editable field copies the source (the F021 copy concern), since the result is never in it. See D021.

### F032 — Comparisons can show true/false; MathLive's menu and keyboard offer far more than the cell language accepts

**Question:** (1) Can a comparison cell show its result? (2) The owner noticed that MathLive's menu (☰) and virtual keyboard (⌨) insert constructs such as matrices; are they supported?

**Test / experiment:** Owner's sandbox test (2026-11-30): `A:=` followed by a 2×2 matrix from the menu gave "cannot parse this expression", so `A=` reported A undefined. Probe 51 (comparisons through the replay); a Node check of the engine and our normalizer on a matrix, an integral, a sum, an nth root, an absolute value and d/dx.

**Result:**
- Comparisons: the engine returns `True`/`False` for decidable comparisons, including across units (`L ≡ 300·centimeter` with L = 3 m is `True`). Appending `\quad\text{true}` or `\text{false}` to the source gives a readable result in the D021 view. An incompatible comparison (`L ≡ 3·second`) stays unevaluated and now gets a `comparison-undecided` diagnostic. Before this, the cell showed nothing and the side panel showed the engine's `\top`.
- Matrices: the Compute Engine parses `\begin{pmatrix}1 & 2\\ 3 & 4\end{pmatrix}` as a `Matrix` and evaluates `\det` of it (−2). The failure is ours: the normalizer lexes the environment name `pmatrix` as an identifier (`\begin{\operatorname{pmatrix}}`).
- `\int_0^1 x\,dx` and `\sum_{n=1}^{3} n` fail in our normalizer, which treats `_0` and `_{n=1}` as index subscripts. `\sqrt[3]{8}` (Root), `|x|` (Abs) and `\frac{d}{dx}x^2` (D) pass through.
- MathLive's menu and virtual keyboard can insert many such constructs (matrices, integrals, sums, limits, colors, text). Most are outside the Phase 1 scope (PROJECT.md: matrices and calculus are Phase 7), and today they produce a generic "cannot parse" error.

**Implication:** Comparison display is a small change (D022). For the editor, what students can insert should match what the cell language supports: limit MathLive's menu and virtual keyboard to supported constructs, and give a specific "not supported yet" error for others (for example pasted matrices). The engine's own support for matrices, roots and derivatives is good news for Phase 7, but our lexer must learn to leave LaTeX environments and big-operator limits alone.

### F033 — The Compute Engine supports user-defined functions natively, with call-time values and units

**Question:** Can the engine handle `f(x):=x^2` / `f(2)=`, multi-argument functions, units, and which values do other names in the body take?

**Test / experiment:** probe 52 (engine directly, plus our normalizer for the LaTeX MathLive produces, `f\left(x\right)`).

**Result:**
- `f(x)\coloneq x^2` and `f\left(x\right)\coloneq x^2` both parse as `["Assign","f",["Function",["Block",["Power","x",2]],"x"]]`; evaluating binds `f`, and `f(2)` gives 4. Our normalizer passes multi-letter function names through correctly: `KE\left(m,v\right)\coloneq\frac{m\cdot v^2}{2}` parses as a two-parameter `Function`.
- Units pass through: `KE(2 kg, 3 m/s)` gives `["Quantity",9,"J"]`.
- Other names in the body take their values **at the call**: `g(x):=a·x`, `a:=2` → `g(3)` = 6; then `a:=5` → `g(3)` = 15.
- Parameters hide outer names: with `x:=100`, `h(x):=x+1` gives `h(2)` = 3.
- Wrong argument count throws: `Too many arguments for function "(x) => x^2": expected 1, got 2`. A bare `f` evaluates to the symbol `f` with no error, so a "requires n arguments" message must come from our layer.
- Not yet run through `replay.mjs`. Two gaps are clear: our reference analysis (D002) would report the parameter `x` as an undefined name, and self-reference must be detected by us (the probe's recursion test was not normalized and is inconclusive).

**Implication:** Functions need little engine work; the notebook layer must handle parameters in reference analysis, argument-count errors, the bare-name case, and a recursion check. See D024.

### F034 — macOS Chrome's Open dialog can grey out .smnb files when filtered by type

**Question:** Why did the first Open show a saved notebook greyed out and unselectable, when cancelling and opening again let it be selected (owner's manual trial, Phase 1b)?

**Test / experiment:** `mdls` on a notebook saved by the app (`~/Downloads/test1.smnb`); E2E `e2e/open-picker.test.ts` with a fake picker that records its options.

**Result:**
- macOS gives `.smnb` a placeholder type, `dyn.ah62d4rv4ge81g5psqk`, because no installed app registers the extension. Its content-type tree is only `public.data` / `public.item`, so macOS does not treat the file as JSON.
- Open passed the filter `{ 'application/json': ['.smnb'] }`. Chrome hands that filter to macOS's native dialog, which matches files by content type. Matching a placeholder type appears to be unreliable on the dialog's first showing. This could not be reproduced headless, so the mechanism is inferred, not observed.

**Implication:** Open passes no type filter, so every file is selectable. Anything that is not a notebook is still rejected with a message (D017). Save keeps the filter so it suggests `.smnb`. Confirm by hand in Chrome on macOS.

### F035 — The engine reads a call as a call only once the name is bound to a function

**Question:** Does the engine's raw (non-canonical) parse, which our implied-multiplication check relies on, read MathLive's `f\left(3\right)` as a call?

**Test / experiment:** probe 53 (`phase0/probes/53-function-calls.mjs`), engine 0.148.0; earlier ad hoc probes while planning Phase 1c.

**Result:**
- In a fresh engine, every call form parses raw as implied multiplication: `f(2)` gives `["InvisibleOperator","f",["Delimiter",2]]`, and so do `f(3)^2`, `2\cdot f(3)` and the `\left(…\right)` forms. (A name the engine has already seen in a canonical parse of `f(…)` can parse differently, so results depend on earlier parses.)
- After `ce.assign('f', ['Function', …])`, all of them parse as calls: `["f",2]`, `["Power",["f",3],2]`, `["Multiply",2,["f",3]]`. Real implied multiplication after a call, `f\left(3\right)\left(2\right)`, still shows an `InvisibleOperator`.
- `ce.assign` can rebind a name from a function to a value and back (`f:=3` then `f·2` gives 6; `y:=2` then a function, `y(4)` gives 8). `ce.declare('g','function')` locks the type: a later `ce.assign('g',3)` gives an `incompatible-type` error.
- Parameters hide globals (`x:=100`, `h(x):=x+1`, `h(2)` gives 3).

**Implication:** Phase 1c binds every function with `ce.assign` as soon as it is defined, and binds a placeholder function for a definition that failed, so later calls parse as calls. It never uses `ce.declare` for functions. Calls are validated at the token level (name, argument count) before the engine parses the cell.

### F036 — Marked student names (`u_…`) parse as single symbols and never collide with engine names

**Question:** Can every student name be prefixed with a marker inside the engine (D028), so that names such as `lb`, `Pi`, `e`, `Power` or `N` stop colliding with the engine's own names?

**Test / experiment:** probe 54 (`phase0/probes/54-name-markers.mjs`), engine 0.148.0; the app's unit and E2E suites after the change.

**Result:**
- Unmarked, `\operatorname{lb}` parses as `Lb`, `\operatorname{mod}` as `Mod`, `\operatorname{Pi}` as the constant and `\operatorname{e}` as `ExponentialE` (the collisions behind F024 and D018).
- Marked, every form parses back as exactly one symbol: `u_x`, `u_e`, `u_i`, `u_lb`, `u_mod`, `u_and`, `u_Pi`, `u_N`, `u_Power`, `u_x_abs`, `u_x_1`, `u_meter`, `u_u_x` (a name `u` with the label `x`).
- Marked names behave normally in expressions (`2·u_x²/u_y`), and implied multiplication next to them is still visible (`2u_x` gives an `InvisibleOperator`).
- Binding a student function to `u_Power` leaves the engine's `Power` intact (`2^3` gives 8, `u_Power(2,3)` gives 6). Binding `u_e := 3` leaves the constant e at 2.718….

**Implication:** D028 is implemented in `app/src/lang/names.ts` (`MARK`, `mark`) and `app/src/eval/units.ts`. The forbidden-word list (`ENGINE_RESERVED`), the Phase 1c engine-function check and the `e`/`i` declarations are removed. Greek and Δ names keep their own `__` marker.

### F037 — Engine unit symbols for the unit-table core; the micro sign

**Question:** Which SI unit symbols does the Compute Engine accept inside `Quantity`, do derived units combine into named units, does a customary conversion come out right, and can a micro sign be part of a unit symbol (D031)?

**Test / experiment:** probe 55 (`phase0/probes/55-unit-core.mjs`), engine 0.148.0, run from `app/` (it imports the app's lexer).

**Result:**
- `Quantity` accepts any symbol, even `xyz`, so acceptance proves nothing; what matters is whether units combine.
- These combine into named units: `N·m → J`, `J/s → W`, `V·A → W`, `kg·m/s² → N`, `V/A → ohm` (the engine's symbol for the ohm is `ohm`), `Wb/m² → T`, `C·V → J`, `F·V → C`, `H·A → Wb`, `lm/m² → lx`, `Gy·kg → J`, `ohm·A → V`. `Hz·s` and `Bq·s` give plain numbers.
- `S` (siemens) does not combine (`S·V` stays `S·V`); defined as `A/V` it does (`2 A/V · 1 V → 2 A`).
- `rad` does not combine with plain numbers (`2 rad + 1` stays unevaluated).
- `4.4482216152605 N / 0.00064516 m²` gives `6894.757… Pa` (the psi).
- The lexer reads `µ` (U+00B5) and `μ` (U+03BC) as single characters, not as part of a name, and `\mu m` as the Greek letter μ followed by the name `m`.

**Implication:** The core binds SI base and derived units by their engine symbols, with `ohm` for the ohm and siemens as `A/V`. Radian and steradian are plain numbers (1), and the degree is π/180, so angles work in trigonometric functions. Micro symbols in the default table use ASCII `u` (`um`, `us`, `ug`, `uA`), as some engineering software does; `µ` is not part of a name.

### F038 — The engine names any m²/s² result in grays

**Question:** Why did `ρ(300·K, 100000·Pa)=` show `1.161·Pa/Gy` (owner's trial, 2026-12-02)?

**Test / experiment:** a short script run from `app/`, engine 0.148.0, evaluating `Quantity` products and quotients and printing `.evaluate().N().json`.

**Result:**
- Any intermediate result with the dimension m²/s² becomes `Gy`: `(3 m/s)·(3 m/s)` → `9 Gy`; `287 J/(kg·K) · 300 K` → `86100 Gy`; `J/kg` → `Gy`. A later quotient keeps it: `p/(R·T)` → `1.161 Pa/Gy`.
- Other combinations are kept as written: `N/kg`, `W/m²`, `J/(kg·K)`, `kg/m³`; `1/s` stays `s⁻¹` (not Hz).
- `UnitDimension` (F002) gives the right dimension for all of these, for example `Pa/Gy` → `[-3,1,0,…]`, the dimension of kg/m³.

**Implication:** The unit the engine returns is not fit to show. The app chooses the shown unit from the dimension itself (D036).

### F039 — The engine computes plain-number arrays, but not arrays with units; its raw parse keeps product order

**Question:** Can vectors and matrices with units be evaluated by the Compute Engine (D038)?

**Test / experiment:** short scripts run from `app/`, engine 0.148.0, 2026-12-03: `box(...).evaluate().N()` on lists, matrices and quantities; `ce.parse(latex, { form: 'raw' })` on vector expressions with `\operatorname{u_x}` names.

**Result:**
- Plain numbers work: `2·[1,2,3]`, sums, `Dot` (32), `Cross` (`[-3,6,-3]`), `Norm` (5), `Determinant` (−2), `Inverse`, matrix × vector.
- Units do not: `[1,2,3]·Quantity(1,m)` → `Quantity(NaN, m)`; `Quantity([1,2,3], m)` survives alone but any arithmetic gives `NaN`; lists of quantities add and scale, but `Dot`, `Norm`, `Total` and `Determinant` stay unevaluated; mixed units times a quantity give `NaN`.
- The raw parse keeps operand order (`M^{-1}·b` → `Multiply(Power(M, Negate(1)), b)`; the canonical form reorders it to `b·M⁻¹`). `\cdot` and `\times` both give `Multiply`; `\star` gives `Star`. `pmatrix`/`bmatrix`/`matrix` give `Matrix`; `\left|x\right|` `Abs`; `\left\Vert x\right\Vert` `Norm`; `x^{T}` and `x^{\top}` `Transpose` (but a resolved `\operatorname{u_T}` exponent is a power of tesla); `\det(M)` `Determinant`, whose canonical parse is invalid for a symbol of unknown type.
- Element symbols such as `u_x__i2`, `rho____i0` and `u_M__i1_2` survive `\operatorname{}` unchanged; a negative index (`u_x__i-1`) does not.

**Implication:** The app evaluates array expressions itself on the raw parse, with `\times` rewritten to `\star` (D038).

### F040 — `"` switches MathLive to text only with a real Shift; a declared `linspace` parses as a call; per-call timings

**Question:** How are plot labels typed, how does the engine parse `linspace`, and how fast is element-wise evaluation (D039)?

**Test / experiment:** e2e probes in Chrome with Playwright, and short scripts from `app/`, MathLive 0.111.0, engine 0.148.0, 2026-12-03.

**Result:**
- MathLive's own binding `shift+[Quote]` (on the English layouts it recognises) switches between math and text; the cell stores `a\text{Time (s)}+1`. Playwright's `keyboard.type('"')` sends no Shift and inserts a literal `"`; `press('Shift+Quote')` behaves like a real key. Shift+Alt+T switches to text on any layout.
- Unknown to the engine, `\operatorname{linspace}\left(0,10,21\right)` is `InvisibleOperator(linspace, Delimiter(…))`; after `ce.declare('linspace', 'function')` the raw parse is `["linspace", 0, 10, 21]`.
- Evaluating one call: a user function with units about 0.09 ms, a built-in about 0.01 ms (Node); Chrome is about three times faster. Three 1000-point curves of a user function evaluate in about 210 ms in Node.

**Implication:** The app handles the `"` character itself (by `KeyboardEvent.key`, so on any layout): it switches to text with a visible `"` and back, because MathLive's own binding shows no quote marks at all, which the owner found confusing; `createEngine` declares `linspace`; a 10000-point cap keeps a curve near one second at worst, and the scheduler (D039) keeps typing responsive.

### F041 — The engine evaluates an imaginary number times a unit to zero

**Question:** What does `√(−1)·m` give (found while testing NaN elements, D039)?

**Test / experiment:** `ce.box(['Multiply', ['Sqrt', -1], 'u_meter']).evaluate()` from `app/`, engine 0.148.0, 2026-12-03.

**Result:** `["Quantity", 0, "m"]`: the imaginary part is dropped silently (`√−1` alone is `Complex(0, 1)`). So `sqrt(-1)*meter=` showed 0 m in an ordinary cell.

**Implication:** When a result is a quantity of magnitude exactly 0, the app checks the expression for a non-real factor multiplied by a unit and treats the value as not a number (`imaginaryTimesUnit` in `app/src/eval/units.ts`). Not caught: the same product inside a user function's body (`f(t):=√(t−1)·m` gives 0 m at t = 0).

### F042 — LaTeX in a math cell or plot label can restyle the page; macros that drop the styling stop it

**Question:** Do MathLive's `\htmlStyle`, `\cssId`, `\class` and `\htmlData` in a notebook's math reach the page, and does overriding them with macros neutralize them (guard 5 of D041)?

**Test / experiment:** `phase0/probes/56-latex-html-commands.mjs` (MathLive 0.111.0, Chromium 153, 2026-12-03): `convertLatexToMarkup` with and without macros `{ htmlStyle|cssId|class|htmlData: { args: 2, def: '#2' } }`; in the app, math cells loaded with `\htmlStyle{position:fixed;top:0;left:0;width:100vw;height:100vh;background:red}{x}` (edit field, result view, a plot legend) and with `\cssId`, `\class`, `\htmlData`, then searched for elements covering the viewport or carrying the probe's id, class or data, including inside shadow roots.

**Result:** Without macros, all four commands pass through `convertLatexToMarkup`, and in the app a `<span>` covers the whole viewport from a math cell's edit field and result view; the id, class and data appear on elements. (The probe's plot case drew no plot: the evaluator rejects `\htmlStyle` in an expression, so typed math cannot reach a plot label or legend today; the covering span there came from the cell's edit field.) With the macros set on each math-field (and passed to `convertLatexToMarkup`), nothing covers the viewport and nothing carries the probe's markers; the cell's source still contains the command, and its content (`x`) is still drawn.

**Implication:** A shared notebook, and since D041 a one-click link, could cover or imitate Parhelion's page. The app sets the four macros on every math-field and passes them wherever it draws LaTeX itself (plot labels and legends, as a precaution; Markdown math, which also keeps showing such math as source; the Units dialog, which draws a notebook's own unit definitions). `\style`, in the Markdown guard's list, is not a MathLive command.

### F043 — A unit times an exact transcendental value (`sin 1`, `ln 2`, `e⁻¹`) does not evaluate to a number

**Question:** Why did a help-page plot of `300·K − 40·K·exp(−u/(10·minute))` lose its points at whole-number ratios (found while writing the help notebooks, D042)?

**Test / experiment:** `evaluateNotebook` from `app/` (engine 0.148.0, 2026-12-03), one cell each: `40\cdot K\cdot\exp\left(-1\right)=`, `2\cdot m\cdot\sin\left(1\right)=`, `2\cdot m\cdot\ln\left(2\right)=`, `\exp\left(-1\right)\cdot K=`, and for comparison `40\cdot K\cdot\exp\left(1\right)=`, `40\cdot K\cdot\exp\left(-0.5\right)=`, `2\cdot m\cdot\sqrt{2}=`, `2\cdot m\cdot\pi=`, `2\cdot m\cdot\exponentialE=`; and a function `a(u):=300\cdot K-40\cdot K\cdot\exp(-u)` applied to `linspace(0,2,3)`.

**Result:** The first four show no value and the warning "this does not evaluate to a number"; the comparisons all evaluate (108.7 K, 24.26 K, 2.828 m, 6.283 m, 5.437 m). Element-wise, `a(z)` is 260 K, NaN, NaN: every element whose `exp` argument is an exact non-zero integer is NaN. The same expressions without units evaluate (`300-40\cdot\exp(-u)` gives 260, 285.3, 294.6).

**Traced (2026-12-03):** The cause is in the engine. The app binds each unit name to a `Quantity` (`u_meter` is `["Quantity", 1, "m"]`), and the engine's exact `evaluate()` of a `Multiply` that holds a `Quantity` multiplies the `.re` of the other factors. `.re` is a precomputed numeric value, filled in only for forms the engine recognizes directly (decimals, `Sqrt(2)`, `Pi`, `ExponentialE`); for a function application kept exact (`Sin(1)`, `Ln(2)`, `Divide(1, ExponentialE)`) it is NaN, meaning "not computed here", not that the value is undefined. The product code takes that NaN as the factor, so the magnitude is NaN. `.N()` of the same expression is right (`["Multiply", ["Quantity", 1, "m"], ["Sin", 1]]` gives 0.8415 m). A user function's body is evaluated exactly when it is called, so `.N()` of a call is still NaN.

**Implication:** An ordinary formula with units (Newton cooling, decay, a sine of a whole number of radians) failed with a misleading warning. Fixed in the app (`app/src/eval/evaluate.ts`), since the engine is pinned: when exact evaluation gives a quantity with a NaN magnitude, the expression is evaluated numerically instead (a true NaN stays NaN), and user function bodies are given to the engine as `["N", body]`. Test: "a unit times an exact transcendental value evaluates (F043)" in `app/test/elementwise.test.ts`. The plotting help page still uses the decimal coefficient it chose to avoid this; it is correct either way.

### F044 — A plot's default y-axis label draws its unit on top of the math

**Question:** Why is the y-axis label of `plot(time, drop(time))` unreadable (reported by the owner from the live app, 2026-12-03)?

**Test / experiment:** Owner's screenshot: cells `time:=linspace(0\cdot s,3\cdot s,31)` and `plot(time, drop(time))`, where `drop` returns metres. Reproduced in an e2e probe (Chromium, MathLive 0.111.0, 2026-12-03) measuring the label's boxes and the client rectangles of its text.

**Result:** The y-label should read "drop(time) (m)". The math `drop(time)` is drawn rotated, but the "(m)" text lies over the "time)" part of it, so the label reads as "drop(ti̶m̶e̶)" with letters stacked. The x-axis label and keyword labels (`ylabel="…"`, plain text only) are not affected.

Measured (page y, px): the unit text spans 420–462 and the math element 462–550, so the element boxes do not overlap; but the math's drawn glyphs span 425–514, overlapping the unit by about 37px. `.chart .y-label` (`app/web/index.html`) used `writing-mode: vertical-rl` plus `rotate(180deg)`, and MathLive's markup does not lay out in a vertical writing mode, so its glyphs spill past its own box while the unit text that `labelElement` (`app/src/ui/plot-view.ts`) appends flows into that space.

**Implication:** Fixed: the label's content is an inner span laid out horizontally, which the y-label rotates by −90° as a whole. Test: "a y-axis label drawn as math keeps its unit clear of the math (F044)" in `app/e2e/plots.test.ts`. It compares the drawn glyphs' extent, not element boxes, since the boxes did not overlap even when the label was broken.

### F045 — A click sometimes jumps the notebook to a long blank area below the last cell

**Question:** Why does a click in the notebook (probably in a Markdown cell) sometimes scroll the page to the bottom of a long blank area below the last cell (reported by the owner from the live app, 2026-12-03)?

**Test / experiment:** Owner's report: 5 or 6 times in a few minutes of review, not reproducible on demand; the owner then has to scroll up a long way to the cells. Then an e2e probe (Chromium, 2026-12-03): two Markdown cells of about 450 characters and two math cells; measured the hidden textareas, the page height and `scrollY`, then clicked the first Markdown cell.

**Result:** Each hidden textarea was 8915px tall and the page 9194px tall, against 448px of cells; clicking the first Markdown cell scrolled the page to y = 8485, the reported jump. The cause: a Markdown cell that is not being edited keeps its source `textarea` in the page, hidden by `.cell.markdown:not(.editing) textarea.source { position: absolute; width: 1px; height: 1px; opacity: 0 }` (`app/web/index.html`). `TextView.fit()` (`app/src/ui/text-view.ts`) sets an inline `style.height` from `scrollHeight`, and it runs from `requestAnimationFrame` when the cell is created, while the cell is not being edited. At 1px wide the text wraps about one character per line, so `scrollHeight` can be thousands of pixels; the inline height overrides the stylesheet's `1px`. That gives an invisible box hanging below the cell that makes the page taller. Focusing the textarea then scrolls to its caret using the stale height. It was intermittent because it depends on which cells had not been edited since the notebook loaded and on the length of their text.

**Implication:** Fixed: `fit()` clears the inline height of a Markdown cell's area unless the cell is being edited, and runs on blur. After the fix the page is 720px tall and the click does not scroll. Test: "a Markdown cell not being edited adds no height to the page, and clicking it does not scroll (F045)" in `app/e2e/cell-types.test.ts`.

### F046 — A display in requested units shows a label as `Γ . avg`, not as a subscript

**Question:** Why does `Γ.avg=K/km` show "Γ.avg = 4.303·K/km" with the label inline, when `Γ.avg:=…` and `Γ.avg=` show Γ with the subscript avg (reported by the owner from the live app, 2026-12-03)?

**Test / experiment:** `evaluateNotebook` from `app/` (2026-12-03) with `\Gamma.avg\coloneq4.303\cdot\frac{K}{km}` and `m.air\coloneq2\cdot kg`, then each of `\Gamma.avg=`, `\Gamma.avg=\frac{K}{km}`, `m.air=`, `m.air=g`; and `print(lex(…))` of `\Gamma.avg` and `m.air`.

**Result:** `\Gamma.avg=` and `m.air=` show `\Gamma_{\mathrm{avg}}` and `m_{\mathrm{air}}`. `\Gamma.avg=\frac{K}{km}` shows `\Gamma . avg=4.303\cdot\frac{\mathrm{K}}{\mathrm{km}}`, and `m.air=g` shows `\mathrm{m} . air=2000\cdot\mathrm{g}`: the name m is even drawn as the unit metre. A display in requested units builds its left side from tokens with `print` (`app/src/lang/lexer.ts`), which puts a space on each side of the `.` token (`\Gamma . avg`, `m . air`), because its spacing rule treats `.` like a letter or digit; a plain display uses the cell's source as typed. `upright` (`app/src/lang/upright.ts`) finds a label only as `.label` directly after the name, so it misses the spaced form, and then treats the bare `m` as a unit.

**Implication:** Any label on the left of a display in requested units was drawn wrong, and a name next to it could be drawn as a unit. Fixed: `print` writes a `.` followed by a name with no spaces around it, as typed. Test: "a display in requested units shows a label as a subscript (F046)" in `app/test/evaluate.test.ts`.

### F047 — Math cells are drawn a third larger than the text and math of Markdown cells

**Question:** Why does math in a math cell look 30–40% larger than the text of a Markdown cell, and its math (reported by the owner from the live app, 2026-12-03)?

**Test / experiment:** Owner's screenshot (a Markdown cell with inline and display math, then math cells `V:=40·m³` and `e:=20·hPa`); the font sizes in `app/web/index.html`, 2026-12-03.

**Result:** The page's text is `body { font: 15px/1.4 system-ui }`, which a Markdown cell's text and its math inherit. A math cell's field (`.slot math-field`, used for both the edit field and the result view) is `font-size: 1.25rem`, which is 20px with the browser's default 16px root size, not 1.25 × 15px. 20/15 = 1.33, so math cells are a third larger. Nothing in DECISIONS.md sets either size.

**Implication:** The two sizes had been set independently, not chosen as a pair. The owner chose the text's size for math cells, with plots scaled to match (D043).

### F048 — `/` takes only the last factor as the numerator; a selection becomes the whole numerator

**Question:** What does `/` put in the numerator when a math cell already holds a product, and is there a way to widen that today (owner's request for a scope key, 2026-12-04)?

**Test / experiment:** An e2e probe in the app (MathLive 0.111.0, Chromium, 2026-12-04): typing into an empty math cell and reading its source.

**Result:**
- `a*b/c` gives `a\cdot\frac{b}{c}`; `a+b/c` gives `a+\frac{b}{c}`.
- `a*b`, then Shift+← three times (selecting `a·b`), then `/c` gives `\frac{a\cdot b}{c}`.
- `(a*b)/c` gives `\frac{\left(a\cdot b\right)}{c}`: the parentheses stay, visible, in the numerator.
- `a*b`, Space, `/c` gives `a\cdot\frac{b}{c}`: Space does nothing to the scope.

**Implication:** (Built on by D045: Space marks the group.) MathLive already puts a selection in the numerator, so a scope key can be built on selection: each press widens the selection to the next enclosing group, then `/` (or `^`, `√`) acts on it. Shift+← works now but is slow, is not discoverable, and selects by characters, not by groups.

## Phase 0 exit assessment

*(Updated after the Mathcad-style entry experiments F010–F012; F004/F005 above describe the original `\\mathrm`/`\\coloneq` entry model run with `replay(nb)` and are superseded by `replay(nb, {mathcad:true})` for this direction.)*

**Is MathLive + Compute Engine sufficient for Phase 1?** Yes. Phase 1 (scalars, arithmetic, powers, functions, sequential evaluation, save/load) works today, subject to D001–D003 wrappers. For Phase 2, the engine provides Quantity/units/dimension vectors, but dimension *checking*, unit entry and a wider unit table (psi, lbf, °C) need work; SymPy/Pint is **not** demonstrated to be needed yet. Reassess at Phase 2 with the F003/F005 gaps as the concrete test list.
