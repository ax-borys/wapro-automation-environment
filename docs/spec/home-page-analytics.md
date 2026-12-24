# Home page analytics

Status: approved by Alex on 2026-12-24.

`GET /overview` gives the home page its numbers and its work list. The numbers are worked out from the orders on every request: nothing is stored, so a late cancellation or a changed rule needs no repair. WAPRO's stock is copied every 15 minutes, because it can't be read from our own database.

**Out of scope**

- Connecting the page. `useOverview()` of `apps/web` keeps its mock; this spec changes the web app only where shared code moves or a type gains a field.
- Courier tracking. WAE can't tell when a parcel arrived, so there is no "on the way" or "arrived".
- Allegro's own stock, and forecasts better than "at the pace of the last 30 days".

## Terms

- **`at`**: the moment the answer is for. Every number uses the same one.
- **Polish time**: `Europe/Warsaw`, with its summer time, whatever the time zone of the process. Days, hours and weekdays are always Polish ones.
- **Range**: `{ from, to }`, where `from` is included and `to` isn't.
- **Sale**: an order whose status isn't `CANCELLED`, refunded ones included. It counts at `placedAt`, with `orders.total` (delivery included). Refunds never lower it.
- **Units**: of a `PRODUCT` position of a sale, `chargedQuantity`, or `quantity − removedQuantity` before recording.

## Flow

1. A job of the API copies WAPRO's products, and with them the stock, when the API starts and again 15 minutes after each run ends. When a run fails, it's logged, the old stock stays, and the next run is as usual.
2. Someone asks for `GET /overview`. The API opens **one** transaction, which may first wait for others to end.
3. Once the transaction has started, it takes `at` = now, so nothing it reads is newer than `at`. In the same transaction it reads the analytics (`@wae/analytics`), the channels (`@wae/channel`), and the work list, the orders to refund and the import failures (`@wae/order`).
4. It turns the orders and failures into tasks with the rules of `@wae/kernel`, and answers.

The request never calls WAPRO or a sales channel. With WAPRO down it answers as usual, with the last stock and the time it's from.

## Data

One migration:

- `products.synced_at`, a nullable time (`syncedAt`): when the row was last compared with the ERP. Existing rows get null until the next sync.
- An index on `orders.placed_at`.

`productSchema` follows from the table, so every answer with products gains `syncedAt: Date | null`.

## Contracts

New in `@wae/contract`, as valibot schemas with their types. Date keys end in `At`, because the web app turns only those into dates (`parse-answer.ts`). A `day` is a Polish calendar day as `YYYY-MM-DD`. Money is in grosze.

```ts
type Totals = { orders: number; revenue: number };

type PeriodSales = Totals & {
   /** The same part of the period before. Zeros without orders. */
   before: Totals;
   /** Refunds entered in the period, whenever the order was placed. */
   refunded: { orders: number; amount: number };
};

type OfferStock = {
   id: string; // the offer's
   title: string;
   imgSrc: string | null;
   /** How many can still be sold. null = the offer has no linked product. */
   stock: number | null;
   /** Whole days the stock lasts at the pace of the last 30 days. null = no stock known, or no sales in that time. */
   daysLeft: number | null;
};

type OfferSales = OfferStock & {
   units: number;
   revenue: number; // units × unitPrice, without delivery
   unitsBefore: number; // in the same part of the period before
};

/** analyticsSchema: what @wae/analytics gives */
type Analytics = {
   sales: { today: PeriodSales; week: PeriodSales; month: PeriodSales };
   /** Today by hour, always 24 rows, hour 0–23. */
   hours: Array<Totals & { hour: number }>;
   /** Every day from the first of last month to today, the oldest first. */
   days: Array<
      Totals & {
         day: string;
         /** Orders with a refund entered that day. */
         refunded: number;
         /** Orders whose fulfillment has shippedAt that day. */
         sent: number;
      }
   >;
   /** The last 14 days, today included, the oldest first. */
   recording: Array<{
      day: string;
      /** Orders recorded that day. */
      orders: number;
      /** The median from placedAt to recordedAt, in whole minutes. null = none recorded. */
      minutes: number | null;
   }>;
   /** The 10 best sellers of each period. */
   offers: {
      today: Array<OfferSales>;
      week: Array<OfferSales>;
      month: Array<OfferSales>;
   };
   /** Best sellers that are out of stock or running out. */
   lowStock: Array<OfferStock>;
   /** When the stock was last copied. null = never. */
   stockSyncedAt: Date | null;
   /** 7 weekdays, Monday first, of 24 hours each: sales of the last 28 whole days, today left out. */
   ordersByHour: Array<Array<number>>;
   /** Sales of this month by the name of the delivery method, the most used first. */
   deliveries: Array<{ name: string; orders: number }>;
};

type TaskKind = 'failure' | 'unlinked' | 'refund' | 'receipt' | 'invoice' | 'send';

type Task = {
   /** The order's id, or the failure's. Unique together with `kind`. */
   id: string;
   kind: TaskKind;
   /** null = a failed order that isn't in WAE. */
   orderId: string | null;
   /** The buyer's full name, else the company's. null = none known. */
   buyer: string | null;
   /** What it's about: the page words it. Empty for a failure. */
   items: Array<{ title: string; quantity: number }>;
   /** Why the order failed. null for every other kind. */
   reason: string | null;
   waitingSinceAt: Date;
};

/** overviewSchema: the answer of GET /overview */
type Overview = Analytics & {
   calculatedAt: Date; // = at
   channels: Array<Pick<Channel, 'id' | 'name' | 'lastSyncedAt' | 'createdAt' | 'disabledAt'>>;
   /** The longest waiting first. */
   tasks: Array<Task>;
};
```

