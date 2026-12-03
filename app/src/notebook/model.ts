// The notebook model: an ordered list of cells, each stored as its source and type (D001, D029, D030).
// Every function returns a new notebook; inputs are not changed. A notebook never has zero cells.

// A math cell has no type field. A section break (D029) has type 'section' and its title as source;
// raw and Markdown cells (D030) hold their text. A Markdown cell may carry images as attachments
// (name -> data: URL); a cell switched away from Markdown keeps them until the notebook is saved.
export type CellType = 'math' | 'raw' | 'markdown' | 'section';
export type Attachments = Readonly<Record<string, string>>;
export interface Cell { id: string; source: string; type?: 'raw' | 'markdown' | 'section'; attachments?: Attachments }
export const cellType = (c: Cell): CellType => c.type ?? 'math';
// A notebook's changes to the default unit table (D031): edited defaults (symbol -> the whole cell
// source), deleted defaults, its own cells (units, and Markdown or raw comments), and the defaults version.
export interface UnitChanges {
  version: number;
  edits: Readonly<Record<string, string>>;
  removed: readonly string[];
  cells: readonly Cell[];
}
// A module (D033). id: random and hidden; it is the module's identity, since two authors' modules may
// share a name. cells: definitions, function definitions and comments only.
export interface ModuleFile {
  name: string; id: string; version: number; date: string; requires: string[]; units: UnitChanges; cells: Cell[];
}
// A module a notebook uses: the copy embedded in the notebook (the version last used) and its URL, if any.
export interface ModuleRef { url?: string; embedded: ModuleFile }
// The module this notebook is the source of, set by its first Save as module.
export interface ModuleInfo { name: string; id: string; version: number }
// modules: in order, later ones winning (D033).
// indexOrigin: the number of the first element of a vector or matrix; absent means 1 (D038).
export interface Notebook { cells: Cell[]; units?: UnitChanges; modules?: ModuleRef[]; moduleInfo?: ModuleInfo; indexOrigin?: 0 }
export type IdFactory = () => string;

export function newNotebook(nextId: IdFactory): Notebook {
  return { cells: [{ id: nextId(), source: '' }] };
}

// Insert after the cell with afterId, or first if afterId is null.
export function insertCellAfter(nb: Notebook, afterId: string | null, nextId: IdFactory, source = '',
                                type: CellType = 'math'): { notebook: Notebook; id: string } {
  const id = nextId();
  const at = afterId === null ? 0 : nb.cells.findIndex((c) => c.id === afterId) + 1;
  const cell: Cell = type === 'math' ? { id, source } : { id, source, type };
  const cells = [...nb.cells.slice(0, at), cell, ...nb.cells.slice(at)];
  return { notebook: { ...nb, cells }, id };
}

export function updateCell(nb: Notebook, id: string, source: string): Notebook {
  return { ...nb, cells: nb.cells.map((c) => (c.id === id ? { ...c, source } : c)) };
}

// Switch a cell between math, raw and Markdown (D030); its source and attachments are kept.
export function setCellType(nb: Notebook, id: string, type: 'math' | 'raw' | 'markdown'): Notebook {
  return { ...nb, cells: nb.cells.map((c) => {
    if (c.id !== id) return c;
    const { type: _old, ...rest } = c;
    return type === 'math' ? rest : { ...rest, type };
  }) };
}

// A name for a new attachment in this cell: spaces become '-', and a taken name gets -2, -3, … before its extension.
export function attachmentName(cell: Cell, wanted: string): string {
  const name = wanted.replace(/\s+/g, '-');
  const taken = cell.attachments ?? {};
  if (!(name in taken)) return name;
  const dot = name.lastIndexOf('.');
  const [base, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
  for (let n = 2; ; n++) if (!(`${base}-${n}${ext}` in taken)) return `${base}-${n}${ext}`;
}

export function addAttachment(nb: Notebook, id: string, name: string, dataUrl: string): Notebook {
  return { ...nb, cells: nb.cells.map((c) => (c.id === id ? { ...c, attachments: { ...c.attachments, [name]: dataUrl } } : c)) };
}

// The attachments a Markdown cell's text refers to (as attachment:<name>); none for any other type.
export function referencedAttachments(cell: Cell): Attachments {
  if (cellType(cell) !== 'markdown') return {};
  return Object.fromEntries(Object.entries(cell.attachments ?? {}).filter(([name]) => cell.source.includes(`attachment:${name}`)));
}

// Remove a cell; focus goes to the previous cell, else the next. Removing the only cell leaves one new empty cell.
export function deleteCell(nb: Notebook, id: string, nextId: IdFactory): { notebook: Notebook; focusId: string } {
  const at = nb.cells.findIndex((c) => c.id === id);
  const cells = nb.cells.filter((c) => c.id !== id);
  if (cells.length === 0) {
    const fresh = { ...nb, cells: newNotebook(nextId).cells }; // the unit table stays
    return { notebook: fresh, focusId: fresh.cells[0].id };
  }
  return { notebook: { ...nb, cells }, focusId: cells[Math.max(0, at - 1)].id };
}
