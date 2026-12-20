import type { FocusEvent, RefObject } from 'react';
import { useEffect, useEffectEvent, useState } from 'react';
import type { OrderModel } from '@/entities/order';
import { getOrderStage, useOrdersStore } from '@/entities/order';
import { useOffersStore } from '@/entities/offer';
import { useFullyVisible } from '@/hooks/use-fully-visible';
import { findOrderElement, ORDER_ID_ATTRIBUTE } from '../utils/order-element';

export const RECORD_SHORTCUT = 'F10';

/**
 * F10 records one order whose card is fully visible: the one whose number field
 * has focus, otherwise the topmost one that is ready.
 */
export function useRecordShortcut({
   scrollerRef,
   orders,
   onRecord,
}: {
   scrollerRef: RefObject<HTMLElement | null>;
   /** Orders rendered in the list, in display order. */
   orders: Array<OrderModel>;
   onRecord: (orderId: OrderModel['id']) => void;
}) {
   const offers = useOffersStore((s) => s.offers);
   const visibleIds = useFullyVisible(
      scrollerRef,
      ORDER_ID_ATTRIBUTE,
      orders.map((order) => String(order.id)),
   );
   const [focusedId, setFocusedId] = useState<OrderModel['id'] | null>(null);

   const visibleOrders = orders.filter((order) => visibleIds.has(String(order.id)));
   const target =
      visibleOrders.find(
         (order) =>
            order.id === focusedId &&
            ['needs-number', 'ready'].includes(getOrderStage(order, offers)),
      ) ??
      visibleOrders.find((order) => getOrderStage(order, offers) === 'ready');

   const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
      if (
         e.key !== RECORD_SHORTCUT ||
         e.altKey ||
         e.ctrlKey ||
         e.metaKey ||
         e.shiftKey
      ) {
         return;
      }

      // Stops the browser's own F10 (menu bar on Windows and Linux).
      e.preventDefault();

      const active = document.activeElement;

      // Never record behind an open dialog or menu.
      if (
         e.repeat ||
         !target ||
         active?.closest('[role="dialog"], [role="alertdialog"], [role="menu"]')
      ) {
         return;
      }

      // Save the number being typed, as Enter would.
      if (
         active instanceof HTMLInputElement &&
         findOrderElement(scrollerRef.current, target.id)?.contains(active)
      ) {
         active.form?.requestSubmit();
      }

      // Read from the store: the number may have just been saved or cleared.
      const order = useOrdersStore.getState().orders[target.id];

      if (getOrderStage(order, offers) === 'ready') {
         onRecord(order.id);
      }
   });

   useEffect(() => {
      const listener = (e: KeyboardEvent) => onKeyDown(e);

      window.addEventListener('keydown', listener);
      return () => window.removeEventListener('keydown', listener);
   }, []);

   /** Props for the element wrapping an order. */
   const getOrderProps = (orderId: OrderModel['id']) => ({
      [ORDER_ID_ATTRIBUTE]: orderId,
      onFocus: (e: FocusEvent<HTMLElement>) => {
         // React also bubbles focus from dialogs opened inside the card.
         const isOwnInput =
            e.target instanceof HTMLInputElement &&
            e.currentTarget.contains(e.target);

         setFocusedId(isOwnInput ? orderId : null);
      },
      onBlur: (e: FocusEvent<HTMLElement>) => {
         if (!e.currentTarget.contains(e.relatedTarget)) {
            setFocusedId(null);
         }
      },
   });

   return { targetId: target?.id ?? null, getOrderProps };
}
