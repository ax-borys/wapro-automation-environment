import { eq, inArray, sql } from 'drizzle-orm';
import { formatGrosze, toIsoDate } from '@wae/lib';
import * as v from 'valibot';
import type { Tx } from '../db';
import { askWapro } from '../db';
import { productsTable, tradeDocumentsTable, unitsTable } from '../db/schema';
import { errorOccured } from '../errors';
import { describeWaproError } from '../errors/describe-wapro-error';
import { writeReceiptNote } from '../utils/receipt-note';
import { callWaproApi } from './call-wapro-api';
import { findReceipt, RECEIPT_TYPE } from './find-receipt';

export type ReceiptPosition = {
   productId: number;
   quantity: number;
   priceNetto: number;
   priceBrutto: number;
   vatCode: '23' | '8' | '0';
};

export type ReceiptInput = {
   /** Ours. It goes into the receipt's notes, to find the receipt by. */
   orderId: string;
   /** For staff, who know the order by it. */
   channelOrderId: string;
   companyId: number;
   bankAccountNumber: number;
   counterPartyId: number;
   userId: number;
   paymentDeadline: Date;
   paymentFormat: 'przelew' | 'gotówka' | 'pobranie' | 'przedpłata';
   pricingType: 'Brutto' | 'Netto';
   stockId: number;
   positions: Array<ReceiptPosition>;
};

/** The numbers WAPRO gave the receipts, by their orders' ids. */
export type ReceiptNumbers = ReadonlyMap<ReceiptInput['orderId'], string>;

const settingsSchema = v.object({
   recordset: v.pipe(
      v.array(
         v.object({
            typeId: v.pipe(v.union([v.number(), v.string()]), v.toNumber()),
            place: v.nullable(v.string()),
            employeeId: v.pipe(v.union([v.number(), v.string()]), v.toNumber()),
            today: v.pipe(v.string(), v.isoDate()),
         }),
      ),
      v.nonEmpty(`WAPRO has no document type ${RECEIPT_TYPE}.`),
   ),
});

/** What WAPRO's own window fills in by itself. The day is the server's. */
async function getSettings(
   tx: Tx,
   { companyId, userId }: Pick<ReceiptInput, 'companyId' | 'userId'>,
) {
   const response = await tx.execute(sql`
      SELECT ID_TYPU AS typeId,
         dbo.AP_Func_PobierzParamKonf('s', ${companyId}, 'MiejWystFak/Rach', ${companyId}) AS place,
         ISNULL((
            SELECT MAX(ID_PRACOWNIKA) FROM dbo.PRACOWNIK
            WHERE ID_UZYTKOWNIKA = ${userId} AND ID_FIRMY = ${companyId}
         ), 0) AS employeeId,
         CONVERT(CHAR(10), GETDATE(), 23) AS today
      FROM dbo.TYP_DOKUMENTU_HANDLOWEGO
      WHERE SYGNATURA = ${RECEIPT_TYPE} AND ID_FIRMY = ${companyId}
   `);

   return v.parse(settingsSchema, response).recordset[0];
}

/** Left out, WAPRO would save nulls, unlike in its own receipts. */
const NO_CUSTOMS_DATA = {
   Excise: false,
   NetWeight: 0,
   CnCode: '',
   CountryCode: '',
   CountryOrginCode: '',
   TransportCode: '',
   TransactionCode: '',
   DeliveryCode: '',
   IntrastaCustomerId: '',
};

const createdSchema = v.pipe(
   v.string(),
   v.parseJson(),
   v.object({ Id: v.number() }),
);

