import { describe, expect, it } from 'vitest';
import { describeWaproError } from './describe-wapro-error';

const refused = (...messages: Array<string | null>) => ({
   precedingErrors: messages.map((message) => ({
      originalError: { info: { message } },
   })),
});

describe('describeWaproError()', () => {
   it.each([
      ['as it is', refused('No stock')],
      ["inside the transaction's error", { originalError: refused('No stock') }],
      ["inside Drizzle's error", { cause: refused('No stock') }],
      ['inside both', { cause: { originalError: refused('No stock') } }],
   ])('finds the message %s', (_, error) => {
      expect(describeWaproError(error)).toBe('No stock');
   });

   it('joins several messages', () => {
      expect(describeWaproError(refused('First', null))).toBe(
         'First <--- No message',
      );
   });

   it("puts WAPRO's lines together", () => {
      expect(describeWaproError(refused('No stock!|(Sold?)'))).toBe(
         'No stock! (Sold?)',
      );
   });

   it.each([
      ['an ordinary error', new Error('Oops')],
      ['one without messages', refused()],
      ['nothing', undefined],
   ])('gives null for %s', (_, error) => {
      expect(describeWaproError(error)).toBeNull();
   });
});
