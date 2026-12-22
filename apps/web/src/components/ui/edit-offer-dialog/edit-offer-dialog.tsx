import { cn } from '@/lib/utils';
import Image from 'next/image';
import { Item, ItemActions, ItemContent, ItemMedia, ItemTitle } from '../item';
import {
   ArrowsVerticalIcon,
   ImageIcon,
   LinkIcon,
   TrashIcon,
   TruckIcon,
   XIcon,
} from '@phosphor-icons/react';
import { Button } from '../button';
import {
   Combobox,
   ComboboxContent,
   ComboboxEmpty,
   ComboboxInput,
   ComboboxItem,
   ComboboxList,
} from '../combobox';
import { Tooltip, TooltipContent, TooltipTrigger } from '../tooltip';
import { Kbd } from '../kbd';

export function EditOfferDialogObject({
   title,
   imgSrc = null,
   isDelivery = false,
}: {
   title: string;
   /** null = the offer has no picture. */
   imgSrc?: string | null;
   isDelivery?: boolean;
}) {
   return (
      <div className="flex w-full h-auto items-center gap-6">
         <div className="flex items-center justify-center size-auto shrink-0 bg-white p-2 rounded-md dark:text-background">
            {isDelivery ? (
               <TruckIcon className="size-12.5" />
            ) : imgSrc ? (
               <Image
                  src={imgSrc}
                  width={96}
                  height={96}
                  className="size-12.5"
                  alt="Product preview"
               />
            ) : (
               <ImageIcon className="size-12.5" />
            )}
         </div>
         <span className="text-lg font-medium">{title}</span>
      </div>
   );
}

export function EditOfferDialogProducts({
   className,
   ...props
}: React.ComponentProps<'div'>) {
   return (
      <div
         className={cn('w-full flex flex-col gap-6 min-w-0', className)}
         {...props}
      />
   );
}

export function EditOfferDialogProduct({
   name,
   quantity,
   onRemove,
   onQuantityChange,
   ...props
}: React.ComponentProps<typeof Item> & {
   name: string;
   quantity: number;
   onRemove?: () => void;
   onQuantityChange?: (delta: number) => void;
}) {
   return (
      <Item
         size={'xs'}
         variant={'outline'}
         className="bg-secondary/50 text-primary/80 min-w-0 w-full"
         {...props}
      >
         <ItemMedia variant={'icon'}>
            <LinkIcon />
         </ItemMedia>
         <ItemContent className="min-w-0">
            <ItemTitle className="flex min-w-0 justify-between w-full">
               <Tooltip>
                  <TooltipTrigger asChild>
                     <span className="border-b border-primary/80 border-dashed truncate min-w-0 cursor-pointer">
                        {name}
                     </span>
                  </TooltipTrigger>
                  <TooltipContent>{name}</TooltipContent>
               </Tooltip>
               <span
                  className="flex items-center ml-3 cursor-ns-resize px-3 gap-1"
                  onWheel={(e) => {
                     if (!onQuantityChange) {
                        return;
                     }
                     e.preventDefault();
                     onQuantityChange(e.deltaY > 0 ? 1 : -1);
                  }}
               >
                  <XIcon className="size-3! mx-1" />
                  {quantity}
                  <Tooltip>
                     <TooltipTrigger asChild>
                        <div>
                           <Kbd>
                              <ArrowsVerticalIcon className="" />
                           </Kbd>
                        </div>
                     </TooltipTrigger>
                     <TooltipContent>
                        Use mouse wheel to change quantity.
                     </TooltipContent>
                  </Tooltip>
               </span>
            </ItemTitle>
         </ItemContent>
         <ItemActions>
            <Button
               variant={'ghost'}
               className="hover:text-destructive hover:bg-destructive/5"
               onClick={onRemove}
            >
               <TrashIcon />
            </Button>
         </ItemActions>
      </Item>
   );
}

export function EditOfferDialogEmptyProducts({
   className,
   ...props
}: React.ComponentProps<typeof Item>) {
   return (
      <Item
         size={'xs'}
         variant={'outline'}
         className="bg-secondary/50 text-primary/80 min-w-0 w-full"
         {...props}
      >
         <ItemContent className="min-w-0 py-[8.5px]">
            <ItemTitle className="flex min-w-0 justify-between w-full">
               <span className="min-w-0 text-primary/50 ">
                  No linked products.
               </span>
            </ItemTitle>
         </ItemContent>
      </Item>
   );
}

export function EditOfferDialogSelect<TData>({
   itemToKeyValue,
   itemToStringValue,
   itemToStockValue,
   onClose,
   ...props
}: React.ComponentProps<typeof Combobox<TData>> & {
   itemToKeyValue: (i: TData) => string | number;
   onClose?: () => void;
   itemToStockValue?: (i: TData) => string | number;
}) {
   return (
      <Combobox<TData> itemToStringValue={itemToStringValue} {...props}>
         <ComboboxInput
            placeholder="Select product"
            className="h-9 py-6.5"
            triggerClassName={'-translate-x-3.5'}
            autoFocus
            onBlur={() => setTimeout(() => onClose?.(), 50)}
         />
         <ComboboxContent className="translate-y-3">
            <ComboboxEmpty>No products found.</ComboboxEmpty>
            <ComboboxList>
               {(i: TData) => (
                  <ComboboxItem key={itemToKeyValue(i)} value={i}>
                     <Item size={'sm'}>
                        <ItemContent>
                           <ItemTitle>
                              {itemToStringValue
                                 ? itemToStringValue(i)
                                 : String(i)}
                           </ItemTitle>
                        </ItemContent>
                        {itemToStockValue ? (
                           <ItemActions className="w-5 gap-2">
                              <XIcon className="size-3" />
                              {itemToStockValue(i)}
                           </ItemActions>
                        ) : null}
                     </Item>
                  </ComboboxItem>
               )}
            </ComboboxList>
         </ComboboxContent>
      </Combobox>
   );
}
