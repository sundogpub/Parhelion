# Comments in math cells — design (short)

**Intent.** A math cell may carry a short plain-text comment, as in Mathcad worksheets, written the way Python writes comments: `#` starts it and it runs to the end of the cell (owner, 2026-12-03). The comment is part of the cell's source, so it moves, copies and is deleted with the cell, and the file format does not change.

**Goals.** Type `x:2# initial value` and see `x := 2` with "initial value" beside it. Comments never affect evaluation.
**Non-goals.** Comments in the middle of math; Markdown or math inside comments; comments in raw or Markdown cells (they are text already).

**Approaches.**
- *`#` in the source, comment to the end of the cell* (chosen by the owner): one field, no format change.
- A separate comment field beside the math: two editable areas, its own keys and focus; dropped.
- `#` with a key to return to math (comments mid-cell): more to learn, little use; dropped.

**Decided.**
- Typing `#` in a math cell (not while typing a `\command`) inserts `\#` and switches MathLive to text mode, so spaces and upright letters work. Probe: the source becomes `x\coloneq2\#\text{ initial value}`.
- Everything after the first `\#` is the comment. The lexer stops there; every parse of a cell's source (cells, unit-table cells, module checks) ignores the comment.
- A cell with only a comment is allowed and shows no error.
- The read-only view shows the math (and result) as now, and the comment as plain text in its own element, starting at a fixed column to the right of the math (further right if the math is wider), wrapping; on a narrow screen it moves below. While editing, the comment shows inline after `#` in the field.
- Recorded as D037; CELL_LANGUAGE gains the rule.

**Claude's calls.**
- `#` typed anywhere in the math moves the caret to the end of the cell and starts the comment there, or moves into the existing comment, so a comment is never buried inside a fraction or subscript. A `\#` inside a group (only possible by pasting) is an "unparseable" error.
- MathLive's text-mode escapes are decoded for display (`\_`→`_`, `\%`, `\&`, `\#`, `\$`, `\textbraceleft`→`{`, `\textbraceright`→`}`, `\textasciitilde`→`~`, `\textbackslash`→`\`, `\textasciicircum`→`^`, `''`→`"`). A `$` typed in a comment is dropped by MathLive itself (probe); accepted.
- The fixed column is 24rem from the cell's left edge.

**Left to the builder.** CSS details; element names.
