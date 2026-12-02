// The default unit table (D031): standard symbols for core units, each an ordinary definition from the
// core. Every notebook starts from this table and may change it; a notebook stores only its changes,
// so fixes here reach every notebook. Raise DEFAULT_UNITS_VERSION whenever the list changes.
// Not here: "min" (the min function), "Ω" (Greek letters are names, D016), µ (micro symbols use u, F037).
export const DEFAULT_UNITS_VERSION = 1;

// [symbol, right-hand side in the app's LaTeX]; the cell is symbol := right-hand side.
export const DEFAULT_UNITS: readonly (readonly [symbol: string, source: string])[] = [
  // SI base and named derived units, and units accepted for use with the SI
  ['m', 'meter'], ['kg', 'kilogram'], ['s', 'second'], ['A', 'ampere'], ['K', 'kelvin'], ['mol', 'mole'], ['cd', 'candela'],
  ['N', 'newton'], ['Pa', 'pascal'], ['J', 'joule'], ['W', 'watt'], ['C', 'coulomb'], ['V', 'volt'], ['F', 'farad'],
  ['H', 'henry'], ['T', 'tesla'], ['Wb', 'weber'], ['Hz', 'hertz'], ['S', 'siemens'], ['Bq', 'becquerel'], ['Gy', 'gray'],
  ['Sv', 'sievert'], ['lm', 'lumen'], ['lx', 'lux'], ['rad', 'radian'], ['sr', 'steradian'],
  ['g', 'gram'], ['L', 'liter'], ['h', 'hour'], ['d', 'day'], ['t', 'tonne'], ['eV', 'electronvolt'], ['ha', 'hectare'],
  ['au', 'astronomicalunit'], ['Da', 'dalton'],
  // Common prefixed symbols
  ['km', 'kilometer'], ['cm', 'centimeter'], ['mm', 'millimeter'], ['um', 'micrometer'], ['nm', 'nanometer'],
  ['mg', 'milligram'], ['ug', 'microgram'], ['ms', 'millisecond'], ['us', 'microsecond'], ['ns', 'nanosecond'],
  ['mA', 'milliampere'], ['uA', 'microampere'], ['kA', 'kiloampere'], ['mV', 'millivolt'], ['kV', 'kilovolt'], ['MV', 'megavolt'],
  ['kN', 'kilonewton'], ['MN', 'meganewton'], ['hPa', 'hectopascal'], ['kPa', 'kilopascal'], ['MPa', 'megapascal'], ['GPa', 'gigapascal'],
  ['kJ', 'kilojoule'], ['MJ', 'megajoule'], ['GJ', 'gigajoule'], ['mW', 'milliwatt'], ['kW', 'kilowatt'], ['MW', 'megawatt'], ['GW', 'gigawatt'],
  ['kHz', 'kilohertz'], ['MHz', 'megahertz'], ['GHz', 'gigahertz'], ['mL', 'milliliter'], ['uF', 'microfarad'], ['nF', 'nanofarad'],
  ['pF', 'picofarad'], ['mH', 'millihenry'], ['mT', 'millitesla'], ['keV', 'kiloelectronvolt'], ['MeV', 'megaelectronvolt'],
  ['GeV', 'gigaelectronvolt'],
  // Customary and other widely used units
  ['in', 'inch'], ['ft', 'foot'], ['yd', 'yard'], ['mi', 'mile'], ['nmi', 'nauticalmile'], ['oz', 'ounce'], ['lb', 'pound'],
  ['lbf', 'poundforce'], ['kgf', 'kilogramforce'], ['psi', '\\frac{poundforce}{inch^2}'], ['atm', 'atmosphere'],
  ['mbar', 'millibar'], ['Torr', 'torr'], ['cal', 'calorie'], ['kcal', 'kilocalorie'],
  ['BTU', 'britishthermalunit'], ['hp', 'horsepower'], ['kn', 'knot'], ['mph', '\\frac{mile}{hour}'],
  ['gal', 'gallon'], ['qt', 'quart'], ['pt', 'pint'], ['floz', 'fluidounce'], ['ac', 'acre'],
];
