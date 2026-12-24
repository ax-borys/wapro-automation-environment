'use client';

import { format } from 'date-fns';
import type { Channel } from '@wae/contract';
import { notSyncedSince } from '@wae/kernel';
import { useEffect } from 'react';
import { ArrowSquareOutIcon, WarningIcon } from '@phosphor-icons/react';
import { AutoDismiss } from '@/components/features/auto-dismiss';
import { DismissFailure } from '@/components/features/dismiss-failure';
import { Button } from '@/components/ui/button';
import {
   Item,
   ItemActions,
   ItemContent,
   ItemDescription,
   ItemGroup,
   ItemMedia,
   ItemTitle,
} from '@/components/ui/item';
import { Page, PageSection } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/skeleton';
import type { OpenFailure, OrderModel } from '@/entities/order';
import {
   loadWorkList,
   orderUrl,
   reloadWorkList,
   useOrdersStore,
   useWorkListStore,
} from '@/entities/order';
import { loadChannels, useChannelsStore } from '@/entities/channel';
import { useError } from '@/entities/error';
import { OrderToRefund } from './order-to-refund';

/** Orders the usual flow stopped at: staff have to decide. */
export function OrdersAttention() {
   const workList = useWorkListStore((s) => s.workList);
   const channels = useChannelsStore((s) => s.channels);
   const { raiseError } = useError();

   // Until they're loaded, it shows what other pages have loaded.
   useEffect(() => {
      Promise.all([loadWorkList(), loadChannels()]).catch(raiseError);
   }, [raiseError]);

   return (
      <Page className="max-w-6xl">
         <LateChannels channels={channels ?? []} />
         <PageSection
            title="Refunds to confirm"
            description="The channel cancelled items of orders that were already recorded. Check that the buyer got the money back, then record it."
         >
            {workList ? (
               <OrdersToRefund ids={workList.toRefundIds} />
            ) : (
               <Skeleton className="h-24" />
            )}
         </PageSection>
         <PageSection
            title="Orders that couldn’t be saved"
            description="Automata keeps trying until they’re dismissed. A later change on the channel brings a dismissed one back."
         >
            {workList ? (
               <Failures
                  failures={workList.failures}
                  onChanged={reloadWorkList}
               />
            ) : (
               <Skeleton className="h-24" />
            )}
         </PageSection>
      </Page>
   );
}

/** Channels whose syncing keeps failing: their orders here are old. */
function LateChannels({ channels }: { channels: Array<Channel> }) {
   const late = channels.flatMap((channel) => {
      const since = notSyncedSince(channel);

      return since ? [{ ...channel, since }] : [];
   });

   return late.length ? (
      <ItemGroup className="gap-2">
         {late.map(({ id, name, since, lastSyncedAt }) => (
            <Item
               key={id}
               role="alert"
               variant="outline"
               className="items-start border-destructive/40 bg-destructive/5"
            >
               <ItemMedia variant="icon" className="text-destructive">
                  <WarningIcon />
               </ItemMedia>
               <ItemContent>
                  <ItemTitle>
                     {name}:{' '}
                     {lastSyncedAt
                        ? `not synced since ${format(since, 'd MMM, HH:mm')}`
                        : `never synced, connected ${format(since, 'd MMM, HH:mm')}`}
                  </ItemTitle>
                  <ItemDescription className="line-clamp-none">
                     New orders and changes may be missing. Sync the orders to
                     see why, or reconnect the account.
                  </ItemDescription>
               </ItemContent>
            </Item>
         ))}
      </ItemGroup>
   ) : null;
}

/** What a failure means for the order. */
function consequenceOf({ orderId, isRecorded }: OpenFailure): string {
   if (!orderId) {
      return 'The order isn’t in Automata at all.';
   }

   return isRecorded
      ? 'It’s recorded, but Automata doesn’t see its latest parcels and cancellations.'
      : 'Automata has an older copy, which can’t be recorded until this is solved.';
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

   return ids.length ? (
      <div className="flex flex-col gap-4">
         {ids.map((id) => (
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
   onChanged: () => Promise<void>;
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
                        {consequenceOf(failure)}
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
                     <DismissFailure failureId={id}>
                        {orderId ? 'Use our copy' : 'Dismiss'}
                     </DismissFailure>
                  </ItemActions>
               </Item>
            );
         })}
      </ItemGroup>
   );
}
