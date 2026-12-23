'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import type { OrderModel } from '@/entities/order';
import { useOrdersStore } from '@/entities/order';

const TEXTS = {
   invoiceNumber: { label: 'Invoice number', placeholder: 'Invoice no.' },
   receiptNumber: {
      label: 'Number of the receipt in WAPRO',
      placeholder: 'Receipt no. in WAPRO',
   },
} as const;

type NumberFieldProps = {
   orderId: OrderModel['id'];
   /** Which document in WAPRO it is. */
   field: keyof typeof TEXTS;
};

/** Inline number of a document in WAPRO: Enter or leaving the field saves it. */
export function SetDocumentNumber({ orderId, field }: NumberFieldProps) {
   const saved = useOrdersStore((s) => s.orders[orderId].draft[field]) ?? '';

   // Remounts when the number changes from outside, so the field starts from the stored value.
   return (
      <NumberField key={saved} orderId={orderId} field={field} saved={saved} />
   );
}

function NumberField({
   orderId,
   field,
   saved,
}: NumberFieldProps & { saved: string }) {
   const isRecording = useOrdersStore((s) => s.orders[orderId].isRecording);
   const setDraft = useOrdersStore((s) => s.setDraft);
   const [value, setValue] = useState(saved);

   const save = () => {
      const number = value.trim();

      if (number !== saved) {
         setDraft(orderId, { [field]: number });
      }
   };

   return (
      <form
         className="flex"
         onSubmit={(e) => {
            e.preventDefault();
            save();
         }}
      >
         <Input
            aria-label={TEXTS[field].label}
            placeholder={TEXTS[field].placeholder}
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
