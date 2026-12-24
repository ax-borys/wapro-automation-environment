# A parcel is saved as invalid when the seller undoes a cancellation and sends the order before the next sync

Status: planned, `docs/spec/review-fixes.md`
Found: 2026-12-24, by a code review, tested

**What happens:** the seller cancels an order in Allegro's panel and WAE cancels it. Within the cancellation window they undo that and add a tracking number, both before the next sync. The order is pending again, but its parcel counts as removed by the channel, so the order doesn't show as shipped. Later syncs don't correct it, and staff may send the goods a second time. With a sync between the two steps everything is right.

**Until it's fixed:** staff mark the tracking number as valid again.

**Why:** `saveShipments()` (`packages/order/src/application/save-channel-orders/save-shipments.ts`) marks a new number of a cancelled order. It runs before `applyChannelCancellation()` restores the order, so it still sees it as cancelled. Later pulls skip a number that is on the channel already.

**Fix:** decide whether the order stays cancelled before its parcels are saved, or take the channel's own marks off the numbers that are still on the channel when it restores the order. Also check numbers that disappeared and came back.
