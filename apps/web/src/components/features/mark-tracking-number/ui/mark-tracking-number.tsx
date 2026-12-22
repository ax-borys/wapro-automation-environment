'use client';

import { CheckIcon, XIcon } from '@phosphor-icons/react';
import { markingProblem } from '@wae/kernel';
import { Button } from '@/components/ui/button';
import type { OrderModel, ShipmentModel, TrackingNumber } from '@/entities/order';
import { useOrderChanges } from '@/entities/order';

/** Marks a number invalid, or valid again. Nothing when it can't be changed. */
export function MarkTrackingNumber({
   order,
   shipment,
   number,
}: {
   order: OrderModel['original'];
   shipment: ShipmentModel;
   number: TrackingNumber;
}) {
   const { markTrackingNumbers } = useOrderChanges();
   const isMarked = number.markedAt !== null;

   return markingProblem(order, shipment.positions) === null ? (
      <Button
         size="xs"
         variant="ghost"
         className="ml-auto text-muted-foreground"
         onClick={() =>
            void markTrackingNumbers({ ids: [number.id], marked: !isMarked })
         }
      >
         {isMarked ? <CheckIcon /> : <XIcon />}
         {isMarked ? 'Mark valid' : 'Mark invalid'}
      </Button>
   ) : null;
}
