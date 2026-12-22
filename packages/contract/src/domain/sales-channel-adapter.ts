import type { CHANNEL_FULFILLMENT_STATUSES } from '@wae/db/schemas';
import type * as v from 'valibot';
import type {
   channelOrderFailureSchema,
   parsedOrdersSchema,
   pushedFulfillmentSchema,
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
};

export type PullNewOrdersInput = {
   /** The nextCursor of the last pull. null = never pulled. */
   cursor: string | null;
};

/**
 * The adapter doesn't know which orders WAE has, so recordedOrders is empty:
 * all orders get the full check. The core ignores failures of recorded ones,
 * because their order data is frozen anyway.
 */
export type PulledNewOrders = PulledOrders & {
   /** Only the adapter understands it. Always moves forward. */
   nextCursor: string;
};

export type TrackOrdersInput = {
   /** Rows of tracked_orders. The adapter never reads the database. */
   orders: Array<
      Pick<TrackedOrder, 'externalId' | 'sourceUpdatedAt'> & {
         /** Check only what WAE still uses, and return it in recordedOrders. */
         recorded: boolean;
      }
   >;
};

export type PushFulfillmentInput = {
   externalId: string;
   /**
    * CANCELLED = staff cancelled the order. null = leave the channel's status
    * alone, e.g. for a shipped order.
    */
   status: ChannelFulfillmentStatus | 'CANCELLED' | null;
   /** Channel numbers staff marked invalid. */
   invalidTrackingNumbers: Array<string>;
   /** Channel numbers staff unmarked. */
   validTrackingNumbers: Array<string>;
};

export type PushedFulfillment = v.InferOutput<typeof pushedFulfillmentSchema>;

/** One connected account or shop. See docs/architecture/orders.md. */
export type SalesChannelAdapter = {
   /** Orders that became ready, or changed, since the cursor. */
   pullNewOrders: (input: PullNewOrdersInput) => Promise<PulledNewOrders>;
   /** The current state of exactly the given orders. */
   trackOrders: (input: TrackOrdersInput) => Promise<PulledOrders>;
   /** Tells the channel what staff changed. WAE keeps its change either way. */
   pushFulfillment: (input: PushFulfillmentInput) => Promise<PushedFulfillment>;
};
