import { MinusIcon, PlusIcon } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { Button } from './button';

/** A whole number between 0 and `max`, changed with two buttons. */
export function QuantityInput({
   label,
   value,
   max,
   onChange,
   className,
}: {
   /** What is counted, for screen readers. */
   label: string;
   value: number;
   max: number;
   onChange: (value: number) => void;
   className?: string;
}) {
   return (
      <div
         role="group"
         aria-label={label}
         className={cn('flex shrink-0 items-center gap-1', className)}
      >
         <Button
            type="button"
            size="icon-sm"
            variant="outline"
            aria-label="One less"
            disabled={value <= 0}
            onClick={() => onChange(value - 1)}
         >
            <MinusIcon />
         </Button>
         <output
            className="min-w-12 text-center text-sm font-medium tabular-nums"
            // Room for "max / max", so the buttons stay put while counting.
            style={{ width: `${String(max).length * 2 + 2}ch` }}
         >
            {value}
            <span className="text-muted-foreground"> / {max}</span>
         </output>
         <Button
            type="button"
            size="icon-sm"
            variant="outline"
            aria-label="One more"
            disabled={value >= max}
            onClick={() => onChange(value + 1)}
         >
            <PlusIcon />
         </Button>
      </div>
   );
}
