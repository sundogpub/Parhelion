# TODO

Open items that are not yet decisions. Move to `DECISIONS.md` once resolved.

## Constants and numeric resolution (π, e, i)

Raised 2026-10-12; evidence in `FINDINGS.md` F019.

- (Resolved 2026-11-30 by D019 / F027: `=` always displays a number.)
- `ce.precision` is settable (21 digits by default; 50 worked for π, probe 29), which supports the deferred precision option.
- (Resolved 2026-11-30 by D018 / F026: `e` and `i` are free names; the constants are Shift+Option+E / Shift+Option+I (changed from Cmd+E / Cmd+I, F029) and render upright in MathLive.) Remaining:
  - (Owner reports 2026-11-30 that Shift+Option+E/I and Ctrl+= work in their browser checks; Chrome confirmed in F029.)
  - Add a way to enter the constants without a shortcut (symbol button or MathLive virtual keyboard), since extensions or OS settings can claim any chord.
  - Check Shift+Alt+E / Shift+Alt+I on Windows/Linux (Alt+Shift alone switches keyboard layouts on Windows).
  - Make sure the normalizer never emits a bare `\mathrm{e}` or `\mathrm{i}`, which the engine reads as the constants (F026).

## Display-unit request (`x=<quantity>`)

Syntax settled by D015 / F023 (plain `=` displays, bold `=` compares); evidence in F022. Remaining:

- Decide whether to show a placeholder cue after `=` (Mathcad did) so the unit slot is discoverable.
- Decide how leftovers are rendered when units mismatch (currently kept separate, not cancelled).
- Extend the unit table (e.g. `kilowatt`, other prefixed and common units).
- Check Ctrl+`=` on a real Mac keyboard and that the bold `=` is visually distinct enough.
- Dimension errors for comparisons of incompatible quantities (`L ≡ 3 second` currently stays unevaluated).

## Reserved names vs. common unit abbreviations

Raised 2026-10-12; evidence in `FINDINGS.md` F024.

- (Update 2026-10-12: Greek spellings, including `psi`, are free names under D016.) (Resolved 2026-11-30 by D028 / F036: `lb`, `deg`, `Pi` and the other engine words are now ordinary names.) Still open: whether to provide common units built in (`poundf`, `psi`, `degree`, …).
- (Done in Phase 1b: errors and diagnostics are shown under each cell.)
- (No longer needed after D028: there is no reserved set beyond the built-in units and function words, listed in CELL_LANGUAGE.md.)

## Unit set

- Owner's direction (2026-10-12): ship a comprehensive set of units eventually; the machinery matters now. Built-ins are immutable (D011), so a built-in `psi` would make a student's own `psi := …` an error; decide naming policy for abbreviations (full names vs. common abbreviations) when the set is built.

## Units shown upright, unit table, and modules

Raised by the owner 2026-12-02. (The unit table is decided and implemented by D031, the redefinition warning by D032, and modules by D033; see `CELL_LANGUAGE.md` §5 and §10. The notes below keep the recorded direction.)

- Render units upright (roman), not italic, as typeset physics does: `3·m`, not `3·𝑚`.
- Direction (owner, 2026-12-02):
  - **Defer units that students define in cells** (`cm := 0.01*meter`): in a cell a unit looks like any other definition (`L := 3*meter`), so the app cannot tell it is a unit. Such definitions keep working as ordinary names, shown in italics.
  - **A notebook-level table of custom units**, each defined from the built-in units (`cm = 0.01 meter`, `psi = poundf/inch^2`). The table's units are global to the notebook: available in every section like the built-ins (D029), and rendered upright because the app knows they are units. The table is saved in the notebook file, so the notebook stays self-contained (like embedded images, D030).
  - **A user interface for creating and editing the table.** A teacher can predefine units with it, and any user (who may not be a student, and may have no teacher) can change them. Loading a shared table from a file into a notebook would copy it in.
  - **A unit name can be overridden per section.** A section that defines a name from the table (for example `m:3`, to use `m` as a variable or an index) uses it as an ordinary variable, in italics, throughout that section; other sections keep it as a unit. Named subscripts (`v.m`) are labels and never clash with units.
