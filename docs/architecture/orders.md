# Order architecture

Status: agreed design, not built yet. Branch: `refactor/channel-independent-core`.

## Principles

- The core (orders, payments, fulfillments) doesn't know any sales channel. It never imports an adapter.
- Every channel (Allegro, another marketplace, our own shop) has an adapter that translates its orders into `ChannelOrder`.
- Our own shop is a separate system and just another adapter. WAE only imports orders; it never creates them.
- The app generates all ids (UUIDv7) before inserting. No autoincrement, no `clientTag`.
- Nothing is deleted to cancel it: it gets a status and a date.
- Money is an integer in grosze.

```
Allegro ───────────┐
Other marketplace ─┼─ adapter → ChannelOrder → importOrders() → database → WAPRO
Own shop ──────────┘
```

## Who owns what

| Data | Owner | WAE's role |
|---|---|---|
| Buyer, recipient, positions, prices, notes | Channel | Copies, and keeps updated until the order is recorded |
| Payments and refunds | Channel | Copies |
| Shipping status | Channel, for now | Copies, translated to our statuses |
| `orders.status`, receipt or invoice | WAE | Decides |

Staff will be able to change the shipping status in WAE later. That will need a way to send it back to the channel.

## Adapter contract

```ts
interface SalesChannelAdapter {
   pullOrders(input: {
      cursor: string | null; // only the adapter understands it
      openOrders: { externalId: string; sourceUpdatedAt: Date }[]; // still PENDING in WAE
   }): Promise<{ orders: ChannelOrder[]; nextCursor: string }>;
}
```

The adapter:

- decides which orders are ready, and returns only those. The core doesn't filter.
- also returns cancelled orders, so that saved ones can be cancelled. The core ignores the ones it never saved.
- returns final prices. If the channel sends a discount separately, the adapter recalculates `unitPrice` or `delivery.cost`. The core never sees discounts.
- sets `total` to what the channel says the buyer pays, not to its own sum.

Allegro: returned and suspended orders don't count as ready (today they do). `openOrders` is needed because Allegro doesn't change `updatedAt` when a seller note is edited.

## ChannelOrder

In code this is a valibot schema, with the types derived from it.

```ts
type ChannelOrder = {
   externalId: string;
   placedAt: Date;                        // when the buyer ordered
   sourceUpdatedAt: Date;                 // when the channel last changed the order
   cancelledAt: Date | null;              // null = not cancelled
   paymentType: 'PREPAID' | 'POSTPAID';   // when the buyer pays, not how

   buyer: Contact & {
      externalId: string | null;          // null = guest
      address: Address | null;            // null = the channel sent none
   };
   recipient: Contact & { address: Address };

   delivery: {
      method: { externalId: string; name: string };
      cost: number;                       // after discounts, 0 = free
      packages: number;
      pickupPoint: PickupPoint | null;    // null = delivered to the recipient's address
   };

   positions: {                           // at least one
      externalId: string;                 // this row in this order
      offerExternalId: string;            // the offer that was bought
      title: string;
      imgSrc: string;
      quantity: number;
      unitPrice: number;                  // for one piece, after discounts
   }[];

   payments: {
      externalId: string | null;          // null = no id, e.g. cash on delivery
      status: PaymentStatus;
      amount: number;
      refundedAmount: number;
      paidAt: Date | null;                // null = not paid yet
   }[];

   fulfillmentStatus: FulfillmentStatus;
   requiredDocumentType: 'RECEIPT' | 'INVOICE';
   total: number;                         // what the buyer pays
   buyerNote: string | null;
   sellerNote: string | null;
};

type Contact = {
   firstName: string | null;
   lastName: string | null;
   companyName: string | null;
   email: string | null;
   phoneNumber: string | null;
};

type Address = {
   street: string;
   postalCode: string;
   city: string;
   countryCode: string;
};

type PickupPoint = {
   externalId: string | null;
   name: string | null;
   description: string | null;
   address: Address;
};
```

Checked on import:

- `total` = every `unitPrice × quantity` + `delivery.cost`
- buyer and recipient each have a full name or a company name
- `refundedAmount` isn't more than `amount`
- position `externalId`s are unique within the order

## Import rules

- `importOrders(channelId, orders)` is the only way in. It sets the channel, so an adapter can't label an order wrongly.
- **An order fails a check:** skip it, import the rest, and show it with its reason (`import_failures`). The cursor must not move past it.
- **A saved order changed on the channel:** `PENDING` → update our copy. `RECORDING` or `RECORDED` → keep our copy and set `attentionReason`.
- **An order was cancelled on the channel:** `PENDING` → `CANCELLED`. `RECORDING` or `RECORDED` → keep the status and set `attentionReason`, because WAPRO may need a correction.
- **A new delivery method:** save it without a product. Orders with paid delivery can't be recorded until someone maps it.
- Orders and the channel's cursor are saved in one transaction.

## Statuses

### Order: has the document been issued?

```
PENDING → RECORDING → RECORDED
   │  ↑________│  WAPRO refused, nothing was written there
   └→ CANCELLED
```

- One function changes the status. It rejects every other move, and updates only if the status is still the one it read, so two simultaneous calls can't both win.
- `RECORDING` is committed before calling WAPRO. After a crash the order stays there and gets `RECORDING_INTERRUPTED`: someone must check WAPRO before it's recorded again.
- `RECORDED` and `CANCELLED` are final. Returns show up in payments and fulfillments, and the receipt correction is done in WAPRO.

