import type { FullOrder } from '@wae/contract';
import { create } from 'zustand';

export type DocumentTypeFilter = FullOrder['requiredDocumentType'] | 'ALL';

type OrdersListStore = {
   /** Whether the page has synced the channels since the app was opened. */
   isSynced: boolean;
   documentType: DocumentTypeFilter;
   setSynced: () => void;
   setDocumentType: (documentType: DocumentTypeFilter) => void;
};

/** Kept while the user visits other pages. */
export const useOrdersListStore = create<OrdersListStore>()((set) => ({
   isSynced: false,
   documentType: 'ALL',
   setSynced: () => set({ isSynced: true }),
   setDocumentType: (documentType) => set({ documentType }),
}));
