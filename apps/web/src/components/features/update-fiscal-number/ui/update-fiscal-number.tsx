import {
   AppDialog,
   AppDialogCancel,
   AppDialogContent,
   AppDialogDescription,
   AppDialogFooter,
   AppDialogHeader,
   AppDialogSubmit,
   AppDialogTitle,
} from '@/components/ui/app-dialog';
import { Field, FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatFiscalNumber, useOrderChanges } from '@/entities/order';
import { EditIcon } from 'lucide-react';
import { useState } from 'react';

export function UpdateFiscalNumber({
   receiptId,
   onClosed,
}: {
   receiptId: string;
   onClosed: () => void;
}) {
   const [value, setValue] = useState('');
   const { setFiscalNumber } = useOrderChanges();

   return (
      <AppDialog
         defaultOpen
         onSubmit={() =>
            setFiscalNumber({
               id: receiptId,
               fiscalNumber: formatFiscalNumber(Number(value)),
            })
         }
         onClosed={onClosed}
      >
         <AppDialogContent>
            <AppDialogHeader>
               <AppDialogTitle>
                  <EditIcon /> Edit fiscal number
               </AppDialogTitle>
               <AppDialogDescription>
                  Make sure you are writing the correct fiscal number.
               </AppDialogDescription>
            </AppDialogHeader>
            <FieldGroup>
               <Field>
                  <Label htmlFor="new-fiscal-number">Fiscal number</Label>
                  <Input
                     id="new-fiscal-number"
                     autoFocus
                     inputMode="numeric"
                     value={value}
                     onChange={(e) => {
                        // Fiscal numbers are positive whole numbers: digits only.
                        if (/^\d*$/.test(e.target.value)) {
                           setValue(e.target.value);
                        }
                     }}
                  />
               </Field>
            </FieldGroup>
            <AppDialogFooter>
               <AppDialogCancel />
               <AppDialogSubmit disabled={!Number(value)} />
            </AppDialogFooter>
         </AppDialogContent>
      </AppDialog>
   );
}
