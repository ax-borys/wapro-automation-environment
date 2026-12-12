import { vi } from 'vitest';
import { createPersistentStore } from '@wae/allegro';
import type { StateStorage } from '@wae/allegro';

export const INITIAL_CURSOR = '2026-01-01T00:00:00.000Z';

const data = new Map<string, string>();

export const allegroStorage: StateStorage & { clear: () => void } = {
   getItem: (key) => data.get(key) ?? null,
   setItem: (key, value) => void data.set(key, value),
   removeItem: (key) => void data.delete(key),
   clear: () => data.clear(),
};

export const allegroStore = createPersistentStore({
   name: 'allegro-api-test',
   storage: allegroStorage,
   config: {
      clientId: 'client-id',
      clientSecret: 'client-secret',
      userAgent: 'wae-test/1.0',
      initialCursorUpdatedAtIsoDate: INITIAL_CURSOR,
   },
});

type User = NonNullable<
   ReturnType<ReturnType<typeof allegroStore.getState>['getUserByName']>
>;

type JwtPart = Record<string, string | number | boolean | Array<string>>;

const base64url = (value: JwtPart) =>
   Buffer.from(JSON.stringify(value)).toString('base64url');

/**
 * A token shaped like an Allegro JWT. The package only decodes tokens to read `exp`,
 * it never verifies the signature, so a fake one is enough.
 */
export function allegroJwt(userName: string, expiresInSeconds = 3600): string {
   return [
      base64url({ alg: 'HS256', typ: 'JWT' }),
      base64url({
         iss: 'https://allegro.pl',
         user_name: userName,
         scope: ['allegro:api:orders:read', 'allegro:api:sale:offers:read'],
         allegro_api: true,
         client_id: 'client-id',
         jti: crypto.randomUUID(),
         exp: Math.floor(Date.now() / 1000) + expiresInSeconds,
      }),
      'signature',
   ].join('.');
}

export function addAllegroUser(name: string, overrides: Partial<User> = {}) {
   const user: User = {
      name,
      accessToken: allegroJwt(name),
      refreshToken: null,
      deviceCode: null,
      cursors: {
         readyForProcessingOrders: { lastSyncUpdatedAt: INITIAL_CURSOR },
         processingOrders: { lastSyncUpdatedAt: INITIAL_CURSOR },
      },
      ...overrides,
   };

   allegroStore.getState().setUser(user);

   return user;
}

export const storedUser = (name: string) => {
   const user = allegroStore.getState().getUserByName(name);
   if (!user) {
      throw new Error(`No stored Allegro user "${name}".`);
   }
   return user;
};

export const jsonResponse = (body: unknown, status = 200) =>
   new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
   });

export const bearer = (request: Request) =>
   request.headers.get('Authorization')?.replace(/^Bearer /, '');

type FulfillmentStatus =
   | 'NEW'
   | 'PROCESSING'
   | 'SENT'
   | 'READY_FOR_SHIPMENT'
   | 'READY_FOR_PICKUP'
   | 'PICKED_UP'
   | 'CANCELLED'
   | 'SUSPENDED'
   | 'RETURNED';

/** A checkout form as GET /order/checkout-forms returns it. */
export function rawOrder(
   id: string,
   {
      offerIds = ['offer-1'],
      fulfillmentStatus = 'SENT',
      updatedAt = '2026-12-01T10:00:00.000Z',
      buyerLogin = `login-${id}`,
   }: {
      offerIds?: Array<string>;
      fulfillmentStatus?: FulfillmentStatus;
      updatedAt?: string;
      buyerLogin?: string;
   } = {},
) {
   return {
      id,
      buyer: {
         id: `buyer-${id}`,
         email: `${id}@example.com`,
         login: buyerLogin,
         firstName: 'Jan',
         lastName: 'Kowalski',
         companyName: null,
         guest: false,
         personalIdentity: null,
         phoneNumber: '+48500000000',
         address: {
            street: 'Testowa 1',
            city: 'Warszawa',
            postCode: '00-001',
            countryCode: 'PL',
         },
      },
      payment: {
         type: 'ONLINE',
         paidAmount: { amount: '100.00', currency: 'PLN' },
      },
      lineItems: offerIds.map((offerId, index) => ({
         id: `${id}-line-${index}`,
         offer: { id: offerId, name: `Offer ${offerId}` },
         quantity: 1,
         price: { amount: '100.00', currency: 'PLN' },
      })),
      status: 'READY_FOR_PROCESSING',
      fulfillment: { status: fulfillmentStatus },
      delivery: {
         address: {
            firstName: 'Jan',
            lastName: 'Kowalski',
            street: 'Testowa 1',
            city: 'Warszawa',
            zipCode: '00-001',
            countryCode: 'PL',
            companyName: null,
            phoneNumber: null,
         },
         method: { id: 'method-1', name: 'Kurier' },
         cost: { amount: '0.00', currency: 'PLN' },
         pickupPoint: null,
         calculatedNumberOfPackages: 1,
      },
      invoice: null,
      summary: { totalToPay: { amount: '100.00', currency: 'PLN' } },
      updatedAt,
   };
}

export type RawOrder = ReturnType<typeof rawOrder>;
export type Account = {
   token: string;
   orders: Array<RawOrder>;
   offers: Array<string>;
};

/**
 * Replaces global fetch with a fake Allegro REST API for several seller accounts.
 * The access token decides which account a request belongs to, as on the real API.
 */
export function fakeAllegro(accounts: Record<string, Account>) {
   const requests: Array<Request> = [];

   const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
         const request = new Request(input, init);
         requests.push(request);

         const url = new URL(request.url);
         const owner = Object.keys(accounts).find(
            (name) => accounts[name].token === bearer(request),
         );

         if (!owner) {
            return jsonResponse(
               { errors: [{ code: 'NotAuthorizedException' }] },
               401,
            );
         }

         const account = accounts[owner];

         if (url.pathname === '/order/checkout-forms') {
            const gte = url.searchParams.get('updatedAt.gte');
            const orders = account.orders.filter(
               (order) => !gte || order.updatedAt >= gte,
            );

            return jsonResponse({
               checkoutForms: orders,
               count: orders.length,
               totalCount: orders.length,
            });
         }

         if (url.pathname === '/sale/offers') {
            const ids = url.searchParams.getAll('offer.id');
            const offers = account.offers
               .filter((id) => !ids.length || ids.includes(id))
               .map((id) => ({
                  id,
                  name: `Offer ${id}`,
                  primaryImage: {
                     url: `https://a.allegroimg.com/original/${id}.jpg`,
                  },
               }));

            return jsonResponse({
               offers,
               count: offers.length,
               totalCount: offers.length,
            });
         }

         return jsonResponse({ errors: [] }, 404);
      },
   );

   vi.stubGlobal('fetch', fetchMock);

   const ordersRequests = () =>
      requests.filter((r) => r.url.includes('/order/checkout-forms'));

   return { fetchMock, requests, ordersRequests };
}
