# app

The Phase 1 notebook application: a browser notebook of MathLive cells evaluated top to bottom (`../CELL_LANGUAGE.md`), with open/save of `.smnb` files and autosave.

```
npm run serve      build and serve; open http://localhost:8766/web/
npm test           unit tests (Node's built-in runner, TypeScript run directly)
npm run e2e        end-to-end tests in Google Chrome (set CHROME_PATH if it is not in /Applications)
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
- `src/notebook/`: notebook model and `.smnb` file format (D017)
- `src/platform/`: file pickers/downloads and autosave (the only code touching them)
- `src/ui/`: MathLive cells, result views (D021), keys, menu and keyboard (D023), file commands
- `src/main.ts`, `web/index.html`: the page

Nothing here imports from `../phase0/`, which is disposable probe code.
