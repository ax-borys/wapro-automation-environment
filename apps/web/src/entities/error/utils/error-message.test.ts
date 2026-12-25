import { ApiError } from '../api-error';
import { errorMessage } from './error-message';
import { toErrorModel } from './to-error-model';

const HINT = 'Write a duration like 30m, 12h or 3d.';
const details = { issues: [{ message: HINT }, { message: 'Another one.' }] };
const rejected = {
   code: 'VALIDATION',
   source: 'app',
   message: 'Validation failed.',
};

describe('errorMessage() and toErrorModel()', () => {
   it.each<[string, unknown, string]>([
      ['a rejected input', new ApiError({ ...rejected, details }), HINT],
      ['one without a problem', new ApiError(rejected), 'Validation failed.'],
      [
         'one with an empty list',
         new ApiError({ ...rejected, details: { issues: [] } }),
         'Validation failed.',
      ],
      [
         'an error from Allegro with a problem',
         new ApiError({
            code: 'VALIDATION',
            source: 'upstream',
            provider: 'allegro',
            message: 'Allegro refused the request.',
            details,
         }),
         'Allegro refused the request.',
      ],
      [
         'an app error of another code with a problem',
         new ApiError({
            code: 'CONFLICT',
            source: 'app',
            message: 'The order changed.',
            details,
         }),
         'The order changed.',
      ],
      ['a network error', new TypeError('Failed to fetch'), 'Failed to fetch'],
      ['an error without a text', new Error(''), 'Something went wrong.'],
      ['something else', undefined, 'Something went wrong.'],
   ])('say the same for %s', (_, error, expected) => {
      expect(errorMessage(error, 'Something went wrong.')).toBe(expected);
      expect(toErrorModel(error).message).toBe(expected);
   });

   it('keeps whose error it is', () => {
      const fromAllegro = {
         code: 'UNAVAILABLE',
         source: 'upstream',
         provider: 'allegro',
         message: 'Allegro is not answering.',
      };

      expect(toErrorModel(new ApiError(fromAllegro))).toEqual(fromAllegro);
      expect(toErrorModel(new TypeError('Failed to fetch'))).toMatchObject({
         code: 'INTERNAL',
         source: 'app',
      });
   });
});
