import * as v from 'valibot';
import { fetchWithValidation } from '../../core';
import { ordersPageSchema } from '../schema';
import type { RawOrder, UncheckedOrder } from '../types';

export type FetchOrdersOptions = {
   statuses: Array<RawOrder['status']>;
   updatedSince: Date;
   /** Allegro allows up to 100. */
   pageSize?: number;
};

export type AuthOptions = {
   userAgent: string;
   accessToken: string;
};

async function fetchPage(
   auth: AuthOptions,
   params: URLSearchParams,
): Promise<Array<UncheckedOrder>> {
   const page = await fetchWithValidation(
      ordersPageSchema,
      v.any(),
      `https://api.allegro.pl/order/checkout-forms?${params.toString()}`,
      {
         headers: {
            Authorization: `Bearer ${auth.accessToken}`,
            Accept: 'application/vnd.allegro.public.v1+json',
            'Content-Type': 'application/vnd.allegro.public.v1+json',
            'User-Agent': auth.userAgent,
         },
      },
      'Failed to obtain orders.',
   );

   return page.checkoutForms;
}

/**
 * All orders updated since the given date, each once, oldest change first.
 *
 * Each page starts at the date the last one ended with, not at an offset: when
 * an order changes in the meantime it moves to the end, all others move up one
 * place, and an offset would skip one. The offset is only for more than a page
 * of orders with the same date.
 */
export async function fetchOrders(
   auth: AuthOptions,
   { statuses, updatedSince, pageSize = 100 }: FetchOrdersOptions,
): Promise<Array<UncheckedOrder>> {
   const orders = new Map<string, UncheckedOrder>();
   let since = updatedSince.toISOString();
   let offset = 0;

   while (true) {
      const page = await fetchPage(
         auth,
         new URLSearchParams([
            ['sort', 'updatedAt'],
            ['updatedAt.gte', since],
            ['limit', String(pageSize)],
            ['offset', String(offset)],
            ...statuses.map((status) => ['status', status]),
         ]),
      );

      for (const order of page) {
         // Deleted first, so that a newer copy also takes the later place.
         orders.delete(order.id);
         orders.set(order.id, order);
      }

      const last = page.at(-1);

      if (!last || page.length < pageSize) {
         return [...orders.values()];
      }

      if (new Date(last.updatedAt) > new Date(since)) {
         since = last.updatedAt;
         offset = 0;
      } else {
         offset += pageSize;
      }
   }
}
