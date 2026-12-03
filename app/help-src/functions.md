%% markdown
# Functions

Define a function once and use it as often as you like: with numbers, with quantities and units, and with
whole vectors of values.

%% section Defining and calling

%% markdown
## Defining a function

Type the function's name, its **parameters** in parentheses, a colon, and the formula:

%% math
f\left(x\right)\coloneq x^2+1
f\left(3\right)=
f\left(0.5\right)+f\left(2\right)=

%% markdown
A name followed directly by `(` is always a function, because Parhelion never multiplies by putting things
side by side. A function may have several parameters, separated by commas:

%% math
KE\left(m,v\right)\coloneq\frac{m\cdot v^2}{2}
KE\left(2\cdot kg,3\cdot\frac{m}{s}\right)=

%% markdown
Units pass straight through: the result above is in joules.

**Try this:** define the area of a circle, `area(r):`, then **Option+P** for $\pi$, then `*r^2`; and below it
show `area(2*m)=`.

%% try

%% try

%% markdown
## Parameters belong to the function

A parameter does not need to be defined anywhere else, and it hides any other name with the same spelling
inside the function:

%% math
x\coloneq100
h\left(x\right)\coloneq x+1
h\left(2\right)=

%% markdown
## Other names in the formula

A function may use names defined **above** it. Here $g.0$ is used by $fall$:

%% math
g.0\coloneq9.81\cdot\frac{m}{s^2}
fall\left(t\right)\coloneq\frac{g.0\cdot t^2}{2}
fall\left(2\cdot s\right)=

%% markdown
Such a name **cannot be defined again** below the function: the function would then mean one thing above
and another below. Pass the value as a parameter instead, or change the definition above:

%% expect
g.0\coloneq1.62\cdot\frac{m}{s^2}

%% section Rules and mistakes

%% markdown
## A function is defined once

To change a function, edit its definition. A second definition further down is an error, and so is a name
used both as a function and as a plain value:

%% math
p\left(x\right)\coloneq2\cdot x

%% expect
p\left(x\right)\coloneq3\cdot x
p\coloneq5

%% markdown
## Every parameter should be used

A function that never uses one of its parameters still works, but gets a warning, because it is usually a
typing slip. Here `mg` was meant to be `m*g`; `mg` is a single name (milligrams!):

%% math
gg\coloneq9.81\cdot\frac{m}{s^2}

%% expect
weight\left(m\right)\coloneq mg

%% math
weight2\left(m\right)\coloneq m\cdot gg

%% markdown
## Calling with the wrong number of values

%% math
q\left(a,b\right)\coloneq a+b

%% expect
q\left(1\right)=

%% markdown
## A function cannot call itself

Recursive functions are not supported:

%% expect
r\left(n\right)\coloneq n\cdot r\left(n-1\right)

%% section Built-in functions

%% markdown
`sin`, `cos`, `tan`, `sec`, `csc`, `cot`, `arcsin`, `arccos`, `arctan`, `sinh`, `cosh`, `tanh`, `exp`, `ln`,
`log` (base 10), `sqrt` (typed as a word), `min`, `max` and `det`. They are drawn upright. `min` and `max`
take quantities of one kind:

%% math
\max\left(2\cdot m,30\cdot cm\right)=
\cos\left(\pi\right)=
\exp\left(1\right)=

%% markdown
Functions of an angle, `exp`, `ln` and `log` need a plain number, with no units.

## Functions of many values at once

A function applied to a vector works on every element. See [Vectors and matrices](?open=help/vectors.smnb)
and [Plotting](?open=help/plotting.smnb).

%% math
sq\left(u\right)\coloneq u^2+1
ts\coloneq linspace\left(0,1,5\right)
sq\left(ts\right)=
