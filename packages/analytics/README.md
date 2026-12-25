# @wae/analytics

Computes the sales, recording, shipping and stock figures for the home page from WAE's SQLite database. The web app gets tasks and channel health separately.

## Core concepts

A sale is an order whose current status is anything except `CANCELLED`. It counts at `placedAt`, including delivery, even after a refund. Money is in grosze. A later cancellation changes earlier figures because the service reads current rows. See the [home page decisions](../../docs/architecture/home-page.md).

## How it works

The service reads one snapshot. Polish calendar periods end just before `at`. Today compares with the same weekday last week, the last seven days including today with the preceding seven, and the month with the previous month. Comparisons stop at the equivalent local time or the end of a shorter month.

Offer units use the charged quantity, or the quantity left before recording. Stock always reflects the current copy, even for an earlier `at`. Pending orders reserve products through all linked offers. The scarcest product limits a bundle. Unlinked offers have unknown stock. The service checks the top 20 offers by units over 30 days including today. Sold out comes first, then fewer than five days left at that pace.

## Requirements

Pass a Drizzle `Tx` from `@wae/db` and a valid `Date`. Take the time inside the transaction since the queue can delay it. The kernel supplies calendar and stock rules, and `@wae/lib` supplies median and collection helpers. Domain imports and `@wae/allegro` are forbidden. No WAPRO connection is needed.

## API

`getAnalyticsInputSchema` checks `{ at: Date }`. `getAnalytics(tx, { at }): Promise<Analytics>` returns the [contract](../contract/README.md) below. Reads have no side effects. An empty database gives zero counts and empty lists. Database errors propagate.

| Field | Meaning |
| --- | --- |
| `sales` | Orders, revenue, previous totals and refunds for `today`, `week`, `month`. Refunds include compensation by entry time and count distinct orders. |
| `hours`, `days` | Today's 24 hourly totals and daily totals from the start of last month. Days include distinct refunded orders and orders by `shippedAt`. |
| `recording` | Last 14 days by recording day. Round the median wait from placement to whole minutes, or return null when empty. |
| `offers` | Top ten per period by units, then revenue, then id. Includes previous units and stock. Offer revenue excludes delivery. |
| `lowStock`, `stockSyncedAt` | Watched offers meeting the stock rule and the latest product sync time, or null if unknown. |
| `ordersByHour`, `deliveries` | Counts by weekday starting Monday and hour over 28 complete days. This month's deliveries grouped by name, most used first. |

## How to use

The [overview endpoint](../../apps/api/src/overview/get-overview.ts) adds the cutoff to the answer.

```ts
import { getAnalytics } from '@wae/analytics';
import { db } from '@wae/db';

const overview = await db.transaction(async tx => {
   const at = new Date();
   return { ...await getAnalytics(tx, { at }), calculatedAt: at };
});
```

Run the package tests from the workspace root with `pnpm vitest run --project @wae/analytics`.
