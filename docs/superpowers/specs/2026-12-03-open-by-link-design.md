# Open a notebook by link — design

Status: owner's decisions from the conversation of 2026-12-03; Claude's calls are marked. This is the
first of two pieces: help notebooks (owner's choice: help is a set of pre-filled notebooks, opened from a
Help menu) come next, as their own design, and depend on this one.

## Intent

Today a prepared notebook takes three steps: download the file, open Parhelion, then Open the file. The
owner wants one: click a link, and Parhelion opens in the browser with the notebook loaded. This serves
instructors' exercises, a book's exercises, and the help notebooks. It settles the `TODO.md` item
"whether files should also open from a URL" (yes), which moves to `DECISIONS.md` as D041.

## Goals

- `?open=` on the app's address names a notebook to open:
  - a path on the Parhelion site, resolved against the page's address:
    `https://parhelion.sdplearning.com/?open=help/plotting.smnb`;
  - a full URL on another site, which works where that site allows browsers to read it:
    `https://parhelion.sdplearning.com/?open=https://coursesite.edu/physics101/hw3.smnb`.
- The notebook opens as a copy: it can be edited freely, the title shows its file name (`hw3.smnb`), and
  the first Save asks where to put it on the user's computer. This is already how a notebook with no file
  handle behaves: `files.save` with a null handle shows the save picker or downloads.
- Reloading the tab brings back the user's edits, not the original. Already true: edits are autosaved
  under the tab's own key, which survives a reload. An unedited notebook has no autosave entry, so a reload
  fetches it again, which is the same notebook.
- When the file cannot be opened, the user gets a message that makes plain whose problem it is and what to
  do (below).
- Modules, autosave, the unsaved-changes warning, and the notices for a different engine version or
  changed units all work as they do for Open.

## Non-goals

- A relay on the Parhelion server that fetches files for the browser. Parhelion stays a static site
  (D040). Reconsider only if instructors keep running into hosts that refuse.
- Saving back to the site the notebook came from.
- Settling the file extension: `.smnb` is still tentative in `TODO.md`. Examples use it; nothing depends on it.

## Anti-goals

- A link that silently discards or replaces unsaved work, in this tab or another.
- A failure message that reads as a fault of Parhelion when the cause is the other site.

## Behaviour

