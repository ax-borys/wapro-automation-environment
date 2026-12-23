import { isRunningOut, isSoldOut } from './stock';

it('tells sold out from running out', () => {
   const soldOut = { stock: 0, daysLeft: 0 };
   const low = { stock: 9, daysLeft: 4 };

   expect([isSoldOut(soldOut), isRunningOut(soldOut)]).toEqual([true, false]);
   expect([isSoldOut(low), isRunningOut(low)]).toEqual([false, true]);
});

it('leaves offers with enough stock alone', () => {
   expect(isRunningOut({ stock: 9, daysLeft: 5 })).toBe(false);
   expect(isRunningOut({ stock: 9, daysLeft: null })).toBe(false);
});
