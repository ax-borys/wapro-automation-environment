'use client';

import { ArrowClockwiseIcon } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { updateOverview, useOverviewStore } from '@/entities/overview';

/** Asks again after an update of the home page failed. */
export function UpdateOverview({
   size,
}: Pick<React.ComponentProps<typeof Button>, 'size'>) {
   const isUpdating = useOverviewStore((s) => s.isUpdating);

   return (
      <Button
         variant="outline"
         size={size}
         disabled={isUpdating}
         onClick={() => void updateOverview()}
      >
         {isUpdating ? <Spinner /> : <ArrowClockwiseIcon />} Try again
      </Button>
   );
}
