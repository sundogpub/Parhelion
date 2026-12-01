// The notebook model: an ordered list of cells, each stored as its source and type (D001, D029).
// Every function returns a new notebook; inputs are not changed. A notebook never has zero cells.

// A math cell has no type field; a section break (D029) has type 'section' and its title as source.
export type CellType = 'math' | 'section';
export interface Cell { id: string; source: string; type?: 'section' }
export const cellType = (c: Cell): CellType => c.type ?? 'math';
export interface Notebook { cells: Cell[] }
export type IdFactory = () => string;

export function newNotebook(nextId: IdFactory): Notebook {
  return { cells: [{ id: nextId(), source: '' }] };
}

// Insert after the cell with afterId, or first if afterId is null.
export function insertCellAfter(nb: Notebook, afterId: string | null, nextId: IdFactory, source = '',
                                type: CellType = 'math'): { notebook: Notebook; id: string } {
  const id = nextId();
  const at = afterId === null ? 0 : nb.cells.findIndex((c) => c.id === afterId) + 1;
  const cell: Cell = type === 'section' ? { id, source, type } : { id, source };
  const cells = [...nb.cells.slice(0, at), cell, ...nb.cells.slice(at)];
  return { notebook: { cells }, id };
}

export function updateCell(nb: Notebook, id: string, source: string): Notebook {
  return { cells: nb.cells.map((c) => (c.id === id ? { ...c, source } : c)) };
}

// Remove a cell; focus goes to the previous cell, else the next. Removing the only cell leaves one new empty cell.
export function deleteCell(nb: Notebook, id: string, nextId: IdFactory): { notebook: Notebook; focusId: string } {
  const at = nb.cells.findIndex((c) => c.id === id);
  const cells = nb.cells.filter((c) => c.id !== id);
  if (cells.length === 0) {
    const fresh = newNotebook(nextId);
    return { notebook: fresh, focusId: fresh.cells[0].id };
  }
  return { notebook: { cells }, focusId: cells[Math.max(0, at - 1)].id };
}
