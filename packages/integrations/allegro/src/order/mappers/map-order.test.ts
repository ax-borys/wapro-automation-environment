import { describe, expect, it } from 'vitest';
import * as v from 'valibot';
import { rawOrder } from '../../testing';
import { rawOrderSchema } from '../schema';
import { mapOrder } from './map-order';

const offers = [
   {
      externalId: 'offer-1',
      src: 'allegro',
      title: 'Offer offer-1',
      imgSrc: 'https://a.allegroimg.com/s128b/offer-1.jpg',
   },
];

/** Notes after the same steps as a real pull: validate the answer, then map it. */
function notesFrom(overrides: {
   messageToSeller?: unknown;
   note?: unknown;
}) {
   const { messageToSeller: _, note: __, ...withoutNotes } = rawOrder('order-1');
   const order = mapOrder(
      v.parse(rawOrderSchema, { ...withoutNotes, ...overrides }),
      offers,
   );

   return { buyerNote: order.buyerNote, sellerNote: order.sellerNote };
}

describe('order notes', () => {
   it("maps the buyer's message and the seller's note", () => {
      expect(
         notesFrom({
            messageToSeller: 'Please hurry',
            note: { text: 'Fragile' },
         }),
      ).toEqual({ buyerNote: 'Please hurry', sellerNote: 'Fragile' });
   });

   it.each([
      ['missing', {}],
      ['null', { messageToSeller: null, note: null }],
      ['without text', { note: {} }],
      ['with null text', { note: { text: null } }],
      ['empty', { messageToSeller: '', note: { text: '' } }],
      ['only spaces', { messageToSeller: '  ', note: { text: ' \n ' } }],
   ])('reads notes that are %s as null', (_, overrides) => {
      expect(notesFrom(overrides)).toEqual({
         buyerNote: null,
         sellerNote: null,
      });
   });

   it.each([
      ['messageToSeller', { messageToSeller: 1 }],
      ['note', { note: 'Fragile' }],
      ['note.text', { note: { text: 1 } }],
   ])('rejects an answer whose %s has the wrong type', (_, overrides) => {
      expect(() => notesFrom(overrides)).toThrow(v.ValiError);
   });
});
