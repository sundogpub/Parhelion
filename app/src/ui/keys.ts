// Mathcad-style keys (CELL_LANGUAGE §8). Greek letters by Option/Alt + letter on the Mathcad phonetic
// layout (D013), bound by physical key; the constants e and i by Shift+Option+E/I (D018); the bold
// comparison equals by Ctrl+= (D015); a column vector by Ctrl+M and the cross product × by Ctrl+8 (D038).
import type { Keybinding } from 'mathlive';

// Only letters whose Greek form has its own LaTeX command are bound; Latin look-alikes are not.
export const GREEK_LOWER: Readonly<Record<string, string>> = {
  a: 'alpha', b: 'beta', c: 'chi', d: 'delta', e: 'epsilon', f: 'phi', g: 'gamma', h: 'eta', i: 'iota',
  k: 'kappa', l: 'lambda', m: 'mu', n: 'nu', p: 'pi', q: 'theta', r: 'rho', s: 'sigma', t: 'tau',
  u: 'upsilon', w: 'omega', x: 'xi', y: 'psi', z: 'zeta',
};
export const GREEK_UPPER: Readonly<Record<string, string>> = {
  d: 'Delta', f: 'Phi', g: 'Gamma', l: 'Lambda', p: 'Pi', q: 'Theta', s: 'Sigma', u: 'Upsilon', w: 'Omega', x: 'Xi', y: 'Psi',
};

// Replaces MathLive's table, which also removes its word shortcuts (`second` would become `\sec ond`, F011).
export const INLINE_SHORTCUTS: Readonly<Record<string, string>> = { ':': '\\coloneq', '*': '\\cdot', sqrt: '\\sqrt{#?}' };

const physical = (letter: string): string => `[Key${letter.toUpperCase()}]`;

const OURS: Keybinding[] = [
  ...Object.entries(GREEK_LOWER).map(([k, n]) => ({ key: `alt+${physical(k)}`, command: ['insert', `\\${n}`] as [string, string] })),
  ...Object.entries(GREEK_UPPER).map(([k, n]) => ({ key: `shift+alt+${physical(k)}`, command: ['insert', `\\${n}`] as [string, string] })),
  { key: 'shift+alt+[KeyE]', command: ['insert', '\\exponentialE'] },
  { key: 'shift+alt+[KeyI]', command: ['insert', '\\imaginaryI'] },
  { key: 'ctrl+[Equal]', command: ['insert', '\\mathrel{\\bm{=}}'] },
  // A two-element column vector (D038), as Mathcad's Ctrl+M; MathLive adds rows (Alt+Enter) and columns (Alt+Tab).
  { key: 'ctrl+[KeyM]', command: ['insert', '\\begin{pmatrix}#?\\\\#?\\end{pmatrix}', { selectionMode: 'placeholder' }] as Keybinding['command'] },
  { key: 'ctrl+[Digit8]', command: ['insert', '\\times'] }, // Mathcad's cross product key
];

// Comparable form of a key chord: lower case, [KeyX] -> x, [Equal] -> =.
const norm = (key: string): string => key.toLowerCase().replace(/\[key([a-z])\]/, '$1').replace('[equal]', '=');

// MathLive's defaults minus any binding on one of our chords, plus ours.
export function keybindingsFor(defaults: readonly Keybinding[]): Keybinding[] {
  const taken = new Set(OURS.map((b) => norm(b.key)));
  return [...defaults.filter((b) => !taken.has(norm(b.key))), ...OURS];
}
