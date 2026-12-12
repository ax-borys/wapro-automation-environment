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
import type { OfferModel, ProductModel } from '@/entities/offer';
import { useOffersStore } from '@/entities/offer';
import { causeUpdateAndUlinkItems } from '@/entities/offer/cause-update-and-unlink-items';
import { fetchAllProducts } from '@/entities/product/fetch-all-products';
import { PlusIcon } from '@phosphor-icons/react';
import { produce } from 'immer';
import { EditIcon } from 'lucide-react';
import { useEffect, useState } from 'react';

type ProductData = Pick<
   ProductModel,
   'name' | 'id' | 'externalId' | 'stock' | 'imgSrc' | 'tax' | 'src'
>;

type OfferData = Pick<
   OfferModel,
   'title' | 'imgSrc' | 'items' | 'id' | 'externalId'
>;
export function EditOffer({
   offer,
   trigger,
   onItemAdd,
}: {
   offer: OfferData;
   trigger: React.ReactElement;
   onItemAdd?: (i: (typeof offer.items)[number]) => void;
}) {
   const { replace } = useOffersStore();
   const [addingItem, setAddingItem] = useState<boolean>(false);
   const [productsList, setProductsList] = useState<Array<ProductData>>([]);
   const [draft, setDraft] = useState<OfferData>({ ...offer });

   const { raiseError } = useError();

   const addDraftItem = (item: ProductData) => {
      setDraft(
         produce((draft) => {
            draft.items[item.id] = { quantity: 1, ...item };
         }),
      );
   };

   const removeDraftItem = (itemId: ProductData['id']) => {
      setDraft(
         produce((draft) => {
            delete draft.items[itemId];
         }),
      );
   };

   const increaseDraftQuantity = (itemId: ProductData['id']) => {
      setDraft(
         produce((draft) => {
            draft.items[itemId].quantity += 1;
         }),
      );
   };

   const decreaseDraftQuantity = (itemId: ProductData['id']) => {
      setDraft(
         produce((draft) => {
            draft.items[itemId].quantity = Math.max(
               draft.items[itemId].quantity - 1,
               1,
            );
         }),
      );
   };

   const restore = () => {
      setTimeout(() => setDraft({ ...offer }), 200);
   };

   const cancel = () => {
      restore();
      setAddingItem(false);
   };

   const save = async () => {
      // F10 while picking a product must not save a half-done list.
      if (addingItem) {
         return false;
      }

      await causeUpdateAndUlinkItems({
         offerId: offer.id,
         items: Object.values(draft.items).map((i) => ({
            productId: i.id,
            quantity: i.quantity,
         })),
      });
      replace(draft);
   };

   useEffect(() => {
      const getProducts = async () => {
         const products = await fetchAllProducts();
         setProductsList(products);
      };
      getProducts().catch(raiseError);
   }, [raiseError]);

   return (
      <AppDialog onSubmit={save} onCancel={cancel} onSubmitError={raiseError}>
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
            <EditOfferDialogObject
               delivery={draft.externalId === 'delivery'}
               imgSrc={draft.imgSrc}
               title={draft.title}
            />
            <Separator />
            <EditOfferDialogProducts>
               {Object.values(draft.items).length ? (
                  Object.values(draft.items).map((item) => (
                     <EditOfferDialogProduct
                        name={item.name}
                        quantity={item.quantity}
                        key={item.id}
                        onRemove={() => removeDraftItem(item.id)}
                        onQuantityChange={(delta) =>
                           delta < 0
                              ? increaseDraftQuantity(item.id)
                              : decreaseDraftQuantity(item.id)
                        }
                     />
                  ))
               ) : !addingItem ? (
                  <EditOfferDialogEmptyProducts />
               ) : null}
               {addingItem ? (
                  <EditOfferDialogSelect<ProductData>
                     onClose={() => setAddingItem(false)}
                     onValueChange={(i) => {
                        if (!i) {
                           return;
                        }
                        const product = productsList.find((p) => p.id === i.id);

                        setAddingItem(false);
                        if (!product) {
                           return;
                        }

                        const item = {
                           quantity: 1,
                           ...product,
                        };

                        onItemAdd?.({ ...item });
                        addDraftItem(item);
                     }}
                     autoHighlight
                     items={productsList}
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
