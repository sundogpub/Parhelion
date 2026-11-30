// The notebook model: an ordered list of cells whose only stored content is the source (D001).
// Every function returns a new notebook; inputs are not changed. A notebook never has zero cells.

export interface Cell { id: string; source: string }
export interface Notebook { cells: Cell[] }
export type IdFactory = () => string;

export function newNotebook(nextId: IdFactory): Notebook {
  return { cells: [{ id: nextId(), source: '' }] };
}

// Insert after the cell with afterId, or first if afterId is null.
export function insertCellAfter(nb: Notebook, afterId: string | null, nextId: IdFactory, source = ''): { notebook: Notebook; id: string } {
  const id = nextId();
  const at = afterId === null ? 0 : nb.cells.findIndex((c) => c.id === afterId) + 1;
  const cells = [...nb.cells.slice(0, at), { id, source }, ...nb.cells.slice(at)];
  return { notebook: { cells }, id };
}

export function updateCell(nb: Notebook, id: string, source: string): Notebook {
  return { cells: nb.cells.map((c) => (c.id === id ? { id, source } : c)) };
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
