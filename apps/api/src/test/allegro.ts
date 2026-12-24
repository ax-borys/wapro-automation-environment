import { createPersistentStore } from '@wae/allegro';
import type { AppStore, User } from '@wae/allegro';
import { allegroJwt, makeUser, TEST_CONFIG } from '@wae/allegro/testing';
import { jsonResponse, memoryStorage } from '@wae/test';

export const allegroStorage = memoryStorage();

// The store the API's routes read; setup.ts provides it and empties it before each test.
export const allegroStore: AppStore = createPersistentStore({
   name: 'allegro-api-test',
   storage: allegroStorage,
   config: TEST_CONFIG,
});

/** Stores a connected Allegro account (valid access token, no refresh token). */
export function addAllegroUser(
   name: string,
   overrides: Partial<User> = {},
): User {
   const user = makeUser(name, { accessToken: allegroJwt(name), ...overrides });

   allegroStore.getState().setUser(user);

   return user;
}

export const storedUser = (name: string): User => {
   const user = allegroStore.getState().getUserByName(name);
   if (!user) {
      throw new Error(`No stored Allegro user "${name}".`);
   }
   return user;
};

/** The code a seller confirms on allegro.pl. */
export const deviceCodeAnswer = (deviceCode = 'device-1') =>
   jsonResponse({
      user_code: 'ABCD1234',
      device_code: deviceCode,
      expires_in: '3600',
      interval: '5',
      verification_uri: 'https://allegro.pl/skojarz-aplikacje',
      verification_uri_complete:
         'https://allegro.pl/skojarz-aplikacje?code=ABCD1234',
   });
