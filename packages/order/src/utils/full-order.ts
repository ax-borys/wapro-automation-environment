/** What a query must load for fullOrderSchema. */
export const fullOrderRelations = {
   channel: { columns: { id: true, type: true, name: true } },
   buyer: { with: { address: true } },
   positions: {
      with: {
         offer: { with: { items: { with: { product: true } } } },
         deliveryMethod: true,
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
   shipments: { with: { trackingNumbers: true, positions: true } },
   refunds: true,
} as const;
