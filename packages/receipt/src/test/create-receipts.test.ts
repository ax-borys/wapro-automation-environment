import {
   db,
   itemsTable,
   positionsTable,
   receiptsTable,
} from '@wae/db';
import { newId } from '@wae/lib';
import {
   seedChannel,
   seedOffer,
   seedOrder,
   seedProduct,
   servicesWithoutSchema,
} from '@wae/test';
import * as wapro from '@wae/wapro';
import * as v from 'valibot';
import * as receiptPackage from '../index';
import {
   createReceipts,
   createReceiptsInputSchema,
   updateFiscalNumber,
} from '../index';

vi.mock('@wae/wapro', { spy: true });

const config = {
   companyId: 1,
   bankAccountNumber: 3,
   userId: 4,
   counterPartyId: 5,
   stockId: 6,
};

type OrderOverrides = Parameters<typeof seedOrder>[1];

let channelId = '';
let offerId = '';

beforeEach(async () => {
   vi.mocked(wapro.recordReceipts).mockClear();
   vi.mocked(wapro.checkReceipt).mockClear();
   channelId = (await seedChannel()).id;
   offerId = (await seedOffer(channelId)).id;
   const product = await seedProduct({ externalId: '77' });
   await db
      .insert(itemsTable)
      .values({ offerId, productId: product.id, quantity: 1 });
});

/** An order of one piece for 1.00. */
async function orderFor(externalId: string, overrides: OrderOverrides = {}) {
   const order = await seedOrder(channelId, { externalId, ...overrides });
   await db.insert(positionsTable).values({
      id: newId(),
      orderId: order.id,
      kind: 'PRODUCT',
      offerId,
      title: 'Mug',
      quantity: 1,
      unitPrice: 100,
   });

   return order.id;
}

const create = (...input: Parameters<typeof createReceipts>[1]) =>
   db.transaction((tx) => createReceipts(tx, input, config));

const saved = () => db.select().from(receiptsTable);

