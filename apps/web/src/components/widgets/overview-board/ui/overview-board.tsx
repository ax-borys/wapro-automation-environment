'use client';

import { WarningIcon } from '@phosphor-icons/react';
import { useEffect } from 'react';
import { UpdateOverview } from '@/components/features/update-overview';
import { Board } from '@/components/ui/board';
import {
   Empty,
   EmptyContent,
   EmptyDescription,
   EmptyHeader,
   EmptyMedia,
   EmptyTitle,
} from '@/components/ui/empty';
import { errorMessage } from '@/entities/error';
import {
   keepUpdated,
   updateOverview,
   useUpdateFailure,
} from '@/entities/overview';

/**
 * The home page's board. Keeps its numbers up to date while the page is open,
 * and says what went wrong when a part of it has nothing to show.
 */
export function OverviewBoard(props: React.ComponentProps<typeof Board>) {
   const failure = useUpdateFailure();

   useEffect(() => keepUpdated(updateOverview), []);

   return failure && !failure.shownFrom ? (
      <Empty className="border" role="alert">
         <EmptyHeader>
            <EmptyMedia variant="icon">
               <WarningIcon />
            </EmptyMedia>
            <EmptyTitle>Couldn’t load the overview</EmptyTitle>
            <EmptyDescription>
               {errorMessage(failure.error, 'Something went wrong.')}
            </EmptyDescription>
         </EmptyHeader>
         <EmptyContent>
            <UpdateOverview />
         </EmptyContent>
      </Empty>
   ) : (
      <Board {...props} />
   );
}
