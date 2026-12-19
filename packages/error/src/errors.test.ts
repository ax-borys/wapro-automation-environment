import { describe, expect, it } from 'vitest';
import * as v from 'valibot';
import { AppError } from './app-error';
import { UpstreamError } from './upstream-error';
import { ValidationError } from './validation-error';
import { formatCause } from './base-error';
import { codeToStatus, ERROR_CODE_STATUS, statusToCode } from './utils';
import { ErrorCodes } from './error-code';

describe('codeToStatus', () => {
   it.each([
      ['VALIDATION', 400],
      ['UNAUTHORIZED', 401],
      ['FORBIDDEN', 403],
      ['NOT_FOUND', 404],
      ['CONFLICT', 409],
      ['INVALID_REFERENCE', 422],
      ['UNPROCESSABLE', 422],
      ['RATE_LIMITED', 429],
      ['INTERNAL', 500],
      ['UNAVAILABLE', 502],
      ['UPSTREAM_TIMEOUT', 504],
   ] as const)('%s → %i', (code, status) => {
      expect(codeToStatus(code)).toBe(status);
   });

   it('has a status for every error code', () => {
      expect(Object.keys(ERROR_CODE_STATUS).sort()).toEqual(
         [...ErrorCodes].sort(),
      );
   });
});

describe('statusToCode', () => {
   it.each([
      [400, 'VALIDATION'],
      [401, 'UNAUTHORIZED'],
      [403, 'FORBIDDEN'],
      [404, 'NOT_FOUND'],
      [409, 'CONFLICT'],
      [422, 'UNPROCESSABLE'],
      [429, 'RATE_LIMITED'],
      [500, 'INTERNAL'],
      [502, 'UNAVAILABLE'],
      [503, 'UNAVAILABLE'],
      [504, 'UPSTREAM_TIMEOUT'],
      [418, 'INTERNAL'],
   ] as const)('%i → %s', (status, code) => {
      expect(statusToCode(status)).toBe(code);
   });
});

describe('format() with causes', () => {
   it('formats a nested error of this package with its own code, message and details', () => {
      const inner = new UpstreamError(
         'VALIDATION',
         'allegro',
         'Invalid device code',
         undefined,
         {
            originalStatus: 400,
         },
      );
      const outer = new UpstreamError(
         'UNAVAILABLE',
         'allegro',
         'Failed to obtain auth tokens.',
         inner,
      );

      // Round-trips through JSON on purpose: the API sends errors as JSON.
      // oxlint-disable-next-line unicorn/prefer-structured-clone
      expect(JSON.parse(JSON.stringify(outer.format()))).toEqual({
         code: 'UNAVAILABLE',
         message: 'Failed to obtain auth tokens.',
         source: 'upstream',
         provider: 'allegro',
         cause: {
            code: 'VALIDATION',
            message: 'Invalid device code',
            source: 'upstream',
            provider: 'allegro',
            details: { originalStatus: 400 },
         },
      });
   });

   it('keeps the name and message of a plain error, which JSON.stringify would drop', () => {
      const error = new AppError(
         'INTERNAL',
         'Request failed',
         new TypeError('fetch failed'),
      );

      // Round-trips through JSON on purpose: the API sends errors as JSON.
      // oxlint-disable-next-line unicorn/prefer-structured-clone
      expect(JSON.parse(JSON.stringify(error.format())).cause).toEqual({
         name: 'TypeError',
         message: 'fetch failed',
      });
   });

   it("follows a plain error's own cause", () => {
      const network = new Error('connect ECONNREFUSED');
      const fetchError = new TypeError('fetch failed', { cause: network });

      expect(formatCause(fetchError)).toEqual({
         name: 'TypeError',
         message: 'fetch failed',
         cause: { name: 'Error', message: 'connect ECONNREFUSED' },
      });
   });

   it('formats a three-level chain', () => {
      const root = new TypeError('socket hang up');
      const middle = new UpstreamError(
         'UPSTREAM_TIMEOUT',
         'wapro',
         'Query failed',
         root,
      );
      const top = new AppError('INTERNAL', 'Could not create receipt', middle);

      expect(top.format().cause).toMatchObject({
         code: 'UPSTREAM_TIMEOUT',
         provider: 'wapro',
         cause: { name: 'TypeError', message: 'socket hang up' },
      });
   });

   it('formats the ValiError cause of a ValidationError', () => {
      const result = v.safeParse(v.string(), 1);
      if (result.success) {
         throw new Error('expected the parse to fail');
      }

      const error = new ValidationError(
         'Validation failed.',
         new v.ValiError(result.issues),
         { issues: result.issues },
      );

      expect(error.format().cause).toEqual({
         name: 'ValiError',
         message: result.issues[0].message,
      });
   });

   it('leaves cause undefined when there is none', () => {
      expect(new AppError('INTERNAL', 'x').format().cause).toBeUndefined();
      expect(formatCause('not an error')).toBeUndefined();
   });
});
