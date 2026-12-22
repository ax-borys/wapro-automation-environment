const toZloty = (grosze: number) => (grosze / 100).toFixed(2).replace('.', ',');

/** 123456 → "1 234,56 zł" */
export const formatGrosze = (grosze: number): string =>
   `${toZloty(grosze).replaceAll(/\B(?=(?:\d{3})+,)/g, ' ')} zł`;

/** 123456 → "1234,56", for an input. */
export const toAmountInput = (grosze: number): string => toZloty(grosze);

/** What someone typed, "1 234,5" → 123450. null = not an amount. */
export function parseAmount(value: string): number | null {
   const text = value.replaceAll(/\s/g, '').replace(',', '.');

   return /^\d+(?:\.\d{1,2})?$/.test(text)
      ? Math.round(Number(text) * 100)
      : null;
}
