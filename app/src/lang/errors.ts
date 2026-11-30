export type ErrorCode = 'unparseable';

// An error that makes a cell invalid: it is not evaluated and defines nothing.
export class CellError extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, message?: string) {
    super(message ?? code);
    this.code = code;
  }
}
