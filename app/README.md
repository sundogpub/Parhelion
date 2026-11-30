# app

The Phase 1 notebook application. This first part (Phase 1a) is the headless cell-language core: it takes each cell's MathLive LaTeX and returns its kind, errors, diagnostics, defined and referenced names, and the text to display, as specified in `../CELL_LANGUAGE.md`. There is no UI yet.

```
npm test           run the tests (Node's built-in runner, TypeScript run directly)
npm run typecheck  type-check with tsc
```

Layers:

- `src/lang/format.ts`: number display format (D020)
- `src/lang/lexer.ts`: LaTeX tokens
- `src/lang/names.ts`: names, Greek letters, subscripts, reserved words
- `src/lang/errors.ts`: error codes and messages
- `src/lang/cell.ts`: cell kinds and parsing
- `src/eval/units.ts`: engine setup, unit table, unit display
- `src/eval/evaluate.ts`: top-to-bottom notebook evaluation

Nothing here imports from `../phase0/`, which is disposable probe code.
