# Home page

Status: the page shows real data. Next: filters in the address, see "Next features".

## What it's for

Staff open the app and see at once what's wrong, what's missing and what has to be done, then how the shop is doing. Work is on the left, the shop on the right.

- **A click leads to the page where it's solved.** Nothing can be reached only by pointing.
- **Pointing shows what's behind it:** a check changes the list below, a number changes the chart. It takes 80 ms, so that crossing a block doesn't choose it.
- **With the keyboard** only the numbers do that. Tab passes every check before the list, so the list would always end at the last one.
- **Red = broken, amber = something is missing, blue = usual work.** Gold is only for the best offer.
- The nine checks always keep their places, also when they're fine.
- It fills the screen without scrolling from 1440×900 up.

The design is "Crown" (31) from the lab: `/lab/home` in dev mode has all the variations.

## How it's built

`app/page.tsx` shows the `overview-header` and the `overview-board`, which lays out the widgets: `work-overview`, `sales-overview`, `best-offers`, `buying-hours` and `delivery-share`. They share the period through `usePeriodStore`.

- **Numbers:** every widget reads the same answer of `GET /overview` through `useOverview()` of `entities/overview`. The API sends facts, and pure functions in each widget's `model` turn them into figures, columns and texts.
- **Work:** `useTasks()` of `entities/order` makes the tasks from the work list's store, and `useChannelsStore` has the channels.

## Loading

- **An update is three requests at once:** the numbers, the work list and the channels (`updateOverview()`). Each is shown as soon as it's there, and one that fails keeps its last values. Only one update runs at a time.
- **When:** on opening the page, every 5 minutes, and when the browser tab is back after more than a minute. Not in a hidden tab (`keepUpdated()`). A later visit shows the last answer at once and asks again.
- **An answer with an older `calculatedAt`** than the one on screen is ignored.
- **Before the first answer** the board has its final size, so nothing jumps: numbers and charts are at zero in the muted colour, and checks and lists are skeletons. A zero or a green tick in a check would say that everything is fine, and zeros of unknown offers mean nothing.
- **The page is prerendered,** so whatever depends on today is only rendered in the browser. Otherwise the first paint would show the day of the build.
- **An update fails while a part has nothing to show yet:** what went wrong and "Try again" are there in place of the board. One message, because a board with holes could look as if there were no work.
- **It fails later:** the numbers stay, and the header says "Couldn’t update, numbers from 14:20" with "Try again". No error dialog, it would come back every 5 minutes. The time is that of the oldest part, so the work list's and the channels' stores keep when they were loaded (`loadedAt`), whichever page loaded them.

## Motion

It shows what changed: a value moves from what's on screen to the new answer's, and one that didn't change doesn't move.

- **What moves:** numbers count, columns and delivery bars grow or shrink, the sales lines move, the buying hours change their strength. With the first answer they start from zero, except in lists.
- **How long:** 200 ms, and up to 400 more the larger the change is for its value. So 37 → 38 is quick and everything from zero takes 600 ms. A chart moves as one, as long as its largest change.
- **A late frame delays the motion** instead of skipping a part of it (`playMotion()`): the browser is still rendering the answer when the motion starts, and on a slow computer that would eat most of it.
- **Values in between look like real ones,** e.g. whole orders, and the last one is exactly the answer's. An answer during the motion starts from what's on screen.
- **Lists** match their rows by id. The first rows and new ones fade in with their real numbers, one that stays counts, and a changed order is applied at once.
- **Checks:** the first count fades in, later ones count. Becoming fine or a problem is at once, so that colours don't travel through each other.
- **Charts by day** match their columns by day, so after midnight the new one grows from zero.
- **Without motion:** another period, pointed number or month, because it's other data, not a change; a value that becomes "–"; texts and badges; a hidden tab; and `prefers-reduced-motion`.
- **Screen readers** get only the final value.

React renders only the last state; `useMotion()` puts the values in between straight into the DOM, so a frame never renders the board. Columns, bars and cells only change `transform` and `opacity`. The sales lines have to be drawn again for each frame. What's on screen is kept per group, e.g. the period (`useShown()`, `useRows()`): another group is other data and starts at its own values. There is no motion library: it's little code, in `lib/motion.ts` and `lib/rows.ts`.

## Where the numbers come from

`GET /overview` reads the numbers in one transaction, with `getAnalytics()` of `@wae/analytics`. It never calls WAPRO or a sales channel, so the page also works while they're down.

