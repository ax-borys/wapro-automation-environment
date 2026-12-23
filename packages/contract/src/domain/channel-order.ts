import { isUnique } from '@wae/lib';
import {
   DOCUMENT_TYPES,
   LAST_SEEN_STATUSES,
   PAYMENT_STATUSES,
   PAYMENT_TYPES,
} from '@wae/db/schemas';
import * as v from 'valibot';
import { countSchema } from './count';
import { moneySchema } from './money';

const externalIdSchema = v.pipe(v.string(), v.nonEmpty());
const quantitySchema = v.pipe(v.number(), v.integer(), v.minValue(0));

const channelAddressSchema = v.object({
   street: v.string(),
   postalCode: v.string(),
   city: v.string(),
   countryCode: v.string(),
});

const contactEntries = {
   firstName: v.nullable(v.string()),
   lastName: v.nullable(v.string()),
   companyName: v.nullable(v.string()),
   email: v.nullable(v.string()),
   phoneNumber: v.nullable(v.string()),
};

const isNamed = (contact: {
   firstName: string | null;
   lastName: string | null;
   companyName: string | null;
}) =>
   Boolean(contact.companyName) ||
   Boolean(contact.firstName && contact.lastName);

const NOT_NAMED = 'Needs a full name or a company name';

/** The parcels, with what each carries. */
const shipmentsSchema = v.pipe(
   v.array(
      v.object({
         externalId: externalIdSchema,
         trackingNumbers: v.array(
            v.object({ number: externalIdSchema, carrier: v.string() }),
         ),
         /** What it holds. A position missing here isn't in it. */
         positions: v.array(
            v.object({
               externalId: externalIdSchema,
               /** null = the channel gives no counts: the core splits them. */
               quantity: v.nullable(countSchema),
            }),
         ),
      }),
   ),
   v.check(
      (shipments) => isUnique(shipments.map((s) => s.externalId)),
      'Shipment ids must be unique',
   ),
);

const holdsOwnPositions = ({
   positions,
   shipments,
}: {
   positions: Array<{ externalId: string }>;
   shipments: Array<{ positions: Array<{ externalId: string }> }>;
}) => {
   const ids = new Set(positions.map((p) => p.externalId));

   return shipments.every((s) =>
      s.positions.every((p) => ids.has(p.externalId)),
   );
};

const POSITIONS_UNIQUE = 'Position ids must be unique';
const HOLDS_OWN_POSITIONS = 'Shipments can only hold positions of the order';

/**
 * null = a status WAE doesn't follow, e.g. Allegro's SENT. CANCELLED = the
 * seller cancelled it, which pushFulfillment can do and undo.
 */
const fulfillmentStatusSchema = v.nullable(v.picklist(LAST_SEEN_STATUSES));

/**
 * When the buyer, or the channel itself, cancelled the order. null = not
 * cancelled, or only by the seller: that is a fulfillmentStatus.
 */
const cancelledAtSchema = v.nullable(v.date());

const hasItemsLeft = ({
   positions,
}: {
   positions: Array<{ quantity: number }>;
}) => positions.some((p) => p.quantity > 0);

/** No items left and cancelled mean the same, so an adapter must say both. */
const isCancelledWhenEmpty = (order: {
   positions: Array<{ quantity: number }>;
   cancelledAt: Date | null;
   fulfillmentStatus: v.InferOutput<typeof fulfillmentStatusSchema>;
}) =>
   hasItemsLeft(order) ||
   order.cancelledAt !== null ||
   order.fulfillmentStatus === 'CANCELLED';

const CANCELLED_WHEN_EMPTY = 'An order without items must be cancelled';

/**
 * An order as every sales channel's adapter returns it. Amounts are in grosze
 * and already include discounts. See docs/architecture/orders.md.
 */
