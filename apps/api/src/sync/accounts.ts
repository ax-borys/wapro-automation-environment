import type { AllegroAccount, AllegroAccountStatus } from '@wae/allegro';
import { createAllegroAdapter, getAccounts } from '@wae/allegro';
import { connectChannel, disableChannel, saveChannel } from '@wae/channel';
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

/**
 * Every connected account with its channel, created when it's new. Never disables
 * one: if the file with the accounts were lost, every shop would be switched off
 * without a word.
 */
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
            adapter: createAllegroAdapter(name, allegroLogin),
         });
      }

      return channels;
   });
}

const sellerChannel = (allegroLogin: string) =>
   ({ type: 'ALLEGRO', externalId: allegroLogin }) as const;

/** The account that is used for the seller, if they have any. */
const accountOf = (allegroLogin: string) =>
   linkedAccounts().find((account) => account.allegroLogin === allegroLogin);

/**
 * Call it once the seller connected one of their accounts. null = it was
 * removed again meanwhile.
 */
export function connectChannelOf(
   allegroLogin: string,
): Promise<Channel | null> {
   return db.transaction(async (tx) => {
      const account = accountOf(allegroLogin);

      return account
         ? connectChannel(tx, {
              ...sellerChannel(allegroLogin),
              name: account.name,
           })
         : null;
   });
}

/**
 * Call it once one of the seller's accounts is removed. Their channel is
 * disabled, unless they have another account: then it goes on under that name.
 */
export function updateChannelOf(allegroLogin: string): Promise<void> {
   return db.transaction(async (tx) => {
      const seller = sellerChannel(allegroLogin);
      const left = accountOf(allegroLogin);

      if (left) {
         await saveChannel(tx, { ...seller, name: left.name });
      } else {
         await disableChannel(tx, seller);
      }
   });
}
