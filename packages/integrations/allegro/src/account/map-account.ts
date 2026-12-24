import type { User } from '../store/store';
import { canBeApproved, isCodeExpired } from '../auth/utils/device-code';
import { isTokenFresh, tokenExpiresAt } from '../auth/utils/jwt';
import { sellerOf } from '../auth/utils/seller-of';
import type { AllegroAccount, AllegroAccountProblem } from './types';

const DEFAULT_INTERVAL_SECONDS = 5;
const ALLEGRO_LINK_PAGE = 'https://allegro.pl/skojarz-aplikacje';

/** Works out an account's state from what is stored, without asking Allegro. */
export function mapAccount(
   user: User,
   now: number = Date.now(),
): AllegroAccount {
   const code = user.deviceCode;
   const codeExpired = !!code && isCodeExpired(code, now);
   const codeWaiting = canBeApproved(code, now);

   const hasFreshTokens =
      isTokenFresh(user.refreshToken, now) ||
      isTokenFresh(user.accessToken, now);

   const connectedUntil = (
      tokenExpiresAt(user.refreshToken) ?? tokenExpiresAt(user.accessToken)
   )?.toISOString();

   const base = {
      name: user.name,
      allegroLogin: sellerOf(user),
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
