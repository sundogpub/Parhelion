import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lex, print, type Token } from '../src/lang/lexer.ts';
import { CellError } from '../src/lang/errors.ts';

const name = (text: string): Token => ({ t: 'name', text });
const num = (text: string): Token => ({ t: 'number', text });
const cmd = (n: string): Token => ({ t: 'cmd', name: n });
const ch = (c: string): Token => ({ t: 'char', ch: c });
const group = (...tokens: Token[]): Token => ({ t: 'group', tokens });
const DEFINE: Token = { t: 'define' };
const COMPARE: Token = { t: 'compare' };

test('a letter-initial run of letters and digits is one name', () => {
  assert.deepEqual(lex('x2\\cdot3'), [name('x2'), cmd('cdot'), num('3')]);
});

test('a digit-initial run is a number followed by a name', () => {
  assert.deepEqual(lex('2a'), [num('2'), name('a')]);
  assert.deepEqual(lex('1.5'), [num('1.5')]);
});

test('every spelling of the definition operator is one define token', () => {
  for (const s of ['x\\coloneq=3', 'x:=3', 'x:3', 'x\\coloneq3'])
    assert.deepEqual(lex(s), [name('x'), DEFINE, num('3')], s);
});

test('every spelling of the bold equals is one compare token', () => {
  for (const s of ['x\\mathrel{\\bm{=}}y', 'x\\mathrel{\\mathbf{=}}y', 'x\\mathbf{=}y', 'x\\bm{=}y', 'x\\boldsymbol{=}y'])
    assert.deepEqual(lex(s), [name('x'), COMPARE, name('y')], s);
});

test('braces become groups', () => {
  assert.deepEqual(lex('\\frac{1}{3}'), [cmd('frac'), group(num('1')), group(num('3'))]);
});

test('MathLive parentheses lex as left/right commands with chars', () => {
  assert.deepEqual(lex('\\left(1+2\\right)'),
    [cmd('left'), ch('('), num('1'), ch('+'), num('2'), cmd('right'), ch(')')]);
});

test('pmatrix, bmatrix and matrix are read into rows of cells of tokens; other environments stay opaque', () => {
  const toks = lex('A\\coloneq\\begin{pmatrix}1 & 2\\\\ 3 & 4\\end{pmatrix}');
  assert.equal(toks.length, 3);
  assert.deepEqual(toks[2], { t: 'matrix', name: 'pmatrix', rows: [[[num('1')], [num('2')]], [[num('3')], [num('4')]]] });
  assert.deepEqual(lex('\\begin{pmatrix}1\\\\ 2\\cdot a\\end{pmatrix}'),
    [{ t: 'matrix', name: 'pmatrix', rows: [[[num('1')]], [[num('2'), cmd('cdot'), name('a')]]] }]);
  assert.deepEqual(lex('\\begin{bmatrix}1 & 2\\end{bmatrix}'), [{ t: 'matrix', name: 'bmatrix', rows: [[[num('1')], [num('2')]]] }]);
  assert.equal(lex('\\begin{vmatrix}1\\end{vmatrix}')[0].t, 'env');
  assert.equal(lex('\\begin{cases}1\\end{cases}')[0].t, 'env');
});

test('a comment inside a matrix is not allowed (D037)', () => {
  assert.throws(() => lex('\\begin{pmatrix}1\\#\\end{pmatrix}'), (e: unknown) => e instanceof CellError && e.code === 'unparseable');
});

test('whitespace is ignored; empty input gives no tokens', () => {
  assert.deepEqual(lex('  x  '), [name('x')]);
  assert.deepEqual(lex(''), []);
});

test('control symbols such as \\, are commands', () => {
  assert.deepEqual(lex('2\\,\\imaginaryI'), [num('2'), cmd(','), cmd('imaginaryI')]);
});

test('print round-trips through lex', () => {
  const sources = ['x2\\cdot3', '2a', 'x\\coloneq=3', 'x\\mathrel{\\bm{=}}y', '\\frac{1}{3}', '\\left(1+2\\right)',
    'A\\coloneq\\begin{pmatrix}1 & 2\\\\ 3 & 4\\end{pmatrix}', '\\begin{bmatrix}a\\cdot b & 2\\end{bmatrix}', 'v_{\\mathrm{max}}', '2\\,\\imaginaryI', 'x.abs'];
  for (const s of sources) assert.deepEqual(lex(print(lex(s))), lex(s), s);
});

test('print never glues a command to a following letter', () => {
  const out = print(lex('\\cdot a'));
  assert.ok(!out.includes('\\cdota'), out);
});

test('unbalanced input is an unparseable CellError', () => {
  for (const s of ['\\frac{1', 'x}', '\\begin{pmatrix}1'])
    assert.throws(() => lex(s), (e: unknown) => e instanceof CellError && e.code === 'unparseable', s);
});

test('\\text{…} is one text token, kept as written (D039)', () => {
  assert.deepEqual(lex('a=\\text{Time (s)}'), [name('a'), ch('='), { t: 'text', raw: 'Time (s)' }]);
  assert.equal(print(lex('\\text{Time (s)}')), '\\text{Time (s)}');
  assert.deepEqual(lex('\\text{a{b}c}'), [{ t: 'text', raw: 'a{b}c' }]);
});
