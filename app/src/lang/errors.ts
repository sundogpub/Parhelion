// Errors that make a cell invalid: it is not evaluated and defines nothing (CELL_LANGUAGE.md §7).

export type ErrorCode = 'implied-multiplication' | 'name-starts-with-digit' | 'builtin-redefinition'
  | 'engine-reserved' | 'multiple-equals' | 'define-combined' | 'subscript-undefined'
  | 'subscript-not-integer' | 'unparseable' | 'function-syntax' | 'unsupported' | 'invalid-definition-target';

export const ERROR_MESSAGES: Record<ErrorCode, (detail?: string) => string> = {
  'implied-multiplication': () => 'implied multiplication is not allowed (use * between factors); names cannot start with a digit',
  'name-starts-with-digit': () => 'invalid variable name (names cannot start with a digit)',
  'builtin-redefinition': (d) => `cannot redefine built-in name "${d}"`,
  'engine-reserved': (d) => `"${d}" is a built-in function or word of the math engine and cannot be a variable name`,
  'multiple-equals': () => 'more than one "=": use the bold = (Ctrl+=) for comparisons',
  'define-combined': () => '":=" and "=" cannot be combined in one cell',
  'subscript-undefined': (d) => `subscript uses undefined variable ${d}`,
  'subscript-not-integer': (d) => `subscript "${d}" is not an integer`,
  'unparseable': () => 'cannot parse this expression',
  'function-syntax': (d) => `${d}(…) is function notation, and user-defined functions are not supported yet. For a product, use ${d}*(…)`,
  'unsupported': (d) => `${d} are not supported yet`,
  'invalid-definition-target': () => 'the left side of := must be a name',
};

export class CellError extends Error {
  readonly code: ErrorCode;
  // detail fills the message template (a name, a construct); the message comes from ERROR_MESSAGES.
  constructor(code: ErrorCode, detail?: string) {
    super(ERROR_MESSAGES[code](detail));
    this.code = code;
  }
}
