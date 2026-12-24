# After moving to the new database, old recorded orders ask for work again

Status: open
Found: 2026-12-23, tried with a temporary test

**What happens:** the first sync after the move reads the old recorded orders again and starts tracking them.

- One without a parcel on Allegro, e.g. picked up in person, appears on the pending page and stays there.
- One cancelled on Allegro shows "Refund needed", even if that was settled long ago.

**Until it's fixed:** don't move the production data.

**Why:** the first sync starts at `ALLEGRO_INITIAL_CURSOR_UPDATED_AT_ISO_DATE`, so it pulls them again, and `settleOrder()` starts tracking them. The conversion (`apps/api/src/old-db/convert-old-db.ts`) copies recorded orders without tracking, but doesn't keep it off.

**To decide:** proposed, not approved yet: the conversion switches tracking off for old recorded orders (`window` 0), and starts the first sync at the oldest pending order.

See "Moving to the new database" in `docs/architecture/orders.md`.
