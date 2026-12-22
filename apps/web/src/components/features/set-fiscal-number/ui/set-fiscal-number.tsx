'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { OrderModel } from '@/entities/order';
import {
   fiscalNumberDigits,
   formatFiscalNumber,
   useOrdersStore,
} from '@/entities/order';

/** Inline fiscal number field: Enter or leaving the field saves it. */
export function SetFiscalNumber({
   orderId,
   onFiscalNumberSet,
   className,
}: {
   orderId: OrderModel['id'];
   onFiscalNumberSet?: (value: number) => void;
   className?: string;
}) {
   const fiscalNumber = useOrdersStore(
      (s) => s.orders[orderId].draft.fiscalNumber,
   );

   // Remounts when the number changes from outside (e.g. bulk numbering),
   // so the field always starts from the stored value.
   return (
      <FiscalNumberField
         key={fiscalNumber ?? ''}
         orderId={orderId}
         saved={fiscalNumberDigits(fiscalNumber)}
         onFiscalNumberSet={onFiscalNumberSet}
         className={className}
      />
   );
}

function FiscalNumberField({
   orderId,
   saved,
   onFiscalNumberSet,
   className,
}: {
   orderId: OrderModel['id'];
   saved: string;
   onFiscalNumberSet?: (value: number) => void;
   className?: string;
}) {
   const isRecording = useOrdersStore((s) => s.orders[orderId].isRecording);
   const setDraft = useOrdersStore((s) => s.setDraft);
   const [value, setValue] = useState(saved);

   const save = () => {
      if (value === saved) {
         return;
      }

      const number = Number(value);

      if (!number) {
         setDraft(orderId, { fiscalNumber: null });
         return;
      }

      setDraft(orderId, { fiscalNumber: formatFiscalNumber(number) });
      onFiscalNumberSet?.(number);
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
            aria-label="Fiscal number"
            placeholder="Fiscal no."
            inputMode="numeric"
            autoComplete="off"
            disabled={isRecording}
            value={value}
            onChange={(e) => {
               // Fiscal numbers are positive whole numbers: digits only.
               if (/^\d*$/.test(e.target.value)) {
                  setValue(e.target.value);
               }
            }}
            onBlur={save}
            className="h-9 w-full font-mono tabular-nums"
         />
      </form>
   );
}
