// Tokens of a cell's MathLive LaTeX. Our own lexing (D005): a letter-initial run of letters and
// digits is one name, never a product (D004); definition and comparison operators are single tokens.
import { CellError } from './errors.ts';
import { GREEK } from './names.ts';

export type Token =
  | { t: 'name'; text: string }              // letter-initial run of [A-Za-z0-9]: "x", "x2", "meter"; after '.' a label: "0"
  | { t: 'number'; text: string }            // digits with at most one '.': "3", "1.5"
  | { t: 'cmd'; name: string }               // "\cdot" -> "cdot", "\," -> ","
  | { t: 'group'; tokens: Token[] }          // {...}
  | { t: 'env'; name: string; raw: string }  // \begin{name}...\end{name}, kept opaque
  | { t: 'matrix'; name: MatrixEnv; rows: Token[][][] } // pmatrix, bmatrix, matrix: rows of cells (D038)
  | { t: 'define' }                          // ':'  ':='  '\coloneq'  '\coloneq='
  | { t: 'compare' }                         // \mathrel{\bm{=}}, \mathrel{\mathbf{=}}, \bm{=}, \mathbf{=}, \boldsymbol{=}
  | { t: 'text'; raw: string }               // \text{…}: its content unlexed (a plot label, D039)
  | { t: 'char'; ch: string };               // any other single character

// Matrix environments read into rows and cells; any other environment stays opaque (D038).
export type MatrixEnv = 'pmatrix' | 'bmatrix' | 'matrix';
const MATRIX_ENVS: ReadonlySet<string> = new Set(['pmatrix', 'bmatrix', 'matrix']);

const COMPARE = /^(?:\\mathrel\{\s*\\(?:bm|mathbf|boldsymbol)\{\s*=\s*\}\s*\}|\\(?:bm|mathbf|boldsymbol)\{\s*=\s*\})/;
const COLONEQ = /^\\coloneq(?![A-Za-z])\s*=?/;
const COLON = /^:\s*=?/;
const NAME = /^[A-Za-z][A-Za-z0-9]*/;
const LABEL = /^[A-Za-z0-9]+/;
const NUMBER = /^(?:\d+(?:\.\d*)?|\.\d+)/;
const CMD = /^\\([A-Za-z]+|[^A-Za-z])/;
const TEXT = /^\\text\s*\{/;

// The index of the '}' matching the '{' at s[open]; escaped braces (\{ \}) do not count.
function braceEnd(s: string, open: number): number {
  let depth = 0;
  for (let j = open; j < s.length; j++) {
    if (s[j] === '\\') { j++; continue; }
    if (s[j] === '{') depth++;
    else if (s[j] === '}' && --depth === 0) return j;
  }
  throw new CellError('unparseable');
}

export function lex(latex: string): Token[] {
  const [tokens, end] = lexSeq(latex, 0, false);
  if (end !== latex.length) throw new CellError('unparseable'); // a stray '}'
  return tokens;
}

function lexSeq(s: string, start: number, inGroup: boolean): [Token[], number] {
  const out: Token[] = [];
  let i = start;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '}') {
      if (inGroup) return [out, i];
      throw new CellError('unparseable');
    }
    if (c === '{') {
      const [inner, close] = lexSeq(s, i + 1, true);
      if (s[close] !== '}') throw new CellError('unparseable');
      out.push({ t: 'group', tokens: inner });
      i = close + 1;
      continue;
    }
    const rest = s.slice(i);
    let m: RegExpExecArray | null;
    if ((m = COMPARE.exec(rest))) { out.push({ t: 'compare' }); i += m[0].length; continue; }
    if ((m = COLONEQ.exec(rest)) || (m = COLON.exec(rest))) { out.push({ t: 'define' }); i += m[0].length; continue; }
    if (c === '\\') {
      // A comment (D037) ends the math; one inside a group (only possible by pasting) is not allowed.
      if (s[i + 1] === '#') {
        if (inGroup) throw new CellError('unparseable');
        return [out, s.length];
      }
      m = CMD.exec(rest);
      if (!m) throw new CellError('unparseable'); // a trailing backslash
      if (m[1] === 'begin') { const [env, next] = readEnv(s, i); out.push(env); i = next; continue; }
      const text = m[1] === 'text' ? TEXT.exec(rest) : null;
      if (text) {
        const open = i + text[0].length - 1;
        const close = braceEnd(s, open);
        out.push({ t: 'text', raw: s.slice(open + 1, close) });
        i = close + 1;
        continue;
      }
      out.push({ t: 'cmd', name: m[1] });
      i += m[0].length;
      continue;
    }
    // A label after a name or Greek letter is any run of letters and digits: \rho.0, X.12, v.max (D009).
    const prev = out[out.length - 1];
    if (c === '.' && (prev?.t === 'name' || (prev?.t === 'cmd' && GREEK.has(prev.name))) && (m = LABEL.exec(s.slice(i + 1)))) {
      out.push({ t: 'char', ch: '.' }, { t: 'name', text: m[0] });
      i += 1 + m[0].length;
      continue;
    }
    if ((m = NAME.exec(rest))) { out.push({ t: 'name', text: m[0] }); i += m[0].length; continue; }
    if ((m = NUMBER.exec(rest))) { out.push({ t: 'number', text: m[0] }); i += m[0].length; continue; }
    out.push({ t: 'char', ch: c });
    i++;
  }
  if (inGroup) throw new CellError('unparseable'); // missing '}'
  return [out, i];
}

