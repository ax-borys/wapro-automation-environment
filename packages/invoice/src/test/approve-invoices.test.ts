import { db, invoicesTable } from '@wae/db';
import { newId } from '@wae/lib';
import { seedChannel, seedOrder, servicesWithoutSchema } from '@wae/test';
import * as invoicePackage from '../index';
import { approveInvoices } from '../index';

let channelId = '';

beforeEach(async () => {
   channelId = (await seedChannel()).id;
});

const orderFor = async (
   externalId: string,
   requiredDocumentType: 'INVOICE' | 'RECEIPT' = 'INVOICE',
) => (await seedOrder(channelId, { externalId, requiredDocumentType })).id;

const approve = (...input: Parameters<typeof approveInvoices>[1]) =>
   db.transaction((tx) => approveInvoices(tx, input));

describe('approveInvoices()', () => {
   it('links the invoice, and gives the same one when repeated', async () => {
      const orderId = await orderFor('a');
      const invoices = await approve({ orderId, number: 'FV 1' });

      expect(invoices).toMatchObject([{ orderId, number: 'FV 1' }]);
      expect(await approve({ orderId, number: 'FV 1' })).toEqual(invoices);
   });

   it('refuses another invoice for the order, and another order for it', async () => {
      const orderId = await orderFor('a');
      await approve({ orderId, number: 'FV 1' });

      await expect(approve({ orderId, number: 'FV 2' })).rejects.toThrow(
         'already has invoice FV 1',
      );
      await expect(
         approve({ orderId: await orderFor('b'), number: 'FV 1' }),
      ).rejects.toThrow('belongs to another order');
   });

   it('refuses an order that needs a receipt, and an unknown one', async () => {
      await expect(
         approve({ orderId: await orderFor('a', 'RECEIPT'), number: 'FV 1' }),
      ).rejects.toThrow('needs a receipt');
      await expect(
         approve({ orderId: newId(), number: 'FV 1' }),
      ).rejects.toThrow('no order');
   });

   it('links none when WAPRO misses one of them', async () => {
      const first = await orderFor('a');
      const second = await orderFor('b');

      await expect(
         approve(
            { orderId: first, number: 'FV 1' },
            { orderId: second, number: 'X 2' },
         ),
      ).rejects.toThrow('no invoice X 2 in WAPRO');
      expect(await db.select().from(invoicesTable)).toEqual([]);
   });
});

it('exports an input schema for every service', () => {
   expect(servicesWithoutSchema(invoicePackage)).toEqual([]);
});
