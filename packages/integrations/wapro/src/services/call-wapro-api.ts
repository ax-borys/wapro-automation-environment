import type { SQL } from 'drizzle-orm';
import { sql } from 'drizzle-orm';
import * as v from 'valibot';
import type { Tx } from '../db';

/** WAPRO's own API, each procedure with the parameters only it has. */
const PROCEDURES = {
   addHeader: sql.raw(
      'dbo.Api_InvoiceDocumentHeaderAdd @result = @result OUTPUT',
   ),
   addPosition: sql.raw(
      "dbo.Api_InvoiceDocumentPositionAdd @language = 'PL', " +
         '@result = @result OUTPUT',
   ),
   accept: sql.raw("dbo.Api_InvoiceDocumentAccept @language = 'PL'"),
} satisfies Record<string, SQL>;

/** For whom WAPRO does it. It checks the user's permissions. */
export type WaproContext = {
   companyId: number;
   stockId: number;
   userId: number;
};

const responseSchema = v.object({ recordsets: v.array(v.unknown()) });
const answerSchema = v.tuple([v.object({ result: v.nullable(v.string()) })]);

/**
 * Calls WAPRO's API and gives its answer as JSON text. A refused call rolls
 * back the whole transaction, and SQL Server then reports only that, so the
 * reason is raised as an error of its own; describeWaproError() reads it.
 */
export async function callWaproApi(
   tx: Tx,
   procedure: keyof typeof PROCEDURES,
   { companyId, stockId, userId }: WaproContext,
   data: Record<string, string | number | boolean>,
): Promise<string | null> {
   const response = await tx.execute(sql`
      DECLARE @result VARCHAR(MAX), @errorData VARCHAR(MAX), @reason NVARCHAR(2000);

      BEGIN TRY
         EXEC ${PROCEDURES[procedure]},
            @companyId = ${companyId},
            @warehouseId = ${stockId},
            @appUserId = ${userId},
            @data = ${JSON.stringify(data)},
            @errorData = @errorData OUTPUT;
      END TRY
      BEGIN CATCH
         SET @reason = ERROR_MESSAGE();
      END CATCH;

      IF @errorData IS NOT NULL
         SET @reason = COALESCE(JSON_VALUE(@errorData, '$.ErrorMessage'), @errorData);

      IF @reason IS NOT NULL
      BEGIN
         IF @@TRANCOUNT > 0 ROLLBACK;
         RAISERROR('%s', 16, 1, @reason);
      END;

      SELECT @result AS result;
   `);

   // Ours comes last: some procedures return tables of their own first.
   const { recordsets } = v.parse(responseSchema, response);

   return v.parse(answerSchema, recordsets.at(-1))[0].result;
}
