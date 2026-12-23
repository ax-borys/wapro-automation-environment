'use client';

import type { FullOrder } from '@wae/contract';
import { CHANNEL_FULFILLMENT_STATUSES } from '@wae/contract';
import {
   canChangeShipping,
   canMoveOrder,
   canRefund,
   deliveryProblem,
   formatWindow,
   isTracked,
} from '@wae/kernel';
import {
   ArrowCounterClockwiseIcon,
   ArrowsClockwiseIcon,
   CashRegisterIcon,
   HandCoinsIcon,
   HandshakeIcon,
   InvoiceIcon,
   KeyReturnIcon,
   ProhibitIcon,
   ReceiptIcon,
   TruckIcon,
} from '@phosphor-icons/react';
import { EllipsisVerticalIcon } from 'lucide-react';
import { useState } from 'react';
import { RefundOrderDialog } from '@/components/features/refund-order';
import { ReturnItemsDialog } from '@/components/features/return-items';
import { SetTrackingWindow } from '@/components/features/set-tracking-window';
import { UpdateFiscalNumber } from '@/components/features/update-fiscal-number';
import { Button } from '@/components/ui/button';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuRadioGroup,
   DropdownMenuRadioItem,
   DropdownMenuSeparator,
   DropdownMenuSub,
   DropdownMenuSubContent,
   DropdownMenuSubTrigger,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { shippingLabel } from '@/components/ui/order-card';
import {
   returnPositions,
   useOrderChanges,
   useOrdersStore,
} from '@/entities/order';

type OpenDialog = 'refund' | 'returns' | 'fiscal-number' | 'tracking-window';

/** Everything staff can do with an order now; the rest isn't shown. */
export function OrderActions({ orderId }: { orderId: FullOrder['id'] }) {
   const order = useOrdersStore((s) => s.orders[orderId].original);
   const isRecording = useOrdersStore((s) => s.orders[orderId].isRecording);
   const [dialog, setDialog] = useState<OpenDialog | null>(null);
   const closeDialog = () => setDialog(null);

   return (
      <>
         <DropdownMenu>
            <DropdownMenuTrigger asChild>
               <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Order actions"
                  disabled={isRecording}
               >
                  <EllipsisVerticalIcon />
               </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
               <DocumentItems order={order} onOpen={setDialog} />
               <ShippingItems order={order} />
               <MoneyItems order={order} onOpen={setDialog} />
               <DropdownMenuSeparator />
               <TrackingItems order={order} onOpen={setDialog} />
               <StatusItems order={order} />
            </DropdownMenuContent>
         </DropdownMenu>
         {dialog === 'refund' ? (
            <RefundOrderDialog order={order} onClosed={closeDialog} />
         ) : null}
         {dialog === 'returns' ? (
            <ReturnItemsDialog order={order} onClosed={closeDialog} />
         ) : null}
         {dialog === 'tracking-window' ? (
            <SetTrackingWindow order={order} onClosed={closeDialog} />
         ) : null}
         {dialog === 'fiscal-number' && order.receipt ? (
            <UpdateFiscalNumber
               receiptId={order.receipt.id}
               onClosed={closeDialog}
            />
         ) : null}
      </>
   );
}

type ItemsProps = { order: FullOrder; onOpen: (dialog: OpenDialog) => void };

function DocumentItems({ order, onOpen }: ItemsProps) {
   const { setDocumentType } = useOrderChanges();
   const isMadeInWapro = useOrdersStore(
      (s) => s.orders[order.id].draft.receiptNumber !== null,
   );
   const setDraft = useOrdersStore((s) => s.setDraft);

   if (order.receipt) {
      return (
         <DropdownMenuItem onSelect={() => onOpen('fiscal-number')}>
            <CashRegisterIcon /> Change fiscal number…
         </DropdownMenuItem>
      );
   }

   if (order.status !== 'PENDING') {
      return null;
   }

   const other =
      order.requiredDocumentType === 'INVOICE' ? 'RECEIPT' : 'INVOICE';

   return (
      <>
         {order.requiredDocumentType === 'RECEIPT' ? (
            <DropdownMenuItem
               onSelect={() =>
                  setDraft(order.id, {
                     receiptNumber: isMadeInWapro ? null : '',
                  })
               }
            >
               <ReceiptIcon />
               {isMadeInWapro
                  ? 'Create a new receipt'
                  : 'Use a receipt from WAPRO'}
            </DropdownMenuItem>
         ) : null}
         <DropdownMenuItem
            onSelect={() =>
               void setDocumentType({
                  orderId: order.id,
                  requiredDocumentType: other,
               })
            }
         >
            {other === 'RECEIPT' ? <ReceiptIcon /> : <InvoiceIcon />}
            Issue {other === 'RECEIPT' ? 'a receipt' : 'an invoice'} instead
         </DropdownMenuItem>
      </>
   );
}

