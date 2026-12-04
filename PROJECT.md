# PROJECT.md

## Project Summary

This project is a lightweight, web-based mathematical notebook for education.

The intended experience is closer to early Mathcad than to Jupyter:

- students enter mathematical relationships directly;
- expressions render immediately in conventional notation;
- quantities can carry units and physical dimensions;
- cells evaluate sequentially from top to bottom;
- and an AI tutor can observe the student's structured mathematical work and provide instructional feedback.

The project should remain simpler than a general-purpose CAS or engineering calculation environment.

The main novelty is expected to be the **instructional AI layer operating on structured mathematical state**, not the basic equation editor or calculation engine.

---

## Core Design Decisions

Treat the following as current project decisions unless implementation evidence gives a concrete reason to revisit them.

### Web-first

The primary implementation is browser-based.

Reasons:

- no student installation burden;
- cross-platform use;
- natural integration with MathLive;
- easy distribution by URL;
- potential for mostly local computation.

A future desktop package may wrap the same web application using Tauri or similar technology.

### Linear cell model

The notebook consists of an ordered vertical sequence of cells.

Evaluation is top-to-bottom.

Initially:

- no arbitrary 2-D worksheet placement;
- no ambiguous spatial evaluation order;
- no forward references.

Editing an earlier cell invalidates/recomputes downstream state.

### Structured math entry

Initial mathematical input is keyboard-based using a structured equation editor.

Do not implement handwriting recognition initially.

Handwriting may later become an alternative front end producing the same semantic expression representation.

### MathLive is the preferred editor

Use MathLive Mathfield unless testing reveals a serious limitation.

Do not build a custom equation editor without strong evidence that MathLive is inadequate.

### Do not fork a large application initially

EngineeringPaper.xyz, SMath, Blockpad, CalcTree, Calcpad, etc. are useful as:

- reference implementations;
- UX examples;
- sources of ideas;
- possible sources of reusable open-source techniques.

The initial application should remain deliberately thin rather than inherit a large existing codebase.

---

## Architectural Principle

Keep these layers separate:

```text
Math editor
    ↓
Semantic expression representation
    ↓
Notebook/evaluation engine
    ↓
Deterministic diagnostics
    ↓
Instructional controller
    ↓
LLM
```

The GUI, mathematical engine, notebook semantics, and AI behavior should not become tightly coupled.

---

## Tentative Technology Stack

### Front end

Preferred starting point:

- TypeScript
- HTML/CSS
- MathLive

A lightweight framework such as Svelte may be introduced if it clearly reduces complexity.

Do not introduce a large framework merely by convention.

### Semantic representation

MathJSON is currently the leading candidate because it integrates directly with MathLive and the MathLive Compute Engine.

Avoid exposing MathJSON-specific details unnecessarily outside the math/evaluation layer.

### Computation

Test the MathLive Compute Engine first.

Required capabilities include:

- symbolic expressions;
- persistent symbol definitions;
- numerical evaluation;
- units;
- dimensional checking;
- symbolic comparison/manipulation;
- expression inspection.

If it proves insufficient, consider:

- SymPy through Pyodide;
- a dedicated unit/dimension subsystem;
- or a hybrid architecture.

Do not add SymPy until there is a demonstrated need.

---

## Notebook Data Model

The notebook model should exist independently of the DOM.

Conceptually:

```text
Notebook
    cells[]
    environment
    evaluation state
    diagnostics
    metadata
```

A math cell may eventually contain:

```text
id
type
source
semantic expression
symbols defined
symbols referenced
result
units
dimensions
diagnostics
instructional metadata
```

Do not freeze this schema prematurely.

Grow it from actual implementation requirements.

---

## Evaluation Semantics

Example:

```text
Cell 1   rho := 1.20 kg/m^3
Cell 2   g   := 9.81 m/s^2
Cell 3   h   := 100 m
Cell 4   p   := rho*g*h
Cell 5   p
```

Rules:

1. Evaluate cells in document order.
2. A cell may use symbols defined in earlier cells.
3. Forward references are initially disallowed.
4. Editing an earlier cell triggers reevaluation.
5. Full notebook replay is acceptable initially.
6. Add dependency-based incremental evaluation only if needed.

---

## Definition Versus Equality

Internally distinguish:

```text
x := 3 m
```

