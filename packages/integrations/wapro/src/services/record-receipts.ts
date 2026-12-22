import { errorOccured } from '../errors';
import { describeWaproError } from '../errors/describe-wapro-error';
import { db } from '../db';
import { toWaproDate } from '../utils/to-wapro-date';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type ReceiptPosition = {
   productId: number;
   quantity: number;
   priceNetto: number;
   priceBrutto: number;
   vatCode: '23' | '8' | '0';
   discount: 0;
};

export type ReceiptInput = {
   /** Ours, to find the receipt's number by. */
   id: string;
   companyId: number;
   cashRegisterId: number;
   bankAccountNumber: number;
   counterPartyId: number;
   userId: number;
   deposit: number;
   paymentDeadline: Date;
   paymentFormat: 'przelew' | 'gotówka' | 'pobranie' | 'przedpłata';
   pricingType: 'Brutto' | 'Netto';
   stockId: number;
   positions: Array<ReceiptPosition>;
};

/** The numbers WAPRO gave the receipts, by their ids. */
export type ReceiptNumbers = ReadonlyMap<ReceiptInput['id'], string>;

async function recordReceipt(
   tx: Tx,
   {
      companyId,
      stockId,
      counterPartyId,
      userId,
      cashRegisterId,
      bankAccountNumber,
      pricingType,
      paymentFormat,
      paymentDeadline,
      deposit,
      positions,
   }: ReceiptInput,
): Promise<string> {
   const queryPositions = positions.map((p) => {
      return `(${p.productId},${p.quantity},${p.priceNetto},${p.priceBrutto},'${p.vatCode}', ${p.discount})`;
   });

   const receiptInfo = await tx.execute<Array<{ receiptNumber: string }>>(`
              DECLARE @poz dbo.TYP_POZYCJE_PARAGONU;
              INSERT INTO @poz (Id_Artykulu, Ilosc, Cena_Netto, Cena_Brutto, Kod_Vat, Rabat)
              VALUES ${queryPositions.join(',')};
              DECLARE @Numer  VARCHAR(30);
              DECLARE @IdDokH NUMERIC;

              EXEC dbo.MAGSRC_DodajParagon
                   @IdFirmy          = ${companyId},
                   @IdMagazynu       = ${stockId},
                   @IdKontrahenta    = ${counterPartyId},
                   @IdUzytkownika    = ${userId},
                   @IdKasy           = ${cashRegisterId},
                   @IdRachunku       = ${bankAccountNumber},
                   @SygnaturaTypuDok = 'PR',
                   @ObliczanieWg     = ${pricingType},
                   @FormaPlatnosci   = ${paymentFormat},
                   @TerminPlatnosci  = ${toWaproDate(paymentDeadline)},
                   @KwotaWplaty      = ${deposit}, 
                   @Pozycje          = @poz,
                   @NumerParagonu    = @Numer OUTPUT,
                   @IdDokHandlowego  = @IdDokH OUTPUT;

              SELECT @IdDokH AS handlDocId, @Numer AS receiptNumber;
      `);

   return receiptInfo.recordset[0].receiptNumber;
}

/**
 * Creates the receipts in WAPRO, all or none, and hands their numbers to
 * `save` before WAPRO commits: when saving fails, WAPRO rolls back too.
 */
export async function recordReceipts<T>(
   receipts: Array<ReceiptInput>,
   save: (numbers: ReceiptNumbers) => Promise<T>,
): Promise<T> {
   try {
      return await db.transaction(async (tx) => {
         const numbers = new Map<string, string>();

         for (const receipt of receipts) {
            numbers.set(receipt.id, await recordReceipt(tx, receipt));
         }

         return save(numbers);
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