**On start with `?open=`.** The tab's own autosave entry is restored if it was made under the same link
(the reload case). *(Changed after the final review, Claude's ruling: an entry from another link or a plain
start in the same tab, as when a student clicks a course-site link in a tab already holding a notebook, is
moved aside for the next plain start to adopt, and the link opens; first designed as "the tab's own entry
always wins", which made such links appear not to work.)* Otherwise the app fetches the file and opens it as Open does, including
a module file, which Open also accepts. A link never adopts unsaved work from a closed tab: those orphaned
entries stay where they are, for the next plain start of the app to restore. *(Claude's call: the
autosave store's `load` gets an option to skip adoption.)*

**The address keeps `?open=`.** The user can copy the link from the address bar and share it. *(Claude's call.)*

**While fetching,** the status line says "Opening hw3.smnb…". The empty notebook is not editable meanwhile,
so nothing typed can be lost when the file arrives. *(Claude's call; the builder may instead load the file
before the first render if that is simpler.)*

**When the file cannot be opened,** a dialog explains why, with the file name and the other site's host
name filled in. Closing it leaves an empty notebook. Wording *(Claude's polish of the owner's draft)*:

- The other site does not let browsers read the file (the request fails outright while the browser reports
  being online; it cannot be told apart from that site being down):

  > **coursesite.edu does not allow this notebook to be opened directly from a link.**
  > This is a setting of that website, not a problem with Parhelion. To use the notebook:
  > 1. Download it: **hw3.smnb** (link to the file).
  > 2. Click **Open…** (button in the dialog) and choose the file you downloaded.

- The other site answers with an error such as 404:

  > **coursesite.edu has no notebook at this link (error 404).**
  > The link may be mistyped or out of date. Ask whoever gave it to you for a new one.

- The file arrives but is not a notebook or module (`FileFormatError`, or not JSON):

  > **The file at this link is not a Parhelion notebook.**
  > Ask whoever gave you the link to check it.

- The browser reports being offline:

  > **You appear to be offline, so the notebook could not be fetched.** Reconnect, then reload this page.

- A path on the Parhelion site itself fails: the same messages, with "Parhelion's own site" in place of the
  host name; in the first case, "Parhelion's own site could not be reached. Try again later." (a refusal
  cannot happen there).

**The download link** points at the file. A browser may show a JSON file instead of saving it when the
other site serves it as JSON; the builder may check whether adding the `download` attribute or naming the
file helps, but cross-site downloads cannot be forced. *(Left to the builder.)*

## Safety

The Parhelion server never sees a linked file: the browser fetches it directly, so all checking is in the
app. A notebook is data, never code, and Markdown is already restricted (no raw HTML, no `javascript:` links,
images only as `data:image` attachments, HTML-styling LaTeX shown as source). What a link changes is reach:
one click puts someone else's content under the Parhelion address, so the risk to guard against is
imitation (a notebook posing as Parhelion or Sundog Publishing, say to ask for a password). Owner-approved guards:

1. **Only `https:` URLs and paths on the Parhelion site.** Anything else (`data:`, `http:`, `blob:`,
   `javascript:`, `file:`) gets the dialog "This link does not point to a notebook Parhelion can open." A
   `data:` URL would otherwise let a link carry a whole notebook with no host behind it.
2. **No cookies or logins are sent:** the fetch uses `credentials: 'omit'` for other sites.
3. **A size cap of 20 MB,** checked from `Content-Length` when present and on the text received; a larger
   file gets "This notebook is too large to open from a link (… MB; the limit is 20 MB)." The file is then
   read with the same strict checks as Open.
4. **The source is shown.** A notebook from another site carries a line under the header, "Opened from
   coursesite.edu", for as long as it stays open in that tab (a restore after reload keeps it; New, Open,
   or saving it to a file removes it). *(Claude's call on when it goes away; the autosave entry records the
   source host.)* Notebooks from the Parhelion site itself, such as help, show no line.
5. **The HTML-styling guard covers math cells too.** MathLive supports `\htmlStyle`, `\cssId`, `\class`,
   `\htmlData` (and the guard's list includes `\style`); the guard in `notebook/markdown.ts` applies only to
   Markdown. First a probe (a finding, F-number) checks whether a math cell or its result view applies them
   to the page. If it does, math cells using them are shown as source with an error, as Markdown math is.
   This gap exists with Open today; links make it one click away.

Left as is (owner's choice): a Markdown image may point at a picture on another site, which lets that site
see who opened the notebook; this is true of Open today. Not done: a list of approved hosts (it would
defeat instructors hosting their own files) and signing notebooks.

## Hosting notebooks for links

- Help notebooks ship in the build, under `help/` in the release, so a deploy never removes them.
- Other notebooks never go in `/var/www/parhelion`: each deploy replaces that folder with the build.
- Book exercises and other files the owner hosts live on `sdplearning.com` (for example
  `/srv/sdplearning/static/atmos-rad/hw/`). The subdomain counts as another site, so `sdplearning.caddy`
  needs `header /atmos-rad/hw/* Access-Control-Allow-Origin https://parhelion.sdplearning.com` (or one such
  line per folder of notebooks). This is server configuration outside the repository, recorded in
  `docs/deploying.md`.
- Hosts that allow it as they come: GitHub Pages, and files served raw from GitHub. Many course sites and
  Google Drive do not.

## Approaches considered

- **`?open=` handled in the static app (chosen).** No server work; works wherever the host allows reading.
- **A relay on the Parhelion server.** Avoids refusals but makes the site a service (against D040), needs
  limits to avoid being an open relay, lets the server see which notebooks people open, and still cannot
  read files behind a course-site login, the most common real blocker.
- **Only paths on the Parhelion site.** Simplest, but instructors could not link to their own files;
  rejected by the owner's examples.

## Tests

- End-to-end: a notebook served by the test server opens by `?open=` with a relative path and with a full URL;
  Save on it asks for a location; edits survive a reload; a reload of an unedited link fetches again; an
  orphaned autosave from a closed tab is not adopted by a link and is still there afterwards.
- End-to-end, failures: 404, not a notebook, and a cross-origin file without the header (the test harness
  serves it from a second port) each show their dialog; Open… in the refusal dialog opens the file picker.
- Unit: the message chosen for each kind of failure, and the host name shown; URL acceptance (relative
  path, `https:` accepted; `http:`, `data:`, `javascript:`, `blob:`, `file:` refused); the size cap.
- End-to-end, safety: "Opened from …" shown for another site's notebook, kept across a reload, gone after
  New; not shown for a path on the Parhelion site; the math-cell styling guard, if the probe shows it is needed.

## Documentation

- D041 in `DECISIONS.md`; the `TODO.md` item closed; `CELL_LANGUAGE.md` is not affected.
- `docs/notebooks-and-the-app.md`: opening a notebook by link, and its offline caveat.
- `docs/deploying.md`: hosting notebooks for links, and the Caddy line for `sdplearning.com`.
