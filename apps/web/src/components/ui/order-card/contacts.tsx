import type { Address } from '@wae/contract';
import { format } from 'date-fns';
import type { OrderModel } from '@/entities/order';
import { formatFullname } from '@/entities/order';
import { Item, ItemContent, ItemDescription, ItemTitle } from '../item';

function Recipient({
   name,
   placedAt,
}: {
   name: string;
   placedAt: Date;
}) {
   return (
      <Item size="xs" className="flex-nowrap p-0">
         <ItemContent className="min-w-0">
            <ItemTitle>{name}</ItemTitle>
            <ItemDescription>
               Ordered {format(placedAt, 'd MMM, HH:mm')}
            </ItemDescription>
         </ItemContent>
      </Item>
   );
}

function Delivery({
   title,
   address,
   packages,
}: {
   title: string;
   address: Pick<
      Address,
      'street' | 'postalCode' | 'city' | 'countryCode'
   > | null;
   packages: number;
}) {
   return (
      <Item size="xs" className="flex-nowrap p-0">
         <ItemContent className="min-w-0">
            <ItemTitle>
               {title}
               <span className="font-normal text-muted-foreground">
                  · {packages} {packages === 1 ? 'package' : 'packages'}
               </span>
            </ItemTitle>
            <ItemDescription className="line-clamp-1">
               {address
                  ? `${address.street}, ${address.postalCode} ${address.city}, ${address.countryCode}`
                  : 'No address given'}
            </ItemDescription>
         </ItemContent>
      </Item>
   );
}

/** Who gets the order, and where it goes. */
export function OrderCardContacts({
   order,
}: {
   order: OrderModel['original'];
}) {
   const { fulfillment } = order;
   const pickupPoint = fulfillment?.pickupPoint;

   return (
      <div className="grid gap-4 sm:grid-cols-2">
         <Recipient
            name={formatFullname(fulfillment?.recipient ?? order.buyer)}
            placedAt={order.placedAt}
         />
         {fulfillment ? (
            <Delivery
               title={
                  pickupPoint?.name ??
                  pickupPoint?.externalId ??
                  fulfillment.deliveryMethod.name
               }
               address={pickupPoint?.address ?? fulfillment.recipient.address}
               packages={fulfillment.packages}
            />
         ) : null}
      </div>
   );
}
