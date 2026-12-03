// The dialog shown when a link's notebook cannot be opened (D041). When the other site refuses to let
// browsers read the file, the user gets the file itself and the Open… button, so the fallback is two steps.
import type { FailureMessage, Link } from '../platform/open-link.ts';
import { dialogHeader } from './modules-dialog.ts';

export function showLinkFailure(dialog: HTMLDialogElement, m: FailureMessage, link: Link | null, open: () => void): void {
  const parts: HTMLElement[] = [dialogHeader(dialog, m.heading)];
  if (m.body) {
    const p = document.createElement('p');
    p.textContent = m.body + (m.download && link ? ' To use the notebook:' : '');
    parts.push(p);
  }
  if (m.download && link) {
    const steps = document.createElement('ol');
    const get = document.createElement('li');
    const a = document.createElement('a');
    a.href = link.url.href;
    a.download = link.fileName; // honoured by browsers only for the same site; elsewhere the file opens in a new tab
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = link.fileName;
    get.append('Download it: ', a);
    const choose = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Open…';
    button.addEventListener('click', () => { dialog.close(); open(); });
    choose.append('Click ', button, ' and choose the file you downloaded.');
    steps.append(get, choose);
    parts.push(steps);
  }
  dialog.replaceChildren(...parts);
  dialog.showModal();
}
