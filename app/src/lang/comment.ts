// Comments in math cells (D037): as in Python, "#" starts a comment that runs to the end of the cell. The
// comment is part of the source: MathLive stores the "#" as \# and the words after it in text mode,
// x\coloneq2\#\text{ initial value}. Evaluation sees only the math before it (the lexer stops at \#).

// The index of the first \# (a backslash followed by #) outside \text{…}, or -1. A # typed inside a plot
// label (D039) is stored as \# in its \text{…}; the comment's own \# is always outside one.
export function commentStart(source: string): number {
  for (let i = 0; i < source.length - 1; i++) {
    if (source.startsWith('\\text{', i)) { i = textEnd(source, i + 5); continue; }
    if (source[i] !== '\\') continue;
    if (source[i + 1] === '#') return i;
    i++; // skip the escaped character, so \\# is not a comment
  }
  return -1;
}

// The index of the '}' closing the group that opens at s[open], or the end of s.
function textEnd(s: string, open: number): number {
  let depth = 0;
  for (let j = open; j < s.length; j++) {
    if (s[j] === '\\') { j++; continue; }
    if (s[j] === '{') depth++;
    else if (s[j] === '}' && --depth === 0) return j;
  }
  return s.length;
}

// The math before the comment, and the comment as plain text (null if the cell has none).
export function splitComment(source: string): { math: string; comment: string | null } {
  const at = commentStart(source);
  if (at < 0) return { math: source, comment: null };
  return { math: source.slice(0, at).trimEnd(), comment: commentText(source.slice(at + 2)) };
}

// MathLive's text-mode escapes, as the characters the student typed.
const WORDS: Readonly<Record<string, string>> = {
  textbraceleft: '{', textbraceright: '}', textasciitilde: '~', textbackslash: '\\', textasciicircum: '^',
  textunderscore: '_', textdollar: '$',
};

// Plain text for a comment's LaTeX: \text{…} wrappers and braces dropped, escapes decoded. As in TeX, a
// space after a control word only ends it. An unknown command is kept as written.
export function commentText(latex: string): string {
  let out = '';
  for (let i = 0; i < latex.length; i++) {
    const c = latex[i];
    if (c === '{' || c === '}') continue;
    if (c === "'" && latex[i + 1] === "'") { out += '"'; i++; continue; }
    if (c !== '\\') { out += c; continue; }
    const word = /^[A-Za-z]+/.exec(latex.slice(i + 1))?.[0];
    if (!word) { out += latex[i + 1] ?? ''; i++; continue; } // \_ \% \& \# \$ \{ \}
    i += word.length;
    if (latex[i + 1] === ' ') i++;
    if (word === 'text' || word === 'textrm' || word === 'mathrm') continue;
    out += WORDS[word] ?? `\\${word}`;
  }
  return out.trim();
}
