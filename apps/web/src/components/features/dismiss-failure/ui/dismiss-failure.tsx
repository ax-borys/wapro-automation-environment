'use client';

import { Button } from '@/components/ui/button';
import { useDismissFailure } from '@/entities/order';

/** Accepts what WAE has of an order whose last change couldn't be saved. */
export function DismissFailure({
   failureId,
   onDismissed,
   children,
}: {
   failureId: string;
   onDismissed?: () => void;
   children: string;
}) {
   const dismissFailure = useDismissFailure();

   const dismiss = async () => {
      if (await dismissFailure(failureId)) {
         onDismissed?.();
      }
   };

   return (
      <Button size="sm" variant="outline" onClick={() => void dismiss()}>
         {children}
      </Button>
   );
}
