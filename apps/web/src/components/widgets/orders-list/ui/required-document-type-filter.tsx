import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { DocumentTypeFilter } from '../model/store';
import { useOrdersListStore } from '../model/store';

const items = [
   { label: 'All', value: 'ALL' },
   { label: 'Receipts', value: 'RECEIPT' },
   { label: 'Invoices', value: 'INVOICE' },
] as const;

const isDocumentTypeFilter = (value: string): value is DocumentTypeFilter =>
   items.some((item) => item.value === value);

/** Switches the list between all orders, receipts and invoices. */
export function RequiredDocumentTypeFilter({
   counts,
}: {
   counts: Record<DocumentTypeFilter, number>;
}) {
   const setDocumentType = useOrdersListStore((s) => s.setDocumentType);
   const documentType = useOrdersListStore((s) => s.documentType);

   return (
      <Tabs
         value={documentType}
         onValueChange={(value) => {
            if (isDocumentTypeFilter(value)) {
               setDocumentType(value);
            }
         }}
      >
         <TabsList aria-label="Document type">
            {items.map(({ label, value }) => (
               <TabsTrigger
                  key={value}
                  value={value}
                  className="cursor-pointer px-2.5"
               >
                  {label}
                  <span className="text-xs tabular-nums opacity-70">
                     {counts[value]}
                  </span>
               </TabsTrigger>
            ))}
         </TabsList>
      </Tabs>
   );
}
