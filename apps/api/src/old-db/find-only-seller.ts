import { loginOfTokens } from '@wae/allegro';
import { runtimeError } from '@wae/lib';
import * as v from 'valibot';

const tokenFileSchema = v.pipe(
   v.string(),
   v.parseJson(),
   v.object({
      state: v.object({
         _users: v.record(
            v.string(),
            v.object({
               name: v.string(),
               allegroLogin: v.nullish(v.string(), null),
               accessToken: v.nullish(v.string()),
               refreshToken: v.nullish(v.string()),
            }),
         ),
      }),
   }),
);

export type Seller = { name: string; login: string };

/**
 * The seller of all the old orders, which don't say whose they are. With
 * several sellers a wrong guess would bring an order in twice, once for each,
 * and it could get two receipts.
 */
export function findOnlySeller(tokenFile: string): Seller {
   const { state } = v.parse(tokenFileSchema, tokenFile);
   const sellers = new Map(
      Object.values(state._users).flatMap((user) => {
         // Accounts stored before the login was kept have it in their tokens.
         const login =
            user.allegroLogin ??
            loginOfTokens(user.accessToken, user.refreshToken);

         return login === null
            ? []
            : [[login, { name: user.name, login }] as const];
      }),
   );
   const [seller] = sellers.values();

   if (!seller || sellers.size > 1) {
      throw runtimeError(
         `Exactly one Allegro seller must be connected, but there are ${sellers.size}.`,
      );
   }

   return seller;
}
