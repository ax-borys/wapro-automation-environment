# Fixes to do

Known problems that aren't fixed yet. Delete an entry once its fix is merged.

## An account reauthorized as another seller leaves its old channel on

Found on 2026-12-24, reviewing the channel of a shop that was just connected.

**What happens:** staff click "Reconnect" on an account of seller A, but are signed in to Allegro as seller B. Then both sellers have a channel with the same name. Nobody syncs A's any more, so after 30 minutes it shows as "Not syncing" and stays so. Disconnecting the account only disables B's.

**Until it's fixed:** connect seller A again, then disconnect it.

**Why:** a channel is only disabled by disconnecting its account (`DELETE /allegro/accounts/:name`). `connectedChannels()` (`apps/api/src/sync/accounts.ts`) creates and enables channels, but never disables one whose seller has no account left.

**To decide:** refuse another seller when reauthorizing, or disable channels without an account.

## Disconnecting one of a seller's two accounts disables the shop

Found on 2026-12-24.

**What happens:** when one seller is connected under two names and one is disconnected, the channel they share is disabled, although the other account still works. The home page can say "No shop connected" until the next sync, up to about 5 minutes.

**Fix:** in `DELETE /allegro/accounts/:name` (`apps/api/src/allegro/index.ts`), don't disable the channel while another account has the same `allegroLogin`.

## A shop connected again shows as "Not syncing" at first

Found on 2026-12-24.

**What happens:** a shop that is connected again more than 30 minutes after its last sync shows a red "Not syncing" until the next one, up to about 5 minutes. It's true, its orders are old, but it looks as if connecting had failed.

**To decide:** leave it, or start a sync right after connecting. `syncChannels()` shares a run that is already going, and that one may have missed the new shop.
