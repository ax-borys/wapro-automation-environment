import { CrownSimpleIcon } from '@phosphor-icons/react';
import type { OfferSales } from '@wae/contract';
import Link from 'next/link';
import { Count } from '@/components/ui/count';
import { OfferPicture, StockNote } from '@/components/ui/offer-row';
import { Trend } from '@/components/ui/trend';
import { formatZloty } from '@/lib/format';
import type { Shown } from '@/lib/motion';
import { cn } from '@/lib/utils';

/** A light that passes over the row now and then. */
const sheen =
   "relative overflow-hidden after:pointer-events-none after:absolute after:inset-0 after:-translate-x-full after:bg-linear-105 after:from-transparent after:from-40% after:via-white/75 after:to-transparent after:to-60% after:content-[''] motion-safe:after:animate-sheen dark:after:via-white/20";

export const Winner = ({
   offer,
   shownUnits,
   shownRevenue,
   href,
}: {
   offer: OfferSales;
   /** Where its numbers start from. */
   shownUnits: Shown;
   shownRevenue: Shown;
   href: string;
}) => (
   <Link
      href={href}
      className={cn(
         'flex flex-col gap-2 rounded-xl border border-amber-300 bg-linear-to-r from-amber-100 to-yellow-50 px-3 py-2.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 dark:border-amber-700 dark:from-amber-950 dark:to-amber-900/40',
         sheen,
      )}
   >
      <span className="flex items-center gap-3">
         <span className="relative shrink-0">
            <OfferPicture imgSrc={offer.imgSrc} className="size-11 rounded-lg" />
            <CrownSimpleIcon
               aria-hidden
               weight="fill"
               className="absolute -top-2 -left-2 size-5 -rotate-12 text-amber-500 drop-shadow-sm dark:text-amber-400"
            />
         </span>
         <span
            className="line-clamp-2 min-w-0 flex-1 leading-tight font-semibold"
            title={offer.title}
         >
            {offer.title}
         </span>
         <Count
            value={offer.units}
            shown={shownUnits}
            className="text-2xl font-semibold tracking-tight"
         />
      </span>
      <span className="flex min-h-5 items-center gap-2 text-xs whitespace-nowrap text-amber-900 dark:text-amber-200">
         <Count
            value={offer.revenue}
            textOf={formatZloty}
            shown={shownRevenue}
         />
         <Trend now={offer.units} before={offer.unitsBefore} />
         <StockNote offer={offer} className="ml-auto" />
      </span>
   </Link>
);
