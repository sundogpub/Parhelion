# Section breaks ("clear") — design

Date: 2026-12-01. Status: agreed with the owner in conversation; awaiting approval of this document.

## Intent

A notebook often holds several unrelated problems. Today every cell sees every definition above it, so a later problem that reuses `a`, `v` or `f` inherits (or collides with) the earlier ones. This is the scope trap the owner knows from Mathcad. Under D026 (a function is defined once) and D027 (a variable used by a function cannot be redefined below it), reusing names across problems is not just confusing but forbidden.

A **section break** fixes this: at that point the notebook starts from scratch. Nothing defined above it is visible below it. The break must be visually obvious, so a reader always sees where a new independent environment begins.

## Goals

- A section break cell that starts a fresh set of student names for the cells below it, up to the next break.
- Unmistakable on screen: a full-width bar with a mark and an optional title.
- Easy to add (toolbar button and a key) and remove (Backspace on an empty title), consistent with how math cells are added and removed today.
- Error messages that point at the section when a name is missing.

## Non-goals

- **Nothing carries across a break** (owner's decision). No "keep g, cm" list, no shared setup area seen by every section.
- Importing named blocks of common definitions into a section. The owner raised this as a possible future feature; record it in `TODO.md`, do not build it.
- General cell types (raw text, Markdown). The section break is the first non-math cell; the type field introduced here is meant to be reused by that later work, but no other type is built now.
- Backward compatibility. No legacy files or older copies of the app exist (owner, 2026-12-01), so no format-version bump and no migration.

## Anti-goals

- A break that can be created by accident while typing math (rules out a typed keyword).
- Taking a name away from students (rules out a reserved word `clear`).
- A reminder that only exists for a few seconds: someone reopening the notebook later must still be able to see what a bar means.

## Approaches considered

1. **The word `clear` typed in a math cell.** Quick, but `clear` stops being an available name, a typo (`cleat`) silently becomes an undefined name, and it looks like an italic variable.
2. **An escaped command `\clear`.** Reserves no name, but MathLive treats unknown backslash commands as errors while typing, and it is a command found nowhere else in the cell language.
3. **A section-break cell (chosen by the owner).** Not typed as math; added from the toolbar or a key; shown as a bar with an optional title. Cannot be typed by accident, reserves nothing, doubles as a heading. Costs a cell `type` field in the file, which the future cell-types work needs anyway.

## Decided behaviour

### Scope

- The notebook is divided into sections by section-break cells. Cells before the first break form the first section.
- Each section starts with only the built-in names (units such as `meter`, functions such as `sin`, the constants `\pi`, `\exponentialE`, `\imaginaryI`). No student variable or function defined in another section is visible.
- D026 and D027 apply within a section. A section may define `f(x)` or `a` even though an earlier section did.
- A section break cell itself has no value, no result and no error.

### Messages

- A cell below at least one break that uses a name not defined in its section: **"v is not defined in this section"**. This holds whether or not `v` was defined in an earlier section (owner).
- In the first section (above any break), the existing wording stays: "v is not defined". (My call: a notebook with no breaks has no sections in the reader's mind.)
- The broken-definition variant becomes "v is not defined in this section: its latest definition has an error" below a break, and is unchanged above any break. It only considers definitions in the current section.
- **Calls are unchanged** (owner's decision, for simplicity). A name followed by `(` that is not a function in the current section still gets "f is not a function. For a product, use f*(…)", even below a break and even if an earlier section defined `f` as a function. So `f` alone says "not defined in this section" while `f(2)` says "not a function"; the owner accepts this, since students learn it quickly. Evaluation keeps no memory of earlier sections, not even to choose a message.
- Other messages are unchanged.

### Appearance

- A full-width bar with a heavy rule above and below, the mark ⟲, and the title ("New section" shown faintly as a placeholder when the title is empty).
- While the bar is selected (cursor in its title), and right after it is added, a second line shows: "Starts fresh. Nothing defined above is used here." It also appears as a tooltip when the pointer is over the ⟲ mark. (Owner wanted the reminder to go away; showing it only while selected was agreed instead of a timer.)
- Sketch:

  ```
  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   ⟲ New section: Projectile motion
     Starts fresh. Nothing defined above is used here.   ← only while selected
  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  ```

### Adding, editing, removing

- **Add:** a "New section" toolbar button and **Ctrl+Shift+Enter** (on macOS too, i.e. the Control key; my call, as Cmd+Shift+Enter has no meaning here either way and Ctrl matches Ctrl+= for the comparison equals). Either adds a break directly below the current cell and puts the cursor in its title. With no current cell, the button adds it at the end.
- **Title:** plain text (not a math field), optional, one line. Typing in it changes the title only; it never affects evaluation.
- **Enter** in the title: new math cell below the break, cursor in it (same as Enter in a math cell).
- **Backspace** in an empty title: delete the break (the two sections merge), cursor to the previous cell, as for an empty math cell. Never deletes the only cell.
- **Arrows:** Up from the title goes to the end of the previous cell, Down to the start of the next, matching how arrows leave a math field at its edges. Left/Right at the edges of the title do the same.
- A break may be the first cell (a heading for the first problem). It may also be the last cell.

### Saving

- A cell becomes `{ id, type, source }` with `type` either `"math"` or `"section"`; for a section, `source` is the title text.
- Files keep `formatVersion: 1`. On reading, a cell without `type` is read as math (this costs one line and keeps the owner's own autosaved work loadable); an unknown `type` value makes the file "not a notebook".
- Autosave and the unsaved-changes marker treat title edits like any other edit.

## Documentation to update

- New decision D029 in `DECISIONS.md` (section breaks; nothing carries over; message wording; the `type` field).
- `CELL_LANGUAGE.md`: §1/§2 (a notebook is divided into sections; the section-break cell), §7 (new message wording), §8 (Ctrl+Shift+Enter, Enter/Backspace in a title), §9 (D026/D027 are per section).
- `TODO.md`: close the "clear" item; add "named blocks of common definitions importable into a section" as a future idea; close the e/i-as-function-names question (they are ordinary names since D028; owner sees no reason for special handling); note in the cell-types item that the `type` field now exists.
- `PROJECT.md` Immediate Next Task.

## Left to the builder

- How evaluation restarts (a fresh engine per section, or clearing the scope and the engine's assignments) — whichever is simplest and keeps evaluation deterministic. A fresh engine per section is the expected route.
- How the section cell's view is built (a separate view class or a mode of `CellView`) and its exact styling, within the appearance above and the existing light/dark styles.
- Where the toolbar button sits among New/Open/Save.
- Test split between unit tests (model, file format, evaluation) and E2E tests (adding, editing, removing, message wording, appearance of the reminder line).
