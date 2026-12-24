import {
   buyingRange,
   countDeliveries,
   recordingByDay,
   salesByDay,
   salesByWeekday,
} from './sales';

const sale = (placedAt: string) => ({
   status: 'PENDING' as const,
   placedAt: new Date(placedAt),
   total: 100,
});

const range = {
   from: new Date('2026-12-21T23:00:00Z'),
   to: new Date('2026-12-23T13:20:00Z'),
};

const refund = (orderId: string, createdAt: string) => ({
   orderId,
   amount: 100,
   createdAt: new Date(createdAt),
});

it('counts an order once a day, however often it was refunded', () => {
   const days = salesByDay(
      {
         sales: [],
         sentAt: [],
         refunds: [
            refund('a', '2026-12-22T09:00:00Z'),
            refund('a', '2026-12-22T10:00:00Z'),
            refund('b', '2026-12-22T10:00:00Z'),
            refund('a', '2026-12-22T23:00:00Z'),
         ],
      },
      range,
   );

   expect(days.map(({ day, refunded }) => [day, refunded])).toEqual([
      ['2026-12-22', 2],
      ['2026-12-23', 1],
   ]);
});

const recording = (seconds: number) => ({
   placedAt: new Date('2026-12-22T10:00:00Z'),
   recordedAt: new Date(Date.UTC(2026, 11, 22, 10, 0, seconds)),
});

it('rounds the median, not the times it comes from', () => {
   // 100 s in the middle: 1.67 minutes. Rounded first: 1 and 2, so 1.5.
   expect(recordingByDay([recording(80), recording(120)], range)).toEqual([
      { day: '2026-12-22', orders: 2, minutes: 2 },
      { day: '2026-12-23', orders: 0, minutes: null },
   ]);
});

it('starts the week on Monday, by the Polish day', () => {
   const week = salesByWeekday([
      sale('2026-12-20T22:59:00Z'), // Sunday, 23:59
      sale('2026-12-20T23:00:00Z'), // Monday, 0:00
   ]);

   expect(week[6][23]).toBe(1);
   expect(week[0][0]).toBe(1);
   expect(week.flat().reduce((sum, orders) => sum + orders)).toBe(2);
});

it('counts buying hours in whole days, also when clocks change', () => {
   const { from, to } = buyingRange(new Date('2026-11-01T12:00:00Z'));

   expect(from.toISOString()).toBe('2026-10-03T22:00:00.000Z');
   expect(to.toISOString()).toBe('2026-10-31T23:00:00.000Z');
});

it('sorts delivery methods by use, then by name', () => {
   expect(countDeliveries(['DPD', 'InPost', 'DHL', 'InPost'])).toEqual([
      { name: 'InPost', orders: 2 },
      { name: 'DHL', orders: 1 },
      { name: 'DPD', orders: 1 },
   ]);
});