describe('createReceipts()', () => {
   it('creates them in WAPRO and saves their numbers', async () => {
      const first = await orderFor('a');
      const second = await orderFor('b', { paymentType: 'POSTPAID' });

      const receipts = await create(
         { orderId: first, fiscalNumber: 'F1' },
         { orderId: second, fiscalNumber: 'F2' },
      );

      expect(vi.mocked(wapro.recordReceipts).mock.calls[0][0]).toMatchObject([
         {
            ...config,
            orderId: first,
            channelOrderId: 'a',
            paymentFormat: 'przedpłata',
            positions: [{ productId: 77, quantity: 1, priceBrutto: 1 }],
         },
         { orderId: second, paymentFormat: 'pobranie' },
      ]);
      expect(receipts).toMatchObject([
         {
            orderId: first,
            fiscalNumber: 'F1',
            number: expect.stringMatching(/^PR MOCK/),
         },
         { orderId: second, fiscalNumber: 'F2' },
      ]);
      expect(await saved()).toHaveLength(2);
   });

   it('gives the saved receipt for the same data, without asking WAPRO', async () => {
      const orderId = await orderFor('a');
      const [receipt] = await create({ orderId, fiscalNumber: 'F1' });

      expect(await create({ orderId, fiscalNumber: 'F1' })).toEqual([receipt]);
      expect(wapro.recordReceipts).toHaveBeenCalledTimes(1);
   });

   it('creates only the missing ones of a batch', async () => {
      const first = await orderFor('a');
      const second = await orderFor('b');
      await create({ orderId: first, fiscalNumber: 'F1' });

      expect(
         await create(
            { orderId: first, fiscalNumber: 'F1' },
            { orderId: second, fiscalNumber: 'F2' },
         ),
      ).toHaveLength(2);
      expect(
         vi.mocked(wapro.recordReceipts).mock.calls[1][0].map((r) => r.orderId),
      ).toEqual([second]);
   });

   it('refuses another fiscal number for the same order', async () => {
      const orderId = await orderFor('a');
      await create({ orderId, fiscalNumber: 'F1' });

      await expect(create({ orderId, fiscalNumber: 'F2' })).rejects.toThrow(
         'with fiscal number F1',
      );
   });

   it("refuses another order's fiscal number before asking WAPRO", async () => {
      await create({ orderId: await orderFor('a'), fiscalNumber: 'F1' });
      const orderId = await orderFor('b');

      await expect(create({ orderId, fiscalNumber: 'F1' })).rejects.toThrow(
         'Fiscal number F1 belongs to receipt',
      );
      expect(wapro.recordReceipts).toHaveBeenCalledTimes(1);
   });

   it('refuses an order that needs an invoice', async () => {
      const orderId = await orderFor('a', { requiredDocumentType: 'INVOICE' });

      await expect(create({ orderId, fiscalNumber: 'F1' })).rejects.toThrow(
         'needs an invoice',
      );
   });

   it('creates nothing when one order cannot get a receipt', async () => {
      const good = await orderFor('a');
      const bad = await orderFor('b', { total: 500 });

      await expect(
         create(
            { orderId: good, fiscalNumber: 'F1' },
            { orderId: bad, fiscalNumber: 'F2' },
         ),
      ).rejects.toThrow('Order b costs 5');
      expect(wapro.recordReceipts).not.toHaveBeenCalled();
      expect(await saved()).toEqual([]);
   });

   it('uses the receipt WAPRO made when our database then failed', async () => {
      const input = [{ orderId: await orderFor('a'), fiscalNumber: 'F1' }];
      let lost = '';

      await expect(
         db.transaction(async (tx) => {
            [{ number: lost }] = await createReceipts(tx, input, config);
            throw new Error('Database is down');
         }),
      ).rejects.toThrow('Database is down');
      expect(await saved()).toEqual([]);

      expect(await create(...input)).toMatchObject([{ number: lost }]);
   });

   it('uses the receipt staff made, and creates the others', async () => {
      const byHand = await orderFor('a', { total: 500 });
      const other = await orderFor('b');
      const input = [
         { orderId: byHand, fiscalNumber: 'F1', number: 'P/1' },
         { orderId: other, fiscalNumber: 'F2' },
      ];
      const receipts = await create(...input);

      expect(receipts).toMatchObject([
         { orderId: byHand, number: 'P/1', fiscalNumber: 'F1' },
         { orderId: other, number: expect.stringMatching(/^PR MOCK/) },
      ]);
      // Its items cost 1.00: they don't matter, only the order's total does.
      expect(wapro.checkReceipt).toHaveBeenCalledWith(1, 'P/1', {
         orderId: byHand,
         channelOrderId: 'a',
         total: 500,
      });
      expect(await create(...input)).toHaveLength(2);
      expect(wapro.recordReceipts).toHaveBeenCalledTimes(1);
   });

   it('creates nothing in WAPRO when every receipt was made by staff', async () => {
      const orderId = await orderFor('a');
      await create({ orderId, fiscalNumber: 'F1', number: 'P/1' });

      expect(wapro.recordReceipts).not.toHaveBeenCalled();
      expect(
         await create({ orderId, fiscalNumber: 'F1', number: 'p/1' }),
      ).toMatchObject([{ number: 'P/1' }]);
      await expect(
         create({ orderId, fiscalNumber: 'F1', number: 'P/2' }),
      ).rejects.toThrow('already has receipt P/1');
   });

   it("refuses another order's receipt, and one WAPRO doesn't have", async () => {
      const orderId = await orderFor('b');
      await create({
         orderId: await orderFor('a'),
         fiscalNumber: 'F1',
         number: 'P/1',
      });

      await expect(
         create({ orderId, fiscalNumber: 'F2', number: 'P/1' }),
      ).rejects.toThrow('Receipt P/1 belongs to order a');
      await expect(
         create({ orderId, fiscalNumber: 'F2', number: 'X' }),
      ).rejects.toThrow('no receipt X in WAPRO');
      expect(await saved()).toHaveLength(1);
   });

   it('keeps nothing when WAPRO refuses', async () => {
      vi.mocked(wapro.recordReceipts).mockRejectedValueOnce(
         new Error('No stock'),
      );
      const orderId = await orderFor('a');

      await expect(create({ orderId, fiscalNumber: 'F1' })).rejects.toThrow(
         'No stock',
      );
      expect(await saved()).toEqual([]);
   });
});

describe('createReceiptsInputSchema', () => {
   const valid = { orderId: newId(), fiscalNumber: 'F1' };

   it.each([
      ['an empty batch', []],
      ['a blank fiscal number', [{ ...valid, fiscalNumber: ' ' }]],
      ['the same order twice', [valid, { ...valid, fiscalNumber: 'F2' }]],
      ['the same number twice', [valid, { ...valid, orderId: newId() }]],
      ['a blank receipt number', [{ ...valid, number: ' ' }]],
      [
         'the same receipt twice',
         [
            { ...valid, number: 'P/1' },
            { orderId: newId(), fiscalNumber: 'F2', number: 'p/1' },
         ],
      ],
   ])('refuses %s', (_, input) => {
      expect(v.is(createReceiptsInputSchema, input)).toBe(false);
   });
});

const update = (id: string, fiscalNumber: string) =>
   db.transaction((tx) => updateFiscalNumber(tx, { id, fiscalNumber }));

describe('updateFiscalNumber()', () => {
   it('changes it, also to the same one', async () => {
      const orderId = await orderFor('a');
      const [{ id }] = await create({ orderId, fiscalNumber: 'F1' });

      expect(await update(id, 'F2')).toMatchObject({ fiscalNumber: 'F2' });
      expect(await update(id, 'F2')).toMatchObject({ fiscalNumber: 'F2' });
   });

   it("refuses another receipt's number, and an unknown receipt", async () => {
      await create({ orderId: await orderFor('a'), fiscalNumber: 'F1' });
      const [{ id }] = await create({
         orderId: await orderFor('b'),
         fiscalNumber: 'F2',
      });

      await expect(update(id, 'F1')).rejects.toThrow('belongs to receipt');
      await expect(update(newId(), 'F3')).rejects.toThrow('no receipt');
   });
});

it('exports an input schema for every service', () => {
   expect(servicesWithoutSchema(receiptPackage)).toEqual([]);
});
