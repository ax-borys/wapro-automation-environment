'use client';
import {
   OrderCardDelivery,
   OrderCardItem,
   OrderCardItems,
   OrderCardNotes,
} from '@/components/ui/order-card';
import { Button } from '@/components/ui/button';
import { LinkIcon } from '@phosphor-icons/react';
import { resolvePositionOffer, useOrder } from '@/entities/order';
import type { OrderModel } from '@/entities/order';
import { getOfferVat, useOffersStore } from '@/entities/offer';
import { EditOffer } from '@/components/features/edit-offer';

const allegroOfferUrl = (externalId: string) =>
   `https://salescenter.allegro.com/my-assortment?limit=20&phrase=${externalId}&sellingMode.format=BUY_NOW&context.marketplace=allegro-pl`;

export function Order({ id }: { id: OrderModel['id'] }) {
   const { order } = useOrder(id);
   const { offers } = useOffersStore();

   return (
      <div className="flex flex-col gap-4 p-4">
         <OrderCardNotes
            buyerNote={order.original.buyerNote}
            sellerNote={order.original.sellerNote}
         />
         <OrderCardItems totalGross={order.original.totalToPay}>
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
                        (item) => ({ name: item.name, quantity: item.quantity }),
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
                     // Repository orders are already processed; nothing left to type.
                     highlightQuantity={false}
                  />
               );
            })}
         </OrderCardItems>
         <OrderCardDelivery
            title={order.original.delivery.pointName || 'Delivery'}
            address={order.original.delivery.address}
            packages={order.original.packages}
         />
      </div>
   );
}