from:

```text
F = m a
```

The first defines a symbol.

The second expresses a mathematical relationship.

The user-facing syntax may later allow contextual interpretation of `=` if testing shows that this is clearer for students.

Do not conflate these concepts internally.

---

## Units and Dimensions

Units and physical dimensions are first-class concepts.

The system should be able to distinguish:

```text
3
```

from:

```text
3 m
```

and should support:

- compatible-unit arithmetic;
- unit conversion;
- dimensional propagation;
- dimensional consistency checking;
- clear errors for invalid operations.

Deterministic dimensional reasoning should never be delegated to an LLM if it can be computed exactly.

---

## AI Role

The AI is an instructional layer, not the authoritative mathematical engine.

Do not primarily send screenshots or raw display markup to the model.

Send structured notebook state such as:

```text
Exercise:
Find hydrostatic pressure.

Student expression:
p = rho*g/h

Semantic form:
Eq(p, Divide(Multiply(rho,g),h))

Known quantities:
rho = 1000 kg/m^3
g = 9.81 m/s^2
h = 100 m

RHS dimensions:
M L^-3 T^-2

Expected pressure dimensions:
M L^-1 T^-2

Diagnostic:
dimensionally inconsistent
```

The LLM may then:

- remain silent;
- confirm progress;
- ask a question;
- provide a hint;
- explain a deterministic diagnostic;
- identify likely conceptual confusion.

The LLM should not silently alter mathematical state.

---

## Deterministic Before Probabilistic

If something can be established algorithmically, compute it rather than asking the AI.

Examples:

- arithmetic;
- symbol lookup;
- dimensional consistency;
- unit compatibility;
- dependency resolution;
- exact numerical evaluation;
- basic symbolic equivalence.

The AI should reason over those results.

---

## Initial Educational Domain

Dimensional analysis is the preferred first instructional domain.

Reasons:

- narrow enough for controlled experiments;
- broadly applicable;
- strongly dependent on semantic math;
- exercises units and dimensions;
- allows many errors to be diagnosed deterministically;
- still supports meaningful AI tutoring.

Do not attempt broad mathematics tutoring initially.

---

# Implementation Phases

## Phase 0 — Technology Probes

Write small disposable experiments.

Test:

1. multiple MathLive fields;
2. semantic expression extraction;
3. assignment;
4. persistent variables;
5. numerical evaluation;
6. unit entry;
7. dimension inspection;
8. reevaluation after an upstream edit;
9. serialization/restoration.

### Exit condition

Decide whether MathLive + Compute Engine is sufficient for Phase 1.

Do not turn exploratory code into production architecture by accident.

---

## Phase 1 — Minimal Math Notebook

Implement only:

- vertical cell list;
- MathLive entry;
- add/delete cells;
- keyboard navigation;
- sequential evaluation;
- scalar variables;
- arithmetic;
- powers;
- basic functions;
- numerical results;
- save/load.

No AI.

No accounts.

No LMS.

No plotting unless trivial.

### Key test

Does using the notebook feel as direct and unintimidating as intended?

Especially test actual equation editing with students or representative users.

---

## Phase 2 — Units and Dimensions

Implement or validate:

- unit-bearing quantities;
- unit conversion;
- dimensional propagation;
- compatibility checks;
- readable dimensional errors.

If MathLive's engine is inadequate, revisit the backend architecture here.

Possible responses:

- extend it;
- add a small custom dimension engine;
- introduce SymPy/Pint;
- use a hybrid model.

Make this decision from evidence.

---

## Phase 3 — Structured Notebook Instrumentation

Each cell should expose structured state such as:

```text
expression
symbols defined
symbols referenced
dependencies
result
units
dimensions
diagnostics
evaluation status
```

Create an application-level interface for inspecting notebook state.

This interface should not depend unnecessarily on GUI details.

This is the boundary the AI layer will consume.

---

## Phase 4 — Constrained Instructional Prototype

Create a small set of dimensional-analysis exercises.

Support deterministic recognition of:

- dimensional consistency;
- dimensional inconsistency;
- undefined variables;
- unit mismatches;
- invalid quantity operations;
- common algebra/unit mistakes where possible.

Do not add an LLM until the deterministic state is useful by itself.

---

## Phase 5 — AI Tutor

Connect an LLM to:

