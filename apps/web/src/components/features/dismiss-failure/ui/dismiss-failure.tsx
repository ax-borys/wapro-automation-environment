'use client';

import { Button } from '@/components/ui/button';
import { useDismissFailure } from '@/entities/order';

/** Accepts what WAE has of an order whose last change couldn't be saved. */
export function DismissFailure({
   failureId,
   children,
}: {
   failureId: string;
   children: string;
}) {
   const dismissFailure = useDismissFailure();

   return (
      <Button size="sm" variant="outline" onClick={() => void dismissFailure(failureId)}>
         {children}
      </Button>
   );
}
