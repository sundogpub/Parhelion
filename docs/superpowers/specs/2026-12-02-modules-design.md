# Modules — design

Date: 2026-12-02. Status: agreed with the owner in conversation; awaiting approval of this document. Builds on the unit table (D031) and the redefinition warning (D032).

## Intent

Instructors (or any user) want to give a course or discipline its own constants, functions and units once, and have every notebook that uses them get them, including later corrections, without a server. By analogy with Python: a module is written once, installed, and imported; here its names appear directly in the notebook (like `from physics101 import *`).

## Goals

- **Write a module as an ordinary notebook** and save it with **Save as module…** (owner).
- **Use modules in a notebook** from **Settings › Modules…**: add, order, remove; install modules into a library on this browser; optionally take a module from a URL.
- **Names appear directly** (`g`, `weight(m)`), in every section, as if defined at its top (owner).
- **Notebooks stay self-contained:** each embeds a copy of every module it uses (owner, decision A).
- **Updates propagate:** a newer installed or URL version is used when a notebook opens, and the notebook says so (owner, decisions B and C).
- **Module functions use the module's own values,** never a student's override (owner).

## Non-goals

- A server, accounts or a module registry (owner).
- Qualified names (`physics101.g`): `.` already means a label (D009), and names appear directly (owner).
- Modules with sections, plots or results: a module provides names only.
- Automatic updates for students who do nothing: an update reaches a browser when its user installs it, or through a URL.

## Anti-goals

- Results that change without the reader being told.
- A module that hands broken definitions to students.
- Losing work because a module was removed from the library or a URL went away.

## Approaches considered (keeping module functions on the module's own values)

1. **Substitute values into function bodies when the module is loaded.** Simple for constants, but a module function that calls another must have it copied in, which grows awkward for chains.
2. **Private names (chosen by the owner).** Every module definition is also bound under a hidden name that students cannot type; module function bodies are rewritten to use the hidden names. Public names are bound to the same values for students. Overriding a public name leaves the module's functions untouched, and module functions call each other naturally. It extends the name-marker approach (D028).
3. **A separate engine per module.** Full isolation, but values cannot pass between engines directly; complex and fragile.

## Decided behaviour

### Writing a module

- Any notebook can be saved as a module with **Save as module…**, a toolbar button beside Save As (my call: modules are files, like notebooks).
- **What goes in:** the notebook's definitions and function definitions, its Markdown and raw cells (as comments, kept in order), and its unit-table changes (as the module's units). Display, comparison and expression cells are left out: they serve as checks while writing.
- **Refused, with a list of the cells to fix**, if the notebook has a section break (a module is one set of names), or any cell with an error or an undefined name.
- **Name, identity and version:** the first Save as module asks for a name (letters, digits and `-`, e.g. `physics101`) and gives the module a random hidden **ID**, never shown or typed. Name and ID are remembered in the notebook. The version is a whole number set by the app: 1 the first time, then one more than the higher of the notebook's last version and the version of the same module (same ID) installed in the library, so re-saving from an older copy of the source never reuses a number. The date is recorded.
- **The file** is its own kind: `<name>.smmod`, JSON with `format: "semantic-math-module"`, a format version, the name, ID, version, date, app and engine versions, the units, the cells, and the names of the modules it requires (below).
- **Opening a `.smmod`** with Open shows it as a notebook (its definitions, comments and units), keeping its name and version, so it can be edited and saved as a module again. The author's own notebook (`.smnb`), with its check cells, remains the better source to keep (noted in the dialog's help text; my call).
- **A module may build on other modules:** if the author's notebook uses modules, the saved module records their names as **requires**. A notebook using it is warned in the Modules dialog when a required module is not listed above it. Opening a `.smmod` as a notebook lists its required modules as that notebook's modules (taken from the library or embedded copies where available). (My call.)
- **Save as module also installs the module into the author's library** on this browser, so the author's own notebooks pick up the new version. (My call.)
- **A module's units** are a full set of unit-table changes (added, edited and deleted symbols), saved from the author's notebook. They apply on top of the defaults and the units of modules above it. A module may also define a constant whose name is a default unit (`g` for gravity, while the defaults use `g` for gram); by precedence the module's `g` wins, and gram stays available as `gram`. (My call; it follows from the precedence below.)

### Using modules: Settings › Modules…

A dialog (like Units), with two parts:

