import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type { OfferModel } from '../offer';
import type {
   OrderModel,
   OriginalInvoice,
   OriginalReceipt,
   PositionModel,
   Status,
} from './types';
import {
   getInvoiceStatus,
   getReceiptStatus,
} from './utils/get-document-status';
import { formatFiscalNumber } from './utils/format-fiscal-number';
import { assignKey } from '@wae/kernel';

export type OrdersStore = {
   orders: Record<OrderModel['id'], OrderModel>;
   add: (order: OrderModel) => void;
   addMany: (orders: Array<OrderModel>) => void;
   attachReceipt: (orderId: OrderModel['id'], receipt: OriginalReceipt) => void;
   attachInvoice: (orderId: OrderModel['id'], invoice: OriginalInvoice) => void;
   remove: (orderId: OrderModel['id']) => void;
   select: (id: OrderModel['id']) => void;
   unselect: (id: OrderModel['id']) => void;
   selectMany: (ids: Array<OrderModel['id']>) => void;
   unselectMany: (ids: Array<OrderModel['id']>) => void;
   selectAll: () => void;
   unselectAll: () => void;
   selectToggle: (id: OrderModel['id']) => void;
   addPosition: (orderId: OrderModel['id'], position: PositionModel) => void;
   removePosition: (
      orderId: OrderModel['id'],
      positionId: PositionModel['offer']['id'],
   ) => void;
   setDraftInvoiceNumber: (orderId: OrderModel['id'], value: string) => void;
   setDraftFiscalNumber: (orderId: OrderModel['id'], value: number) => void;
   clearDraftInvoiceNumber: (orderId: OrderModel['id']) => void;
   clearDraftFiscalNumber: (orderId: OrderModel['id']) => void;
   changeRequiredDocuemntType: (
      orderId: OrderModel['id'],
      value: OrderModel['requiredDocumentType'],
   ) => void;
   getStatus: (orderId: OrderModel['id']) => Status;
   startRecording: (orderId: OrderModel['id']) => void;
   finishRecording: (orderId: OrderModel['id']) => void;
   refreshReceipt: (
      orderId: OrderModel['id'],
      receipt: OriginalReceipt,
   ) => void;
   hasReceiptWithId: (receiptId: OriginalReceipt['id']) => boolean;
   getOrderByReceiptId: (
      receiptId: OriginalReceipt['id'],
   ) => OrderModel | undefined;
   shallowPatchOrder: (
      patchingOrder: Partial<OrderModel['original']> & { id: OrderModel['id'] },
   ) => void;
};

