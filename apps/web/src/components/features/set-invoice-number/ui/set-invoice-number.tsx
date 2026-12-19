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
import { useInvoiceNumber, useOrdersStore } from '@/entities/order';
import { InvoiceIcon } from '@phosphor-icons/react';
import { useState } from 'react';

export function SetInvoiceNumber({ orderId }: { orderId: OrderModel['id'] }) {
   const invoiceNumber = useInvoiceNumber(orderId);
   const status = useOrdersStore((s) => s.getStatus)(orderId);
   const setDraftInvoiceNumber = useOrdersStore((s) => s.setDraftInvoiceNumber);

   const [invoiceNumberInput, setInvoiceNumberInput] = useState<string>('');

   return (
      <AppDialog
         onSubmit={() =>
            setDraftInvoiceNumber(orderId, invoiceNumberInput.trim())
         }
         onClosed={() => setInvoiceNumberInput('')}
      >
         <AppDialogTrigger asChild>
            <Button
               variant={invoiceNumber ? 'outline' : 'default'}
               disabled={status !== 'RECORD'}
            >
               <InvoiceIcon />
            </Button>
         </AppDialogTrigger>
         <AppDialogContent>
            <AppDialogHeader>
               <AppDialogTitle>
                  <InvoiceIcon /> Enter invoice number
               </AppDialogTitle>
               <AppDialogDescription>
                  Make sure you are writing the correct invoice number.
               </AppDialogDescription>
            </AppDialogHeader>
            <FieldGroup>
               <Field>
                  <Label>Invoice number</Label>
                  <Input
                     autoFocus
                     value={invoiceNumberInput}
                     onChange={(e) => setInvoiceNumberInput(e.target.value)}
                  />
               </Field>
            </FieldGroup>
            <AppDialogFooter>
               <AppDialogCancel />
               <AppDialogSubmit disabled={!invoiceNumberInput.trim()} />
            </AppDialogFooter>
         </AppDialogContent>
      </AppDialog>
   );
}
