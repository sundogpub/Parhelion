# Help notebooks — design

Status: owner's decisions from the conversation of 2026-12-03; Claude's calls are marked. Second of two
pieces; the first, opening a notebook by link (D041), is merged.

## Intent

The help notebooks are Parhelion's only published documentation. Readers are students and instructors:
anyone new to Parhelion learning what to do and how, and anyone who has forgotten a seldom-used command or
keystroke. Because help is made of notebooks, each feature can carry a "try this" at the point where it is
introduced: the reader tries it right there on the page. A help page opened in the browser can be edited
at will without affecting the copy on the server, and the reader can get the original back.

## Goals

- A **short guided tour** (about 10 minutes, read in order) and a **comprehensive reference**, one notebook
  per top-level category.
- A **Help menu** in the header that opens each page.
- **Try this** at the point each feature is introduced.
- **Restore original:** a reader who has changed a page can get the server's copy back (owner's choice A:
  reload keeps edits, as D041 decided; an explicit action restores the original).
- Help that **stays correct** as the cell language changes: a test fails when a page shows an error it
  does not intend.
- Pages that are **easy to maintain**: a readable source per page, converted to a notebook at build time,
  and a reverse converter so a page the owner edits live in Parhelion can be handed back and become the
  new source.

## Non-goals

- Documentation outside the notebooks (a website, PDF, tooltips beyond those that exist).
- Search across help pages.
- Localisation.

## Anti-goals

- Reading help puts the reader's own unsaved work at risk.
- A help page that shows an error or a wrong result it did not mean to.
- Help that describes the app as it was rather than as it is.

## Behaviour

**Help menu.** A "Help" button to the right of Settings, with a menu that works as Settings does. Each item
opens its page in a new tab (`?open=help/<page>.smnb`), so the reader's own notebook is never touched.
*(Claude's call, accepted by the owner.)*

```
Help ▾
  Tour: your first notebook
  ──────────────
  Math entry: definitions, =, names, Greek, subscripts, comments
  Units
  Functions
  Sections
  Text and Markdown cells
  Vectors and matrices
  Plotting
  Files, modules, saving and sharing
  Keyboard shortcuts
  Messages: what errors and warnings mean
  ──────────────
  About Parhelion
```

"About Parhelion" opens a short notebook: name, version, licence, Sundog Publishing. *(Claude's call.)*
The list of reference pages is Claude's proposal; the builder may split or merge pages as the content
settles, keeping the categories top-level.

**The tour** covers defining a quantity with units, showing it, changing it and seeing results update, a
function, a plot, and saving, and ends with links to the reference pages.

**Reference pages** take one feature at a time: a short explanation, a working example, then a **Try this**:
a Markdown cell with a short instruction, followed by a math cell, either pre-filled for the reader to
change or empty for the reader to type into. Some cells show an error on purpose (for example `2a`), to
teach what the message means. The Keyboard shortcuts page gathers every key in one table, as the quick
lookup for anything forgotten. The Messages page explains each error and warning a reader can meet.

**Links between pages** are ordinary Markdown links (`[Units](?open=help/units.smnb)`); Markdown links
already open in a new tab.

**Restore original.** A header button, shown only while the tab holds the notebook its link opened (hidden
after New or Open, and for a plain start). It applies to any notebook opened by a link, not only help. If
the notebook has changed since it arrived, it first asks "Discard your changes and restore the original?".
It then fetches the file again (with the same checks and failure dialogs as the link) and opens it, replacing
the autosave entry. *(Claude's calls: where the button lives, when it is shown, and that saving to a file
does not hide it.)*

## Authoring

- Sources: `app/help-src/<page>.md`, one per page, in a readable format: Markdown text as written; math
  cells as their LaTeX source, unescaped, one cell per line; section breaks; raw text; an empty math cell
  for a Try this; a marker on a cell that shows an error on purpose; page-level settings such as the index
  origin. The exact syntax is left to the builder; it must round-trip exactly.
- `node scripts/help.mjs` (run by the build) converts the sources to notebook files in `web/help/` and
  `release/help/`. Generated notebooks are not committed.
- The reverse converter, `node scripts/help.mjs --from <file.smnb>`, writes a notebook back as a source page.
  Notebook → source → notebook keeps every cell and setting.
- Images, if a page needs one, are attachments stored as files next to the source. *(Left to the builder;
  avoid images unless a page needs one.)*

## Checks

- Unit: the converter's parse of each construct, and the round trip in both directions.
- End-to-end: each help page opens by its link; no cell shows an error or warning unless it is marked as
  intended, and every marked cell does show one; each math cell's source is what MathLive keeps when the
  cell is loaded (so a source written by hand is one the editor would produce); every link between help
  pages names a page that exists; every page is in the Help menu.
- End-to-end: the Help menu opens a page in a new tab; Restore original after an edit asks, then shows the
  original; it is hidden after New.

## Approaches considered

- **Readable sources converted at build time (chosen;** the owner left the how to Claude, and asked for the
  reverse converter if sources are the authority). Reviewable and diffable; costs a small converter.
- **Writing the notebook JSON directly.** No tooling, but math is escaped LaTeX inside JSON strings: hard to
  review or correct across thirty-odd pages.
- **Typing each page into Parhelion and saving.** Exactly what readers see, but authoring through browser
  automation, and the stored copy is still JSON.

## Order of work

1. Help menu, Restore original, converter (both directions), checks.
2. The tour and the first reference pages, so the owner can review the format live.
3. The remaining reference pages.

## Documentation

- A decision D042 in `DECISIONS.md`.
- `docs/deploying.md`: help is generated into the build.
- The owner reviews the pages live; small tweaks follow.
