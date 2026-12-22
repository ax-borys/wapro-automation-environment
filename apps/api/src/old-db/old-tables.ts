import { DOCUMENT_TYPES, PAYMENT_TYPES } from '@wae/contract';
import type { Db } from '@wae/db';
import * as v from 'valibot';

const text = v.nullable(v.string());
const date = v.pipe(
   v.number(),
   v.transform((ms) => new Date(ms)),
);

const contact = {
   firstName: text,
   lastName: text,
   companyName: text,
   email: text,
   phoneNumber: text,
   street: text,
   postalCode: text,
   city: text,
   countryCode: text,
};

const contactColumns = `c.first_name firstName, c.last_name lastName,
   c.company_name companyName, c.email, c.phoneNumber, a.street,
   a.postal_code postalCode, a.city, a.country_tag countryCode`;

const orderSchema = v.object({
   id: v.number(),
   externalId: v.string(),
   status: v.string(),
   totalPaid: v.number(),
   paymentType: v.picklist(PAYMENT_TYPES),
   packages: v.number(),
   requiredDocumentType: v.picklist(DOCUMENT_TYPES),
   finishedAt: v.nullable(date),
   sourceUpdatedAt: date,
   createdAt: date,
   buyerNote: text,
   sellerNote: text,
   customerId: v.number(),
   recipientId: v.number(),
   deliveryId: v.number(),
});

const tables = {
   products: [
      'SELECT id, external_id externalId, source src, name, image_source imgSrc, tax, stock FROM products',
      v.object({
         id: v.number(),
         externalId: v.string(),
         src: v.string(),
         name: v.string(),
         imgSrc: text,
         tax: v.picklist([0, 8, 23]),
         stock: v.number(),
      }),
   ],
   offers: [
      'SELECT id, external_id externalId, title, image_source imgSrc, approved FROM offers',
      v.object({
         id: v.number(),
         externalId: v.string(),
         title: v.string(),
         imgSrc: v.string(),
         approved: v.pipe(v.number(), v.transform((flag) => flag !== 0)),
      }),
   ],
   items: [
      'SELECT offer_id offerId, product_id productId, quantity FROM items',
      v.object({
         offerId: v.number(),
         productId: v.number(),
         quantity: v.number(),
      }),
   ],
   positions: [
      'SELECT order_id orderId, offer_id offerId, title, image_source imgSrc, quantity, price FROM positions',
      v.object({
         orderId: v.number(),
         offerId: v.number(),
         title: v.string(),
         imgSrc: v.string(),
         quantity: v.number(),
         price: v.number(),
      }),
   ],
   customers: [
      `SELECT c.id, c.external_id externalId, ${contactColumns} FROM customers c LEFT JOIN addresses a ON a.id = c.addressId`,
      v.object({ id: v.number(), externalId: text, ...contact }),
   ],
   recipients: [
      `SELECT c.id, ${contactColumns} FROM recipients c LEFT JOIN addresses a ON a.id = c.addressId`,
      v.object({ id: v.number(), ...contact }),
   ],
   deliveries: [
      `SELECT d.id, point_id pointId, point_name name, point_description description,
         street, postal_code postalCode, city, country_tag countryCode
         FROM deliveries d JOIN addresses a ON a.id = d.addressId`,
      v.object({
         id: v.number(),
         pointId: text,
         name: text,
         description: text,
         street: v.string(),
         postalCode: v.string(),
         city: v.string(),
         countryCode: v.string(),
      }),
   ],
   receipts: [
      'SELECT order_id orderId, number, fiscal_number fiscalNumber, created_at createdAt FROM receipts',
      v.object({
         orderId: v.number(),
         number: v.string(),
         fiscalNumber: v.string(),
         createdAt: date,
      }),
   ],
   invoices: [
      'SELECT order_id orderId, number, created_at createdAt FROM invoices',
      v.object({ orderId: v.number(), number: v.string(), createdAt: date }),
   ],
} as const;

type Tables = typeof tables;
export type OldTables = {
   [Name in keyof Tables]: Array<v.InferOutput<Tables[Name][1]>>;
} & { orders: Array<v.InferOutput<typeof orderSchema>> };

/** The rows of the old database, checked. It's only read, never changed. */
export async function readOldTables(oldDb: Db): Promise<OldTables> {
   const read = async <Schema extends v.GenericSchema>(
      sql: string,
      schema: Schema,
   ) => {
      const { rows } = await oldDb.$client.execute(sql);
      return v.parse(v.array(schema), rows);
   };

   // The notes came with the last old migration, which may not have been run.
   const { rows: noteColumns } = await oldDb.$client.execute(
      "SELECT 1 FROM pragma_table_info('orders') WHERE name = 'buyer_note'",
   );
   const notes = noteColumns.length
      ? 'buyer_note buyerNote, seller_note sellerNote'
      : 'NULL buyerNote, NULL sellerNote';

   return {
      products: await read(...tables.products),
      offers: await read(...tables.offers),
      items: await read(...tables.items),
      positions: await read(...tables.positions),
      customers: await read(...tables.customers),
      recipients: await read(...tables.recipients),
      deliveries: await read(...tables.deliveries),
      receipts: await read(...tables.receipts),
      invoices: await read(...tables.invoices),
      orders: await read(
         `SELECT id, external_id externalId, status, total_paid totalPaid,
            payment_method paymentType, packages, requiredDocumentType,
            fulfilled_at finishedAt, prepared_at sourceUpdatedAt,
            created_at createdAt, ${notes}, customer_id customerId,
            recepient_id recipientId, delivery_id deliveryId FROM orders`,
         orderSchema,
      ),
   };
}
