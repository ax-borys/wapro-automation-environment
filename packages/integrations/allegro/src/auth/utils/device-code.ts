import type { AuthProblem, DeviceCode, User } from '../../store/store';
import { store } from '../../store/store';
import { loginOfTokens } from './jwt';
import { saveTokens } from './save-tokens';
import { sellerOf } from './seller-of';

export const isCodeExpired = (
   { expiresAt }: DeviceCode,
   now: number = Date.now(),
): boolean => !!expiresAt && new Date(expiresAt).getTime() <= now;

/** The seller can still approve it. */
export const canBeApproved = (
   code: DeviceCode | null,
   now?: number,
): code is DeviceCode => !!code && !code.used && !isCodeExpired(code, now);

/** False once the code was replaced or removed while Allegro answered. */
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
 * Only call it while the account still has that code: it may be another one by
 * now, or have a newer code.
 */
export function saveApprovedTokens(
   user: User,
   code: DeviceCode,
   tokens: Parameters<typeof saveTokens>[1],
): boolean {
   const seller = sellerOf(user);
   const approvedBy = loginOfTokens(tokens.access_token, tokens.refresh_token);

   if (seller !== null && approvedBy !== null && approvedBy !== seller) {
      rejectDeviceCode(user.name, code, 'OTHER_SELLER');

      return false;
   }

   saveTokens(user.name, tokens);
   store.getState().markDeviceCodeAsUsed(user.name);

   return true;
}
