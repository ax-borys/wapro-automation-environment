import { recipientsTable } from '@wae/db';
import { createObtainEntities } from '@wae/kernel';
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
   compare: (recipient1, recipient2) =>
      recipient1.addressId === recipient2.addressId &&
      recipient1.email === recipient2.email &&
      recipient1.phoneNumber === recipient2.phoneNumber &&
      recipient1.firstName === recipient2.firstName &&
      recipient1.lastName === recipient2.lastName &&
      recipient1.companyName === recipient2.companyName,
   transform: (recipient, recipientInput) => ({
      ...recipient,
      clientTag: recipientInput.clientTag ?? null,
   }),
});