export const useOrdersStore = create<OrdersStore>()(
   immer((set, get) => ({
      orders: {},
      add: (order) =>
         set((draft) => {
            draft.orders[order.id] = order;
         }),
      addMany: (orders) =>
         set((draft) => {
            orders.forEach((order) => {
               draft.orders[order.id] = order;
            });
         }),
      attachReceipt: (orderId, receipt) =>
         set((draft) => {
            if (draft.orders[orderId].receipt.original) {
               return;
            }

            draft.orders[orderId].receipt.original = receipt;
         }),
      attachInvoice: (orderId, invoice) =>
         set((draft) => {
            if (draft.orders[orderId].invoice.original) {
               return;
            }

            draft.orders[orderId].invoice.original = invoice;
         }),
      remove: (orderId) =>
         set((draft) => {
            delete draft.orders[orderId];
         }),
      select: (id) =>
         set((s) => {
            s.orders[id].isSelected = true;
         }),
      unselect: (id) =>
         set((s) => {
            s.orders[id].isSelected = false;
         }),
      selectToggle: (id) =>
         set((s) => {
            s.orders[id].isSelected = !s.orders[id].isSelected;
         }),
      selectMany: (ids) =>
         set((s) => {
            ids.forEach((id) => (s.orders[id].isSelected = true));
         }),
      unselectMany: (ids) =>
         set((s) => {
            ids.forEach((id) => (s.orders[id].isSelected = false));
         }),
      selectAll: () =>
         set((s) => {
            Object.values(s.orders).forEach((receipt) => {
               receipt.isSelected = true;
            });
         }),
      unselectAll: () =>
         set((s) => {
            Object.values(s.orders).forEach((receipt) => {
               receipt.isSelected = false;
            });
         }),
      // Positions are an array: one per offer, matched by offer id.
      addPosition: (orderId, position) =>
         set((draft) => {
            const positions = draft.orders[orderId].positions;
            const index = positions.findIndex(
               (p) => p.offer.id === position.offer.id,
            );

            if (index === -1) {
               positions.push(position);
            } else {
               positions[index] = position;
            }
         }),
      removePosition: (orderId, positionId) =>
         set((draft) => {
            const order = draft.orders[orderId];
            order.positions = order.positions.filter(
               (p) => p.offer.id !== positionId,
            );
         }),
      setDraftInvoiceNumber: (orderId, value) =>
         set((draft) => {
            draft.orders[orderId].invoice.draft.number = value;
         }),
      setDraftFiscalNumber: (orderId, value) =>
         set((draft) => {
            const formattedValue = formatFiscalNumber(value);

            draft.orders[orderId].receipt.draft.fiscalNumber = formattedValue;
         }),
      changeRequiredDocuemntType: (orderId, value) =>
         set((draft) => {
            draft.orders[orderId].requiredDocumentType = value;
         }),
      getStatus: (orderId) => {
         const order = get().orders[orderId];

         switch (order.requiredDocumentType) {
            case 'RECEIPT':
               return getReceiptStatus(order);
            case 'INVOICE':
               return getInvoiceStatus(order);
         }
      },
      startRecording: (orderId) =>
         set((draft) => {
            const order = draft.orders[orderId];

            switch (order.requiredDocumentType) {
               case 'RECEIPT':
                  order.receipt.isRecording = true;
                  break;
               case 'INVOICE':
                  order.invoice.isRecording = true;
                  break;
               default:
                  break;
            }
         }),
      finishRecording: (orderId) =>
         set((draft) => {
            const order = draft.orders[orderId];

            switch (order.requiredDocumentType) {
               case 'RECEIPT':
                  order.receipt.isRecording = false;
                  break;
               case 'INVOICE':
                  order.invoice.isRecording = false;
                  break;
               default:
                  break;
            }
         }),
      clearDraftFiscalNumber: (orderId) =>
         set((draft) => {
            draft.orders[orderId].receipt.draft.fiscalNumber = null;
         }),
      clearDraftInvoiceNumber: (orderId) =>
         set((draft) => {
            draft.orders[orderId].invoice.draft.number = null;
         }),
      refreshReceipt: (orderId, freshReceipt) =>
         set((draft) => {
            draft.orders[orderId].receipt.original = freshReceipt;
         }),
      hasReceiptWithId: (receiptId) => {
         const orders = Object.values(get().orders);

         return orders.some(
            (order) => order.receipt.original?.id === receiptId,
         );
      },
      getOrderByReceiptId: (receiptId) => {
         const orders = Object.values(get().orders);

         const order = orders.find(
            (order) => order.receipt.original?.id === receiptId,
         );

         return order;
      },
      shallowPatchOrder: (patchingOrder) =>
         set((draft) => {
            for (const key of Object.keys(patchingOrder) as Array<
               keyof typeof patchingOrder
            >) {
               const order = draft.orders[patchingOrder.id];

               assignKey(order.original, patchingOrder, key);
            }
         }),
   })),
);

export function useInvoiceNumber(orderId: OrderModel['id']) {
   const invoiceNumber = useOrdersStore(
      (s) =>
         s.orders[orderId]?.invoice.draft.number ??
         s.orders[orderId]?.invoice.original?.number ??
         null,
   );

   return invoiceNumber;
}

export function useFiscalNumber(orderId: OrderModel['id']) {
   const fiscalNumber = useOrdersStore(
      (s) =>
         s.orders[orderId]?.receipt.draft.fiscalNumber ??
         s.orders[orderId].receipt.original?.fiscalNumber ??
         null,
   );
   return fiscalNumber;
}

export function useReceiptNumber(orderId: OrderModel['id']) {
   const receiptNumber = useOrdersStore(
      (s) => s.orders[orderId]?.receipt.original?.number ?? null,
   );
   return receiptNumber;
}

export function useReceipt(orderId: OfferModel['id']) {
   const receipt = useOrdersStore((s) => s.orders[orderId]?.receipt);

   return receipt;
}

export function useInvoice(orderId: OfferModel['id']) {
   const invoice = useOrdersStore((s) => s.orders[orderId]?.invoice);

   return invoice;
}
