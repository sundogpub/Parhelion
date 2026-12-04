%% markdown
# Vectors and matrices

A **vector** is a column of values; a **matrix** is a table of them. Parhelion adds, scales and multiplies
them, and takes lengths, determinants, transposes and inverses.

%% section Entering vectors and matrices

%% markdown
## Entering a vector

Type the name and `:`, then press **Ctrl+M** (Control, on every computer). A column with two empty places
appears. Type the first value, press **↓**, type the second, then press **→** to leave the column.

- **Option+Enter** (Alt+Enter) adds a row; **Option+Tab** (Alt+Tab) adds a column, making a matrix.
- Right-click in a cell for its menu: **Insert Matrix** there has a grid to choose the size, and the menu
  adds and deletes rows and columns of the matrix you are in.

%% math
x\coloneq\begin{pmatrix}3\\ 4\end{pmatrix}\cdot m
x=

%% markdown
### Units

All elements of a vector have the same units. One unit may multiply the whole vector, as above, or each
element may carry its own, as long as they agree. A plain `0` fits any unit.

%% math
y\coloneq\begin{pmatrix}1\cdot m\\ 20\cdot cm\end{pmatrix}
y=

%% expect
\begin{pmatrix}1\cdot m\\ 2\cdot s\end{pmatrix}

%% markdown
### A matrix

%% math
M\coloneq\begin{pmatrix}2 & 0\\ 0 & 4\end{pmatrix}
M=

%% markdown
**Try this:** define a vector `w` with the values 1, 2 and 3 in the cell below: type `w:`, **Ctrl+M**, `1`, **↓**,
`2`, **Option+Enter**, `3`, **→**. Then show it with `w=` in a new cell.

%% try

%% section Elements

%% markdown
## Elements: `_`

An underscore picks out one element: $x_1$ is the first. For a matrix, give the row and the column:
type `M_` then `1,2`. The index can be a name defined above, or a sum such as `j+1`.

%% math
x\coloneq\begin{pmatrix}3\\ 4\end{pmatrix}\cdot m
M\coloneq\begin{pmatrix}1 & 2\\ 3 & 4\end{pmatrix}
x_1=
M_{1,2}=
j\coloneq1
x_{j+1}=

%% markdown
Define one element to change it; the vector keeps its other elements. (Changing a vector that cells
above already use gives a warning, as for any name defined again.)

%% math
p\coloneq\begin{pmatrix}1\\ 2\\ 3\end{pmatrix}
p_2\coloneq20
p=

%% markdown
### Counting from 0 or from 1

Elements are numbered from 1. To number them from 0 in this notebook, choose **Settings › Indices start
at 1**, which switches it to 0 (and back). The setting is saved with the notebook.

%% expect
x_3=

%% markdown
Above, $x$ has only two elements, so there is no $x_3$.

%% section Operations

%% markdown
| Type | Meaning |
|---|---|
| `x+y`, `x-y`, `-x` | element by element |
| `2*x`, `x/2`, `3*N*x` | scaling by a number or a quantity |
| `x*y` (two vectors) | the dot product |
| `A*B`, `A*x` | the matrix product |
| `x` **Ctrl+8** `y` | the cross product $\times$ of two 3-vectors |
| `\|x\|` | the length of a vector; the determinant of a square matrix |
| `det(M)` | the determinant |
| `x^T` | the transpose |
| `M^-1` | the inverse; `M^-1*b` solves $M\cdot x = b$ |

%% math
a\coloneq\begin{pmatrix}1\\ 0\\ 0\end{pmatrix}
b\coloneq\begin{pmatrix}0\\ 1\\ 0\end{pmatrix}
a+2\cdot b=
a\cdot b=
a\times b=
v\coloneq\begin{pmatrix}3\\ 4\end{pmatrix}\cdot m
\left|v\right|=
A\coloneq\begin{pmatrix}2 & 1\\ 1 & 3\end{pmatrix}
\det\left(A\right)=
A^{T}=
A^{-1}=
r\coloneq\begin{pmatrix}3\\ 5\end{pmatrix}
A^{-1}\cdot r=

%% markdown
Adding a plain number to a vector has no meaning:

%% expect
a+1=

%% markdown
## Functions of a vector

A built-in function or your own function applied to a vector works on each element, giving a vector.
`linspace(a, b, n)` makes $n$ evenly spaced values from $a$ to $b$; this is how plots are made
(see [Plotting](?open=help/plotting.smnb)).

%% math
sq\left(u\right)\coloneq u^2
ns\coloneq linspace\left(1,4,4\right)
ns=
sq\left(ns\right)=
\sqrt{ns}=

%% markdown
To square every element, use a function as above: `ns^2` of a vector is not supported.

### Not yet supported

A function whose formula uses a whole vector, element-by-element operators such as `ns^2`, taking part of
a vector, vectors in modules, and elements with different units.
