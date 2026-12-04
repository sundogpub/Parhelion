%% markdown
# Sections

A **section break** divides a notebook into parts that start afresh. Use one for each problem of an
assignment, or each case you want to work out with the same names.

%% section Problem 1

%% markdown
## What a section does

The bar above, marked ⟲ and titled *Problem 1*, is a section break. Below a break, nothing defined above it is
known: each section starts with only the built-in names, the unit table and the notebook's modules.
So every section may use $v$, $t$ or $f$ for its own purposes.

%% math
v\coloneq20\cdot\frac{m}{s}
t\coloneq3\cdot s
v\cdot t=

%% section Problem 2

%% markdown
Here $v$ is not known yet, because it was defined in *Problem 1*:

%% expect
v=

%% math
v\coloneq5\cdot\frac{m}{s}
t\coloneq10\cdot s
v\cdot t=

%% section Adding and removing breaks

%% markdown
## Adding a break

- Click **New section** at the top, or press **Ctrl+Shift+Enter** (Control, on every computer). The break
  goes below the cell you are in, with the cursor in its title.
- Type a title. It is plain text, never worked out. Press **Enter** to start a math cell below.

## Removing a break

Delete the whole title, then press **Backspace** in the empty title. The two sections become one.

## Moving through a break

**↑** and **↓** in a title move to the cell above or below; **←** at the start and **→** at the end of the title
do too.

**Try this:** click in the empty cell below, press **Ctrl+Shift+Enter**, and type a title. Then press
**Enter** and type `v=` in the new cell: $v$ is unknown in your new section.

%% try
