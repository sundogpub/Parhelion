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

- (Update 2026-10-12: Greek spellings, including `psi`, are free names under D016.) `lb` and `deg` (engine function names), `Pi`, and about 25 other short names cannot be used as variable names. Decide whether to provide common units built in (`poundf`, `psi`, `degree`, …), allow the names, or keep errors.
- Make the error for an invalid cell visible on the cell itself, not only in the side panel (UI).
- Consider listing the full reserved set in one place for students/instructors.

## Unit set

- Owner's direction (2026-10-12): ship a comprehensive set of units eventually; the machinery matters now. Built-ins are immutable (D011), so a built-in `psi` would make a student's own `psi := …` an error; decide naming policy for abbreviations (full names vs. common abbreviations) when the set is built.

## Notebook files (save/load)

Raised 2026-11-30; decided parts are in `DECISIONS.md` D017.

- Confirm current Safari and Firefox support for `showOpenFilePicker` / `showSaveFilePicker` before building the fallback.
- Settle the file extension (`.smnb` is tentative) and whether files should also open from a URL (needed for instructor exercises, Phase 4).
- Choose autosave storage (localStorage vs. IndexedDB), how often to write, and how to offer recovery on the next visit (silently restore vs. ask).
- Decide what "New" and "Open" do when there are unsaved changes, and how the current file name is shown.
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
- (Decided 2026-11-30 by D023: Phase 1 limits the menu and virtual keyboard to supported constructs; long-term, support as much of MathLive as possible.) Remaining: choose the exact Phase 1 menu and keyboard contents, and the list of constructs that get "not supported yet" errors.
- The normalizer mangles LaTeX environments (`\begin{pmatrix}`) and big-operator limits (`\int_0^1`, `\sum_{n=1}`); fix when those constructs are added (F032).
- (Decided 2026-11-30 by D024 / F033: user-defined functions, call-time values, no recursion, arity errors.) Remaining: whether names in a function body must be defined above the definition or only above each call; run functions through the notebook replay (parameters in reference analysis, recursion check).
