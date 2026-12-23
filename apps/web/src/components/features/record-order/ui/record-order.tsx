'use client';

import { InvoiceIcon, ReceiptIcon, SpinnerIcon } from '@phosphor-icons/react';
import type React from 'react';
import { SetDocumentNumber } from '@/components/features/set-document-number';
import { SetFiscalNumber } from '@/components/features/set-fiscal-number';
import { OrderCardActionButton } from '@/components/ui/order-card';
import type { OrderModel } from '@/entities/order';
import { getOrderStage } from '@/entities/order';

/** The document's number, and the button that records the order with it. */
export function RecordOrder({
   order,
   onRecord,
   onFiscalNumberSet,
   recordShortcut,
}: {
   order: OrderModel;
   onRecord: () => void;
   /** Called with a number typed by staff, e.g. to number the next orders. */
   onFiscalNumberSet?: (value: number) => void;
   recordShortcut?: React.ComponentProps<
      typeof OrderCardActionButton
   >['shortcut'];
}) {
   const isInvoice = order.original.requiredDocumentType === 'INVOICE';

   return (
      <>
         {isInvoice ? (
            <SetDocumentNumber orderId={order.id} field="invoiceNumber" />
         ) : (
            <>
               {order.draft.receiptNumber === null ? null : (
                  <SetDocumentNumber orderId={order.id} field="receiptNumber" />
               )}
               <SetFiscalNumber
                  orderId={order.id}
                  onFiscalNumberSet={onFiscalNumberSet}
               />
            </>
         )}
         <OrderCardActionButton
            isPending={order.isRecording}
            className="w-full"
            disabled={getOrderStage(order) !== 'ready'}
            idle={{
               icon: isInvoice ? <InvoiceIcon /> : <ReceiptIcon />,
               label: isInvoice ? 'Approve invoice' : 'Record receipt',
            }}
            pending={{ icon: <SpinnerIcon />, label: 'Recording' }}
            shortcut={recordShortcut}
            onClick={onRecord}
         />
      </>
   );
}
