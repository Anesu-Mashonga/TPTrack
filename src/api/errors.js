export class ApiError extends Error {
  /**
   * @param {string} message human readable message, safe to show the user
   * @param {{ status?: number, code?: string, fieldErrors?: object, details?: any }} [opts]
   */
  constructor(message, { status = 400, code = 'BAD_REQUEST', fieldErrors, details } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.details = details;
  }
}

export const notFound = (what) => new ApiError(`${what} was not found`, { status: 404, code: 'NOT_FOUND' });
export const invalid = (fieldErrors, message = 'Please correct the highlighted fields') =>
  new ApiError(message, { status: 422, code: 'VALIDATION', fieldErrors });
export const conflict = (message, code = 'CONFLICT', details) => new ApiError(message, { status: 409, code, details });