export const channelOrderSchema = v.pipe(
   v.object({
      externalId: externalIdSchema,
      placedAt: v.date(),
      sourceUpdatedAt: v.date(),
      cancelledAt: cancelledAtSchema,
      paymentType: v.picklist(PAYMENT_TYPES),

      buyer: v.pipe(
         v.object({
            ...contactEntries,
            /** null = guest. */
            externalId: v.nullable(externalIdSchema),
            address: v.nullable(channelAddressSchema),
         }),
         v.check((contact) => isNamed(contact), NOT_NAMED),
      ),
      recipient: v.pipe(
         v.object({ ...contactEntries, address: channelAddressSchema }),
         v.check((contact) => isNamed(contact), NOT_NAMED),
      ),

      delivery: v.object({
         method: v.object({ externalId: externalIdSchema, name: v.string() }),
         cost: moneySchema,
         packages: countSchema,
         /** null = delivered to the recipient's address. */
         pickupPoint: v.nullable(
            v.object({
               externalId: v.nullable(v.string()),
               name: v.nullable(v.string()),
               description: v.nullable(v.string()),
               address: channelAddressSchema,
            }),
         ),
      }),

      positions: v.pipe(
         v.array(
            v.object({
               /** This row's id, not the offer's. */
               externalId: externalIdSchema,
               offerExternalId: externalIdSchema,
               title: v.string(),
               imgSrc: v.nullable(v.string()),
               /** What's left on the channel. 0 = removed. */
               quantity: quantitySchema,
               /** For one piece. */
               unitPrice: moneySchema,
            }),
         ),
         v.check(
            (positions) => isUnique(positions.map((p) => p.externalId)),
            POSITIONS_UNIQUE,
         ),
      ),

      shipments: shipmentsSchema,

      /** Money coming in only. */
      payments: v.pipe(
         v.array(
            v.object({
               /** null = the channel gives none, e.g. cash on delivery. */
               externalId: v.nullable(externalIdSchema),
               status: v.picklist(PAYMENT_STATUSES),
               amount: moneySchema,
               paidAt: v.nullable(v.date()),
            }),
         ),
         v.check(
            (payments) => isUnique(payments.map((p) => p.externalId)),
            'Payment ids must be unique, and only one can be missing',
         ),
      ),

      fulfillmentStatus: fulfillmentStatusSchema,
      requiredDocumentType: v.picklist(DOCUMENT_TYPES),
      /** What the channel says the buyer pays, not the adapter's own sum. */
      total: moneySchema,
      buyerNote: v.nullable(v.string()),
      sellerNote: v.nullable(v.string()),
   }),
   v.check((order) => isCancelledWhenEmpty(order), CANCELLED_WHEN_EMPTY),
   v.check(
      ({ positions, delivery, total }) =>
         // Nothing is left to pay for, and channels differ on the delivery.
         !hasItemsLeft({ positions }) ||
         total ===
         positions.reduce(
            (sum, position) => sum + position.unitPrice * position.quantity,
            delivery.cost,
         ),
      'Total must equal positions plus delivery',
   ),
   v.check((order) => holdsOwnPositions(order), HOLDS_OWN_POSITIONS),
);

export type ChannelOrder = v.InferOutput<typeof channelOrderSchema>;

/**
 * A recorded order, as the adapter returns it: only what WAE still uses after
 * recording. Everything else is frozen, so it isn't checked.
 */
export const recordedChannelOrderSchema = v.pipe(
   v.object({
      externalId: externalIdSchema,
      sourceUpdatedAt: v.date(),
      cancelledAt: cancelledAtSchema,
      /** Only the ids and what's left: a removed position becomes a refund. */
      positions: v.pipe(
         v.array(
            v.object({
               externalId: externalIdSchema,
               quantity: quantitySchema,
            }),
         ),
         v.check(
            (positions) => isUnique(positions.map((p) => p.externalId)),
            POSITIONS_UNIQUE,
         ),
      ),
      shipments: shipmentsSchema,
      fulfillmentStatus: fulfillmentStatusSchema,
   }),
   v.check((order) => isCancelledWhenEmpty(order), CANCELLED_WHEN_EMPTY),
   v.check((order) => holdsOwnPositions(order), HOLDS_OWN_POSITIONS),
);

export type RecordedChannelOrder = v.InferOutput<
   typeof recordedChannelOrderSchema
>;

/** An order the adapter read but that failed the checks. */
export const channelOrderFailureSchema = v.object({
   externalId: externalIdSchema,
   /** The channel's date, for the ranges of trackOrders. */
   sourceUpdatedAt: v.date(),
   /** Ignored for an order WAE never had: there's nothing to do about it. */
   cancelled: v.boolean(),
   reason: v.string(),
   /**
    * What still passes the lighter check: enough for an order whose copy in
    * WAE is final. null = not even that.
    */
   recordedOrder: v.nullable(recordedChannelOrderSchema),
});

/** What one pull of an adapter gives the core: checked orders and failures. */
export const parsedOrdersSchema = v.object({
   orders: v.array(channelOrderSchema),
   /** Recorded orders, checked only for what WAE still uses. */
   recordedOrders: v.array(recordedChannelOrderSchema),
   failures: v.array(channelOrderFailureSchema),
});

/**
 * The channel's answer to pushFulfillment, order by order. One in neither list
 * wasn't sent, e.g. because the channel wants a break: it's sent next time.
 */
export const pushedFulfillmentsSchema = v.object({
   pushed: v.array(
      v.object({
         externalId: externalIdSchema,
         /** The status the channel has now. null = the adapter sent none. */
         status: v.nullable(
            v.picklist([...LAST_SEEN_STATUSES, 'SHIPPED']),
         ),
         /** Staff's numbers the channel has now. The others are sent again. */
         addedTrackingNumbers: v.array(externalIdSchema),
      }),
   ),
   failures: v.array(
      v.object({
         externalId: externalIdSchema,
         reason: v.string(),
         /** false = the channel refused it, and would again. */
         retryable: v.boolean(),
      }),
   ),
});