It doesn't give the tasks and the channels: a second source could say something else than the pages behind the checks. The web app has both in stores that all pages share: `useWorkListStore` with `useOrdersStore`, and `useChannelsStore` (see "The web app's stores" in `orders.md`). `tasksOf()` and `taskOfFailure()` of `@wae/kernel` make the tasks.

| On the page | Comes from |
|---|---|
| Not saved, refunds, not linked, receipts, invoices, to send | The work list's store: import failures, the worklist and the orders to refund |
| Not syncing, "Synced … ago" | The channels' store |
| Sales, orders, average order, months, buying hours | `orders.placedAt` and `total` |
| Refunded | `refunds.amount` and `createdAt` (when staff entered it) |
| Recorded in | `orders.placedAt` and `recordedAt` |
| Sent today, orders sent by day | `fulfillments.shippedAt` |
| "5 to send" next to it | The same tasks as the check "to send" |
| How orders leave | The delivery method of this month's sales |
| Best offers | `positions` with their `offerId` |
| Out of stock, running out | `products.stock` from WAPRO, and the products linked to an offer |

## Decisions

- **Worked out on every request, nothing stored.** A late cancellation or a changed rule then needs no repair.
- **One endpoint for the numbers,** so they are all for the same moment, `calculatedAt`. It's taken once the transaction has started: the request may first wait for another one, and nothing it reads may be newer.
- **A sale is every order that isn't cancelled,** refunded ones too. It counts when it was placed, with its delivery. Refunds are shown next to sales and never lower them.
- **Days and hours are Polish ones,** whatever the time zone of the process. SQLite knows no time zones, and Node 24 has no `Temporal`, so `@wae/kernel` works them out (`periodsAt()`, `shopDayOf()`, `shopHourOf()`).
- **Periods are compared up to the same time:** today with the same weekday a week ago, 7 days with the 7 before, the month with the same days of the month before.
- **"Recorded in" is the median,** by the day of recording.
- **WAPRO's stock counts,** not Allegro's. A job copies it when the API starts and 15 minutes after each run; `stockSyncedAt` says how old it is.
- **An offer's stock is what can still be sold:** pending orders are taken off first, through every offer of the product. A set of several products has as many as its scarcest one allows.
- **An empty answer from WAPRO is an error.** Applying it would delete every product and unlink every offer.
- **"Running out" is under 5 days** at the pace of the last 30, for the 20 best sellers of those days. This month's pace would say nothing on the 1st.
- **Orders are needed from the first of last month,** or 30 days back when that's earlier. Those of the old app come with the production data, see "Moving to the new database" in `orders.md`.
- **A check counts what still needs something done,** from the same store as the page behind it. So a change made on any page is in the checks at once, without a request. An order finished here stays on its page until the next load, but isn't counted.
- **Without a connected shop** (none, or all disabled) the header says "No shop connected" with a link to connect one, and the sync check says "Not connected". It's quiet, without the green tick: nothing is broken, but "Syncing" would be wrong. Both use `connectedChannels()`.
- **Stock older than an hour is old:** by then four copies were missed (`isStockOld()`). The header says from when it is, or that it was never copied, and a stock check that found nothing says "Stock unknown" instead of fine. One that found a problem still shows it.
- **The age of the stock, of tasks and of the sync follows the current time,** updated every minute. The time of the last answer would make a page that can't update look fresh.
- **"Sent today" has no comparison** with a week ago: that day is complete, today isn't.
- **"On the way" and "Arrived" aren't there.** `deliveredAt` is only set by hand, so without courier tracking WAE can't tell the two apart.
- **An order counts in every check it needs something from,** all at once: a missing link, its receipt or invoice, and a parcel. None hides another one, or staff would see "Receipts" as fine while dozens wait behind a missing link. An order that isn't linked or whose change failed is no exception. The Record button has its own rule, `recordBlocker()`.
- **Orders on hold don't count:** staff can't do anything about them now. So the pending page can have more receipts than the check. A refund still counts.
- **A parcel waits since the order was placed,** not since it was recorded: recording a late order would make it look new.
- **"Waiting longest" has one row per order,** with an icon for each thing it needs. The first icon is what comes first, and a click leads to its page. The lists behind the checks have one row per task.

## Next features

1. **Filters in the address** of the pages opened from here, so a click on "Receipts" shows only the orders waiting for a receipt.
2. **Courier tracking**, for "On the way" and "Arrived". It's in "Future work" of `orders.md`, with the rest of the plans for orders.