## Packages

### `@wae/kernel` (changed)

Everything here is pure, works in the browser, and gives the same result in any process time zone.

#### `periodsAt(at: Date): Record<'today' | 'week' | 'month', { current: Range; before: Range }>`

- Postconditions. `current` always ends at `at`. The end of `before` has the same Polish clock time as `at`.
  - `today`: from today's midnight. Before: the same weekday a week ago.
  - `week`: 7 days, today included. Before: the 7 days before those.
  - `month`: from the first of the month. Before: from the first of the previous month to the same day of the month. When that month has no such day, all of it.
- Clock times are Polish on both sides of a change to or from summer time. A time the clocks skip that night becomes the one an hour later.

#### `shopDayOf(date: Date): string`, `shopHourOf(date: Date): number`

- The Polish day (`YYYY-MM-DD`) and hour (0–23) of the moment. When clocks go back, both hours that are called 2 are 2.

#### `isSale(order: Pick<Order, 'status'>): boolean`

- False only for `CANCELLED`.

#### `chargedQuantityOf(position)`, `isMissingProduct(position)` (moved from `apps/web`)

- As they work now in `apps/web/src/entities/order/utils/position-products.ts`, with whatever they need moved along. The web app uses the kernel's; there is no second copy.

#### `availableStock(items: Array<{ stock: number; reserved: number; quantity: number }>): number | null`

One element per product linked to the offer: its WAPRO stock, how many pieces pending orders still need, and how many pieces one unit of the offer takes.

- Precondition: `quantity` ≥ 1.
- Postconditions: the smallest `floor((stock − reserved) / quantity)`, never below 0. null for an empty array.

#### `daysOfStock(stock: number | null, unitsSold: number, days: number): number | null`

- Precondition: `days` ≥ 1.
- Postconditions: `floor(stock / (unitsSold / days))`. null when `stock` is null or `unitsSold` is 0.

#### `isLowStock(offer: Pick<OfferStock, 'stock' | 'daysLeft'>): boolean`

- True when `stock` is 0, or `daysLeft` is under 5. False when `stock` is null.

#### `tasksOf(order: FullOrder, now: Date): Array<Task>`

`waitingSinceAt` and `items` by kind:

| Kind | When | `items` | `waitingSinceAt` |
|---|---|---|---|
| `unlinked` | `PENDING`, `recordBlocker()` is null, a position is missing its product | Those positions, a paid delivery included, with `chargedQuantityOf()` | `placedAt` |
| `receipt` / `invoice` | `PENDING`, `recordBlocker()` is null, nothing is missing its product; by `requiredDocumentType` | `PRODUCT` positions with items left, with that number | `placedAt` |
| `refund` | `isRefundNeeded()` | Positions with a price and a `refundNeededQuantity()` above 0, with that number | `sourceCancelledAt`, else `sourceUpdatedAt` |
| `send` | Recorded; shipping is `PENDING`, `PREPARING`, `READY` or `PARTIALLY_SHIPPED`; `isTracked(trackedOrder, now)`; there are items to send | `PRODUCT` positions with items to send, with that number | `recordedAt` |

