%% markdown
# Math entry

How to write math in a math cell: definitions, results, comparisons, names, Greek letters, numbers and
comments, and the keys that type them. Every example on this page is a live cell: change it and see what
happens. **Restore original** at the top brings the page back as it was.

Keys are given for a Mac first; on Windows and Linux, **Option** is **Alt** and **Cmd** is **Ctrl**.

%% section Definitions and results

%% markdown
## Defining a quantity: `:`

Type a name, a colon and a value. The colon is shown as `:=`, read "is defined as". Typing `:=` also works.

%% math
x\coloneq3
y\coloneq2\cdot x+1

%% markdown
## Showing a result: `=`

A plain `=` at the end of a cell **shows** the value of what is before it. It never means "solve" and never
defines anything.

%% math
y=
x^2+y^2=

%% markdown
A cell may have only one plain `=`, and cannot both define and show:

%% expect
w\coloneq3=

%% markdown
**Try this:** show the value of $\frac{x}{y}$ in the cell below. Type `x/y`, press **→** to leave the
fraction, then type `=`.

%% try

%% markdown
`/` puts only the last factor on top: `a*b/c` gives $a\cdot\frac{b}{c}$. To put more on top, press
**Space** before `/`. Each press highlights a larger group to the left of the cursor: the last factor,
then the product, then the whole sum. `/` takes what is highlighted, so `a*b`, **Space**, **Space**,
`/c` gives $\frac{a\cdot b}{c}$. `^` works the same way, adding parentheses where they are needed.
Other keys never replace the highlighted group: they go after it. **Esc** just drops the highlight.

**Try this:** type `x:=a*b/c` so that $a\cdot b$ is on top: `x:a*b`, **Space**, **Space**, `/c`.

%% try

%% markdown
## Expressions

A cell that is neither a definition nor a result, such as $x+y$, is checked but shows nothing. It is
useful as a note to yourself, or as a step you will finish later.

%% math
x+y

%% markdown
## Comparing: the bold `=`

To ask whether two things are equal, use the **bold** equals sign, typed with **Ctrl+=** (Control, on every
computer). The cell shows *true* or *false*.

%% math
x^2\mathrel{\bm{=}}9
x\mathrel{\bm{=}}4

%% markdown
**Try this:** below, type `y`, then **Ctrl+=**, then `7`.

%% try

%% section Order of cells

%% markdown
## Cells are worked out from top to bottom

A cell can use only names defined **above** it. Using a name before its definition is reported on that
cell, and the cell has no value:

%% expect
speed\coloneq\frac{distance}{2\cdot s}

%% math
distance\coloneq10\cdot m

%% markdown
A name may be **defined again** further down. Cells below the new definition use the new value; cells
above keep the old one. Parhelion warns you when the name was already used above, because that is often
a mistake:

%% math
k\coloneq1
twice\coloneq2\cdot k

%% expect
k\coloneq5

%% math
twice=
2\cdot k=

%% section Names

%% markdown
A name starts with a letter and goes on with letters and digits: `x`, `v0`, `rho`, `total2`. A run of letters
and digits is always **one name**: `ab` is the name *ab*, not *a* times *b*. Capitals matter: `PSI` and `psi` are
different names.

### Multiplication is always typed

There is no hidden multiplication. Type `*` between every two factors, even `2*a`. Writing them side by side
is an error, which saves you from reading `ab` one way and Parhelion another:

%% math
a\coloneq4

%% expect
2a
2\left(a+1\right)

%% math
2\cdot a=
2\cdot\left(a+1\right)=

%% markdown
### Subscripts that are part of a name: `.`

A **dot** after a name starts a label that becomes part of the name: type `m.air` for $m_{\mathrm{air}}$.
The label can have letters and digits. $m_{\mathrm{air}}$ and $m$ are different names.

%% math
m.air\coloneq1.2
m.water\coloneq1000
\frac{m.water}{m.air}=

%% markdown
The underscore, `_`, is different: it picks out an element of a vector or matrix (see
[Vectors and matrices](?open=help/vectors.smnb)).

**Try this:** define $v_0$ by typing `v.0:3` in the cell below.

%% try

