import * as v from 'valibot';
import { fetchWithValidation } from '../../core';
import { errorOccured } from '../../error';

const allegroApiErrorSchema = v.object({
   error: v.union([v.picklist(['Invalid device code']), v.string()]),
   error_description: v.nullish(v.string()),
});

const allegroApiRefreshTokenResponseSchema = v.object({
   access_token: v.string(),
   token_type: v.string(),
   refresh_token: v.string(),
   expires_in: v.number(),
   jti: v.string(),
});

export type AllegroApiRefreshTokenResponse = v.InferOutput<
   typeof allegroApiRefreshTokenResponseSchema
>;

export async function requestAuthTokens({
   refreshToken,
   clientId,
   clientSecret,
   deviceCode,
}: {
   refreshToken?: string;
   clientId: string;
   clientSecret: string;
   deviceCode?: string;
}): Promise<AllegroApiRefreshTokenResponse> {
   if (!refreshToken && !deviceCode) {
      throw errorOccured(
         'VALIDATION',
         'Either refreshToken or deviceCode must be provided',
      );
   }

   const request = new Request(`https://allegro.pl/auth/oauth/token`, {
      method: 'POST',
      headers: {
         Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
         'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams(
         refreshToken
            ? {
                 grant_type: 'refresh_token',
                 refresh_token: refreshToken,
              }
            : {
                 grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
                 device_code: deviceCode!,
              },
      ),
   });

   const result = await fetchWithValidation(
      allegroApiRefreshTokenResponseSchema,
      allegroApiErrorSchema,
      request,
      'Failed to obtain auth tokens.',
   );

   return result;
}
