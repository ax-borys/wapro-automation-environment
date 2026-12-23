'use client';

// The best offers as one list. The first one is dressed as the winner, in a
// different way for every style of the fifth round.
import { CrownSimpleIcon, MedalIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import type { HomeData, Offer, Period } from './demo-home';
import { bestOffers } from './demo-home';
import { OfferPicture, StockNote } from './parts';
import { Cell, OfferTrend } from './sheet';
import { roughMoney } from './shared';
import css from './winners.module.css';

const OFFERS = '/integrations/allegro/offers';

export type WinnerLook =
   | 'crown'
   | 'medals'
   | 'race'
   | 'ring'
   | 'plain'
   | 'inverse'
   | 'solid'
   | 'float'
   | 'glow'
   | 'confetti';

/** What each look puts on the winner's row. */
const rows: Record<WinnerLook, string> = {
   crown: cn(
      css.sheen,
      'rounded-xl bg-linear-to-r from-amber-100 to-yellow-50 px-3 ring-1 ring-amber-300 dark:from-amber-950 dark:to-amber-900/40 dark:ring-amber-700',
   ),
   medals: '',
   race: 'px-2',
   ring: cn(css.ring, 'rounded-xl p-0.5'),
   plain: '',
   inverse: 'rounded-md bg-foreground px-3 text-background',
   solid:
      '-mx-4 bg-linear-to-br from-amber-300 to-yellow-400 px-4 text-amber-950',
   float: 'rounded-2xl bg-amber-50 px-3 dark:bg-amber-950/60',
   glow: cn(
      css.glow,
      'rounded-xl bg-amber-950 px-3 text-amber-50 ring-1 ring-amber-500/60',
   ),
   confetti: cn(css.party, 'rounded-xl px-3 ring-1 ring-border'),
};

/** Text on a coloured row, that has to stay readable there. */
const quietOn: Partial<Record<WinnerLook, string>> = {
   crown: 'text-amber-900 dark:text-amber-200',
   solid: 'text-amber-950',
   inverse: 'text-background/70',
   glow: 'text-amber-200',
   float: 'text-amber-900 dark:text-amber-200',
};

const GOLD = 'text-amber-500 dark:text-amber-400';

export function BestOffers({
   data,
   period,
   look,
   count = 6,
   className,
}: {
   data: HomeData;
   period: Period;
   look: WinnerLook;
   count?: number;
   className?: string;
}) {
   const [first, ...rest] = bestOffers(data, period)
      .filter(({ units }) => units)
      .slice(0, count);

   return (
      <Cell
         title="Best offers"
         href={OFFERS}
         aside="sold"
         className={className}
      >
         {/* A new period is a new race, so its winner arrives again. */}
         <ol key={period} className="mt-2 flex flex-1 flex-col text-sm">
            <Winner offer={first} look={look} />
            {rest.map((offer, i) => (
               <Runner
                  key={offer.title}
                  offer={offer}
                  place={i + 2}
                  look={look}
                  share={offer.units / first.units}
               />
            ))}
         </ol>
      </Cell>
   );
}

function Winner({ offer, look }: { offer: Offer; look: WinnerLook }) {
   return (
      <li className={cn('relative mb-1 flex', rows[look])}>
         {look === 'race' ? <Bar share={1} isFirst /> : null}
         <Link
            href={OFFERS}
            className={cn(
               'relative flex min-w-0 flex-1 flex-col gap-1.5 rounded-[10px] py-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
               look === 'ring' && 'bg-background px-3',
            )}
         >
            <span className="flex items-center gap-3">
               <span className="relative shrink-0">
                  <OfferPicture look={offer.look} />
                  <Badge look={look} />
                  {look === 'confetti' ? <Confetti /> : null}
               </span>
               <span
                  className="line-clamp-2 min-w-0 flex-1 leading-tight font-semibold"
                  title={offer.title}
               >
                  {offer.title}
               </span>
               <Units look={look} units={offer.units} />
            </span>
            <span
               className={cn(
                  'flex min-h-5 items-center gap-x-2 text-xs whitespace-nowrap',
                  quietOn[look] ?? 'text-muted-foreground',
               )}
            >
               {roughMoney(offer.revenue)}
               <OfferTrend offer={offer} />
               <StockNote offer={offer} className="ml-auto" />
            </span>
         </Link>
      </li>
   );
}

/** The sign on the picture's corner. */
function Badge({ look }: { look: WinnerLook }) {
   if (look === 'medals') {
      return (
         <span className={cn('absolute -right-2 -bottom-1.5', css.flip)}>
            <Medal place={1} className="size-6" />
         </span>
      );
   }

   return (
      <CrownSimpleIcon
         aria-hidden
         weight="fill"
         className={cn(
            'absolute -top-2.5 -left-2 size-5 -rotate-12 drop-shadow-sm',
            look === 'solid' ? 'text-amber-950' : GOLD,
            look === 'float' && cn('-top-3.5 left-2.5 size-6 rotate-0', css.float),
         )}
      />
   );
}

function Units({ look, units }: { look: WinnerLook; units: number }) {
   return (
      <span className="text-2xl font-semibold tracking-tight tabular-nums">
         {look === 'solid' ? (
            <>
               <span className="sr-only">{units}</span>
               <span
                  aria-hidden
                  className={css.count}
                  style={{ '--to': units }}
               />
            </>
         ) : (
            units
         )}
      </span>
   );
}

function Runner({
   offer,
   place,
   look,
   share,
}: {
   offer: Offer;
   place: number;
   look: WinnerLook;
   share: number;
}) {
   const isRace = look === 'race';

   return (
      <li
         className={cn(
            'relative flex max-h-12 min-h-8 flex-1',
            isRace ? 'my-0.5 min-h-7 px-2' : 'border-t first-of-type:border-t-0',
         )}
      >
         {isRace ? <Bar share={share} delay={place * 0.06} /> : null}
         <Link
            href={OFFERS}
            className="relative flex min-w-0 flex-1 items-center gap-2.5 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
         >
            {look === 'medals' && place < 4 ? (
               <Medal place={place} className="size-4" />
            ) : (
               <span className="w-4 text-center text-xs text-muted-foreground tabular-nums">
                  {place}
               </span>
            )}
            <OfferPicture look={offer.look} className="size-6 rounded-md" />
            <span className="min-w-0 flex-1 truncate" title={offer.title}>
               {offer.title}
            </span>
            <StockNote offer={offer} />
            <span className="font-semibold tabular-nums">{offer.units}</span>
         </Link>
      </li>
   );
}

const METALS = [
   'text-amber-500',
   'text-slate-400',
   'text-amber-800 dark:text-amber-700',
];

const Medal = ({ place, className }: { place: number; className?: string }) => (
   <>
      <MedalIcon
         aria-hidden
         weight="fill"
         className={cn(METALS[place - 1], className)}
      />
      <span className="sr-only">Place {place}</span>
   </>
);

/** How much it sold next to the winner, behind its row. */
const Bar = ({
   share,
   delay = 0,
   isFirst = false,
}: {
   share: number;
   delay?: number;
   isFirst?: boolean;
}) => (
   <span
      aria-hidden
      className={cn(
         'absolute inset-y-0 left-0 rounded-md',
         css.bar,
         isFirst
            ? 'bg-linear-to-r from-amber-100 to-amber-300 dark:from-amber-950 dark:to-amber-700'
            : 'bg-[color-mix(in_oklab,var(--ink,var(--foreground))_12%,transparent)]',
      )}
      style={{ width: `${share * 100}%`, '--delay': `${delay}s` }}
   />
);

const COLORS = ['bg-amber-400', 'bg-sky-500', 'bg-rose-500', 'bg-emerald-500'];

const pieces = Array.from({ length: 16 }, (_, i) => {
   const angle = (i / 16) * 2 * Math.PI;
   const reach = 34 + ((i * 7) % 5) * 7;

   return {
      id: i,
      style: {
         '--x': `${Math.round(Math.cos(angle) * reach)}px`,
         '--y': `${Math.round(Math.sin(angle) * reach * 0.8)}px`,
         '--turn': `${(i * 77) % 360}deg`,
      },
   };
});

const Confetti = () => (
   <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2">
      {pieces.map(({ id, style }) => (
         <span
            key={id}
            className={cn(
               'absolute h-2 w-1 rounded-[1px]',
               COLORS[id % COLORS.length],
               css.piece,
            )}
            style={style}
         />
      ))}
   </span>
);