- Further direction (owner, 2026-12-02):
  - **Built-in units stay immutable** (D011): whatever the notebook's table contains, `meter:3` is always an error. Only units from the notebook's table can be overridden, per section.
  - **Overrides are section-only:** an override never reaches another section.
  - **Upright in results only.** The editable field keeps showing the source as typed; the stored source does not change.
  - **The table editor is a list of cells,** edited the usual way (a small notebook of unit definitions). Non-math cells (Markdown, raw) are allowed there for comments.
  - **One editable table:** the comprehensive unit set and common abbreviations ship as the default contents of the notebook's table, which users can edit, rather than as more immutable built-ins. The immutable built-ins would then be a small core (presumably the SI base and named derived units, by full name) from which the table's units are defined.
- More direction (owner, 2026-12-02):
  - **Overriding within a section:** the owner's inclination is to check whether the name has already been used as a unit earlier in the section, and to flag the redefinition if so (in the spirit of D027). Not yet decided.
  - **The table editor** opens from the menu bar (perhaps under a Settings menu). Its cells are checked like an ordinary chain of cells: a reference to a name not defined above it is an error.
  - **A unit removed or renamed** in the table makes the cells that use it show the usual undefined-name error.
  - **Modules:** tables are importable and exchangeable, by analogy with Python's `import`. A course-specific module could hold a unit table and possibly function definitions, and be loaded into a notebook (perhaps under Settings). This subsumes the "named blocks of common definitions" idea under the section-break item below.
- The immutable core (discussed 2026-12-02). The units are recognised by the Compute Engine, not MathLive; the engine's catalogue uses SI symbols (`m`, `kg`, `Pa`, `h`, `L`, …). Making the engine's whole catalogue the core *under those symbols* would forbid most single letters as variables (`m`, `s`, `g`, `h`, `N`, `L`, `A`, `K`, `V`, …), let an engine upgrade (pre-1.0) forbid names existing notebooks use, and fill the namespace with obscure units. Proposal: the core is everything the engine recognises **under full names only** (`meter`, `pascal`, `liter`, `hour`, …), which are almost never wanted as variables; the short symbols go in the editable default table, where section overrides apply. To check first: whether the engine exposes full names for its units (if not, keep our own mapping, as `app/src/eval/units.ts` does now).
- Decided (owner, 2026-12-02):
  - **Override rule:** a section may define a name from the unit table as a variable; if that name has already been used earlier in the same section, the definition gives a warning (D032; first recorded here as an error, then changed to a warning by the owner).
  - **Modules** are JSON files (or similar) holding a unit table and possibly constants and function definitions. Updating a module should update the notebooks that use it without changing the notebooks themselves.
  - **How modules travel (owner, 2026-12-02): no server.** The app is a static page and a browser can only read files the user picks or URLs whose host allows it, so updates that reach students with no action at all would need a server; the owner does not want one for this. Chosen:
    - **Embedded copy (A):** every notebook that uses a module stores a copy of it, with the module's name and version. The notebook stays one file that works offline and can be sent to students as is.
    - **A module library in the app (B):** a user installs a module file once (like `pip install`); the app keeps it in browser storage. A notebook uses the installed version of its module when there is one, else its embedded copy. Installing a new version updates every notebook on that browser the next time each is opened, and the notebook's embedded copy is then refreshed.
    - **Changes are visible:** when the version a notebook last used differs from the one now in effect, the notebook says so (for example "This notebook used physics101 v1; v2 is installed. Results use v2."), like the notice for a different math engine version (D017).
    - **Optional URL source (C), for instructors who can host a file** where browsers may read it (for example GitHub Pages; many course sites and Google Drive block this). A Settings menu entry such as "Add URL for predefined constants and functions". A module from a URL updates when the file there changes; the embedded copy keeps the notebook working offline or when the URL fails.
- Closed: the core (D031); the module file format, the library, several modules per notebook, name clashes, and a module neither installed nor reachable (its embedded copy, with a notice): all decided by D033.

## Notebook files (save/load)

