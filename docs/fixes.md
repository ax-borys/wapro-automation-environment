# Fixes to do

Known problems that aren't fixed yet. Delete an entry once its fix is merged.

## A shop that was just connected shows as "No shop connected"

Found on 2026-12-24, while checking the home page.

**What happens:** after an Allegro account is connected, the home page still says "No shop connected", and its sync check "Not connected". It lasts until the next sync: up to about 5 minutes, or until someone opens the pending page. The same happens when a disconnected shop is connected again.

**Why:** the home page reads the channels, and connecting only saves the account.

| | Saved in | When |
|---|---|---|
| Account | The Allegro store file | As soon as Allegro confirms it |
| Channel | The database | When a sync or a shipping update next runs `connectedChannels()` (`apps/api/src/sync/accounts.ts`) |

Disconnecting has no such delay: `DELETE /allegro/accounts/:name` disables the channel at once.

**Fix:** in `POST /allegro/accounts/:name/authorization/check` (`apps/api/src/allegro/index.ts`), call `saveChannel()` once the account is `CONNECTED` and has an `allegroLogin`. It creates the channel or enables the old one, and is safe to repeat. The web app doesn't change.

**Mind when fixing:** a shop connected again keeps its old `lastSyncedAt`. If that is more than 30 minutes ago, `notSyncedSince()` calls the shop late, so the home page would show a red "Not syncing" until the first sync. Starting a sync right after connecting would shorten that.

**Tests** (`apps/api/src/allegro/accounts.test.ts`):

- Once the account is confirmed, `GET /channel` has its channel, without a sync.
- While the account waits for confirmation, there is no channel.
- Checking a confirmed account again doesn't add a second channel.
- A disconnected shop that is connected again has its old channel back, enabled.
