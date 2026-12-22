import { LinkIcon } from '@phosphor-icons/react';
import { refundableQuantity, refundNeededQuantity } from '@wae/kernel';
import { EditOffer } from '@/components/features/edit-offer';
import { MapDeliveryMethod } from '@/components/features/map-delivery-method';
import { RestoreItems } from '@/components/features/restore-items';
import { Button } from '@/components/ui/button';
import { OrderCardItem, OrderCardItems } from '@/components/ui/order-card';
import type { OrderCardItemNote } from '@/components/ui/order-card';
import type { OrderModel, PositionModel } from '@/entities/order';
import {
   isMissingProduct,
   offerUrl,
   productsOfPosition,
   restorableQuantity,
   vatOfPosition,
} from '@/entities/order';

type Order = OrderModel['original'];

/** What happened to the position's items, e.g. "1 returned". */
function notesOf(position: PositionModel): Array<OrderCardItemNote> {
   const returned = position.returns.reduce((sum, r) => sum + r.quantity, 0);
   const notes: Array<[number, string, OrderCardItemNote['tone']]> = [
      // A refund of shipped items takes over from here.
      [refundNeededQuantity(position), 'removed by the channel', 'danger'],
      // The card's quantity is what's left, so say how many there were.
      [position.removedQuantity, `of ${position.quantity} removed`, 'warning'],
      [position.restoredQuantity, 'restored', 'muted'],
      [position.refundedQuantity, 'refunded', 'muted'],
      [returned, 'returned', 'muted'],
   ];

   return notes.flatMap(([count, what, tone]) =>
      count > 0 ? [{ text: `${count} ${what}`, tone }] : [],
   );
}

const linkButton = (
   <Button size="xs" variant="destructive">
      <LinkIcon /> Link
   </Button>
);

/** What staff can do with the position: link it, or keep removed items. */
function PositionAction({
   order,
   position,
}: {
   order: Order;
   position: PositionModel;
}) {
   const { offer, deliveryMethod } = position;
   const restorable = restorableQuantity(order, position);

   if (order.status === 'PENDING' && isMissingProduct(position)) {
      if (offer) {
         return (
            <EditOffer offer={offer} linkedProducts={[]} trigger={linkButton} />
         );
      }

      return deliveryMethod ? (
         <MapDeliveryMethod method={deliveryMethod} trigger={linkButton} />
      ) : null;
   }

   return restorable > 0 ? (
      <RestoreItems orderId={order.id} position={position} max={restorable} />
   ) : null;
}

export function OrderItems({ order }: { order: Order }) {
   const isPending = order.status === 'PENDING';

   return (
      <OrderCardItems totalGross={order.total}>
         {order.positions.map((position) => {
            const left = refundableQuantity(position);
            const isRemoved = left === 0;

            return (
               <OrderCardItem
                  key={position.id}
                  kind={position.kind}
                  imgSrc={position.imgSrc}
                  title={position.title}
                  href={
                     position.offer
                        ? offerUrl(order.channel.type, position.offer.externalId)
                        : undefined
                  }
                  linkedProducts={productsOfPosition(position).map(
                     ({ product, quantity }) => ({
                        id: product.id,
                        name: product.name,
                        quantity,
                     }),
                  )}
                  isLinkMissing={isPending && isMissingProduct(position)}
                  notes={notesOf(position)}
                  action={<PositionAction order={order} position={position} />}
                  vat={vatOfPosition(position)}
                  quantity={isRemoved ? position.quantity : left}
                  unitGross={position.unitPrice}
                  highlightQuantity={isPending && !isRemoved}
                  isRemoved={isRemoved}
               />
            );
         })}
      </OrderCardItems>
   );
}
