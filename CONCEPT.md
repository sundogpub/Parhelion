# AI-Assisted Semantic Math Notebook  
## Project Concept and Implementation Plan

### 1. Purpose

The goal is to develop a lightweight mathematical notebook for education that combines:

- direct, structured mathematical equation entry;
- automatic numerical and symbolic evaluation;
- first-class treatment of units and physical dimensions;
- a simple top-to-bottom cell model;
- and AI-supported instructional interaction.

The conceptual model is closer to early versions of Mathcad than to a programming notebook such as Jupyter. The student should be able to enter ordinary mathematical relationships naturally, see them rendered immediately in conventional notation, and obtain evaluated results without needing to learn a programming language or LaTeX.

The novel emphasis is not primarily the calculation engine. Existing software already demonstrates most of the required mathematical capabilities. The principal innovation is expected to be the integration of a structured mathematical worksheet with an AI instructional layer capable of interpreting the student's actual mathematical work, diagnosing problems, asking questions, and providing appropriately limited assistance.

This project should remain intentionally simpler than a general-purpose engineering calculation environment.

---

## 2. Primary Design Goals

### 2.1 Student-facing simplicity

The interface should be usable by students who have no programming background and little or no familiarity with LaTeX.

Students should interact with recognizable mathematical notation rather than source code. Entry should behave like a structured equation editor: fractions, exponents, subscripts, roots, Greek symbols, and similar constructs should become visually and semantically structured mathematical objects as they are entered.

The interface should expose only as much complexity as is necessary for the current educational task.

### 2.2 Semantic mathematics

Mathematical input must not exist merely as display markup.

Each mathematical cell should have a machine-readable semantic representation that identifies mathematical operators, symbols, quantities, relationships, and units. This structured representation is essential for:

- evaluation;
- dimensional checking;
- dependency tracking;
- symbolic manipulation;
- deterministic error diagnosis;
- and supplying reliable context to an AI tutor.

LaTeX may be used for display or serialization, but it should not be treated as the application's primary semantic representation.

### 2.3 Deterministic computation before AI reasoning

Whenever a mathematical question can be answered deterministically, it should be handled by the calculation system rather than by an LLM.

Examples include:

- arithmetic;
- symbolic simplification;
- unit conversion;
- dimensional consistency;
- dependency resolution;
- numerical evaluation;
- and possibly algebraic equivalence.

The AI should receive the results of this deterministic analysis and operate primarily at the pedagogical and interpretive level.

### 2.4 Units and dimensions as first-class concepts

The system is intended especially for scientific and engineering education. Quantities should therefore carry units and physical dimensions natively.

The system should be able to distinguish, for example, between

\[
3
\]

and

\[
3\ {\rm m},
\]

and should be able to determine whether an expression is dimensionally valid independently of whether its numerical value can be calculated.

Dimensional analysis is a particularly attractive initial instructional domain because it is constrained enough for a proof of concept while exercising most of the important architectural components.

### 2.5 Simple and deterministic document semantics

Unlike traditional Mathcad, the notebook should not initially permit arbitrary two-dimensional placement of mathematical regions.

The document should consist of an ordered sequence of cells. Evaluation proceeds strictly from top to bottom.

A cell may depend on definitions established in preceding cells. Forward references should initially be prohibited unless later experience provides a compelling reason to support them.

Editing an earlier cell should invalidate and recompute affected downstream cells.

This design deliberately eliminates spatial ordering and execution-order ambiguity.

### 2.6 Extensibility without premature generality

The initial implementation should remain deliberately small.

The architecture, however, should not make future additions unnecessarily difficult. Possible future capabilities include:

- plots;
- vectors and matrices;
- calculus;
- handwriting input;
- diagrams;
- instructor authoring tools;
- student history;
- adaptive exercises;
- LMS integration;
- collaborative worksheets;
- alternative calculation engines;
- local AI models;
- desktop packaging;
- and features not presently anticipated.

These possibilities should influence interface boundaries and data models, but they should not be implemented merely to prepare for hypothetical future requirements.

---

# 3. Decisions Already Made

The following should be treated as current project decisions rather than questions that need to be repeatedly reconsidered during initial implementation.

### 3.1 Web-first implementation

The primary implementation should be browser-based.

Reasons include:

