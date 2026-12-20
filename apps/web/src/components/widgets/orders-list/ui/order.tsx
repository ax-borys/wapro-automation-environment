'use client';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { CopyValue } from '@/components/ui/copy-value';
import {
   OrderCard,
   OrderCardActionButton,
   OrderCardAside,
   OrderCardDelivery,
   OrderCardDocumentType,
   OrderCardHeader,
   OrderCardItem,
   OrderCardItems,
   OrderCardLink,
   OrderCardMain,
   OrderCardNotes,
   OrderCardPayment,
   OrderCardRecipient,
   OrderCardStatus,
   OrderCardTitle,
   OrderCardAction,
   OrderCardTotals,
} from '@/components/ui/order-card';
import { Separator } from '@/components/ui/separator';
import {
   InvoiceIcon,
   LinkIcon,
   ProhibitIcon,
   ReceiptIcon,
   SealCheckIcon,
   SpinnerIcon,
} from '@phosphor-icons/react';
import {
   formatFullname,
   getOrderStage,
   getOrderTotals,
   resolvePositionOffer,
   useOrder,
} from '@/entities/order';
import type { OrderModel } from '@/entities/order';
import { getOfferVat, useOffersStore } from '@/entities/offer';
import { OrderActions } from '@/components/features/order-actions';
import { EditOffer } from '@/components/features/edit-offer';
import { SetInvoiceNumber } from '@/components/features/set-invoice-number';
import { SetFiscalNumber } from '@/components/features/set-fiscal-number';

const allegroOrderUrl = (externalId: string) =>
   'https://salescenter.allegro.com/orders?query=' + externalId;

const allegroOfferUrl = (externalId: string) =>
   `https://salescenter.allegro.com/my-assortment?limit=20&phrase=${externalId}&sellingMode.format=BUY_NOW&context.marketplace=allegro-pl`;

export function Order({
   id,
   onChangeFiscalNumber,
   onRecord,
   recordShortcut,
}: {
   id: OrderModel['id'];
   onChangeFiscalNumber?: (value: number | null) => void;
   onRecord: () => void;
   recordShortcut?: React.ComponentProps<
      typeof OrderCardActionButton
   >['shortcut'];
}) {
   const { order, selectToggle, status } = useOrder(id);
   const { offers } = useOffersStore();

   const stage = getOrderStage(order, offers);
   const totals = getOrderTotals(order, offers);
   const invoice = order.requiredDocumentType === 'INVOICE';
   const isDone = stage === 'recorded' || stage === 'cancelled';
   const { original } = order;

   // Numbers WAPRO returned for the recorded document.
   const documentNumbers = [
      ['Fiscal', order.receipt.original?.fiscalNumber],
      ['Receipt', order.receipt.original?.number],
      ['Invoice', order.invoice.original?.number],
   ].filter((entry): entry is [string, string] => !!entry[1]);

   return (
      <OrderCard
         rail={invoice && !isDone ? 'invoice' : undefined}
         muted={stage === 'cancelled'}
      >
         <OrderCardMain>
            <OrderCardHeader>
               <OrderCardTitle>
                  <Checkbox
                     className="cursor-pointer"
                     checked={order.isSelected}
                     onCheckedChange={() => selectToggle()}
                     aria-label="Select order"
                  />
                  <OrderCardLink
                     externalId={original.externalId}
                     href={allegroOrderUrl(original.externalId)}
                  />
               </OrderCardTitle>
               <OrderCardAction>
                  <OrderActions orderId={order.id} />
               </OrderCardAction>
            </OrderCardHeader>

            <OrderCardNotes
               buyerNote={original.buyerNote}
               sellerNote={original.sellerNote}
            />

            <OrderCardItems totalGross={original.totalToPay}>
               {order.positions.map((position, i) => {
                  const offer = resolvePositionOffer(position, offers);
                  const isDelivery = offer.externalId === 'delivery';

                  return (
                     <OrderCardItem
                        key={offer.externalId + i}
                        kind={isDelivery ? 'delivery' : 'product'}
                        imgSrc={position.imgSrc}
                        title={position.title}
                        href={
                           offer.src === 'allegro' && !isDelivery
                              ? allegroOfferUrl(offer.externalId)
                              : undefined
                        }
                        linkedProducts={Object.values(offer.items).map(
                           (item) => ({
                              name: item.name,
                              quantity: item.quantity,
                           }),
                        )}
                        linkAction={
                           <EditOffer
                              offer={offer}
                              trigger={
                                 <Button size="xs" variant="destructive">
                                    <LinkIcon /> Link offer
                                 </Button>
                              }
                           />
                        }
                        vat={getOfferVat(offer)}
                        quantity={position.quantity}
                        unitGross={position.price}
                        highlightQuantity={!isDone}
                     />
                  );
               })}
            </OrderCardItems>

            <Separator className="mt-auto" />

            <div className="grid gap-4 sm:grid-cols-2">
               <OrderCardRecipient
                  name={formatFullname(
                     original.recipient.firstName,
                     original.recipient.lastName,
                     original.recipient.companyName,
                  )}
                  preparedAt={original.preparedAt}
               />
               <OrderCardDelivery
                  title={original.delivery.pointName || 'Delivery'}
                  address={original.delivery.address}
                  packages={original.packages}
               />
            </div>
         </OrderCardMain>

         <OrderCardAside>
            <OrderCardStatus
               stage={stage}
               documentType={order.requiredDocumentType}
            />

            <div className="flex flex-col gap-1.5">
               <OrderCardDocumentType type={order.requiredDocumentType} />
               <OrderCardPayment method={original.paymentMethod} />
            </div>

            <OrderCardTotals
               net={totals.net}
               vat={totals.vat}
               gross={totals.gross}
            />

            {documentNumbers.length ? (
               <div className="flex flex-col items-start gap-1">
                  {documentNumbers.map(([label, value]) => (
                     <CopyValue key={label} label={label} value={value} />
                  ))}
               </div>
            ) : null}

            <div className="mt-auto flex flex-col gap-2">
               {stage === 'cancelled' ? (
                  <Button variant="ghost" disabled className="w-full">
                     <ProhibitIcon /> Cancelled
                  </Button>
               ) : (
                  <>
                     {status !== 'RECORDED' ? (
                        invoice ? (
                           <SetInvoiceNumber orderId={order.id} />
                        ) : (
                           <SetFiscalNumber
                              orderId={order.id}
                              onFiscalNumberSet={onChangeFiscalNumber}
                           />
                        )
                     ) : null}
                     <OrderCardActionButton
                        status={status}
                        className="w-full"
                        disabled={stage !== 'ready'}
                        idle={{
                           icon: invoice ? <InvoiceIcon /> : <ReceiptIcon />,
                           label: invoice ? 'Approve invoice' : 'Record receipt',
                        }}
                        pending={{
                           icon: <SpinnerIcon />,
                           label: 'Recording',
                           spin: true,
                        }}
                        done={{ icon: <SealCheckIcon />, label: 'Recorded' }}
                        shortcut={recordShortcut}
                        onClick={onRecord}
                     />
                  </>
               )}
            </div>
         </OrderCardAside>
      </OrderCard>
   );
}
