# CLAUDE.md

Web-based, Mathcad-style semantic math notebook for education (MathLive + Compute Engine, TypeScript, no UI framework). An AI tutoring layer comes later, on top of deterministic structured state.

## Read before working

- `PROJECT.md`: goals, layer boundaries, phases, and the coding guidance for AI assistants (follow it). The "Immediate Next Task" section says what is current.
- `DECISIONS.md`: numbered decisions D001… Check for "SUPERSEDED" before relying on one. The entry conventions (`:` definition, explicit `*`, full-name immutable units, `x=` display, bold `=` comparison, backslash Greek) are owner decisions; don't change them without being asked.
- `CELL_LANGUAGE.md`: the current cell-language rules gathered from the decisions. Keep it in step with `DECISIONS.md` when a rule changes.
- `FINDINGS.md`: empirical results F001… with the probes that produced them.
- `TODO.md`: open questions. Don't silently resolve them in code; raise them.

## Conventions

- Record new evidence as a finding (F-number) and new architectural choices as a decision (D-number), following each file's template. When an open TODO item is decided, move it to `DECISIONS.md`.
- `phase0/` is disposable probe code. Don't import from it or promote it into production code.
- Keep dependency versions pinned exactly; the Compute Engine is pre-1.0 and its parse output can change between releases.

## Phase 0 commands (run in `phase0/`)

- `npm run probe`: headless Compute Engine probes (Node).
- `npm run build && npm run serve`, then open http://localhost:8765/sandbox/. MathLive needs http, not file://. Probes 09, 10, 17 and later browser probes need this server running.
