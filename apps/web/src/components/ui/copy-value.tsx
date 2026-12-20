'use client';

import { useEffect, useState } from 'react';
import { CheckIcon, CopyIcon } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { Button } from './button';

/** A labelled value that copies itself to the clipboard on click. */
export function CopyValue({
   label,
   value,
   className,
}: {
   label: string;
   value: string;
   className?: string;
}) {
   const [copied, setCopied] = useState(false);

   useEffect(() => {
      if (!copied) {
         return;
      }
      const timer = setTimeout(() => setCopied(false), 1200);
      return () => clearTimeout(timer);
   }, [copied]);

   return (
      <Button
         variant="ghost"
         size="xs"
         title={`Copy ${label.toLowerCase()}`}
         onClick={() => {
            // No clipboard access (e.g. not HTTPS): the value stays selectable.
            navigator.clipboard
               .writeText(value)
               .then(() => setCopied(true))
               .catch(() => {});
         }}
         className={cn(
            'group h-auto gap-1.5 px-0 text-sm font-normal hover:bg-transparent',
            className,
         )}
      >
         <span className="text-muted-foreground">{label}</span>
         <span className="font-mono font-medium tabular-nums select-all">
            {value}
         </span>
         {copied ? (
            <CheckIcon className="size-3.5! text-green-600" />
         ) : (
            <CopyIcon className="size-3.5! text-muted-foreground opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />
         )}
      </Button>
   );
}
