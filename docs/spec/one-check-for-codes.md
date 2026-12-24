# One check for approval codes

Status: approved by Alex and built on 2026-12-24. T-15 was added after the review, the same day.

Words: the web app **loads** from the API, the API **syncs** with the sales channel. A **code** is what Allegro gives for connecting an account; the seller **approves** it on allegro.pl, and WAE **sends** it to Allegro to get the account's access (tokens).

Fixes both entries of `docs/fixes.md`:

1. "A new account isn't connected when the page is closed before the seller approves".
2. "The page can lose the tokens of an approved code".

**Out of scope:** telling staff that a shop was connected while they were elsewhere. An API that runs as several processes: WAE has one.

## What goes wrong today

Two places send codes, each with its own rules: the page's check (`checkAuthorization()`), and a sync that needs tokens (`obtainAccessToken()`). Tests on 2026-12-24 showed both problems:

1. **A sync only sends the code of an account that has a seller already.** A new account, or one added again after disconnecting, is skipped. When the page is closed, nobody sends its code before it expires.
2. **Allegro accepts a code only once.** When both send it at the same moment, one gets the tokens and the other is refused. If the refusal is handled first, the page throws the tokens away, and the account needs a new code.

A smaller one of the same kind: staff reconnect an account whose access still works, and close the page. A sync doesn't need the code then, so the approval is lost, and the account stops working when its old access ends.

## The change

1. **Only the check sends codes** (`finishAuthorization()`, see "Packages"). Getting tokens for a sync uses the stored ones and renews them, but never sends a code.
2. **Every sync first checks all waiting codes,** then syncs the shops, including the ones it just connected. So an approved account is connected within about 5 minutes with the page closed, or at once when staff press refresh.
3. **A code is sent by one request at a time.** Whoever checks it meanwhile, e.g. the page in two tabs or the page and a sync, waits for the same answer.

What follows from that:

- **The page is open:** as now. It checks every few seconds, and the shop is synced in the background.
- **An account that waits for approval** and has no working access is reported by the sync as now, but the reason says that it waits for approval on Allegro.
- **A code that was refused, expired or approved by another seller** gives the account the same problem as when the page checks it.
- **A check fails,** e.g. Allegro is down: it's logged, the code keeps waiting, and the other checks and the shops go on. The checks run at the same time, so a slow Allegro delays the sync by one request at most (30 seconds).
- **A code is approved while a sync or a push renews the old access:** the tokens of the code stay, whatever Allegro answers to the renewal. (Added after the review on 2026-12-24.)
- **The access turns out to be revoked in the middle of a sync** while a new code waits: that sync fails for the shop, and the next one checks the code first.

## Where the logic goes

| Logic | Lives in |
|---|---|
| Sending a code, one request at a time, and what the answer means | `@wae/allegro`, `finishAuthorization()`, with the accounts |
| Checking all waiting codes before a sync, and connecting the channels | `apps/api/src/sync`, with the same function for the page's route |
| The words in the dialog | The web app |

The database, the endpoints' inputs and answers, and the contract of the sales channel adapters don't change.

## Packages

### `@wae/allegro` (changed)

#### `finishAuthorization(name): Promise<{ account, approved }>` (was `checkAuthorization()`)
- Renamed, with its file, which is next to `start-authorization.ts`: Allegro can't be asked only whether a code was approved. An approved code's answer has the tokens, once, so asking also connects the account. The old name goes everywhere in the code; the endpoint keeps its own, because the web app does only check.
- Postconditions: as now. `approved` is true for every caller that waited for the request that connected the account.
- Errors: as now, for every caller that waited.
- Promises: a code is never sent twice at the same time. An account that was removed, replaced or given a newer code while Allegro answers is left alone, as now.

#### `createAllegroAdapter(name, allegroLogin)`
- Postconditions: as now, but it never sends a code.
- Errors: `UNPROCESSABLE` when there is no working access. While a code waits, the message says that the account waits for approval on Allegro; otherwise that it must be connected again. The rules for another seller's account stay.

## Endpoints

### `POST /allegro/accounts/:name/authorization/check` (unchanged)

### `POST /order/sync`
Same input, answer and status codes. It first checks the waiting codes, so the answer also has the shops that were connected by that.

## The web app

The dialog says "You can close this. The account connects once you approve, while this page is open." It becomes: "You can close this. The account connects within a few minutes after you approve, also when this page is closed."

## Use cases

| ID | Level | Given / when | Expected |
|---|---|---|---|
| T-1 | endpoint | A new account; its seller approved the code; nobody checks it; a sync runs | The account is `CONNECTED`; its shop exists, with `connectedAt` now; its orders are saved by the same sync, and the answer has the shop |
| T-2 | endpoint | An account was disconnected and added again; the seller approved; a sync runs | The old channel is on again, with its id, cursor and windows, and is synced |
| T-3 | endpoint | An account whose access still works got a new code, which was approved; a sync runs | It has the new tokens; `connectedAt` is new |
| T-4 | endpoint | An account whose access had expired got a new code, which was approved; a sync runs | The same sync saves its orders; the code was sent once |
| T-5 | endpoint | A new account's code isn't approved yet; a sync runs, then the seller approves, then another one runs | After the first: no shop, `AUTHORIZATION_PENDING`. After the second: as in T-1 |
| T-6 | endpoint | The code was refused; expired; approved by another seller than the account's; a sync runs | The account has `ACCESS_DENIED`; `CODE_EXPIRED`; `OTHER_SELLER`. No shop is created, no order saved. The next sync doesn't send the code |
| T-7 | endpoint | Two accounts; checking the code of one fails, the other is connected | The other shop is synced; the code still waits |
| T-8 | endpoint | The page checks a code while a sync checks it, and the seller approved | It's sent once; the page's answer is `CONNECTED`; there is one shop, synced |
| T-9 | endpoint | An account without working access waits for approval; a sync runs | The answer has its shop, with an error that says it waits for approval |
| T-10 | package | Two checks of the same code at once: approved; refused; Allegro is down | One request. Both get `approved: true`; both the problem; both the error, and the code still waits |
| T-11 | package | A check after one that failed or found the code waiting | Sends the code again |
| T-12 | package | Two accounts are checked at once | Two requests, each with its own answer |
| T-13 | package | The adapter is used while a code waits: without tokens; with revoked ones; with working ones | Fails without sending the code; fails, and the code still waits; works |
| T-14 | package | An account is replaced by a new one with the same name while its code is checked | The new account is unchanged, and its own code can be checked at once |
| T-15 | package | The adapter renews the old access; before Allegro answers, a check finds the code approved; then the renewal is accepted | The account keeps the tokens of the code, and the adapter goes on with them. Without an approval meanwhile, the renewed tokens are saved as now |

T-1 and T-8 are written first and must fail before the change. In T-8 the sync gets Allegro's answer first.

Tests of `obtainAccessToken()` that send a code are moved to the check when it doesn't have the case yet, and removed otherwise.

In the browser, with the mock mode: add an account, go to the pending page at once and press refresh until the shop is connected (the fake Allegro confirms a code at the third check). Its orders are there, and the accounts page says "Connected".

## Docs

- `docs/fixes.md`: both entries go, and it says that nothing is known at the moment.
- `docs/architecture/orders.md`, "The app around the core": only the check sends codes, and every sync starts with it. The sentence about a late shop that stays "Not syncing" when the sync job used the code goes, because that can't happen any more.

## Build

On a branch from `dev`, with the agents `coder`, `verifier` and `reviewer`; the coder writes the tests. The main session does the browser check.

## Open questions

None.
