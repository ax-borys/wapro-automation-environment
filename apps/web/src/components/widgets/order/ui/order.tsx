'use client';

import {
   HandCoinsIcon,
   InvoiceIcon,
   ReceiptIcon,
   SealCheckIcon,
   SpinnerIcon,
} from '@phosphor-icons/react';
import { isRecorded } from '@wae/kernel';
import { useState } from 'react';
import { OrderActions } from '@/components/features/order-actions';
import { RefundOrderDialog } from '@/components/features/refund-order';
import { SetFiscalNumber } from '@/components/features/set-fiscal-number';
import { SetInvoiceNumber } from '@/components/features/set-invoice-number';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { CopyValue } from '@/components/ui/copy-value';
import {
   OrderCard,
   OrderCardAction,
   OrderCardActionButton,
   OrderCardAside,
   OrderCardDocumentType,
   OrderCardHeader,
   OrderCardLink,
   OrderCardMain,
   OrderCardPayment,
   OrderCardShipping,
   OrderCardStatus,
   OrderCardTitle,
   OrderCardTotals,
} from '@/components/ui/order-card';
import type { OrderModel } from '@/entities/order';
import {
   getOrderStage,
   getOrderTotals,
   orderUrl,
   useOrdersStore,
} from '@/entities/order';
import { OrderDetails } from './order-details';

type RecordProps = {
   onRecord: () => void;
   /** Called with a number typed by staff, e.g. to number the next orders. */
   onFiscalNumberSet?: (value: number) => void;
   recordShortcut?: React.ComponentProps<
      typeof OrderCardActionButton
   >['shortcut'];
};

/** An order from the store, with what is needed to record or refund it. */
export function Order({
   id,
   isSelectable = false,
   ...recordProps
}: RecordProps & {
   id: OrderModel['id'];
   isSelectable?: boolean;
}) {
   const order = useOrdersStore((s) => s.orders[id]);
   const setSelected = useOrdersStore((s) => s.setSelected);

   const { original } = order;
   const stage = getOrderStage(order);
   const isPending = original.status === 'PENDING';
   const needsAttention = stage === 'outdated' || stage === 'refund-needed';

   return (
      <OrderCard
         rail={
            needsAttention
               ? 'attention'
               : isPending && original.requiredDocumentType === 'INVOICE'
                 ? 'invoice'
                 : undefined
         }
         muted={stage === 'cancelled'}
      >
         <OrderCardMain>
            <OrderCardHeader>
               <OrderCardTitle>
                  {isSelectable ? (
                     <Checkbox
                        className="cursor-pointer"
                        checked={order.isSelected}
                        onCheckedChange={(checked) =>
                           setSelected([id], checked === true)
                        }
                        aria-label="Select order"
                     />
                  ) : null}
                  <OrderCardLink
                     externalId={original.externalId}
                     href={orderUrl(original.channel.type, original.externalId)}
                  />
                  <span className="truncate text-xs font-normal text-muted-foreground">
                     {original.channel.name}
                  </span>
               </OrderCardTitle>
               <OrderCardAction>
                  <OrderActions orderId={id} />
               </OrderCardAction>
            </OrderCardHeader>
            <OrderDetails order={original} />
         </OrderCardMain>

         <OrderCardAside>
            <OrderCardStatus
               stage={stage}
               documentType={original.requiredDocumentType}
            />
            <div className="flex flex-col gap-1.5">
               <OrderCardDocumentType type={original.requiredDocumentType} />
               <OrderCardPayment type={original.paymentType} />
               {original.fulfillment ? (
                  <OrderCardShipping status={original.fulfillment.status} />
               ) : null}
            </div>
            <OrderCardTotals
               {...getOrderTotals(original)}
               refunded={original.refunds.reduce((sum, r) => sum + r.amount, 0)}
            />
            <DocumentNumbers order={original} />
            <div className="mt-auto flex flex-col gap-2">
               {isPending ? <RecordOrder order={order} {...recordProps} /> : null}
               {isRecorded(original.status) ? (
                  <Button variant="outline" disabled className="w-full">
                     <SealCheckIcon /> Recorded
                  </Button>
               ) : null}
               {stage === 'refund-needed' ? (
                  <ConfirmRefund order={original} />
               ) : null}
            </div>
         </OrderCardAside>
      </OrderCard>
   );
}

/** Numbers WAPRO returned for the recorded document. */
function DocumentNumbers({ order }: { order: OrderModel['original'] }) {
   const numbers = [
      ['Fiscal', order.receipt?.fiscalNumber],
      ['Receipt', order.receipt?.number],
      ['Invoice', order.invoice?.number],
   ].filter((entry): entry is [string, string] => Boolean(entry[1]));

   return numbers.length ? (
      <div className="flex flex-col items-start gap-1">
         {numbers.map(([label, value]) => (
            <CopyValue key={label} label={label} value={value} />
         ))}
      </div>
   ) : null;
}

function RecordOrder({
   order,
   onRecord,
   onFiscalNumberSet,
   recordShortcut,
}: RecordProps & { order: OrderModel }) {
   const isInvoice = order.original.requiredDocumentType === 'INVOICE';

   return (
      <>
         {isInvoice ? (
            <SetInvoiceNumber orderId={order.id} />
         ) : (
            <SetFiscalNumber
               orderId={order.id}
               onFiscalNumberSet={onFiscalNumberSet}
            />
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

function ConfirmRefund({ order }: { order: OrderModel['original'] }) {
   const [isOpen, setIsOpen] = useState(false);

   return (
      <>
         <Button className="w-full" onClick={() => setIsOpen(true)}>
            <HandCoinsIcon /> Confirm refund
         </Button>
         {isOpen ? (
            <RefundOrderDialog
               order={order}
               onClosed={() => setIsOpen(false)}
            />
         ) : null}
      </>
   );
}
