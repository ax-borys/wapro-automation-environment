import { lowStockOf, soldOffers, stockOf } from './offers';

const range = { from: new Date(1000), to: new Date(2000) };

const item = (
   offerId: string,
   units: number,
   unitPrice: number,
   placedAt = 1000,
) => ({ offerId, units, unitPrice, placedAt: new Date(placedAt) });

describe('soldOffers()', () => {
   it('adds up an offer sold at different prices', () => {
      expect(soldOffers([item('a', 2, 100), item('a', 1, 90)], range)).toEqual([
         { id: 'a', units: 3, revenue: 290 },
      ]);
   });

   it('leaves out other times, and offers with every item removed', () => {
      expect(
         soldOffers(
            [item('a', 1, 100, 999), item('b', 1, 100, 2000), item('c', 0, 100)],
            range,
         ),
      ).toEqual([]);
   });

   it('sorts by units, then revenue, then id', () => {
      const items = [
         item('d', 1, 100),
         item('c', 1, 100),
         item('b', 1, 200),
         item('a', 2, 10),
      ];

      expect(soldOffers(items, range).map(({ id }) => id)).toEqual([
         'a',
         'b',
         'c',
         'd',
      ]);
   });
});

it('takes the stock of the scarcest product', () => {
   const offer = {
      id: 'a',
      title: 'Set',
      imgSrc: null,
      items: [
         { quantity: 1, product: { id: 'mug', stock: 10 } },
         { quantity: 2, product: { id: 'spoon', stock: 9 } },
      ],
   };

   expect(stockOf(offer, new Map([['spoon', 2]]), 30)).toEqual({
      id: 'a',
      title: 'Set',
      imgSrc: null,
      stock: 3,
      daysLeft: 3,
   });
});

const withStock = (id: string, stock: number | null, daysLeft: number | null) => ({
   id,
   title: id,
   imgSrc: null,
   stock,
   daysLeft,
});

it('lists sold out offers before ones that last less than a day', () => {
   expect(
      lowStockOf([
         withStock('four-days', 40, 4),
         withStock('hours', 3, 0),
         withStock('unknown', null, null),
         withStock('sold-out', 0, 0),
         withStock('enough', 50, 5),
      ]).map(({ id }) => id),
   ).toEqual(['sold-out', 'hours', 'four-days']);
});
