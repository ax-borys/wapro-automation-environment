import {
   DOCUMENT_TYPES,
   FULFILLMENT_STATUSES,
   PAYMENT_STATUSES,
   PAYMENT_TYPES,
} from '@wae/db';
import * as v from 'valibot';
import { moneySchema } from './money';

const externalIdSchema = v.pipe(v.string(), v.nonEmpty());
const countSchema = v.pipe(v.number(), v.integer(), v.minValue(1));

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

const isUnique = (values: Array<unknown>) =>
   new Set(values).size === values.length;

/**
 * An order as every sales channel's adapter returns it. Amounts are in grosze
 * and already include discounts. See docs/architecture/orders.md.
 */
export const channelOrderSchema = v.pipe(
   v.object({
      externalId: externalIdSchema,
      placedAt: v.date(),
      sourceUpdatedAt: v.date(),
      /** null = not cancelled. */
      cancelledAt: v.nullable(v.date()),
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
               imgSrc: v.string(),
               quantity: countSchema,
               /** For one piece. */
               unitPrice: moneySchema,
            }),
         ),
         v.nonEmpty(),
         v.check(
            (positions) => isUnique(positions.map((p) => p.externalId)),
            'Position ids must be unique',
         ),
      ),

      payments: v.pipe(
         v.array(
            v.pipe(
               v.object({
                  /** null = the channel gives none, e.g. cash on delivery. */
                  externalId: v.nullable(externalIdSchema),
                  status: v.picklist(PAYMENT_STATUSES),
                  amount: moneySchema,
                  refundedAmount: moneySchema,
                  paidAt: v.nullable(v.date()),
               }),
               v.check(
                  (payment) => payment.refundedAmount <= payment.amount,
                  'Refunded more than was paid',
               ),
            ),
         ),
         v.check(
            (payments) => isUnique(payments.map((p) => p.externalId)),
            'Payment ids must be unique, and only one can be missing',
         ),
      ),

      fulfillmentStatus: v.picklist(FULFILLMENT_STATUSES),
      requiredDocumentType: v.picklist(DOCUMENT_TYPES),
      /** What the channel says the buyer pays, not the adapter's own sum. */
      total: moneySchema,
      buyerNote: v.nullable(v.string()),
      sellerNote: v.nullable(v.string()),
   }),
   v.check(
      ({ positions, delivery, total }) =>
         total ===
         positions.reduce(
            (sum, position) => sum + position.unitPrice * position.quantity,
            delivery.cost,
         ),
      'Total must equal positions plus delivery',
   ),
);

export type ChannelOrder = v.InferOutput<typeof channelOrderSchema>;
