'use client';
import { Checkbox } from '@/components/ui/checkbox';
import {
   BadgeFiskalNumber,
   BadgePaid,
   BadgePickup,
   OrderCard,
   OrderCardActionButton,
   OrderCardBody,
   OrderCardDeliveryCard,
   OrderCardFooter,
   OrderCardFooterActions,
   OrderCardHeader,
   OrderCardPackage,
   OrderCardRecipient,
   OrderCardTable,
   OrderCardTableBody,
   OrderCardTableFooter,
   OrderCardTableHeader,
   OrderCardTablePosition,
} from '@/components/ui/order-card';
import currency from 'currency.js';
import { Button } from '@/components/ui/button';
import {
   FloppyDiskIcon,
   InvoiceIcon,
   ProhibitIcon,
   ReceiptIcon,
   SealCheckIcon,
   SpinnerIcon,
   WarningIcon,
} from '@phosphor-icons/react';
import {
   useOrder,
   useFulfillOrders,
   useFiscalNumber,
   useInvoiceNumber,
   useReceiptNumber,
} from '@/entities/order';
import type { OrderModel } from '@/entities/order';
import { Badge } from '@/components/ui/badge';
import { useOffersStore } from '@/entities/offer';
import Link from 'next/link';
import { InvoiceNumberBadge, ReceiptNumberBadge } from '@/components/ui/badges';
import { OrderActions } from '@/components/features/order-actions';
import { EditOffer } from '@/components/features/edit-offer';
import { SetInvoiceNumber } from '@/components/features/set-invoice-number';
import { SetFiscalNumber } from '@/components/features/set-fiscal-number';

export function Order({
   id,
   onChangeFiscalNumber,
}: {
   id: OrderModel['id'];
   onChangeFiscalNumber?: (value: number | null) => void;
}) {
   const { order, selectToggle, status } = useOrder(id);
   const isCancelled = order.original.status === 'CANCELLED';

   const receiptNumber = useReceiptNumber(order.id);
   const fiscalNumber = useFiscalNumber(order.id);
   const invoiceNumber = useInvoiceNumber(order.id);

   const { offers } = useOffersStore();

   const fulfillOrder = useFulfillOrders([order.id]);

   const fulfillOrdersHandler = async () => {
      await fulfillOrder();
   };

   return (
      <OrderCard className="flex h-fit">
         <OrderCardHeader>
            <Checkbox
               className="cursor-pointer"
               checked={order.isSelected}
               onCheckedChange={() => selectToggle()}
            />
            <span className="font-medium underline">
               <Link
                  href={
                     'https://salescenter.allegro.com/orders?query=' +
                     order.original.externalId
                  }
                  target="_blank"
               >
                  Order #{order.original.externalId}
               </Link>
            </span>
            {order.requiredDocumentType === 'INVOICE' ? (
               <Badge>Invoice</Badge>
            ) : null}
            <div className="ml-auto flex gap-2 h-9">
               {receiptNumber ? (
                  <ReceiptNumberBadge value={receiptNumber} />
               ) : null}
               {fiscalNumber ? (
                  <BadgeFiskalNumber value={fiscalNumber} />
               ) : null}
               {invoiceNumber ? (
                  <InvoiceNumberBadge value={invoiceNumber} />
               ) : null}
               {order.original.paymentMethod === 'PREPAID' ? (
                  <BadgePaid />
               ) : (
                  <BadgePickup />
               )}
               <OrderActions orderId={order.id} />
            </div>
         </OrderCardHeader>
         <OrderCardBody>
            <OrderCardTable>
               <OrderCardTableHeader />
               <OrderCardTableBody>
                  {order.positions.map((position, i) => {
                     const offer = offers[position.offerId] ?? position.offer;

                     return (
                        <OrderCardTablePosition
                           key={offer.externalId + i}
                           position={position}
                           offer={offer}
                           editOfferComp={
                              <EditOffer
                                 trigger={
                                    <Button
                                       variant={'destructive'}
                                       className="cursor-pointer"
                                    >
                                       <WarningIcon className="w-fit" />
                                    </Button>
                                 }
                                 offer={offer}
                              />
                           }
                        />
                     );
                  })}
               </OrderCardTableBody>
               <OrderCardTableFooter
                  totalNet={
                     currency(order.original.totalToPay, {
                        fromCents: true,
                     }).divide(1.23).value
                  }
                  totalGross={
                     currency(order.original.totalToPay, { fromCents: true })
                        .value
                  }
               />
            </OrderCardTable>
         </OrderCardBody>
         <OrderCardFooter>
            <OrderCardRecipient
               recipientFullName={
                  order.original.recipient.firstName &&
                  order.original.recipient.lastName
                     ? order.original.recipient.firstName +
                       ' ' +
                       order.original.recipient.lastName
                     : order.original.recipient.companyName + ''
               }
               orderProcessedAt={
                  order.original.preparedAt
                     ? new Date(order.original.preparedAt).toLocaleString()
                     : '—'
               }
            />
            <div className="flex w-125 justify-between">
               <OrderCardDeliveryCard
                  className="w-75"
                  title={order.original.delivery.pointName || 'Delivery'}
                  address={order.original.delivery.address}
               />
               <OrderCardPackage numberOfPackages={order.original.packages} />
            </div>
            <OrderCardFooterActions>
               {isCancelled ? (
                  <Button variant={'destructive'}>
                     <ProhibitIcon /> Cancelled
                  </Button>
               ) : order.requiredDocumentType === 'INVOICE' ? (
                  <>
                     {status !== 'RECORDED' ? (
                        <SetInvoiceNumber orderId={order.id} />
                     ) : null}
                     <OrderCardActionButton
                        status={status}
                        variant={invoiceNumber ? 'default' : 'outline'}
                        disabled={!invoiceNumber}
                        idle={{
                           icon: <InvoiceIcon />,
                           label: 'Approve invoice',
                        }}
                        pending={{
                           icon: <SpinnerIcon />,
                           label: 'Recording',
                        }}
                        done={{ icon: <SealCheckIcon />, label: 'Recorded' }}
                        onClick={fulfillOrdersHandler}
                     />
                  </>
               ) : (
                  <>
                     {status !== 'RECORDED' ? (
                        <SetFiscalNumber
                           orderId={order.id}
                           onFiscalNumberSet={onChangeFiscalNumber}
                        />
                     ) : null}
                     <OrderCardActionButton
                        status={status}
                        variant={fiscalNumber ? 'default' : 'outline'}
                        disabled={!fiscalNumber}
                        idle={{
                           icon: <ReceiptIcon />,
                           label: 'Record receipt',
                        }}
                        pending={{
                           icon: <SpinnerIcon />,
                           label: 'Recording',
                        }}
                        done={{ icon: <FloppyDiskIcon />, label: 'Recorded' }}
                        onClick={fulfillOrdersHandler}
                     />
                  </>
               )}
            </OrderCardFooterActions>
         </OrderCardFooter>
      </OrderCard>
   );
}
