%% markdown
# Units

Quantities carry their units, and Parhelion checks them for you. This page covers how to give units, how
results are shown, choosing the units of a result, the unit table, and what to look out for.

%% section Giving a quantity its units

%% markdown
## A unit is a factor

Multiply a number by its units, with `*` as for any product. Units combine like any other factors:
`9.81*m/s^2` is 9.81 metres per second squared.

%% math
L\coloneq2.5\cdot m
mass\coloneq3\cdot kg
g.0\coloneq9.81\cdot\frac{m}{s^2}
weight\coloneq mass\cdot g.0
weight=

%% markdown
### Full names and symbols

Every unit has a **full name** that is always available and can never be redefined: `meter`, `kilogram`,
`second`, `newton`, `kilopascal`, `microsecond`, and every SI unit with every SI prefix. Units accepted
alongside the SI are there too (`minute`, `hour`, `liter`, `tonne`, `degree`, `electronvolt`), and common
customary units (`inch`, `foot`, `mile`, `pound`, `poundforce`, `atmosphere`, `knot`, `gallon`).

Most units also have a short **symbol**: `m`, `kg`, `s`, `N`, `Pa`, `kPa`, `J`, `W`, `km`, `cm`, `mm`,
`in`, `ft`, `lb`, `psi`, `atm` and about a hundred more. Micro is written `u`: `um`, `us`.

%% math
\frac{1\cdot mile}{1\cdot km}=
3\cdot kilometer+250\cdot meter=

%% markdown
A full name cannot be used as a name of your own:

%% expect
meter\coloneq3

%% markdown
**Try this:** define the area of a 3 m by 4 m floor in the cell below and show it: `A:3*m*4*m`, then a new
cell with `A=`.

%% try

%% section How results are shown

%% markdown
## Results are in SI units

Every value is stored in SI units, and `=` shows it in SI. When the result's dimension matches one of the
named units N, J, W, Pa, C, V, Ω, F, Wb, T or H, that unit is used; otherwise the result is given in base
units:

%% math
F\coloneq2\cdot kg\cdot3\cdot\frac{m}{s^2}
F=
F\cdot5\cdot m=
\frac{1.2\cdot kg}{1\cdot m^3}=

%% markdown
## Showing a result in other units

Type the units you want after the `=`:

%% math
speed\coloneq100\cdot\frac{km}{hour}
speed=
speed=\frac{mile}{hour}
1\cdot atm=kPa

%% markdown
If the units you ask for do not fit, what is left over is shown after them:

%% math
speed=km

%% markdown
**Try this:** show $speed$ in knots: type `speed=knot` below.

%% try

%% markdown
## Angles and temperatures

Angles are plain numbers: `degree` is $\pi/180$, so `sin(30*degree)` is the sine of 30°.
Temperatures are in **kelvin** only; Celsius and Fahrenheit are not supported.

%% math
\sin\left(30\cdot degree\right)=
\frac{\pi}{2}=degree

%% section When units do not fit

%% markdown
## Adding things that do not match

Adding quantities with different dimensions has no answer. The cell says so:

%% expect
1\cdot m+1\cdot s=

%% markdown
A function such as `exp` or `ln` needs a plain number, and so does an exponent:

%% math
t.c\coloneq2\cdot s

%% expect
\exp\left(t.c\right)=

%% math
\exp\left(\frac{t.c}{1\cdot s}\right)=

%% section The unit table

%% markdown
The symbols come from the notebook's **unit table**: open it with **Settings › Units…**. There you can
change a symbol, remove one, or add your own (such as `psi:poundforce/inch^2`), with notes beside them.
The changes belong to this notebook and are saved with it; the full names never change.

### Using a symbol as a name of your own

You may define a symbol as a name of your own, say `m` for a mass. From that cell down, in that section
only, `m` is your value, not metres. If `m` was used as a unit above it in the section, you get a warning,
because that is easy to do by mistake:

%% math
width\coloneq2\cdot m

%% expect
m\coloneq5\cdot kg

%% math
m=
width=

%% markdown
### Your own units

You can define a unit of your own like any quantity. It works, but is drawn as a name rather than upright:

%% math
furlong\coloneq660\cdot ft
\frac{1\cdot mile}{furlong}=

%% markdown
To share units or constants between notebooks, see modules in
[Files, modules, saving and sharing](?open=help/files.smnb).
