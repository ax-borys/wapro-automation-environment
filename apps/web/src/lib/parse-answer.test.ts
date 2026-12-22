import { parseAnswer } from './parse-answer';

describe('parseAnswer()', () => {
   it('gives real dates, at any depth', () => {
      const text = JSON.stringify({
         data: [{ paidAt: '2026-12-01T10:00:00.000Z', until: null }],
         error: null,
      });

      expect(parseAnswer(text)?.data).toEqual([
         { paidAt: new Date('2026-12-01T10:00:00.000Z'), until: null },
      ]);
   });

   it('leaves other text that looks like a date alone', () => {
      const data = { title: '2026-12-01T10:00:00.000Z', createdAt: 'soon' };

      expect(parseAnswer(JSON.stringify({ data, error: null }))?.data).toEqual(
         data,
      );
   });

   it.each(['<html>Bad gateway</html>', '', '"text"'])(
      'refuses what isn’t an answer: %s',
      (text) => {
         expect(parseAnswer(text)).toBeNull();
      },
   );
});
