import { parseChannelOrders } from '@wae/kernel';
import { describe, expect, it } from 'vitest';
import * as v from 'valibot';
import type { RawOrderOverrides } from '../../testing';
import { rawOrder, rawShipment } from '../../testing';
import type { RawShipment } from '../types';
import { rawOrderSchema } from '../schema';
import { mapOrder } from './map-order';

const mug = { externalId: 'offer-1', title: 'Mug', imgSrc: 'mug.jpg' };
const price = (amount: string) => ({ amount, currency: 'PLN' });
const base = rawOrder('order-1');

/** The same steps as a real pull: check what Allegro sent, map it, check it. */
const map = (
   overrides: RawOrderOverrides = {},
   shipments: Array<RawShipment> = [],
) =>
   parseChannelOrders([
      mapOrder(
         v.parse(rawOrderSchema, { ...base, ...overrides }),
         shipments,
         new Map([[mug.externalId, mug]]),
      ),
   ]);

const mapped = (
   overrides?: RawOrderOverrides,
   shipments?: Array<RawShipment>,
) => {
   const { orders, failures } = map(overrides, shipments);
   expect(failures).toEqual([]);

   return orders[0];
};

const reason = (overrides: RawOrderOverrides) =>
   map(overrides).failures[0]?.reason;

describe('mapOrder()', () => {
   it('maps a whole order', () => {
      expect(mapped()).toEqual({
         externalId: 'order-1',
         placedAt: new Date('2026-11-30T10:00:00.000Z'),
         sourceUpdatedAt: new Date('2026-12-01T10:00:00.000Z'),
         cancelledAt: null,
         paymentType: 'PREPAID',
         buyer: {
            externalId: 'login-order-1',
            firstName: 'Jan',
            lastName: 'Kowalski',
            companyName: null,
            email: 'order-1@example.com',
            phoneNumber: '+48500000000',
            address: {
               street: 'Testowa 1',
               city: 'Warszawa',
               postalCode: '00-001',
               countryCode: 'PL',
            },
         },
         recipient: {
            firstName: 'Jan',
            lastName: 'Kowalski',
            companyName: null,
            email: null,
            phoneNumber: null,
            address: {
               street: 'Testowa 1',
               city: 'Warszawa',
               postalCode: '00-001',
               countryCode: 'PL',
            },
         },
         delivery: {
            method: { externalId: 'method-1', name: 'Kurier' },
            cost: 0,
            packages: 1,
            pickupPoint: null,
         },
         positions: [
            {
               externalId: 'order-1-line-0',
               offerExternalId: 'offer-1',
               title: 'Mug',
               imgSrc: 'mug.jpg',
               quantity: 1,
               unitPrice: 10_000,
            },
         ],
         shipments: [],
         payments: [
            {
               externalId: 'payment-order-1',
               status: 'PAID',
               amount: 10_000,
               paidAt: new Date('2026-11-30T10:05:00.000Z'),
            },
         ],
         fulfillmentStatus: 'PENDING',
         requiredDocumentType: 'RECEIPT',
         total: 10_000,
         buyerNote: null,
         sellerNote: null,
      });
   });

   it('keeps the delivery cost apart from the positions', () => {
      const order = mapped({
         delivery: { ...base.delivery, cost: price('12.99') },
         summary: { totalToPay: price('112.99') },
      });

      expect(order.delivery.cost).toBe(1299);
      expect(order.positions).toHaveLength(1);
   });

   it('gives a guest no account', () => {
      const order = mapped({ buyer: { ...base.buyer, guest: true } });

      expect(order.buyer.externalId).toBeNull();
   });

   it("drops the buyer's address when a part is missing", () => {
      const address = { ...base.buyer.address, city: null };

      expect(
         mapped({ buyer: { ...base.buyer, address } }).buyer.address,
      ).toBeNull();
   });

   it('maps the pickup point', () => {
      const pickupPoint = {
         id: 'WAW1',
         name: 'Paczkomat WAW1',
         address: {
            street: 'Marszałkowska 1',
            zipCode: '00-002',
            city: 'Warszawa',
            countryCode: 'PL',
         },
      };

      expect(
         mapped({ delivery: { ...base.delivery, pickupPoint } }).delivery
            .pickupPoint,
      ).toEqual({
         externalId: 'WAW1',
         name: 'Paczkomat WAW1',
         description: null,
         address: {
            street: 'Marszałkowska 1',
            postalCode: '00-002',
            city: 'Warszawa',
            countryCode: 'PL',
         },
      });
   });

   it.each([
      ['ONLINE', 'PREPAID', 'PAID'],
      ['WIRE_TRANSFER', 'PREPAID', 'PAID'],
      ['SPLIT_PAYMENT', 'PREPAID', 'PAID'],
      ['EXTENDED_TERM', 'POSTPAID', 'PAID'],
      ['CASH_ON_DELIVERY', 'POSTPAID', 'PENDING'],
   ])('maps %s to %s, %s', (type, paymentType, status) => {
      const order = mapped({ payment: { ...base.payment, type } });

      expect(order.paymentType).toBe(paymentType);
      expect(order.payments).toMatchObject([{ status, amount: 10_000 }]);
   });

   it('adds surcharges as payments', () => {
      const surcharge = {
         id: 'surcharge-1',
         type: 'ONLINE',
         paidAmount: price('5.00'),
      };

      expect(mapped({ surcharges: [surcharge] }).payments).toMatchObject([
         { externalId: 'payment-order-1', amount: 10_000 },
         { externalId: 'surcharge-1', amount: 500, paidAt: null },
      ]);
   });

   it.each([
      ['the buyer', { status: 'CANCELLED' }, expect.any(Date), 'PENDING'],
      [
         'the seller',
         { fulfillment: { status: 'CANCELLED' } },
         null,
         'CANCELLED',
      ],
   ])('maps an unpaid order cancelled by %s', (_, overrides, cancelledAt, fulfillmentStatus) => {
      const order = mapped({
         ...overrides,
         payment: { ...base.payment, paidAmount: null },
      });

      expect(order).toMatchObject({ cancelledAt, fulfillmentStatus });
      expect(order.payments).toMatchObject([{ status: 'CANCELLED' }]);
   });

   it('does not call a payment of nothing paid', () => {
      const payment = { ...base.payment, paidAmount: price('0.00') };

      expect(mapped({ payment }).payments).toMatchObject([
         { status: 'PENDING', amount: 10_000, paidAt: null },
      ]);
   });

   it('uses what the order says about an offer Allegro no longer returns', () => {
      const [item] = base.lineItems;
      const order = mapped({
         lineItems: [{ ...item, offer: { id: 'gone', name: 'Old mug' } }],
      });

      expect(order.positions[0]).toMatchObject({
         title: 'Old mug',
         imgSrc: null,
      });
   });

   it('reports what is missing instead of guessing', () => {
      const [item] = base.lineItems;
      const method = { id: null, name: 'Kurier' };

      expect(reason({ lineItems: [{ ...item, boughtAt: null }] })).toMatch(
         /^placedAt: /,
      );
      expect(reason({ delivery: { ...base.delivery, method } })).toMatch(
         /^delivery\.method\.externalId: /,
      );
      // E.g. a paid extra service, which Allegro adds to the total only.
      expect(reason({ summary: { totalToPay: price('120.00') } })).toBe(
         'Total must equal positions plus delivery',
      );
   });
});