- essentially zero student installation burden;
- cross-platform deployment;
- natural compatibility with MathLive and other browser technologies;
- straightforward distribution of exercises by URL;
- and the possibility of packaging the same application later as a desktop application if desirable.

The architecture should not depend unnecessarily on cloud services. A web application may still perform most computation locally.

A desktop version may later be produced using a wrapper such as Tauri if offline deployment or native integration becomes valuable.

### 3.2 Cell-based rather than free-layout worksheet

The initial document model will be a linear sequence of cells rather than a spatial Mathcad-style page.

This is intended to simplify:

- implementation;
- student understanding;
- execution semantics;
- dependency analysis;
- persistence;
- and AI interpretation.

### 3.3 Structured equation entry rather than handwriting

Handwriting recognition is not part of the initial implementation.

It may later become an alternative input mechanism feeding the same semantic expression model.

The initial system should use structured mathematical keyboard entry.

### 3.4 MathLive as the leading equation-entry technology

MathLive is currently the preferred component for structured mathematical editing.

It already provides:

- live mathematical rendering;
- structured cursor behavior;
- fractions;
- superscripts;
- subscripts;
- radicals;
- symbols;
- keyboard shortcuts;
- virtual keyboards;
- LaTeX interoperability;
- and access to structured mathematical expressions.

This should be tested directly before any custom equation editor is considered.

### 3.5 Do not begin by forking a large existing application

Applications such as EngineeringPaper.xyz, SMath, Blockpad, CalcTree, and Calcpad should be treated primarily as:

- design references;
- sources of implementation ideas;
- and evidence that particular capabilities are feasible.

EngineeringPaper.xyz may also provide reusable MIT-licensed implementation techniques or components.

However, the current preference is to build a deliberately thin application around lower-level reusable components rather than inherit the complexity and user-interface assumptions of a mature engineering calculation environment.

---

# 4. Tentative Technical Architecture

Some choices below remain provisional and should be validated experimentally.

## 4.1 Front end

Tentative components:

- TypeScript;
- HTML/CSS;
- MathLive Mathfield;
- possibly Svelte or another lightweight component framework if application complexity justifies it.

A large frontend framework should not be introduced merely by convention.

The first prototype may be simplest as a small TypeScript application.

## 4.2 Notebook model

The notebook should be represented independently of the visual DOM.

Conceptually:

```text
Notebook
    cells[]
    symbol/environment state
    evaluation state
    diagnostics
    metadata
```

A mathematical cell might eventually contain fields conceptually similar to:

```text
id
type
source representation
semantic expression
symbols defined
symbols referenced
evaluated result
units
dimensions
diagnostics
instructional metadata
```

The exact schema should evolve from implementation experience rather than being frozen prematurely.

## 4.3 Mathematical semantic representation

MathJSON is currently the leading candidate because it integrates naturally with MathLive and its Compute Engine.

However, the rest of the application should avoid unnecessary dependence on MathJSON-specific details.

Where practical, the notebook and instructional layers should interact through a small application-defined abstraction so that another semantic engine could later replace or supplement MathLive.

## 4.4 Calculation engine

Two plausible paths remain open:

### Path A — MathLive Compute Engine

Advantages:

- native integration with MathLive;
- JavaScript/TypeScript execution;
- MathJSON representation;
- symbolic and numerical capabilities;
- quantity and unit support;
- simpler browser-only architecture.

This should be tested first.

### Path B — SymPy

SymPy may be preferable if testing reveals that the MathLive Compute Engine lacks capabilities needed for the intended instructional behavior.

Possible execution models include:

- SymPy running client-side through Pyodide;
- or a backend service.

The project should not introduce SymPy merely because it is familiar. The simpler MathLive-only architecture should be preferred if it proves sufficient.

### Decision dependency

The choice of mathematical engine cannot be finalized until experiments establish whether MathLive adequately supports:

- persistent symbol definitions;
- quantities with units;
- dimensional analysis;
- numerical evaluation;
- symbolic equivalence;
- expression inspection;
- and the particular transformations needed for educational diagnostics.

---

# 5. Cell Semantics

The basic execution model should be sequential.

For example:

```text
Cell 1     ρ := 1.20 kg/m³
Cell 2     g := 9.81 m/s²
Cell 3     h := 100 m
Cell 4     p := ρgh
Cell 5     p
```

