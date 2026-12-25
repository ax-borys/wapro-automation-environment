# Remember what became of each cancellation

Status: approved by Alex on 2026-12-24 and built on 2026-12-25.

Fixes `docs/issues` 0005 (a parcel misses items for one sync) and 0006 (a second cancellation is ignored) at their cause. It builds on the uncommitted fixes of `docs/spec/review-fixes.md` on the branch `fix/review-fixes`, and replaces how 0003 is solved there: `isCancellationOverruled()` goes away. What those fixes do for 0002 and 0004 stays.

**The causes**

- **0006:** WAE remembers a cancellation only once it cancelled the order. On a shipped order it isn't remembered, so WAE guesses from the item counts whether staff dealt with it, and can't tell whose cancellation that was.
- **0005:** a pull saves the parcels before it restores the order, so the parcels are still treated as those of a cancelled order.

**Out of scope:** issue 0001, which belongs to moving the production data. New buttons or texts in the app. The contract of the sales channel adapters and the endpoints' inputs stay as they are.

## Data

Two new columns on `orders`, both empty or one of `OPEN`, `COUNTED`, `OVERRULED`:

- `buyerCancellation`: the buyer's cancellation, or the channel's own
- `sellerCancellation`: ours, or one made in the channel's panel

| Value | Meaning |
|---|---|
| empty | The channel shows no such cancellation |
| `OPEN` | It couldn't cancel the order, because something is handed over or the order is recorded. Staff have to decide |
| `COUNTED` | It's dealt with: the order was cancelled after it or before it. It never cancels the order again |
| `OVERRULED` | Staff restored items to go on with the order |

- `sourceCancelledAt` is now set whenever the channel shows the buyer's cancellation, not only once it cancelled the order. A check constraint: it's empty exactly when `buyerCancellation` is.
- `fulfillments.channelStatus` keeps its meaning and is set as now.
- **Existing rows:** the migration sets `buyerCancellation` to `COUNTED` where `sourceCancelledAt` is set, and `sellerCancellation` to `COUNTED` where the order's `channelStatus` is `CANCELLED`. The rest stay empty, and the next pull fills them in. The orders tables aren't in production yet, so this only concerns development databases. There, a pending order whose items staff restored after a cancellation may be cancelled once more.

## Flow

### A pull of a stored order

1. **The cancellation is over:** when the pull shows neither cancellation, both columns and `sourceCancelledAt` become empty. If the channel cancelled the order and the cancellation window isn't over, the order is restored now, before anything else is saved.
2. **Positions and parcels** are saved as now. Because the order is restored already, its parcels get the channel's items in the same pull. The channel's marks on numbers it still has are taken off when the pull shows neither cancellation and the order isn't cancelled.
3. **Each cancellation the pull shows** is worked out, see the table. One that is no longer shown becomes empty, also when the other one still is.
4. **Shipping status** and everything calculated: as now.

A new order takes steps 2 to 4. All of it applies to orders WAE still copies and to ones where only shipping, removals and cancellation are followed.

| The cancellation was | Order `PENDING`, nothing handed over | `PENDING`, something handed over | Recorded or refunded | `CANCELLED` |
|---|---|---|---|---|
| empty (new) | The order is cancelled by `CHANNEL` | `OPEN`, a new decision (below) | `OPEN`, a new decision | `COUNTED` |
| `OPEN` | The order is cancelled by `CHANNEL` | stays | stays | `COUNTED` |
| `COUNTED` | stays | stays | stays | stays |
| `OVERRULED` | stays | stays | stays | `COUNTED` |

- **Whenever an order is cancelled,** by staff or the channel, its `OPEN` and `OVERRULED` cancellations become `COUNTED`. So one that staff cancelled and then restored isn't cancelled again by what they've already seen.
- **A new decision:** staff decided about an earlier cancellation, not about this one. The other cancellation becomes `OPEN` too if it was `OVERRULED`, and `restoredQuantity` of all items goes back to 0. So the order card says "Cancelled on the channel", or "Refund needed" once recorded, and staff can restore the items again.
- **While one is `OPEN` or `OVERRULED`,** every pull stores that nothing is left (`sourceQuantity` 0), whatever quantities the channel lists. Otherwise the quantities are the channel's.

### Staff restore items

When the channel has nothing left of any item and shows a cancellation:

- **At least one item is restored afterwards:** the cancellations shown become `OVERRULED`.
- **None is any more (undone):** the `OVERRULED` ones become `OPEN`. The next pull cancels the order, unless something is handed over or it's recorded.

If the channel still has some items, restoring one of the others says nothing about a cancellation, and the columns stay.

### A push

When the channel accepted `CANCELLED`, `sellerCancellation` becomes `COUNTED`, so our own cancellation is never new. When it accepted a status before shipping, it becomes empty. Accepting `SHIPPED` changes nothing; the next pull does.

## Contracts

The two columns are part of `Order` in `@wae/contract`, and so of what the API returns for an order. Nothing else changes.

## Packages

### `@wae/kernel` (changed)

#### `isCancelledAfterShipping(order): boolean`
- Postconditions: true when the order is `PENDING`, something is handed over, and at least one cancellation is `OPEN`. It no longer looks at the items.

