import * as v from 'valibot';
import { AllegroError } from '../../error';
import type { AuthProblem } from '../../store/store';

/** OAuth error body (RFC 6749 §5.2); other fields are ignored. */
const oauthErrorSchema = v.object({ error: v.string() });

/** Allegro's status and OAuth error name, when the request reached Allegro. */
export function allegroAnswer(error: unknown) {
   if (
      !(error instanceof AllegroError) ||
      !(error.cause instanceof AllegroError)
   ) {
      return null;
   }

   const { originalStatus, body } = error.cause.details ?? {};
   const parsed = v.safeParse(oauthErrorSchema, body);
   const errorName = parsed.success ? parsed.output.error : undefined;

   return { status: originalStatus, errorName };
}

/** The seller has not confirmed the device code yet; it is still valid. */
export const isAuthorizationPending = (error: unknown) => {
   const answer = allegroAnswer(error);
   return (
      answer?.status === 400 && answer.errorName === 'authorization_pending'
   );
};

/** Allegro asks to poll less often (RFC 8628: add 5 seconds to the interval). */
export const isSlowDown = (error: unknown) => {
   const answer = allegroAnswer(error);
   return answer?.status === 400 && answer.errorName === 'slow_down';
};

/**
 * True when Allegro will never accept this refresh token again: it answers 400
 * (`invalid_grant`) once the seller removed the app link, changed the password,
 * logged out everywhere, or the token was already used. Network errors, 5xx and
 * wrong client credentials (401) are not about the token, so it is kept for them.
 */
export function isRefreshTokenRejected(error: unknown): error is AllegroError {
   return error instanceof AllegroError && allegroAnswer(error)?.status === 400;
}

/**
 * True when Allegro will never accept this device code: the seller refused
 * (`access_denied`), it is wrong or already used (`Invalid device code`), or it expired.
 * Network errors and 5xx answers are not a rejection, so the code is kept for them.
 */
export function isDeviceCodeRejected(error: unknown): error is AllegroError {
   return (
      error instanceof AllegroError &&
      allegroAnswer(error)?.status === 400 &&
      !isAuthorizationPending(error) &&
      !isSlowDown(error)
   );
}

/** Why a rejected device code can't be used, for showing to people. */
export function deviceCodeProblem(error: unknown): AuthProblem {
   switch (allegroAnswer(error)?.errorName) {
      case 'access_denied':
         return 'ACCESS_DENIED';
      case 'expired_token':
         return 'CODE_EXPIRED';
      default:
         return 'CODE_REJECTED';
   }
}
