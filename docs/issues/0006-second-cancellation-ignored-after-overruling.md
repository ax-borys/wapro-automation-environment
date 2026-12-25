# Once staff overruled a cancellation, one by the other party is ignored without notice

Status: fixed, 2026-12-25
Found: 2026-12-24, by the review of the fix for 0003, tested with a temporary test

**What happens:** staff restore items to go on with an order that the buyer or the seller cancelled. If the other one then cancels it too, while the channel still shows nothing left of it, the order stays pending. The order card doesn't show the second cancellation, so staff may send goods to a buyer who cancelled.

- The seller cancels a shipped order. Staff restore the items and mark the parcel as invalid. Then the buyer cancels too. The order stays pending, also when only the buyer's cancellation is left.
- The buyer cancels an unsent order, and no items are left. Staff restore the order and all its items. Then the seller cancels it in the channel's panel. The order stays pending.

It's unlikely on Allegro: marking the parcel or restoring the items normally sends a new shipping status, which takes back the seller's cancellation before the next sync. For the first case, that has to fail or come late.

**Until it's fixed:** before sending an order with restored items, look on Allegro whether the buyer cancelled it, and cancel it by hand.

**Why:** the first fix for 0003, which was replaced before it was committed. It worked out from the item counts that staff overruled a cancellation, but not whose. So `applyChannelCancellation()` (`packages/order/src/application/save-channel-orders/channel-cancellation.ts`) treated every cancellation as overruled until a pull showed none, and didn't remember the new one.

**Fix:** store for the buyer's and the seller's cancellation what became of each: open, counted or overruled by staff (`orders.buyerCancellation` and `sellerCancellation`). The other one is then always new. This fixes 0003 too.