%% section Greek letters and constants

%% markdown
## Greek letters

Hold **Option** (Alt) and press a letter. The letters follow the sound of the Greek name:

| Option+ | gives | Option+ | gives | Option+ | gives |
|---|---|---|---|---|---|
| a | $\alpha$ | k | $\kappa$ | s | $\sigma$ |
| b | $\beta$ | l | $\lambda$ | t | $\tau$ |
| c | $\chi$ | m | $\mu$ | u | $\upsilon$ |
| d | $\delta$ | n | $\nu$ | w | $\omega$ |
| e | $\epsilon$ | p | $\pi$ | x | $\xi$ |
| f | $\phi$ | q | $\theta$ | y | $\psi$ |
| g | $\gamma$ | r | $\rho$ | z | $\zeta$ |
| h | $\eta$ | i | $\iota$ | | |

Add **Shift** for a capital: $\Delta$ (D), $\Phi$ (F), $\Gamma$ (G), $\Lambda$ (L), $\Pi$ (P), $\Theta$ (Q),
$\Sigma$ (S), $\Upsilon$ (U), $\Omega$ (W), $\Xi$ (X), $\Psi$ (Y).

You can also type a backslash and the name: `\rho` gives $\rho$. The command ends at the first key that is
not a letter, or at a space. Spelled without the backslash, `rho` is an ordinary name, different from $\rho$.

%% math
\rho\coloneq1000
\omega\coloneq2
\rho\cdot\omega=

%% markdown
### Changes: Δ and δ

$\Delta$ or $\delta$ directly followed by a name makes **one** name: $\Delta t$ is not $\Delta$ times $t$.

%% math
\Delta t\coloneq0.5
\frac{1}{\Delta t}=

%% markdown
## Constants

- $\pi$ is **Option+P**.
- Euler's number $\mathrm{e}$ is **Shift+Option+E**, and the imaginary unit $\mathrm{i}$ is
  **Shift+Option+I**. Both are drawn upright. A plain `e` or `i` is an ordinary name you may define.

%% math
2\cdot\pi=
\exponentialE^2=
e\coloneq0.25
e=

%% markdown
**Try this:** type `2*`, then **Option+P**, then `=` below.

%% try

%% section Numbers, powers and functions

%% markdown
## Numbers

Write decimals with a point: `0.01`. Powers of ten are typed as a product: `6.674*10^-11`.
Typing `^` starts a power; press **→** to leave it.

%% math
G\coloneq6.674\cdot10^{-11}
G=

%% markdown
Results are shown with **4 significant figures**: in plain notation if that fits within four decimal
places, and in scientific notation otherwise. Trailing zeros are left out. Only the display is rounded;
the stored value keeps every digit.

%% math
\frac{1}{3}=
\frac{1}{81}=
101325=
\frac{7}{1}=

%% markdown
## Built-in functions

`sin`, `cos`, `tan`, `sec`, `csc`, `cot`, `arcsin`, `arccos`, `arctan`, `sinh`, `cosh`, `tanh`, `exp`,
`ln`, `log`, `min`, `max` and `det`; type `sqrt` for a square root. `log` is the base-10 logarithm and is
shown as $\log_{10}$, so that it is never taken for `ln`. Angles are plain numbers, in radians.

%% math
\sin\left(\frac{\pi}{6}\right)=
\ln\left(\exponentialE^3\right)=
\log\left(1000\right)=
\sqrt{2}=
\max\left(3,7,5\right)=

%% markdown
To define your own functions, see [Functions](?open=help/functions.smnb).

%% section Comments

%% markdown
## Comments: `#`

Typing `#` starts a **comment** that runs to the end of the cell, as plain text with spaces. It is shown
beside the cell and is never worked out.

%% math
h\coloneq2.5\#\text{ height of the shelf}
2\cdot h=\#\text{ two shelves}

%% markdown
**Try this:** click at the end of the first cell above and type `#`: the cursor moves into the comment it
already has.

## Where next

- [Units](?open=help/units.smnb)
- [Keyboard shortcuts](?open=help/keys.smnb): every key on one page
- [Messages](?open=help/messages.smnb): what each error and warning means
