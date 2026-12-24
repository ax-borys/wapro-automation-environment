# Fixes to do

Known problems that aren't fixed yet. Delete an entry once its fix is merged.

## A shop connected again shows as "Not syncing" at first

Found on 2026-12-24.

**What happens:** a shop that is connected again more than 30 minutes after its last sync shows a red "Not syncing" until the next one, up to about 5 minutes. It's true, its orders are old, but it looks as if connecting had failed.

**To decide:** leave it, or start a sync right after connecting. `syncChannels()` shares a run that is already going, and that one may have missed the new shop.

## Another seller connected under the same name during a sync mixes orders

Found on 2026-12-24, reading the code. Not tested, and unlikely.

**What happens:** while a sync runs for account "x" of seller A, staff disconnect "x", connect a new account with the same name, and seller B approves it. The rest of that sync can save B's orders in A's shop.

**Until it's fixed:** give another seller's account a different name, or wait until the sync is over.

**Why:** each step of a sync looks up the tokens by the account's name (`obtainAccessToken()`), and a new account takes the seller of its first tokens. So reconnecting is refused for another seller, but this isn't.

**Fix:** a sync remembers the seller it started for, and stops when the account's tokens are for another one.