- exercise metadata;
- current student step;
- relevant previous cells;
- semantic expressions;
- deterministic diagnostics;
- learning objective;
- pedagogical constraints.

Experiment with:

- Socratic questions;
- graduated hints;
- concise explanations;
- withholding answers;
- recognition of correct unconventional approaches.

### Primary research question

Does the AI materially improve learning interaction beyond deterministic feedback?

---

## Phase 6 — Pedagogical Policy and Student State

Add simple instructional state such as:

```text
errors encountered
hints already given
concepts demonstrated
repeated misconceptions
assistance level
exercise progress
```

Prefer explicit/simple state over a complicated cognitive model.

Develop intervention policy experimentally.

---

## Phase 7 — Broader Math Features

Only after the core concept works, consider:

- equation solving;
- vectors;
- matrices;
- calculus;
- plots;
- datasets;
- parameter sweeps.

Add capabilities in response to educational requirements.

Do not aim to become a general-purpose CAS by default. The owner's long-term goal (D023) is nevertheless to support as many of MathLive's input constructs as possible, added one at a time with tests; the Compute Engine already handles several of them (F032).

---

## Phase 8 — Delivery Features

Possible later additions:

- accounts;
- cloud storage;
- instructor dashboards;
- assignments;
- grading;
- LMS integration;
- analytics;
- collaboration;
- exam modes.

These are explicitly deferred.

---

## Phase 9 — Alternative Interfaces

Potential later extensions:

### Handwriting

Handwritten input should convert into the same semantic expression model used by typed cells.

Do not create a parallel mathematics engine.

### Desktop

Use a wrapper such as Tauri if native/offline deployment becomes valuable.

### AI providers

Keep the instructional interface sufficiently abstract to allow:

- commercial APIs;
- institutional models;
- local models.

---

# Open Questions

Do not repeatedly debate these in the abstract. Answer them through focused prototypes.

## Math entry

- Is MathLive intuitive enough for novice students?
- Is cursor behavior through fractions/exponents acceptable?
- How should Greek variables be entered?
- How should units be entered?
- Should assignment visibly use `:=`?

## Compute engine

- Is MathLive Compute Engine sufficient?
- Are unit semantics robust enough?
- Can dimensional state be inspected cleanly?
- Can expressions be compared reliably?
- Is SymPy actually necessary?

## Notebook model

- How much state should each cell retain?
- Should source and normalized semantic forms both be saved?
- When does dependency-based recalculation become worthwhile?

## AI

- How much notebook state should be supplied?
- Should the model generate prose directly or choose from pedagogical actions?
- How should AI mathematical claims be checked?
- How should intervention timing work?
- How should unconventional but correct solutions be handled?

## Pedagogy

- When should the system stay silent?
- What constitutes productive struggle?
- When should hints escalate?
- What exercise metadata is actually useful?

---

# Explicitly Deferred Features

Do not implement these without a demonstrated need:

- handwriting recognition;
- arbitrary 2-D page layout;
- diagrams;
- macros;
- programming constructs;
- spreadsheet behavior;
- sophisticated CAS features;
- collaboration;
- LMS integration;
- advanced grading;
- advanced student models;
- instructor GUI authoring;
- desktop-specific functionality.

Their omission is temporary, not architectural prohibition.

---

# Coding Guidance for AI Assistants

When assisting with implementation:

1. Prefer the smallest solution that satisfies the current phase.
2. Do not introduce infrastructure for hypothetical future features.
3. Preserve clean boundaries between editor, notebook state, evaluator, diagnostics, and AI.
4. Prefer deterministic mathematical logic over LLM inference.
5. Avoid hidden mutable global state where notebook replay can provide clearer semantics.
6. Keep data structures serializable where practical.
7. Preserve the student's original source representation.
8. Do not replace MathLive or the chosen calculation engine without a concrete demonstrated limitation.
9. Do not add frameworks or dependencies merely because they are common.
10. When an architectural decision is unresolved, implement the smallest experiment needed to answer it.
11. Treat current design decisions as defaults, not immutable doctrine.
12. If implementation evidence contradicts an earlier decision, document the evidence before changing architecture.

---

# Immediate Next Task

Phase 0 (technology probes) is complete: see the exit assessment at the end of `FINDINGS.md`. MathLive + Compute Engine is sufficient for Phase 1. The disposable sandbox remains in `phase0/` for reference and must not be promoted to production code.

