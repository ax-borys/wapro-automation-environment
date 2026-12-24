# Home page

Status: the page is built, and `GET /overview` gives the real numbers and the web app's stores have the work, but the page still shows made-up ones. **Don't deploy it before they're connected.** Next: connect them.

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

`app/page.tsx` only lays out the widgets: `overview-header`, `work-overview`, `sales-overview`, `best-offers`, `buying-hours` and `delivery-share`. They share the period through `usePeriodStore`.

Every widget reads `useOverview()` of `entities/overview`. The `Overview` type is the list of what the page needs, already worked out: the widgets only show it.

To make the page real:

- Put `GET /overview` behind that hook, with the `Overview` type of `@wae/contract`, and add a loading state. The two types aren't the same: e.g. the moment is `calculatedAt` instead of `at`, and `stock` can be null.
- Take the tasks and the channels from the stores the other pages use, see below.
- Delete `entities/overview/mock.ts` and `public/mock` (two widget tests use the mock too).
- Use `isLowStock()` of `@wae/kernel` instead of the 5 days in `entities/overview/stock.ts`.

## Where the numbers come from

`GET /overview` reads the numbers in one transaction, with `getAnalytics()` of `@wae/analytics`. It never calls WAPRO or a sales channel, so the page also works while they're down.

It doesn't give the tasks and the channels: a second source could say something else than the pages behind the checks. The web app has both in stores that all pages share: `useWorkListStore` with `useOrdersStore`, and `useChannelsStore` (see "The web app's stores" in `orders.md`). `tasksOf()` and `taskOfFailure()` of `@wae/kernel` make the tasks.

| On the page | Comes from |
|---|---|
| Not saved, refunds, not linked, receipts, invoices, to send | The work list's store: import failures, the worklist and the orders to refund |
| Not syncing | The channels' store |
| Sales, orders, average order, months, buying hours | `orders.placedAt` and `total` |
| Refunded | `refunds.amount` and `createdAt` (when staff entered it) |
| Recorded in | `orders.placedAt` and `recordedAt` |
| Orders sent by day | `fulfillments.shippedAt` |
| How orders leave | The delivery method of this month's sales |
| Best offers | `positions` with their `offerId` |
| Out of stock, running out | `products.stock` from WAPRO, and the products linked to an offer |
| On the way, arrived | **Missing.** `deliveredAt` is only set by hand, so without courier tracking WAE can't tell the two apart |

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

## Next features

1. Connect the page to `GET /overview`, see "How it's built".
2. **Filters in the address** of the pages opened from here, so a click on "Receipts" shows only the orders waiting for a receipt.
3. **Courier tracking**, for "On the way" and "Arrived". It's in "Future work" of `orders.md`, with the rest of the plans for orders.
