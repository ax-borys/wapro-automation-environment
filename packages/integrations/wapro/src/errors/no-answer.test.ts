import { describe, expect, it } from 'vitest';
import { describeNoAnswer } from './no-answer';

const coded = (code: string) => Object.assign(new Error('Oops'), { code });

describe('describeNoAnswer()', () => {
   it.each([
      ['a lost connection', coded('ESOCKET')],
      ['a request that took too long', coded('ETIMEOUT')],
      ['a transaction lost while it was saved', coded('ENOTBEGUN')],
      ["the pool's own timeout", Object.assign(new Error(), { name: 'TimeoutError' })],
      ["one inside Drizzle's error", new Error('Query', { cause: coded('ESOCKET') })],
      ["one inside the transaction's", { originalError: coded('ECONNCLOSED') }],
   ])('says that WAPRO is not answering for %s', (_, error) => {
      expect(describeNoAnswer(error)).toMatchObject({
         code: 'UPSTREAM_TIMEOUT',
         message: expect.stringContaining("isn't answering"),
      });
   });

   it.each([
      ['an ordinary error', new Error('Oops')],
      ["WAPRO's refusal", coded('EREQUEST')],
      ['nothing', undefined],
   ])('gives null for %s', (_, error) => {
      expect(describeNoAnswer(error)).toBeNull();
   });
});
