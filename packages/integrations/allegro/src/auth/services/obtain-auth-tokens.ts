import { store, User } from '../../store/store';
import jwt, { JwtPayload } from 'jsonwebtoken';
import * as v from 'valibot';
import { badDeviceCode, invalidReference } from '../../error';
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

export async function obtainAccessToken(
   userName: User['name'],
): Promise<string> {
   const {
      getUserByName,
      setRefreshToken,
      setAccessToken,
      markDeviceCodeAsUsed,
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
   }

   if (user.deviceCode && !user.deviceCode.used) {
      const {
         access_token: freshAccessToken,
         refresh_token: freshRefreshToken,
      } = await requestAuthTokens({
         clientId,
         clientSecret,
         deviceCode: user.deviceCode.value,
      });

      setAccessToken(user.name, freshAccessToken);
      setRefreshToken(user.name, freshRefreshToken);
      markDeviceCodeAsUsed(user.name);

      return freshAccessToken;
   }

   throw badDeviceCode();
}
