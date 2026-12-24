# Fixes to do

Known problems that aren't fixed yet. Delete an entry once its fix is merged.

## A new account isn't connected when the page is closed before the seller approves

Found on 2026-12-24, reading the code.

**What happens:** staff add an account, or add one again after disconnecting it, and close the accounts page. The seller then approves the code, but WAE doesn't notice, and the shop's orders don't come in.

**Until it's fixed:** keep the accounts page open until the shop is connected, or open it again before the code expires. After that the account needs a new code.

**Why:** only the page's check uses the code. Syncing uses waiting codes too, but it skips an account that has no seller yet (`linkedAccounts()`).

**To decide:** let the sync job check the codes of these accounts too, and what happens when it and the page check the same code at once.

## The page can lose the tokens of an approved code

Found on 2026-12-24, reading the code. Not tested, and unlikely.

**What happens:** an account that has a seller already waits for its code to be approved. The accounts page and a sync send the approved code at the same moment. Allegro gives the page the tokens and refuses the sync. If the refusal is handled first, the page's tokens are thrown away, and the account needs a new code.

**Until it's fixed:** get a new code and approve it again.

**Why:** the refusal marks the code as used, and `checkAuthorization()` keeps tokens only for a code that isn't used yet (`isCodeWaiting()`).

**Fix:** keep the tokens unless the account has a different code by now, as `obtainAccessToken()` does.
