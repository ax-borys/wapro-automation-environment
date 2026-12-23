import jwt from 'jsonwebtoken';
import * as v from 'valibot';
import { bearer, jsonResponse, mockFetch } from '@wae/test';
import { AllegroError } from '../error';
import type { User } from '../store/store';
import type { RawOrder, RawShipment } from '../order/types';

export const TEST_CONFIG = {
   clientId: 'client-id',
   clientSecret: 'client-secret',
   userAgent: 'wae-test/1.0',
   initialCursorUpdatedAtIsoDate: '2026-01-01T00:00:00.000Z',
};

export const BASIC_AUTH = `Basic ${btoa('client-id:client-secret')}`;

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
      ...overrides,
   };
}

export const tokenResponse = (accessToken: string, refreshToken: string) =>
   jsonResponse({
      access_token: accessToken,
      token_type: 'bearer',
      refresh_token: refreshToken,
      expires_in: 43_199,
      scope: 'allegro_api',
      jti: crypto.randomUUID(),
   });

export function rawOrder(
   id: string,
   {
      offerIds = ['offer-1'],
      status = 'READY_FOR_PROCESSING',
      fulfillmentStatus = 'NEW',
      updatedAt = '2026-12-01T10:00:00.000Z',
      buyerLogin = `login-${id}`,
      buyerNote = null,
      sellerNote = null,
   }: {
      offerIds?: Array<string>;
      status?: RawOrder['status'];
      fulfillmentStatus?: RawOrder['fulfillment']['status'];
      updatedAt?: string;
      buyerLogin?: string;
      buyerNote?: string | null;
      sellerNote?: string | null;
   } = {},
): RawOrder {
   // Every offer costs 100.00, and delivery is free.
   const total = `${offerIds.length * 100}.00`;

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
         phoneNumber: '+48500000000',
         address: {
            street: 'Testowa 1',
            city: 'Warszawa',
            postCode: '00-001',
            countryCode: 'PL',
         },
      },
      payment: {
         id: `payment-${id}`,
         type: 'ONLINE',
         paidAmount: { amount: total, currency: 'PLN' },
         finishedAt: '2026-11-30T10:05:00.000Z',
      },
      surcharges: [],
      lineItems: offerIds.map((offerId, index) => ({
         id: `${id}-line-${index}`,
         offer: { id: offerId, name: `Offer ${offerId}` },
         quantity: 1,
         price: { amount: '100.00', currency: 'PLN' },
         boughtAt: '2026-11-30T10:00:00.000Z',
      })),
      status,
      fulfillment: { status: fulfillmentStatus, shipmentSummary: null },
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
      summary: { totalToPay: { amount: total, currency: 'PLN' } },
      messageToSeller: buyerNote,
      note: sellerNote === null ? null : { text: sellerNote },
      updatedAt,
   };
}

export const rawShipment = (
   id: string,
   lineItemIds: Array<string> = [],
): RawShipment => ({
   id,
   waybill: `waybill-${id}`,
   carrierId: 'INPOST',
   carrierName: null,
   lineItems: lineItemIds.map((lineItemId) => ({ id: lineItemId })),
});

export const ordersPage = (
   orders: Array<unknown>,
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

/** The value as an AllegroError; fails the test when it is anything else. */
export function asAllegroError(value: unknown): AllegroError {
   if (!(value instanceof AllegroError)) {
      throw new Error(`Expected an AllegroError, got ${String(value)}`);
   }
   return value;
}

/** Any field of an Allegro order, also with values that break the schema. */
// Wrong values are the point: tests check how they are rejected.
// oxlint-disable-next-line quality/no-unsafe-dictionary-type
export type RawOrderOverrides = { [Key in keyof RawOrder]?: unknown };

/** The fake API itself only needs these three to be right. */
// oxlint-disable-next-line quality/no-unsafe-dictionary-type
export type FakeOrder = RawOrderOverrides &
   Pick<RawOrder, 'id' | 'status' | 'updatedAt'>;

const pushBodySchema = v.object({ status: v.string() });

export type FakeAccount = {
   token: string;
   orders: Array<FakeOrder>;
   offers: Array<string>;
   /** By order id. An Error's message is answered with status 500. */
   shipments?: Record<
      string,
      Array<RawShipment> | Error | (() => Response | Promise<Response>)
   >;
   /** Answers a new shipping status instead of accepting it. */
   answerPush?: (orderId: string) => Response | Promise<Response> | undefined;
};

/**
 * Replaces global fetch with a fake Allegro REST API for several seller accounts.
 * The access token decides which account a request belongs to, as on the real API.
 */
export function fakeAllegro(accounts: Record<string, FakeAccount>) {
   const { fetchMock, requests } = mockFetch(async (request) => {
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
         const lte = url.searchParams.get('updatedAt.lte');
         const statuses = url.searchParams.getAll('status');
         const offset = Number(url.searchParams.get('offset'));
         const limit = Number(url.searchParams.get('limit'));
         const found = account.orders
            .filter(
               (order) =>
                  (!gte || order.updatedAt >= gte) &&
                  (!lte || order.updatedAt <= lte) &&
                  (!statuses.length || statuses.includes(order.status)),
            )
            .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));

         return ordersPage(found.slice(offset, offset + limit), found.length);
      }

      const [, askedId] =
         /^\/order\/checkout-forms\/([^/]+)$/.exec(url.pathname) ?? [];
      const asked = account.orders.find((order) => order.id === askedId);

      if (asked) {
         return jsonResponse(asked);
      }

      const [, orderId] =
         /^\/order\/checkout-forms\/([^/]+)\/shipments$/.exec(url.pathname) ??
         [];

      if (orderId) {
         const shipments = account.shipments?.[orderId] ?? [];

         if (typeof shipments === 'function') {
            return shipments();
         }

         return shipments instanceof Error
            ? jsonResponse({ errors: [{ message: shipments.message }] }, 500)
            : jsonResponse({ shipments });
      }

      const [, pushedId] =
         /^\/order\/checkout-forms\/([^/]+)\/fulfillment$/.exec(url.pathname) ??
         [];

      if (pushedId && request.method === 'PUT') {
         const answer = await account.answerPush?.(pushedId);

         if (answer) {
            return answer;
         }

         const { status } = v.parse(pushBodySchema, await request.json());

         account.orders = account.orders.map((order) =>
            order.id === pushedId
               ? { ...order, fulfillment: { status, shipmentSummary: null } }
               : order,
         );

         return new Response(null, { status: 204 });
      }

      if (url.pathname === '/sale/offers') {
         const ids = url.searchParams.getAll('offer.id');
         return offersPage(
            account.offers.filter((id) => !ids.length || ids.includes(id)),
         );
      }

      return jsonResponse({ errors: [] }, 404);
   });

   const requestsTo = (isWanted: (pathname: string) => boolean) =>
      requests.filter(({ request }) => isWanted(new URL(request.url).pathname));

   const ordersRequests = () =>
      requestsTo((pathname) => pathname === '/order/checkout-forms');
   const shipmentsRequests = () =>
      requestsTo((pathname) => pathname.endsWith('/shipments'));

   /** Every shipping status that was sent, e.g. "order-1 CANCELLED". */
   const pushes = () =>
      requestsTo((pathname) => pathname.endsWith('/fulfillment')).map(
         ({ request, body }) => {
            const { status } = v.parse(pushBodySchema, JSON.parse(body));

            return `${new URL(request.url).pathname.split('/')[3]} ${status}`;
         },
      );

   return { fetchMock, requests, ordersRequests, shipmentsRequests, pushes };
}
