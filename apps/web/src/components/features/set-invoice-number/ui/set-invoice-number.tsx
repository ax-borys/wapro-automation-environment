'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { OrderModel } from '@/entities/order';
import { useInvoiceNumber, useOrdersStore } from '@/entities/order';

/** Inline invoice number field: Enter or leaving the field saves it. */
export function SetInvoiceNumber({
   orderId,
   className,
}: {
   orderId: OrderModel['id'];
   className?: string;
}) {
   const invoiceNumber = useInvoiceNumber(orderId);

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
   const status = useOrdersStore((s) => s.getStatus)(orderId);
   const setDraftInvoiceNumber = useOrdersStore((s) => s.setDraftInvoiceNumber);
   const clearDraftInvoiceNumber = useOrdersStore(
      (s) => s.clearDraftInvoiceNumber,
   );
   const [value, setValue] = useState(saved);

   const save = () => {
      const number = value.trim();

      if (number === saved) {
         return;
      }

      if (!number) {
         clearDraftInvoiceNumber(orderId);
         return;
      }

      setDraftInvoiceNumber(orderId, number);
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
            disabled={status !== 'RECORD'}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onBlur={save}
            className="h-9 w-full font-mono"
         />
      </form>
   );
}