- Items to send = left − `sentQuantity()` − `refundNeededQuantity()`, never below 0: what the channel cancelled mustn't be sent.
- A pending order gives at most one task. A recorded one can give both `refund` and `send`.
- An order that is cancelled, on hold (`SUSPENDED`), empty, or blocked by a failure that isn't dismissed gives no task for recording. The failure has its own task, see the endpoint.
- `id` and `orderId` are the order's id, `reason` is null.
- `buyer`: first and last name when both are there, else the company name, else null.

### `@wae/analytics` (new)

A domain package that only reads. It follows the rules of the others: it imports no other domain package, and exports `getAnalyticsInputSchema`.

#### `getAnalytics(tx: Tx, { at }: { at: Date }): Promise<Analytics>`

- Precondition: none. An empty database is fine.
- Postconditions: `Analytics` as described under "Contracts", with the periods of `periodsAt(at)`, and:
  - **Nothing at or after `at` counts**: no order, refund, recording or parcel. Only the stock and what's reserved of it are always the current ones.
  - `sales.*.refunded`: refunds of every kind, compensation included, with `createdAt` in the period. `orders` counts each order once.
  - `days` and `hours` have a row for every day and hour, also one without orders. The month's days add up to `sales.month`, the last 7 to `sales.week`, and the last one and `hours` to `sales.today`.
  - `recording`: by the day of `recordedAt`, orders refunded since included. For an even number of orders the median is the mean of the middle two. Rounded to whole minutes.
  - `offers`: by units, then revenue, both the highest first, then `id`. Only offers with units above 0.
  - `lowStock`: of the 20 offers with the most units in the last 30 days (today included, in the same order as `offers`), those that are `isLowStock()`. Out of stock ones first, then by `daysLeft`, the fewest first.
  - `stock`: `availableStock()` of the offer's linked products. A product's `reserved` is what all `PENDING` orders need of it, through every offer it's linked to: items left × the quantity of the link.
  - `daysLeft`: `daysOfStock()` with the offer's units of the last 30 days and 30.
  - `stockSyncedAt`: the latest `products.syncedAt`.
  - `deliveries`: methods with the same name, e.g. of two accounts, count together. Equal numbers are sorted by name.
- Promises: writes nothing; the same data and `at` give the same result; the same result in any process time zone.

### `@wae/product` (changed)

#### `syncProducts(tx, products, options)`

As before, plus:

- Postcondition: every product of the synced sources has the same new `syncedAt`, also when nothing else about it changed.
- The returned list still has only products that were created or changed. A new `syncedAt` alone isn't a change.

### Unchanged, used here

`getWorklist()`, `getOrdersToRefund()`, `getImportFailures()` of `@wae/order`; `getChannels()` of `@wae/channel`; `recordBlocker()`, `isRefundNeeded()`, `refundNeededQuantity()`, `sentQuantity()`, `leftQuantity()`, `isTracked()`, `isRecorded()` of `@wae/kernel`.

## `apps/api`

#### `syncWaproProducts(): Promise<void>` (changed)

- Postcondition: as before, products that WAPRO no longer has are removed.
- Error: when WAPRO gives **no products at all**, it throws a `WaproError` with code `UNAVAILABLE` and changes nothing. An empty answer is a fault, and applying it would delete every product and unlink every offer.
- Promise: calls at the same time share one run, e.g. the job and someone opening the products page.

The job that calls it starts together with the sync job. One run at a time, and a failed run never ends the job or the API.

## Shared rules

| Rule | Lives in | Used by |
|---|---|---|
| What a sale is, periods, Polish days and hours | `@wae/kernel` | `@wae/analytics`, later `apps/web` |
| Stock left, days left, low stock | `@wae/kernel` | `@wae/analytics`, later `apps/web` |
| Which work an order needs | `@wae/kernel` | `apps/api` |
| Charged quantity, missing product | `@wae/kernel` | `@wae/analytics`, `apps/web`, `tasksOf()` |

## Endpoints

### `GET /overview`

- Input: none.
- `200`: `{ data: Overview, error: null }`. Dates are ISO strings.
  - `channels`: every channel, disabled ones too, by name. Only the listed fields.
  - `tasks`: `tasksOf()` of every order from the work list and the orders to refund, each order once, plus one `failure` task per import failure that isn't dismissed: `id` = the failure's, `orderId` = the order's or null, `buyer` null, `items` empty, `reason` = the failure's, `waitingSinceAt` = its `createdAt`.
