%% markdown
# Files, modules, saving and sharing

Your notebooks are files on your own computer. Parhelion never uploads them: everything is worked out in
your browser. This page covers opening and saving, how unsaved work is protected, opening a notebook from
a link, printing, and **modules**, which share constants, functions and units between notebooks.

Keys are given for a Mac; on Windows and Linux, **Cmd** is **Ctrl**.

## New, Open, Save

| Button | Key | Does |
|---|---|---|
| **New** | | starts an empty notebook |
| **Open…** | Cmd+O | opens a notebook file (`.smnb`) from your computer |
| **Save** | Cmd+S | saves to the file you opened, or asks where to save a new one |
| **Save As…** | Shift+Cmd+S | saves a copy under another name or in another place |

The notebook's name is shown at the top; a dot after it, •, means it has changes not yet saved. Parhelion
asks before New or Open would discard unsaved changes, and the browser asks before you leave the page.

In Chrome and Edge, Save writes straight back to the file. Other browsers, such as Safari and Firefox, cannot
do that: there, Save **downloads** a copy of the notebook, usually into your Downloads folder.

A notebook file holds what you typed, never the results: Parhelion works them out afresh each time it
opens. A notebook saved by a newer version of Parhelion may give slightly different results; Parhelion
says so when you open it.

## Unsaved work is kept for you

Until you save, Parhelion keeps a copy of your work in this browser. If the tab is closed, reloaded or
crashes, the next time you open Parhelion it brings the work back and says "Restored unsaved work from your
last session." This is protection, not storage: browsers can clear it, so **save to a file** to keep your
work. A very large notebook, with many pictures, may be too large for this protection; Parhelion then says so.

## Working offline

Once Parhelion has loaded, you can open, edit, work out and save notebooks with no internet connection, as
long as the tab stays open.

## Opening a notebook from a link

An instructor or a book can give a link that opens a notebook in one click, such as
`https://parhelion.sdplearning.com/?open=https://coursesite.edu/physics101/hw3.smnb`. The help pages open this way too.

- The notebook opened is **your own copy**. Change it as you like; **Save** asks where to put it on your
  computer. Nothing is ever written back to where it came from.
- A notebook from another website shows "Opened from" and the site's name under the buttons, so it is never
  mistaken for part of Parhelion.
- Reloading the page keeps your changes.
- **Restore original** appears at the top for a notebook opened from a link. It fetches the notebook again,
  as it was before your changes, after asking. On this help page, try it after changing something.
- Some websites do not let other sites read their files. Parhelion then says that this is the website's
  setting, and offers the file to download, and an **Open…** button to open it from your computer.

## Printing

Use the browser's **Print** (Cmd+P). Only the notebook is printed, without the buttons at the top; the
results are shown as they are on the screen. To make a PDF, choose "Save as PDF" in the print dialog.

## Modules: sharing constants, functions and units

A **module** holds definitions, functions and units, written once and used by many notebooks: say, a
course's constants, or a discipline's units.

### Making a module

1. Write a notebook with the definitions, functions and units (in **Settings › Units…**) you want to share,
   with checks such as `g=` as you like. Keep this notebook: it is where the module comes from.
2. Click **Save as module…**. The first time, give the module a name (letters, digits and `-`).
   Parhelion saves the module as a `.smmod` file and installs it in this browser.

Only definitions, function definitions, notes (text cells) and unit changes go into the module; cells that
show results are left out. A notebook with section breaks, or with any cell in error, cannot be saved as a
module; Parhelion lists what to fix. Each Save as module gives the module a new version number.

### Using a module

Click **Use module…** (also **Settings › Modules…**). There you can add a module installed in this browser,
from a `.smmod` file, or from a web address. The notebook's modules are listed in order; a later module wins
when two define the same name. Their names can then be used in every section, as if defined at its top, and
any section may define a name of its own to take the module's place.

Every notebook keeps a copy of each module it uses, so it works on another computer, and offline. When it is
opened, Parhelion uses the newest copy it can find: from the module's web address, the one installed, or the
one kept in the notebook, and says when the version changes. Problems with modules are shown in the Modules
dialog.

## Where next

- [Units](?open=help/units.smnb): the unit table, which modules can extend
- [Keyboard shortcuts](?open=help/keys.smnb)
