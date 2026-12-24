import type { User } from '../../store/store';
import { store } from '../../store/store';
import { requestAuthTokens } from '../../auth/api';
import {
   deviceCodeProblem,
   isAuthorizationPending,
   isDeviceCodeRejected,
   isSlowDown,
} from '../../auth/utils/allegro-answer';
import {
   isCodeWaiting,
   rejectDeviceCode,
   saveApprovedTokens,
} from '../../auth/utils/device-code';
import { accountNotFound, getAccount } from './get-accounts';
import type { CheckedAuthorization } from '../types';

/**
 * Asks Allegro once whether the seller confirmed the account's code, and returns
 * the account's new state. Call it every `authorization.interval` seconds while the
 * account is AUTHORIZATION_PENDING.
 *
 * Allegro's "not confirmed yet" and "slow down" answers are not errors here: the
 * account just stays pending. A refused, invalid or expired code makes it
 * REAUTHORIZATION_REQUIRED with the reason in `problem`, unless its old tokens
 * still work. So does a code another seller approved. Anything else (Allegro down,
 * network) is thrown.
 *
 * The account may be disconnected, given a new code, or connected by another request
 * while Allegro answers. Then the answer is about a code the account no longer waits
 * for, so it is dropped.
 */
export async function checkAuthorization(
   name: User['name'],
): Promise<CheckedAuthorization> {
   const state = store.getState();
   const user = state.getUserByName(name);

   if (!user) {
      throw accountNotFound(name);
   }

   const code = user.deviceCode;
   const notApproved = () => ({ account: getAccount(name), approved: false });

   if (!code || code.used) {
      return notApproved();
   }

   if (code.expiresAt && new Date(code.expiresAt).getTime() <= Date.now()) {
      rejectDeviceCode(name, code, 'CODE_EXPIRED');

      return notApproved();
   }

   try {
      const tokens = await requestAuthTokens({
         clientId: state.clientId,
         clientSecret: state.clientSecret,
         deviceCode: code.value,
      });

      const approved =
         isCodeWaiting(name, code) && saveApprovedTokens(user, code, tokens);

      return { account: getAccount(name), approved };
   } catch (error) {
      if (!isCodeWaiting(name, code) || isAuthorizationPending(error)) {
         return notApproved();
      }

      if (isSlowDown(error)) {
         store.getState().setDeviceCode(name, {
            ...code,
            interval: (code.interval ?? 5) + 5,
         });

         return notApproved();
      }

      if (isDeviceCodeRejected(error)) {
         rejectDeviceCode(name, code, deviceCodeProblem(error));

         return notApproved();
      }

      throw error;
   }
}
