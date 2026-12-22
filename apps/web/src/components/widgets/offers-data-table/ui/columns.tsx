import { EditOffer } from '@/components/features/edit-offer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { DataTableFeatures } from '@/components/ui/data-table/data-table-features';
import type { OfferModel } from '@/entities/offer';
import {
   ImageIcon,
   SealCheckIcon,
   WarningIcon,
} from '@phosphor-icons/react';
import { createColumnHelper } from '@tanstack/react-table';
import { EditIcon } from 'lucide-react';
import Image from 'next/image';


const columnHelper = createColumnHelper<DataTableFeatures, OfferModel>();

export const columns = columnHelper.columns([
   columnHelper.accessor('imgSrc', {
      header: () => <div>Preview</div>,
      cell: ({ row: r }) => {
         const { imgSrc } = r.original;

         return (
            <div className="flex w-fit items-center justify-center rounded-xl bg-white p-2 dark:text-background">
               {imgSrc ? (
                  <Image
                     src={imgSrc}
                     alt=""
                     width={96}
                     height={96}
                     className="size-17 max-w-none rounded-md object-contain"
                  />
               ) : (
                  <ImageIcon className="size-17" />
               )}
            </div>
         );
      },
      size: 70,
   }),
   columnHelper.accessor('title', {
      header: () => <div>Title</div>,
      cell: ({ row: r }) => {
         const title = r.getValue<string>('title');

         return <div>{title}</div>;
      },
      minSize: 300,
      size: 900,
      maxSize: 1500,
      sortFn: 'fuzzy',
   }),
   columnHelper.accessor('approved', {
      header: () => <div className="text-center">Approved</div>,
      cell: ({ row: r }) => {
         const approved = r.getValue<boolean>('approved');

         return (
            <div className="flex justify-center">
               {approved ? (
                  <Badge className="bg-green-50  text-green-700 dark:bg-green-950 dark:text-green-300 p-4">
                     <SealCheckIcon className="size-4!" /> Approved
                  </Badge>
               ) : (
                  <Badge className="bg-orange-50 text-orange-700 dark:bg-orange-950 dark:text-orange-300 p-4">
                     <WarningIcon className="size-4!" /> Unapproved
                  </Badge>
               )}
            </div>
         );
      },
      size: 50,
   }),
   columnHelper.accessor('items', {
      header: () => <div className="text-center">Products</div>,
      cell: ({ row: r }) => {
         const quantity = r.original.items.reduce(
            (sum, item) => sum + item.quantity,
            0,
         );

         return (
            <div className="text-center">
               {quantity ? (
                  <Badge variant={'ghost'}>{quantity}</Badge>
               ) : (
                  <Badge variant={'destructive'}>{quantity}</Badge>
               )}
            </div>
         );
      },
      size: 70,
   }),
   columnHelper.display({
      id: 'edit',
      cell: ({ row: r }) => {
         return (
            <div className="flex flex-col w-full">
               <EditOffer
                  offer={r.original}
                  linkedProducts={r.original.items}
                  trigger={
                     <Button variant={'ghost'} aria-label="Edit linked products">
                        <EditIcon />
                     </Button>
                  }
               />
            </div>
         );
      },
      size: 40,
      minSize: 40,
   }),
]);
