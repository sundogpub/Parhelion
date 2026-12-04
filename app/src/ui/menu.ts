// D023: in Phase 1, MathLive's menu and virtual keyboard offer only what the cell language supports.
// Long-term, entries are turned back on as the language gains constructs.
import type { MathfieldElement, VirtualKeyboardLayout } from 'mathlive';

// MathLive does not re-export its MenuItem type; take it from the field's own property.
type MenuItem = MathfieldElement['menuItems'][number];

export const MENU_ALLOW: ReadonlySet<string> = new Set(['insert', 'insert-abs', 'insert-nth-root', 'cut', 'copy', 'paste', 'select-all',
  // Vectors and matrices (D038): Insert Matrix (with its row × column grid) and the row and column items.
  'insert-matrix', 'add-row-above', 'add-row-below', 'add-column-before', 'add-column-after', 'delete-row', 'delete-column']);
const allowed = (id: string): boolean => MENU_ALLOW.has(id) || /^insert-matrix-\d+x\d+$/.test(id);

const isDivider = (item: MenuItem): boolean => (item as { type?: string }).type === 'divider';

// Keep allowed items (submenus filtered the same way), and only the dividers that still separate something.
export function notebookMenuItems(defaults: readonly MenuItem[]): MenuItem[] {
  const kept: MenuItem[] = [];
  for (const item of defaults) {
    if (isDivider(item)) { kept.push(item); continue; }
    const id = (item as { id?: string }).id;
    if (id === undefined || !allowed(id)) continue;
    const submenu = (item as { submenu?: readonly MenuItem[] }).submenu;
    kept.push(submenu ? { ...item, submenu: notebookMenuItems(submenu) } as MenuItem : item);
  }
  return kept.filter((item, i, all) => !isDivider(item) || (i > 0 && i < all.length - 1 && !isDivider(all[i - 1])));
}

// Digits and the operators of the cell language, then MathLive's letter and Greek layouts. The last column is for
// vectors (D038): length or determinant, cross product, transpose, and a two-element column vector.
const NUMERIC: VirtualKeyboardLayout = {
  label: '123',
  rows: [
    ['7', '8', '9', '\\frac{#@}{#?}', '\\sqrt{#0}', '[separator]', '\\left|#0\\right|'],
    ['4', '5', '6', '\\cdot', '#@^{#?}', '(', '\\times'],
    ['1', '2', '3', '-', '\\coloneq', ')', '#@^{T}'],
    ['0', '.', '=', '+', '\\pi', '\\exponentialE', '\\begin{pmatrix}#?\\\\#?\\end{pmatrix}'],
  ],
};

// Letters too, so a tablet without a hardware keyboard can type names, units and functions (D044).
export const NOTEBOOK_KEYBOARD_LAYOUTS: (VirtualKeyboardLayout | 'alphabetic' | 'greek')[] = [NUMERIC, 'alphabetic', 'greek'];
