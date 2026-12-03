// The help pages (D042), in Help-menu order. Each is help-src/<file>.md, built to help/<file>.smnb.
export interface HelpPage { file: string; title: string; group: 'tour' | 'reference' | 'about' }

export const HELP_PAGES: readonly HelpPage[] = [
  { file: 'tour', title: 'Tour: your first notebook', group: 'tour' },
  { file: 'about', title: 'About Parhelion', group: 'about' },
];

// The address that opens a help page (D041): this page's address, without its query, plus ?open=help/<file>.smnb.
export function helpLink(file: string, page: string = location.href): string {
  const url = new URL(page);
  url.search = '';
  url.hash = '';
  return `${url.href}?open=help/${file}.smnb`;
}
