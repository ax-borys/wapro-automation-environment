import type { ParcelFacts } from './parcels';
import { refundedItemsOf, removalOf, restorableQuantity } from './removals';

const DAY = new Date('2026-12-01T00:00:00Z');

type Facts = Parameters<typeof removalOf>[0];
type Mugs = Parameters<typeof removalOf>[1];

/** Three mugs the channel still has. */
const mugs = (overrides: Partial<Mugs> = {}): Mugs => ({
   id: 'mug',
   kind: 'PRODUCT',
   quantity: 3,
   sourceQuantity: 3,
   removedQuantity: 0,
   restoredQuantity: 0,
   chargedQuantity: null,
   returnedQuantity: 0,
   ...overrides,
});

/** A parcel with mugs. null = the channel gives no count. */
const parcel = (
   count: number | null,
   marked = false,
): ParcelFacts['shipments'][number] => ({
   id: 'parcel',
   items: [{ positionId: 'mug', channelQuantity: null, staffQuantity: count }],
   trackingNumbers: [{ markedAt: marked ? DAY : null }],
});

type Rest = {
   parcels?: ParcelFacts['shipments'];
   refunded?: number;
   deliveredAt?: Date | null;
   status?: Facts['status'];
};

const factsOf = (
   position: Mugs,
   { parcels = [], refunded = 0, deliveredAt = null, status }: Rest = {},
): Facts => ({
   status: status ?? (position.chargedQuantity === null ? 'PENDING' : 'RECORDED'),
   fulfillment: { deliveredAt },
   positions: [position],
   shipments: parcels,
   refunds: refunded
      ? [{ positionId: 'mug', quantity: refunded, amount: 100 }]
      : [],
});

/** How many are removed, and how many staff keep. */
const removal = (overrides: Partial<Mugs>, rest?: Rest) => {
   const position = mugs(overrides);
   const { removedQuantity, restoredQuantity } = removalOf(
      factsOf(position, rest),
      position,
   );

   return [removedQuantity, restoredQuantity];
};

describe('removalOf()', () => {
   const two = { sourceQuantity: 1 };

   it.each<[string, Array<number>, Array<number>]>([
      ['what the channel cancelled, when nothing holds it', removal(two), [2, 0]],
      ['not what staff keep', removal({ ...two, restoredQuantity: 1 }), [1, 1]],
      ['nothing a parcel holds', removal(two, { parcels: [parcel(null)] }), [0, 0]],
      ['only what the parcel does not hold', removal(two, { parcels: [parcel(2)] }), [1, 0]],
      ['it once the parcel is marked', removal(two, { parcels: [parcel(null, true)] }), [2, 0]],
      ['nothing the buyer was given', removal(two, { deliveredAt: DAY }), [0, 0]],
      ['nothing that came back', removal({ ...two, returnedQuantity: 3 }), [0, 0]],
      [
         'what left before the parcel was sent',
         removal({ ...two, removedQuantity: 2 }, { parcels: [parcel(null)] }),
         [2, 0],
      ],
      [
         'nothing once a parcel is valid again',
         removal({ sourceQuantity: 0, removedQuantity: 3 }, { parcels: [parcel(null)] }),
         [0, 0],
      ],
      [
         'nothing once the channel has it again, and staff keep nothing then',
         removal({ removedQuantity: 1, restoredQuantity: 1 }),
         [0, 0],
      ],
      ['nothing when the channel does not say', removal({ sourceQuantity: null }), [0, 0]],
   ])('removes before recording: %s', (_, actual, expected) => {
      expect(actual).toEqual(expected);
   });

   const recorded = { chargedQuantity: 3 };

   it.each<[string, Array<number>, Array<number>]>([
      ['nothing because the channel cancelled it', removal({ ...recorded, sourceQuantity: 0 }), [0, 0]],
      ['what was refunded', removal(recorded, { refunded: 1 }), [1, 0]],
      ['not what staff keep', removal({ ...recorded, restoredQuantity: 1 }, { refunded: 1 }), [0, 1]],
      ['nothing a parcel holds', removal(recorded, { refunded: 1, parcels: [parcel(null)] }), [0, 0]],
      [
         'what was refunded, once its parcel is marked',
         removal(recorded, { refunded: 3, parcels: [parcel(null, true)] }),
         [3, 0],
      ],
      ['nothing that came back', removal({ ...recorded, returnedQuantity: 1 }, { refunded: 1 }), [0, 0]],
      [
         'what left before recording, whatever a parcel lists',
         removal(
            { sourceQuantity: 0, chargedQuantity: 0, removedQuantity: 3 },
            { parcels: [parcel(null)] },
         ),
         [3, 0],
      ],
      ['everything of a refunded order, free items too', removal(recorded, { status: 'REFUNDED' }), [3, 0]],
   ])('removes after recording: %s', (_, actual, expected) => {
      expect(actual).toEqual(expected);
   });

   it('never removes a delivery', () => {
      expect(
         removal(
            { kind: 'DELIVERY', sourceQuantity: null, quantity: 1, chargedQuantity: 1 },
            { status: 'REFUNDED' },
         ),
      ).toEqual([0, 0]);
   });
});

