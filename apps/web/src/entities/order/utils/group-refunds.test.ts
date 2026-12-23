import { groupRefunds } from './group-refunds';

const refund = (id: string, ms: number) => ({
   id,
   orderId: 'order',
   positionId: id,
   quantity: null,
   amount: 100,
   createdAt: new Date(ms),
   updatedAt: new Date(ms),
});

it('groups refunds saved together, the oldest first', () => {
   const groups = groupRefunds([
      refund('later item', 60_000),
      refund('later delivery', 60_000),
      refund('a moment later', 60_001),
      refund('first', 0),
   ]);

   expect(groups.map((group) => group.map(({ id }) => id))).toEqual([
      ['first'],
      ['later item', 'later delivery'],
      ['a moment later'],
   ]);
});
