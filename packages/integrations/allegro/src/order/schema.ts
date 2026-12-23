import * as v from 'valibot';

// Allegro may leave out or null every field its docs don't call required. A
// text without any characters is the same as none.
const optionalText = v.pipe(
   v.nullish(v.string(), null),
   v.transform((text) => text?.trim() || null),
);

const priceSchema = v.object({
   amount: v.pipe(
      v.string(),
      v.regex(/^\d+(\.\d{1,2})?$/, 'Not an amount in PLN'),
   ),
   currency: v.literal('PLN', 'Only PLN is supported'),
});

const paymentSchema = v.object({
   id: v.string(),
   type: v.picklist([
      'ONLINE',
      'CASH_ON_DELIVERY',
      'WIRE_TRANSFER',
      'SPLIT_PAYMENT',
      'EXTENDED_TERM',
   ]),
   paidAmount: v.nullish(priceSchema, null),
   finishedAt: v.nullish(v.string(), null),
});

export const rawOrderSchema = v.object({
   id: v.string(),

   buyer: v.object({
      id: v.string(),
      email: v.string(),
      login: v.string(),
      guest: v.boolean(),
      firstName: optionalText,
      lastName: optionalText,
      companyName: optionalText,
      phoneNumber: optionalText,
      address: v.nullish(
         v.object({
            street: optionalText,
            city: optionalText,
            postCode: optionalText,
            countryCode: optionalText,
         }),
         null,
      ),
   }),

   payment: v.nullish(paymentSchema, null),
   /** Extra payments, e.g. for a second parcel. */
   surcharges: v.nullish(v.array(paymentSchema), []),

   lineItems: v.array(
      v.object({
         id: v.string(),
         offer: v.object({ id: v.string(), name: v.string() }),
         quantity: v.number(),
         /** For one piece, after discounts. */
         price: priceSchema,
         boughtAt: v.nullish(v.string(), null),
      }),
   ),

   status: v.picklist([
      'BOUGHT',
      'FILLED_IN',
      'READY_FOR_PROCESSING',
      'CANCELLED',
   ]),

   fulfillment: v.nullish(
      v.object({
         status: v.nullish(
            v.picklist([
               'NEW',
               'PROCESSING',
               'READY_FOR_SHIPMENT',
               'READY_FOR_PICKUP',
               'SENT',
               'PICKED_UP',
               'CANCELLED',
               'SUSPENDED',
               'RETURNED',
            ]),
            'NEW',
         ),
         shipmentSummary: v.nullish(
            v.object({
               /** How many of the items have a tracking number. */
               lineItemsSent: v.nullish(v.picklist(['NONE', 'SOME', 'ALL']), null),
            }),
            null,
         ),
      }),
      { status: 'NEW', shipmentSummary: null },
   ),

   delivery: v.nullish(
      v.object({
         address: v.nullish(
            v.object({
               firstName: optionalText,
               lastName: optionalText,
               companyName: optionalText,
               phoneNumber: optionalText,
               street: v.string(),
               city: v.string(),
               zipCode: v.string(),
               countryCode: v.string(),
            }),
            null,
         ),
         method: v.nullish(
            v.object({ id: optionalText, name: optionalText }),
            null,
         ),
         cost: v.nullish(priceSchema, null),
         pickupPoint: v.nullish(
            v.object({
               id: optionalText,
               name: optionalText,
               description: optionalText,
               address: v.nullish(
                  v.object({
                     street: optionalText,
                     zipCode: optionalText,
                     city: optionalText,
                     countryCode: optionalText,
                  }),
                  null,
               ),
            }),
            null,
         ),
         calculatedNumberOfPackages: v.nullish(v.number(), null),
      }),
      null,
   ),

   invoice: v.nullish(v.object({ required: v.boolean() }), null),

   summary: v.object({ totalToPay: priceSchema }),

   messageToSeller: optionalText,
   note: v.nullish(v.object({ text: optionalText }), null),

   updatedAt: v.pipe(v.string(), v.isoTimestamp()),
});

/**
 * Only what a pull can't do without. The rest is checked order by order, so
 * that one unusual order doesn't block the others.
 */
export const ordersPageSchema = v.object({
   checkoutForms: v.array(
      v.looseObject({
         id: v.string(),
         updatedAt: v.pipe(v.string(), v.isoTimestamp()),
      }),
   ),
   count: v.number(),
   totalCount: v.number(),
});

/** The order's parcels: GET /order/checkout-forms/{id}/shipments. */
export const orderShipmentsSchema = v.object({
   shipments: v.nullish(
      v.array(
         v.object({
            id: v.string(),
            waybill: optionalText,
            carrierId: optionalText,
            /** Only for the carrier OTHER. */
            carrierName: optionalText,
            /** Missing or empty = every item of the order. */
            lineItems: v.nullish(v.array(v.object({ id: v.string() })), []),
         }),
      ),
      [],
   ),
});

/** What pushing needs of one order: GET /order/checkout-forms/{id}. */
export const orderFulfillmentSchema = v.object({
   fulfillment: rawOrderSchema.entries.fulfillment,
});
