import { Hono } from 'hono';
import * as v from 'valibot';
import * as allegro from '@wae/allegro';
import {
   checkCode,
   connectedChannels,
   updateChannelOf,
} from '../sync/accounts';
import { syncInBackground } from '../sync/sync-channels';
import { ok } from '../helpers/ok';
import {
   valibotJsonMiddleware,
   valibotParamMiddleware,
} from '../helpers/valibot-middleware';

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
 *    syncing the shop's orders, in the background. Every sync does the same check
 *    first, so the account is also connected when nobody calls this.
 * 3. POST /accounts/:name/authorization gives an existing account a new code when it
 *    needs reauthorization.
 */
export const allegroRoutes = new Hono()
   .get('/accounts', (c) => c.json(ok(allegro.getAccounts())))
   .post(
      '/accounts',
      valibotJsonMiddleware(v.object({ name: allegro.accountNameSchema })),
      async (c) => {
         const { name } = c.req.valid('json');

         return c.json(ok(await allegro.connectAccount(name)), 201);
      },
   )
   .post('/accounts/:name/authorization', accountNameParam, async (c) => {
      const { name } = c.req.valid('param');

      return c.json(ok(await allegro.reauthorizeAccount(name)));
   })
   .post('/accounts/:name/authorization/check', accountNameParam, async (c) => {
      const { name } = c.req.valid('param');
      const { account, connected } = await checkCode(name);

      // Not only with the next sync: until then the shop would look unconnected.
      if (connected) {
         syncInBackground(connected);
      } else if (account.status === 'CONNECTED') {
         await connectedChannels();
      }

      return c.json(ok(account));
   })
   .delete('/accounts/:name', accountNameParam, async (c) => {
      const { name } = c.req.valid('param');
      const { allegroLogin } = allegro.getAccount(name);
      const removed = allegro.disconnectAccount(name);

      if (allegroLogin !== null) {
         await updateChannelOf(allegroLogin);
      }

      return c.json(ok(removed));
   });
