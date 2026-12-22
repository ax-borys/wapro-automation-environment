import { describe, expect, it } from 'vitest';
import * as v from 'valibot';
import { fulfillmentSchema, orderSchema, paymentSchema } from '../index';

describe('statuses', () => {
   // The lists live in @wae/db; drizzle must carry them over to the schemas.
   it.each([
      ['order', orderSchema.entries.status, 'RECORDED', 'PROCESSING'],
      ['order', orderSchema.entries.status, 'REFUNDED', 'SHIPPED'],
      // Refunds are in their own table.
      ['payment', paymentSchema.entries.status, 'PAID', 'REFUNDED'],
      ['fulfillment', fulfillmentSchema.entries.status, 'SHIPPED', 'SENT'],
   ])('accepts only known %s statuses', (_, schema, known, unknown) => {
      expect(v.is(schema, known)).toBe(true);
      expect(v.is(schema, unknown)).toBe(false);
   });
});
