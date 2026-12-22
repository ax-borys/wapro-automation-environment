import type { AllegroAccount, AllegroAccountStatus } from '@wae/allegro';
import { createAllegroAdapter, getAccounts } from '@wae/allegro';
import { saveChannel } from '@wae/channel';
import type { Channel, SalesChannelAdapter } from '@wae/contract';
import { db } from '@wae/db';

/** A channel WAE can talk to. */
export type ConnectedChannel = {
   channel: Channel;
   adapter: SalesChannelAdapter;
};

type LinkedAccount = AllegroAccount & { allegroLogin: string };

const isLinked = (account: AllegroAccount): account is LinkedAccount =>
   account.allegroLogin !== null;

/** Which of a seller's accounts to use: the lowest. */
const STATUS_ORDER: Record<AllegroAccountStatus, number> = {
   CONNECTED: 0,
   AUTHORIZATION_PENDING: 1,
   REAUTHORIZATION_REQUIRED: 2,
};

/**
 * One account per Allegro seller: a seller connected twice under two names
 * would be pulled twice into the same channel. One that needs reconnecting is
 * included, so that syncing says so.
 */
function linkedAccounts(): Array<LinkedAccount> {
   const bySeller = new Map<string, LinkedAccount>();

   for (const account of getAccounts().filter(isLinked)) {
      const other = bySeller.get(account.allegroLogin);

      if (!other || STATUS_ORDER[account.status] < STATUS_ORDER[other.status]) {
         bySeller.set(account.allegroLogin, account);
      }
   }

   return [...bySeller.values()];
}

/** Every connected account with its channel, created when it's new. */
export function connectedChannels(): Promise<Array<ConnectedChannel>> {
   return db.transaction(async (tx) => {
      const channels: Array<ConnectedChannel> = [];

      for (const { name, allegroLogin } of linkedAccounts()) {
         channels.push({
            channel: await saveChannel(tx, {
               type: 'ALLEGRO',
               externalId: allegroLogin,
               name,
            }),
            adapter: createAllegroAdapter(name),
         });
      }

      return channels;
   });
}
