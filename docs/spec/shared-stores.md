# One store for each thing

Part 1 of 2, the refactor. Part 2 is `connect-home-page.md`, which needs this one merged first.

Status: approved by Alex on 2026-12-24, not built yet.

Several pages show the same orders, failures and channels, but some keep a copy or a list of their own, so they can say different things. After this, they all read the same stores.

**Out of scope:** the home page, which keeps its made-up numbers until part 2. How the other pages look. New endpoints.

## The rule

What more than one page shows is in one store, in its entity. Every page loads into it and reads from it, and no page or widget keeps a copy, a list of ids included. Whoever loads or changes something, all pages show it, without asking again.

| Thing | Store | Pages that load and read it |
|---|---|---|
| Orders | `useOrdersStore`, exists | Every page with orders |
| **The work list** | New, in `entities/order` | Pending, attention; home in part 2 |
| **Channels** | New, in `entities/channel` | Attention, the account's settings; home in part 2 |
| Offers with their products | `useOffersStore`, exists | The offers page. Orders have a copy, see below |

## The work list

It has the ids of the worklist in display order, the ids of the orders to refund (one can be both), and the failures that aren't dismissed. The orders themselves are only in `useOrdersStore`. null = not loaded yet.

- **Loading it** is one function for every page: `GET /order/worklist` (finished since the start of today, as now) and `GET /order/attention`. When either request fails, the lists stay as they were and the caller gets the error.
- **Loads at the same time:** a page that opens shares a load that's already running. A load that has to show something that just happened waits until the running one is over, also when that one fails, and then makes its own requests: after a sync, after a refused recording, and after a dismiss window is changed. Several that wait share the next load. Nothing else waits: changes are sent at once, and an older load can't undo them.
- **What an answer does:** orders already on the worklist keep their places, and new ones come where `mergeOrders()` puts them. Orders that aren't in the answer go: someone else finished them, and their old copy would count as work forever.
- **An order changed here** gets onto the lists it now belongs to, e.g. a restored one onto the worklist. It belongs to the worklist when it's pending, has items to send, or was finished today; to the refunds when it needs one. It stays where it is until the next load, so a card doesn't vanish under staff's hands.
- **A change made while an answer was on its way** wins over that answer, as in `useLoadOrders()`: for the order's data and for its place on the lists.
- **A dismissed failure** goes at once.

### The pages

- **Pending** shows the worklist itself; the `orderIds` of its own store go. Orders another page has loaded are there when it opens, without a request. It loads the list only when nobody has yet, when asked, and after a refused recording. It still syncs the channels the first time it's opened, also when another page has loaded the list before.
- **Attention** shows the orders to refund and the failures. It loads when it opens and after a dismiss window is changed, as now. Until its first load it shows what the store has. An order whose refund is recorded here stays, shown as refunded, until the next load.

## Channels

- The warning on the attention page and the settings read the same channels, loaded with `GET /channel`. null = not loaded yet.
- They're loaded again after a sync that staff start, and after an account is connected or disconnected. Saved settings replace the channel in the store.

## Offers and delivery methods

An order comes from the API with its offers, their products, and the product of its delivery. These copies follow the latest that arrived:

- When offers or delivery methods are loaded or changed, every order in the store that has them gets their products, as `setOfferItems()` and `setDeliveryProduct()` do now for a change.
- When orders are loaded, the offers in `useOffersStore` that they have get their title, picture and products, and unknown ones are added. An empty store (null) stays empty: a few offers aren't all of them.

## The API

`GET /overview` no longer gives `tasks` and `channels`: a second source could say something else. It's left with the numbers and `calculatedAt`. No page uses it yet.

- Their fields leave `overviewSchema`, and what only they use leaves `get-overview.ts`, with its tests. The tests of everything else stay.
- `tasksOf()` with its tests stays in `@wae/kernel`, and so do `taskSchema` and its types. The task of a failure moves there from `apps/api`, next to `tasksOf()`. Neither has a user until part 2.

## Tests

The web app tests functions and stores, not components, so keep the logic above out of React.

| ID | Given | Expected |
|---|---|---|
| T-1 | A pending order is recorded, through the store | Every reader of the store has it as recorded; it keeps its place on the worklist |
| T-2 | An order on the worklist isn't in the next answer | It's off the list |
| T-3 | An order recorded here while the list was loading; the answer still has it pending | It stays recorded and on the list |
| T-4 | An order changed here while the list was loading; the answer doesn't have it | It's on the lists it belongs to |
| T-5 | An answer with 2 new orders | Both are added after the last pending one, the others keep their places |
| T-6 | One order only needs a refund; one needs a refund and has items to send | Only to refund; on both lists |
| T-7 | A cancelled order that isn't on the worklist is restored | It's on the worklist |
| T-8 | An order recorded yesterday gets its last parcel here; then the list is loaded again | It keeps its place; it's gone |
| T-9 | Two pages open at the same time | One request to each endpoint, both callers get the result |
| T-10 | One of the two requests fails | The lists are unchanged, the caller gets the error |
| T-11 | A failure is dismissed | It's off the list, and its order has `dismissedAt` |
| T-12 | Offers are loaded with a link a colleague made; delivery methods too | The orders' copies have the products |
| T-13 | Orders are loaded with a newer link; with an unknown offer | The offers' store has the link; has the offer |
| T-14 | Orders are loaded while the offers' store is null | It stays null |
| T-15 | A channel's settings are saved | All readers have the new channel |
| T-16 | `GET /overview` | It passes the smaller `overviewSchema`, without `tasks` and `channels` |
| T-17 | The task of a failure with and one without an `orderId` | Kind `failure`, its `reason`, waiting since its `createdAt` |
| T-18 | A load after a sync, while a page's load is running | It asks only once that one is over, and the lists have what its own answer has |
| T-19 | Two such loads while a page's load is running | One more request to each endpoint, both callers get its result |
| T-20 | Such a load while a page's load is running, which then fails | It still makes its own requests and shows them; only the page gets the error |

## Check in the browser

With the mock mode of `orders.md`:

1. Pending, attention, history, offers, delivery methods and settings work as before, also with no orders and with the API stopped.
2. Restore an order on the history page, then open pending: it's there.
3. Open attention first, then pending: the orders are there at once, and the channels are still synced.
4. Link a product on the offers page: the order's card on pending has it.
5. Record an order and scroll: no card moves or vanishes until the orders are pulled.

## Steps

1. The work list, with the pending and attention pages on it.
2. The channels, with the attention and settings pages on them.
3. The offers' and delivery methods' copies.
4. `tasks` and `channels` leave `GET /overview`.
5. The rule in one line in `apps/web/AGENTS.md`, and what `docs/architecture/home-page.md` says about the endpoint. Then the check in the browser.

Agents: `coder`, `verifier`, `reviewer`. No `tester`: the API only loses two fields, and the functions are tested by the coder.
