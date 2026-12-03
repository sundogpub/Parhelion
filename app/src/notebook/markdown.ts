// Markdown cells (D030): Markdown to safe HTML, with Jupyter-style math. markdown-it formats the text
// (raw HTML is shown as text, never rendered); MathLive's static renderer draws $…$ and $$…$$.
// Math is taken out before Markdown runs, so Markdown never changes it, and put back afterwards.
import MarkdownIt from 'markdown-it';
import { convertLatexToMarkup } from 'mathlive';
import type { Attachments } from './model.ts';
import { SAFE_MACROS } from './safe-latex.ts';

interface Math { latex: string; display: boolean }

// Placeholders use private-use characters, which Markdown leaves alone and students do not type.
const OPEN = '', CLOSE = '';
const PLACEHOLDER = /(\d+)/g;

const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Lines that are code: fenced blocks (``` or ~~~) and indented blocks (4 spaces or a tab after a blank line).
function codeLines(lines: string[]): boolean[] {
  const code = lines.map(() => false);
  let fence: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence !== null) {
      code[i] = true;
      if (marker && marker[0] === fence[0] && marker.length >= fence.length) fence = null;
    } else if (marker) {
      code[i] = true;
      fence = marker;
    } else if (/^( {4}|\t)/.test(line) && (i === 0 || lines[i - 1].trim() === '' || code[i - 1])) {
      code[i] = true;
    }
  }
  return code;
}

// Replace math outside code with placeholders (Jupyter's pairing: $$…$$, then $…$, left to right;
// \$ is a literal dollar; an unclosed $ is literal). Math never extends into a code block.
// The placeholder characters are removed from the text first, so typed ones can never be mistaken for math.
export function extractMath(text: string): { text: string; math: Math[] } {
  const source = text.replace(/[\uE000\uE001]/g, '');
  const lines = source.split('\n');
  const isCode = codeLines(lines);
  const inCode: boolean[] = [];
  lines.forEach((line, i) => { for (let k = 0; k <= line.length; k++) inCode.push(isCode[i]); });

  const math: Math[] = [];
  let out = '';
  let i = 0;
  const closing = (delim: string, from: number): number => {
    for (let j = from; j < source.length; j++) {
      if (inCode[j]) return -1;
      if (source[j] === '\\') { j++; continue; }
      if (source.startsWith(delim, j)) return j;
    }
    return -1;
  };
  while (i < source.length) {
    const ch = source[i];
    if (inCode[i]) { out += ch; i++; continue; }
    if (ch === '\\' && i + 1 < source.length) { out += ch + source[i + 1]; i += 2; continue; }
    if (ch === '`') { // an inline code span: a run of backticks up to the same run
      const run = /^`+/.exec(source.slice(i))?.[0] ?? '`';
      const end = source.indexOf(run, i + run.length);
      if (end >= 0) { out += source.slice(i, end + run.length); i = end + run.length; continue; }
      out += run; i += run.length; continue;
    }
    if (ch === '$') {
      const display = source.startsWith('$$', i);
      const delim = display ? '$$' : '$';
      const end = closing(delim, i + delim.length);
      if (end > i + delim.length) {
        math.push({ latex: source.slice(i + delim.length, end), display });
        out += `${OPEN}${math.length - 1}${CLOSE}`;
        i = end + delim.length;
        continue;
      }
      out += delim; i += delim.length; continue;
    }
    out += ch; i++;
  }
  return { text: out, math };
}

// LaTeX commands that set HTML styles, ids, classes or data on the drawn math: a shared notebook could use
// them to cover or imitate the app's own page, so such math is shown as source.
const HTML_COMMANDS = /\\(htmlStyle|cssId|class|htmlData|style)\b/;

function mathHtml({ latex, display }: Math): string {
  const delim = display ? '$$' : '$';
  const source = `<span class="math-source">${escapeHtml(delim + latex + delim)}</span>`;
  if (HTML_COMMANDS.test(latex)) return source;
  try {
    const markup = convertLatexToMarkup(latex, { defaultMode: display ? 'math' : 'inline-math', macros: SAFE_MACROS });
    if (markup.includes('ML__error')) return source; // something MathLive cannot draw: show the source
    return `<span class="math${display ? ' display' : ''}">${markup}</span>`;
  } catch { return source; }
}

function markdown(attachments: Attachments) {
  const md = new MarkdownIt({ html: false, linkify: false });
  const defaultLink = md.renderer.rules.link_open ?? ((t, i, o, _e, self) => self.renderToken(t, i, o));
  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    tokens[idx].attrSet('target', '_blank');
    tokens[idx].attrSet('rel', 'noopener noreferrer');
    return defaultLink(tokens, idx, options, env, self);
  };
  const defaultImage = md.renderer.rules.image ?? ((t, i, o, _e, self) => self.renderToken(t, i, o));
  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const src = String(token.attrGet('src') ?? '');
    if (src.startsWith('attachment:')) {
      let name: string | null;
      try { name = decodeURIComponent(src.slice('attachment:'.length)); } catch { name = null; } // malformed % escape
      const data = name !== null && Object.hasOwn(attachments, name) ? attachments[name] : undefined;
      if (data === undefined) return escapeHtml(self.renderInlineAsText(token.children ?? [], options, env));
      token.attrSet('src', data);
    }
    return defaultImage(tokens, idx, options, env, self);
  };
  return md;
}

// The HTML for a Markdown cell's formatted view. Inside a tag (alt text, a link title), math stays as source.
export function renderMarkdown(source: string, attachments: Attachments = {}): string {
  const { text, math } = extractMath(source);
  const html = markdown(attachments).render(text);
  return html.replace(/<[^>]*>|(\d+)/g, (m: string, n?: string) => {
    if (n !== undefined) return mathHtml(math[Number(n)]);
    return m.replace(PLACEHOLDER, (_p, k: string) => {
      const { latex, display } = math[Number(k)];
      const d = display ? '$$' : '$';
      return escapeHtml(d + latex + d);
    });
  });
}
