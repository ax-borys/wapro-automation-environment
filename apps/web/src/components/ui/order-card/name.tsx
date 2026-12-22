import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import type { OrderModel } from '@/entities/order';
import { orderUrl } from '@/entities/order';
import { Button } from '../button';

/** "Order #8f2c1a40" linking to the order; the full id shows on hover. */
function OrderLink({
   externalId,
   href,
}: {
   externalId: string;
   /** None when the channel has no page for it. */
   href?: string;
}) {
   const label = (
      <>
         Order <span className="font-mono">#{externalId.slice(-8)}</span>
      </>
   );

   if (!href) {
      return (
         <span title={externalId} className="text-base">
            {label}
         </span>
      );
   }

   return (
      <Button
         asChild
         variant="link"
         className="h-auto px-0 text-base text-foreground"
      >
         <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            title={externalId}
         >
            {label}
            <ArrowSquareOutIcon className="text-muted-foreground" />
         </a>
      </Button>
   );
}

/** The order's number, and the channel it came from. */
export function OrderCardName({ order }: { order: OrderModel['original'] }) {
   const { externalId, channel } = order;

   return (
      <>
         <OrderLink
            externalId={externalId}
            href={orderUrl(channel.type, externalId)}
         />
         <span className="truncate text-xs font-normal text-muted-foreground">
            {channel.name}
         </span>
      </>
   );
}
