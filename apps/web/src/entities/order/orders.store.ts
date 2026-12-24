import type { FullOrder, Product } from '@wae/contract';
import { create } from 'zustand';
import { createLatest } from '@/lib/latest';
import type { OrderModel, PositionModel } from './types';

type OrderId = OrderModel['id'];

type OrdersStore = {
   orders: Record<OrderId, OrderModel>;
   /**
    * Takes over what the API sent; typed numbers and selection stay. Use
    * `loadOrders()` or `changeOrders()`: they also update the other stores.
    */
   saveOrders: (orders: Array<FullOrder>) => void;
   setSelected: (ids: Array<OrderId>, isSelected: boolean) => void;
   setRecording: (ids: Array<OrderId>, isRecording: boolean) => void;
   setDraft: (id: OrderId, draft: Partial<OrderModel['draft']>) => void;
   /** Shows the offers' products in every order that has them. */
   setOfferItems: (
      offers: Array<{
         id: string;
         items: Array<Product & { quantity: number }>;
      }>,
   ) => void;
   /** Shows the delivery methods' products in every order that uses them. */
   setDeliveryProducts: (
      methods: Array<{ id: string; product: Product | null }>,
   ) => void;
};

const NEW_ORDER = {
   draft: { fiscalNumber: null, invoiceNumber: null, receiptNumber: null },
   isRecording: false,
   isSelected: false,
} as const;

/** Which data of an order is the latest: loaded, or changed here. */
export const latestOrders = createLatest<FullOrder>();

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

/** `change` gives a position it leaves alone back as the same object. */
const changePositions = (
   orders: OrdersStore['orders'],
   change: (position: PositionModel) => PositionModel,
) =>
   changeOrders(orders, Object.keys(orders), (order) => {
      const { positions } = order.original;
      const changed = positions.map(change);

      return changed.some((position, index) => position !== positions[index])
         ? { ...order, original: { ...order.original, positions: changed } }
         : order;
   });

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
   setOfferItems: (offers) => {
      const itemsOf = new Map(offers.map(({ id, items }) => [id, items]));

      set(({ orders }) =>
         changePositions(orders, (position) => {
            const { offer } = position;
            const items = offer && itemsOf.get(offer.id);

            return items
               ? {
                    ...position,
                    offer: {
                       ...offer,
                       items: items.map(({ quantity, ...product }) => ({
                          offerId: offer.id,
                          productId: product.id,
                          quantity,
                          product,
                       })),
                    },
                 }
               : position;
         }),
      );
   },
   setDeliveryProducts: (methods) => {
      const methodOf = new Map(methods.map((method) => [method.id, method]));

      set(({ orders }) =>
         changePositions(orders, (position) => {
            const { deliveryMethod } = position;
            const method = deliveryMethod && methodOf.get(deliveryMethod.id);

            return method
               ? {
                    ...position,
                    deliveryMethod: {
                       ...deliveryMethod,
                       productId: method.product?.id ?? null,
                       product: method.product,
                    },
                 }
               : position;
         }),
      );
   },
}));
