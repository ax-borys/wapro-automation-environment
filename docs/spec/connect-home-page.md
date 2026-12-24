# Connect the home page

Part 2 of 2, the page. It needs part 1, the shared stores, merged first: see "The web app's stores" in `docs/architecture/orders.md`.

Status: approved by Alex and built on 2026-12-24.

The home page shows real data instead of made-up numbers. The design stays as it is, except for the few places below where the mock had something the API doesn't.

**Out of scope:** the API, the shared stores (except for one fix, see "Two loads at once", and when each was loaded, see "Loading") and the other pages, filters in the address, courier tracking, the lab (`/lab/home` has its own data).

## Where the data comes from

| Part of the page | Comes from |
|---|---|
| Six of the nine checks (not saved, not linked, refunds, receipts, invoices, to send), the list below them, "5 to send" | The work list of part 1, the same the pending and attention pages show |
| The sync check, "Synced … ago" | The channels' store of part 1 |
| Out of stock, running out | `lowStock` of `GET /overview` |
| Everything else | `GET /overview`, in a new store in `entities/overview` |

- **The tasks** are `tasksOf()` of `@wae/kernel` for every order on the work list, once for an order on both of its lists, and one for each failure. The longest waiting first.
- So a check counts the orders on the page behind it that still need something done, and a change made on any page is in the checks at once, without a request. An order finished here, e.g. recorded or refunded, stays on its page until the next load, but isn't counted.
- The page loads the work list and the channels with the functions of part 1.

## Loading

- An update is three things at once: `GET /overview`, the work list and the channels. Each is shown as soon as it's there. A part that fails keeps its last values.
- Every widget with numbers reads the same answer, checked with `overviewSchema` of `@wae/contract`, through `useOverview()`. Until the first answer it gives an empty overview, all zeros with the right days and hours, and says that it's loading.
- **First visit:** the whole board at once, see "Before the first answer". It may take a while: the API's transaction waits for others, e.g. for recording receipts.
- **Later visits** show the last answer at once, ask again, and move to the new values.
- **While the page is open** it asks again every 5 minutes, and when the browser tab becomes visible after more than a minute. Not while the tab is hidden. The pointed check or number and the period stay as they are.
- One update at a time. An answer with an older `calculatedAt` than the one on screen is ignored.
- **The first update fails**, any part, with nothing to show for it yet: in place of the board, what went wrong and "Try again". No error dialog.
- **A later one fails**, any part: the numbers stay, and the header says "Couldn't update, numbers from 14:20" (of the oldest part) with "Try again". No error dialog: it would come back every 5 minutes. The next success clears it.
- For that time, the work list's and the channels' stores keep when they were last loaded (`loadedAt`), whichever page loaded them.

### Two loads at once

A fix in the stores of part 1, because this page loads the channels often. Of two loads the one asked for later should win, but so far that's only true of each channel's and offer's data, not of which ones are in the list: when the older answer arrives last, a new channel or offer is missing until the next load.

- `loadChannels()` and `loadOffers()`: once an answer is shown, one that was asked for earlier no longer changes which channels or offers are in the list.
- Offers that loaded orders added after `loadOffers()` asked stay in the list, also when its answer doesn't have them.
- A load that fails doesn't count: an older answer that arrives after it is shown.

## Before the first answer

The board has its final size from the start, so nothing jumps.

| Part | Shows |
|---|---|
| Numbers | 0 (`0 zł`, `0 min`), in the muted colour, without a change or a note next to it |
| Charts, buying hours | Their axes, with every value at zero |
| The nine checks | Their names, with a skeleton where the count and the detail go. Never a zero or a green tick: that would say everything is fine. The ones whose store another page has filled have their counts at once |
| Lists: tasks, best offers, deliveries | Skeleton rows: zeros of unknown offers mean nothing |
| Header | The day; a skeleton for "Synced" |

