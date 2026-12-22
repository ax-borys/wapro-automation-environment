'use client';
import { Button } from '@/components/ui/button';
import {
   AppDialog,
   AppDialogCancel,
   AppDialogContent,
   AppDialogFooter,
   AppDialogHeader,
   AppDialogSubmit,
   AppDialogTitle,
   AppDialogTrigger,
} from '@/components/ui/app-dialog';
import {
   EditOfferDialogEmptyProducts,
   EditOfferDialogObject,
   EditOfferDialogProduct,
   EditOfferDialogProducts,
   EditOfferDialogSelect,
} from '@/components/ui/edit-offer-dialog';
import { Kbd } from '@/components/ui/kbd';
import { useError } from '@/entities/error';
import { Separator } from '@/components/ui/separator';
import type { LinkedProduct } from '@/entities/offer';
import { useLinkProducts } from '@/entities/offer';
import { useProducts } from '@/entities/product';
import type { Offer, Product } from '@wae/contract';
import { PlusIcon } from '@phosphor-icons/react';
import { EditIcon } from 'lucide-react';
import { useState } from 'react';

/** Chooses the WAPRO products an offer is made of. */
export function EditOffer({
   offer,
   linkedProducts,
   trigger,
}: {
   offer: Pick<Offer, 'id' | 'title' | 'imgSrc'>;
   linkedProducts: Array<LinkedProduct>;
   trigger: React.ReactElement;
}) {
   const linkProducts = useLinkProducts();
   const { products, load } = useProducts();
   const { raiseError } = useError();
   const [addingItem, setAddingItem] = useState(false);
   const [draft, setDraft] = useState(linkedProducts);

   const changeQuantity = (id: string, change: number) =>
      setDraft((items) =>
         items.map((item) =>
            item.id === id
               ? { ...item, quantity: Math.max(item.quantity + change, 1) }
               : item,
         ),
      );

   // Picking a product that is already there keeps its quantity.
   const addItem = (product: Product) =>
      setDraft((items) =>
         items.some(({ id }) => id === product.id)
            ? items
            : [...items, { ...product, quantity: 1 }],
      );

   const onOpenChange = (open: boolean) => {
      setAddingItem(false);

      if (open) {
         setDraft(linkedProducts);
         load();
      }
   };

   const save = async () => {
      // F10 while picking a product must not save a half-done list.
      if (addingItem) {
         return false;
      }

      await linkProducts(offer.id, draft);
   };

   return (
      <AppDialog
         onOpenChange={onOpenChange}
         onSubmit={save}
         onSubmitError={raiseError}
      >
         <AppDialogTrigger asChild>{trigger}</AppDialogTrigger>
         <AppDialogContent
            onOpenAutoFocus={(e) => {
               e.preventDefault();
               if (e.currentTarget instanceof HTMLElement) {
                  e.currentTarget.focus();
               }
            }}
            onEscapeKeyDown={(e) => {
               // Esc while picking a product closes only the picker.
               if (addingItem) {
                  e.preventDefault();
                  setAddingItem(false);
               }
            }}
            onKeyDown={(e) => {
               if (e.key === 'Insert') {
                  setAddingItem(true);
               }
            }}
         >
            <AppDialogHeader>
               <AppDialogTitle>
                  <EditIcon /> Edit offer
               </AppDialogTitle>
            </AppDialogHeader>
            <EditOfferDialogObject imgSrc={offer.imgSrc} title={offer.title} />
            <Separator />
            <EditOfferDialogProducts>
               {draft.length ? (
                  draft.map((item) => (
                     <EditOfferDialogProduct
                        name={item.name}
                        quantity={item.quantity}
                        key={item.id}
                        onRemove={() =>
                           setDraft((items) =>
                              items.filter(({ id }) => id !== item.id),
                           )
                        }
                        // Scrolling up adds, as with any number.
                        onQuantityChange={(delta) =>
                           changeQuantity(item.id, delta < 0 ? 1 : -1)
                        }
                     />
                  ))
               ) : !addingItem ? (
                  <EditOfferDialogEmptyProducts />
               ) : null}
               {addingItem ? (
                  <EditOfferDialogSelect<Product>
                     onClose={() => setAddingItem(false)}
                     onValueChange={(product) => {
                        if (product) {
                           setAddingItem(false);
                           addItem(product);
                        }
                     }}
                     autoHighlight
                     items={products}
                     itemToStringValue={(i) => i.name}
                     itemToKeyValue={(i) => i.id}
                     itemToStockValue={(i) => i.stock}
                     defaultOpen
                  />
               ) : null}
            </EditOfferDialogProducts>
            <Separator />
            <Button
               variant={'outline'}
               className="w-fit"
               onClick={() => setAddingItem(true)}
               tabIndex={-1}
            >
               <PlusIcon /> Add product
               <Kbd>Ins</Kbd>
            </Button>
            <AppDialogFooter>
               <AppDialogCancel />
               <AppDialogSubmit disabled={addingItem} />
            </AppDialogFooter>
         </AppDialogContent>
      </AppDialog>
   );
}
