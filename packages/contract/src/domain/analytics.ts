import * as v from 'valibot';
import { moneySchema } from './money';
import { offerSchema } from './offer';

const wholeNumberSchema = v.pipe(v.number(), v.integer(), v.minValue(0));

/** A Polish calendar day, YYYY-MM-DD. */
const daySchema = v.pipe(v.string(), v.isoDate());

const totalsSchema = v.object({ orders: wholeNumberSchema, revenue: moneySchema });

const periodSalesSchema = v.object({
   ...totalsSchema.entries,
   /** The same part of the period before. Zeros without orders. */
   before: totalsSchema,
   /** Refunds entered in the period, whenever the order was placed. */
   refunded: v.object({ orders: wholeNumberSchema, amount: moneySchema }),
});

export const offerStockSchema = v.object({
   ...v.pick(offerSchema, ['id', 'title', 'imgSrc']).entries,
   /** How many can still be sold. null = the offer has no linked product. */
   stock: v.nullable(wholeNumberSchema),
   /**
    * Whole days the stock lasts at the pace of the last 30 days. null = no
    * stock known, or no sales in that time.
    */
   daysLeft: v.nullable(wholeNumberSchema),
});

export const offerSalesSchema = v.object({
   ...offerStockSchema.entries,
   units: wholeNumberSchema,
   /** Without delivery. */
   revenue: moneySchema,
   /** In the same part of the period before. */
   unitsBefore: wholeNumberSchema,
});

const byPeriod = <T extends v.GenericSchema>(schema: T) =>
   v.object({ today: schema, week: schema, month: schema });

/** What getAnalytics() of @wae/analytics gives. */
export const analyticsSchema = v.object({
   sales: byPeriod(periodSalesSchema),
   /** Today by hour, always 24 rows. */
   hours: v.pipe(
      v.array(
         v.object({
            ...totalsSchema.entries,
            hour: v.pipe(wholeNumberSchema, v.maxValue(23)),
         }),
      ),
      v.length(24),
   ),
   /** Every day from the first of last month to today, the oldest first. */
   days: v.array(
      v.object({
         ...totalsSchema.entries,
         day: daySchema,
         /** Orders with a refund entered that day. */
         refunded: wholeNumberSchema,
         /** Orders whose fulfillment has shippedAt that day. */
         sent: wholeNumberSchema,
      }),
   ),
   /** The last 14 days, today included, the oldest first. */
   recording: v.pipe(
      v.array(
         v.object({
            day: daySchema,
            /** Orders recorded that day. */
            orders: wholeNumberSchema,
            /**
             * The median from placedAt to recordedAt, in whole minutes. null =
             * none recorded.
             */
            minutes: v.nullable(v.pipe(v.number(), v.integer())),
         }),
      ),
      v.length(14),
   ),
   /** The 10 best sellers of each period. */
   offers: byPeriod(v.pipe(v.array(offerSalesSchema), v.maxLength(10))),
   /** Best sellers that are out of stock or running out. */
   lowStock: v.array(offerStockSchema),
   /** When the stock was last copied. null = never. */
   stockSyncedAt: v.nullable(v.date()),
   /**
    * 7 weekdays, Monday first, of 24 hours each: sales of the last 28 whole
    * days, today left out.
    */
   ordersByHour: v.pipe(
      v.array(v.pipe(v.array(wholeNumberSchema), v.length(24))),
      v.length(7),
   ),
   /** Sales of this month by delivery method, the most used first. */
   deliveries: v.array(v.object({ name: v.string(), orders: wholeNumberSchema })),
});

export type Totals = v.InferOutput<typeof totalsSchema>;
export type PeriodSales = v.InferOutput<typeof periodSalesSchema>;
export type OfferStock = v.InferOutput<typeof offerStockSchema>;
export type OfferSales = v.InferOutput<typeof offerSalesSchema>;
export type Analytics = v.InferOutput<typeof analyticsSchema>;