describe('shipping status', () => {
   it.each([
      ['NEW', 'PENDING'],
      ['PROCESSING', 'PREPARING'],
      ['READY_FOR_SHIPMENT', 'READY'],
      ['READY_FOR_PICKUP', 'READY'],
      ['SUSPENDED', 'SUSPENDED'],
      ['CANCELLED', 'CANCELLED'],
      // WAE decides these itself.
      ['SENT', null],
      ['PICKED_UP', null],
      ['RETURNED', null],
   ])('maps %s to %s', (status, expected) => {
      expect(mapped({ fulfillment: { status } }).fulfillmentStatus).toBe(
         expected,
      );
   });
});

describe('parcels', () => {
   const twoItems = rawOrder('order-1', { offerIds: ['offer-1', 'offer-2'] });
   const [first, second] = twoItems.lineItems.map(({ id }) => id);
   const parcels = (...shipments: Array<RawShipment>) =>
      mapped(twoItems, shipments).shipments;

   it('maps each parcel with the items Allegro lists', () => {
      expect(
         parcels(rawShipment('a', [first]), rawShipment('b', [second])),
      ).toEqual([
         {
            externalId: 'a',
            trackingNumbers: [{ number: 'waybill-a', carrier: 'INPOST' }],
            positions: [{ externalId: first, quantity: null }],
         },
         {
            externalId: 'b',
            trackingNumbers: [{ number: 'waybill-b', carrier: 'INPOST' }],
            positions: [{ externalId: second, quantity: null }],
         },
      ]);
   });

   it('puts every item in a parcel without a list', () => {
      expect(parcels(rawShipment('a'))).toMatchObject([
         { positions: [{ externalId: first, quantity: null }, { externalId: second, quantity: null }] },
      ]);
   });

   it('leaves out items the order no longer has', () => {
      expect(parcels(rawShipment('a', [first, 'gone']))).toMatchObject([
         { positions: [{ externalId: first, quantity: null }] },
      ]);
   });

   it('names a carrier Allegro does not know', () => {
      const shipment = {
         ...rawShipment('a'),
         carrierId: 'OTHER',
         carrierName: 'Pan Tomek',
      };

      expect(parcels(shipment)[0].trackingNumbers).toMatchObject([
         { carrier: 'Pan Tomek' },
      ]);
   });
});

describe('order notes', () => {
   it("maps the buyer's message and the seller's note", () => {
      expect(
         mapped({ messageToSeller: 'Please hurry', note: { text: 'Fragile' } }),
      ).toMatchObject({ buyerNote: 'Please hurry', sellerNote: 'Fragile' });
   });

   it.each([
      ['missing', { messageToSeller: undefined, note: undefined }],
      ['without text', { note: {} }],
      ['empty', { messageToSeller: '', note: { text: '' } }],
      ['only spaces', { messageToSeller: '  ', note: { text: ' \n ' } }],
   ])('reads notes that are %s as null', (_, overrides) => {
      expect(mapped(overrides)).toMatchObject({
         buyerNote: null,
         sellerNote: null,
      });
   });
});