const restorable = (overrides: Partial<Mugs>, rest?: Rest) => {
   const position = mugs(overrides);

   return restorableQuantity(factsOf(position, rest), position);
};

describe('restorableQuantity()', () => {
   it.each<[string, number, number]>([
      ['what was removed', restorable({ sourceQuantity: 1, removedQuantity: 2 }), 2],
      ['what a parcel still holds', restorable({ sourceQuantity: 1, removedQuantity: 1 }), 2],
      [
         'what staff keep already',
         restorable({ sourceQuantity: 1, removedQuantity: 1, restoredQuantity: 1 }),
         2,
      ],
      ['what the channel cancelled after recording', restorable({ sourceQuantity: 1, chargedQuantity: 3 }), 2],
      ['what left with a refund', restorable({ chargedQuantity: 3, removedQuantity: 1 }, { refunded: 1 }), 1],
      ['not what is not on the document', restorable({ sourceQuantity: 2, chargedQuantity: 2, removedQuantity: 1 }), 0],
      ['nothing of a cancelled order', restorable({ sourceQuantity: 1, removedQuantity: 2 }, { status: 'CANCELLED' }), 0],
      ['nothing the channel still has', restorable({}), 0],
   ])('counts %s', (_, actual, expected) => {
      expect(actual).toBe(expected);
   });
});

const refundOf = (count: number, overrides: Partial<Mugs>, rest?: Rest) => {
   const position = mugs({ chargedQuantity: 3, ...overrides });
   const after = refundedItemsOf(factsOf(position, rest), position, count);

   return [after.removedQuantity, after.returnedQuantity, after.restoredQuantity];
};

describe('refundedItemsOf()', () => {
   it.each<[string, Array<number>, Array<number>]>([
      ['removes items that were not sent', refundOf(2, {}), [2, 0, 0]],
      ['returns items that were', refundOf(2, {}, { parcels: [parcel(3)] }), [0, 2, 0]],
      ['takes unsent ones before sent ones', refundOf(2, {}, { parcels: [parcel(2)] }), [1, 1, 0]],
      [
         'takes ones that came back first',
         refundOf(2, { returnedQuantity: 1 }, { parcels: [parcel(2)] }),
         [1, 1, 0],
      ],
      [
         'takes nothing twice',
         refundOf(1, { returnedQuantity: 1 }, { refunded: 1, parcels: [parcel(3)] }),
         [0, 2, 0],
      ],
      [
         'takes an item staff kept earlier',
         refundOf(1, { sourceQuantity: 2, restoredQuantity: 1 }),
         [1, 0, 0],
      ],
      [
         'leaves another refunded item staff keep',
         refundOf(1, { restoredQuantity: 1 }, { refunded: 1 }),
         [1, 0, 1],
      ],
   ])('%s', (_, actual, expected) => {
      expect(actual).toEqual(expected);
   });

   it('agrees with what is worked out after it', () => {
      for (const sent of [0, 1, 2, 3]) {
         for (const returned of [0, 1, 2, 3].filter((n) => n <= sent)) {
            for (const count of [1, 2, 3]) {
               const parcels = [parcel(sent)];
               const position = mugs({
                  chargedQuantity: 3,
                  returnedQuantity: returned,
               });
               const after = {
                  ...position,
                  ...refundedItemsOf(factsOf(position, { parcels }), position, count),
               };

               expect(
                  removalOf(factsOf(after, { parcels, refunded: count }), after),
               ).toEqual({
                  removedQuantity: after.removedQuantity,
                  restoredQuantity: after.restoredQuantity,
               });
            }
         }
      }
   });
});
