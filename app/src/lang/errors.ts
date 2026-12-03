// Errors that make a cell invalid: it is not evaluated and defines nothing (CELL_LANGUAGE.md §7).

export type ErrorCode = 'implied-multiplication' | 'name-starts-with-digit' | 'builtin-redefinition'
  | 'multiple-equals' | 'define-combined' | 'subscript-undefined'
  | 'subscript-not-integer' | 'unparseable' | 'unsupported' | 'invalid-definition-target'
  | 'not-a-function' | 'function-arity' | 'recursive-function' | 'function-parameters'
  | 'function-redefined' | 'variable-not-function' | 'variable-used-by-function'
  | 'subscript-parameter' | 'subscript-call' | 'unit-not-definition' | 'unit-defined-twice'
  | 'index-negative';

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
  'function-arity': (d) => d as string, // the finished sentence, e.g. "f requires 1 argument"
  'recursive-function': (d) => `${d} cannot refer to itself (recursive functions are not supported)`,
  'function-parameters': (d) => `the parameters of ${d} must be different names, none of them a unit or a function`,
  'function-redefined': (d) => `${d} is already defined as a function above. Edit that definition instead.`, // D026
  'variable-not-function': (d) => `${d} is already defined as a variable above, so it cannot also be a function`, // D026
  'variable-used-by-function': (d) => d as string, // D027; the finished sentence
  'subscript-parameter': (d) => `subscript "${d}" uses a parameter of the function, which is not allowed`,
  'subscript-call': (d) => `subscript "${d}" calls a function, which is not supported`,
  'index-negative': (d) => `subscript "${d}" is negative`,
};

export class CellError extends Error {
  readonly code: ErrorCode;
  // detail fills the message template (a name, a construct); the message comes from ERROR_MESSAGES.
  constructor(code: ErrorCode, detail?: string) {
    super(ERROR_MESSAGES[code](detail));
    this.code = code;
  }
}
