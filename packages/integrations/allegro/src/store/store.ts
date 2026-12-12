import { createStore } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { StateStorage } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import { assertStore } from '../assertions';
import { SerializedSyncCursor } from '../core';

type Token = string;

type Config = {
   clientId: string;
   clientSecret: string;
   userAgent: string;
   initialCursorUpdatedAtIsoDate: string;
};

export type SyncCursors = {
   readyForProcessingOrders: SerializedSyncCursor;
   processingOrders: SerializedSyncCursor;
};

export type User = {
   name: string;
   accessToken: string | null;
   refreshToken: string | null;
   deviceCode: {
      value: string;
      used: boolean;
   } | null;
   cursors: SyncCursors;
};

type AppState = {
   clientId: Config['clientId'];
   clientSecret: Config['clientSecret'];
   _users: Record<User['name'], User>;
   userAgent: Config['userAgent'];
   getUserByName: (userName: User['name']) => User | undefined;
   getUserNamesList: () => User['name'][];
   setUser: (user: User) => void;
   setAccessToken: (userName: User['name'], token: Token) => void;
   setRefreshToken: (userName: User['name'], token: Token) => void;
   setDeviceCode: (userName: User['name'], code: User['deviceCode']) => void;
   markDeviceCodeAsUsed: (userName: User['name']) => void;
   clearTokens: (userName: User['name']) => void;
   setCursor: (
      userName: User['name'],
      name: keyof SyncCursors,
      cursor: SerializedSyncCursor,
   ) => void;
};

export const createPersistentStore = ({
   name,
   storage,
   config,
}: {
   name: string;
   storage: StateStorage;
   config: Config;
}) =>
   createStore<AppState>()(
      persist(
         immer((set, get) => ({
            clientId: config.clientId,
            clientSecret: config.clientSecret,
            _users: {},
            userAgent: config.userAgent,
            getUserByName: (userName) => get()._users[userName],
            getUserNamesList: () =>
               Object.values(get()._users).map((user) => user.name),
            setUser: (user) =>
               set((draft) => {
                  draft._users[user.name] = user;
               }),
            setAccessToken: (userName, token) =>
               set((draft) => {
                  const user = draft._users[userName];

                  if (!user) return;

                  user.accessToken = token;
               }),
            setRefreshToken: (userName, token) =>
               set((draft) => {
                  const user = draft._users[userName];

                  if (!user) return;

                  user.refreshToken = token;
               }),
            setDeviceCode: (userName, code) =>
               set((draft) => {
                  const user = draft._users[userName];

                  if (!user) return;

                  user.deviceCode = code;
               }),
            markDeviceCodeAsUsed: (userName) =>
               set((draft) => {
                  const user = draft._users[userName];

                  if (!user?.deviceCode) return;

                  user.deviceCode.used = true;
               }),
            clearTokens: (userName) =>
               set((draft) => {
                  const user = draft._users[userName];

                  if (!user) return;

                  user.accessToken = null;
                  user.refreshToken = null;
               }),
            setCursor: (userName, name, cursor) =>
               set((draft) => {
                  const user = draft._users[userName];

                  if (!user) return;

                  user.cursors[name] = cursor;
               }),
         })),
         {
            name,
            storage: createJSONStorage(() => storage),
            partialize: ({ _users }) => ({
               _users,
            }),
            version: 2,
         },
      ),
   );

export type AppStore = ReturnType<typeof createPersistentStore>;
export type { StateStorage };

let instance: AppStore | null = null;

export const providePersistentStore = (appStore: AppStore) => {
   if (!instance) {
      instance = appStore;
   } else {
      throw new Error('providePersistentStore must be called once.');
   }
};

export const store: AppStore = new Proxy({} as AppStore, {
   get: (_, property) => {
      assertStore(instance);

      return Reflect.get(instance, property);
   },
});