- Zero is also a real answer, e.g. at 7 in the morning. The muted colour tells the two apart, and `aria-busy` does for screen readers.
- The page is prerendered at build time, so anything that depends on today (the day, columns, ticks) is only rendered in the browser. Otherwise the first paint shows the day of the build.

## Motion

It shows what changed: every value moves from what's on screen to what the new answer says. A value that didn't change doesn't move.

- **What moves:** the numbers count, columns and delivery bars grow or shrink, the sales lines and their area move, the buying hours change their strength. With the first answer they start from zero, except in lists, see below.
- **How long** depends on the difference: `200 ms + 400 ms × |to − from| / max(from, to)`. So 37 → 38 orders takes about 210 ms, and anything from zero 600 ms. A chart moves as one, with the duration of its largest change. When its highest value changes, so does its scale: then every column moves to its new height.
- **Curve:** `cubic-bezier(0.23, 1, 0.32, 1)`, the same for a number and its chart. No stagger, no bounce.
- **Values in between** look like real ones: whole orders, whole złoty, whole minutes. The last one is exactly the answer's.
- **A late frame delays the motion** instead of skipping a part of it: it goes on by at most 40 ms per frame, so on a slow computer it takes longer.
- **An answer during the motion** starts from what's on screen at that moment, not from the old target.
- **Lists:** rows are matched by id (tasks by kind and id, deliveries by name), and only within the same period.
  - The first time, rows fade in over 200 ms with their real numbers.
  - Later, a row that stays counts to its new numbers. A new one fades in, one that's gone just goes, and a changed order is applied at once.
- **Checks:** the skeleton gives way to the count, which fades in over 200 ms. Later counts count like other numbers. A check that becomes fine, or stops being fine, changes at once: colours don't travel through each other.
- **Charts by day** match columns by day. After midnight the new day grows from zero. The sales lines don't animate into a new month.
- **At once, without motion:**
  - Changing the period or pointing at another number: staff do it all the time, and it's other data, not a change of it.
  - `prefers-reduced-motion`: values, rows and charts. The skeleton doesn't pulse.
  - A hidden tab: it shows the final values when it's back.
  - A null, e.g. "Recorded in" becoming "–".
  - Badges with changes, notes and texts: they appear with their final value.
- **Screen readers** get the final value only, never the ones in between.
- **Cost:** `transform` and `opacity` where possible, and no React render of the board for each frame. Digits have equal widths (`tabular-nums`), so nothing next to a counting number shakes. No motion library.

## What each part shows

Days come as `YYYY-MM-DD` and are shown as that day in any time zone of the browser. "Today" and the current hour are the Polish ones of `calculatedAt` (`shopDayOf()`, `shopHourOf()`), not of the browser's clock. How long a task waits and a channel is late follow the current time, updated every minute.

### Header

- The day of `calculatedAt`, and "Synced … ago" as now.
- No connected channel (none, or all disabled): "No shop connected" with a link to `/integrations/allegro/configuration`, instead of "Synced".
- Old stock: "Stock from 09:15" in amber, with the date when it isn't from today; "Stock never copied" when `stockSyncedAt` is null.

### Checks

- **Out of stock:** `lowStock` with `stock` 0. **Running out:** the rest of `lowStock`. Both in the order of the API, no longer from this month's best offers.
- **When the stock is old or was never copied**, a stock check without a problem isn't "fine": it says "Stock unknown", without the green tick. One with a problem shows it as usual.
- **Without a connected channel** (none, or all disabled) the sync check isn't "fine" either: it says "Not connected", quiet and without the green tick, and doesn't count as a problem.
- The six about orders count the tasks by `kind`.
- The list behind a stock check shows how many pieces are left where the best offers show the units sold.

### Tasks

The tasks are facts, so the page words them:

| Kind | Title | Description |
|---|---|---|
| `failure`, `orderId` null | Order not saved yet | `reason` |
| `failure`, with an `orderId` | Change not saved yet | `reason` |
| `unlinked` | The buyer | "Not linked: " and the titles of the items |
| `refund` | The buyer | "Cancelled after recording: " and the items |
| `receipt`, `invoice`, `send` | The buyer | The items |

