/** What a query must load for fullOrderSchema. Ids sort by age. */
export const fullOrderRelations = {
   channel: { columns: { id: true, type: true, name: true } },
   buyer: { with: { address: true } },
   positions: {
      orderBy: { id: 'asc' },
      with: {
         offer: { with: { items: { with: { product: true } } } },
         deliveryMethod: { with: { product: true } },
         returns: true,
      },
   },
   payments: true,
   fulfillment: {
      with: {
         recipient: { with: { address: true } },
         deliveryMethod: true,
         pickupPoint: { with: { address: true } },
      },
   },
   receipt: true,
   invoice: true,
   importFailure: true,
   trackedOrder: true,
   shipments: {
      orderBy: { id: 'asc' },
      with: { trackingNumbers: true, positions: true },
   },
   refunds: { orderBy: { id: 'asc' } },
} as const;
