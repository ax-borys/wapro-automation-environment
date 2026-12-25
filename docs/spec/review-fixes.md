# Fixes from the code review

Status: approved by Alex and built on 2026-12-24. The part on 0003, with `isCancellationOverruled()`, was replaced by `remember-cancellations.md` on 2026-12-25.

Fixes three issues of `docs/issues`: 0002 (a parcel is wrongly invalid), 0003 (an old cancellation cancels an order again) and 0004 (the error dialog hides what is wrong). All three were reproduced with tests on 2026-12-24.

**Out of scope:** issue 0001. New words or buttons in the app: only the text of the error dialog changes. The database, the endpoints and the contract of the sales channel adapters stay as they are.

## 0002: marks from a cancellation end with it

Today a parcel that arrives while an order is cancelled is saved as marked by the channel, so that the order stays cancelled. Nothing takes that mark off when the cancellation is undone. That happens in two ways:

- The cancellation is undone and the parcel added between two syncs (the issue).
- The parcel is added first, a sync saves it with the mark, and the cancellation is undone after that.

**The rule:** when a pull shows neither cancellation (the buyer's or the seller's) and the order isn't cancelled in WAE after it, the channel's marks are taken off the tracking numbers that are still on the channel.

- **A mark by staff stays,** as does the mark on a number that is gone from the channel.
- **The order stays cancelled** (staff cancelled it, or the cancellation window is over): the marks stay.
- **Orders that have the problem already** are repaired by the next pull that reads them.
- **New, my choice:** the rule also counts when staff restored the order. While the channel still shows it as cancelled, only staff can unmark the number, as now. Once the channel shows no cancellation, the mark goes by itself, and the order is shipped.

## 0003: items that staff restored outlast the cancellation

**The rule:** a cancellation that staff have overruled doesn't cancel the order any more. It's overruled when, before the pull, the order is `PENDING`, the channel has nothing left of any item (`sourceQuantity` 0), and staff restored at least one item. Then the pull changes nothing: whatever is handed over, the items count as cancelled on the channel, and the restored ones stay.

Without a valid parcel that means:

- **All items restored:** the order is pending with all of them, to be sent again.
- **Only some restored:** those stay, the others leave the order and its total, as for items that the channel removed.
- **Staff undo the restoring:** nothing is overruled any more, and the next pull cancels the order.

It ends when the channel takes the cancellation back. A later one is new and counts as usual.

**Not covered, my choice:** an item that staff restored before the buyer cancelled the whole order also counts as overruling, if a parcel was on its way then. `isCancelledAfterShipping()` has the same limit today. Telling the two apart needs a new column, and staff can still cancel the order.

## 0004: the dialog says what to write

`raiseError()` shows the text of the first problem when the API rejected an input (code `VALIDATION`, source `app`), and the error's own message otherwise. An error from Allegro or WAPRO may list problems too, but in technical words, so it keeps its message.

`errorMessage()` follows the same rule, so the dialog, the name field and the home page say the same.

## Where the logic goes

| Logic | Lives in |
|---|---|
| Whether staff overruled the cancellation | `@wae/kernel`, next to `isCancelledAfterShipping()` |
| Applying both rules to a pull | `@wae/order`, saving channel orders, for orders WAE still copies and for ones where only shipping, removals and cancellation are followed |
| The text of an error | The web app, `entities/error` |

## Packages

### `@wae/kernel` (changed)

#### `isCancellationOverruled(order): boolean` (new)
- Postconditions: true when the order is `PENDING`, every `PRODUCT` position has `sourceQuantity` 0, and at least one has `restoredQuantity` above 0. It doesn't look at parcels.

### `@wae/order` (changed)

#### `saveChannelOrders(tx, input): Promise<void>`
- Postconditions: as now, with the two rules above.
- Promises: safe to repeat, as now.

## Use cases

| ID | Level | Given / when | Expected |
|---|---|---|---|
| T-1 | package | The seller cancels, a pull; they undo it and add a parcel, a pull | `PENDING`, shipping `SHIPPED`, the number isn't marked |
| T-2 | package | The seller cancels, a pull; a parcel is added, a pull; the cancellation is undone, a pull | After the second: `CANCELLED`, marked by the channel. After the third: as in T-1 |
| T-3 | package | T-1 and T-2 with the buyer's cancellation | The same |
| T-4 | package | T-1, but the cancellation window is over; T-1, but staff cancelled the order | `CANCELLED`, marked by the channel |
| T-5 | package | T-2, but staff marked the number as well before the third pull; T-2, but the number is gone in the third | Still marked by staff; still marked by the channel |
| T-6 | package | An order as the bug left it: `PENDING`, its number on the channel and marked by it; a pull without a cancellation | `SHIPPED`, not marked |
| T-7 | package | Staff restore a cancelled order whose parcel is marked; a pull that still shows the cancellation, then one that doesn't | `PENDING` and marked; then `SHIPPED` and not marked |
| T-8 | package | A shipped order is cancelled; staff restore all items and mark the parcel invalid; two pulls that show the same cancellation | `PENDING` after both, with all items, the same total, and shipping before `SHIPPED` |
| T-9 | package | T-8 with only one of two items restored | `PENDING` after both; the other item is removed, and the total is without it |
| T-10 | package | T-8, but staff undo the restoring before the pulls | `CANCELLED` by the channel |
| T-11 | package | T-8, then the cancellation is taken back, a pull; then the buyer cancels again, a pull | Nothing is removed after the first; `CANCELLED` after the second |
| T-12 | package | An unsent order: the channel removes one item, staff restore it, then the buyer cancels everything | `CANCELLED`: the cancellation is new |
| T-13 | package | T-1 and T-8 with a pull whose order data fails the checks | The same as in T-1 and T-8 |
| T-14 | package | T-8, then the order is recorded | `RECORDED`, no refund needed |
| T-15 | package (kernel) | `isCancellationOverruled()`: all restored; one restored; none restored; one item still on the channel; `CANCELLED`; `RECORDED` | true; true; false; false; false; false |
| T-16 | web | An `ApiError` with code `VALIDATION`, source `app` and a problem; without one; one from Allegro with a problem; a network error | The problem's text; the message; the message; the error's own message |

T-1, T-2 and T-8 are written first and must fail before the change. Tests that exist already for cancellations, parcels and restored items stay as they are; one that has to change is reported.

In the browser, with the mock mode: "3 days" as a channel's window shows what to write.

## Docs

- `docs/issues`: 0002, 0003 and 0004 get `Status: fixed` with the date.
- `docs/architecture/orders.md`: the rule of 0003 in "Cancellation by the channel", the one of 0002 in "Tracking numbers".
- `docs/architecture/orders-explorer.html`: only if it describes these rules.

## Build

On a branch from `dev`, with the agents `coder`, `verifier` and `reviewer`; the coder writes the tests. The main session does the browser check.

## Open questions

None.
