import { ImageIcon } from '@phosphor-icons/react';
import type { OfferStock } from '@wae/contract';
import { isLowStock } from '@wae/kernel';
import Image from 'next/image';
import Link from 'next/link';
import { plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Badge } from './badge';
import { tones } from './tones';

export const OfferPicture = ({
   imgSrc,
   className,
}: {
   imgSrc: string | null;
   className?: string;
}) => (
   <span
      className={cn(
         'flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white text-neutral-500',
         className,
      )}
   >
      {imgSrc ? (
         <Image
            src={imgSrc}
            alt=""
            width={48}
            height={48}
            className="size-full object-contain"
         />
      ) : (
         <ImageIcon aria-hidden className="size-1/2" />
      )}
   </span>
);

/** Says nothing while there's enough, or when no product is linked. */
export function StockNote({
   offer,
   className,
}: {
   offer: OfferStock;
   className?: string;
}) {
   if (!isLowStock(offer)) {
      return null;
   }

   const soldOut = offer.stock === 0;

   return (
      <Badge
         className={cn(
            'rounded-md px-1.5',
            soldOut ? tones.danger : tones.warning,
            className,
         )}
      >
         {soldOut
            ? 'Out of stock'
            : `${plural(Math.max(1, offer.daysLeft ?? 0), 'day')} left`}
      </Badge>
   );
}

/** An offer in a list: its place, and at the end the number the list is about. */
export const OfferRow = ({
   offer,
   place,
   href,
   children,
}: {
   offer: OfferStock;
   place: number;
   href: string;
   children: React.ReactNode;
}) => (
   <Link
      href={href}
      className="flex min-w-0 flex-1 items-center gap-2.5 py-1 px-4 text-sm outline-none hover:bg-muted/60 focus-visible:bg-muted"
   >
      <span className="w-4 text-center text-xs text-muted-foreground tabular-nums">
         {place}
      </span>
      <OfferPicture imgSrc={offer.imgSrc} />
      <span className="min-w-0 flex-1 truncate" title={offer.title}>
         {offer.title}
      </span>
      <StockNote offer={offer} />
      <span className="font-semibold whitespace-nowrap tabular-nums">
         {children}
      </span>
   </Link>
);
