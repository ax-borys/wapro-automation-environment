import type { User } from '../../store/store';
import { store } from '../../store/store';
import { requestAuthTokens } from '../../auth/api';
import {
   deviceCodeProblem,
   isAuthorizationPending,
   isDeviceCodeRejected,
   isSlowDown,
} from '../../auth/utils/allegro-answer';
import { saveTokens } from '../../auth/utils/save-tokens';
import { accountNotFound, getAccount } from './get-accounts';
import type { AllegroAccount } from '../types';

/**
 * Asks Allegro once whether the seller confirmed the account's code, and returns
 * the account's new state. Call it every `authorization.interval` seconds while the
 * account is AUTHORIZATION_PENDING.
 *
 * Allegro's "not confirmed yet" and "slow down" answers are not errors here: the
 * account just stays pending. A refused, invalid or expired code makes it
 * REAUTHORIZATION_REQUIRED with the reason in `problem`. Anything else (Allegro
 * down, network) is thrown.
 *
 * The account may be disconnected, given a new code, or connected by another request
 * while Allegro answers. Then the answer is about a code the account no longer waits
 * for, so it is dropped.
 */
export async function checkAuthorization(
   name: User['name'],
): Promise<AllegroAccount> {
   const state = store.getState();
   const user = state.getUserByName(name);

   if (!user) {
      throw accountNotFound(name);
   }

   const code = user.deviceCode;

   if (!code || code.used) {
      return getAccount(name);
   }

   if (code.expiresAt && new Date(code.expiresAt).getTime() <= Date.now()) {
      state.markDeviceCodeAsUsed(name);
      state.setAuthProblem(name, 'CODE_EXPIRED');

      return getAccount(name);
   }

   // False once the code was replaced, removed or used by another request
   // (e.g. loading pending orders exchanged it first).
   const isStillWaitingFor = () => {
      const current = store.getState().getUserByName(name)?.deviceCode;
      return current?.value === code.value && !current.used;
   };

   try {
      const tokens = await requestAuthTokens({
         clientId: state.clientId,
         clientSecret: state.clientSecret,
         deviceCode: code.value,
      });

      if (!isStillWaitingFor()) {
         return getAccount(name);
      }

      saveTokens(name, tokens);
      store.getState().markDeviceCodeAsUsed(name);
   } catch (error) {
      if (!isStillWaitingFor()) {
         return getAccount(name);
      }
      if (isAuthorizationPending(error)) {
         return getAccount(name);
      }

      if (isSlowDown(error)) {
         store.getState().setDeviceCode(name, {
            ...code,
            interval: (code.interval ?? 5) + 5,
         });

         return getAccount(name);
      }

      if (isDeviceCodeRejected(error)) {
         store.getState().markDeviceCodeAsUsed(name);
         store.getState().setAuthProblem(name, deviceCodeProblem(error));

         return getAccount(name);
      }

      throw error;
   }

   return getAccount(name);
}