async function createReceipt(
   tx: Tx,
   receipt: ReceiptInput,
   settings: Awaited<ReturnType<typeof getSettings>>,
   units: ReadonlyMap<number, string>,
): Promise<number> {
   const { today } = settings;
   const document = {
      DocumentTypeId: settings.typeId,
      // WAPRO gives the number when it approves the receipt.
      InvoiceDocumentNumber: '<auto>',
      DateOfInvoiceDocument: today,
      DateOfSell: today,
      DateOfReceived: today,
      DateOfRegistration: today,
      DateOfPayment: toIsoDate(receipt.paymentDeadline),
      PaymentFormName: receipt.paymentFormat,
      CustomerId: receipt.counterPartyId,
      PayerId: receipt.counterPartyId,
      EmployeeId: settings.employeeId,
      BankAccountId: receipt.bankAccountNumber,
      DocumentCreationPlace: settings.place ?? '',
      SumBy: receipt.pricingType,
      Remarks: writeReceiptNote(receipt),
      PickedUpBy: '',
      DiscountMarkup: 0,
      // Left out, these would be empty in WAPRO, unlike in its own receipts.
      CurrencyFactor: 0,
      IsCurrencyDocument: false,
      IsDocCurrencyDomestic: false,
      IsAdvancePaymentDeferred: false,
      IsSmallTaxpayer: false,
      IsCheckoutMethod: false,
      IsGroupPositions: false,
      IsInner: false,
      IsSimplified: false,
      IsOpposite: false,
      IsMargin: false,
   };

   const { Id: id } = v.parse(
      createdSchema,
      await callWaproApi(tx, 'addHeader', receipt, document),
   );

   for (const position of receipt.positions) {
      const unit = units.get(position.productId);

      if (unit === undefined) {
         throw errorOccured(
            'CONFLICT',
            `WAPRO has no product #${position.productId}, needed for order ` +
               `${receipt.channelOrderId}.`,
         );
      }

      await callWaproApi(tx, 'addPosition', receipt, {
         InvoiceDocumentId: id,
         DocumentDate: today,
         CustomerId: receipt.counterPartyId,
         SumBy: receipt.pricingType,
         ProductId: position.productId,
         Amount: position.quantity,
         Unit: unit,
         Factor: 1,
         PriceNet: position.priceNetto,
         PriceGross: position.priceBrutto,
         TaxCode: position.vatCode,
         // As when staff type a price: it isn't the price list's.
         PriceIdentificator: 'm',
         Discount: 0,
         Description: '',
         ...NO_CUSTOMS_DATA,
      });
   }

   await callWaproApi(tx, 'accept', receipt, {
      ...document,
      InvoiceDocumentId: id,
      // The payment is settled in WAPRO later.
      CurrentPayment: 0,
      AdvancePayment: 0,
   });

   return id;
}

const totalOf = (positions: Array<ReceiptPosition>) =>
   positions.reduce(
      (total, { priceBrutto, quantity }) =>
         total + Math.round(priceBrutto * 100) * quantity,
      0,
   );

async function recordReceipt(
   tx: Tx,
   receipt: ReceiptInput,
   units: ReadonlyMap<number, string>,
): Promise<string> {
   const settings = await getSettings(tx, receipt);
   const total = totalOf(receipt.positions);
   const existing = await findReceipt(tx, receipt.companyId, {
      ...receipt,
      total,
   });

   if (existing !== null) {
      return existing;
   }

   const id = await createReceipt(tx, receipt, settings, units);
   const [created] = await tx
      .select({
         number: tradeDocumentsTable.number,
         total: tradeDocumentsTable.total,
      })
      .from(tradeDocumentsTable)
      .where(eq(tradeDocumentsTable.id, id));

   if (!created?.number) {
      throw errorOccured(
         'CONFLICT',
         `WAPRO gave the receipt for order ${receipt.channelOrderId} no number.`,
      );
   }

   // WAPRO has discounts and price settings of its own.
   const createdTotal = Math.round(created.total * 100);

   if (createdTotal !== total) {
      throw errorOccured(
         'CONFLICT',
         `WAPRO made the receipt for order ${receipt.channelOrderId} for ` +
            `${formatGrosze(createdTotal)} instead of ${formatGrosze(total)}.`,
      );
   }

   return created.number;
}

async function getUnits(
   tx: Tx,
   receipts: Array<ReceiptInput>,
): Promise<Map<number, string>> {
   const productIds = receipts.flatMap(({ positions }) =>
      positions.map(({ productId }) => productId),
   );
   const units = await tx
      .select({ productId: productsTable.id, unit: unitsTable.name })
      .from(productsTable)
      .innerJoin(unitsTable, eq(unitsTable.id, productsTable.unitId))
      .where(inArray(productsTable.id, [...new Set(productIds)]));

   return new Map(units.map(({ productId, unit }) => [productId, unit]));
}

/**
 * Creates the receipts in WAPRO, all or none, and hands their numbers to
 * `save` before WAPRO commits: when saving fails, WAPRO rolls back too. A
 * receipt WAPRO already has for the same order is used, not created again. So
 * staff can simply try again when WAPRO stopped answering halfway.
 */
export async function recordReceipts<T>(
   receipts: Array<ReceiptInput>,
   save: (numbers: ReceiptNumbers) => Promise<T>,
): Promise<T> {
   // Undoing a lost transaction fails too, and would hide what went wrong.
   const reasons: Array<unknown> = [];

   const work = async (tx: Tx) => {
      try {
         const units = await getUnits(tx, receipts);
         const numbers = new Map<string, string>();

         for (const receipt of receipts) {
            numbers.set(
               receipt.orderId,
               await recordReceipt(tx, receipt, units),
            );
         }

         return await save(numbers);
      } catch (error) {
         reasons.push(error);
         throw error;
      }
   };

   try {
      return await askWapro(async (db) => {
         try {
            return await db.transaction(work);
         } catch (error) {
            throw reasons[0] ?? error;
         }
      });
   } catch (error) {
      const message = describeWaproError(error);

      if (message === null) {
         throw error;
      }

      console.error(error);
      throw errorOccured('CONFLICT', message);
   }
}
