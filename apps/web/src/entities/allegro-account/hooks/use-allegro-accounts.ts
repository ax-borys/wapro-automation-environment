import { useCallback, useEffect, useState } from 'react';
import * as v from 'valibot';
import { loadChannels } from '@/entities/channel';
import { errorModelSchema, useError } from '@/entities/error';
import {
   checkAllegroAuthorization,
   connectAllegroAccount,
   disconnectAllegroAccount,
   fetchAllegroAccounts,
   reauthorizeAllegroAccount,
} from '../api/accounts';
import type { AllegroAccount } from '../types';

type CheckState = { failing: boolean };

/**
 * Accounts of the configuration page. While the page is open, every account waiting
 * for approval is checked at the interval Allegro asks for, so it turns connected
 * on its own once the seller approves access, whether a dialog is open or not.
 */
const pendingPollsSchema = v.array(
   v.object({ name: v.string(), interval: v.number() }),
);

export function useAllegroAccounts() {
   const [accounts, setAccounts] = useState<Array<AllegroAccount> | null>(null);
   const [loadError, setLoadError] = useState<unknown>(null);
   const [checks, setChecks] = useState<Record<string, CheckState>>({});
   const { raiseError } = useError();

   // Not awaited: the account itself is connected or disconnected already.
   const reloadChannels = useCallback(() => {
      loadChannels().catch(raiseError);
   }, [raiseError]);

   const upsert = useCallback((account: AllegroAccount) => {
      setAccounts((current) => {
         const list = current ?? [];
         const exists = list.some((a) => a.name === account.name);
         const next = exists
            ? list.map((a) => (a.name === account.name ? account : a))
            : [...list, account];

         return next.sort((a, b) => a.name.localeCompare(b.name));
      });
   }, []);

   // A check answer only refreshes an account still on the list: one disconnected
   // meanwhile must not come back.
   const refresh = useCallback((account: AllegroAccount) => {
      setAccounts(
         (current) =>
            current?.map((a) => (a.name === account.name ? account : a)) ??
            current,
      );
   }, []);

   const forget = useCallback((name: string) => {
      setAccounts(
         (current) => current?.filter((a) => a.name !== name) ?? current,
      );
      setChecks((current) => {
         const next = { ...current };
         delete next[name];
         return next;
      });
   }, []);

   const reload = useCallback(async () => {
      setLoadError(null);

      try {
         setAccounts(await fetchAllegroAccounts());
      } catch (error) {
         setLoadError(error);
      }
   }, []);

   // First load. Not through `reload`: it sets state before awaiting.
   useEffect(() => {
      let cancelled = false;

      fetchAllegroAccounts().then(
         (list) => !cancelled && setAccounts(list),
         (error: unknown) => !cancelled && setLoadError(error),
      );

      return () => {
         cancelled = true;
      };
   }, []);

   // Poll each pending account. Keyed by name, code and interval, so a new code
   // or a longer interval restarts polling for that account.
   const pendingKey = JSON.stringify(
      (accounts ?? []).flatMap((a) =>
         a.status === 'AUTHORIZATION_PENDING'
            ? [
                 {
                    name: a.name,
                    code: a.authorization.userCode,
                    interval: a.authorization.interval,
                 },
              ]
            : [],
      ),
   );

   useEffect(() => {
      const timers: Array<ReturnType<typeof setTimeout>> = [];
      let stopped = false;

      // pendingKey is our own JSON.stringify of this shape (see above).
      const pending = v.parse(pendingPollsSchema, JSON.parse(pendingKey));

      for (const account of pending) {
         const intervalMs = account.interval * 1000;

         const tick = async () => {
            try {
               const updated = await checkAllegroAuthorization(account.name);
               if (stopped) {
                  return;
               }

               setChecks((c) => ({ ...c, [account.name]: { failing: false } }));
               refresh(updated);

               if (updated.status === 'CONNECTED') {
                  reloadChannels();
               }

               // Still pending with the same code and interval: this effect won't
               // re-run, so keep polling from here.
               if (
                  updated.status === 'AUTHORIZATION_PENDING' &&
                  updated.authorization?.interval === account.interval
               ) {
                  timers.push(setTimeout(() => void tick(), intervalMs));
               }
            } catch (error) {
               if (stopped) {
                  return;
               }

               // Disconnected elsewhere (another tab): drop it and stop polling.
               const parsed = v.safeParse(errorModelSchema, error);
               if (parsed.success && parsed.output.code === 'NOT_FOUND') {
                  forget(account.name);
                  reloadChannels();
                  return;
               }

               // Allegro or our API is unreachable: say so and keep trying, slower.
               setChecks((c) => ({ ...c, [account.name]: { failing: true } }));
               timers.push(setTimeout(() => void tick(), intervalMs * 2));
            }
         };

         timers.push(setTimeout(() => void tick(), intervalMs));
      }

      return () => {
         stopped = true;
         timers.forEach(clearTimeout);
      };
   }, [pendingKey, refresh, forget, reloadChannels]);

   const connect = useCallback(
      async (name: string) => {
         const account = await connectAllegroAccount(name);
         upsert(account);
         return account;
      },
      [upsert],
   );

   const reauthorize = useCallback(
      async (name: string) => {
         const account = await reauthorizeAllegroAccount(name);
         upsert(account);
         return account;
      },
      [upsert],
   );

   const disconnect = useCallback(
      async (name: string) => {
         await disconnectAllegroAccount(name);
         forget(name);
         reloadChannels();
      },
      [forget, reloadChannels],
   );

   return {
      accounts,
      isLoading: accounts === null && !loadError,
      loadError,
      reload,
      isCheckFailing: (name: string) => checks[name]?.failing ?? false,
      connect,
      reauthorize,
      disconnect,
   };
}

export type AllegroAccountsController = ReturnType<typeof useAllegroAccounts>;
