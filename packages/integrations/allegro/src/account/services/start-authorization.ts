import { AppError } from '@wae/error';
import type { DeviceCode, User } from '../../store/store';
import { store } from '../../store/store';
import { requestDeviceCode } from '../../auth/api';
import type { AccountName } from '../account-name';
import { accountNotFound, getAccount } from './get-accounts';
import type { AllegroAccount } from '../types';

async function newDeviceCode(): Promise<DeviceCode> {
   const { clientId, clientSecret, userAgent } = store.getState();
   const answer = await requestDeviceCode({
      clientId,
      clientSecret,
      userAgent,
   });

   return {
      value: answer.device_code,
      used: false,
      userCode: answer.user_code,
      verificationUri: answer.verification_uri,
      verificationUriComplete: answer.verification_uri_complete,
      expiresAt: new Date(Date.now() + answer.expires_in * 1000).toISOString(),
      interval: answer.interval,
   };
}

/**
 * Adds an Allegro account and asks Allegro for a code the seller confirms on
 * allegro.pl. Check the result with checkAuthorization until it is CONNECTED.
 *
 * Expects a name already parsed with accountNameSchema (trimmed, allowed characters).
 */
export async function connectAccount(
   name: AccountName,
): Promise<AllegroAccount> {
   const accountExists = () => !!store.getState().getUserByName(name);
   const nameTaken = () =>
      new AppError(
         'CONFLICT',
         `An Allegro account named "${name}" already exists.`,
      );

   if (accountExists()) {
      throw nameTaken();
   }

   // Ask Allegro first, so a failed request leaves no half-made account behind.
   const deviceCode = await newDeviceCode();

   if (accountExists()) {
      throw nameTaken();
   }

   const { initialCursorUpdatedAtIsoDate, setUser } = store.getState();
   const user: User = {
      name,
      accessToken: null,
      refreshToken: null,
      deviceCode,
      allegroLogin: null,
      authProblem: null,
      cursors: {
         readyForProcessingOrders: {
            lastSyncUpdatedAt: initialCursorUpdatedAtIsoDate,
         },
         processingOrders: { lastSyncUpdatedAt: initialCursorUpdatedAtIsoDate },
      },
   };

   setUser(user);

   return getAccount(name);
}

/**
 * Asks Allegro for a new code for an existing account. Its tokens and sync position
 * are kept, so a still-connected account keeps working until the new code is confirmed.
 */
export async function reauthorizeAccount(
   name: User['name'],
): Promise<AllegroAccount> {
   if (!store.getState().getUserByName(name)) {
      throw accountNotFound(name);
   }

   const deviceCode = await newDeviceCode();
   const { getUserByName, setDeviceCode, setAuthProblem } = store.getState();

   if (!getUserByName(name)) {
      throw accountNotFound(name);
   }

   setDeviceCode(name, deviceCode);
   setAuthProblem(name, null);

   return getAccount(name);
}
