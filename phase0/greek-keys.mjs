// Phase 0 DISPOSABLE: Greek letters by Option/Alt+letter, Mathcad ("Symbol font") phonetic layout.
// Only letters whose Greek form has its own LaTeX command are bound; Latin look-alikes
// (A, B, E, Z, H, I, K, M, N, O, T, X capitals; omicron) are intentionally not bound.
export const GREEK_LOWER = {
  a: 'alpha', b: 'beta', c: 'chi', d: 'delta', e: 'epsilon', f: 'phi', g: 'gamma', h: 'eta', i: 'iota',
  k: 'kappa', l: 'lambda', m: 'mu', n: 'nu', p: 'pi', q: 'theta', r: 'rho', s: 'sigma', t: 'tau',
  u: 'upsilon', w: 'omega', x: 'xi', y: 'psi', z: 'zeta',
};
export const GREEK_UPPER = {
  d: 'Delta', f: 'Phi', g: 'Gamma', l: 'Lambda', p: 'Pi', q: 'Theta', s: 'Sigma', u: 'Upsilon', w: 'Omega', x: 'Xi', y: 'Psi',
};
const cap = (c) => c.toUpperCase();

// MathLive keybinding entries, by physical key (layout independent: Option+letter on macOS
// otherwise reports a composed character such as "å").
// D018: the constants e and i by Cmd+E / Cmd+I (Ctrl on other platforms, untested); Option/Alt stays Greek.
export const constantBindings = () => [
  { key: 'meta+[KeyE]', command: ['insert', '\\exponentialE'] },
  { key: 'meta+[KeyI]', command: ['insert', '\\imaginaryI'] },
];

export const greekBindings = () => [
  ...Object.entries(GREEK_LOWER).map(([k, n]) => ({ key: `alt+[Key${cap(k)}]`, command: ['insert', `\\${n}`] })),
  ...Object.entries(GREEK_UPPER).map(([k, n]) => ({ key: `shift+alt+[Key${cap(k)}]`, command: ['insert', `\\${n}`] })),
];

// Drop MathLive defaults on the same chord so ours win (alt+d, shift+alt+d, alt+p, ...).
export function withGreek(defaults) {
  const taken = new Set([
    ...Object.keys(GREEK_LOWER).map((k) => `alt+${k}`),
    ...Object.keys(GREEK_UPPER).map((k) => `shift+alt+${k}`),
  ]);
  const norm = (key) => key.toLowerCase().replace(/\[key([a-z])\]/, '$1');
  const dropped = [];
  const kept = defaults.filter((b) => (taken.has(norm(b.key)) ? (dropped.push(b), false) : true));
  return { bindings: [...kept, ...greekBindings(), ...constantBindings()], dropped };
}
