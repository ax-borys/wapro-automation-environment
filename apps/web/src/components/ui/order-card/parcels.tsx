import { PackageIcon } from '@phosphor-icons/react';
import { isValidShipment, itemsOf } from '@wae/kernel';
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

type RenderItemsAction = (shipment: ShipmentModel) => React.ReactNode;

/** The order's parcels. One without a valid number doesn't count as shipped. */
export function OrderCardParcels({
   order,
   renderAction,
   renderItemsAction,
}: {
   order: OrderModel['original'];
   renderAction?: RenderAction;
   /** What staff can do with the items of a parcel. */
   renderItemsAction?: RenderItemsAction;
}) {
   if (!order.shipments.length) {
      return null;
   }

   return (
      <ItemGroup className="gap-2">
         {order.shipments.map((shipment) => (
            <Parcel
               key={shipment.id}
               order={order}
               shipment={shipment}
               renderAction={renderAction}
               renderItemsAction={renderItemsAction}
            />
         ))}
      </ItemGroup>
   );
}

function Parcel({
   order,
   shipment,
   renderAction,
   renderItemsAction,
}: {
   order: OrderModel['original'];
   shipment: ShipmentModel;
   renderAction?: RenderAction;
   renderItemsAction?: RenderItemsAction;
}) {
   const isValid = isValidShipment(shipment);
   const items = itemsOf(order, shipment);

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
            <div className="flex items-start gap-2">
               <ul className="flex min-w-0 flex-1 flex-col gap-0.5 text-xs text-muted-foreground">
                  {items.length ? (
                     items.map(({ position: { id, title }, quantity }) => (
                        <li key={id} className="flex gap-1.5">
                           {/* Unknown once the parcel isn't valid. */}
                           {quantity === null ? null : (
                              <span className="shrink-0 tabular-nums">
                                 {quantity} ×
                              </span>
                           )}
                           <span className="truncate" title={title}>
                              {title}
                           </span>
                        </li>
                     ))
                  ) : (
                     <li>No items</li>
                  )}
               </ul>
               {renderItemsAction?.(shipment)}
            </div>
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
