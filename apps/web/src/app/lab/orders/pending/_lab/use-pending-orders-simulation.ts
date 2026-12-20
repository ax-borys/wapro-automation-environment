'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { LabOrder } from '@/app/lab/order-card/_lab/demo-orders';
import { getStage, linkPosition } from '@/app/lab/order-card/_lab/shared';
import type { Lab } from '@/app/lab/order-card/_lab/shared';
import { createDemoPendingOrders } from './demo-pending-orders';

type Phase = 'offers' | 'orders' | 'ready';

const RECORD_MS = 1400;
const BULK_STAGGER_MS = 450;

/**
 * Mimics the pending-orders page: offers load, then orders; fiscal numbers
 * auto-fill down the list; recording takes a moment. Nothing leaves the browser.
 */
export function usePendingOrdersSimulation() {
   const [phase, setPhase] = useState<Phase>('offers');
   const [orders, setOrders] = useState<Array<LabOrder>>(
      createDemoPendingOrders,
   );
   const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
   const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
   const nextReceipt = useRef(1190);
   const ordersRef = useRef(orders);

   useEffect(() => {
      ordersRef.current = orders;
   }, [orders]);

   const later = (fn: () => void, ms: number) => {
      const t = setTimeout(() => {
         timers.current.delete(t);
         fn();
      }, ms);
      timers.current.add(t);
   };

   const clearTimers = () => {
      timers.current.forEach(clearTimeout);
      timers.current.clear();
   };

   // Starts from phase 'offers'; only the timers move it on.
   const schedulePhases = () => {
      later(() => setPhase('orders'), 800);
      later(() => setPhase('ready'), 1700);
   };

   // Runs once on mount, like the real page's first fetch.
   const startLoading = useEffectEvent(() => {
      schedulePhases();
      return clearTimers;
   });

   useEffect(() => startLoading(), []);

   const update = (id: string, fn: (o: LabOrder) => LabOrder) =>
      setOrders((os) => os.map((o) => (o.id === id ? fn(o) : o)));

   /**
    * Like the real list: a fiscal number typed on one receipt fills the
    * following receipt orders that aren't recorded yet with +1, +2, …
    */
   const setNumber = (id: string, value: string, visibleIds: Array<string>) =>
      setOrders((os) => {
         const target = os.find((o) => o.id === id);
         if (!target) {
            return os;
         }
         if (target.documentType === 'INVOICE') {
            return os.map((o) =>
               o.id === id ? { ...o, invoiceNumber: value || null } : o,
            );
         }
         const number = Number(value) || null;
         const byId = new Map(os.map((o) => [o.id, o]));
         const receiptIds = visibleIds.filter(
            (v) => byId.get(v)?.documentType === 'RECEIPT',
         );
         const following = receiptIds.slice(receiptIds.indexOf(id) + 1);
         const fills = new Map<string, number>();
         if (number) {
            following
               .filter((v) => {
                  const o = byId.get(v);
                  return o && o.status === 'RECORD' && !o.cancelled;
               })
               .forEach((v, i) => fills.set(v, number + i + 1));
         }
         return os.map((o) => {
            if (o.id === id) {
               return { ...o, fiscalNumber: number };
            }
            const fill = fills.get(o.id);
            return fill === undefined ? o : { ...o, fiscalNumber: fill };
         });
      });

   const record = (ids: Array<string>) => {
      ids.forEach((id, i) => {
         later(
            () => update(id, (o) => ({ ...o, status: 'RECORDING' })),
            i * BULK_STAGGER_MS,
         );
         later(
            () => {
               // Numbered outside the state updater, which React may run twice in dev.
               const isReceipt =
                  ordersRef.current.find((o) => o.id === id)?.documentType ===
                  'RECEIPT';
               const receiptNumber = isReceipt
                  ? `PAR ${++nextReceipt.current}/12/2026`
                  : null;
               update(id, (o) => ({ ...o, status: 'RECORDED', receiptNumber }));
            },
            i * BULK_STAGGER_MS + RECORD_MS,
         );
      });
      setSelected((s) => new Set([...s].filter((v) => !ids.includes(v))));
   };

   /** Linking an offer links it in every order that contains it, as the offers store does. */
   const linkOffer = (offerExternalId: string) =>
      setOrders((os) =>
         os.map((o) => ({
            ...o,
            positions: o.positions.map((p) =>
               p.offerExternalId === offerExternalId && !p.linkedProducts.length
                  ? linkPosition(p)
                  : p,
            ),
         })),
      );

   const toLab = (order: LabOrder, visibleIds: Array<string>): Lab => ({
      order,
      stage: getStage(order),
      isSelected: selected.has(order.id),
      toggleSelected: () =>
         setSelected((s) => {
            const next = new Set(s);
            if (next.has(order.id)) {
               next.delete(order.id);
            } else {
               next.add(order.id);
            }
            return next;
         }),
      setNumber: (value) => setNumber(order.id, value, visibleIds),
      linkOffer: (positionId) => {
         const p = order.positions.find((x) => x.id === positionId);
         if (p) {
            linkOffer(p.offerExternalId);
         }
      },
      setDocumentType: (documentType) =>
         update(order.id, (o) => ({ ...o, documentType })),
      cancel: () => update(order.id, (o) => ({ ...o, cancelled: true })),
      record: () => record([order.id]),
   });

   return {
      phase,
      orders,
      selected,
      setSelected,
      toLab,
      record,
      reset: () => {
         clearTimers();
         setOrders(createDemoPendingOrders());
         setSelected(new Set());
         nextReceipt.current = 1190;
         setPhase('offers');
         schedulePhases();
      },
   };
}
