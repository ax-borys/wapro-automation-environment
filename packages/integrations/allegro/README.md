# @wae/allegro

Connects seller accounts to Allegro and translates orders, offers and fulfillment changes for WAE. The API owns channel rows, synchronization and SQLite transactions.

## Core concepts

An account name is a local label. `allegroLogin` identifies the seller and is the channel's external id. The API chooses one account per seller and binds both values to an adapter. Reusing an account name must not send another seller's orders into the previous channel.

Approval and access are separate. A waiting device code can coexist with working tokens. Only `finishAuthorization` sends a code. Pulls and pushes use or renew stored access. The store persists users, including tokens and device codes. The sync cursor lives in SQLite.

## How it works

### Connecting and reconnecting

1. Request a device code for a parsed name. Show the authorization link and code, and respect the returned polling interval. The [API](../../../apps/api/src/sync/accounts.ts) checks codes from the account page and at the start of each sync.
2. Concurrent checks of one code share the request. Pending keeps it waiting. Slow-down adds five seconds to the interval. Expired, refused or invalid codes are retired. A transport failure leaves the code available. An answer for a replaced code is ignored.
3. When the known and approving seller logins differ, the new tokens are discarded. Working previous tokens can still give CONNECTED. Use `approved` to decide whether this check connected the account. The API refreshes the channel's connection time only on approval with a known login.
4. Access requests check the expected seller. A fresh access token is reused. Otherwise a valid refresh token can renew it. Renewed tokens that name another seller are discarded and the request fails. A rejected renewal clears dead tokens while retaining the seller. A concurrent successful renewal or approval can supply newer tokens.
5. Disconnect removes the local user. The API switches to another account for that seller or disables the channel. The existing channel and cursor survive.

### Pulling and tracking

`pullNewOrders` requests READY_FOR_PROCESSING and CANCELLED orders sorted by `updatedAt`. The first request starts at the configured initial time. Later pulls overlap the cursor by ten minutes. `nextCursor` is the maximum of the starting cursor and dates fetched. Page boundaries overlap by timestamp and an offset handles ties. Later copies of the same id replace earlier ones.

`trackOrders` groups source dates into at most ten ranges, combining gaps under six hours first. It keeps only requested ids. A changed timestamp can move an order outside those ranges. The new-order pull covers such changes. A `recorded` entry gets the light channel check and needs no offer lookup. Raw Allegro validation still runs first.

- A page needs identifiable orders with timestamps. The adapter checks each raw order separately, fetches parcels and then current offers in groups of up to 100 distinct ids. It skips offers without a name or primary image. Prices come from order lines. Current offer titles and small images are preferred, with line title and null image as fallback.
- PLN amounts become integer grosze. Delivery stays separate. With items left, a total that includes charges missing from the lines and delivery fails the contract check. Earliest available purchase time becomes placement time. Empty lines fall back to update time. Guests have no buyer external id. Cash on delivery and extended terms are POSTPAID. Surcharges become additional payments.
- Buyer cancellation or no remaining pieces gives the observation time in `cancelledAt`. Seller cancellation gives CANCELLED in `fulfillmentStatus`. NEW, PROCESSING, both READY variants and SUSPENDED map to PENDING, PREPARING, READY and SUSPENDED. SENT, PICKED_UP and RETURNED map to null so WAE derives shipping.
- A shipment summary of NONE skips parcel lookup only for NEW, PROCESSING, READY_FOR_SHIPMENT or SUSPENDED. A shipment maps to a parcel with a number when a waybill exists. An empty item list means all lines. Otherwise only matching line ids are retained. Quantities are unknown.
- A malformed order or unreadable parcel can produce a failure. A full contract failure can carry a usable light copy. Parcel timeouts and server outages leave orders out and set `leftOut`. Save the rest and retain the cursor. A timeout stops further parcel requests after the current batch. A failed page, failed offer lookup or repeated rate limit can reject the pull.

### Pushing

Requests run in batches of five. Pre-shipping statuses map back to Allegro, with READY sent as READY_FOR_SHIPMENT. CANCELLED sends a seller cancellation. SHIPPED requests SENT unless a preliminary read already shows SENT, PICKED_UP or RETURNED. Null status needs no status request. Adding tracking numbers is unimplemented, so `addedTrackingNumbers` is empty. The adapter does not send marks.

HTTP 400, 404, 409 and 422 on an individual push are permanent refusals. Other per-order Allegro errors are retryable. After a timeout or repeated rate limit, later batches stay out of both result lists. The caller retains those changes. REST calls share a one-minute pause after 429 and retry once. Authorization requests skip that pause. Requests use a 30-second timeout.

## Requirements

Use a Node runtime with fetch, a provided Zustand store and access to the seller's orders and offers. Sending statuses requires order write permission. Valibot checks responses, `@wae/kernel` parses mapped orders and `@wae/contract` defines the adapter. Integrations cannot import domain packages. Call the adapter outside SQLite transactions. See [order sync](../../../docs/architecture/orders.md).

