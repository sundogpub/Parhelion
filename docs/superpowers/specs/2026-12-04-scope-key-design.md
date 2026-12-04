# Space widens what `/` and `^` take — design

Status: owner's decisions from the conversation of 2026-12-04; Claude's calls are marked. The owner
approved the behaviour and asked to go ahead without reviewing this document. Settles item 7 of the
`TODO.md` requested features, which moves to `DECISIONS.md` as D045 when implemented.

## Intent

Typing `/` in a math cell makes a fraction whose numerator is only the last factor before the caret:
`a*b/` puts `b` on top (F048). Putting `a·b` there takes cutting and pasting, which is worse for nested
fractions. Mathcad had a key that grew the "editing lines" one group at a time; the owner wants the same,
with a visible mark of what the next operation will take. Students meet this in almost every formula with
a product or sum over something.

## Goals

- In a math cell, **Space** marks the group just left of the caret; each further Space widens the mark to
  the next larger group (owner: Space, chosen over →, which already leaves a group and moves between cells,
  and over a chord).
- The mark is MathLive's own selection, so what is highlighted is exactly what `/` takes: MathLive puts a
  selection into the numerator (F048) (Claude's call; owner agreed).
- With a group marked (owner agreed to all of these):
  - `/` makes the marked group the numerator; `^` makes it the base of a power.
  - Backspace and Delete remove the marked group.
  - Any other key first drops the mark, with the caret at the right end of the group, then acts as usual,
    so typing `+c` after marking `a·b` gives `a·b+c`, never replaces it.
  - Space at the widest group drops the mark and puts the caret back where it was (the cycle restarts).
  - Esc and ← drop the mark (caret at the right end); → drops it too and then moves as usual.
- Space is unchanged where it already means something: in text (a comment after `#`, D037; a plot label in
  quotes, D039) it types a space, and while a `\` command name is being typed it ends the name (D035).

## Groups, from the caret outward (Claude's call)

Within the MathLive group holding the caret (the whole field, a numerator, a denominator, an exponent, a
root, a parenthesis's contents), looking left from the caret:

1. **Operand**: the last operand ending at the caret: a name (a letter run, D004, with its subscript or
   label and any power), a number (with any power), a function call `name(…)`, a parenthesized group, a
   fraction, a root, or a matrix, each with any power or subscript attached.
2. **Product**: operands joined by `·`, `×` or juxtaposition, back to a `+`, `−`, relation or the start of
   the group. A leading unary minus is not included.
3. **Terms**: back to the start of the group or to a relation (`=`, `:=`, the bold comparison `=`), never
   past it, so `x:=a+b` marks at most `a+b`.
4. **The enclosing group as a whole** (the parentheses with their contents, the whole fraction, the root),
   then levels 2 to 4 again outward from it, until the whole field (stopping at a relation as above).

A level that marks the same atoms as the previous one is skipped. With nothing to the left of the caret in
its group, Space marks the enclosing group directly.

## Non-goals and anti-goals

- No marking to the right of the caret (Mathcad's Insert swapped sides; not wanted now).
- No new fraction or power logic: `/` and `^` are MathLive's own, acting on its selection.
- Anti-goal: a mark that erases text when the user types on. Only `/`, `^`, Backspace and Delete may act
  on the marked group.
- Anti-goal: depending on MathLive internals (F021). Only its public API: `selection`, `position`,
  `getValue(start, end)`, `executeCommand`, `mode`.

## Constraints

- MathLive 0.111.0 and the Compute Engine are pinned; no upgrades for this.
- The groups follow the cell language's own lexer (`app/src/lang/lexer.ts`), not MathLive's notion of a
  word, which splits `sin` into letters (probe of 2026-12-04).
- The app's math-cell `keydown` handler runs before MathLive's (`app/src/ui/cell-view.ts`); the key logic
  goes there or in a small module beside `keys.ts`.
- Help: the math-entry and keys help pages and `CELL_LANGUAGE.md` §8 gain a line for Space.

## Approaches

- **Chosen: the app finds the groups and sets MathLive's selection.** On Space, read the LaTeX of
  candidate ranges ending at the caret through `getValue`, lex it with the app's lexer to find each
  level's start, and set `selection`. Public API only; the lexer agrees with how names are evaluated.
- Read MathLive's internal atom tree: more direct, but not public; rejected (F021).
- Draw a Mathcad-style box of our own: more code to keep in step with edits; the selection highlight
  already shows exactly what will be taken. Can be added later if the highlight proves too faint.

## Left to the builder

- How offsets are scanned to find each level's start (offsets cross into nested groups; probe first).
- Where the scope state lives (anchor caret, current level) and how a selection change the app did not
  make (a click, Shift+arrow) resets it.
- Whether `√` (the `sqrt` shortcut) and `_` should also act on the mark; include them only if MathLive
  already puts the selection inside, and note the result.
- Tests: unit tests for the grouping on LaTeX strings, e2e tests for the keys in a real field.