Raised 2026-11-30; decided parts are in `DECISIONS.md` D017.

- Confirm current Safari and Firefox support for `showOpenFilePicker` / `showSaveFilePicker` before building the fallback.
- Settle the file extension (`.smnb` is tentative). (Opening files from a URL: decided in D041, `?open=`.)
- (Decided in Phase 1b: localStorage, written on every change; restored silently on the next visit with the notice "Restored unsaved work from your last session."; cleared by Save, Open and New.)
- (Decided in Phase 1b: New and Open ask "Discard unsaved changes?"; the file name is shown in the toolbar and page title, with • when unsaved.)
- Owner to check in Chrome: Save overwrites the opened file in place (File System Access API; not testable automatically). Safari/Firefox use the download fallback.
- Decide whether loading a file written by a different Compute Engine version only warns, or re-runs and reports cells whose results changed.

## Number display format

Raised 2026-11-30; the default is decided by D020 (evidence F027, F028). Remaining:

- (Settled 2026-11-30: trailing zeros stay trimmed by default, D020.)
- Later (owner's direction 2026-11-30): user options for display precision (default 4 significant figures) and trailing zeros (default trimmed). Still to decide then: per cell or per notebook, and whether the setting is saved in the file (D017).
- Check how `1.234\times10^{-2}` and `2\,\imaginaryI` look in a MathLive display cell, and whether units after a scientific number need parentheses or extra spacing.

## Result display vs. undo (Phase 1 UI)

Raised 2026-11-30; evidence in `FINDINGS.md` F030 (and F021).

- (Resolved 2026-11-30 by D021 / F031: results are shown in a read-only view, never in the editable field; confirmed by the owner's trial.)

## Cell language

Raised 2026-11-30; see `CELL_LANGUAGE.md` sections 9 and 10.

- (Resolved 2026-11-30 by D022 / F032: comparisons show true/false.)
- (Decided 2026-11-30 by D023: Phase 1 limits the menu and virtual keyboard to supported constructs; long-term, support as much of MathLive as possible.) Phase 1b contents: menu = Insert (absolute value, nth root), cut, copy, paste, select all; virtual keyboard = a digits-and-operators layout plus MathLive's Greek layout (`app/src/ui/menu.ts`). "Not supported yet" errors cover matrices, integrals, sums, products and limits.
- (Settled 2026-12-01: `e` and `i` as function names need no special handling; since D028 they are ordinary names, and the owner sees no reason to treat them differently.)
- The normalizer mangles LaTeX environments (`\begin{pmatrix}`) and big-operator limits (`\int_0^1`, `\sum_{n=1}`); fix when those constructs are added (F032).
- (Decided 2026-11-30 by D024 / F033: user-defined functions, call-time values, no recursion, arity errors.) Body names must be defined above the definition (owner, 2026-11-30). Remaining: run functions through the notebook replay (parameters in reference analysis, recursion check).

## Cell types (text, math, Markdown)

Raised by the owner 2026-11-30.

- (Decided and implemented 2026-12-02 by D030: math, Markdown and raw text, switched with the toolbar menu "Cell"; Markdown with Jupyter-style math and embedded images.) Remaining ideas: values from the notebook inside Markdown ("the speed is {v}"); KaTeX if MathLive cannot draw the LaTeX students need.
- Original note: let each cell be switched between types, as in Jupyter: **raw text**, **computable** (today's math cell), and **Markdown**. The phase is not yet chosen.
- Questions to settle before building it:
  - The file format. Cells are `{id, source}` today (D017). An optional `type` field that defaults to math would keep existing files valid without a new `formatVersion`. Decide whether to do that or to bump the version.
  - Evaluation. Text and Markdown cells are presumably skipped. Decide whether a Markdown cell may show defined values inline (for example, "the speed is {v}").
  - Math inside Markdown (`$…$`). Decide whether it is rendered with MathLive's static renderer, and whether it is display-only.
  - The editing control. A text or Markdown cell needs a plain text editor, not a `math-field`. Decide what the keys are for changing type (Jupyter uses Esc then M/Y/R) and whether there is a toolbar control too.
  - What a cell's source becomes when its type changes, and how undo behaves across a type change.
  - Whether the AI layer (Phase 5) relies on cell types to tell prose and instructions apart from math.
  - Note (D029): the cell `type` field now exists (`math` or `section`). A text or Markdown cell would add a value to it.

## Settings menu

Raised by the owner 2026-12-02.

- A settings menu for values users may want to change: the image size limit for Markdown images (default 800 pixels, `app/src/settings.ts`, D030) and display precision and trailing zeros (see "Number display format"). Decide whether settings are per notebook (saved in the file) or per browser.

## Clearing names for a new section ("clear")

Raised by the owner 2026-11-30, alongside D026 and D027.

- (Decided and implemented 2026-12-01 by D029: a section-break cell; nothing carries over; built-in units always available; the break is a bar whose reminder shows while selected.)
- Possible future feature (owner, 2026-12-01): named blocks of common definitions (for example `g`, `cm`) that a section can import by name.
- Original note: add a statement or cell that makes the rest of the notebook start from scratch. It would forget every variable and function defined above it, so that a later section can reuse names such as `a` without the scope problems familiar from Mathcad. Under D026 and D027, the "defined once" and "cannot be redefined" rules would then apply per section.
- Questions:
  - How it is written: a keyword cell (`clear`), a section-break cell (this ties in with the cell-types item above), or a toolbar action.
  - Whether it can keep chosen names (for example `clear` except `g`, `rho`).
  - What units do: built-in units are never cleared, but should user-defined unit abbreviations such as `cm` be?
  - How it is shown, so that a reader sees where the scope starts again.

## Phones and tablets: support them, or desktop only?

Raised by the owner 2026-12-04, after trying the live site on a phone: a math cell offers only the numeric and Greek virtual keyboards, with no way to type letters, so names, units and functions cannot be entered and the app is unusable there. To decide: make Parhelion usable on phones and tablets, or declare it a desktop app, on the view that college STEM students almost always have a laptop or desktop and few would do homework on a phone.

- Cause: the app chooses the keyboards itself, `NOTEBOOK_KEYBOARD_LAYOUTS = [NUMERIC, 'greek']` (`app/src/ui/menu.ts`), and leaves out MathLive's own `'alphabetic'` layout. Adding it back is likely a one-line change that makes entry possible, though not comfortable; untested on a device.
- If desktop only: say so where a phone user will see it (a notice on a small touch screen, the About help page), so the page does not just look broken. Viewing a notebook on a phone (opened from a link, D041) may still be worth keeping readable.
- If phones and tablets are supported: beyond letters, the `"` text switch (F040), arrows and Tab between cells, the Cell menu, save and open dialogs, plots and comments at phone width, and touch selection all need checking on real devices; tablets with a hardware keyboard are the easier case. Medium to large.

## Requested features, in suggested order (owner, 2026-12-02)

Raised by the owner 2026-12-02. Order suggested by Claude, after modules (already the next design): smallest and most independent first, then the foundation the others need.

1. (Done 2026-12-03 by D037: `#` starts a comment to the end of the cell.) **Comments to the right of math.** A cell may carry a short plain-text comment shown to the right of its math, starting at a fixed column and wrapping as needed (as in Mathcad worksheets). Feasible and independent of everything else: a `comment` field on a math cell (file format), a second editable area beside the field, and a layout rule (what happens on a narrow screen: the comment moves below). Small.
2. (Done 2026-12-03 by D038, except: functions of whole vectors and element-wise functions, slicing, ranges, vectors in modules, mixed units.) **Vectors and matrices**, including vector operations in functions. The Compute Engine has lists and matrices and some linear algebra, and MathLive edits matrices (`pmatrix`); the app now rejects them ("matrices are not supported yet") and its normaliser mangles LaTeX environments. To settle first, with probes: units inside vectors (a vector of quantities, or a quantity with a vector magnitude); which operations work (element-wise arithmetic, dot and cross products, transpose, determinant, inverse, solving); whether a function such as `f(x):x^2` applies element-wise to a vector argument. **Design conflict to resolve:** today `x_j` is an *index subscript* that names a separate scalar `x_2` (D009); with vectors, `x_j` would naturally mean element j of the vector `x`. Also how vectors are entered (a matrix template, a range such as `1..10`) and displayed. Large; the foundation for plots.
3. ~~**x–y line plots**~~ — done (D039): `linspace`, functions element by element with NaN, and `plot(x, y1, …, xlabel="…")` drawn in SVG. Deferred: element-wise operators (`x^2` of a vector), `arange`, `xunit=`, legend names, markers for data, log axes, axis limits, a hover tooltip, a dark theme for charts, a function body using a whole vector, and F041 inside user function bodies. The vectors minor in which `x/0` showed NaN with no message is settled (a warning).
4. **Branches, then loops**, if feasible. Branches are the easier part: a piecewise definition (`cases`), which the engine evaluates; they fit the current cell language as an expression. Loops need a small programming construct inside a definition (as Mathcad's programming operators), which is a substantial language design: scope of loop variables, interaction with D024/D026/D027 (functions defined once, no recursion), and how results are shown. Many uses of loops are covered by vectors and ranges (item 2) and by sums. Largest and least certain; design after vectors.
5. **Complex quantities with units** (owner, 2026-12-03). Complex numbers without units work (`sqrt(-1)=` gives i, `e^{iπ}=` gives −1), but the engine cannot hold an imaginary magnitude with a unit: `√(−1)·m` evaluates to 0 m (F041; the app now reports "not a number"), and `√(−1·m)` to NaN·m^½ where the answer is i·m^½. Needed for AC circuit homework (impedance Z = R + iωL in Ω, phasor voltages and currents). Likely approach, as for vectors (D038): the app carries the real and imaginary magnitudes and the dimension itself, and sends only unit-free parts to the engine. To settle first: `i` vs `j` (engineers write j; `i` is already the constant, D018, and `j` is a common index name); display forms (a + bi, polar r∠θ, both); which operations (arithmetic, |Z|, arg, conjugate, Re, Im, powers and roots, exp of iθ); comparisons; complex elements in vectors. Medium; independent of items 3–4.
6. **Half-width cells** (owner, 2026-12-03). Stacked one-column math cells use the page inefficiently. The owner prefers a simple form to rows or grids: a toggle, from a menu in the cell or a keystroke, sets a cell to full or half width, and two successive half-width cells share one row. Everything else stays as it is: the notebook remains one ordered list read left to right, then down, so evaluation, file order and moving between cells do not change. Keeping a half-width cell wide enough for its content is the user's job. Considered and set aside: automatic packing of short cells (rows change with window width), a column count per section (rigid for long cells and plots), explicit multi-cell rows (more editing rules). To settle: the toggle's key and where its menu item lives; the file format (a per-cell flag); a half-width cell with no half-width neighbour (half a row with blank beside it, presumably); which cell types can be half width (math surely; Markdown, plots, sections?); where a comment (D037) goes in a half-width cell; on a narrow screen, whether the two halves stack. Small to medium.
7. **A key that widens what the next operation applies to** (owner, 2026-12-04). Typing `a*b/` puts only `b` in the numerator (F048); getting `a·b` there takes cutting and pasting, which is worse for nested fractions. Mathcad had a key (the owner does not recall which; I believe it was Space) that grew the "editing box" one enclosing group at a time, so `a*b`, the key, then `/` put `a·b` in the numerator. The owner suggests broadening →, which already leaves a subscript or superscript before the next character. A visible mark of the group that the next operation will take is essential. Found: MathLive puts a *selection* in the numerator, and Shift+← selecting `a·b` then `/` already gives `\frac{a\cdot b}{c}` (F048), so the feature is mostly a key that widens the selection by groups (last factor → product → sum → the enclosing parentheses or fraction), plus a display of the selection, rather than new fraction logic. To settle: which key (→ already moves the caret and leaves groups, so overloading it may surprise; Space is free in math cells today); whether it should also apply to `^`, `√` and `_`; how the widened group is shown (MathLive's selection highlight, or a Mathcad-style box); and whether one key cycles back to the start or another key narrows. Small to medium; independent of the other items.
