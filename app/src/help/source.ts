// Help pages (D042): a readable source per page, converted to a notebook at build time, and back.
//
//   %% page origin=0     optional, first directive only: the notebook's index origin
//   %% markdown          the lines up to the next directive are one Markdown cell
//   %% raw               the same, one raw-text cell
//   %% math              each non-blank line up to the next directive is one math cell (its LaTeX source)
//   %% expect            as %% math, and each of these cells shows an error or warning on purpose
//   %% try               one empty math cell, for the reader to type into
//   %% section <title>   a section break with that title
//
// Markdown and raw bodies lose their leading and trailing blank lines; inner lines are kept exactly.
import { cellType, type Cell, type IdFactory, type Notebook } from '../notebook/model.ts';
import { evaluateNotebook } from '../eval/evaluate.ts';

export class HelpSourceError extends Error {}

const DIRECTIVE = /^%%(?:\s|$)/;

export function parseHelpSource(text: string, nextId: IdFactory): { notebook: Notebook; expected: Set<string> } {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const cells: Cell[] = [];
  const expected = new Set<string>();
  let origin: 0 | undefined;
  let i = 0;
  const fail = (n: number, why: string): never => { throw new HelpSourceError(`line ${n + 1}: ${why}`); };
  while (i < lines.length && lines[i].trim() === '') i++;
  if (i < lines.length && !DIRECTIVE.test(lines[i])) fail(i, 'text before the first %% directive');
  let first = true;
  while (i < lines.length) {
    const at = i;
    const [, word = '', rest = ''] = /^%%\s*(\S*)\s*(.*?)\s*$/.exec(lines[i]) ?? [];
    i++;
    const body: string[] = [];
    while (i < lines.length && !DIRECTIVE.test(lines[i])) body.push(lines[i++]);
    const bodyText = body.join('\n').replace(/^(?:[ \t]*\n)+/, '').replace(/(?:\n[ \t]*)+$/, '');
    const blankBody = bodyText.trim() === '';
    switch (word) {
      case 'page':
        if (!first) fail(at, '%% page must be the first directive');
        if (rest !== 'origin=0') fail(at, `unknown page setting "${rest}" (only origin=0)`);
        if (!blankBody) fail(at + 1, 'text after %% page');
        origin = 0;
        break;
      case 'markdown': case 'raw':
        if (blankBody) fail(at, `empty %% ${word} cell`);
        cells.push({ id: nextId(), source: bodyText, type: word });
        break;
      case 'math': case 'expect':
        for (const line of body) {
          if (line.trim() === '') continue;
          const cell = { id: nextId(), source: line.trim() };
          cells.push(cell);
          if (word === 'expect') expected.add(cell.id);
        }
        break;
      case 'try':
        if (!blankBody) fail(at + 1, 'text after %% try (use %% math for a filled cell)');
        cells.push({ id: nextId(), source: '' });
        break;
      case 'section':
        if (rest === '') fail(at, '%% section needs a title');
        if (!blankBody) fail(at + 1, 'text after %% section');
        cells.push({ id: nextId(), source: rest, type: 'section' });
        break;
      default:
        fail(at, `unknown directive "%% ${word}"`);
    }
    first = false;
  }
  const notebook: Notebook = { cells: cells.length ? cells : [{ id: nextId(), source: '' }] };
  if (origin === 0) notebook.indexOrigin = 0;
  return { notebook, expected };
}

export function writeHelpSource(nb: Notebook, expected: ReadonlySet<string>): string {
  const u = nb.units;
  if (u && (Object.keys(u.edits).length || u.removed.length || u.cells.length))
    throw new HelpSourceError('a help page cannot carry unit-table changes');
  if (nb.modules?.length) throw new HelpSourceError('a help page cannot use modules');
  if (nb.moduleInfo) throw new HelpSourceError('a help page cannot be the source of a module');
  const blocks: string[] = [];
  if (nb.indexOrigin === 0) blocks.push('%% page origin=0');
  const math: { word: string; lines: string[] } = { word: '', lines: [] }; // the math block being gathered
  const endMath = () => { if (math.lines.length) blocks.push([`%% ${math.word}`, ...math.lines].join('\n')); math.lines = []; };
  for (const c of nb.cells) {
    const type = cellType(c);
    const where = `cell "${c.source.slice(0, 40)}"`;
    if (type === 'math') {
      if (c.source.includes('\n')) throw new HelpSourceError(`${where}: a math cell must be one line`);
      if (c.source.trim() === '') { endMath(); blocks.push('%% try'); continue; }
      const word = expected.has(c.id) ? 'expect' : 'math';
      if (math.word !== word) endMath();
      math.word = word;
      math.lines.push(c.source.trim());
      continue;
    }
    endMath();
    if (type === 'section') {
      if (c.source.includes('\n') || c.source.trim() === '') throw new HelpSourceError(`${where}: a section title must be one non-empty line`);
      blocks.push(`%% section ${c.source.trim()}`);
      continue;
    }
    if (c.attachments && Object.keys(c.attachments).length) throw new HelpSourceError(`${where}: images are not supported in help pages`);
    const body = c.source.replace(/^(?:[ \t]*\n)+/, '').replace(/(?:\n[ \t]*)+$/, '');
    if (body.trim() === '') throw new HelpSourceError(`${where}: an empty ${type} cell`);
    if (body.split('\n').some((l) => DIRECTIVE.test(l))) throw new HelpSourceError(`${where}: a line may not start with %%`);
    blocks.push(`%% ${type}\n${body}`);
  }
  endMath();
  return blocks.join('\n\n') + '\n';
}

// The math cells that show an error or a warning when the page is evaluated: what %% expect must mark.
export function problemCells(nb: Notebook): Set<string> {
  const results = evaluateNotebook(nb.cells, undefined, { origin: nb.indexOrigin ?? 1 });
  return new Set(results.filter((r) => r.error || r.diagnostics.length).map((r) => r.id));
}