Evaluation proceeds from Cell 1 downward.

If Cell 1 changes, Cells 2–5 are reevaluated as necessary.

For the first implementation, recomputing the complete notebook after an edit is acceptable if performance is adequate. Dependency-based incremental recomputation can be added later if needed.

## 5.1 Definition versus equality

The system should internally distinguish between:

- defining a symbol;
- and asserting a mathematical equality.

For example:

\[
x := 3\ {\rm m}
\]

is conceptually different from

\[
F = ma.
\]

The student-facing syntax does not necessarily need to expose this distinction exactly as shown.

It may eventually be appropriate to interpret

\[
x = 3\ {\rm m}
\]

as a definition when context makes that meaning unambiguous.

However, the internal representation should preserve the distinction.

The optimal user syntax should be determined through experimentation.

---

# 6. AI Instructional Layer

The AI should not simply receive a screenshot or raw textual transcript of the student's work.

Instead, it should receive structured state generated by the deterministic notebook engine.

A possible representation might include:

```text
Exercise:
Determine the pressure at the bottom of a 100 m fluid column.

Current student cell:
p = rho * g / h

Parsed expression:
Eq(p, Divide(Multiply(rho,g),h))

Known quantities:
rho = 1000 kg/m^3
g = 9.81 m/s^2
h = 100 m

Derived dimensions of RHS:
M L^-3 T^-2

Expected dimensions for pressure:
M L^-1 T^-2

Diagnostic:
Dimensional inconsistency

Dependency state:
all referenced quantities are defined
```

The AI can then decide whether to:

- remain silent;
- acknowledge a correct step;
- ask a question;
- provide a small hint;
- identify a misconception;
- explain a deterministic diagnostic;
- or provide stronger assistance when appropriate.

The AI should not be used to calculate dimensions if the software can calculate them exactly.

---

# 7. Pedagogical Control

A major future design problem is not merely what the AI can say, but when and how it should intervene.

The instructional controller should eventually distinguish among behaviors such as:

- no intervention during productive work;
- confirmation;
- Socratic questioning;
- error localization;
- conceptual hints;
- procedural hints;
- partial solutions;
- complete explanation.

The AI should not automatically reveal solutions merely because it can produce them.

This behavior will probably require a combination of:

- deterministic rules;
- exercise metadata;
- student state;
- prompt design;
- and LLM judgment.

This area should be treated as a major experimental component rather than assumed to be solvable by one system prompt.

---

# 8. Exercise Representation

A structured exercise format will eventually be needed.

A possible exercise definition could contain:

```text
id
prompt
learning objectives
known quantities
target quantities
relevant relationships
expected dimensions
allowed assumptions
canonical solution paths
common errors
hint hierarchy
AI behavior constraints
assessment criteria
```

Not all of these fields should be mandatory.

The schema should initially support only what is needed for the first exercises and grow from real requirements.

JSON or YAML would be appropriate for early authoring.

A graphical instructor authoring interface should not be an early priority.

---

# 9. Implementation Phases

## Phase 0 — Technology probes

Purpose: answer architectural questions before building the application.

Create very small experiments demonstrating:

1. multiple MathLive fields on one page;
2. extraction of semantic expressions;
3. mathematical assignment and persistent symbols;
4. numerical evaluation;
5. unit entry and representation;
6. dimensional checking;
7. reevaluation after changing an earlier definition;
8. serialization and restoration of a field.

This phase should produce throwaway or near-throwaway code.

### Exit criterion

Proceed only after determining whether MathLive + Compute Engine can plausibly support the core application without an additional CAS.

---

## Phase 1 — Minimal sequential math notebook

Implement:

- vertical ordered cells;
- MathLive mathematical entry;
- add/delete cells;
- keyboard movement between cells;
- top-to-bottom evaluation;
- variables;
- arithmetic;
- powers;
- basic functions;
- numerical results;
- save/load of notebook state.

No AI.

No accounts.

No instructor interface.

No plotting unless trivial.

### Goal

Determine whether the application already captures the simplicity and immediacy that made early Mathcad attractive.

### Important evaluation question

Does mathematical entry and editing feel sufficiently natural for students?

