# Finish the account fixes

Status: approved by Alex and built on 2026-12-24. Changed with Alex during the build, the same day: what counts as connected, and what happens when the page is closed. How codes are checked, with `checkAuthorization()`, was replaced by `one-check-for-codes.md` the same day.

Words: the web app **loads** from the API, the API **syncs** with the sales channel.

Fixes the last two entries of `docs/fixes.md`:

- "Another seller connected under the same name during a sync mixes orders" (fix A).
- "A shop connected again shows as 'Not syncing' at first" (fix B).

**Out of scope:** a separate "Syncing…" state for a shop. The web app doesn't change what it loads, or when.

## What goes wrong today

**A.** A sync has several steps: send staff's changes, pull new orders, read their offers, follow the tracked orders. It starts for account "x" of seller A. While it runs, "x" is disconnected and connected again as seller B. Each step of the sync looks the tokens up by the name "x", so the rest of it works with B's. A test on 2026-12-24 showed it: B's order was saved in A's shop, and the sync reported no error. A's cursor also moves to the date of B's newest order, so A's older orders could be missed once A is connected again. Changes that staff made to A's orders could be sent with B's tokens. (These two come from reading the code.)

**B.** A shop that was away for more than 30 minutes is connected again. It's a red "Not syncing" until the next sync, up to about 5 minutes, as if connecting had failed. "Not syncing" should mean that syncing keeps failing. Its orders are missing until then too, also those of a new shop.

## Fix A: a sync works for one seller only

The adapter is made for an account **and its seller**. Before each step it needs a token for, the account must still be that seller's. Otherwise the step fails, and nothing is pulled, saved or sent with the other seller's tokens.

- **The seller** of an account is what `getAccount()` gives as `allegroLogin`.
- **A new account with the same name that has no seller yet** isn't that seller's either. The step fails without sending the account's waiting code: that is for the page's check.
- **The account changes while Allegro answers** a token request: the answer belongs to the old account. The new one's tokens, seller, code and problem stay as they are, and the step fails.
- The sync reports the failure for that channel, like any other. The cursor stays, and staff's unsent changes stay unsent. The next sync works for the seller the account has then.

## Fix B: a shop counts as fine from the moment it's connected, and is synced at once

1. **A channel remembers when it was last connected** (`connectedAt`). It's late when both its last sync and its last connection are more than 30 minutes ago. `lastSyncedAt` stays what it is: when the orders were last synced.
2. **The API starts syncing the shop by itself** once the page's check has connected it, in the background: the answer doesn't wait. Only this shop is synced, after a sync of the same shop that is already running (`oneAtATime()`).

- **Connected** = the page's check got tokens because the account's own seller approved the code: for a new account, one connected again after it was disconnected, or one that got a new code. A code that was refused, expired or approved by another seller doesn't count, also when the account is `CONNECTED` afterwards because its old access still works.
- **The sync fails:** the API logs it, and the sync job tries again within 5 minutes. After 30 minutes the shop is late.
- **The page is closed before the seller approves:** as now. The sync job uses the code of an account that has a seller already, and syncs the shop by that. It skips an account without a seller (new, or added again after disconnecting): its code is only used when the page is open again before the code expires. That stays a known problem.
- **The web app** shows the new orders when it loads the next time.

## Where the logic goes

| Logic | Lives in |
|---|---|
| A: the tokens must be the seller's | `@wae/allegro`, where the tokens are obtained |
| A: which seller a channel is for | `apps/api/src/sync/accounts.ts`, which makes the adapters |
| B: when a shop is late | `@wae/kernel`, `notSyncedSince()`, which the home page and "Needs attention" use already |
| B: remembering the connection | `@wae/channel` |
| B: starting the sync | `apps/api`: the check's route, with a function in `apps/api/src/sync` that does the same steps as the sync of all channels |

The contract of the sales channel adapters doesn't change.

## Data

`channels.connectedAt` (new, always set): when the account was last connected. Existing rows get their `createdAt`; so does a channel made by `convert-old-db`. `channelSchema` has it too.

## Packages

### `@wae/allegro` (changed)

#### `createAllegroAdapter(name, allegroLogin): SalesChannelAdapter`
- Postconditions: every request of `pullNewOrders`, `trackOrders` and `pushFulfillment` is made with a token of that seller. Tokens that don't say their seller count as the account's, as now.
- Errors: `UNPROCESSABLE` when the account is another seller's or has none, with a message that names the account and says it's connected to another Allegro seller. A removed account fails as now.
- Promises: an account that was replaced while Allegro answered is left alone.

