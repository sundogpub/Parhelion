# Phase 0 — disposable technology probes

Not production code. See `../FINDINGS.md` for results.

- `probes/01–08, 11` — headless Node probes of the Compute Engine (parse, evaluate, units, dimensions, names, equivalence, LaTeX round-trips).
- `replay.mjs` — tiny sequential replay harness (fresh engine per replay; JSON in, JSON out). Exists to answer questions, not to become the evaluator.
- `sandbox/` — page with several MathLive fields wired to `replay()`. `npm run build && npm run serve`, open `http://localhost:8765/sandbox/` (must be http, not file://, for MathLive fonts).
- `probes/09, 10` — Playwright (cached headless Chromium) driving real keystrokes into the sandbox.
