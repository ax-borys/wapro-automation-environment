'use client';

import { format } from 'date-fns';
import { useCallback } from 'react';
import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { Order } from '@/components/widgets/order';
import { Button } from '@/components/ui/button';
import {
   Item,
   ItemActions,
   ItemContent,
   ItemDescription,
   ItemGroup,
   ItemTitle,
} from '@/components/ui/item';
import { Page, PageSection } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/skeleton';
import type { OpenFailure, OrderModel } from '@/entities/order';
import {
   fetchAttention,
   getOrderStage,
   orderUrl,
   useDismissFailure,
   useLoadOrders,
   useOrdersStore,
   useRecordOrders,
} from '@/entities/order';
import { useLoaded } from '@/hooks/use-loaded';

/** Orders the usual flow stopped at: staff have to decide. */
export function OrdersAttention() {
   const loadOrders = useLoadOrders();
   const dismissFailure = useDismissFailure();
   const { data, reload } = useLoaded(
      useCallback(async () => {
         const { toRefund, failures } = await fetchAttention();

         return { ids: await loadOrders(async () => toRefund), failures };
      }, [loadOrders]),
   );

   const dismiss = async (id: string) => {
      if (await dismissFailure(id)) {
         await reload();
      }
   };

   return (
      <Page className="max-w-6xl">
         <PageSection
            title="Refunds to confirm"
            description="The channel removed items of orders that already had a parcel or were delivered. Check that the buyer got the money back, then record it."
         >
            {data ? (
               <OrdersToRefund ids={data.ids} />
            ) : (
               <Skeleton className="h-24" />
            )}
         </PageSection>
         <PageSection
            title="Orders that couldn’t be saved"
            description="Automata keeps trying for a few days. Dismiss one to stop; a later change on the channel brings it back."
         >
            {data ? (
               <Failures
                  failures={data.failures}
                  onDismiss={(id) => void dismiss(id)}
               />
            ) : (
               <Skeleton className="h-24" />
            )}
         </PageSection>
      </Page>
   );
}

function Nothing({ children }: { children: string }) {
   return (
      <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
         {children}
      </p>
   );
}

function OrdersToRefund({ ids }: { ids: Array<OrderModel['id']> }) {
   const orders = useOrdersStore((s) => s.orders);
   const recordOrders = useRecordOrders();
   // A refund recorded here takes the order off the list.
   const open = ids.filter(
      (id) => getOrderStage(orders[id]) === 'refund-needed',
   );

   return open.length ? (
      <div className="flex flex-col gap-4">
         {open.map((id) => (
            <Order key={id} id={id} onRecord={() => void recordOrders([id])} />
         ))}
      </div>
   ) : (
      <Nothing>No refunds to confirm.</Nothing>
   );
}

function Failures({
   failures,
   onDismiss,
}: {
   failures: Array<OpenFailure>;
   onDismiss: (id: string) => void;
}) {
   if (!failures.length) {
      return <Nothing>Every order was saved.</Nothing>;
   }

   return (
      <ItemGroup className="gap-2">
         {failures.map((failure) => {
            const { id, externalId, channel, orderId, reason } = failure;
            const href = orderUrl(channel.type, externalId);

            return (
               <Item key={id} variant="outline" className="items-start">
                  <ItemContent className="min-w-0">
                     <ItemTitle>
                        <span className="font-mono" title={externalId}>
                           #{externalId.slice(-8)}
                        </span>
                        <span className="font-normal text-muted-foreground">
                           {channel.name}, since{' '}
                           {format(failure.createdAt, 'd MMM, HH:mm')}
                        </span>
                     </ItemTitle>
                     <ItemDescription className="line-clamp-none wrap-anywhere">
                        <span className="block">Reason: {reason}</span>
                        {orderId
                           ? 'Automata has an older copy, which can’t be recorded until this is solved.'
                           : 'The order isn’t in Automata at all.'}
                     </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                     {href ? (
                        <Button size="sm" variant="ghost" asChild>
                           <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                           >
                              <ArrowSquareOutIcon /> Open
                           </a>
                        </Button>
                     ) : null}
                     <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onDismiss(id)}
                     >
                        {orderId ? 'Use our copy' : 'Dismiss'}
                     </Button>
                  </ItemActions>
               </Item>
            );
         })}
      </ItemGroup>
   );
}
