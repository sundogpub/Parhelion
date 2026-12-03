# app

The Phase 1 notebook application: a browser notebook of MathLive cells evaluated top to bottom (`../CELL_LANGUAGE.md`), with open/save of `.smnb` files and autosave.

```
npm run serve      build and serve; open http://localhost:8766/web/
npm run build      development build into web/ (dist/app.js, vendor/ with MathLive's stylesheet and fonts)
npm run release    self-contained, minified site in release/ for a web server (../docs/deploying.md)
npm test           unit tests (Node's built-in runner, TypeScript run directly)
npm run e2e        end-to-end tests in Google Chrome (set CHROME_PATH if it is not in /Applications)
npm run typecheck  type-check with tsc
```

On Linux without Chrome, `npx playwright-core install chromium` downloads Chromium into `~/.cache/ms-playwright`;
then run `CHROME_PATH=$(ls ~/.cache/ms-playwright/chromium-*/chrome-linux64/chrome | tail -1) npm run e2e`.
The end-to-end tests press Meta for Cmd and some wait on timing tuned for a Mac, so a few may fail on a slow Linux server.
There, set `E2E_TIMEOUT=30000` (milliseconds; default 10 000): loading the app can take most of 10 s, and run one test file at a time with nothing else running.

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
- `web/brand/`: the Sundog Publishing logo (a trademark, not MIT licensed)
- `scripts/build.mjs`: development and release builds (D040)

Nothing here imports from `../phase0/`, which is disposable probe code.
