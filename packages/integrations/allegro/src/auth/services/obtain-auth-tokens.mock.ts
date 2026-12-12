// obtain-access-token.mock.ts
import type { User } from '../../store/store';
import { invalidReference, badDeviceCode } from '../../error';

type MockBehavior =
   | { type: 'success'; token?: string }
   | { type: 'invalidReference' }
   | { type: 'badDeviceCode' }
   | { type: 'error'; error: Error };

const DEFAULT_TOKEN = 'mock-access-token';

let behavior: MockBehavior = { type: 'success' };
const perUserTokens = new Map<User['name'], string>();

/** Configure how the mock behaves (useful in tests). */
export const mockObtainAccessToken = {
   succeedWith(token: string = DEFAULT_TOKEN) {
      behavior = { type: 'success', token };
   },
   succeedWithForUser(userName: User['name'], token: string) {
      perUserTokens.set(userName, token);
   },
   failWithInvalidReference() {
      behavior = { type: 'invalidReference' };
   },
   failWithBadDeviceCode() {
      behavior = { type: 'badDeviceCode' };
   },
   failWith(error: Error) {
      behavior = { type: 'error', error };
   },
   reset() {
      behavior = { type: 'success' };
      perUserTokens.clear();
   },
};

export async function obtainAccessToken(
   userName: User['name'],
): Promise<string> {
   const userToken = perUserTokens.get(userName);
   if (userToken) {
      return userToken;
   }

   switch (behavior.type) {
      case 'success':
         return behavior.token ?? DEFAULT_TOKEN;
      case 'invalidReference':
         throw invalidReference(`${userName} does not exist`);
      case 'badDeviceCode':
         throw badDeviceCode();
      case 'error':
         throw behavior.error;
   }
}
