# A refunded order that staff send anyway stops being "to send" without notice when it's cancelled again

Status: fixed, 2026-12-25
Found: 2026-12-25, by the review of the fix for 0006, tested with a temporary test

**What happens:** an order is recorded and everything is refunded, but staff restore all its items to send them anyway, so it shows as "to send". Then a new cancellation arrives, e.g. the buyer's. The items aren't restored any more, shipping is cancelled, and the order leaves the work to do. Nothing on the order card says why or asks staff to decide.

Nothing is sent by mistake. But if staff promised the buyer the items, nobody is reminded.

**Until it's fixed:** restore the items again.

**Why:** a new cancellation resets what staff restored, so that they decide again (see "Cancellation by the channel" in `docs/architecture/orders.md`). The two notices that ask them don't cover this order: "Refund needed" (`isRefundNeeded()`) needs something left to refund, and "Cancelled on the channel" (`isCancelledAfterShipping()`) a pending order.

**Fix:** a notice on the order card, "Cancelled on the channel", says who cancelled it and that the items can be restored again (`isCancelledAndRefunded()`). It shows on every recorded order with an `OPEN` cancellation, nothing to refund and items that can be restored, also when staff hadn't restored any: WAE doesn't store that a cancellation undid it. The order still leaves the work to do.
