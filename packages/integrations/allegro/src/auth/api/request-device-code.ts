import * as v from 'valibot';
import { fetchWithValidation } from '../../core';

// Allegro's docs show "3600" and "5" as strings; accept plain numbers as well.
const secondsSchema = v.pipe(
   v.union([v.string(), v.number()]),
   v.transform(Number),
   v.number(),
   v.integer(),
   v.minValue(1),
);

const deviceCodeResponseSchema = v.object({
   user_code: v.string(),
   device_code: v.string(),
   expires_in: secondsSchema,
   interval: secondsSchema,
   verification_uri: v.string(),
   verification_uri_complete: v.string(),
});

const deviceCodeErrorResponseSchema = v.object({
   error: v.string(),
   error_description: v.nullish(v.string()),
});

type DeviceCodeResponse = v.InferOutput<typeof deviceCodeResponseSchema>;
type DeviceCodeErrorResponse = v.InferOutput<
   typeof deviceCodeErrorResponseSchema
>;

export async function requestDeviceCode({
   clientId,
   clientSecret,
   userAgent,
}: {
   clientId: string;
   clientSecret: string;
   userAgent: string;
}) {
   const request = new Request(
      `https://allegro.pl/auth/oauth/device?client_id=${clientId}`,
      {
         method: 'POST',
         headers: {
            Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
            'User-Agent': userAgent,
         },
      },
   );

   const result = await fetchWithValidation(
      deviceCodeResponseSchema,
      deviceCodeErrorResponseSchema,
      request,
      'Requesting device-code failed.',
   );

   return result;
}
