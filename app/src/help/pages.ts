// The help pages (D042), in Help-menu order. Each is help-src/<file>.md, built to help/<file>.smnb.
export interface HelpPage { file: string; title: string; group: 'tour' | 'reference' | 'about' }

export const HELP_PAGES: readonly HelpPage[] = [
  { file: 'tour', title: 'Tour: your first notebook', group: 'tour' },
  { file: 'math-entry', title: 'Math entry: definitions, =, names, Greek, subscripts, comments', group: 'reference' },
  { file: 'units', title: 'Units', group: 'reference' },
  { file: 'functions', title: 'Functions', group: 'reference' },
  { file: 'sections', title: 'Sections', group: 'reference' },
  { file: 'text-cells', title: 'Text and Markdown cells', group: 'reference' },
  { file: 'vectors', title: 'Vectors and matrices', group: 'reference' },
  { file: 'plotting', title: 'Plotting', group: 'reference' },
  { file: 'files', title: 'Files, modules, saving and sharing', group: 'reference' },
  { file: 'keys', title: 'Keyboard shortcuts', group: 'reference' },
  { file: 'messages', title: 'Messages: what errors and warnings mean', group: 'reference' },
  { file: 'about', title: 'About Parhelion', group: 'about' },
];

// The address that opens a help page (D041): this page's address, without its query, plus ?open=help/<file>.smnb.
export function helpLink(file: string, page: string = location.href): string {
  const url = new URL(page);
  url.search = '';
  url.hash = '';
  return `${url.href}?open=help/${file}.smnb`;
}
