'use client';

import { HandCoinsIcon } from '@phosphor-icons/react';
import type { FullOrder } from '@wae/contract';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { RefundOrderDialog } from './refund-order-dialog';

/** For an order whose items the channel cancelled after recording. */
export function ConfirmRefund({ order }: { order: FullOrder }) {
   const [isOpen, setIsOpen] = useState(false);

   return (
      <>
         <Button className="w-full" onClick={() => setIsOpen(true)}>
            <HandCoinsIcon /> Confirm refund
         </Button>
         {isOpen ? (
            <RefundOrderDialog
               order={order}
               onClosed={() => setIsOpen(false)}
            />
         ) : null}
      </>
   );
}
