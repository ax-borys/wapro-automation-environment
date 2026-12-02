import { recipientsTable } from '@wae/db';
import { compareRecipient, createObtainEntities } from '@wae/kernel';
import { recipientInputSchema, recipientSchema, Tx } from '@wae/types';
import { eq } from 'drizzle-orm';
import * as v from 'valibot';

export const obtainRecipientInputSchema = recipientInputSchema;
export const obtainRecipientReturnSchema = recipientSchema;

type ObtainRecipientOutput = v.InferOutput<typeof obtainRecipientInputSchema>;
type ObtainRecipientReturnOutput = v.InferOutput<
   typeof obtainRecipientReturnSchema
>;

export const obtainRecipients: (
   tx: Tx,
   recipientsInput: ObtainRecipientOutput[],
) => Promise<ObtainRecipientReturnOutput[]> = createObtainEntities({
   table: recipientsTable,
   equal: (table, recipient) => eq(table.addressId, recipient.addressId),
   schema: obtainRecipientInputSchema,
   returnSchema: obtainRecipientReturnSchema,
   compare: compareRecipient,
   transform: (recipient, recipientInput) => ({
      ...recipient,
      clientTag: recipientInput.clientTag ?? null,
   }),
});
