'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { OrderModel } from '@/entities/order';
import { useOrdersStore } from '@/entities/order';

/** Inline invoice number field: Enter or leaving the field saves it. */
export function SetInvoiceNumber({
   orderId,
   className,
}: {
   orderId: OrderModel['id'];
   className?: string;
}) {
   const invoiceNumber = useOrdersStore(
      (s) => s.orders[orderId].draft.invoiceNumber,
   );

   // Remounts when the number changes from outside, so the field starts from the stored value.
   return (
      <InvoiceNumberField
         key={invoiceNumber ?? ''}
         orderId={orderId}
         saved={invoiceNumber ?? ''}
         className={className}
      />
   );
}

function InvoiceNumberField({
   orderId,
   saved,
   className,
}: {
   orderId: OrderModel['id'];
   saved: string;
   className?: string;
}) {
   const isRecording = useOrdersStore((s) => s.orders[orderId].isRecording);
   const setDraft = useOrdersStore((s) => s.setDraft);
   const [value, setValue] = useState(saved);

   const save = () => {
      const number = value.trim();

      if (number === saved) {
         return;
      }

      setDraft(orderId, { invoiceNumber: number || null });
   };

   return (
      <form
         className={cn('flex', className)}
         onSubmit={(e) => {
            e.preventDefault();
            save();
         }}
      >
         <Input
            aria-label="Invoice number"
            placeholder="Invoice no."
            autoComplete="off"
            disabled={isRecording}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onBlur={save}
            className="h-9 w-full font-mono"
         />
      </form>
   );
}
