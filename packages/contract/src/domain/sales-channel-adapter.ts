import type { CHANNEL_FULFILLMENT_STATUSES } from '@wae/db/schemas';
import type * as v from 'valibot';
import type {
   channelOrderFailureSchema,
   parsedOrdersSchema,
   pushedFulfillmentsSchema,
} from './channel-order';
import type { ChannelOffer } from './offer';
import type { TrackedOrder } from './tracked-order';

export type ChannelFulfillmentStatus =
   (typeof CHANNEL_FULFILLMENT_STATUSES)[number];

export type ChannelOrderFailure = v.InferOutput<
   typeof channelOrderFailureSchema
>;

/** Orders that passed the checks, and the ones that didn't. */
export type ParsedOrders = v.InferOutput<typeof parsedOrdersSchema>;

export type PulledOrders = ParsedOrders & {
   /** The orders' offers, as they are on the channel now. */
   offers: Array<ChannelOffer>;
   /**
    * Why some orders are missing here although nothing is wrong with them, e.g.
    * the channel couldn't give their parcels just now. The core saves the rest,
    * says so, and pulls from the same cursor again. null = none are missing.
    */
   leftOut: string | null;
};

export type PullNewOrdersInput = {
   /** The nextCursor of the last pull. null = never pulled. */
   cursor: string | null;
};

/**
 * The adapter doesn't know which orders WAE has, so recordedOrders is empty:
 * all orders get the full check. A failure brings its recordedOrder instead.
 */
export type PulledNewOrders = PulledOrders & {
   /** Only the adapter understands it. Always moves forward. */
   nextCursor: string;
};

export type TrackOrdersInput = {
   /** Rows of tracked_orders. The adapter never reads the database. */
   orders: Array<
      Pick<TrackedOrder, 'externalId' | 'sourceUpdatedAt'> & {
         /**
          * WAE's copy of the order data is final: check only what WAE still
          * uses, and return it in recordedOrders.
          */
         recorded: boolean;
      }
   >;
};

/** WAE's whole view of one order's shipping, so sending it twice is harmless. */
export type FulfillmentPush = {
   externalId: string;
   /**
    * SHIPPED = has a valid tracking number, e.g. again after staff unmarked it.
    * CANCELLED = staff cancelled the order, or refunded it before anything was
    * sent. null = leave the channel's status
    * alone, e.g. for a returned order.
    */
   status: ChannelFulfillmentStatus | 'SHIPPED' | 'CANCELLED' | null;
   /** Numbers staff added that the channel doesn't have yet. */
   newTrackingNumbers: Array<{
      number: string;
      carrier: string;
      positions: Array<{ externalId: string; quantity: number }>;
   }>;
   /** Channel numbers staff marked invalid. */
   invalidTrackingNumbers: Array<string>;
   /** Channel numbers that aren't marked. */
   validTrackingNumbers: Array<string>;
};

export type PushFulfillmentInput = { orders: Array<FulfillmentPush> };

export type PushedFulfillments = v.InferOutput<
   typeof pushedFulfillmentsSchema
>;

/** One connected account or shop. See docs/architecture/orders.md. */
export type SalesChannelAdapter = {
   /** Orders that became ready, or changed, since the cursor. */
   pullNewOrders: (input: PullNewOrdersInput) => Promise<PulledNewOrders>;
   /** The current state of exactly the given orders. */
   trackOrders: (input: TrackOrdersInput) => Promise<PulledOrders>;
   /**
    * Tells the channel what staff changed. WAE keeps its change either way.
    * The adapter sends what its channel accepts, at the pace it allows.
    */
   pushFulfillment: (
      input: PushFulfillmentInput,
   ) => Promise<PushedFulfillments>;
};
