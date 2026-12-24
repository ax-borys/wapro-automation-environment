# An account keeps its seller

Status: approved by Alex on 2026-12-24, not built yet.

Fixes two entries of `docs/fixes.md`, so that a shop's channel is on exactly while its seller has an account:

- "An account reauthorized as another seller leaves its old channel on". It's worse than that entry says, see below.
- "Disconnecting one of a seller's two accounts disables the shop".

**Out of scope:** the entry "A shop connected again shows as 'Not syncing' at first". Sellers who change their login on Allegro: a channel is found by its login. An account that is disconnected and connected again as another seller under the same name while a sync is still running.

## What goes wrong today

An Allegro account in WAE (e.g. "x") is stored by name, with its tokens and the seller they're for. Reconnecting accepts whoever approves the code. When that's another seller:

- **Orders get into the wrong shop.** The code can be redeemed by the page's check, but also by a sync, when the account's tokens no longer work. That sync already runs for seller A's channel, so it saves B's orders there. The next one saves them again in B's channel. Staff then see each order twice and could record both. Proved with a test on 2026-12-24.
- The same can happen when the page's check redeems the code in the middle of a sync: the rest of that sync uses B's tokens (not tested).
- A's channel stays on for good, although nobody syncs it.

## Rule 1: reconnecting never changes the seller

When a code is redeemed for an account that already has a seller, the new tokens must be for the same one. Otherwise they're thrown away.

- **The account's seller** is the `allegroLogin` that `getAccount()` gives, before the new tokens are saved.
- **An account without a seller**, i.e. a new one, takes the seller of its first tokens, as now.
- **New tokens that don't say the seller** are accepted, as now, and the account keeps its seller.
- **Refreshing tokens isn't checked:** a refresh belongs to the tokens it renews.

After a refusal:

- The tokens and the seller of the account are as before. The code is used up, so it isn't sent again.
- The problem `OTHER_SELLER` (new, next to `ACCESS_DENIED`) is stored.
- **The account's old tokens don't work:** it's `REAUTHORIZATION_REQUIRED` with that problem. The web app says "Access was approved by a different Allegro seller." where it words the other problems (`PROBLEM_MESSAGE`).
- **They still work:** it stays `CONNECTED` to its own seller, as after any refused code today. The dialog already says which Allegro account it's linked to.

To connect another seller, staff add an account, as they do for any second shop.

## Rule 2: a channel is on while its seller has an account

Disconnecting an account disables the channel only when no other account has the same `allegroLogin`, whatever that account's status. If there is another one, the channel stays on and gets the name of the account that is used from now on, as with every sync (`connectedChannels()`).

- What accounts there are is read once the transaction has started, as `connectedChannels()` does. So it doesn't matter which one is first when two are disconnected, or one is connected and one disconnected, at the same time.
- An account without a seller has no channel, as now.
- **A sync still never disables a channel.** If the file with the accounts were lost, a sync would otherwise switch off every shop without a word. Now they show as "Not syncing", which is what staff need to see. With rule 1, a sync has no channel to clean up either.

## Where the logic goes

| Logic | Lives in |
|---|---|
| Rule 1: compare the seller, throw the new tokens away, store `OTHER_SELLER` | `@wae/allegro`, with the accounts and tokens. Not in the adapter: that only asks for a token |
| Rule 2: whether a channel stays on when an account is disconnected | `apps/api/src/sync/accounts.ts`, next to `connectedChannels()`: only `apps/api` may combine the Allegro accounts with the channels in the database |
| Switching a channel on or off | `@wae/channel`, unchanged: it knows nothing about accounts |
| The message for `OTHER_SELLER` | The web app, `PROBLEM_MESSAGE` |

The contract of the sales channel adapters and the order packages don't change.

## Packages

### `@wae/allegro` (changed)

#### `checkAuthorization(name): Promise<AllegroAccount>`
- Postconditions: as now. Additionally, when another seller approved the code, the account is as described in "After a refusal". It doesn't throw for that.
- Promises: an account changed or removed while Allegro answers is left alone, as now.

#### Pulling and pushing with `createAllegroAdapter(name)`
- When it redeems a waiting code and another seller approved it, it fails like with a rejected code: the account must be authorized again. Nothing is pulled or pushed with the new tokens.

`AllegroAccountProblem` gets `OTHER_SELLER`. Both places that redeem codes use one function for rule 1.

## Endpoints

### `POST /allegro/accounts/:name/authorization/check`
Unchanged, except that `problem` can be `OTHER_SELLER`. A refused seller gets no channel.

### `DELETE /allegro/accounts/:name`
Same input, answer and status codes. The channel follows rule 2.

## Use cases

| ID | Level | Given / when | Expected |
|---|---|---|---|
| T-1 | package | An account of A whose tokens are dead; B approves the code | `REAUTHORIZATION_REQUIRED`, `OTHER_SELLER`, `allegroLogin` still A; no tokens of B are stored |
| T-2 | package | The same, but A's tokens still work | `CONNECTED`, A, with A's tokens |
| T-3 | package | A approves again | `CONNECTED`, A, with the new tokens, no problem |
| T-4 | package | After T-1, a new code is asked for and A approves it | `CONNECTED`, A, no problem |
| T-5 | package | A new account; B approves. An account that only has A in its old tokens; B approves | `CONNECTED`, B. Refused |
| T-6 | package | New tokens that don't say the seller | Accepted, the seller stays A |
| T-7 | endpoint | The tokens of A's account are dead, B approved the waiting code, and a sync runs | The sync reports an error for that channel; no order is saved; there's only A's channel; the next sync doesn't send the code again |
| T-8 | endpoint | B approves the code of A's account, on the page | The answer has `OTHER_SELLER`; B has no channel, A's is as before |
| T-9 | endpoint | A seller has accounts "a" and "b"; "a" is disconnected | One channel, on, named "b", with the same id, cursor and windows |
| T-10 | endpoint | Then "b" is disconnected too | The channel is disabled |
| T-11 | endpoint | "a" and "b" are disconnected at the same time | The channel is disabled |
| T-12 | endpoint | "b" can't be used (`REAUTHORIZATION_REQUIRED`), "a" is disconnected | The channel stays on, named "b" |
| T-13 | endpoint | Two sellers; one's only account is disconnected | Only its channel is disabled |

## Docs

- `docs/fixes.md`: the two fixed entries go.
- `docs/architecture/orders.md`, at `@wae/channel`: both rules in a line each, with their reasons: orders in the wrong shop, and the lost file.

## Build

On a branch from `dev`, with the agents `coder`, `verifier` and `reviewer`. The coder writes the tests, T-7 first: it must fail before the change.

In the browser, with the mock mode, only that connecting, reconnecting and disconnecting still work: its Allegro always has the same seller.

## Open questions

None.
