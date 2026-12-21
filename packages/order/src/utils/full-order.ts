/** What a query must load for fullOrderSchema. */
export const fullOrderRelations = {
   channel: { columns: { id: true, type: true, name: true } },
   buyer: { with: { address: true } },
   positions: {
      with: { offer: { with: { items: { with: { product: true } } } } },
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
} as const;
