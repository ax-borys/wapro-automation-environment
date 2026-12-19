/**
 * A failed API response as a real Error. The response's error model fields
 * (code, message, source, provider, details) are copied onto it, so parsing it
 * with errorModelSchema works as it does for the plain object.
 */
export class ApiError extends Error {
   constructor(body: unknown) {
      const fields = typeof body === 'object' && body !== null ? body : {};
      const message =
         'message' in fields && typeof fields.message === 'string'
            ? fields.message
            : 'Request failed.';

      super(message);
      Object.assign(this, fields);
      this.name = 'ApiError';
   }
}