- **This notebook uses:** the notebook's modules in order, each with its name, version and where it currently comes from (installed, from a URL, or only the embedded copy). They can be reordered (↑ ↓) and removed (✕). **Add module** offers: from the library, from a file (which also installs it), or from a URL (remembered with the notebook).
- **Problems are shown here, once,** not on every cell: a name defined by two modules ("g is also defined by si-extras; physics101's g is used"), a required module missing or listed below, and a module cell that fails to evaluate (for example after an engine upgrade).
- **Library on this browser:** the installed modules, **Install from file…**, and **Remove from library**. Removing a module from the library never breaks a notebook: its embedded copy remains.
- Installing a module whose name is already installed replaces it if its version is the same or newer; an older version is refused with "A newer physics101 (v5) is already installed." (My call.)
- **Identity is the hidden ID** (owner, 2026-12-02). Two authors' modules with the same name are different modules: versions are compared, and a newer copy replaces an older one, only between copies with the same ID. The name is what students see and what names the private names.
  - Installing a module whose name is installed under a different ID is refused: "A different module named physics101 is already installed." (Remove it from the library first; notebooks keep their embedded copies.)
  - A notebook cannot use two modules with the same name: "This notebook already uses a module named physics101."
  - A copy from the library or a URL with a different ID is not used; for a URL this counts as not loaded (the URL notice below).
- **Same ID and version, different contents** (detected by comparing the copies' contents, a hash computed when comparing, not stored): the installed copy is used and the dialog says "Two different copies of physics101 v5 exist; the installed one is used." There is no signing (no server); a hand-edited module is the editor's responsibility (owner: "If students modify a module, that's on them.").

### Which version a notebook uses

- When a notebook is opened (or restored, or a module is added), each module is taken from the newest of: its URL (if set and reachable), the library, and the copy embedded in the notebook. The embedded copy is then replaced by the version used.
- A URL is fetched in the background; the notebook first evaluates with the best version already at hand and re-evaluates if the URL brings a newer one.
- When the version used differs from the one the notebook last used, the status line says so: "This notebook used physics101 v4; v5 is now used. Results may differ." A URL that cannot be reached says "physics101 could not be loaded from its URL; the copy saved in this notebook (v4) is used."
- Embedding a newer version marks the notebook unsaved, like any change.

### Names and precedence

From lowest to highest:
1. core units (never overridable, D011);
2. default units (D031);
3. each module's units and definitions, in list order (a later module wins over an earlier one);
4. the notebook's own unit changes (D031);
5. the notebook's own cells, per section.

- **Evaluation order** follows this list: the default units; then each module in order, evaluated with the core, the default units and the modules above it (never with the notebook's own unit changes, so a notebook cannot silently change or break a module); then the notebook's own unit changes, which may use module units. (My call.)
- **Overrides of any kind are allowed:** a section may define a variable named like a module function, a function named like a module constant, or a function with a different number of arguments, as for table units (D031). D026 ("a function is defined once") counts only the notebook's own definitions. (My call; the owner chose overwritable module definitions.)
- **The Units dialog** shows module units within the defaults part, marked with their module's name; a notebook can edit or delete them like defaults (its edits are keyed by symbol). (My call.)
- A module's names are available in every section, as if defined at its top; every section starts from the unmodified modules (D029).
- A notebook may override a module's constant or function in a section (owner), with the D032 warning when the name was used above in that section. D027 still applies: a module name used by one of the notebook's own functions above cannot be redefined below it.
- Module constants and module units are ordinary names in the notebook: constants italic, units upright (D031).

### Module functions keep the module's values

- Each module definition is bound under a hidden, untypeable private name as well as its public name. Module function bodies refer only to private names: of their own module, of modules listed above it, and of the table units they use (bound privately with the values the module was evaluated with), so a section's override of `s` or `kg` cannot change a module function either. (My call.)
- So `weight(m):m*g` in `physics101` always uses `physics101`'s `g`, even after a section defines its own `g`.
- Modules are evaluated once whenever the module list or a module changes (like the unit table), in list order, each with the core, the unit table and the modules above it.

### Saving

- The notebook file records its modules in order: name, ID, version last used, URL (if any), and the embedded module.

## Documentation to update

- New decision D033 (modules). Notes on D024 (module functions bind their module's private names), D029 and D031 (precedence).
- `CELL_LANGUAGE.md`: names from modules, precedence, overriding.
- `TODO.md`: close the modules questions (point to D033).

## Left to the builder

- Where the library lives in the browser (local storage or IndexedDB), and handling a full or unavailable store (say so; the embedded copies keep notebooks working).
- The exact private-name scheme, provided students can never type a private name and it never collides with a marked student name (D028), a Greek name or an engine name.
- The `.smmod` format details and validation (same strictness as notebooks).
- How URL fetch failures (network, cross-origin refusal, not a module) are told apart in the message, within the wording above.
- Dialog layout and styling, within the sketch agreed in conversation.
