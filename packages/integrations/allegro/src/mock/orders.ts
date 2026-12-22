import type { RawOrder, RawShipment } from '../order/types';

export type MockOrder = {
   order: RawOrder;
   shipments: Array<RawShipment>;
};

const ORDERS_COUNT = 40;
const HOUR = 60 * 60 * 1000;

export const MOCK_OFFERS = Array.from({ length: 12 }, (_, i) => ({
   id: String(10_000_000_000 + i + 1),
   name: `Oferta testowa #${i + 1}`,
   primaryImage: { url: 'https://placehold.co/128x128.png' },
}));

// Picked by the order's number, so the same orders always look the same.
const FULFILLMENT: Array<RawOrder['fulfillment']['status']> = [
   'NEW',
   'PROCESSING',
   'READY_FOR_SHIPMENT',
   'SENT',
   'SUSPENDED',
];

const BUYER_NOTES = [
   'Proszę o wysyłkę do piątku, to prezent.',
   null,
   'Proszę nie dołączać paragonu do paczki.',
   null,
   null,
   'Dzień dobry,\nproszę o staranne zapakowanie, poprzednie zamówienie przyszło uszkodzone.\nZ góry dziękuję!',
   null,
];

const SELLER_NOTES = [
   null,
   'Klient dzwonił: zamienić kolor na czarny.',
   null,
   'Dołożyć gratis (próbka).',
   null,
];

export const pln = (grosze: number) => ({
   amount: (grosze / 100).toFixed(2),
   currency: 'PLN' as const,
});

export const toGrosze = ({ amount }: { amount: string }) =>
   Math.round(Number(amount) * 100);

/** What Allegro would say the buyer pays for what is left of the order. */
export const totalOf = ({ lineItems, delivery }: RawOrder) =>
   lineItems.reduce(
      (sum, item) => sum + toGrosze(item.price) * item.quantity,
      delivery?.cost ? toGrosze(delivery.cost) : 0,
   );

export const newParcel = (
   lineItems: Array<{ id: string }>,
): RawShipment => {
   const number = Math.floor(Math.random() * 1e10);

   return {
      id: `shipment-${crypto.randomUUID()}`,
      waybill: `6${String(number).padStart(10, '0')}`,
      carrierId: 'INPOST',
      carrierName: null,
      lineItems: lineItems.map(({ id }) => ({ id })),
   };
};

/** The n-th test order, changed on Allegro at the given time. */
export function buildOrder(n: number, updatedAt: Date): MockOrder {
   const isPickup = n % 4 === 1;
   const isPaidOnline = n % 5 !== 0;
   const boughtAt = new Date(updatedAt.getTime() - HOUR).toISOString();
   const status = FULFILLMENT[(n - 1) % FULFILLMENT.length];
   const sellerNote = SELLER_NOTES[n % SELLER_NOTES.length];

   const order: RawOrder = {
      id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
      buyer: {
         id: `buyer-${n}`,
         email: `buyer${n}@example.com`,
         login: `kupujacy_${n}`,
         firstName: 'Jan',
         lastName: `Testowy${n}`,
         companyName: n % 6 === 0 ? `Firma Testowa ${n} sp. z o.o.` : null,
         guest: n % 9 === 0,
         phoneNumber: '+48500000000',
         address: {
            street: `Testowa ${n}`,
            city: 'Warszawa',
            postCode: '00-001',
            countryCode: 'PL',
         },
      },
      payment: {
         id: `payment-${n}`,
         type: isPaidOnline ? 'ONLINE' : 'CASH_ON_DELIVERY',
         paidAmount: null,
         finishedAt: isPaidOnline ? boughtAt : null,
      },
      surcharges: [],
      lineItems: Array.from({ length: (n % 3) + 1 }, (_, j) => {
         const offer = MOCK_OFFERS[(n + j * 5) % MOCK_OFFERS.length];

         return {
            id: `line-${n}-${j + 1}`,
            offer: { id: offer.id, name: offer.name },
            quantity: ((n + j) % 3) + 1,
            price: pln(1999 + ((n + j * 5) % 10) * 1000),
            boughtAt,
         };
      }),
      status: n % 13 === 0 ? 'CANCELLED' : 'READY_FOR_PROCESSING',
      fulfillment: { status, shipmentSummary: null },
      delivery: {
         address: {
            firstName: 'Jan',
            lastName: `Testowy${n}`,
            street: `Testowa ${n}`,
            city: 'Warszawa',
            zipCode: '00-001',
            countryCode: 'PL',
            companyName: null,
            phoneNumber: '+48500000000',
         },
         method: isPickup
            ? { id: 'pickup-method', name: 'Allegro Paczkomaty InPost' }
            : { id: 'courier-method', name: 'Allegro Kurier DPD' },
         // Some orders have a free delivery (Allegro Smart!).
         cost: pln(n % 7 === 0 ? 0 : isPickup ? 899 : 1299),
         pickupPoint: isPickup
            ? {
                 id: `WAW${n}`,
                 name: `Paczkomat WAW${n}`,
                 description: 'Przy wejściu do sklepu',
                 address: {
                    street: 'Marszałkowska 1',
                    zipCode: '00-002',
                    city: 'Warszawa',
                    countryCode: 'PL',
                 },
              }
            : null,
         calculatedNumberOfPackages: 1,
      },
      invoice: { required: n % 6 === 0 },
      summary: { totalToPay: pln(0) },
      messageToSeller: BUYER_NOTES[n % BUYER_NOTES.length],
      note: sellerNote === null ? null : { text: sellerNote },
      updatedAt: updatedAt.toISOString(),
   };
   const total = pln(totalOf(order));

   order.summary.totalToPay = total;

   if (order.payment && isPaidOnline) {
      order.payment.paidAmount = total;
   }

   return {
      order,
      shipments: status === 'SENT' ? [newParcel(order.lineItems)] : [],
   };
}

/** Number 1 is the newest. */
export const buildOrders = (now: Date): Array<MockOrder> =>
   Array.from({ length: ORDERS_COUNT }, (_, i) =>
      buildOrder(i + 1, new Date(now.getTime() - (i + 1) * HOUR)),
   );
