import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown } from '../src/notebook/markdown.ts';

const maths = (html: string) => [...html.matchAll(/<span class="math( display)?">/g)].map((m) => (m[1] ? 'display' : 'inline'));

test('inline and display math are drawn by MathLive', () => {
  const html = renderMarkdown('The speed $v^2$ is\n\n$$E=m\\cdot c^2$$');
  assert.deepEqual(maths(html), ['inline', 'display']);
  assert.match(html, /ML__latex/);
});

test('Markdown does not touch math', () => {
  assert.doesNotMatch(renderMarkdown('$a_1 * b_2 * c$'), /<em>/);
});

test('dollar signs pair the Jupyter way; \\$ is literal; unclosed $ is literal', () => {
  assert.deepEqual(maths(renderMarkdown('costs $5 and $10')), ['inline']); // owner: as in Jupyter
  assert.deepEqual(maths(renderMarkdown('costs \\$5 and \\$10')), []);
  assert.match(renderMarkdown('costs \\$5'), /costs \$5/);
  assert.deepEqual(maths(renderMarkdown('only $ one')), []);
});

test('no math inside code', () => {
  assert.deepEqual(maths(renderMarkdown('`$x$` and\n\n```\n$y$\n```\n\n    $z$')), []);
});

test('math MathLive cannot draw shows its source', () => {
  const html = renderMarkdown('see $\\foo{x}$ here');
  assert.match(html, /<span class="math-source">\$\\foo\{x\}\$<\/span>/);
});

test('raw HTML is text, javascript links are not links, links open in a new tab', () => {
  const html = renderMarkdown('<img src=x onerror=alert(1)> <script>alert(1)</script>\n\n[bad](javascript:alert(1)) [good](https://example.com)');
  assert.doesNotMatch(html, /<img|<script/);
  assert.doesNotMatch(html, /href="javascript/);
  assert.match(html, /<a href="https:\/\/example.com" target="_blank" rel="noopener noreferrer">good<\/a>/);
});

test('attachment images use the embedded data; a missing one shows its alt text', () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgo=';
  assert.match(renderMarkdown('![d](attachment:d.png)', { 'd.png': PNG }), new RegExp(`<img src="${PNG}" alt="d">`));
  const missing = renderMarkdown('![a diagram](attachment:gone.png)');
  assert.doesNotMatch(missing, /<img/);
  assert.match(missing, /a diagram/);
});

test('odd input never throws: a malformed attachment name, placeholder characters in the text (review #1)', () => {
  const bad = renderMarkdown('![x](attachment:%E0)');
  assert.match(bad, /x/);
  assert.doesNotMatch(bad, /<img/);
  assert.match(renderMarkdown('a 7 b $c$'), /a 7 b/);
});

test('LaTeX that would style or name page elements is shown as source (review #2)', () => {
  for (const cmd of ['\\htmlStyle{position:fixed}{x}', '\\cssId{status}{x}', '\\class{a}{x}', '\\htmlData{a=b}{x}']) {
    const html = renderMarkdown(`$${cmd}$`);
    assert.match(html, /class="math-source"/, cmd);
    assert.doesNotMatch(html, /style="[^"]*position:fixed|id="status"/, cmd);
  }
});