function ShippingItems({ order }: { order: FullOrder }) {
   const { setShippingStatus, setDelivered } = useOrderChanges();
   const isDelivered = Boolean(order.fulfillment?.deliveredAt);

   return (
      <>
         {canChangeShipping(order) ? (
            <DropdownMenuSub>
               <DropdownMenuSubTrigger>
                  <TruckIcon /> Shipping status
               </DropdownMenuSubTrigger>
               <DropdownMenuSubContent>
                  <DropdownMenuRadioGroup value={order.fulfillment?.status}>
                     {CHANNEL_FULFILLMENT_STATUSES.map((status) => (
                        <DropdownMenuRadioItem
                           key={status}
                           value={status}
                           onSelect={() =>
                              void setShippingStatus({
                                 orderId: order.id,
                                 status,
                              })
                           }
                        >
                           {shippingLabel(status)}
                        </DropdownMenuRadioItem>
                     ))}
                  </DropdownMenuRadioGroup>
               </DropdownMenuSubContent>
            </DropdownMenuSub>
         ) : null}
         {isDelivered || deliveryProblem(order) === null ? (
            <DropdownMenuItem
               onSelect={() =>
                  void setDelivered({
                     orderId: order.id,
                     delivered: !isDelivered,
                  })
               }
            >
               <HandshakeIcon />
               {isDelivered ? 'Not delivered by hand' : 'Delivered by hand'}
            </DropdownMenuItem>
         ) : null}
      </>
   );
}

function MoneyItems({ order, onOpen }: ItemsProps) {
   return (
      <>
         {canRefund(order) ? (
            <DropdownMenuItem onSelect={() => onOpen('refund')}>
               <HandCoinsIcon /> Refund…
            </DropdownMenuItem>
         ) : null}
         {returnPositions(order).length ? (
            <DropdownMenuItem onSelect={() => onOpen('returns')}>
               <KeyReturnIcon /> Returned items…
            </DropdownMenuItem>
         ) : null}
      </>
   );
}

/** null = the channel's window. */
const TRACKING_CHOICES = [
   { value: 'null', window: null, label: 'As usual' },
   { value: '-1', window: '-1', label: 'Always' },
   { value: '0', window: '0', label: 'Never' },
] as const;

function TrackingItems({ order, onOpen }: ItemsProps) {
   const { setTrackingWindow } = useOrderChanges();
   const window = order.trackedOrder?.window ?? null;
   const isOwnTime = window !== null && window > 0;

   return (
      <DropdownMenuSub>
         <DropdownMenuSubTrigger>
            <ArrowsClockwiseIcon />
            {isTracked(order.trackedOrder)
               ? 'Checked for changes'
               : 'Not checked for changes'}
         </DropdownMenuSubTrigger>
         <DropdownMenuSubContent>
            <DropdownMenuRadioGroup
               value={isOwnTime ? 'own' : String(window)}
            >
               {TRACKING_CHOICES.map((choice) => (
                  <DropdownMenuRadioItem
                     key={choice.value}
                     value={choice.value}
                     onSelect={() =>
                        void setTrackingWindow({
                           orderId: order.id,
                           window: choice.window,
                        })
                     }
                  >
                     {choice.label}
                  </DropdownMenuRadioItem>
               ))}
               <DropdownMenuRadioItem
                  value="own"
                  onSelect={() => onOpen('tracking-window')}
               >
                  {isOwnTime
                     ? `For ${formatWindow(window)} after shipping…`
                     : 'For a set time after shipping…'}
               </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
         </DropdownMenuSubContent>
      </DropdownMenuSub>
   );
}

function StatusItems({ order }: { order: FullOrder }) {
   const { cancel, restore } = useOrderChanges();

   return (
      <>
         {canMoveOrder(order, 'cancel') ? (
            <DropdownMenuItem
               variant="destructive"
               onSelect={() => void cancel([order.id])}
            >
               <ProhibitIcon /> Cancel order
            </DropdownMenuItem>
         ) : null}
         {canMoveOrder(order, 'restore') ? (
            <DropdownMenuItem onSelect={() => void restore([order.id])}>
               <ArrowCounterClockwiseIcon /> Restore order
            </DropdownMenuItem>
         ) : null}
      </>
   );
}
