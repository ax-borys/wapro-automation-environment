import { PackageIcon } from '@phosphor-icons/react';
import { isValidShipment } from '@wae/kernel';
import type React from 'react';
import type { OrderModel, ShipmentModel, TrackingNumber } from '@/entities/order';
import { cn } from '@/lib/utils';
import { Badge } from '../badge';
import { CopyValue } from '../copy-value';
import {
   Item,
   ItemActions,
   ItemContent,
   ItemGroup,
   ItemMedia,
} from '../item';

/** What staff can do with a number, e.g. mark it invalid. */
type RenderAction = (
   number: TrackingNumber,
   shipment: ShipmentModel,
) => React.ReactNode;

/** The order's parcels. One without a valid number doesn't count as shipped. */
export function OrderCardParcels({
   order,
   renderAction,
}: {
   order: OrderModel['original'];
   renderAction?: RenderAction;
}) {
   if (!order.shipments.length) {
      return null;
   }

   return (
      <ItemGroup className="gap-2">
         {order.shipments.map((shipment) => (
            <Parcel
               key={shipment.id}
               shipment={shipment}
               renderAction={renderAction}
            />
         ))}
      </ItemGroup>
   );
}

function Parcel({
   shipment,
   renderAction,
}: {
   shipment: ShipmentModel;
   renderAction?: RenderAction;
}) {
   const isValid = isValidShipment(shipment);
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
                  action={renderAction?.(number, shipment)}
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
            <ItemActions className="h-6">
               <Badge variant="destructive">Not shipped</Badge>
            </ItemActions>
         )}
      </Item>
   );
}

function TrackingNumberRow({
   number,
   action,
}: {
   number: TrackingNumber;
   action: React.ReactNode;
}) {
   const isMarked = number.markedAt !== null;

   return (
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 min-h-6">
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
         {action}
      </div>
   );
}
