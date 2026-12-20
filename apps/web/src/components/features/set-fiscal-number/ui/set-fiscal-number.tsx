'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { OrderModel } from '@/entities/order';
import { useFiscalNumber, useOrdersStore } from '@/entities/order';

/** Stored as "W048213"; typed and shown as plain digits. */
const toDigits = (fiscalNumber: string | null) =>
   fiscalNumber ? String(Number(fiscalNumber.replaceAll(/\D/g, ''))) : '';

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
   const fiscalNumber = useFiscalNumber(orderId);

   // Remounts when the number changes from outside (e.g. bulk numbering),
   // so the field always starts from the stored value.
   return (
      <FiscalNumberField
         key={fiscalNumber ?? ''}
         orderId={orderId}
         saved={toDigits(fiscalNumber)}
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
   const status = useOrdersStore((s) => s.getStatus)(orderId);
   const setDraftFiscalNumber = useOrdersStore((s) => s.setDraftFiscalNumber);
   const clearDraftFiscalNumber = useOrdersStore(
      (s) => s.clearDraftFiscalNumber,
   );
   const [value, setValue] = useState(saved);

   const save = () => {
      if (value === saved) {
         return;
      }

      const number = Number(value);

      if (!number) {
         clearDraftFiscalNumber(orderId);
         return;
      }

      setDraftFiscalNumber(orderId, number);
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
            disabled={status !== 'RECORD'}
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
