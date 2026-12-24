import { Hono } from 'hono';
import * as v from 'valibot';
import * as allegro from '@wae/allegro';
import type { ApiResponse } from '@wae/contract';
import {
   connectChannelOf,
   connectedChannels,
   updateChannelOf,
} from '../sync/accounts';
import { syncInBackground } from '../sync/sync-channels';
import {
   valibotJsonMiddleware,
   valibotParamMiddleware,
} from '../helpers/valibot-middleware';

type Account = allegro.AllegroAccount;

const accountNameParam = valibotParamMiddleware(
   v.object({ name: allegro.accountNameSchema }),
);

/**
 * Allegro accounts and their authorization (OAuth device flow):
 * 1. POST /accounts { name } adds an account and returns a code the seller confirms
 *    on allegro.pl (`authorization`).
 * 2. POST /accounts/:name/authorization/check every `authorization.interval` seconds
 *    until the status is no longer AUTHORIZATION_PENDING. Once it's CONNECTED, the
 *    account has its channel. The check that finds the code approved also starts
 *    syncing the shop's orders, in the background.
 * 3. POST /accounts/:name/authorization gives an existing account a new code when it
 *    needs reauthorization.
 */
export const allegroRoutes = new Hono()
   .get('/accounts', (c) =>
      c.json<ApiResponse<Array<Account>>>({
         data: allegro.getAccounts(),
         error: null,
      }),
   )
   .post(
      '/accounts',
      valibotJsonMiddleware(v.object({ name: allegro.accountNameSchema })),
      async (c) => {
         const { name } = c.req.valid('json');
         const account = await allegro.connectAccount(name);

         return c.json<ApiResponse<Account>>(
            { data: account, error: null },
            201,
         );
      },
   )
   .post('/accounts/:name/authorization', accountNameParam, async (c) => {
      const { name } = c.req.valid('param');
      const account = await allegro.reauthorizeAccount(name);

      return c.json<ApiResponse<Account>>({ data: account, error: null });
   })
   .post('/accounts/:name/authorization/check', accountNameParam, async (c) => {
      const { name } = c.req.valid('param');
      const { account, approved } = await allegro.checkAuthorization(name);

      // Not only with the next sync: until then the shop would look unconnected.
      if (approved && account.allegroLogin !== null) {
         const channel = await connectChannelOf(account.allegroLogin);

         if (channel) {
            syncInBackground(channel);
         }
      } else if (account.status === 'CONNECTED') {
         await connectedChannels();
      }

      return c.json<ApiResponse<Account>>({ data: account, error: null });
   })
   .delete('/accounts/:name', accountNameParam, async (c) => {
      const { name } = c.req.valid('param');
      const { allegroLogin } = allegro.getAccount(name);
      const removed = allegro.disconnectAccount(name);

      if (allegroLogin !== null) {
         await updateChannelOf(allegroLogin);
      }

      return c.json<ApiResponse<typeof removed>>({
         data: removed,
         error: null,
      });
   });
