import { store, User } from '../../store/store';
import jwt, { JwtPayload } from 'jsonwebtoken';
import * as v from 'valibot';
import { AllegroError, badDeviceCode, invalidReference } from '../../error';
import { requestAuthTokens } from '../api/request-auth-tokens';

type AllegroJwtPayload = JwtPayload & {
   iss: string;
   user_name: string;
   scope: string[];
   allegro_api: boolean;
   exp: number;
   client_id: string;
   jti: string;
};

export const allegroJwtPayloadSchema = v.object({
   iss: v.string(),
   user_name: v.string(),
   scope: v.array(v.string()),
   allegro_api: v.boolean(),
   exp: v.pipe(v.number(), v.integer()),
   client_id: v.string(),
   jti: v.string(),
}) satisfies v.GenericSchema<AllegroJwtPayload>;

const safeValidateJWT = (token: string): boolean => {
   const payload: JwtPayload | null = jwt.decode(token, { json: true });

   if (!payload) return false;

   try {
      const validPayload = v.parse(allegroJwtPayloadSchema, payload);
      const isFresh = validPayload.exp * 1000 >= Date.now();

      return isFresh;
   } catch (error) {
      console.error('Error during validating JWT: ', JSON.stringify(error));
      return false;
   }
};

/** Allegro's status and OAuth error name, when the request reached Allegro. */
function allegroAnswer(error: unknown) {
   if (
      !(error instanceof AllegroError) ||
      !(error.cause instanceof AllegroError)
   ) {
      return null;
   }

   const { originalStatus, body } = error.cause.details ?? {};
   const errorName =
      typeof body === 'object' && body !== null && 'error' in body
         ? String(body.error)
         : undefined;

   return { status: originalStatus, errorName };
}

/**
 * True when Allegro will never accept this refresh token again: it answers 400
 * (`invalid_grant`) once the seller removed the app link, changed the password,
 * logged out everywhere, or the token was already used. Network errors, 5xx and
 * wrong client credentials (401) are not about the token, so it is kept for them.
 */
function isRefreshTokenRejected(error: unknown): boolean {
   return allegroAnswer(error)?.status === 400;
}

// Allegro answers 400 with one of these while the seller has not confirmed the code yet.
// The code is still valid, so the next call may try it again.
const DEVICE_CODE_STILL_PENDING = ['authorization_pending', 'slow_down'];

/**
 * True when Allegro will never accept this device code: the seller refused
 * (`access_denied`), it is wrong or already used (`Invalid device code`), or it expired.
 * Network errors and 5xx answers are not a rejection, so the code is kept for them.
 */
function isDeviceCodeRejected(error: unknown): boolean {
   const answer = allegroAnswer(error);

   return (
      answer?.status === 400 &&
      !DEVICE_CODE_STILL_PENDING.includes(String(answer.errorName))
   );
}

export async function obtainAccessToken(
   userName: User['name'],
): Promise<string> {
   const {
      getUserByName,
      setRefreshToken,
      setAccessToken,
      markDeviceCodeAsUsed,
      clearTokens,
      clientId,
      clientSecret,
   } = store.getState();

   const user = getUserByName(userName);

   if (!user) {
      throw invalidReference(`${userName} does not exist`);
   }

   if (user.accessToken && safeValidateJWT(user.accessToken)) {
      return user.accessToken;
   }

   if (user.refreshToken && safeValidateJWT(user.refreshToken)) {
      try {
         const {
            access_token: freshAccessToken,
            refresh_token: freshRefreshToken,
         } = await requestAuthTokens({
            clientId,
            clientSecret,
            refreshToken: user.refreshToken,
         });

         setAccessToken(user.name, freshAccessToken);
         setRefreshToken(user.name, freshRefreshToken);

         return freshAccessToken;
      } catch (error) {
         if (!isRefreshTokenRejected(error)) throw error;

         // The tokens are dead even though they have not expired by date. Without
         // clearing them, every call would send the same refresh token again.
         clearTokens(user.name);

         if (!user.deviceCode || user.deviceCode.used) {
            throw badDeviceCode(
               `Allegro rejected the refresh token of ${user.name}. The account must be authorized again.`,
               error as AllegroError,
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
         if (!isDeviceCodeRejected(error)) throw error;

         // Without this the dead code would be sent again on every call.
         markDeviceCodeAsUsed(user.name);

         throw badDeviceCode(
            `Allegro rejected the device code of ${user.name}. The account must be authorized again.`,
            error as AllegroError,
         );
      }

      const {
         access_token: freshAccessToken,
         refresh_token: freshRefreshToken,
      } = tokens;

      setAccessToken(user.name, freshAccessToken);
      setRefreshToken(user.name, freshRefreshToken);
      markDeviceCodeAsUsed(user.name);

      return freshAccessToken;
   }

   throw badDeviceCode();
}
