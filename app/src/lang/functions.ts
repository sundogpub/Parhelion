// User-defined functions at the token level (D024): a name directly followed by ( or \left( is
// function syntax. Calls are checked here, before the engine parses the cell.
import type { Token } from './lexer.ts';
import { readName, displayName, type IndexEvaluator } from './names.ts';
import { CellError } from './errors.ts';

// Internal function name -> number of parameters.
export type FunctionTable = ReadonlyMap<string, number>;

const isChar = (tok: Token | undefined, ch: string): boolean => tok?.t === 'char' && tok.ch === ch;

export const isOpenParen = (tokens: Token[], i: number): boolean =>
  isChar(tokens[i], '(') || (tokens[i]?.t === 'cmd' && (tokens[i] as { name: string }).name === 'left' && isChar(tokens[i + 1], '('));

// The parenthesised list starting at tokens[i] (where isOpenParen holds): the argument slices and
// the index just after the closing parenthesis. \left and \right are separate cmd tokens, so the
// '(' / ')' chars balance the same way in both spellings.
export function readParens(tokens: Token[], i: number): { args: Token[][]; next: number } {
  const open = isChar(tokens[i], '(') ? i : i + 1;
  const args: Token[][] = [];
  let current: Token[] = [];
  let depth = 0;
  for (let j = open; j < tokens.length; j++) {
    const tok = tokens[j];
    if (isChar(tok, '(')) { depth++; if (depth === 1) continue; }
    if (isChar(tok, ')')) {
      depth--;
      if (depth === 0) {
        if (current.length > 0 || args.length > 0) args.push(current);
        return { args, next: j + 1 };
      }
    }
    if (depth === 1 && isChar(tok, ',')) { args.push(current); current = []; continue; }
    // MathLive's \right before the closing ')' belongs to the parenthesis, not to an argument.
    if (depth === 1 && tok.t === 'cmd' && tok.name === 'right' && isChar(tokens[j + 1], ')')) continue;
    current.push(tok);
  }
  throw new CellError('unparseable');
}

const arity = (name: string, n: number): string =>
  `${displayName(name)} requires ${n} argument${n === 1 ? '' : 's'}`;

// Checks every call in tokens and returns the functions called (internal names, sorted, unique).
// hidden names (parameters of the definition being parsed) are never functions.
export function scanCalls(tokens: Token[], fns: FunctionTable, evalIndex: IndexEvaluator,
                          hidden: ReadonlySet<string> = new Set()): string[] {
  const calls = new Set<string>();
  const walk = (toks: Token[]): void => {
    for (let i = 0; i < toks.length; ) {
      const tok = toks[i];
      if (tok.t === 'group') { walk(tok.tokens); i++; continue; }
      if (tok.t === 'matrix') { tok.rows.flat().forEach(walk); i++; continue; }
      const n = readName(toks, i, evalIndex);
      if (!n) { i++; continue; }
      if (!hidden.has(n.internal)) {
        const expected = fns.get(n.internal);
        if (isOpenParen(toks, n.next)) {
          if (expected === undefined) throw new CellError('not-a-function', displayName(n.internal));
          if (readParens(toks, n.next).args.length !== expected) throw new CellError('function-arity', arity(n.internal, expected));
          calls.add(n.internal);
        } else if (expected !== undefined) {
          throw new CellError('function-arity', arity(n.internal, expected));
        }
      }
      i = n.next; // arguments are scanned next, so nested calls are found
    }
  };
  walk(tokens);
  return [...calls].sort();
}

// The left side of a function definition: one name followed by one parenthesised list, or null.
export function parseFunctionHead(left: Token[], evalIndex: IndexEvaluator): { name: string; params: Token[][] } | null {
  const n = readName(left, 0, evalIndex);
  if (!n || !isOpenParen(left, n.next)) return null;
  const { args, next } = readParens(left, n.next);
  return next === left.length ? { name: n.internal, params: args } : null;
}

// True if tokens contain a call: a name directly followed by ( or \left( (at any depth).
export function containsCall(tokens: Token[], evalIndex: IndexEvaluator): boolean {
  for (let i = 0; i < tokens.length; ) {
    const tok = tokens[i];
    if (tok.t === 'group') { if (containsCall(tok.tokens, evalIndex)) return true; i++; continue; }
    if (tok.t === 'matrix') { if (tok.rows.flat().some((c) => containsCall(c, evalIndex))) return true; i++; continue; }
    const n = readName(tokens, i, evalIndex);
    if (!n) { i++; continue; }
    if (isOpenParen(tokens, n.next)) return true;
    i = n.next;
  }
  return false;
}

// True if any name in tokens (at any depth) is the given internal name.
export function mentions(tokens: Token[], name: string, evalIndex: IndexEvaluator): boolean {
  for (let i = 0; i < tokens.length; ) {
    const tok = tokens[i];
    if (tok.t === 'group') { if (mentions(tok.tokens, name, evalIndex)) return true; i++; continue; }
    if (tok.t === 'matrix') { if (tok.rows.flat().some((c) => mentions(c, name, evalIndex))) return true; i++; continue; }
    const n = readName(tokens, i, evalIndex);
    if (!n) { i++; continue; }
    if (n.internal === name) return true;
    i = n.next;
  }
  return false;
}
