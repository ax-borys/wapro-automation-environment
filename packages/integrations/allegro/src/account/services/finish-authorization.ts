import type { DeviceCode, User } from '../../store/store';
import { store } from '../../store/store';
import { requestAuthTokens } from '../../auth/api';
import {
   deviceCodeProblem,
   isAuthorizationPending,
   isDeviceCodeRejected,
   isSlowDown,
} from '../../auth/utils/allegro-answer';
import {
   isCodeExpired,
   isCodeWaiting,
   rejectDeviceCode,
   saveApprovedTokens,
} from '../../auth/utils/device-code';
import { accountNotFound, getAccount } from './get-accounts';
import type { CheckedAuthorization } from '../types';

/** Sends the code. Resolves to whether that connected the account. */
async function sendCode(user: User, code: DeviceCode): Promise<boolean> {
   const { name } = user;
   const { clientId, clientSecret, setDeviceCode } = store.getState();

   try {
      const tokens = await requestAuthTokens({
         clientId,
         clientSecret,
         deviceCode: code.value,
      });

      return isCodeWaiting(name, code) && saveApprovedTokens(user, code, tokens);
   } catch (error) {
      if (!isCodeWaiting(name, code) || isAuthorizationPending(error)) {
         return false;
      }

      if (isSlowDown(error)) {
         setDeviceCode(name, { ...code, interval: (code.interval ?? 5) + 5 });

         return false;
      }

      if (isDeviceCodeRejected(error)) {
         rejectDeviceCode(name, code, deviceCodeProblem(error));

         return false;
      }

      throw error;
   }
}

/** Codes that Allegro hasn't answered yet, by their value. */
const sending = new Map<DeviceCode['value'], Promise<boolean>>();

/**
 * Sends the account's waiting code to Allegro, which connects the account if the
 * seller approved it, and returns the account's new state. Nothing else sends
 * codes. Allegro accepts each only once, so whoever calls this while the code is
 * being sent waits for the same answer.
 *
 * Allegro's "not confirmed yet" and "slow down" answers are not errors here: the
 * account just stays pending. A refused, invalid or expired code makes it
 * REAUTHORIZATION_REQUIRED with the reason in `problem`, unless its old tokens
 * still work. So does a code another seller approved. Anything else (Allegro down,
 * network) is thrown, and the code keeps waiting.
 *
 * The account may be disconnected or given a new code while Allegro answers. Then
 * the answer is about a code the account no longer waits for, so it is dropped.
 */
export async function finishAuthorization(
   name: User['name'],
): Promise<CheckedAuthorization> {
   const user = store.getState().getUserByName(name);

   if (!user) {
      throw accountNotFound(name);
   }

   const code = user.deviceCode;

   if (!code || code.used) {
      return { account: getAccount(name), approved: false };
   }

   let answer = sending.get(code.value);

   if (!answer) {
      // Only now: a code that expires while it's being sent may be approved.
      if (isCodeExpired(code)) {
         rejectDeviceCode(name, code, 'CODE_EXPIRED');

         return { account: getAccount(name), approved: false };
      }

      answer = sendCode(user, code).finally(() => sending.delete(code.value));
      sending.set(code.value, answer);
   }

   const approved = await answer;

   return { account: getAccount(name), approved };
}
