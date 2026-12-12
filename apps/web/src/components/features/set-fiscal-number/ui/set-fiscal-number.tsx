import { Button } from '@/components/ui/button';
import {
   AppDialog,
   AppDialogCancel,
   AppDialogContent,
   AppDialogDescription,
   AppDialogFooter,
   AppDialogHeader,
   AppDialogSubmit,
   AppDialogTitle,
   AppDialogTrigger,
} from '@/components/ui/app-dialog';
import { Field, FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { OrderModel } from '@/entities/order';
import { useFiscalNumber, useOrdersStore } from '@/entities/order';
import { CashRegisterIcon } from '@phosphor-icons/react';
import { useState } from 'react';

export function SetFiscalNumber({
   orderId,
   onFiscalNumberSet,
}: {
   orderId: OrderModel['id'];
   onFiscalNumberSet?: (value: number) => void;
}) {
   const fiscalNumber = useFiscalNumber(orderId);
   const status = useOrdersStore((s) => s.getStatus)(orderId);
   const setDraftFiscalNumber = useOrdersStore((s) => s.setDraftFiscalNumber);

   const [fiscalNumberInput, setFiscalNumberInput] = useState<string>('');

   const submitFiscalNumber = () => {
      setDraftFiscalNumber(orderId, Number(fiscalNumberInput));
      onFiscalNumberSet?.(Number(fiscalNumberInput));
   };

   return (
      <AppDialog
         onSubmit={submitFiscalNumber}
         onClosed={() => setFiscalNumberInput('')}
      >
         <AppDialogTrigger asChild>
            <Button
               variant={fiscalNumber ? 'outline' : 'default'}
               disabled={status !== 'RECORD'}
            >
               <CashRegisterIcon />
            </Button>
         </AppDialogTrigger>
         <AppDialogContent>
            <AppDialogHeader>
               <AppDialogTitle>
                  <CashRegisterIcon /> Enter receipt’s fiscal number
               </AppDialogTitle>
               <AppDialogDescription>
                  Make sure you are writing the correct fiscal number.
               </AppDialogDescription>
            </AppDialogHeader>
            <FieldGroup>
               <Field>
                  <Label>Fiscal number</Label>
                  <Input
                     autoFocus
                     inputMode="numeric"
                     value={fiscalNumberInput}
                     onChange={(e) => {
                        // Fiscal numbers are positive whole numbers: digits only.
                        if (/^\d*$/.test(e.target.value)) {
                           setFiscalNumberInput(e.target.value);
                        }
                     }}
                  />
               </Field>
            </FieldGroup>
            <AppDialogFooter>
               <AppDialogCancel />
               <AppDialogSubmit disabled={!Number(fiscalNumberInput)} />
            </AppDialogFooter>
         </AppDialogContent>
      </AppDialog>
   );
}
