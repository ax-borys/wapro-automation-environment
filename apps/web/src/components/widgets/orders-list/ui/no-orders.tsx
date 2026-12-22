import { NotebookIcon, SmileyIcon, WarningIcon } from '@phosphor-icons/react';
import {
   Empty,
   EmptyDescription,
   EmptyHeader,
   EmptyMedia,
   EmptyTitle,
} from '@/components/ui/empty';
import { Spinner } from '@/components/ui/spinner';

const REASONS = {
   loading: {
      icon: <Spinner />,
      title: <span className="shimmer">Loading orders...</span>,
      description: 'Automata is getting the orders of your sales channels.',
   },
   failed: {
      icon: <WarningIcon />,
      title: 'Couldn’t load orders',
      description: 'Use the refresh button above to try again.',
   },
   done: {
      icon: <SmileyIcon />,
      title: 'No orders to record',
      description:
         'New orders are checked for every few minutes. Use the refresh button above to check now.',
   },
   'not-found': {
      icon: <NotebookIcon />,
      title: 'No orders found',
      description: 'No orders match the search and filters.',
   },
};

/** Shown in place of the list, with why it's empty. */
export function NoOrders({ reason }: { reason: keyof typeof REASONS }) {
   const { icon, title, description } = REASONS[reason];

   return (
      <Empty className="w-full">
         <EmptyHeader>
            <EmptyMedia variant="icon">{icon}</EmptyMedia>
            <EmptyTitle>{title}</EmptyTitle>
            <EmptyDescription>{description}</EmptyDescription>
         </EmptyHeader>
      </Empty>
   );
}
