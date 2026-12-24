'use client';

import { useRef } from 'react';
import { useMotion } from '@/hooks/use-motion';
import type { Shown } from '@/lib/motion';
import { cn } from '@/lib/utils';

/**
 * A number that counts to its new value. Screen readers get only the last one.
 */
export function Count({
   value,
   textOf = String,
   shown,
   name = 'value',
   className,
}: {
   value: number;
   textOf?: (value: number) => string;
   /** Where it starts from, see `useShown()` and `useRows()`. */
   shown: Shown;
   /** Tells the numbers with the same `shown` apart. */
   name?: string;
   className?: string;
}) {
   const ref = useRef<HTMLSpanElement>(null);
   const text = textOf(value);

   useMotion({ to: { [name]: value }, shown, isWhole: true }, (values) => {
      if (ref.current) {
         ref.current.textContent = textOf(values[name]);
      }
   });

   return (
      <span className={cn('relative tabular-nums', className)}>
         <span className="sr-only">{text}</span>
         <span ref={ref} aria-hidden>
            {text}
         </span>
      </span>
   );
}
