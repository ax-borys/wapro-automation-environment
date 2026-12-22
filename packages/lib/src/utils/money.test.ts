import { describe, expect, it } from 'vitest';
import { formatGrosze, parseAmount, toAmountInput } from './money';

describe('formatGrosze()', () => {
   it.each([
      [0, '0,00 zł'],
      [5, '0,05 zł'],
      [123_456, '1 234,56 zł'],
      [100_000_000, '1 000 000,00 zł'],
      [-123_456, '-1 234,56 zł'],
   ])('%i → %s', (grosze, text) => {
      expect(formatGrosze(grosze)).toBe(text);
   });
});

describe('parseAmount()', () => {
   it.each([
      ['12', 1200],
      ['12,5', 1250],
      ['1 234.56', 123_456],
      ['0,29', 29],
      ['', null],
      ['1,234', null],
      ['-5', null],
      ['5 zł', null],
   ])('"%s" → %s', (text, grosze) => {
      expect(parseAmount(text)).toBe(grosze);
   });

   it('reads back what an input shows', () => {
      expect(parseAmount(toAmountInput(123_456))).toBe(123_456);
   });
});