#### `checkAuthorization(name): Promise<{ account: AllegroAccount; approved: boolean }>`
- Postconditions: `account` is what it returned before. `approved` is true only when this call saved the tokens of a code that the account's own seller approved. It's false when the code still waits, was refused, expired, was approved by another seller, or isn't the account's waiting code any more, and when there was none.
- Errors: as now.

### `@wae/channel` (changed)

#### `connectChannel(tx, { type, externalId, name }): Promise<Channel>` (new)
- Postconditions: the channel exists, is enabled, has the name, and `connectedAt` is now. Everything else of an existing one stays.

#### `saveChannel(tx, { type, externalId, name }): Promise<Channel>`
- Postconditions: as now. `connectedAt` is now for a channel that is new or was disabled; otherwise it stays, because every sync calls this.

### `@wae/kernel` (changed)

#### `notSyncedSince(channel, now): Date | null`
- Postconditions: null when the channel is disabled, or when it was synced or connected in the last 30 minutes. Otherwise the last sync, or the last connection when it was never synced.

## Endpoints

### `POST /allegro/accounts/:name/authorization/check` (changed)
Same input, answer and status codes. When the check says `approved`, the account's channel is connected (`connectChannel()`) and its sync starts in the background.

## Use cases

| ID | Level | Given / when | Expected |
|---|---|---|---|
| T-1 | package | The adapter is for A; the account is B's now, with working tokens | Pulling, tracking and pushing each fail; no request for orders or offers is made |
| T-2 | package | The same, but the new account has no seller, only a waiting code | It fails; the code isn't sent and still waits |
| T-3 | package | A's refresh token is sent; before Allegro accepts it, the account is replaced by a new one | It fails; the new account is unchanged |
| T-4 | package | The same, but Allegro refuses the refresh token, and the new account is B's with working tokens | It fails; the new account is unchanged |
| T-5 | package | The account is replaced after the orders were fetched, before their offers | The pull fails |
| T-6 | package | The account was given a new code and approved by A again | It works, with the new tokens |
| T-7 | endpoint | A sync runs for A's "x"; meanwhile "x" is replaced by B's | The sync reports an error for "x"; no order is saved in A's shop and its cursor stays. The next sync saves B's order once, in B's shop |
| T-8 | package (kernel) | Synced 4 hours ago, connected 1 minute ago; the same, connected 31 minutes ago; never synced, connected 31 minutes ago; synced 10 minutes ago, connected long ago; disabled | null; the last sync; the connection; null; null |
| T-9 | package (channel) | `connectChannel()` for a new, a disabled and an enabled channel | Enabled, `connectedAt` is now; id, cursor, windows and `lastSyncedAt` stay |
| T-10 | package (channel) | `saveChannel()` for an enabled channel; for a disabled one | `connectedAt` stays; is now |
| T-11 | endpoint | A shop synced 4 hours ago and disconnected is connected again | The check answers before the sync ends. Then the shop has its new orders and a new `lastSyncedAt` |
| T-12 | endpoint | An account whose access had expired is connected again, without being disconnected | `connectedAt` is new and it's synced |
| T-13 | endpoint | A shop is connected while a sync of all channels runs that began before | It's synced |
| T-14 | endpoint | A shop is connected while it's being synced | The second sync runs after the first, not at the same time |
| T-15 | endpoint | Allegro is down when the sync starts | The check still answers 200; the cursor and `lastSyncedAt` stay; `connectedAt` is new |
| T-16 | endpoint | A connected account is checked again | No sync starts, `connectedAt` stays |
| T-17 | package (db) | The migration runs on a database with channels | Each has its `createdAt` as `connectedAt` |
| T-18 | package | `checkAuthorization()` for an account whose old tokens still work: its seller approves the new code; the code is refused; another seller approves it; it still waits; there is no code | `approved` is true; false; false; false; false |
| T-19 | endpoint | A shop whose old access still works has a new code, and Allegro refuses it, or another seller approves it | The answer is `CONNECTED`; `connectedAt` stays and no sync starts |

T-7 is written first and must fail before the change.

In the browser, with the mock mode: disconnect a shop, set its last sync to 4 hours ago in the test database, and connect it again. The home page never says "Not syncing", and the shop's orders are there.

## Docs

- `docs/fixes.md`: both entries go. A new one says that a new account isn't connected when the page is closed before the seller approves.
- `docs/architecture/orders.md`, "The app around the core": a sync works for one seller and stops when the account is another one's; a shop is synced as soon as it's connected, and is late 30 minutes after its last sync or connection.

## Build

On a branch from `dev`, with the agents `coder`, `verifier` and `reviewer`; the coder writes the tests. The main session does the browser check.

## Open questions

None.
