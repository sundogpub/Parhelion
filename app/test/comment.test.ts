import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitComment, commentText } from '../src/lang/comment.ts';
import { lex } from '../src/lang/lexer.ts';
import { CellError } from '../src/lang/errors.ts';

test('a comment starts at \\# and runs to the end of the cell (D037)', () => {
  assert.deepEqual(splitComment('x\\coloneq2\\#\\text{ initial value}'), { math: 'x\\coloneq2', comment: 'initial value' });
  assert.deepEqual(splitComment('x\\coloneq2'), { math: 'x\\coloneq2', comment: null });
  assert.deepEqual(splitComment('\\#\\text{ only a note}'), { math: '', comment: 'only a note' });
  assert.deepEqual(splitComment('x=\\#'), { math: 'x=', comment: '' });
});

test("MathLive's text-mode escapes are shown as the characters typed", () => {
  assert.equal(commentText("\\text{ a\\_b \\textbraceleft c\\textbraceright d \\% \\& \\textasciitilde \\textbackslash \\textasciicircum é ''q'' \\# | x:=2 ok}"),
    'a_b {c}d % & ~\\^é "q" # | x:=2 ok');
  assert.equal(commentText('\\text{ initial value, in m}'), 'initial value, in m');
});

test('the lexer stops at a comment; \\# inside a group is not allowed', () => {
  assert.deepEqual(lex('x\\coloneq2\\#\\text{ a}'), lex('x\\coloneq2'));
  assert.deepEqual(lex('\\#\\text{ a}'), []);
  assert.throws(() => lex('\\frac{1\\#}{2}'), (e: unknown) => e instanceof CellError && e.code === 'unparseable');
});
