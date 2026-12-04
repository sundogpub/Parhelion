%% markdown
# Messages: what errors and warnings mean

When something is wrong, Parhelion says so under the cell.

- An **error**, in red, means the cell could not be worked out. It has no value and defines nothing, so
  cells below that use its name report that too. Fix the first error first: the others often go with it.
- A **warning**, in amber, means the cell was worked out, but something looks like a mistake.

Every example below is live and shows its message. Each comes with what to do about it.

%% section Typing

%% markdown
**Implied multiplication.** Two things side by side are never multiplied. Type `*` between them:
`2*a`, not `2a`.

%% math
a\coloneq3

%% expect
2a

%% markdown
**A name that starts with a digit.** Names start with a letter: `a3`, not `3a`.

%% expect
3a\coloneq4

%% markdown
**More than one `=`.** A cell shows one result. To compare two things, use the bold equals sign,
**Ctrl+=**.

%% expect
a=3=

%% markdown
**`:=` and `=` together.** Define in one cell, and show the result in the next.

%% expect
b\coloneq3=

%% markdown
**The left side of `:=` must be a name** (or a function with its parameters, such as `f(x)`).

%% expect
a+1\coloneq3

%% markdown
**Cannot parse this expression.** The cell is not math Parhelion can read, often an unfinished fraction or
an empty place. Look for a grey empty box.

%% expect
\frac{a}{}

%% section Names

%% markdown
**Not defined.** A name is used before it is defined, or is misspelled, or was defined in another section.
Define it above the cell, in the same section.

%% expect
c\coloneq dd+1

%% markdown
**Its latest definition has an error.** The name was defined, but that definition failed: fix the cell that
defines it.

%% expect
p\coloneq2q
p=

%% markdown
**Cannot redefine a built-in name.** Full unit names such as `meter` are fixed. Choose another name.

%% expect
second\coloneq2

%% markdown
**Used above in this section** (a warning). A name already used above is defined again. Cells above keep
the old value, cells below get the new one. If that is not what you meant, choose a new name.

%% math
r\coloneq1
twice\coloneq2\cdot r

%% expect
r\coloneq2

%% section Functions

%% markdown
**Not a function.** A name followed by `(` is a function call. For a product, put `*` before the
parenthesis: `a*(b+1)`.

%% math
k\coloneq2

%% expect
k\left(3\right)

%% markdown
**Requires … arguments.** A function was given the wrong number of values.

%% math
f\left(x,y\right)\coloneq x+y

%% expect
f\left(1\right)=

%% markdown
**Already defined as a function above.** A function is defined once. Edit the first definition instead.

%% expect
f\left(x\right)\coloneq2\cdot x

%% markdown
**Already defined as a variable above.** A name cannot be both a value and a function. Choose another name.

%% expect
k\left(x\right)\coloneq x

%% markdown
**Used by the function above and cannot be redefined.** A function uses a name defined above it; defining
that name again would make the function mean something different above and below. Pass the value as a
parameter instead, as the message suggests.

%% math
rate\coloneq2
g\left(x\right)\coloneq rate\cdot x

%% expect
rate\coloneq5

%% markdown
**Cannot refer to itself.** Functions cannot be recursive.

%% expect
h\left(n\right)\coloneq n\cdot h\left(n-1\right)

%% markdown
**The parameters must be different names.** Each parameter is a plain name, used once, and not a unit or a
function.

%% expect
w\left(x,x\right)\coloneq x

%% markdown
**Does not use its parameter** (a warning). Check the formula: often a missing `*`, as in `mg` for `m*g`.

%% expect
weight\left(m\right)\coloneq mg

%% section Units and numbers

%% markdown
**Does not evaluate to a number** (a warning). Often a sum of quantities that do not match, such as metres
and seconds, or a division by zero.

%% expect
1\cdot m+1\cdot s=
\frac{1}{0}=

%% markdown
**Must be dimensionless.** Functions such as `exp`, `ln` and `sin`, and exponents, need plain numbers.
Divide by a unit to get one.

%% math
t\coloneq2\cdot s

%% expect
\exp\left(t\right)=

%% markdown
**Must have the same units.** `min` and `max` compare quantities of one kind.

%% expect
\max\left(2\cdot m,3\cdot s\right)=

%% markdown
**This comparison cannot be decided** (a warning). The two sides of a bold $=$ are of different kinds.

%% expect
1\cdot m\mathrel{\bm{=}}1\cdot s

%% section Vectors and plots

%% markdown
## Vectors, matrices and plots

**A subscript uses an undefined name, is not a whole number, or is out of range.** An element number must
be a whole number from 1 (or 0, see Settings) up to the length.

%% math
v\coloneq\begin{pmatrix}1\\ 2\end{pmatrix}

%% expect
v_3=
v_j=

%% markdown
**Cannot add a number to a vector or matrix.**

%% expect
v+1=

%% markdown
**Not a real number (NaN)** (a warning). Some elements of a result have no real value, like the logarithm of
0; they are shown as NaN, and left out of plots.

%% math
lv\coloneq linspace\left(0,1,3\right)

%% expect
\ln\left(lv\right)=

%% markdown
**Plot messages.** `plot(…)` must be the whole cell; it needs $x$ and at least one $y$; every argument must be
a vector, all of the same length; the curves must have the same units; and only `xlabel`, `ylabel` and
`title` may follow them.

%% expect
plot\left(v\right)
plot\left(v,lv\right)

%% markdown
**Text is only allowed as a plot label.** Text between quote marks is only for plot labels.

%% expect
txt\coloneq\text{''abc''}

%% markdown
## Problems with modules and the unit table

These are shown in the **Modules** and **Units** dialogs (in **Settings**), not on the cells. See
[Files, modules, saving and sharing](?open=help/files.smnb) and [Units](?open=help/units.smnb).