The [API setup](../../../apps/api/src/config/init-allegro-storage.ts) requires `ALLEGRO_CLIENT_ID` and `ALLEGRO_CLIENT_SECRET` for OAuth, `ALLEGRO_USER_AGENT` for requests, `ALLEGRO_STORE_PATH` for the account file and `ALLEGRO_INITIAL_CURSOR_UPDATED_AT_ISO_DATE` for the first pull. It checks these even in mock mode. Keep the token file private. `ALLEGRO_MOCKING_SERVICE_MODE` selects simulated authorization and channel operations at import time.

## API

### `@wae/allegro` storage and errors

| Export | Signature or shape |
| --- | --- |
| `isAllegroMocked` | Boolean indicating mock mode. |
| `StateStorage`, `AppStore` | Zustand string storage with `getItem`, `setItem`, `removeItem`, and the store type returned below. |
| `createPersistentStore({ name, storage, config }): AppStore` | Name is the storage key. Config takes strings `clientId`, `clientSecret`, `userAgent`, `initialCursorUpdatedAtIsoDate`. Only `_users` persists. Store state has user lookup, list, set, removal and token, login, code and problem setters. |
| `providePersistentStore(appStore): void` | Installs once per module instance. A second call throws `Error`. Store access before installation throws `AllegroError` with INTERNAL. Storage failures can propagate. |
| `User` | `name`, nullable `accessToken`, `refreshToken`, `deviceCode`, optional nullable `allegroLogin` and `authProblem`. A device code has `value`, `used` and optional display, expiry and interval fields. |
| `loginOfTokens(...tokens): string \| null` | First available `user_name` from decoded JWTs with integer expiry. Accepts null and undefined. Does not verify signatures or require freshness. |
| `AllegroError(code, message, cause?, details?)` | Upstream error class for Allegro. Details can include `originalStatus`, `body`, validation `issues` or `reason` BAD_DEVICE_CODE. Bad HTTP responses and malformed successful answers generally throw UNAVAILABLE with details in the cause. Network or body read failures throw UPSTREAM_TIMEOUT. |

### `@wae/allegro` accounts

| Export | Signature or shape |
| --- | --- |
| `accountNameSchema`, `AccountName` | Trimmed string of 1–40 characters. Starts with a letter or digit. Letters, digits, spaces, dots, underscores and dashes allowed. Valibot parsing rejects invalid input. |
| `AllegroAccountStatus`, `AllegroAccount` | Account has `name`, nullable `allegroLogin` and nullable ISO `connectedUntil`. CONNECTED has null authorization and problem. AUTHORIZATION_PENDING has authorization only. REAUTHORIZATION_REQUIRED has problem only. |
| `AllegroAuthorization` | `userCode`, `verificationUri`, `verificationUriComplete`, nullable ISO `expiresAt` and `interval` in seconds. |
| `AllegroAccountProblem` | ACCESS_DENIED, OTHER_SELLER, CODE_REJECTED, CODE_EXPIRED, TOKENS_REVOKED, TOKENS_EXPIRED or NOT_AUTHORIZED. |
| `CheckedAuthorization` | `{ account: AllegroAccount, approved: boolean }`. Callers sharing the same successful exchange all see approval. |
| `getAccounts(): AllegroAccount[]`, `getAccount(name): AllegroAccount` | Local snapshots sorted by name or one named account. No network request. |
| `connectAccount(name: AccountName): Promise<AllegroAccount>` | Requests a code before storing the new account. Duplicate name throws `AppError` CONFLICT. |
| `reauthorizeAccount(name): Promise<AllegroAccount>` | Requests a replacement code and keeps tokens. A failed request preserves the prior code. |
| `finishAuthorization(name): Promise<CheckedAuthorization>` | Checks a waiting code. No code or an already used code gives `approved: false`. |
| `disconnectAccount(name): { name: string }` | Deletes the local account and tokens. Does not revoke the remote app link. |

Named lookup, reauthorization, finishing and disconnect throw `AppError` NOT_FOUND for an unknown account. Code requests and exchanges can reject with `AllegroError`.

### `@wae/allegro` adapter

`createAllegroAdapter(name: string, allegroLogin: string): SalesChannelAdapter` binds an account to its seller. Operations needing access can reject with INVALID_REFERENCE for a missing account or UNPROCESSABLE for a seller mismatch, replaced account or unavailable access. See the [complete request and response types](../../contract/README.md).

| Method | Resolved result |
| --- | --- |
| `pullNewOrders({ cursor })` | `PulledNewOrders` with full orders, empty `recordedOrders`, failures, offers, `leftOut` and `nextCursor`. Supply null or the saved ISO cursor. |
| `trackOrders({ orders })` | `PulledOrders` with full and light results. Each request row has `externalId`, `sourceUpdatedAt` and `recorded`. Empty input makes no request. |
| `pushFulfillment({ orders })` | `PushedFulfillments` with `pushed` and `failures` by external id. Pass current `FulfillmentPush` snapshots. |

### `@wae/allegro/mock`

