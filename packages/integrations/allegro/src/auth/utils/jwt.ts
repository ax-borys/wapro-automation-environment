import jwt, { JwtPayload } from 'jsonwebtoken';
import * as v from 'valibot';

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

/**
 * Reads an Allegro token without verifying its signature (only Allegro can).
 * Returns null when it is not a JWT with Allegro's claims.
 */
export function decodeAllegroToken(
   token: string | null | undefined,
): v.InferOutput<typeof allegroJwtPayloadSchema> | null {
   if (!token) return null;

   const payload: JwtPayload | null = jwt.decode(token, { json: true });
   const parsed = v.safeParse(allegroJwtPayloadSchema, payload);

   return parsed.success ? parsed.output : null;
}

/** When the token expires, or null when it is not an Allegro token. */
export function tokenExpiresAt(token: string | null | undefined): Date | null {
   const payload = decodeAllegroToken(token);

   return payload ? new Date(payload.exp * 1000) : null;
}

export function isTokenFresh(
   token: string | null | undefined,
   now: number = Date.now(),
): boolean {
   const expiresAt = tokenExpiresAt(token);

   return expiresAt !== null && expiresAt.getTime() >= now;
}
