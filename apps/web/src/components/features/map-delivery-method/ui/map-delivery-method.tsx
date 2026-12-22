'use client';

import type { DeliveryMethod, Product } from '@wae/contract';
import { useState } from 'react';
import {
   AppDialog,
   AppDialogCancel,
   AppDialogContent,
   AppDialogDescription,
   AppDialogFooter,
   AppDialogHeader,
   AppDialogSubmit,
   AppDialogTitle,
   AppDialogTrigger,
} from '@/components/ui/app-dialog';
import {
   EditOfferDialogObject,
   EditOfferDialogSelect,
} from '@/components/ui/edit-offer-dialog';
import type { DeliveryMethodModel } from '@/entities/channel';
import { mapDeliveryMethod } from '@/entities/channel';
import { useError } from '@/entities/error';
import { useOrdersStore } from '@/entities/order';
import { useProducts } from '@/entities/product';
import { TruckIcon } from '@phosphor-icons/react';

/** Chooses the WAPRO product a delivery method is put on the receipt as. */
export function MapDeliveryMethod({
   method,
   trigger,
   onMapped,
}: {
   method: Pick<DeliveryMethod, 'id' | 'name'> & { product: Product | null };
   trigger: React.ReactElement;
   onMapped?: (method: DeliveryMethodModel) => void;
}) {
   const { raiseError } = useError();
   const { products, load } = useProducts();
   const setDeliveryProduct = useOrdersStore((s) => s.setDeliveryProduct);
   const [product, setProduct] = useState(method.product);

   const save = async () => {
      const mapped = await mapDeliveryMethod({
         deliveryMethodId: method.id,
         productId: product?.id ?? null,
      });

      setDeliveryProduct(method.id, mapped.product);
      onMapped?.(mapped);
   };

   return (
      <AppDialog
         onOpenChange={(open) => {
            if (open) {
               setProduct(method.product);
               load();
            }
         }}
         onSubmit={save}
         onSubmitError={raiseError}
      >
         <AppDialogTrigger asChild>{trigger}</AppDialogTrigger>
         <AppDialogContent>
            <AppDialogHeader>
               <AppDialogTitle>
                  <TruckIcon /> Link delivery method
               </AppDialogTitle>
               <AppDialogDescription>
                  Every order sent this way gets this product on its receipt.
               </AppDialogDescription>
            </AppDialogHeader>
            <EditOfferDialogObject title={method.name} isDelivery />
            <EditOfferDialogSelect<Product>
               value={product}
               onValueChange={setProduct}
               autoHighlight
               items={products}
               itemToStringValue={(i) => i.name}
               itemToStringLabel={(i) => i.name}
               isItemEqualToValue={(a, b) => a.id === b.id}
               itemToKeyValue={(i) => i.id}
            />
            <AppDialogFooter>
               <AppDialogCancel />
               <AppDialogSubmit
                  disabled={(product?.id ?? null) === (method.product?.id ?? null)}
               />
            </AppDialogFooter>
         </AppDialogContent>
      </AppDialog>
   );
}
