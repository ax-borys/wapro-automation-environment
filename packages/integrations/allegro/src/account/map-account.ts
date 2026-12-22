import type { User } from '../store/store';
import {
   isTokenFresh,
   loginOfTokens,
   tokenExpiresAt,
} from '../auth/utils/jwt';
import type { AllegroAccount, AllegroAccountProblem } from './types';

const DEFAULT_INTERVAL_SECONDS = 5;
const ALLEGRO_LINK_PAGE = 'https://allegro.pl/skojarz-aplikacje';

/** Works out an account's state from what is stored, without asking Allegro. */
export function mapAccount(
   user: User,
   now: number = Date.now(),
): AllegroAccount {
   const code = user.deviceCode;
   const codeExpired =
      !!code?.expiresAt && new Date(code.expiresAt).getTime() <= now;
   const codeWaiting = !!code && !code.used && !codeExpired;

   const hasFreshTokens =
      isTokenFresh(user.refreshToken, now) ||
      isTokenFresh(user.accessToken, now);

   const connectedUntil = (
      tokenExpiresAt(user.refreshToken) ?? tokenExpiresAt(user.accessToken)
   )?.toISOString();

   const base = {
      name: user.name,
      // Accounts stored before the login was kept still have it in their tokens.
      allegroLogin:
         user.allegroLogin ??
         loginOfTokens(user.accessToken, user.refreshToken),
      connectedUntil: hasFreshTokens ? (connectedUntil ?? null) : null,
   };

   if (codeWaiting) {
      const verificationUri = code.verificationUri ?? ALLEGRO_LINK_PAGE;

      return {
         ...base,
         status: 'AUTHORIZATION_PENDING',
         authorization: {
            userCode: code.userCode ?? '',
            verificationUri,
            verificationUriComplete:
               code.verificationUriComplete ?? verificationUri,
            expiresAt: code.expiresAt ?? null,
            interval: code.interval ?? DEFAULT_INTERVAL_SECONDS,
         },
         problem: null,
      };
   }

   if (hasFreshTokens) {
      return {
         ...base,
         status: 'CONNECTED',
         authorization: null,
         problem: null,
      };
   }

   return {
      ...base,
      status: 'REAUTHORIZATION_REQUIRED',
      authorization: null,
      problem: problemOf(user, codeExpired),
   };
}

/** Why an account that is neither connected nor waiting must be connected again. */
function problemOf(user: User, codeExpired: boolean): AllegroAccountProblem {
   if (user.authProblem) {
      return user.authProblem;
   }
   if (user.deviceCode && !user.deviceCode.used && codeExpired) {
      return 'CODE_EXPIRED';
   }
   if (user.accessToken || user.refreshToken || user.allegroLogin) {
      return 'TOKENS_EXPIRED';
   }

   return 'NOT_AUTHORIZED';
}