Before starting Phase 1:

1. Settle the open items in `TODO.md` that Phase 1 code would build in: the `e`/`i` policy (a reserved `i` blocks `x_i`, D009), numeric display of constants, undo/copy behavior for the source/display swap (F021), on-cell error display, and the notebook-file questions (D017).
2. ~~Consolidate the entry conventions into a single cell-language specification~~: done, see `CELL_LANGUAGE.md`.

Progress: Phase 1a, the headless cell-language core (lexer, names, cell parsing, units, top-to-bottom evaluation), is in `app/` with tests (plan: `docs/superpowers/plans/2026-11-30-phase1-core-language.md`). Phase 1b, the usable notebook (cells, keys, limited menu and keyboard, open/save, autosave), is also in `app/` with end-to-end tests (plan: `docs/superpowers/plans/2026-11-30-phase1b-notebook-ui.md`). The owner's hands-on trial of Phase 1b passed on 2026-11-30, and Phase 1b is merged to `main` (run it with `cd app && npm run serve`, then open http://localhost:8766/web/). Phase 1c, user-defined functions (D024, D026, D027), is also in `app/` with tests (plan: `docs/superpowers/plans/2026-11-30-phase1c-functions.md`). D028 (marked student names, so engine words such as `lb`, `N` and `Power` are ordinary names) followed; the owner's browser trial of functions passed on 2026-12-01. Section breaks (D029: a later section starts from scratch; plan: `docs/superpowers/plans/2026-12-01-section-breaks.md`) are merged, and the owner's browser trial passed on 2026-12-02. Cell types (D030: raw text and Markdown with Jupyter-style math and embedded images; plan: `docs/superpowers/plans/2026-12-02-cell-types.md`) are merged; the owner's browser trial passed on 2026-12-02. The unit table (D031: immutable full-name core, editable default symbols, Settings › Units…, upright units with symbols in results) and the redefinition warning (D032) are merged (plan: `docs/superpowers/plans/2026-12-02-unit-table.md`); the owner's browser trial passed on 2026-12-02. Modules (D033: Save as module…, Settings › Modules…, embedded copies with an installed library and optional URL, module functions keeping their module's values; plan: `docs/superpowers/plans/2026-12-02-modules.md`) are merged, and the owner's browser trial passed on 2026-12-02. Then: the unused-parameter warning (D034); labels with digits and TeX-like ending of backslash commands (D035); result units chosen from the dimension (D036); and comments with `#` (D037; plan: `docs/superpowers/plans/2026-12-03-comments.md`). Vectors and matrices (D038; plan: `docs/superpowers/plans/2026-12-03-vectors.md`) are merged after the owner's trial, followed by upright function names, dimensionless arguments, min/max of quantities and `log` shown as log₁₀. x–y plots (D039: `linspace`, functions of vectors, `plot(…)`; plan: `docs/superpowers/plans/2026-12-03-plots.md`) are on the `plots` branch, awaiting the owner's trial. Opening a notebook by link (D041) is merged. Help notebooks (D042: a tour and reference pages opened from a Help menu, Restore original; plan: `docs/superpowers/plans/2026-12-03-help-notebooks.md`) are on the `help-notebooks` branch, awaiting the owner's review of the live pages. Next in `TODO.md`: branches (piecewise definitions), then loops. Cell types (text, math, Markdown) are requested for a later phase; see `TODO.md`.

The overall approach: build Phase 1 as new TypeScript code with tests, layered as language (tokenizer/parser replacing the regex normalizer), evaluation (replay with D002 eager binding), notebook model and serialization (D017), and UI. Turn the Phase 0 probe cases into assertion tests for the language and evaluation layers before building the UI. Put a rough notebook in front of a few students as early as possible.

Do not add AI during Phase 1.

---

# Definition of First Successful Prototype

A student can:

1. open the application in a browser;
2. read an exercise;
3. enter successive mathematical steps in conventional notation;
4. define quantities with units;
5. obtain evaluated results;
6. receive deterministic unit/dimension checking;
7. have each step represented semantically;
8. receive AI instructional assistance based on that structured state.

The application should feel like a mathematical worksheet, not like a programming environment.

Everything beyond that is incremental.
