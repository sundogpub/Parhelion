# Practical Setup Guide for AI-Assisted Development

## Purpose

This document describes the **minimum setup and workflow needed to begin development** of the semantic math notebook using multiple AI models.

The guiding principle is:

> Do as little infrastructure work manually as possible. Use AI coding agents to build both the application and, later, the orchestration machinery.

Do **not** begin by building a sophisticated multi-agent harness.

Initially, work in VS Code with Claude and OpenAI coding tools. Learn what kinds of tasks you naturally delegate to different models. Once that workflow becomes repetitive, have AI build a small harness to automate it.

---

# Stage 1 — Prepare the Mac

Do this manually once.

## 1. Install the basic development tools

You need:

- VS Code
- Git
- Node.js
- Python
- Claude coding extension/tool
- OpenAI coding extension/tool

Confirm from Terminal:

```bash
git --version
node --version
npm --version
python3 --version
```

If these already work, no further setup is necessary.

Do not install Docker, LiteLLM, Pyodide, databases, orchestration frameworks, or other infrastructure yet.

---

# Stage 2 — Create the Project Repository

Create a new repository for the math notebook.

For example:

```bash
mkdir semantic-math-notebook
cd semantic-math-notebook
git init
code .
```

Place these files near the root:

```text
semantic-math-notebook/
    PROJECT.md
    DECISIONS.md
    FINDINGS.md
    README.md
```

Use the previously prepared `PROJECT.md` as the starting project specification.

Initially:

- `DECISIONS.md` can contain only a heading.
- `FINDINGS.md` can contain only a heading.
- `README.md` can simply identify the project.

Commit this initial state:

```bash
git add .
git commit -m "Initial project specification"
```

---

# Stage 3 — Let One Strong AI Set Up the Initial Codebase

At this stage, do **not** try to orchestrate multiple models.

Open the repository in VS Code.

Give a capable coding agent access to `PROJECT.md` and ask it to implement only **Phase 0: Technology Probes**.

A suitable instruction is:

> Read PROJECT.md carefully. Implement only Phase 0. Keep the implementation minimal and exploratory. Do not begin building the production notebook. Create small experiments for MathLive editing, semantic representation, assignments, units, evaluation, and serialization. Record empirical findings in FINDINGS.md. Do not make architectural changes without documenting the reason.

Let the coding agent:

- create `package.json`;
- install MathLive;
- choose a minimal TypeScript development setup;
- write the exploratory code;
- create tests where useful;
- provide commands for running it.

You should not need to decide the detailed JavaScript toolchain yourself unless the agent encounters a genuine choice that affects the project.

---

# Stage 4 — Run and Inspect the Prototype Yourself

Your role at this stage is mainly empirical.

Run whatever command the agent provides, probably something similar to:

```bash
npm install
npm run dev
```

Open the application in your browser.

Personally test:

- entering equations;
- fractions;
- superscripts;
- Greek symbols;
- editing existing expressions;
- variables;
- units;
- recalculation.

The important question is not merely whether the software works.

Ask:

> Does this feel like something I would have wanted students to use?

Record substantive observations in `FINDINGS.md`.

You can ask the AI to write those observations into the file for you.

---

# Stage 5 — Begin Using Two Model Roles

Only after the basic repository exists should you begin dividing work between models.

Use two conceptual roles.

## Role A — Lead / reviewer

Use the stronger model for:

- understanding the entire project;
- planning the next step;
- architectural questions;
- reviewing important changes;
- investigating unexpected behavior;
- deciding whether specifications need revision.

This might typically be GPT-6.1 Sol or another strong general reasoning model.

## Role B — Implementation worker

Use a cost-effective coding model for:

- implementing bounded features;
- fixing ordinary bugs;
- writing tests;
- refactoring;
- documentation updates.

Claude Sonnet-class models are a natural candidate.

Do not worry yet about automatically routing tasks.

You make the assignment manually.

---

# Stage 6 — Use a Simple Delegation Pattern

For each substantive change:

### Step A — Ask the lead model for the task definition

For example:

> Review PROJECT.md, DECISIONS.md, FINDINGS.md, and the current repository. Define the next smallest implementation task for Phase 1. Give me a precise worker prompt including acceptance criteria and restrictions. Do not implement it.

