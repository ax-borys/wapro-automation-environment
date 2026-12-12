import jwt from 'jsonwebtoken';
import { vi } from 'vitest';
import { AllegroError } from '../error';
import type { StateStorage, User } from '../store/store';
import type { RawOrder } from '../order/types';

export const TEST_CONFIG = {
   clientId: 'client-id',
   clientSecret: 'client-secret',
   userAgent: 'wae-test/1.0',
   initialCursorUpdatedAtIsoDate: '2026-01-01T00:00:00.000Z',
};

export const BASIC_AUTH = `Basic ${btoa('client-id:client-secret')}`;

export function memoryStorage(): StateStorage & {
   clear: () => void;
   data: Map<string, string>;
} {
   const data = new Map<string, string>();

   return {
      data,
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => void data.set(key, value),
      removeItem: (key) => void data.delete(key),
      clear: () => data.clear(),
   };
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

/** Builds a JWT shaped like the ones Allegro issues. `expiresIn` is in seconds and may be negative. */
export function allegroJwt(
   userName: string,
   {
      expiresIn = 3600,
      ...payload
   }: { expiresIn?: number } & jwt.JwtPayload = {},
): string {
   return jwt.sign(
      {
         iss: 'https://allegro.pl',
         user_name: userName,
         scope: ['allegro:api:orders:read', 'allegro:api:sale:offers:read'],
         allegro_api: true,
         client_id: 'client-id',
         jti: crypto.randomUUID(),
         exp: nowSeconds() + expiresIn,
         ...payload,
      },
      'test-secret',
   );
}

export const freshToken = (userName: string) => allegroJwt(userName);
export const expiredToken = (userName: string) =>
   allegroJwt(userName, { expiresIn: -60 });

export function makeUser(name: string, overrides: Partial<User> = {}): User {
   return {
      name,
      accessToken: null,
      refreshToken: null,
      deviceCode: null,
      cursors: {
         readyForProcessingOrders: {
            lastSyncUpdatedAt: TEST_CONFIG.initialCursorUpdatedAtIsoDate,
         },
         processingOrders: {
            lastSyncUpdatedAt: TEST_CONFIG.initialCursorUpdatedAtIsoDate,
         },
      },
      ...overrides,
   };
}

export const jsonResponse = (body: unknown, status = 200) =>
   new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
   });

export const tokenResponse = (accessToken: string, refreshToken: string) =>
   jsonResponse({
      access_token: accessToken,
      token_type: 'bearer',
      refresh_token: refreshToken,
      expires_in: 43_199,
      scope: 'allegro_api',
      jti: crypto.randomUUID(),
   });

type Handler = (request: Request) => Response | Promise<Response>;

/**
 * Replaces global fetch. Every request goes through `handler`, and each one is kept
 * (with its body read up front) so tests can assert on what was sent to Allegro.
 */
export function mockFetch(handler: Handler) {
   const requests: Array<{ request: Request; body: string }> = [];

   const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
         const request = new Request(input, init);
         const body = await request.clone().text();

         requests.push({ request, body });

         return handler(request);
      },
   );

   vi.stubGlobal('fetch', fetchMock);

   return { fetchMock, requests };
}

export const formBody = (body: string) =>
   Object.fromEntries(new URLSearchParams(body));

export function rawOrder(
   id: string,
   {
      offerIds = ['offer-1'],
      fulfillmentStatus = 'NEW',
      updatedAt = '2026-12-01T10:00:00.000Z',
   }: {
      offerIds?: Array<string>;
      fulfillmentStatus?: RawOrder['fulfillment']['status'];
      updatedAt?: string;
   } = {},
): RawOrder {
   return {
      id,
      buyer: {
         id: `buyer-${id}`,
         email: `${id}@example.com`,
         login: `login-${id}`,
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

export const ordersPage = (
   orders: Array<RawOrder>,
   totalCount = orders.length,
) => jsonResponse({ checkoutForms: orders, count: orders.length, totalCount });

export const rawOffer = (id: string) => ({
   id,
   name: `Offer ${id}`,
   primaryImage: { url: `https://a.allegroimg.com/original/${id}.jpg` },
});

export const offersPage = (ids: Array<string>) =>
   jsonResponse({
      offers: ids.map(rawOffer),
      count: ids.length,
      totalCount: ids.length,
   });

export const bearer = (request: Request) =>
   request.headers.get('Authorization')?.replace(/^Bearer /, '');

/** The value as an AllegroError; fails the test when it is anything else. */
export function asAllegroError(value: unknown): AllegroError {
   if (!(value instanceof AllegroError)) {
      throw new Error(`Expected an AllegroError, got ${String(value)}`);
   }
   return value;
}
