import { ArrowDownRightIcon, ArrowUpRightIcon } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { Badge } from './badge';
import { tones } from './tones';

/** How much a number changed. Nothing when there was nothing before. */
export function Trend({
   now,
   before,
   isLessBetter = false,
   className,
}: {
   now: number;
   before: number;
   isLessBetter?: boolean;
   className?: string;
}) {
   if (before <= 0) {
      return null;
   }

   const percent = Math.round((now / before - 1) * 100);
   const isUp = percent >= 0;
   const isGood = percent === 0 || isUp !== isLessBetter;
   const Arrow = isUp ? ArrowUpRightIcon : ArrowDownRightIcon;

   return (
      <Badge
         className={cn(
            'gap-0.5 rounded-md px-1.5 tabular-nums',
            isGood ? tones.success : tones.danger,
            className,
         )}
      >
         <Arrow aria-hidden />
         <span className="sr-only">{isUp ? 'up' : 'down'}</span>
         {Math.abs(percent)}%
      </Badge>
   );
}
