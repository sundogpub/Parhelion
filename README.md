# Parhelion

**Parhelion** is a lightweight web-based mathematical notebook for education, inspired conceptually by early Mathcad, from [Sundog Publishing](https://sundogpublishing.com/). It is the AI-Assisted Semantic Math Notebook project.

The project aims to combine:

- structured mathematical equation entry;
- live conventional mathematical rendering;
- numerical and symbolic evaluation;
- first-class units and physical dimensions;
- deterministic top-to-bottom cell evaluation;
- and AI-supported instructional feedback.

The interface is intended to feel like a mathematical worksheet rather than a programming environment.

## Current Status

Phase 0 (technology probes) is complete. MathLive and its Compute Engine were found sufficient for Phase 1, the minimal math notebook; see the exit assessment in `FINDINGS.md`. The probes and a disposable sandbox are in `phase0/`.

The Mathcad-style entry conventions (`:` for definition, explicit `*`, full-name built-in units, `x=` display cells, Greek letters by Option/Alt+letter) are recorded in `DECISIONS.md`. Open questions are tracked in `TODO.md`.

Next: settle the remaining open items, then begin Phase 1.

AI tutoring will be added only after the underlying mathematical notebook and deterministic diagnostics are functioning reliably.

## Project Documentation

- `PROJECT.md` — project goals, architecture, design principles, and implementation phases
- `DECISIONS.md` — significant architectural and technical decisions
- `FINDINGS.md` — empirical results from prototypes and experiments
- `CELL_LANGUAGE.md` — what a cell may contain, what it means, and how results and errors are shown
- `TODO.md` — open items not yet decided
- `CONCEPT.md` — original concept and implementation plan

## Development Principle

Prefer existing mathematical libraries and components over reimplementing established functionality.

Use deterministic computation whenever possible. AI should operate primarily as an instructional and reasoning layer over structured mathematical state.

## Current Technology Direction

- TypeScript
- MathLive
- MathLive Compute Engine
- browser-based implementation

Phase 0 confirmed this stack for Phase 1 (no SymPy, no custom editor, no UI framework). It will be reassessed at Phase 2 (units and dimensions) against the gaps listed in `FINDINGS.md`.

## Deployment

The app is a static site; see `docs/deploying.md` and `deploy/`.

## License and trademarks

The code is released under the MIT License (`LICENSE`), copyright Sundog Publishing, LLC.

"Sundog Publishing" and its logo are trademarks of Sundog Publishing, LLC and are not covered by the MIT License. The logo files are in `app/web/brand/` (see the notice there). If you distribute a modified version, remove them and the references to Sundog Publishing, and give your version a different name.
