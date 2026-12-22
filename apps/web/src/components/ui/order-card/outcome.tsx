import { ProhibitIcon, SealCheckIcon } from '@phosphor-icons/react';
import { isRecorded } from '@wae/kernel';
import type { OrderModel } from '@/entities/order';
import { Button } from '../button';

/** Takes the record button's place once there's nothing left to record. */
export function OrderCardOutcome({ order }: { order: OrderModel['original'] }) {
   if (isRecorded(order.status)) {
      return (
         <Button
            variant="outline"
            className="w-full text-green-700 dark:text-green-300 hover:text-green-700 dark:hover:text-green-300"
         >
            <SealCheckIcon /> Recorded
         </Button>
      );
   }

   return order.status === 'CANCELLED' ? (
      <Button variant="outline" className="w-full ">
         <ProhibitIcon /> Cancelled
      </Button>
   ) : null;
}
