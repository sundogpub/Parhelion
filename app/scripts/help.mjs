// Help pages (D042): help-src/<page>.md -> <out>/help/<page>.smnb, and back.
//   node scripts/help.mjs                               build the pages into web/help/ (the build runs this)
//   node scripts/help.mjs --from <file.smnb> [--to <file.md>]
//                                                       a notebook (say, a help page edited in Parhelion) as a
//                                                       source page; cells that show a problem are marked %% expect
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HELP_PAGES } from '../src/help/pages.ts';
import { parseHelpSource, writeHelpSource, problemCells } from '../src/help/source.ts';
import { parseNotebookFile, serializeNotebook } from '../src/notebook/file-format.ts';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const counter = () => { let n = 0; return () => `c${++n}`; };

export function buildHelp(srcDir = resolve(APP, 'help-src'), outDir = resolve(APP, 'web')) {
  const out = resolve(outDir, 'help');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  return HELP_PAGES.map(({ file }) => {
    const path = resolve(srcDir, `${file}.md`);
    let notebook;
    try { ({ notebook } = parseHelpSource(readFileSync(path, 'utf8'), counter())); }
    catch (e) { throw new Error(`${path}: ${e instanceof Error ? e.message : e}`); }
    writeFileSync(resolve(out, `${file}.smnb`), serializeNotebook(notebook));
    return `${file}.smnb`;
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const from = args.indexOf('--from');
  if (from < 0) { console.log(`help/: ${buildHelp().join(', ')}`); }
  else {
    const { notebook } = parseNotebookFile(readFileSync(args[from + 1], 'utf8'), counter());
    const text = writeHelpSource(notebook, problemCells(notebook));
    const to = args.indexOf('--to');
    if (to >= 0) writeFileSync(args[to + 1], text); else process.stdout.write(text);
  }
}