These synchronous controls change the shared in-memory mock. Restarting the process resets its orders. Simulated authorization returns pending twice before approval. The API guards its mock order routes by mode.

| Export | Use |
| --- | --- |
| `MOCK_CHANGES`, `MockChange` | List and union of CANCEL_BY_BUYER, CANCEL_BY_SELLER, TAKE_BACK_CANCELLATION, REMOVE_ONE_ITEM, REMOVE_ALL_ITEMS, ADD_PARCEL, ADD_PARCEL_WITH_ONE_ITEM, REMOVE_PARCEL, SUSPEND, PREPARE, BREAK and REPAIR. |
| `MockOrderSummary` | `externalId`, `buyer`, `status`, `fulfillmentStatus`, `items` with title and quantity, `parcels` strings, `isBroken`, `updatedAt` string. |
| `getMockOrders()`, `addMockOrder()` | Newest-first summary array or one new ready order summary. |
| `changeMockOrderInputSchema`, `changeMockOrder({ externalId, change })` | Valibot input and operation returning the changed summary. Unknown id throws INVALID_REFERENCE. Changes accumulate. TAKE_BACK_CANCELLATION resets seller status. BREAK and REPAIR alter the total check. |

### `@wae/allegro/testing`

Use with Vitest and `@wae/test`. These fixtures exercise HTTP handling through a stubbed global fetch. Use the real adapter implementation with that stub.

| Export | Signature and result |
| --- | --- |
| `TEST_CONFIG`, `BASIC_AUTH` | Test store config and matching Basic authorization header string. |
| `allegroJwt(userName, options?)`, `freshToken(userName)`, `expiredToken(userName)` | Signed fixture JWT strings. Options accept payload fields and `expiresIn` seconds. Signing errors propagate. |
| `makeUser(name, overrides?)`, `tokenResponse(accessToken, refreshToken)` | User with nullable credentials overridden as supplied, or a successful OAuth JSON Response. |
| `rawOrder(id, options?)` | Ready checkout form with free delivery. Override `offerIds`, `status`, `fulfillmentStatus`, `updatedAt`, `buyerLogin`, `buyerNote`, `sellerNote`. |
| `rawShipment(id, lineItemIds?)`, `rawOffer(id)` | Shipment with waybill and line ids, or listing with name and primary image. |
| `ordersPage(orders, totalCount?)`, `offersPage(ids)` | JSON Responses for checkout forms or offers. Counts default to array length. |
| `RawOrderOverrides`, `FakeOrder` | Optional unchecked raw fields for invalid fixtures. Fake orders require correct `id`, `status` and `updatedAt`. |
| `FakeAccount` | `{ token, orders: FakeOrder[], offers: string[], shipments?, answerPush? }`. Shipments keyed by order id accept parcel arrays, Errors for 500 or response factories. The optional push handler can override a response by order id. |
| `fakeAllegro(accounts: Record<string, FakeAccount>)` | Stubs fetch by bearer token. Returns `fetchMock`, captured `requests`, filtered `ordersRequests()`, `shipmentsRequests()` and `pushes()` strings with order id and status. Unknown tokens get 401. Successful pushes update fixtures. |
| `asAllegroError(value)` | Returns the same AllegroError or throws `Error` if the assertion fails. |

## How to use

After API store initialization, bind the seller from the saved Allegro channel. This keeps the expected login fixed even if the account name is reused.

```ts
import { createAllegroAdapter } from '@wae/allegro';
import type { Channel } from '@wae/contract';

function pull(channel: Channel) {
   const adapter = createAllegroAdapter(channel.name, channel.externalId);
   return adapter.pullNewOrders({ cursor: channel.syncCursor });
}
```

For the API's mock order page, make a change and let the next sync read it.

```ts
import { addMockOrder, changeMockOrder } from '@wae/allegro/mock';

const { externalId } = addMockOrder();
const shipped = changeMockOrder({ externalId, change: 'ADD_PARCEL' });
```

For an isolated consumer test with no store already provided, use memory storage and stub fetch before the pull. The package's own test setup already provides a store.

```ts
import { createAllegroAdapter, createPersistentStore, providePersistentStore } from '@wae/allegro';
import { fakeAllegro, freshToken, makeUser, rawOrder, TEST_CONFIG } from '@wae/allegro/testing';
import { memoryStorage } from '@wae/test';
import { expect, it, vi } from 'vitest';

it('pulls the seller’s order', async () => {
   const store = createPersistentStore({
      name: 'test', storage: memoryStorage(), config: TEST_CONFIG,
   });
   providePersistentStore(store);
   const token = freshToken('seller');
   store.getState().setUser(makeUser('shop', { accessToken: token }));
   fakeAllegro({ shop: { token, orders: [rawOrder('one')], offers: ['offer-1'] } });
   try {
      const result = await createAllegroAdapter('shop', 'seller').pullNewOrders({ cursor: null });
      expect(result.orders[0]?.externalId).toBe('one');
   } finally {
      vi.unstubAllGlobals();
   }
});
```

Run the package tests from the workspace root with `pnpm vitest run --project @wae/allegro`.
