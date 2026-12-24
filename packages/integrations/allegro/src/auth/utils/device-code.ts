import type { AuthProblem, DeviceCode, User } from '../../store/store';
import { store } from '../../store/store';
import { loginOfTokens } from './jwt';
import { saveTokens } from './save-tokens';
import { sellerOf } from './seller-of';

/**
 * False once the code was replaced, removed or used by another request while
 * Allegro answered.
 */
export function isCodeWaiting(
   userName: User['name'],
   { value }: DeviceCode,
): boolean {
   const current = store.getState().getUserByName(userName)?.deviceCode;

   return current?.value === value && !current.used;
}

/** Stops a code from being sent again, unless the account has moved on. */
export function rejectDeviceCode(
   userName: User['name'],
   code: DeviceCode,
   problem: AuthProblem,
): void {
   if (!isCodeWaiting(userName, code)) {
      return;
   }

   const { markDeviceCodeAsUsed, setAuthProblem } = store.getState();

   markDeviceCodeAsUsed(userName);
   setAuthProblem(userName, problem);
}

/**
 * Stores the tokens Allegro gave for a code. When another seller approved it,
 * they are thrown away and the answer is false: the account's channel would get
 * that seller's orders. `user` is the account as it was when the code was sent.
 */
export function saveApprovedTokens(
   user: User,
   code: DeviceCode,
   tokens: Parameters<typeof saveTokens>[1],
): boolean {
   const { getUserByName, markDeviceCodeAsUsed } = store.getState();
   // A sync goes on for the old seller when the account is removed meanwhile.
   const seller = sellerOf(getUserByName(user.name) ?? user);
   const approvedBy = loginOfTokens(tokens.access_token, tokens.refresh_token);

   if (seller !== null && approvedBy !== null && approvedBy !== seller) {
      rejectDeviceCode(user.name, code, 'OTHER_SELLER');

      return false;
   }

   saveTokens(user.name, tokens);
   markDeviceCodeAsUsed(user.name);

   return true;
}