// s[start..] begins with \begin{name}; returns the env token and the index after the matching \end{name}.
function readEnv(s: string, start: number): [Token, number] {
  const head = /^\\begin\{([^}]*)\}/.exec(s.slice(start));
  if (!head) throw new CellError('unparseable');
  const name = head[1];
  const begin = `\\begin{${name}}`;
  const end = `\\end{${name}}`;
  let depth = 0;
  for (let i = start; i < s.length; i++) {
    if (s.startsWith(begin, i)) { depth++; i += begin.length - 1; }
    else if (s.startsWith(end, i) && --depth === 0) {
      const next = i + end.length;
      if (MATRIX_ENVS.has(name)) return [{ t: 'matrix', name: name as MatrixEnv, rows: matrixRows(s.slice(start + begin.length, i)) }, next];
      return [{ t: 'env', name, raw: s.slice(start, next) }, next];
    }
  }
  throw new CellError('unparseable'); // unterminated environment
}

// The body of a matrix environment as rows (split at \\) of cells (split at &). It is lexed as a group,
// so a comment (\#) inside it is an error. A trailing \\ adds no empty row.
function matrixRows(body: string): Token[][][] {
  const [tokens, close] = lexSeq(`${body}}`, 0, true);
  if (close !== body.length) throw new CellError('unparseable'); // a stray '}' inside the matrix
  const rows: Token[][][] = [[[]]];
  for (const tok of tokens) {
    const row = rows[rows.length - 1];
    if (tok.t === 'cmd' && tok.name === '\\') rows.push([[]]);
    else if (tok.t === 'char' && tok.ch === '&') row.push([]);
    else row[row.length - 1].push(tok);
  }
  const last = rows[rows.length - 1];
  if (rows.length > 1 && last.length === 1 && last[0].length === 0) rows.pop();
  return rows;
}

function printToken(tok: Token): string {
  switch (tok.t) {
    case 'name': return tok.text;
    case 'number': return tok.text;
    case 'cmd': return `\\${tok.name}`;
    case 'group': return `{${print(tok.tokens)}}`;
    case 'env': return tok.raw;
    case 'matrix': return `\\begin{${tok.name}}${tok.rows.map((r) => r.map(print).join('&')).join('\\\\')}\\end{${tok.name}}`;
    case 'define': return '\\coloneq';
    case 'compare': return '\\mathrel{\\bm{=}}';
    case 'char': return tok.ch;
    case 'text': return `\\text{${tok.raw}}`;
  }
}

// LaTeX for tokens. A space separates pieces that would otherwise merge into one name, number or command.
// A label's '.' stays attached on both sides (m.air), as typed: upright() finds a label only that way (F046).
export function print(tokens: Token[]): string {
  let out = '';
  tokens.forEach((tok, k) => {
    const piece = printToken(tok);
    const dot = (t: Token | undefined): boolean => t?.t === 'char' && t.ch === '.';
    const label = dot(tok) ? tokens[k + 1]?.t === 'name' : dot(tokens[k - 1]) && tok.t === 'name';
    if (!label && /[A-Za-z0-9.]$/.test(out) && /^[A-Za-z0-9.]/.test(piece)) out += ' ';
    out += piece;
  });
  return out;
}
