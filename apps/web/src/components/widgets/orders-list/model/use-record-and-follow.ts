import type { RefObject } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { OrderModel } from '@/entities/order';
import {
   getOrderStage,
   useFulfillOrders,
   useOrdersStore,
} from '@/entities/order';
import { useOffersStore } from '@/entities/offer';
import { scrollToCenter } from '@/lib/scroll-to-center';
import { findOrderElement } from '../utils/order-element';

/**
 * Records one order and, once it's actually recorded, scrolls the next order
 * that still needs work to the centre of the list.
 */
export function useRecordAndFollow({
   scrollerRef,
   orders,
   listKey,
}: {
   scrollerRef: RefObject<HTMLElement | null>;
   /** Orders on the current page, in display order. */
   orders: Array<OrderModel>;
   /** Identifies the shown list (filter and page). */
   listKey: string;
}) {
   const fulfillOrders = useFulfillOrders();
   const offers = useOffersStore((s) => s.offers);

   // Only the order recorded last moves the list.
   const lastOrderId = useRef<OrderModel['id'] | null>(null);
   const [recorded, setRecorded] = useState<{
      orderId: OrderModel['id'];
      listKey: string;
   } | null>(null);

   const centerNextAfter = useEffectEvent((done: typeof recorded) => {
      // The user has moved to another filter or page: leave its position alone.
      if (!done || done.listKey !== listKey) {
         return;
      }

      const index = orders.findIndex((order) => order.id === done.orderId);

      if (index === -1) {
         return;
      }

      const next = orders
         .slice(index + 1)
         .find(
            (order) =>
               !['recorded', 'recording', 'cancelled'].includes(
                  getOrderStage(order, offers),
               ),
         );
      const container = scrollerRef.current;
      const el = next && findOrderElement(container, next.id);

      if (container && el) {
         scrollToCenter(container, el);
      }
   });

   useEffect(() => {
      centerNextAfter(recorded);
   }, [recorded]);

   const recordAndFollow = async (orderId: OrderModel['id']) => {
      lastOrderId.current = orderId;

      await fulfillOrders([orderId]);

      // Read from the store: the order may have failed to record.
      const isRecorded =
         useOrdersStore.getState().getStatus(orderId) === 'RECORDED';

      if (isRecorded && lastOrderId.current === orderId) {
         setRecorded({ orderId, listKey });
      }
   };

   // Failures are reported by useFulfillOrders, so callers needn't wait.
   return (orderId: OrderModel['id']) => {
      void recordAndFollow(orderId);
   };
}
