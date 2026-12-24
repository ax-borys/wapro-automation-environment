import { median } from './median';

it.each([
   [[], null],
   [[7], 7],
   // As text, 10 would come before 9.
   [[600, 9, 10], 10],
   [[600, 30, 10, 20], 25],
])('median(%j) is %s', (values, expected) => {
   expect(median(values)).toBe(expected);
});

it('leaves the values in their order', () => {
   const values = [3, 1, 2];

   median(values);
   expect(values).toEqual([3, 1, 2]);
});
