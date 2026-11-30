# TODO

Open items that are not yet decisions. Move to `DECISIONS.md` once resolved.

## Constants and numeric resolution (π, e, i)

Raised 2026-10-12; evidence in `FINDINGS.md` F019.

- (Resolved 2026-11-30 by D019 / F027: `=` always displays a number.)
- `ce.precision` is settable (21 digits by default; 50 worked for π, probe 29), which supports the deferred precision option.
- (Resolved 2026-11-30 by D018 / F026: `e` and `i` are free names; the constants are Cmd+E / Cmd+I and render upright in MathLive.) Remaining:
  - Check Cmd+E and Cmd+I in real Safari, Chrome and Firefox on macOS: does the field capture them before the browser's page commands?
  - Choose the Windows/Linux chord. Ctrl+E is the browser search bar there; it should match whatever modifier the bold `=` (Ctrl+=, D015) ends up using.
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

Raised 2026-11-30; evidence in `FINDINGS.md` F027. Needed in Phase 1, since D019 makes every display numeric.

- Choose the default format: significant digits vs. decimal places (Mathcad used 3 decimal places), trailing zeros, and when to switch to scientific notation.
- Make precision consistent: the engine currently shows 25 digits for π, 21 for e and 1/3, and 17 for quantities.
- Hide floating-point noise in unit conversions (`125663.70614359171` for π·(2 m)² in cm²).
- Format complex results as `2i`, not `2.0\imaginaryI`.
- Decide whether students can change the format per cell or per notebook (deferred option), and whether the format is saved in the file (D017).
