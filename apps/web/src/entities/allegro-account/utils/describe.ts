import * as v from 'valibot';
import type { AllegroAccountProblem, AllegroAccountStatus } from '../types';

export const STATUS_LABEL: Record<AllegroAccountStatus, string> = {
   CONNECTED: 'Connected',
   AUTHORIZATION_PENDING: 'Waiting for approval',
   REAUTHORIZATION_REQUIRED: 'Needs reconnecting',
};

/** Why an account must be reconnected, in words for the person using the app. */
export const PROBLEM_MESSAGE: Record<AllegroAccountProblem, string> = {
   ACCESS_DENIED: 'Access was refused on Allegro.',
   CODE_REJECTED: 'Allegro didn’t accept the approval code.',
   CODE_EXPIRED: 'The approval code expired before access was approved.',
   TOKENS_REVOKED:
      'Allegro withdrew access: the app was unlinked, or the password was changed.',
   TOKENS_EXPIRED: 'Access expired after a long time without use.',
   NOT_AUTHORIZED: 'Access was never approved.',
};

/** "9:41" left until `iso`, or null once it has passed. */
export function timeLeft(iso: string | null, now: number): string | null {
   if (!iso) return null;

   const seconds = Math.floor((new Date(iso).getTime() - now) / 1000);

   if (seconds <= 0) return null;

   const minutes = Math.floor(seconds / 60);

   return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

/** The parts of an API error that carry a message for the user. */
const apiErrorMessageSchema = v.object({
   message: v.string(),
   details: v.optional(
      v.object({
         issues: v.optional(v.array(v.object({ message: v.string() }))),
      }),
   ),
});

/**
 * The message to show for an API error. A validation error carries a generic
 * message, so the first issue's (e.g. which characters a name may use) wins.
 */
export function errorMessage(error: unknown, fallback: string): string {
   const parsed = v.safeParse(apiErrorMessageSchema, error);

   if (!parsed.success) return fallback;

   const { message, details } = parsed.output;

   return details?.issues?.[0]?.message || message || fallback;
}
