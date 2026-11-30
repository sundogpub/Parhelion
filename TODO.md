# TODO

Open items that are not yet decisions. Move to `DECISIONS.md` once resolved.

## Constants and numeric resolution (π, e, i)

Raised 2026-10-12; evidence in `FINDINGS.md` F019.

- Decide when `=` display cells resolve constants numerically (`x := π; x=` currently shows `x=π`, while `π*r^2=` with a unit shows a number). Mathcad-style always-numeric is the likely default; precision/format options are already deferred.
- Decide the policy for `e` and `i`: the engine reserves both as constants even as plain letters (`e := 3` and `i := 2` fail). `i` is the natural index in `x_i`, so this blocks indexed variables in practice. Options: free them for student variables and enter the constants another way, or keep them reserved with a clear error (like the Greek spellings, D013).
- Lead from probe 29 (2026-10-12): `ce.declare('e','real')` and `ce.declare('i','integer')` before the first assignment make `e := 3` and `i := 2` work, so freeing the letters is feasible per engine instance (not yet tried inside the full replay). `ce.precision` is settable (21 digits by default; 50 worked for π), which supports the deferred precision option.
- Check that the engine's LaTeX for constants (`\exponentialE`, `\imaginaryI`) renders in MathLive.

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
