import type { User } from '../../store/store';
import { store } from '../../store/store';
import { badDeviceCode } from '../../error';
import { requestAuthTokens } from '../api/request-auth-tokens';
import { isTokenFresh, loginOfTokens } from '../utils/jwt';
import { isRefreshTokenRejected } from '../utils/allegro-answer';
import { canBeApproved } from '../utils/device-code';
import { saveTokens } from '../utils/save-tokens';
import type { SellerAccount } from '../utils/seller-account';
import { otherSeller, userAfterAnswer, userOf } from '../utils/seller-account';

/** The account has no tokens that work: only its seller can change that. */
function noAccess(
   { name, deviceCode }: User,
   cause?: Parameters<typeof badDeviceCode>[1],
) {
   return badDeviceCode(
      canBeApproved(deviceCode)
         ? `The account "${name}" waits for approval on Allegro.`
         : `The account "${name}" must be connected again.`,
      cause,
   );
}

/**
 * The access token someone else stored while a renewal waited for Allegro, or
 * null: another request renewed the tokens first, or a new code was approved.
 * It counts whatever Allegro answers: a code's tokens are newer than renewed ones.
 */
function storedMeanwhile(current: User, before: User): string | null {
   const { accessToken, refreshToken } = current;

   return refreshToken !== before.refreshToken && isTokenFresh(accessToken)
      ? accessToken
      : null;
}

/**
 * A token of the account's seller: the stored one, or a renewed one. Fails when
 * the account is another seller's now, or was replaced while Allegro answered:
 * the new one is left alone. It never sends a waiting code, which only
 * finishAuthorization() does.
 */
export async function obtainAccessToken(
   account: SellerAccount,
): Promise<string> {
   const { clearTokens, setAuthProblem, clientId, clientSecret } =
      store.getState();
   const user = userOf(account);

   if (user.accessToken && isTokenFresh(user.accessToken)) {
      return user.accessToken;
   }

   if (!user.refreshToken || !isTokenFresh(user.refreshToken)) {
      throw noAccess(user);
   }

   try {
      const tokens = await requestAuthTokens({
         clientId,
         clientSecret,
         refreshToken: user.refreshToken,
      });

      const stored = storedMeanwhile(userAfterAnswer(account, user), user);

      if (stored) {
         return stored;
      }

      const renewedFor = loginOfTokens(
         tokens.access_token,
         tokens.refresh_token,
      );

      // Checked before saving, so that another seller's never get into the account.
      if (renewedFor !== null && renewedFor !== account.allegroLogin) {
         throw otherSeller(account);
      }

      saveTokens(user.name, tokens);

      return tokens.access_token;
   } catch (error) {
      if (!isRefreshTokenRejected(error)) {
         throw error;
      }

      const current = userAfterAnswer(account, user);
      const stored = storedMeanwhile(current, user);

      if (stored) {
         return stored;
      }

      // The tokens are dead even though they have not expired by date. Without
      // clearing them, every call would send the same refresh token again.
      clearTokens(user.name);
      setAuthProblem(user.name, 'TOKENS_REVOKED');

      throw noAccess(current, error);
   }
}
