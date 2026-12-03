# Notebooks and the app: how they work together

## Two separate pieces

- **The app**, Parhelion, is a web page served from a website, such as sdplearning.com. It contains everything needed to display, edit and calculate notebooks.
- **A notebook** is an ordinary file that belongs to the user. It can be emailed, put on a course site, or stored on a laptop or a USB stick.

A notebook file can't be opened on its own by double-clicking it or dragging it into a browser. The user opens the app first and then opens the notebook from inside it.

## Typical use

1. A student gets a notebook file from their instructor.
2. The student goes to the app's web address.
3. The student uses **Open** to choose the file on their own computer, works in it, and uses **Save** to write it back to their computer.

Notebooks are never uploaded. They stay on the user's own computer, and all calculation happens in the user's browser.

## Working offline

- A connection is needed only to load the app.
- After that, the user can open, edit, calculate and save notebooks with no connection, as long as the browser tab stays open.
- If the tab is closed or reloaded while offline, the app can't load again until the connection returns.
- **Work is not lost when that happens.** The browser keeps a copy of unsaved work, and the app restores it the next time it loads. Reloading to get an updated version of the app also keeps the user's work.
- Some notebooks use shared collections of constants and units that an instructor publishes online. Each notebook also carries its own copy of them, so it still works offline. It just won't receive the instructor's latest corrections until it is opened again online.

## What this means for hosting

The website only delivers the app's files. It stores nothing for users and does no calculation. The load on it grows with the number of times the page is loaded, not with how much people compute. Ordinary low-cost static web hosting can serve large classes.

*Planned features such as AI tutoring would add online services, and this description will need updating when they arrive.*
