# An order that staff chose to go on with is cancelled by a cancellation they've already dealt with

Status: open
Found: 2026-12-24, by a code review, tested

**What happens:** the buyer cancels an order that is shipped but not recorded. Staff restore all its items to go on with it, and later mark the tracking number as invalid, e.g. because the label was wrong. The next sync cancels the order, although nothing new happened on Allegro. The items staff restored aren't counted as restored any more.

**Until it's fixed:** staff restore the order again.

**Why:** a cancellation after hand-over isn't remembered on purpose, so that it cancels the order once nothing is handed over any more (see "Cancellation by the channel" in `docs/architecture/orders.md`). `applyChannelCancellation()` doesn't look at `restoredQuantity`, but `isCancelledAfterShipping()` does treat restored items as staff's decision to go on.

**To decide:** once staff restored items, is the cancellation dealt with? Proposed: yes, remember it then, as for an order that staff restored. And what if they restored only some of the items?