- Items are "2 × Title", with commas between them. A buyer that is null is "No name given", as on the order card.
- **An order has a task for everything it needs, at once:** a missing link, its document and a parcel. None hides another one. An order on hold, or with nothing left, has none of these. A parcel waits since the order was placed.
- "Waiting longest" has one row per order (`orderId`, or `id` without one): the buyer, the items and an icon for each thing it needs. A click leads to the page of what comes first: failure, link, refund, document, parcel. The number next to it counts the rows.
- The list behind a check has one row per task, so its key is its `kind` and `id`.
- "Nothing to do" shows today's recorded documents (the last row of `recording`) and orders sent (the last of `days`). "Parcels arrived" goes: WAE doesn't know it.

### Numbers and their charts

| Number | Value | Next to it | Chart |
|---|---|---|---|
| Sales, Orders, Average order | `sales[period]` | Change against `before` | As now: this month against last from `days`; orders and average from `hours` (today) or the days of the period |
| Refunded | `sales[period].refunded.amount` | Number of orders | `days[].refunded`, last 4 weeks |
| Recorded in | `minutes` of today, "–" when null | Change against the same weekday a week ago; nothing when either is null | `recording`; a day without any has no column and says "Nothing recorded" |
| **Sent today** (was "On the way") | `sent` of today | "5 to send": the `send` tasks | `days[].sent`, last 4 weeks |

"Sent today" isn't compared with a week ago: that day is complete and today isn't.

### Best offers, buying hours, deliveries

- Best offers: `offers[period]`, as now. The stock note uses `isLowStock()` of `@wae/kernel`: "Out of stock" at 0, else the days left. An offer without a linked product has no note.
- Buying hours: `ordersByHour`, as now.
- How orders leave: the 4 most used methods, and the rest together as "Other". Shares are of all orders. Without orders this month: "Nothing sold yet."

## Shared rules

| Rule | Lives in |
|---|---|
| `isStockOld(stockSyncedAt, now)`: null, or more than an hour ago (four copies were missed) | `@wae/kernel`, next to the other stock rules |
| `tasksOf()`, the task of a failure, low stock, `Period`, Polish days and hours, late channels | `@wae/kernel`, exist already: use them |

## What goes

- `entities/overview/`: `mock.ts`, `stock.ts` with its test, and every type `@wae/contract` or `@wae/kernel` has now.
- `public/mock`.
- In `docs/architecture/home-page.md`: the warning not to deploy, "To make the page real", the "On the way" row and step 1 of "Next features". New there: where each part's data comes from and why, how the page loads and refreshes, what moves and why, and what it shows with old stock.

## Tests

The web app tests functions, not components, so keep the logic above in functions without React. Test data is one typed `Overview` fixture, not the mock.