This must be tested rather than assumed.

---

## Phase 2 — Quantities, units, and dimensions

Add or refine:

- numerical quantities with units;
- unit conversion;
- dimensional representation;
- dimensional consistency checking;
- propagation of dimensions through expressions;
- clear diagnostics for invalid operations.

If MathLive's implementation proves inadequate, this phase may trigger reconsideration of the calculation architecture.

Possible alternatives include:

- extending the existing engine;
- adding a dedicated dimensional subsystem;
- or introducing SymPy/Pint.

### Goal

Produce a robust scientific calculation notebook even before adding AI.

---

## Phase 3 — Semantic notebook instrumentation

Make each cell expose structured information such as:

- expression tree;
- symbols defined;
- symbols referenced;
- source cells for dependencies;
- numerical result;
- units;
- dimensions;
- deterministic diagnostics;
- evaluation status.

Define a stable application-level interface through which other components can inspect notebook state.

### Goal

Create the clean boundary between the calculation notebook and future instructional systems.

This interface is architecturally important and should receive careful attention.

---

## Phase 4 — First constrained instructional prototype

Choose a narrow educational domain, preferably dimensional analysis.

Implement a small number of instructor-authored exercises.

The system should be able to recognize:

- correct dimensional reasoning;
- dimensionally inconsistent expressions;
- missing factors;
- inappropriate mathematical operations on dimensional quantities;
- undefined variables;
- numerical/unit mistakes where deterministic diagnosis is possible.

### Goal

Demonstrate that structured notebook state can support meaningful instructional interaction.

---

## Phase 5 — AI tutor integration

Connect an LLM to the structured state generated in Phase 3.

Do not initially give the LLM control over evaluation.

Provide it with:

- exercise context;
- current cell;
- preceding relevant cells;
- semantic expressions;
- deterministic diagnostics;
- learning objective;
- instructional policy.

Experiment with:

- asking questions rather than supplying answers;
- graduated hints;
- explanation of unit errors;
- identification of conceptual versus arithmetic errors;
- restraint when the student is progressing correctly.

### Goal

Determine whether AI materially improves the learning interaction over deterministic feedback alone.

---

## Phase 6 — Pedagogical policy and student model

If Phase 5 is successful, add explicit policies governing intervention.

Possible state includes:

- errors already made;
- hints already given;
- concepts demonstrated;
- repeated misconceptions;
- amount of assistance used;
- progress through the exercise.

Do not attempt a sophisticated cognitive student model initially.

Simple persistent instructional state is preferable until evidence shows that more complexity is useful.

---

## Phase 7 — Broader mathematical capabilities

Only after the central instructional concept is validated should the mathematical environment broaden.

Candidates include:

- algebraic equation solving;
- vectors;
- matrices;
- calculus;
- plotting;
- scientific functions;
- datasets;
- parameter sweeps.

Each addition should be justified by educational use cases rather than by a goal of competing with a general-purpose CAS.

---

## Phase 8 — Delivery and institutional features

Possible later additions include:

- user accounts;
- cloud storage;
- instructor dashboards;
- assignment distribution;
- grading;
- LMS integration;
- class rosters;
- progress analytics;
- collaborative work;
- exam modes.

These should remain outside the early architecture unless required by actual testing.

---

## Phase 9 — Alternative input and deployment modes

Potential later capabilities include:

### Handwriting

Stylus or image recognition could produce the same semantic expression representation used by typed cells.

Handwriting should therefore be treated as another front end, not as a separate mathematical system.

### Desktop packaging

The web application could be packaged using Tauri or a similar shell if offline or native deployment becomes desirable.

### Local AI

The instructional interface should ideally be provider-independent enough to permit use of:

- commercial API models;
- institutional models;
- or local models.

---

# 10. Architectural Principles for Implementation

The following principles should guide AI-assisted coding work.

### 10.1 Keep layers separate

Avoid allowing UI components, mathematical computation, notebook semantics, and AI behavior to become tightly entangled.

Prefer explicit boundaries:

```text
Math editor
    ↓
Semantic math representation
    ↓
Notebook/evaluation engine
    ↓
Deterministic diagnostics
    ↓
Instructional controller
    ↓
LLM
```

### 10.2 Prefer deterministic systems whenever possible

