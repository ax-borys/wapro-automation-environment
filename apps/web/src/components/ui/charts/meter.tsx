import { cn } from '@/lib/utils';

/** The bar has its full width, and is moved left until only its part shows. */
export const moveMeter = (share: number) =>
   `translateX(${(share - 1) * 100}%)`;

/** One value on a thin line. The text next to it says the number. */
export const Meter = ({
   value,
   max,
   label,
   barRef,
   className,
}: {
   value: number;
   max: number;
   label: string;
   /** For a bar that moves, with `moveMeter()`. */
   barRef?: React.Ref<HTMLDivElement>;
   className?: string;
}) => (
   <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn('h-1.5 overflow-hidden rounded-full bg-foreground/10', className)}
   >
      <div
         ref={barRef}
         className="h-full rounded-full bg-chart"
         style={{ transform: moveMeter(value / Math.max(1, max)) }}
      />
   </div>
);
