# AI-Assisted Semantic Math Notebook

A lightweight web-based mathematical notebook for education, inspired conceptually by early Mathcad.

The project aims to combine:

- structured mathematical equation entry;
- live conventional mathematical rendering;
- numerical and symbolic evaluation;
- first-class units and physical dimensions;
- deterministic top-to-bottom cell evaluation;
- and AI-supported instructional feedback.

The interface is intended to feel like a mathematical worksheet rather than a programming environment.

## Current Status

Early exploratory development.

The first development phase is focused on evaluating MathLive and its Compute Engine for:

- structured equation entry;
- semantic expression representation;
- assignments and persistent variables;
- numerical evaluation;
- units and dimensional analysis;
- serialization;
- and sequential notebook behavior.

AI tutoring will be added only after the underlying mathematical notebook and deterministic diagnostics are functioning reliably.

## Project Documentation

- `PROJECT.md` — project goals, architecture, design principles, and implementation phases
- `DECISIONS.md` — significant architectural and technical decisions
- `FINDINGS.md` — empirical results from prototypes and experiments

## Development Principle

Prefer existing mathematical libraries and components over reimplementing established functionality.

Use deterministic computation whenever possible. AI should operate primarily as an instructional and reasoning layer over structured mathematical state.

## Current Technology Direction

Tentatively:

- TypeScript
- MathLive
- MathLive Compute Engine
- browser-based implementation

These choices remain subject to testing during the initial technology-probe phase.
