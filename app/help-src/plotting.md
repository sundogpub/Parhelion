%% markdown
# Plotting

A plot draws one or more curves: values against values, with their units on the axes.

%% section A first plot

%% markdown
## Values to plot: `linspace`

`linspace(a, b, n)` makes $n$ evenly spaced values from $a$ to $b$, both ends included. With only two
values, `linspace(a, b)`, it makes 50. The ends may have units.

%% math
t\coloneq linspace\left(0\cdot s,10\cdot s,21\right)

%% markdown
A function applied to $t$ works on every value, so $v(t)$ is a vector of speeds, one for each time:

%% math
a\coloneq0.8\cdot\frac{m}{s^2}
v\left(time\right)\coloneq2\cdot\frac{m}{s}+a\cdot time

%% markdown
## Drawing it: `plot`

`plot(x, y)` on its own in a cell draws $y$ against $x$ under the cell. Each axis is labelled with what you
typed for it and its unit.

%% math
plot\left(t,v\left(t\right)\right)

%% markdown
**Try this:** change `21` in the definition of $t$ to `3`, and see the line drawn from only three points.
Then change it back.

%% section Several curves and labels

%% markdown
## Several curves

Give more than one $y$: `plot(x, y1, y2, …)`. Every curve gets its own colour and dash, and a legend
appears. All the curves must have the same units.

%% math
x\coloneq linspace\left(0,2\cdot\pi,61\right)
plot\left(x,\sin\left(x\right),\cos\left(x\right)\right)

%% markdown
## Labels and a title

After the curves, `xlabel`, `ylabel` and `title` give your own text, typed between `"` and `"`. The quote
marks stay visible in the cell. A label you give is shown exactly as typed.

%% math
z\coloneq linspace\left(0\cdot minute,30\cdot minute,31\right)
temp\left(u\right)\coloneq300\cdot K-40\cdot K\cdot\exp\left(-0.1\cdot\frac{u}{minute}\right)
plot\left(\frac{z}{minute},temp\left(z\right),xlabel=\text{"Time (min)"},title=\text{"Warming up"}\right)

%% markdown
Dividing by a unit, as in `z/minute`, gives the axis plain numbers in that unit: here, minutes instead of
seconds.

**Try this:** plot $u\cdot\sin(u)$ against $x$. In the first empty cell below, define a function:
`w(u):u*sin(u)`. In the second, type `plot(x, w(x))`. (Typing `x*sin(x)` would not do: `*` between two
vectors is their dot product, a single number.)

%% try

%% try

%% section Things to know

%% markdown
- `plot(…)` must be the whole cell.
- Every argument must be a vector of the same length; a single number cannot be plotted.
- A value that is not a real number (such as the logarithm of 0) is skipped, and breaks the line there.
- While you edit a plot cell, the last chart stays; it is dimmed if the cell has an error.

%% math
k\coloneq linspace\left(1,3,3\right)
c\coloneq5

%% expect
plot\left(k\right)
plot\left(k,c\right)
plot\left(k,linspace\left(0,1,4\right)\right)
plot\left(k,k,colour=\text{"red"}\right)

%% markdown
To work with vectors in other ways, see [Vectors and matrices](?open=help/vectors.smnb).
