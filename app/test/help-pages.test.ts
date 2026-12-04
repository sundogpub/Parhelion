// Every help page (D042): listed in the Help menu, free of unintended problems, linking only to pages that exist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HELP_PAGES, helpLink } from '../src/help/pages.ts';
import { parseHelpSource, problemCells } from '../src/help/source.ts';
import { evaluateNotebook } from '../src/eval/evaluate.ts';
import { cellType, type IdFactory } from '../src/notebook/model.ts';

const SRC = fileURLToPath(new URL('../help-src/', import.meta.url));
const counter = (): IdFactory => { let n = 0; return () => `n${++n}`; };
const names = new Set(HELP_PAGES.map((p) => p.file));

test('every listed page has a source, and every source is listed', () => {
  const sources = readdirSync(SRC).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)).sort();
  assert.deepEqual(sources, [...names].sort());
});

test('the tour is first and About is last', () => {
  assert.equal(HELP_PAGES[0].file, 'tour');
  assert.equal(HELP_PAGES.at(-1)?.file, 'about');
});

test('helpLink replaces the query with the page link', () => {
  assert.equal(helpLink('tour', 'https://x.org/app/?open=a.smnb#h'), 'https://x.org/app/?open=help/tour.smnb');
  assert.equal(helpLink('units', 'http://127.0.0.1:9/web/index.html'), 'http://127.0.0.1:9/web/index.html?open=help/units.smnb');
});

for (const page of HELP_PAGES) {
  const { notebook, expected } = parseHelpSource(readFileSync(`${SRC}${page.file}.md`, 'utf8'), counter());

  test(`${page.file}: only the marked cells show a problem`, () => {
    const problems = problemCells(notebook);
    const results = new Map(evaluateNotebook(notebook.cells, undefined, { origin: notebook.indexOrigin ?? 1 }).map((r) => [r.id, r]));
    const describe = (id: string) => {
      const r = results.get(id);
      return `${notebook.cells.find((c) => c.id === id)?.source}: ${r?.error?.message ?? r?.diagnostics.map((d) => d.message).join('; ') ?? 'no problem'}`;
    };
    assert.deepEqual([...problems].filter((id) => !expected.has(id)).map(describe), [], 'unexpected problems');
    assert.deepEqual([...expected].filter((id) => !problems.has(id)).map(describe), [], 'marked cells without a problem');
  });

  test(`${page.file}: links to help pages name pages that exist`, () => {
    for (const c of notebook.cells.filter((c) => cellType(c) === 'markdown'))
      for (const m of c.source.matchAll(/\?open=help\/([^)\s]*)\.smnb/g)) assert.ok(names.has(m[1]), `no help page ${m[1]}`);
  });
}
