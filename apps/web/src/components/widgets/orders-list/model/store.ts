import type { FullOrder } from '@wae/contract';
import { create } from 'zustand';
import type { OrderModel } from '@/entities/order';

export type DocumentTypeFilter = FullOrder['requiredDocumentType'] | 'ALL';

type OrdersListStore = {
   /** In display order. null = not loaded yet. */
   orderIds: Array<OrderModel['id']> | null;
   documentType: DocumentTypeFilter;
   setOrderIds: (ids: Array<OrderModel['id']>) => void;
   setDocumentType: (documentType: DocumentTypeFilter) => void;
};

/** Kept while the user visits other pages. */
export const useOrdersListStore = create<OrdersListStore>()((set) => ({
   orderIds: null,
   documentType: 'ALL',
   setOrderIds: (orderIds) => set({ orderIds }),
   setDocumentType: (documentType) => set({ documentType }),
}));
