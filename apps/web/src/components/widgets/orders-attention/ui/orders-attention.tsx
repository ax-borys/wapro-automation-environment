'use client';

import { format } from 'date-fns';
import { useCallback } from 'react';
import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { AutoDismiss } from '@/components/features/auto-dismiss';
import { DismissFailure } from '@/components/features/dismiss-failure';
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
   useLoadOrders,
   useOrdersStore,
} from '@/entities/order';
import { useLoaded } from '@/hooks/use-loaded';
import { OrderToRefund } from './order-to-refund';

/** Orders the usual flow stopped at: staff have to decide. */
export function OrdersAttention() {
   const loadOrders = useLoadOrders();
   const { data, reload } = useLoaded(
      useCallback(async () => {
         let failures: Array<OpenFailure> = [];
         // Fetched inside, so that orders changed meanwhile keep their state.
         const ids = await loadOrders(async () => {
            const attention = await fetchAttention();
            failures = attention.failures;

            return attention.toRefund;
         });

         return { ids, failures };
      }, [loadOrders]),
   );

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
            description="Automata keeps trying until they’re dismissed. A later change on the channel brings a dismissed one back."
         >
            {data ? (
               <Failures
                  failures={data.failures}
                  onChanged={() => void reload()}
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
   // A refund recorded here takes the order off the list.
   const open = ids.filter(
      (id) => getOrderStage(orders[id]) === 'refund-needed',
   );

   return open.length ? (
      <div className="flex flex-col gap-4">
         {open.map((id) => (
            <OrderToRefund key={id} order={orders[id]} />
         ))}
      </div>
   ) : (
      <Nothing>No refunds to confirm.</Nothing>
   );
}

function Failures({
   failures,
   onChanged,
}: {
   failures: Array<OpenFailure>;
   onChanged: () => void;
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
                     {orderId ? null : (
                        <AutoDismiss failure={failure} onChanged={onChanged} />
                     )}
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
                     <DismissFailure failureId={id} onDismissed={onChanged}>
                        {orderId ? 'Use our copy' : 'Dismiss'}
                     </DismissFailure>
                  </ItemActions>
               </Item>
            );
         })}
      </ItemGroup>
   );
}
