import { cn } from '@/lib/utils';

/** One value on a thin line. The text next to it says the number. */
export const Meter = ({
   value,
   max,
   label,
   className,
}: {
   value: number;
   max: number;
   label: string;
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
         className="h-full rounded-full bg-chart"
         style={{ width: `${(value / Math.max(1, max)) * 100}%` }}
      />
   </div>
);
