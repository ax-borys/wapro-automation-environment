import type { AllegroAccountProblem, AllegroAccountStatus } from '../types';

export const STATUS_LABEL: Record<AllegroAccountStatus, string> = {
   CONNECTED: 'Connected',
   AUTHORIZATION_PENDING: 'Waiting for approval',
   REAUTHORIZATION_REQUIRED: 'Needs reconnecting',
};

/** Why an account must be reconnected, in words for the person using the app. */
export const PROBLEM_MESSAGE: Record<AllegroAccountProblem, string> = {
   ACCESS_DENIED: 'Access was refused on Allegro.',
   OTHER_SELLER: 'Access was approved by a different Allegro seller.',
   CODE_REJECTED: 'Allegro didn’t accept the approval code.',
   CODE_EXPIRED: 'The approval code expired before access was approved.',
   TOKENS_REVOKED:
      'Allegro withdrew access: the app was unlinked, or the password was changed.',
   TOKENS_EXPIRED: 'Access expired after a long time without use.',
   NOT_AUTHORIZED: 'Access was never approved.',
};
