%% markdown
# Tour: your first notebook

Parhelion is a math notebook. You write mathematics the way you would on paper: define quantities, with
their units, and ask for results. Parhelion works them out and checks the units as it goes.

This page is itself a notebook, and **this copy is yours**: change anything, try anything. Nothing you do
here affects anyone else. To get the page back as it was, click **Restore original** at the top.

The tour takes about ten minutes. Read it from top to bottom and do each **Try this** as you reach it.

%% section Defining and showing quantities

%% markdown
## Cells

A notebook is a column of **cells**. The cells below are *math cells*. Each one holds one line of math.

To **define** a quantity, type its name, a colon, and its value. Typing `d:150*m` shows as $d \coloneq 150\cdot\mathrm{m}$: the
colon becomes `:=`, and `*` becomes a centred dot. Multiplication is always typed with `*`, even before a unit.

%% math
d\coloneq150\cdot m
t\coloneq12\cdot s

%% markdown
To **show** a value, type the name and `=`. Parhelion writes the result after the `=`.
Here, $v$ is defined from $d$ and $t$, and then shown:

%% math
v\coloneq\frac{d}{t}
v=

%% markdown
Typing `/` starts a fraction: `d/t` puts $d$ on top and moves the cursor into the bottom. Press **→** to leave
the bottom of a fraction (or the top of a power) when you are done.

To show a value **in other units**, type the units after the `=`:

%% math
v=\frac{km}{hour}

%% markdown
**Try this:** click in the cell that defines $d$ above, change `150` to `300`, and click somewhere else.
Every result below it changes at once. The notebook is always worked out from top to bottom.

**Try this:** in the empty cell below, type `v*t=` and see what you get.

%% try

%% markdown
Press **Enter** at the end of a cell to start a new cell below it. Press **Backspace** in an empty cell to
remove it. The arrow keys move between cells.

%% section Functions

%% markdown
A **function** is defined the same way, with its parameters in parentheses. Here $a$ is the acceleration
of a falling stone, and $drop(t)$ is how far it falls in time $t$:

%% math
a\coloneq9.81\cdot\frac{m}{s^2}
drop\left(t\right)\coloneq\frac{a\cdot t^2}{2}
drop\left(3\cdot s\right)=

%% markdown
**Try this:** below, show how far the stone falls in 1.5 seconds: type `drop(1.5*s)=`.

%% try

%% markdown
## A plot

`linspace(0*s, 3*s, 31)` makes 31 evenly spaced times from 0 to 3 seconds. A function applied to all of
them gives all the distances at once, and `plot` draws one against the other:

%% math
time\coloneq linspace\left(0\cdot s,3\cdot s,31\right)
plot\left(time,drop\left(time\right)\right)

%% markdown
**Try this:** change `3*s` in the definition of $time$ to `5*s` and watch the plot redraw.

%% section Notes, sections and saving

%% markdown
## Notes

This text is a **Markdown cell**. To make one, choose **Markdown** in the **Cell** menu at the top while a
cell is selected. Click a Markdown cell to edit it; click elsewhere to see it formatted. You can
write math in it between dollar signs: `$v = d/t$` shows as $v = d/t$.

## Sections

The bars marked ⟲ on this page are **section breaks**. Each section starts afresh: names defined above a break
are not known below it. That is why each part of this tour can use its own names. Add a break with
**New section** at the top.

## Saving your work

**Save** keeps the notebook as a file on your computer, and **Open…** opens one. Until you save, Parhelion
keeps your work in this browser tab, so a reload or a crash does not lose it; but only a saved file is
safe for good.

## Where next

Each topic has its own help page, with more to try. They are all in the **Help** menu at the top:

- [Math entry](?open=help/math-entry.smnb): definitions, results, names, Greek letters, comments, and how to type them
- [Units](?open=help/units.smnb): units, the unit table, and results in the units you want
- [Functions](?open=help/functions.smnb): defining and using your own functions
- [Sections](?open=help/sections.smnb): parts of a notebook that start afresh
- [Text and Markdown cells](?open=help/text-cells.smnb): notes, formatting, math in text, pictures
- [Vectors and matrices](?open=help/vectors.smnb): entering them, elements, and operations
- [Plotting](?open=help/plotting.smnb): curves, labels and titles
- [Files, modules, saving and sharing](?open=help/files.smnb): saving, opening, links, printing, and modules
- [Keyboard shortcuts](?open=help/keys.smnb): every key on one page
- [Messages](?open=help/messages.smnb): what each error and warning means
