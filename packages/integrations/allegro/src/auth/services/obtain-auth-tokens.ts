import type { User } from '../../store/store';
import { store } from '../../store/store';
import { badDeviceCode, invalidReference } from '../../error';
import { requestAuthTokens } from '../api/request-auth-tokens';
import { isTokenFresh } from '../utils/jwt';
import {
   deviceCodeProblem,
   isDeviceCodeRejected,
   isRefreshTokenRejected,
} from '../utils/allegro-answer';
import { rejectDeviceCode, saveApprovedTokens } from '../utils/device-code';
import { saveTokens } from '../utils/save-tokens';

/**
 * A fresh access token another call stored while this one waited for Allegro, or
 * null. Several requests (pending orders, the account page's checks) may use the
 * same refresh token or device code at once; Allegro accepts each only once, so the
 * slower one is refused although the account just got working tokens.
 */
function tokenStoredMeanwhile(userName: User['name']): string | null {
   const accessToken = store.getState().getUserByName(userName)?.accessToken;

   return accessToken && isTokenFresh(accessToken) ? accessToken : null;
}

export async function obtainAccessToken(
   userName: User['name'],
): Promise<string> {
   const {
      getUserByName,
      clearTokens,
      setAuthProblem,
      clientId,
      clientSecret,
   } = store.getState();

   const user = getUserByName(userName);

   if (!user) {
      throw invalidReference(`${userName} does not exist`);
   }

   if (user.accessToken && isTokenFresh(user.accessToken)) {
      return user.accessToken;
   }

   if (user.refreshToken && isTokenFresh(user.refreshToken)) {
      try {
         const tokens = await requestAuthTokens({
            clientId,
            clientSecret,
            refreshToken: user.refreshToken,
         });

         saveTokens(user.name, tokens);

         return tokens.access_token;
      } catch (error) {
         if (!isRefreshTokenRejected(error)) {
            throw error;
         }

         const stored = tokenStoredMeanwhile(user.name);
         if (stored) {
            return stored;
         }

         // The tokens are dead even though they have not expired by date. Without
         // clearing them, every call would send the same refresh token again.
         clearTokens(user.name);
         setAuthProblem(user.name, 'TOKENS_REVOKED');

         if (!user.deviceCode || user.deviceCode.used) {
            throw badDeviceCode(
               `Allegro rejected the refresh token of ${user.name}. The account must be authorized again.`,
               error,
            );
         }

         // A new device code is waiting: fall through and try it.
      }
   }

   if (user.deviceCode && !user.deviceCode.used) {
      let tokens: Awaited<ReturnType<typeof requestAuthTokens>>;

      try {
         tokens = await requestAuthTokens({
            clientId,
            clientSecret,
            deviceCode: user.deviceCode.value,
         });
      } catch (error) {
         if (!isDeviceCodeRejected(error)) {
            throw error;
         }

         const stored = tokenStoredMeanwhile(user.name);
         if (stored) {
            return stored;
         }

         // Without this the dead code would be sent again on every call.
         rejectDeviceCode(user.name, user.deviceCode, deviceCodeProblem(error));

         throw badDeviceCode(
            `Allegro rejected the device code of ${user.name}. The account must be authorized again.`,
            error,
         );
      }

      if (!saveApprovedTokens(user, user.deviceCode, tokens)) {
         throw badDeviceCode(
            `Another Allegro seller approved the device code of ${user.name}. The account must be authorized again.`,
         );
      }

      return tokens.access_token;
   }

   throw badDeviceCode();
}
