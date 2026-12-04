import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHelpSource, writeHelpSource, HelpSourceError } from '../src/help/source.ts';
import type { IdFactory, Notebook } from '../src/notebook/model.ts';

const counter = (): IdFactory => { let n = 0; return () => `n${++n}`; };

// Canonical: what writeHelpSource writes.
const ALL = `%% page origin=0

%% markdown
# Units

Text with $x$ math.

%% raw
plain text

%% math
a\\coloneq2
a=

%% expect
2a

%% try

%% section Second part

%% math
b\\coloneq3
`;

const strip = (nb: Notebook, expected: ReadonlySet<string>) =>
  ({ ...nb, cells: nb.cells.map(({ id, ...c }) => ({ ...c, expected: expected.has(id) })) });

test('parses each directive', () => {
  const { notebook, expected } = parseHelpSource(ALL, counter());
  assert.equal(notebook.indexOrigin, 0);
  assert.deepEqual(notebook.cells.map((c) => [c.type ?? 'math', c.source]), [
    ['markdown', '# Units\n\nText with $x$ math.'], ['raw', 'plain text'], ['math', 'a\\coloneq2'], ['math', 'a='],
    ['math', '2a'], ['math', ''], ['section', 'Second part'], ['math', 'b\\coloneq3'],
  ]);
  assert.deepEqual([...expected], [notebook.cells[4].id]);
});

test('math block: one cell per non-blank line', () => {
  const { notebook } = parseHelpSource('%% math\na\\coloneq2\n\na=\n', counter());
  assert.deepEqual(notebook.cells.map((c) => c.source), ['a\\coloneq2', 'a=']);
  assert.equal(notebook.indexOrigin, undefined);
});

test('markdown keeps inner blank lines, trims outer', () => {
  const { notebook } = parseHelpSource('%% markdown\n\n# T\n\npara\n\n', counter());
  assert.equal(notebook.cells[0].source, '# T\n\npara');
});

test('round trip source → notebook → source is identical', () => {
  const { notebook, expected } = parseHelpSource(ALL, counter());
  assert.equal(writeHelpSource(notebook, expected), ALL);
});

test('round trip notebook → source → notebook keeps everything', () => {
  const nb: Notebook = { cells: [
    { id: 'a', source: 'x\\coloneq1' }, { id: 'b', source: 'x=' }, { id: 'c', source: 'Two words', type: 'section' },
    { id: 'd', source: 'line\n\n  indented', type: 'markdown' }, { id: 'e', source: '' }, { id: 'f', source: 'y' }, { id: 'g', source: 'z' },
  ] };
  const expected = new Set(['f']);
  const back = parseHelpSource(writeHelpSource(nb, expected), counter());
  assert.deepEqual(strip(back.notebook, back.expected), strip(nb, expected));
});

test('rejects what the format cannot hold', () => {
  for (const bad of ['text first\n%% math\na', '%% bogus\n', '%% math\na\n%% page origin=0\n', '%% page origin=2\n', '%% section\n'])
    assert.throws(() => parseHelpSource(bad, counter()), HelpSourceError, bad);
  const cell = { id: 'a', source: 'x' };
  const unwritable: Notebook[] = [
    { cells: [{ id: 'a', source: '![p](attachment:p.png)', type: 'markdown', attachments: { 'p.png': 'data:image/png;base64,AA==' } }] },
    { cells: [cell], units: { edits: { m: { symbol: 'mm' } }, removed: [], cells: [] } } as unknown as Notebook,
    { cells: [cell], modules: [{ embedded: { name: 'm' } }] } as unknown as Notebook,
    { cells: [{ id: 'a', source: 'x\ny' }] },
    { cells: [{ id: 'a', source: 'ok\n%% math', type: 'markdown' }] },
    { cells: [{ id: 'a', source: '  ', type: 'raw' }] },
  ];
  for (const nb of unwritable) assert.throws(() => writeHelpSource(nb, new Set()), HelpSourceError, JSON.stringify(nb));
});

test('empty unit changes are not unit changes', () => {
  const nb = { cells: [{ id: 'a', source: 'x' }], units: { edits: {}, removed: [], cells: [] } } as unknown as Notebook;
  assert.equal(writeHelpSource(nb, new Set()), '%% math\nx\n');
});