#### `isCancellationOverruled(order)` (removed)

The table above is a pure rule and lives here too, with its own tests. Its name and form are the coder's.

### `@wae/order` (changed)

#### `saveChannelOrders(tx, input)`, `restoreItems(tx, input)`, `savePushedOrders(tx, input)`, and the services that cancel orders
- Postconditions: as now, with the flow above.
- Promises: safe to repeat, as now. The same pull twice changes nothing the second time.

## Use cases

"Shipped" = pending with a valid parcel. "Mark" = staff mark its number invalid.

| ID | Level | Given / when | Expected |
|---|---|---|---|
| T-1 | package | The seller cancels, a pull; a parcel without items, a pull; undone and all items listed, one pull | `PENDING`, `SHIPPED`, the parcel holds all items |
| T-2 | package | As T-1, but the parcel held one of two items | The same, not `PARTIALLY_SHIPPED` |
| T-3 | package | T-1 with the buyer's cancellation; T-1 with order data that fails the checks | The same |
| T-4 | package | The parcel comes in the same pull as the cancellation, without items; undone and all items listed, one pull | The same |
| T-5 | package | T-1, but the window is over; T-1, but staff cancelled the order | `CANCELLED`, the number marked by the channel |
| T-6 | package | Shipped, the seller cancels, staff restore all, mark, a pull; then the buyer cancels too, a pull | Pending after the first, `CANCELLED` by `CHANNEL` after the second |
| T-7 | package | T-6 with buyer and seller swapped | The same |
| T-8 | package | The buyer cancels an unsent order and no items are left; staff restore the order and all items; the seller cancels, a pull | `CANCELLED` by `CHANNEL` |
| T-9 | package | Shipped, the seller cancels, staff restore all; the buyer cancels too, a pull | `PENDING`, both `OPEN`, nothing restored, `isCancelledAfterShipping()` true |
| T-10 | package | T-9, then staff restore all, mark, two pulls | `PENDING` with all items, both `OVERRULED` |
| T-11 | package | T-9, then recorded | "Refund needed" for all items |
| T-12 | package | Recorded, the seller cancels, staff restore all; the buyer cancels too, a pull | "Refund needed" for all items; before the last pull it wasn't |
| T-13 | package | Shipped, the channel removes one item, staff restore it; the buyer cancels everything, a pull; staff mark, a pull | `isCancelledAfterShipping()` true; then `CANCELLED` |
| T-14 | package | Shipped, cancelled, staff restore all, mark, two pulls; the same with only one of two items | `PENDING` with all items; `PENDING`, the other item removed and not in the total |
| T-15 | package | T-14, staff undo the restoring, a pull; the same, but the parcel is still valid | `CANCELLED`; `PENDING` and `isCancelledAfterShipping()` true |
| T-16 | package | Shipped, cancelled, a pull; staff mark, cancel and restore the order, a pull | `PENDING`, `COUNTED` |
| T-17 | package | T-14, taken back, a pull; cancelled again, a pull | Both columns empty and all items there; `CANCELLED` |
| T-18 | package | Both cancel a shipped order; only the buyer takes it back, a pull | `buyerCancellation` and `sourceCancelledAt` empty, `sellerCancellation` still `OPEN` |
| T-19 | package | Staff cancel, the push is accepted, staff restore, a pull that still shows our cancellation | `PENDING`, `COUNTED` |
| T-20 | package | The seller's cancellation is `OVERRULED`, a push of `PENDING` is accepted | `sellerCancellation` empty |
| T-21 | package (kernel) | Every cell of the table; `isCancelledAfterShipping()` for each value, each order status, with and without a parcel | As the table and the function say |
| T-22 | package (db) | The migration on a database with a buyer's, a seller's and no cancellation | `COUNTED` in the right column, else empty; no other data changed |
| T-23 | endpoint | An order is fetched from the API | It has both columns |

T-1, T-2, T-6, T-8, T-9 and T-12 are written first and must fail before the change.

**Existing tests:** those for 0002 and 0003 in `channel-cancellation.test.ts` stay as they are, because staff see the same results. Expected to change: the one in `save-channel-orders.test.ts` that says a cancellation of a shipped order isn't remembered (`sourceCancelledAt` null), and the kernel tests of the two functions above. Any other test that has to change is reported, with the reason.

**In the browser,** with the mock mode: a shipped order cancelled by the seller, restored by staff, then cancelled by the buyer shows "Cancelled on the channel" again. Also the check left from `review-fixes.md`: "3 days" as a channel's window shows what to write.

## Docs

- `docs/architecture/orders.md`: "Cancellation by the channel" with the values and the table, replacing "It isn't remembered" and "Overruled by staff"; the order of a pull's steps; the columns in the list of `orders`, with the reason.
- `docs/architecture/orders-explorer.html`: the columns, and the steps it shows for a cancellation.
- `docs/issues`: 0005 and 0006 get `Status: fixed` with the date.

## Build

On the branch `fix/review-fixes`, on top of its uncommitted changes, with the agents `coder`, `verifier` and `reviewer`; the coder writes the tests. The main session does the browser check. Everything is committed together, so the first way of solving 0003 never gets into the history.

## Open questions

None.