### Fulfillment: where is the parcel?

`PENDING → PREPARING → READY → SHIPPED → DELIVERED`, plus `RETURNED` and `CANCELLED`.

Skipping forward is allowed, because we may not see every step. A report that breaks the rules is logged and not applied.

### Payment: where is the money?

`PENDING`, `PAID`, `PARTIALLY_REFUNDED`, `REFUNDED`, `CANCELLED`.

Cash-on-delivery payments always stay `PENDING` for now. Receipts don't depend on the payment status.

## Tables

Every table except `items` has a text `id` (UUIDv7). New tables also have `createdAt` and `updatedAt`.

| Table | Columns besides `id` | Unique |
|---|---|---|
| `channels` | `type` (`ALLEGRO`, `SHOP`), `externalId` (the account), `name`, `syncCursor?`, `lastSyncedAt?`, `disabledAt?` | `type` + `externalId` |
| `orders` | see below | `channelId` + `externalId` |
| `positions` | `orderId`, `offerId`, `externalId`, `title`, `imgSrc`, `quantity`, `unitPrice` | `orderId` + `externalId` |
| `payments` | `orderId`, `externalId?`, `status`, `amount`, `refundedAmount`, `paidAt?`, `refundedAt?`, `cancelledAt?` | `orderId` + `externalId` |
| `fulfillments` | `orderId`, `status`, `recipientId`, `deliveryMethodId`, `pickupPointId?`, `packages`, `shippedAt?`, `deliveredAt?`, `returnedAt?`, `cancelledAt?` | `orderId` |
| `contacts` | `firstName?`, `lastName?`, `companyName?`, `email?`, `phoneNumber?`, `addressId?` | |
| `pickup_points` | `externalId?`, `name?`, `description?`, `addressId` | |
| `delivery_methods` | `channelId`, `externalId`, `name`, `productId?` (empty = not mapped yet) | `channelId` + `externalId` |
| `import_failures` | `channelId`, `externalId`, `reason`; deleted once the import works | `channelId` + `externalId` |
| `receipts`, `invoices` | as today, without `clientTag` | also `orderId` |
| `offers` | as today, with `channelId` instead of `src` | `channelId` + `externalId` |
| `addresses`, `products`, `items` | as today, without `clientTag` | as today |

`orders`:

- `channelId`, `externalId`
- `status`, `attentionReason?` (`RECORDING_INTERRUPTED`, `CHANGED_AFTER_RECORDING`, `CANCELLED_AFTER_RECORDING`)
- `requiredDocumentType`, `paymentType`
- `buyerId` → `contacts`, `buyerExternalId?` (empty = guest)
- `total`, `deliveryCost`
- `buyerNote?`, `sellerNote?`
- `placedAt`, `sourceUpdatedAt`, `recordedAt?`, `cancelledAt?`, `createdAt`, `updatedAt`

Removed: `customers`, `recipients`, `deliveries`.

### Why it looks like this

- **`contacts` for buyer and recipient:** same shape, often different people. Each order has its own `contacts` and `pickup_points` rows, never shared, so changing one order can't change another.
- **No `customers`:** it would only hold an external id. Orders of one buyer are found by `channelId` + `buyerExternalId`.
- **`total` on the order, not in `payments`:** an order can have several payments but owes one amount. What was paid is the sum of its payments.
- **`paymentType` on the order:** it's agreed once, and the WAPRO receipt needs exactly one value. How a payment was made (BLIK, card) would be a `payments.method`.
- **`deliveryCost` on the order:** it's part of what the buyer pays. It replaces the fake `delivery` offer.
- **No `receiptId` or `invoiceId` on positions:** an order has one document that covers all its positions.
- **`attentionReason` separate from `status`:** an order cancelled after recording is still recorded.
- **Approximate dates:** shipping, refund and payment cancellation dates are when WAE first saw the change.

## Left out for now

- `order_events` (history of status changes)
- `settledAt` (when the courier transferred the money)
- Parcel tracking: later a `parcels` table under `fulfillments`, with carrier and tracking number
- Changing the shipping status in WAE, and sending anything back to channels
- Several shipments per order

## Order of work

1. Schema: new tables, app-generated ids, no `clientTag`
2. Core: status rules, `ChannelOrder` validation, `importOrders`
3. Allegro adapter
4. Receipts and invoices: `RECORDING` step, one document per order, delivery products
5. API and web app: text ids, delivery method mapping, failed imports, orders that need attention
6. Data migration, once the tables stop changing. No migration files before that; until then tests build their database from the schema.

## Open questions

- How many Allegro accounts are connected in production? Existing orders don't say which one they came from.
- Can pending orders be imported again instead of migrated? Receipt/invoice choices changed on them in WAE would be lost.
- Staff can change `requiredDocumentType` in WAE. Should a later import overwrite it? Suggested: no, their choice wins.
- Can `MAGSRC_DodajParagon` store our order id? Then WAE could check interrupted recordings itself.
- To check in Allegro's API: is there a purchase date for `placedAt`, how often is the delivery method id missing, and what does a guest's `login` look like?
- Ask the accountant: what goes on the receipt when the marketplace pays for the discount?
