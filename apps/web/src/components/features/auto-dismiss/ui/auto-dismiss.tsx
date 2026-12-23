'use client';

import { dismissalOf, formatWindow, NO_END } from '@wae/kernel';
import { toSeconds } from '@wae/lib';
import { format } from 'date-fns';
import { useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { useError } from '@/entities/error';
import type { OpenFailure } from '@/entities/order';
import { setDismissWindow } from '@/entities/order';

/** Used when neither the failure nor its channel has a time to go back to. */
const FALLBACK = toSeconds('3d');

/** When an order that isn't in WAE is dismissed by itself, if at all. */
export function AutoDismiss({
   failure,
   onChanged,
}: {
   failure: OpenFailure;
   onChanged: () => void;
}) {
   const { raiseError } = useError();
   const { retryWindow } = failure.channel;
   const window = failure.dismissWindow ?? retryWindow;
   const dismissedAt = dismissalOf(failure, failure.channel);
   const saved = formatWindow(
      [window, retryWindow].find((w) => w !== NO_END) ?? FALLBACK,
   );
   // Kept while the switch is off, so turning it on brings the time back.
   const [value, setValue] = useState(saved);

   const save = async (next: string) => {
      try {
         await setDismissWindow({ failureId: failure.id, window: next });
         onChanged();
      } catch (error) {
         setValue(saved);
         raiseError(error);
      }
   };

   return (
      <form
         className="mt-2 flex flex-wrap items-center gap-2 text-sm"
         onSubmit={(e) => {
            e.preventDefault();
            void save(value);
         }}
      >
         <label className="flex cursor-pointer items-center gap-2">
            <Checkbox
               checked={dismissedAt !== null}
               onCheckedChange={(checked) =>
                  void save(checked === true ? value : String(NO_END))
               }
            />
            Dismiss automatically
         </label>
         {dismissedAt ? (
            <>
               after
               <Input
                  aria-label="Dismiss after"
                  autoComplete="off"
                  className="h-7 w-16"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  onBlur={() => {
                     if (value !== saved) {
                        void save(value);
                     }
                  }}
               />
               <span className="text-muted-foreground">
                  on {format(dismissedAt, 'd MMM, HH:mm')}
               </span>
            </>
         ) : null}
      </form>
   );
}
