# Cell types: raw text and Markdown — design

Date: 2026-12-02. Status: agreed with the owner in conversation; awaiting approval of this document.

## Intent

Today every cell (apart from section breaks, D029) is a math cell. The owner wants cells that hold text, with the type switchable as in Jupyter:

- **Raw text:** shown exactly as typed, unformatted, in a monospace font (owner).
- **Markdown:** formatted prose whose principal value is basic LaTeX math in the same fashion as Jupyter: `$…$` inline and `$$…$$` displayed (owner).
- **Math:** today's computable cell.

Text cells are never evaluated. They let a notebook carry problem statements, explanations and notes next to the computation.

## Goals

- Two new cell types, raw and Markdown, alongside math (and the existing section break).
- A toolbar menu that shows the selected cell's type and changes it.
- Markdown with Jupyter-style math, drawn with the same renderer as math cells, so formulas look the same everywhere.
- Text cells edit like the other cells (new cell, delete, move between cells) as far as multi-line text allows.
- Images (diagrams, figures) embedded in Markdown cells and stored in the notebook file, so one `.smnb` file is a self-contained assignment that works offline (owner).

## Non-goals

- **Keyboard shortcuts for changing type** (owner: the menu is enough; Ctrl+Shift+R would clash with Chrome's hard reload on Windows/Linux).
- Values from the notebook inside Markdown (for example "the speed is {v}"). Math in Markdown is a picture of a formula, never evaluated.
- Turning a section break into another type or back (a section break stays separate, D029).
- LaTeX beyond what MathLive can draw (see Approaches). Unrenderable math shows its source.
- A settings menu. The image size limit is built as one named setting with a fixed default (800 pixels); making it, and display precision (`TODO.md`), user-settable is a separate later feature.
- Backward compatibility (no legacy files or older copies of the app exist).

## Anti-goals

- A notebook file that can run code in the reader's browser. Notebooks pass between teacher and students, so raw HTML in Markdown must never be rendered as HTML.
- Math in Markdown that looks different from the math cells beside it.
- Text cells taking part in evaluation in any way (a raw or Markdown cell containing `x:3` defines nothing).

## Approaches considered

1. **markdown-it, with math drawn by MathLive (chosen by the owner).** One small, widely used dependency; it shows raw HTML as text by default. MathLive, already shipped, draws `$…$` and `$$…$$`, so math looks exactly like math cells. MathLive covers the LaTeX of math fields, not everything MathJax does; exotic commands show as source.
2. **markdown-it, with math drawn by KaTeX.** Broader LaTeX, closest to Jupyter; a second dependency with its own fonts, and formulas look slightly different from math cells.
3. **A hand-written Markdown subset with MathLive.** No dependency, but every Markdown corner case becomes ours to maintain.

If students' Markdown later needs LaTeX MathLive cannot draw, KaTeX can replace the math step without changing anything else.

## Decided behaviour

### Types and switching

- A cell's type is one of `math`, `raw`, `markdown` (switchable) or `section` (D029, not switchable).
- A toolbar menu (a `<select>` labelled "Cell") shows the type of the current cell (the last focused one, as for "New section") with the options **Math**, **Markdown** and **Raw text**. Choosing an option changes that cell's type. The menu is disabled while the current cell is a section break, or when there is no current cell.
- Switching keeps the source exactly as it is (a math cell `x:3` switched to raw shows `x\coloneq3`; Jupyter does the same). After switching, the cursor is back in that cell.
- Text switched to math is shown in a math field, which may display it oddly (MathLive reads `%` as a comment, drops line breaks). The stored source only changes when the cell is actually edited as math, so switching to math and straight back is lossless; no warning is shown. (My call.)
- Switching re-evaluates the notebook at once: turning a definition into text removes it from the math, so cells below may show "not defined", and turning text into math evaluates it (possibly with an error).

### Raw cells

- Edited in a multi-line plain text area; shown exactly as typed (spaces, tabs and line breaks kept) in a monospace font on a faint grey background, both while editing and otherwise. Long lines wrap.
- Never evaluated, never interpreted.

### Markdown cells

- While the cell is selected: the source, in a multi-line plain text area (ordinary text font). Otherwise: the formatted result. Clicking the result edits the cell. (This mirrors math cells' source/result swap, D021, and stands in for Jupyter's "run".)
- Markdown: what markdown-it supports by default (headings, emphasis, lists, links, code, block quotes, tables, horizontal rules, images). Raw HTML typed in the source is shown as text, never rendered (markdown-it's `html: false`). Links open in a new tab; a click on a link opens it, a click anywhere else on the formatted result edits the cell.
- Math, exactly as in Jupyter (owner, so that Jupyter users meet no surprises): `$…$` inline, `$$…$$` displayed on its own centred line, paired the simple Jupyter way. So "costs $5 and $10" makes `5 and ` math; money is written `\$5`. `\$` is a literal dollar sign. Math is found before Markdown processing, so Markdown never changes it (an `_` or `*` inside math is not emphasis). Math inside code spans and code blocks is not math. Math that MathLive cannot draw is shown as its source text, without breaking the rest of the cell.
- An empty Markdown cell, when not selected, shows a faint placeholder ("Empty Markdown cell") so it can still be seen and clicked. (My call.)

### Images in Markdown cells

- **Adding:** while editing a Markdown cell, paste an image or drop an image file onto the cell; or use the toolbar button "Insert image…" (enabled while the current cell is a Markdown cell), which opens a file picker. The image is stored in the cell, and a reference is inserted at the caret in Jupyter's form: `![diagram.png](attachment:diagram.png)`. A name already used in that cell gets a suffix (`diagram-2.png`). Pasted images without a file name are named `image.png` (then `image-2.png`, …).
- **Formats:** PNG, JPEG, GIF and SVG. Other files are refused with a message. Images are only ever drawn with `<img>`, so scripts inside an SVG never run.
- **Size:** an image larger than **800 pixels** on its longer side is scaled down to 800 when added (owner; the limit is one named setting for a later settings menu). GIF and SVG are stored as they are (scaling would lose animation or turn a drawing into pixels).
- **Storage:** a cell keeps its images as `attachments`, a map from name to a `data:` URL; only Markdown cells have attachments. On saving (to a file or to crash protection), attachments the cell's text no longer refers to are dropped. If a cell is switched away from Markdown its attachments are kept while the notebook is open, so switching back restores the pictures; they are dropped at the next save if the cell is still not Markdown.
- **Web images:** `![](https://…)` also works, as in Jupyter, but embedding is the self-contained way.
- A reference to an attachment that does not exist shows the image's alt text in place of the picture.

### Crash protection with large notebooks

- Browser storage for crash protection holds about 5 MB. Today a failed write is silent. Instead, when the notebook cannot be written there, the status line says: "This notebook is too large for crash protection. Save it to keep your changes." The message clears once a write succeeds again or the notebook is saved.

### Keys in raw and Markdown cells

- **Enter** adds a line break inside the cell.
- **Shift+Enter** ends the cell and starts a new math cell below (like Jupyter's Shift+Enter).
- **Backspace** in an empty cell deletes it (never the only cell), as for math cells.
- **Tab** moves to the next cell, as everywhere else (my call; keeps keyboard-only use consistent). Tab characters already in the text, for example pasted, are kept and shown.
- **Arrows:** ↑ with the caret on the first line, ← at the very start, ↓ with the caret on the last line and → at the very end move to the previous / next cell, as math cells do at their edges. (My call; otherwise the arrows move within the text.)
- A new cell made with Enter in a math cell, Shift+Enter in a text cell, or "+ cell" is always a math cell.

### Evaluation

- Raw and Markdown cells are skipped: no result, no messages, no effect on names. They do not start a section.

### Saving

- `type` on disk becomes one of `"math"`, `"raw"`, `"markdown"`, `"section"`; in memory a math cell keeps having no `type` (D029). The source of a text cell is its text. `formatVersion` stays 1. Unknown values remain "not a notebook".
- A Markdown cell may carry `"attachments": { "<name>": "data:image/…;base64,…" }`. Attachments on any other type, or values that are not image `data:` URLs, make the file "not a notebook".

### Dependency

- `markdown-it` added at an exact pinned version (currently `15.0.3`, released 2026-10-16), plus its type definitions if needed for the type check, also pinned. MathLive's static rendering (`convertLatexToMarkup`) draws the math.

## Documentation to update

- New decision D030 in `DECISIONS.md` (cell types; menu only; raw and Markdown behaviour; the markdown-it/MathLive choice and the HTML rule).
- `CELL_LANGUAGE.md`: §1/§2 (cell types), §8 (keys in text cells).
- `TODO.md`: close the "Cell types" item (point to D030), keeping as open ideas: values inside Markdown, KaTeX if MathLive's coverage is not enough. Add "a settings menu" (image size limit, display precision).
- `PROJECT.md` Immediate Next Task.

## Left to the builder

- How the text views are built (one view class for both text types, or two), how the text area grows with its content, and the exact styling within the appearance above.
- How math is protected from Markdown (placeholder substitution or a markdown-it rule), provided the behaviour above holds.
- How images are scaled (canvas re-encoding: PNG stays PNG, JPEG stays JPEG) and where the "Insert image…" button sits.
- Where the "Cell" menu sits in the toolbar.
- Test split between unit tests (model, file format, evaluation skipping, the Markdown-and-math renderer as a pure function where possible) and E2E tests (switching, keys, rendering, the HTML rule).
