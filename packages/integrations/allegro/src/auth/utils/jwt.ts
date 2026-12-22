import type { JwtPayload } from 'jsonwebtoken';
import jwt from 'jsonwebtoken';
import * as v from 'valibot';

/**
 * The claims this package uses. Only these are required, so a token is not
 * thrown away over a claim Allegro renames or drops that nothing here reads.
 */
const usedClaimsSchema = v.looseObject({
   exp: v.pipe(v.number(), v.integer()),
   /** Who Allegro issued the token for. */
   user_name: v.optional(v.string()),
});

/**
 * Reads an Allegro token without verifying its signature (only Allegro can).
 * Returns null when it is not a JWT with an expiry.
 */
export function decodeAllegroToken(
   token: string | null | undefined,
): v.InferOutput<typeof usedClaimsSchema> | null {
   if (!token) {
      return null;
   }

   const payload: JwtPayload | null = jwt.decode(token, { json: true });
   const parsed = v.safeParse(usedClaimsSchema, payload);

   return parsed.success ? parsed.output : null;
}

/** When the token expires, or null when it is not an Allegro token. */
export function tokenExpiresAt(token: string | null | undefined): Date | null {
   const payload = decodeAllegroToken(token);

   return payload ? new Date(payload.exp * 1000) : null;
}

/** The seller the tokens were issued for, or null when they don't say. */
export const loginOfTokens = (
   ...tokens: Array<string | null | undefined>
): string | null =>
   tokens
      .map((token) => decodeAllegroToken(token)?.user_name)
      .find((login) => login !== undefined) ?? null;

export function isTokenFresh(
   token: string | null | undefined,
   now: number = Date.now(),
): boolean {
   const expiresAt = tokenExpiresAt(token);

   return expiresAt !== null && expiresAt.getTime() >= now;
}