| ID | Given | Expected |
|---|---|---|
| T-1 | `hours` and `days` for each period | 24, 7 and month-to-date columns; their sum is `sales[period]`; the current hour or day is marked |
| T-2 | `calculatedAt` is `2026-12-22T23:30Z`, the browser is in UTC | The current hour is 0, the day is Wednesday, 23 December |
| T-3 | The 1st of a month | Sales against last month: one day against a whole month; the 4 weeks of refunds and parcels still have 28 columns |
| T-4 | Today's `minutes` null; the one a week ago null | "–" without a change; the value without a change |
| T-5 | Every kind of task, a null buyer, several items | The texts of the table |
| T-6 | One order with `refund` and `send`; a failure with and one without an `orderId` | Different keys; one row per order, that starts with what comes first |
| T-7 | `lowStock` with stock 0 and with 3 days left | One in each stock check, in the API's order |
| T-8 | No low stock, `stockSyncedAt` 10 minutes ago, 61 minutes ago, null | Fine; unknown; unknown |
| T-9 | Low stock, and the stock is old | The problem is shown |
| T-10 | 6 delivery methods; 4; none | 4 and "Other", shares of all orders; 4; the empty text |
| T-11 | No channels; all disabled; one late | "No shop connected" and a sync check that says "Not connected", twice; the sync check has a problem |
| T-12 | An answer older than the one shown; a failed update; a success after it | Ignored; the numbers and a note; the note is gone |
| T-13 | `isStockOld`: exactly an hour, a second more, null | false, true, true |
| T-14 | The empty overview for `2026-12-23T13:20Z` | 24 hours, 53 days, 14 recording days, 7 × 24 zeros, no offers; passes `overviewSchema` |
| T-15 | Duration of 0 → 0, 37 → 38, 0 → 5, 5 → 0, 100 → 50 | No motion; about 210 ms; 600; 600; 400 |
| T-16 | A value at the start, in between and at the end of the motion | `from`; a whole number between the two; exactly `to` |
| T-17 | Rows before and after: one kept, one new, one gone, order changed; then another period | Kept rows start from their old numbers, the new one from its own; another period starts from its own numbers |
| T-18 | 10 orders wait for a receipt; one is recorded, through the store | From 10 receipts and 10 to send to 9 receipts and 10 to send, without a request |
| T-19 | An unlinked order; its offer gets a product (`setOfferItems()`) | No longer "not linked"; still in "receipts" |
| T-20 | A failure of an order that waits for a receipt is dismissed | No longer "not saved"; still in "receipts" |
| T-21 | A work list with every kind of task, one order on both of its lists, one refunded here and still on the list | Each check counts exactly the orders that still need it, so not the refunded one; the longest waiting is first |
| T-22 | Two loads of the channels, the later one with a new channel; the older answer arrives last. The same with offers | The new one stays in the list |
| T-23 | The later of two loads fails, then the older answer arrives | The older answer is shown |
| T-24 | An order with an unknown offer is loaded while the offers are loading; their answer doesn't have it | The offer stays in the list |

## Check in the browser

With the mock mode of `orders.md`, light and dark, at 1440×900 without scrolling, and on a phone's width:

1. A new database: zeros, empty lists and no errors.
2. An account connected and synced, orders linked, recorded, cancelled, broken: each check, its list and link, each number with its chart, all three periods.
3. The API stopped before the first load, then started: the message, then "Try again" works.
4. The API stopped while the page is open: the numbers stay, with the note.
5. A slow answer, 5 seconds: zeros, skeletons and nothing that says "fine"; then everything moves at once and nothing jumps. The first paint of a production build has no wrong day.
6. An answer with a few changes, and one that comes during the motion. A second answer without changes: nothing moves.
7. Changing the period and pointing during the motion: at once, and the numbers are right.
8. With reduced motion: no counting, growing or pulsing.
9. A slowed-down CPU (4×): the motion of the first answer stays smooth.
10. Record an order, refund one, link a product and dismiss a failure on their pages, and go home each time, also with the API stopped after the change: the checks are right at once.
11. Click a check: once the page behind it has loaded, it shows as many orders that need it as the check counted. New orders that came while the home page was open are there at once, without a request.
12. The first visit starts on the home page: the pending page still syncs the channels when it's opened.

## Steps

1. The fix in "Two loads at once", with its tests.
2. `isStockOld()`, the fixture and the functions with their tests.
3. Loading, the state before the first answer and both failures.
4. The widgets, one after another, without motion. Then delete what goes.
5. Motion, once everything shows the right values.
6. The docs.
7. The check in the browser, once the review's fixes are in and every check passes.

**Who checks in the browser:** the main session, not an agent. It uses Chrome and the mock mode with new database files, sends problems to the `coder`, and repeats the checks a fix affects. At the end it tells Alex which checks it couldn't do. Alex judges how the motion feels.

Agents: `coder`, `verifier`, `reviewer`. No `tester`: no endpoint changes, and the functions are tested by the coder.
