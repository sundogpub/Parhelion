// Notebook files (D017): JSON with a versioned header; each cell is stored as its id, type and source (D029),
// and a Markdown cell also as the images its text refers to (D030).
import { APP_VERSION, ENGINE_VERSION } from '../version.ts';
import { newNotebook, cellType, referencedAttachments, type Cell, type IdFactory, type Notebook } from './model.ts';

const TYPES = new Set(['math', 'raw', 'markdown', 'section']);
const IMAGE_DATA = /^data:image\/(png|jpeg|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/;

export const FORMAT = 'semantic-math-notebook';
export const FORMAT_VERSION = 1;

export type FileErrorCode = 'not-json' | 'not-a-notebook' | 'newer-format';
const MESSAGES: Record<FileErrorCode, string> = {
  'not-json': 'This file is not a notebook (it is not valid JSON).',
  'not-a-notebook': 'This file is not a semantic math notebook.',
  'newer-format': 'This notebook was saved by a newer version of the app. Update the app to open it.',
};

export class FileFormatError extends Error {
  readonly code: FileErrorCode;
  constructor(code: FileErrorCode) {
    super(MESSAGES[code]);
    this.code = code;
  }
}

export function serializeNotebook(nb: Notebook): string {
  return JSON.stringify({
    format: FORMAT, formatVersion: FORMAT_VERSION, app: APP_VERSION, engine: ENGINE_VERSION,
    cells: nb.cells.map((c) => {
      const attachments = referencedAttachments(c); // unreferenced images are dropped on save (D030)
      return Object.keys(attachments).length ? { id: c.id, type: cellType(c), source: c.source, attachments }
        : { id: c.id, type: cellType(c), source: c.source };
    }),
  }, null, 2);
}

export function parseNotebookFile(text: string, nextId: IdFactory): { notebook: Notebook; savedEngine: string | null; engineChanged: boolean } {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new FileFormatError('not-json'); }
  if (typeof data !== 'object' || data === null) throw new FileFormatError('not-a-notebook');
  const d = data as Record<string, unknown>;
  if (d.format !== FORMAT || typeof d.formatVersion !== 'number' || !Array.isArray(d.cells)) throw new FileFormatError('not-a-notebook');
  if (d.formatVersion > FORMAT_VERSION) throw new FileFormatError('newer-format');
  const seen = new Set<string>();
  const cells = d.cells.map((c: unknown) => {
    const cell = c as Record<string, unknown> | null;
    if (typeof cell !== 'object' || cell === null || typeof cell.source !== 'string') throw new FileFormatError('not-a-notebook');
    // A missing type is math (D029); any other value than ours is not a notebook.
    if (cell.type !== undefined && !TYPES.has(cell.type as string)) throw new FileFormatError('not-a-notebook');
    // Attachments: only on Markdown cells, and only image data URLs (D030).
    const att = cell.attachments;
    if (att !== undefined && (cell.type !== 'markdown' || typeof att !== 'object' || att === null || Array.isArray(att)
        || !Object.values(att).every((v) => typeof v === 'string' && IMAGE_DATA.test(v)))) throw new FileFormatError('not-a-notebook');
    // A missing or repeated id gets a fresh one, so that editing one cell can never overwrite another.
    const id = typeof cell.id === 'string' && cell.id && !seen.has(cell.id) ? cell.id : nextId();
    seen.add(id);
    const type = cell.type === undefined || cell.type === 'math' ? undefined : cell.type as 'raw' | 'markdown' | 'section';
    const out: Cell = type ? { id, source: cell.source, type } : { id, source: cell.source };
    if (att !== undefined) out.attachments = att as Record<string, string>;
    return out;
  });
  const savedEngine = typeof d.engine === 'string' ? d.engine : null;
  return {
    notebook: cells.length ? { cells } : newNotebook(nextId),
    savedEngine,
    engineChanged: savedEngine !== null && savedEngine !== ENGINE_VERSION,
  };
}
