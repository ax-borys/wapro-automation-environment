'use client';

import { TruckIcon } from '@phosphor-icons/react';
import { MapDeliveryMethod } from '@/components/features/map-delivery-method';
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
import { fetchDeliveryMethods } from '@/entities/channel';
import { useLoaded } from '@/hooks/use-loaded';

/** Which WAPRO product each delivery method is put on the receipt as. */
export function DeliveryMethods() {
   const { data: methods, setData } = useLoaded(fetchDeliveryMethods);

   return (
      <Page>
         <PageSection
            title="Delivery methods"
            description="A paid delivery is on the receipt too, so each method needs a WAPRO product. New methods appear here with their first order."
         >
            {methods ? (
               <ItemGroup className="gap-2">
                  {methods.map((method) => (
                     <Item key={method.id} variant="outline" size="sm">
                        <ItemMedia variant="icon">
                           <TruckIcon />
                        </ItemMedia>
                        <ItemContent className="min-w-0">
                           <ItemTitle>
                              {method.name}
                              <span className="font-normal text-muted-foreground">
                                 {method.channel.name}
                              </span>
                           </ItemTitle>
                           <ItemDescription>
                              {method.product?.name ??
                                 'Not linked: orders with a paid delivery can’t be recorded'}
                           </ItemDescription>
                        </ItemContent>
                        <ItemActions>
                           <MapDeliveryMethod
                              method={method}
                              trigger={
                                 <Button
                                    size="sm"
                                    variant={
                                       method.product ? 'outline' : 'default'
                                    }
                                 >
                                    {method.product ? 'Change' : 'Link'}
                                 </Button>
                              }
                              onMapped={(mapped) =>
                                 setData(
                                    methods.map((m) =>
                                       m.id === mapped.id ? mapped : m,
                                    ),
                                 )
                              }
                           />
                        </ItemActions>
                     </Item>
                  ))}
                  {methods.length ? null : (
                     <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                        No orders yet, so no delivery methods either.
                     </p>
                  )}
               </ItemGroup>
            ) : (
               <Skeleton className="h-40" />
            )}
         </PageSection>
      </Page>
   );
}