- `500` `INTERNAL`: the database can't be read. That's the app's general error handling, so it needs no new test.

### `GET /product` (changed)

- `502` `UNAVAILABLE` when WAPRO gives no products. Before, it deleted them all and answered with an empty list.

## Constraints

- Production runs Node 24, development Node 26: `Temporal` exists only in the second.
- A new package also has to be in the two Dockerfiles (`apps/api`, `apps/web`), in `domainPackages` of `oxlint.config.ts`, and in the package list of `CLAUDE.md`.
- SQLite knows no time zones. Transactions wait for each other, so read only the columns and the time that are needed.

## Use cases

Unless a case says otherwise, `at` is `2026-12-23T13:20:00Z`: Wednesday, 14:20 in Poland.

| ID | Level | Given / when | Expected |
|---|---|---|---|
| UC-1 | package | `periodsAt(at)` | today `2026-12-22T23:00Z`–`at`, before `2026-12-15T23:00Z`–`2026-12-16T13:20Z`; week from `2026-12-16T23:00Z`, before `2026-12-09T23:00Z`–`2026-12-16T13:20Z`; month from `2026-11-30T23:00Z`, before `2026-10-31T23:00Z`–`2026-11-23T13:20Z` |
| UC-2 | package | `periodsAt('2026-10-28T11:00Z')`, after summer time ended | today's before is `2026-10-20T22:00Z`–`2026-10-21T10:00Z`: noon in both weeks |
| UC-3 | package | `periodsAt('2026-10-31T11:00Z')` | month's before is `2026-08-31T22:00Z`–`2026-09-30T22:00Z`: all of September |
| UC-4 | package | `shopDayOf` / `shopHourOf` of `2026-12-22T23:30Z`; of `2026-10-25T00:30Z` and `2026-10-25T01:30Z` | `2026-12-23` and 0; 2 for both |
| UC-5 | package | UC-1 to UC-4 with the process in `UTC` and in `America/New_York` | The same results |
| UC-6 | package | `isSale` for each order status | false only for `CANCELLED` |
| UC-7 | package | `availableStock`: one product with stock 10, reserved 3, quantity 1; the same with quantity 3 | 7; 2 |
| UC-8 | package | `availableStock`: products that allow 7 and 2 units; reserved above stock; negative stock; no items | 2; 0; 0; null |
| UC-9 | package | `daysOfStock(38, 60, 30)`; `(0, 60, 30)`; `(38, 0, 30)`; `(null, 60, 30)` | 19; 0; null; null |
| UC-10 | package | `isLowStock` for stock 0 without sales; daysLeft 4; daysLeft 5; stock null | true; true; false; false |
| UC-11 | package | `tasksOf` a pending order with a linked offer, needing a receipt; an invoice | One `receipt`; one `invoice`; its items, `placedAt`, the buyer's name |
| UC-12 | package | A pending order with an unlinked offer; with an unlinked paid delivery; with an unlinked free delivery | `unlinked` with that item; `unlinked` with the delivery; `receipt` |
| UC-13 | package | Pending orders: on hold; empty (shipping `CANCELLED`); with an open failure; with a dismissed failure | None; none; none; `receipt` |
| UC-14 | package | A cancelled order; a recorded one with everything sent | None |
| UC-15 | package | A recorded, tracked order with 3 pieces, 1 in a valid parcel | `send` with 2 pieces, since `recordedAt` |
| UC-16 | package | The same order, on hold; no longer tracked; without a tracked row | None |
| UC-17 | package | Recorded, 3 pieces, none sent, the channel cancelled 1 | `refund` with 1 and `send` with 2; the refund since `sourceUpdatedAt` |
| UC-18 | package | Recorded, nothing sent, the channel cancelled everything at `sourceCancelledAt` | Only `refund`, since `sourceCancelledAt` |
| UC-19 | package | Buyers with a full name and a company; only a company; neither | The full name; the company; null |
| UC-20 | package | `getAnalytics` on an empty database | Zeros everywhere; 24 `hours`, 53 `days` (`2026-11-01` to `2026-12-23`), 14 `recording` rows with `minutes` null, 7 × 24 zeros; empty `offers`, `lowStock`, `deliveries`; `stockSyncedAt` null |
| UC-21 | package | Orders placed today, a week ago before and after 14:20, and on 5 November | Each in the right period and `before`; the one after 14:20 a week ago isn't in today's `before` |
| UC-22 | package | An order at `2026-12-22T22:59Z` and one at `2026-12-22T23:00Z` | 22 December; 23 December, `hours[0]` |
| UC-23 | package | Pending, recorded, refunded and cancelled orders today | All but the cancelled one count, with their full `total` |
| UC-24 | package | An order counted yesterday is cancelled, then `getAnalytics` again with the same `at` | It's gone from `sales`, `days`, `offers`, `ordersByHour` and `deliveries` |
| UC-25 | package | An order, a refund, a recording and a parcel after `at` | None counts |
| UC-26 | package | Two refunds today for an order placed in October, one a compensation | `sales.today.refunded` = 1 order and both amounts; today's `refunded` 1; revenue unchanged |
| UC-27 | package | Any mix of orders over two months | `days` and `hours` add up to `sales` as promised |
| UC-28 | package | Orders recorded today after 10, 20 and 600 minutes; then a fourth after 30 | `minutes` 20, `orders` 3; then 25 and 4 |
| UC-29 | package | An order placed on 1 December, recorded on 22 December | It's in `recording` of 22 December, and in `days` of 1 December |
| UC-30 | package | Fulfillments with `shippedAt` today, yesterday, and none | `sent` 1, 1, and not counted |
| UC-31 | package | An offer with 5 pieces ordered: 1 removed before recording; then 1 refunded after it | 4 units both times, revenue 4 × `unitPrice` |
| UC-32 | package | 12 offers sold this month, two with equal units | The best 10, by units, then revenue |
| UC-33 | package | An offer sold now and in the period before; one sold only before | `unitsBefore` as sold; the second isn't listed |
| UC-34 | package | A product with stock 10, linked to offer A (1 piece) and B (3 pieces); pending orders for 2 × A and 1 × B, a recorded and a cancelled order | Reserved 5: A has 5, B has 1 |
| UC-35 | package | An offer sold without a linked product | `stock` and `daysLeft` null, not in `lowStock` |
| UC-36 | package | `at` = `2026-12-01T08:00Z`; an offer with 60 units in recorded orders of 2–30 November, stock 0; another with the same, stock 6 | Both in `lowStock`, the first one first, with `daysLeft` 0 and 3, though `offers.month` is empty |
| UC-37 | package | 21 offers sold in 30 days, the one sold least has stock 0 | It isn't in `lowStock` |
| UC-38 | package | One order in each of the last 28 whole days at 10:15, and one today | `ordersByHour[d][10]` = 4 for every weekday; today isn't counted |
| UC-39 | package | This month's orders with a method of the same name in two channels, and another method | One row with both, the most used first |
| UC-40 | package | `getAnalytics` twice, and with the process in another time zone | Equal results, and no row in the database changed |
| UC-41 | package | `syncProducts` twice with the same products | The second returns an empty list, and every product has the newer `syncedAt` |
| UC-42 | package | `syncProducts` with a changed stock, for one source of two | The changed product is returned; products of the other source keep their `syncedAt` |
| UC-43 | endpoint | `GET /overview` on an empty database | 200, matches `overviewSchema` once dates are parsed, no channels, no tasks |
| UC-44 | endpoint | After a sync: a pending order, a failed one that isn't in WAE, a recorded one with "refund needed" that is all sent | A `receipt`, a `failure` with its reason and `orderId` null, a `refund`; the longest waiting first |
| UC-45 | endpoint | A recorded order that is both on the work list and to be refunded | One `refund` and one `send`, no duplicates |
| UC-46 | endpoint | A dismissed failure | No task |
| UC-47 | endpoint | A connected and a disabled channel | Both, only with the listed fields |
| UC-48 | endpoint | `GET /overview` while WAPRO fails, after an earlier successful sync | 200 with the earlier stock and `stockSyncedAt`; WAPRO and Allegro weren't called |
| UC-49 | endpoint | `GET /product` when WAPRO gives an empty list | 502 `UNAVAILABLE`; products and links are still there |
| UC-50 | endpoint | Two `GET /product` at the same time | WAPRO is asked once, both get the products |
| UC-51 | endpoint | `GET /product` fails once because WAPRO is down, then WAPRO is back | The second answers 200 with the products |
| UC-52 | endpoint | `GET /overview` is asked while another transaction is still recording an order, which ends later | `calculatedAt` isn't before that order's `recordedAt`, and the order counts in today's `recording` |

## Open questions

None.
