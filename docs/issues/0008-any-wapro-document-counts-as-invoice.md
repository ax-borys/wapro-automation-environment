# An order can be recorded with a number that isn't an invoice's

Status: open
Found: 2026-12-25, while writing the packages' READMEs, only read in the code

**What happens:** staff record an order that needs an invoice and enter its number. WAE accepts the number of any trade document in WAPRO, e.g. a receipt, or a document of another company in the same database. The order is then `RECORDED` without a real invoice, and nothing says so. The amount isn't compared either, so another order's invoice is accepted too, unless WAE already has it on that order.

**Until it's fixed:** staff check the number in WAPRO before they record the order.

**Why:** `hasDocumentWithNumber()` (`packages/integrations/wapro/src/services/has-document-with-number.ts`) looks only for the number. `approveInvoices()` (`packages/invoice/src/services/approve-invoices.ts`) relies on it, although its error says "There is no invoice". A receipt that staff choose is checked for its type, company, total and order (`checkReceipt()`).

**Fix:** look for the number among the invoices of the company from `waproConfig`, by the document's type and `ID_FIRMY`, as `checkReceipt()` does for receipts. The invoice's total must be the order's too: staff never make one invoice for several orders (decided by Alex on 2026-12-25). First look up in WAPRO (`TYP_DOKUMENTU_HANDLOWEGO.SYGNATURA`) which types are invoices: the code only knows `PR`, the receipt.

**Docs to change with the fix:**

- `docs/architecture/orders.md`: "WAE only checks that they exist in WAPRO" under "Order: has the document been issued?", and what the fake WAPRO accepts, if that changes.
- `docs/architecture/orders-explorer.html`: "It only checks that the number exists there" at `@wae/receipt`.
- The READMEs of `@wae/invoice` and `@wae/wapro`, which say that the type, company and total aren't checked.
