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
import type { OriginalReceipt } from '@/entities/order';
import { useUpdateFiscalNumber } from '@/entities/order';
import { useError } from '@/entities/error';
import { EditIcon } from 'lucide-react';
import { useState } from 'react';

export function UpdateFiscalNumber({
   orderId,
   trigger,
   defaultOpen = false,
   onClosed,
}: {
   orderId: OriginalReceipt['id'];
   trigger?: React.ReactElement;
   defaultOpen?: boolean;
   onClosed?: () => void;
}) {
   const [fiscalNumber, setFiscalNumber] = useState('');
   const updateFiscalNumber = useUpdateFiscalNumber(orderId);
   const { raiseError } = useError();

   return (
      <AppDialog
         defaultOpen={defaultOpen}
         onSubmit={() => updateFiscalNumber(Number(fiscalNumber))}
         onSubmitError={raiseError}
         onClosed={() => {
            setFiscalNumber('');
            onClosed?.();
         }}
      >
         {trigger ? (
            <AppDialogTrigger asChild>{trigger}</AppDialogTrigger>
         ) : null}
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
                  <Label>Fiscal number</Label>
                  <Input
                     autoFocus
                     inputMode="numeric"
                     value={fiscalNumber}
                     onChange={(e) => {
                        // Fiscal numbers are positive whole numbers: digits only.
                        if (/^\d*$/.test(e.target.value)) {
                           setFiscalNumber(e.target.value);
                        }
                     }}
                  />
               </Field>
            </FieldGroup>
            <AppDialogFooter>
               <AppDialogCancel />
               <AppDialogSubmit disabled={!Number(fiscalNumber)} />
            </AppDialogFooter>
         </AppDialogContent>
      </AppDialog>
   );
}
