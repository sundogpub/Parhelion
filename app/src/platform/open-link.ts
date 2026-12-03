// Opening a notebook from a link, ?open=<path or URL> (D041). The browser fetches the file itself, so the
// Parhelion server never sees it; every check is here. A link puts someone else's content under the
// Parhelion address in one click, so only https (or a path on this site) is accepted, no cookies go to
// other sites, and the size is capped. All the copy for a link that fails is here too.

export const LINK_SIZE_LIMIT = 20_000_000; // bytes
export const LINK_TIMEOUT = 30_000;       // ms; a site that never answers is reported as refusing (or unreachable)

// host: shown in messages and in "Opened from …"; fileName: the title and the name to save under.
export interface Link { url: URL; sameSite: boolean; host: string; fileName: string }

export type LinkFailure =
  | { kind: 'bad-link' } | { kind: 'offline' } | { kind: 'blocked' } | { kind: 'unreachable' }
  | { kind: 'http'; status: number } | { kind: 'too-large'; bytes: number }
  | { kind: 'not-notebook' } | { kind: 'format'; message: string };

export interface FailureMessage { heading: string; body: string; download: boolean }

const OWN_SITE = "Parhelion's own site";
const DEFAULT_NAME = 'notebook.smnb';

// null: not a link Parhelion opens. http is allowed only when the page itself is http (development and tests).
export function resolveLink(param: string, page: URL): Link | null {
  let url: URL;
  try { url = new URL(param, page); } catch { return null; }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && page.protocol === 'http:')) return null;
  url.hash = '';
  const sameSite = url.origin === page.origin;
  const last = url.pathname.slice(url.pathname.lastIndexOf('/') + 1);
  let fileName: string;
  try { fileName = decodeURIComponent(last); } catch { fileName = last; } // a malformed % escape
  return { url, sameSite, host: sameSite ? OWN_SITE : url.host, fileName: fileName || DEFAULT_NAME };
}

// Never throws. A fetch that fails outright on another site is, while online, almost always that site
// refusing to let browsers read the file (a site that is down looks the same).
export async function fetchLink(link: Link, fetchFn: typeof fetch, online: boolean, timeout = LINK_TIMEOUT): Promise<{ text: string } | LinkFailure> {
  let response: Response;
  let text: string;
  try {
    response = await fetchFn(link.url.href, { credentials: link.sameSite ? 'same-origin' : 'omit', signal: AbortSignal.timeout(timeout) });
    if (!response.ok) { void response.body?.cancel(); return { kind: 'http', status: response.status }; }
    const declared = Number(response.headers.get('Content-Length'));
    if (declared > LINK_SIZE_LIMIT) { void response.body?.cancel(); return { kind: 'too-large', bytes: declared }; }
    text = await response.text();
  } catch {
    if (!online) return { kind: 'offline' };
    return { kind: link.sameSite ? 'unreachable' : 'blocked' };
  }
  if (text.length > LINK_SIZE_LIMIT) return { kind: 'too-large', bytes: text.length };
  return { text };
}

export function failureMessage(f: LinkFailure, link: Link | null): FailureMessage {
  const host = link?.host ?? OWN_SITE;
  const m = (heading: string, body = '', download = false): FailureMessage => ({ heading, body, download });
  switch (f.kind) {
    case 'bad-link': return m('This link does not point to a notebook Parhelion can open.');
    case 'blocked': return m(`${host} does not allow this notebook to be opened directly from a link.`,
      'This is a setting of that website, not a problem with Parhelion.', true);
    case 'http': return m(`${host} has no notebook at this link (error ${f.status}).`,
      'The link may be mistyped or out of date. Ask whoever gave it to you for a new one.');
    case 'not-notebook': return m('The file at this link is not a Parhelion notebook.', 'Ask whoever gave you the link to check it.');
    case 'format': return m(f.message);
    case 'offline': return m('You appear to be offline, so the notebook could not be fetched.', 'Reconnect, then reload this page.');
    case 'unreachable': return m(`${OWN_SITE} could not be reached.`, 'Try again later.');
    case 'too-large': return m(`This notebook is too large to open from a link (${(f.bytes / 1e6).toFixed(1)} MB; the limit is 20 MB).`);
  }
}