The lead might produce something like:

```text
TASK:
Implement insertion and deletion of notebook cells.

REQUIREMENTS:
- Cells remain ordered.
- Each cell contains one MathLive field.
- Enter creates a new cell below.
- Deleting a cell does not corrupt remaining cells.

DO NOT:
- implement persistence;
- introduce a state-management framework;
- implement AI functionality.

ACCEPTANCE:
- npm test passes;
- manual insertion/deletion works.
```

### Step B — Give that task to the implementation model

Have Claude or another coding worker implement it.

### Step C — Have the lead review the result

Ask:

> Review the current Git diff against the task specification and PROJECT.md. Identify errors, architectural drift, unnecessary complexity, or missing tests. Do not modify unrelated code.

If satisfactory, commit it.

If not, give the review back to the worker.

This simple three-step loop is the precursor to the future harness:

```text
Lead defines task
        ↓
Worker implements
        ↓
Lead reviews
        ↓
You accept
```

---

# Stage 7 — Use Git as the Safety Mechanism

At first, you do not need elaborate agent isolation.

Keep changes small and commit frequently.

Before giving an agent a new task:

```bash
git status
```

Ideally it should show a clean working tree.

After accepting a task:

```bash
git add .
git commit -m "Implement notebook cell insertion"
```

If an AI produces bad changes, Git allows you to inspect or discard them.

This is sufficient while only one coding agent is modifying the repository at a time.

---

# Stage 8 — Maintain Three Project Memory Files

These files prevent repeated discussion and architectural drift.

## PROJECT.md

Contains:

- project purpose;
- architecture;
- current design principles;
- implementation phases;
- known open questions.

Change this only when the project itself changes.

## DECISIONS.md

Record important decisions.

Example:

```text
## D004 — Use MathLive Compute Engine initially

Decision:
Use MathLive Compute Engine for Phase 1 rather than adding SymPy.

Reason:
Phase 0 demonstrated adequate variable assignment, units,
and numeric evaluation.

Revisit if:
Required symbolic or dimensional functionality proves inadequate.
```

Do not record trivial implementation decisions.

## FINDINGS.md

Record empirical discoveries.

Example:

```text
## MathLive unit entry

Tested:
kg/m^3
m/s^2
W/(m^2 K)

Finding:
...

Implication:
...
```

Let AI maintain these files when possible.

You should mainly verify that what it records is accurate.

---

# Stage 9 — Do Not Build a Harness Yet

Continue working this way until you notice yourself repeatedly doing things such as:

1. asking the lead model to define a task;
2. copying the task to Claude;
3. asking Claude to implement it;
4. running tests;
5. asking the lead model to review it;
6. requesting corrections;
7. committing accepted changes.

At that point, you will understand from experience what your harness actually needs to automate.

That is the right time to build it.

---

# Stage 10 — Have AI Build Harness Version 0.1

Create a separate repository:

```text
ai-dev-harness/
```

Do not write the harness yourself unless you want to.

Ask a strong coding model to build it from a specification.

Harness 0.1 should do only this:

```text
Take task specification
        ↓
Create isolated Git worktree
        ↓
Launch coding worker
        ↓
Worker edits code
        ↓
Run configured tests
        ↓
Show diff and test results
        ↓
Human accepts or rejects
```

Nothing more.

Do not initially add:

- automatic planning;
- automatic model selection;
- multiple simultaneous workers;
- autonomous merging;
- web dashboards;
- elaborate databases;
- LangGraph;
- complex memory systems.

The harness should initially automate mechanics, not judgment.

---

# Stage 11 — Add Git Worktrees

Once the harness exists, let it create a temporary workspace for each task.

Conceptually:

```text
semantic-math-notebook/
.worktrees/
    task-001/
    task-002/
```

The harness should execute something equivalent to:

```bash
git worktree add ...
```

The AI coding worker operates only in its worktree.

This prevents experimental agent changes from contaminating your main working copy.

Have AI implement and manage this functionality.

You only need to understand the concept:

> One task gets one temporary copy of the repository.

---

# Stage 12 — Add an Orchestrator

