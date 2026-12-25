# A parcel seen while its order was cancelled can miss items for one sync after the cancellation is undone

Status: fixed, 2026-12-25
Found: 2026-12-24, while fixing 0002, tested with a temporary test

**What happens:** the first sync that sees the cancellation undone shows too little as sent. The next one corrects it, about 5 minutes later.

- The channel listed no items while the order was cancelled, so its parcel was saved empty. The order is pending and doesn't show as shipped, although the parcel's number is valid.
- The parcel got another item between the same two syncs. The order shows as partly shipped.

If staff switched off the order's tracking, it stays that way until a pull reads the order again.

It isn't known whether Allegro ever sends a cancelled order without items. The adapter's schema allows it (`lineItems` in `packages/integrations/allegro/src/order/schema.ts`).

**Until it's fixed:** sync again before sending an order whose cancellation was just undone.

**Why:** `saveItems()` (`packages/order/src/application/save-channel-orders/save-shipments.ts`) doesn't change a stored parcel while its order is cancelled (`parcelProblem()`). In the pull that undoes the cancellation it runs before `applyChannelCancellation()` restores the order, so it still sees it as cancelled.

**Fix:** a pull that shows the cancellation is over restores the order first, and saves its parcels after that.
