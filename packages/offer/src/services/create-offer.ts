import type { Offer } from '@wae/contract';
import { offerInputSchema } from '@wae/contract';
import type { Tx } from '@wae/db';
import { offersTable } from '@wae/db';
import { conflict } from '@wae/error';
import { compareOffer } from '@wae/kernel';
import { and, eq, or } from 'drizzle-orm';
import type * as v from 'valibot';

export const createOfferInputSchema = offerInputSchema;

export type CreateOfferInput = v.InferOutput<typeof createOfferInputSchema>;

/**
 * Creates an offer, or gives the saved one when the channel's offer exists
 * with the same data.
 */
export async function createOffer(
   tx: Tx,
   input: CreateOfferInput,
): Promise<Offer> {
   const [created] = await tx
      .insert(offersTable)
      .values(input)
      .onConflictDoNothing()
      .returning();

   if (created) {
      return created;
   }

   const [stored] = await tx
      .select()
      .from(offersTable)
      .where(
         or(
            eq(offersTable.id, input.id),
            and(
               eq(offersTable.channelId, input.channelId),
               eq(offersTable.externalId, input.externalId),
            ),
         ),
      );

   if (
      stored.channelId !== input.channelId ||
      stored.externalId !== input.externalId ||
      !compareOffer(input, stored)
   ) {
      throw conflict(
         `Offer ${input.externalId} exists already with different data.`,
      );
   }

   return stored;
}
