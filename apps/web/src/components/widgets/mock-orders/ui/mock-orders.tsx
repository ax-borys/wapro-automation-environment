'use client';

import { format } from 'date-fns';
import Link from 'next/link';
import { useState } from 'react';
import {
   ArrowsClockwiseIcon,
   CaretDownIcon,
   LinkIcon,
   PlusIcon,
} from '@phosphor-icons/react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import { syncChannels } from '@/entities/channel';
import { useError } from '@/entities/error';
import type { MockChange, MockOrder } from '@/entities/mock';
import {
   addMockOrder,
   changeMockOrder,
   fetchMocked,
   fetchMockOrders,
   linkEverything,
} from '@/entities/mock';
import { useLoaded } from '@/hooks/use-loaded';

const changes: Array<{ change: MockChange; label: string }> = [
   { change: 'CANCEL_BY_BUYER', label: 'Buyer cancels' },
   { change: 'CANCEL_BY_SELLER', label: 'Seller cancels on Allegro' },
   { change: 'TAKE_BACK_CANCELLATION', label: 'Cancellation is taken back' },
   { change: 'REMOVE_ONE_ITEM', label: 'One item is removed' },
   { change: 'REMOVE_ALL_ITEMS', label: 'All items are removed' },
   { change: 'ADD_PARCEL', label: 'A parcel is created' },
   {
      change: 'ADD_PARCEL_WITH_ONE_ITEM',
      label: 'A parcel with only the first item is created',
   },
   { change: 'REMOVE_PARCEL', label: 'A parcel is removed' },
   { change: 'SUSPEND', label: 'Shipping is suspended' },
   { change: 'PREPARE', label: 'Packing starts' },
   { change: 'BREAK', label: 'The order can’t be read anymore' },
   { change: 'REPAIR', label: 'The order can be read again' },
];

/** Pulls the changes, and says how that went. */
async function pullChanges(
   onReloadError: (error: unknown) => void,
): Promise<string> {
   const results = await syncChannels(onReloadError);
   const failed = results.filter(({ error }) => error !== null);

   if (!results.length) {
      return 'No account is connected yet, so nothing was synced.';
   }

   return failed.length
      ? failed.map(({ channel, error }) => `${channel}: ${error}`).join(' ')
      : 'Synced. The orders pages show the changes after a refresh.';
}

/** Changes made-up Allegro orders, to see what Automata does with them. */
export function MockOrders() {
   const { data: mocked } = useLoaded(fetchMocked);

   if (mocked && !mocked.allegro) {
      return (
         <Page>
            <PageSection
               title="Test orders"
               description="Allegro isn’t mocked on this server, so there are no test orders. See ALLEGRO_MOCKING_SERVICE_MODE in the API’s settings."
            >
               {null}
            </PageSection>
         </Page>
      );
   }

   return mocked ? <MockOrdersPage canLink={mocked.wapro} /> : null;
}

function MockOrdersPage({ canLink }: { canLink: boolean }) {
   const { raiseError } = useError();
   const { data: orders, reload } = useLoaded(fetchMockOrders);
   const sync = () => pullChanges(raiseError);
   const [message, setMessage] = useState<string | null>(null);
   const [isBusy, setIsBusy] = useState(false);

   /** Runs one action at a time, and says what it did. */
   const run = async (action: () => Promise<string>) => {
      setIsBusy(true);

      try {
         setMessage(await action());
         await reload();
      } catch (error) {
         raiseError(error);
      } finally {
         setIsBusy(false);
      }
   };

   const change = (order: MockOrder, { change: to, label }: (typeof changes)[number]) =>
      run(async () => {
         await changeMockOrder({ externalId: order.externalId, change: to });

         return `#${order.externalId.slice(-8)}: ${label.toLowerCase()}. ${await sync()}`;
      });

   return (
      <Page>
         <PageSection
            title="Test orders"
            description="Made-up Allegro orders. Change one the way a buyer or Allegro would; Automata syncs right after."
            action={
               <div className="flex flex-wrap gap-2">
                  {canLink ? (
                     <Button
                        variant="outline"
                        disabled={isBusy}
                        onClick={() =>
                           void run(async () => {
                              const { linked } = await linkEverything();

                              return `Linked ${linked} offers and delivery methods to products.`;
                           })
                        }
                     >
                        <LinkIcon /> Link everything
                     </Button>
                  ) : null}
                  <Button
                     variant="outline"
                     disabled={isBusy}
                     onClick={() => void run(sync)}
                  >
                     <ArrowsClockwiseIcon /> Sync
                  </Button>
                  <Button
                     disabled={isBusy}
                     onClick={() =>
                        void run(async () => {
                           const { externalId } = await addMockOrder();

                           return `Added #${externalId.slice(-8)}. ${await sync()}`;
                        })
                     }
                  >
                     <PlusIcon /> New order
                  </Button>
               </div>
            }
         >
            <p role="status" className="min-h-5 text-sm">
               {message ?? (
                  <>
                     First connect any account name on the{' '}
                     <Link
                        className="underline underline-offset-4"
                        href="/integrations/allegro/configuration"
                     >
                        configuration page
                     </Link>
                     , then sync.
                  </>
               )}
            </p>
            {orders ? (
               <ItemGroup className="gap-2">
                  {orders.map((order) => (
                     <MockOrderItem
                        key={order.externalId}
                        order={order}
                        isBusy={isBusy}
                        onChange={(to) => void change(order, to)}
                     />
                  ))}
               </ItemGroup>
            ) : (
               <Skeleton className="h-40" />
            )}
         </PageSection>
      </Page>
   );
}

function MockOrderItem({
   order,
   isBusy,
   onChange,
}: {
   order: MockOrder;
   isBusy: boolean;
   onChange: (change: (typeof changes)[number]) => void;
}) {
   const items = order.items.map((i) => `${i.quantity} × ${i.title}`).join(', ');

   return (
      <Item variant="outline" size="sm">
         <ItemContent className="min-w-0">
            <ItemTitle className="flex-wrap">
               <span className="font-mono" title={order.externalId}>
                  #{order.externalId.slice(-8)}
               </span>
               {order.buyer}
               <Badge variant="outline">{order.status}</Badge>
               <Badge variant="outline">{order.fulfillmentStatus}</Badge>
               {order.isBroken ? (
                  <Badge variant="destructive">Broken</Badge>
               ) : null}
            </ItemTitle>
            <ItemDescription title={items}>
               {items || 'No items left'}
               {order.parcels.length
                  ? `. Parcels: ${order.parcels.join(', ')}`
                  : null}
            </ItemDescription>
         </ItemContent>
         <ItemActions>
            <span className="text-xs text-muted-foreground tabular-nums">
               {format(order.updatedAt, 'd MMM, HH:mm')}
            </span>
            <DropdownMenu>
               <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="outline" disabled={isBusy}>
                     Change <CaretDownIcon />
                  </Button>
               </DropdownMenuTrigger>
               <DropdownMenuContent align="end" className="w-64">
                  {changes.map((change) => (
                     <DropdownMenuItem
                        key={change.change}
                        onSelect={() => onChange(change)}
                     >
                        {change.label}
                     </DropdownMenuItem>
                  ))}
               </DropdownMenuContent>
            </DropdownMenu>
         </ItemActions>
      </Item>
   );
}
