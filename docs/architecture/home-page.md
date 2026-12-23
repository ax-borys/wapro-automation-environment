# Home page

Status: the page is built, its numbers are made up. **Don't deploy it before they're real.** Branch: `feature/home-page`. Next: agree on the analytics (see "Open questions").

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

Every widget reads `useOverview()` of `entities/overview`. The `Overview` type is the list of what the page needs, already worked out: the widgets only show it. To make the page real, replace the mock behind that hook, add a loading state, and delete `entities/overview/mock.ts` and `public/mock` (two widget tests use the mock too).

## Where the numbers can come from

| On the page | We have | Missing |
|---|---|---|
| Not syncing, not saved, refunds, not linked, receipts, invoices, to send | Everything: channels, failures and orders. The other pages already show them | One request for the page |
| Sales, orders, average order, months, buying hours | `orders.placedAt` and `total` | What counts as a sale |
| Refunded | `refunds.amount` and `createdAt` (when staff entered it) | – |
| Recorded in | `orders.placedAt` and `recordedAt` | Whether it's the average or the middle order |
| Orders sent by day | `fulfillments.shippedAt` | – |
| How orders leave | `fulfillments.deliveryMethodId` | – |
| Best offers | `positions` with their `offerId` | – |
| Out of stock, running out | `products.stock` from WAPRO, and the products linked to an offer | Regular syncing: it's copied only when someone opens a page that lists products. Which stock counts, and how a set of several products is counted |
| On the way, arrived | `SHIPPED` orders. `deliveredAt` is only set by hand | Courier tracking. Until then WAE can't tell the two apart |

Rules in the mock that nobody has confirmed yet:

- Best sellers are the offers of this month. "Running out" is under 5 days of stock at this month's pace.
- Today is compared with the same weekday a week ago until the same time, 7 days with the 7 before, the month with the same days of the month before.
- "Recorded in" is compared with the same weekday a week ago.

## Open questions

1. **Where are the numbers worked out?** On each request from the orders, or ahead of time into a table of their own?
2. **What is a sale?** Every order or only recorded ones, with or without the delivery, by the day it was placed or recorded? Do refunds lower it, or only show next to it?
3. **Which stock counts,** WAPRO's or Allegro's? They can differ.
4. **How far back do we need orders?** "December against November" needs two whole months. Orders of the old app come with the production data, see "Moving to the new database" in `orders.md`.
5. **One endpoint for the page, or one for each widget?** One is simpler; with several, a slow number doesn't hold up the rest.

## Next features

1. Agree on the analytics, then build the endpoint and connect the page.
2. **Filters in the address** of the pages opened from here, so a click on "Receipts" shows only the orders waiting for a receipt.
3. **Courier tracking**, for "On the way" and "Arrived". It's in "Future work" of `orders.md`, with the rest of the plans for orders.
