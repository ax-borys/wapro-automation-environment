import type { FullOrder, Product } from '@wae/contract';
import { create } from 'zustand';
import type { OrderModel } from './types';

type OrderId = OrderModel['id'];

type OrdersStore = {
   orders: Record<OrderId, OrderModel>;
   /** Takes over what the API sent; typed numbers and selection stay. */
   saveOrders: (orders: Array<FullOrder>) => void;
   setSelected: (ids: Array<OrderId>, isSelected: boolean) => void;
   setRecording: (ids: Array<OrderId>, isRecording: boolean) => void;
   setDraft: (id: OrderId, draft: Partial<OrderModel['draft']>) => void;
   /** Shows an offer's new products in every order that has it. */
   setOfferItems: (
      offerId: string,
      products: Array<Product & { quantity: number }>,
   ) => void;
   /** Shows a delivery method's product in every order that uses it. */
   setDeliveryProduct: (methodId: string, product: Product | null) => void;
};

const NEW_ORDER = {
   draft: { fiscalNumber: null, invoiceNumber: null, receiptNumber: null },
   isRecording: false,
   isSelected: false,
} as const;

/** Changes the given orders, leaving the others as the same objects. */
const changeOrders = (
   orders: OrdersStore['orders'],
   ids: Array<OrderId>,
   change: (order: OrderModel) => OrderModel,
) => ({
   orders: {
      ...orders,
      ...Object.fromEntries(
         ids.flatMap((id) => (orders[id] ? [[id, change(orders[id])]] : [])),
      ),
   },
});

type Positions = FullOrder['positions'];

const changePositions = (
   orders: OrdersStore['orders'],
   isAffected: (position: Positions[number]) => boolean,
   change: (position: Positions[number]) => Positions[number],
) =>
   changeOrders(
      orders,
      Object.values(orders)
         .filter(({ original }) => original.positions.some(isAffected))
         .map(({ id }) => id),
      (order) => ({
         ...order,
         original: {
            ...order.original,
            positions: order.original.positions.map((position) =>
               isAffected(position) ? change(position) : position,
            ),
         },
      }),
   );

export const useOrdersStore = create<OrdersStore>()((set) => ({
   orders: {},
   saveOrders: (incoming) =>
      set(({ orders }) => ({
         orders: {
            ...orders,
            ...Object.fromEntries(
               incoming.map((original) => [
                  original.id,
                  { ...NEW_ORDER, ...orders[original.id], id: original.id, original },
               ]),
            ),
         },
      })),
   setSelected: (ids, isSelected) =>
      set(({ orders }) =>
         changeOrders(orders, ids, (order) => ({ ...order, isSelected })),
      ),
   setRecording: (ids, isRecording) =>
      set(({ orders }) =>
         changeOrders(orders, ids, (order) => ({ ...order, isRecording })),
      ),
   setDraft: (id, draft) =>
      set(({ orders }) =>
         changeOrders(orders, [id], (order) => ({
            ...order,
            draft: { ...order.draft, ...draft },
         })),
      ),
   setOfferItems: (offerId, products) =>
      set(({ orders }) =>
         changePositions(
            orders,
            (position) => position.offerId === offerId,
            (position) => ({
               ...position,
               offer: position.offer && {
                  ...position.offer,
                  items: products.map(({ quantity, ...product }) => ({
                     offerId,
                     productId: product.id,
                     quantity,
                     product,
                  })),
               },
            }),
         ),
      ),
   setDeliveryProduct: (methodId, product) =>
      set(({ orders }) =>
         changePositions(
            orders,
            (position) => position.deliveryMethodId === methodId,
            (position) => ({
               ...position,
               deliveryMethod: position.deliveryMethod && {
                  ...position.deliveryMethod,
                  productId: product?.id ?? null,
                  product,
               },
            }),
         ),
      ),
}));
