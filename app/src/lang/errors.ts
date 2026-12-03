// Errors that make a cell invalid: it is not evaluated and defines nothing (CELL_LANGUAGE.md §7).

export type ErrorCode = 'implied-multiplication' | 'name-starts-with-digit' | 'builtin-redefinition'
  | 'multiple-equals' | 'define-combined' | 'subscript-undefined'
  | 'subscript-not-integer' | 'unparseable' | 'unsupported' | 'invalid-definition-target'
  | 'not-a-function' | 'function-arity' | 'recursive-function' | 'function-parameters'
  | 'function-redefined' | 'variable-not-function' | 'variable-used-by-function'
  | 'subscript-parameter' | 'subscript-call' | 'unit-not-definition' | 'unit-defined-twice'
  | 'index-negative' | 'array-units' | 'array-shape' | 'array-scalar-add' | 'array-singular' | 'array-unsupported'
  | 'array-function' | 'not-an-array' | 'index-count' | 'index-range' | 'element-units' | 'dimensioned-argument' | 'argument-units' | 'text-not-label' | 'linspace-units' | 'linspace-count' | 'elementwise-shape' | 'elementwise-units' | 'not-real-any' | 'plot-whole-cell' | 'plot-arguments' | 'plot-keyword' | 'plot-curve';

export const ERROR_MESSAGES: Record<ErrorCode, (detail?: string) => string> = {
  'implied-multiplication': () => 'implied multiplication is not allowed (use * between factors); names cannot start with a digit',
  'name-starts-with-digit': () => 'invalid variable name (names cannot start with a digit)',
  'builtin-redefinition': (d) => `cannot redefine built-in name "${d}"`,
  'multiple-equals': () => 'more than one "=": use the bold = (Ctrl+=) for comparisons',
  'define-combined': () => '":=" and "=" cannot be combined in one cell',
  'subscript-undefined': (d) => `subscript uses undefined variable ${d}`,
  'subscript-not-integer': (d) => `subscript "${d}" is not an integer`,
  'unparseable': () => 'cannot parse this expression',
  'unsupported': (d) => `${d} are not supported yet`,
  'invalid-definition-target': () => 'the left side of := must be a name',
  'unit-not-definition': () => 'each entry in the unit table must define a unit, like psi:poundforce/inch^2', // D031
  'unit-defined-twice': (d) => `${d} is already defined in the unit table`,
  'not-a-function': (d) => `${d} is not a function. For a product, use ${d}*(…)`,
  'dimensioned-argument': (d) => d as string, // the finished sentence, e.g. "the argument of exp must be dimensionless; here it is in kg"
  'argument-units': (d) => d as string, // e.g. "the arguments of max must have the same units; here they are in m and s"
  'text-not-label': () => 'text is only allowed as a plot label', // D039
  'linspace-units': (d) => d as string, // D039: finished sentences
  'linspace-count': (d) => d as string,
  'elementwise-shape': (d) => d as string,
  'elementwise-units': (d) => d as string,
  'not-real-any': (d) => d as string,
  'plot-whole-cell': () => 'plot(…) must be the whole cell', // D039
  'plot-arguments': (d) => d as string,
  'plot-keyword': (d) => d as string,
  'plot-curve': (d) => d as string,
  'function-arity': (d) => d as string, // the finished sentence, e.g. "f requires 1 argument"
  'recursive-function': (d) => `${d} cannot refer to itself (recursive functions are not supported)`,
  'function-parameters': (d) => `the parameters of ${d} must be different names, none of them a unit or a function`,
  'function-redefined': (d) => `${d} is already defined as a function above. Edit that definition instead.`, // D026
  'variable-not-function': (d) => `${d} is already defined as a variable above, so it cannot also be a function`, // D026
  'variable-used-by-function': (d) => d as string, // D027; the finished sentence
  'subscript-parameter': (d) => `subscript "${d}" uses a parameter of the function, which is not allowed`,
  'subscript-call': (d) => `subscript "${d}" calls a function, which is not supported`,
  'index-negative': (d) => `subscript "${d}" is negative`,
  // Vectors and matrices (D038); several details are the finished sentence.
  'array-units': (d) => d as string,
  'array-shape': (d) => d as string,
  'array-scalar-add': () => 'cannot add a number to a vector or matrix',
  'array-singular': (d) => `${d} is singular (its determinant is 0) and has no inverse`,
  'array-unsupported': () => 'this operation is not supported for vectors and matrices yet',
  'array-function': () => "a function's definition cannot use a whole vector or matrix yet; a function can be called with one", // D039
  'not-an-array': (d) => d as string,
  'index-count': (d) => d as string,
  'index-range': (d) => d as string,
  'element-units': (d) => d as string,
};

export class CellError extends Error {
  readonly code: ErrorCode;
  // detail fills the message template (a name, a construct); the message comes from ERROR_MESSAGES.
  constructor(code: ErrorCode, detail?: string) {
    super(ERROR_MESSAGES[code](detail));
    this.code = code;
  }
}
