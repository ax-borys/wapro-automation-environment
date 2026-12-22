import { CheckIcon, PackageIcon, XIcon } from '@phosphor-icons/react';
import { isValidShipment } from '@wae/kernel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CopyValue } from '@/components/ui/copy-value';
import {
   Item,
   ItemActions,
   ItemContent,
   ItemGroup,
   ItemMedia,
} from '@/components/ui/item';
import type { OrderModel, ShipmentModel } from '@/entities/order';
import { canMarkTrackingNumbers, useOrderChanges } from '@/entities/order';
import { cn } from '@/lib/utils';

type Order = OrderModel['original'];
type TrackingNumber = ShipmentModel['trackingNumbers'][number];

/** The order's parcels. One without a valid number doesn't count as shipped. */
export function OrderParcels({ order }: { order: Order }) {
   if (!order.shipments.length) {
      return null;
   }

   return (
      <ItemGroup className="gap-2">
         {order.shipments.map((shipment) => (
            <Parcel key={shipment.id} order={order} shipment={shipment} />
         ))}
      </ItemGroup>
   );
}

function Parcel({
   order,
   shipment,
}: {
   order: Order;
   shipment: ShipmentModel;
}) {
   const isValid = isValidShipment(shipment);
   const canMark = canMarkTrackingNumbers(order, shipment);
   const contents = shipment.positions.map((p) => p.title).join(', ');

   return (
      <Item variant="outline" size="xs" className="flex-nowrap items-start">
         <ItemMedia variant="icon">
            <PackageIcon />
         </ItemMedia>
         <ItemContent className="min-w-0 gap-1">
            {shipment.trackingNumbers.map((number) => (
               <TrackingNumberRow
                  key={number.id}
                  number={number}
                  canMark={canMark}
               />
            ))}
            {contents ? (
               <span
                  className="truncate text-xs text-muted-foreground"
                  title={contents}
               >
                  {contents}
               </span>
            ) : null}
         </ItemContent>
         {isValid ? null : (
            <ItemActions>
               <Badge variant="destructive">Not shipped</Badge>
            </ItemActions>
         )}
      </Item>
   );
}

function TrackingNumberRow({
   number,
   canMark,
}: {
   number: TrackingNumber;
   canMark: boolean;
}) {
   const { markTrackingNumbers } = useOrderChanges();
   const isMarked = number.markedAt !== null;

   return (
      <div className="flex min-w-0 flex-wrap items-center gap-x-2">
         <CopyValue
            label={number.carrier}
            value={number.number}
            className={cn(isMarked && 'line-through opacity-60')}
         />
         {isMarked ? (
            <span className="text-xs text-muted-foreground">
               {number.markedBy === 'CHANNEL'
                  ? 'removed by the channel'
                  : 'marked invalid'}
            </span>
         ) : null}
         {canMark ? (
            <Button
               size="xs"
               variant="ghost"
               className="ml-auto text-muted-foreground"
               onClick={() =>
                  void markTrackingNumbers({
                     ids: [number.id],
                     marked: !isMarked,
                  })
               }
            >
               {isMarked ? <CheckIcon /> : <XIcon />}
               {isMarked ? 'Mark valid' : 'Mark invalid'}
            </Button>
         ) : null}
      </div>
   );
}