Once Harness 0.1 works reliably, have AI implement Harness 0.2.

The orchestrator should:

1. read `PROJECT.md`;
2. read `DECISIONS.md`;
3. read relevant `FINDINGS.md`;
4. inspect repository status;
5. receive your goal;
6. divide the goal into bounded tasks;
7. select an appropriate worker tier;
8. dispatch tasks;
9. inspect results;
10. run tests;
11. accept, reject, or escalate;
12. summarize what happened.

Your interaction then becomes more like:

```text
You:
Proceed with the next part of Phase 2.

Orchestrator:
I identified three tasks...
```

rather than manually directing every worker.

---

# Stage 13 — Add Model Tiers

Only after orchestration works should model selection become automatic.

Define capability roles rather than hard-coding your architecture around specific model names.

For example:

```yaml
cheap:
  model: ...

standard:
  model: ...

lead:
  model: ...

senior:
  model: ...

frontier:
  model: ...
```

Then routing rules might be:

### Cheap

Use for:

- repository searching;
- repetitive edits;
- documentation extraction;
- test fixtures;
- simple formatting.

### Standard

Use for:

- ordinary implementation;
- tests;
- debugging;
- small refactoring.

### Lead

Use for:

- task decomposition;
- reviews;
- integration;
- project-state reasoning.

### Senior

Use when:

- a worker fails;
- a bug spans several modules;
- a significant refactor is necessary.

### Frontier

Use only for consequential architectural uncertainty.

The exact models assigned to these tiers can change over time.

---

# Stage 14 — Consider LiteLLM Only Then

If automatic routing across OpenAI, Anthropic, and perhaps your local Ubuntu model becomes useful, ask AI to add LiteLLM.

Its job would be to provide one model interface such as:

```text
cheap
standard
lead
senior
frontier
```

while the actual models behind those aliases can change.

Do not make LiteLLM a prerequisite for starting the project.

---

# Stage 15 — Add the Ubuntu Machine Only If Useful

The harness itself can remain on the Mac.

Later, your Ubuntu/RTX 5090 machine can become another worker provider:

```text
Mac
│
├── VS Code
├── repository
├── harness
└── orchestrator
       │
       ├── OpenAI
       ├── Anthropic
       └── Ubuntu local model
```

No special integration is required during initial development.

Add this only when local models would actually save money or provide useful capacity.

---

# What You Need to Learn Personally

You do **not** need to become an expert in agent frameworks.

For the initial project, the concepts you should understand are only:

### Git

Enough to use:

```bash
git status
git diff
git add
git commit
git log
```

Later, understand the basic purpose of Git worktrees.

### VS Code

Enough to:

- open the project;
- use the integrated terminal;
- interact with Claude/OpenAI agents;
- inspect changed files;
- run the application.

### The project itself

You should understand:

- the notebook architecture;
- the mathematical semantics;
- what each development phase is meant to prove.

That is far more important than understanding the internal mechanics of an AI harness.

---

# Recommended Immediate Workflow

For now, ignore almost everything involving harness infrastructure.

Your next steps should be:

1. Create `semantic-math-notebook`.
2. Add `PROJECT.md`, `DECISIONS.md`, and `FINDINGS.md`.
3. Open the repository in VS Code.
4. Give a strong coding agent the Phase 0 assignment.
5. Let the agent establish the minimal TypeScript/MathLive environment.
6. Run the resulting prototype yourself.
7. Record what works and what does not.
8. Use a second model to review important implementation work.
9. Commit small, validated changes.
10. Continue manually until the delegation/review workflow feels repetitive.

Only then:

11. Create `ai-dev-harness`.
12. Have AI automate the workflow you have already learned.

---

# The Central Principle

Do not build an orchestration system in anticipation of how you *think* you will work.

First work with the models manually through VS Code.

Then build a harness that automates the workflow that actually emerges.

The progression should be:

```text
Manual AI-assisted development
            ↓
Manual lead/worker delegation
            ↓
Automated worker execution
            ↓
Automated review
            ↓
Automated orchestration
            ↓
Automatic model routing
```

At every stage, the system remains usable even if you choose not to proceed to the next level.