Do not ask an LLM to infer something that can be computed exactly.

### 10.3 Keep the domain model independent of the GUI

The notebook should remain meaningful even if the user interface changes.

### 10.4 Avoid premature optimization

Full notebook replay after an edit is acceptable until performance demonstrates otherwise.

### 10.5 Avoid premature abstraction

Interfaces should allow reasonable replacement of components, but no elaborate plugin architecture should be built before there are actual plugins or alternate implementations.

### 10.6 Keep source formats recoverable

Save enough information to restore what the student originally entered, even if the semantic representation is also stored.

### 10.7 Preserve provenance

For any computed or instructional conclusion, it should be possible to determine which cells and quantities contributed to it.

This will be useful for both dependency management and AI explanations.

### 10.8 Treat AI output as advisory

The deterministic mathematical state should remain authoritative.

The AI should not silently alter mathematical state or declare an invalid expression correct.

---

# 11. Important Open Questions

These should be answered experimentally rather than debated indefinitely in advance.

### MathLive and Compute Engine

- Is MathLive's editing behavior sufficiently intuitive for novice students?
- Does its unit syntax feel natural?
- Does the Compute Engine provide adequate dimensional reasoning?
- Can it distinguish the mathematical transformations needed for instructional diagnostics?
- How convenient is extraction and manipulation of MathJSON?
- Are persistent symbol definitions and scopes well suited to notebook semantics?

### Input syntax

- Should assignment visibly use `:=`, or can `=` safely be interpreted contextually?
- How should units be entered?
- Should common variable names automatically become Greek characters?
- How aggressively should typing be transformed into two-dimensional mathematical layout?

### Calculation backend

- Is MathLive Compute Engine sufficient?
- Is SymPy needed?
- Would a hybrid architecture provide enough benefit to justify the complexity?

### AI architecture

- How much notebook state should be sent to the model?
- Should deterministic diagnostics be converted into a standardized schema?
- Should the LLM generate prose only, or select among pedagogical actions?
- How should hallucinated mathematical claims be detected or constrained?
- How should different LLM providers or local models be supported?

### Educational design

- When should the tutor intervene?
- How should productive struggle be distinguished from confusion?
- How much assistance should be revealed at each stage?
- How should instructor-defined learning objectives influence AI behavior?
- How should correct but unconventional solution paths be recognized?

These questions should remain open until prototypes provide evidence.

---

# 12. Features Explicitly Deferred

The absence of a feature from the initial plan does not imply rejection.

The following are intentionally deferred:

- handwritten equation recognition;
- arbitrary page layout;
- free-form diagrams;
- collaborative editing;
- comprehensive CAS functionality;
- programming-language constructs;
- macros;
- spreadsheet behavior;
- full LMS integration;
- sophisticated grading;
- advanced student modeling;
- instructor graphical authoring tools;
- mobile-specific UI;
- desktop-native functionality.

They should be added only when actual use cases justify them.

---

# 13. First Recommended Development Task

Do not begin by building the complete notebook.

Create a minimal technology sandbox containing several MathLive fields and answer these questions empirically:

1. Can a student comfortably enter representative scientific expressions?
2. What semantic representation does MathLive expose?
3. Can variables be assigned and reused between expressions?
4. Can quantities with units be entered naturally?
5. Can dimensions and unit compatibility be inspected programmatically?
6. Can changing an earlier expression trigger deterministic reevaluation?
7. Can the complete mathematical state be serialized and restored?
8. Is the Compute Engine sufficient to support the intended deterministic diagnostics?

This experiment should be deliberately disposable.

Its purpose is to determine the architecture of Phase 1 rather than to become Phase 1 accidentally.

---

# 14. Working Definition of Success

The first meaningful proof of concept should allow a student to:

1. open a browser;
2. read a scientific or mathematical exercise;
3. enter successive mathematical steps using normal-looking mathematical notation;
4. define quantities carrying units;
5. obtain numerical results;
6. receive automatic unit and dimensional checking;
7. have the system retain a semantic record of each step;
8. and receive AI assistance based on that structured mathematical state.

If this can be achieved with an interface simple enough that students perceive it primarily as a mathematical worksheet rather than as programming software, the central project concept will have been validated.

The system can then grow incrementally without changing its fundamental architecture.
