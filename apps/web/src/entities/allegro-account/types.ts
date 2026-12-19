import type { InferResponseType } from 'hono/client';
import type { client } from '@/lib/client';

type AccountsResponse = InferResponseType<typeof client.allegro.accounts.$get>;

export type AllegroAccount = NonNullable<
   Extract<AccountsResponse, { error: null }>['data']
>[number];

export type AllegroAccountStatus = AllegroAccount['status'];
export type AllegroAccountProblem = NonNullable<AllegroAccount['problem']>;
export type AllegroAuthorization = Extract<
   AllegroAccount,
   { status: 'AUTHORIZATION_PENDING' }
>['authorization'];
