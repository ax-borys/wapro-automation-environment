import {
   ImageIcon,
   LinkIcon,
   TruckIcon,
   WarningIcon,
} from '@phosphor-icons/react';
import { formatGrosze } from '@wae/lib';
import Image from 'next/image';
import type React from 'react';
import type { PositionVat } from '@/entities/order';
import { cn } from '@/lib/utils';
import { Badge } from '../badge';
import {
   Item,
   ItemActions,
   ItemContent,
   ItemMedia,
   ItemTitle,
} from '../item';
import { Marker, MarkerContent, MarkerIcon } from '../marker';
import { TableCell, TableRow } from '../table';
import { Tooltip, TooltipContent, TooltipTrigger } from '../tooltip';
import { VatPill, pill } from './vat-pill';

const itemNoteTones = {
   muted: 'text-muted-foreground',
   warning: 'text-amber-700 dark:text-amber-300',
   danger: 'text-red-600 dark:text-red-400',
} as const;

export type ItemNote = {
   text: string;
   tone: keyof typeof itemNoteTones;
};

export function ItemRow({
   kind,
   imgSrc,
   title,
   href,
   linkedProducts,
   isLinkMissing,
   notes,
   action,
   vat,
   quantity,
   unitGross,
   highlightQuantity,
   isRemoved,
}: {
   kind: 'PRODUCT' | 'DELIVERY';
   /** null = the channel sent no picture. */
   imgSrc: string | null;
   title: string;
   /** Where the title links to (the offer on the channel). */
   href?: string;
   /** WAPRO products this item is recorded as. */
   linkedProducts: Array<{ id: string; name: string; quantity: number }>;
   /** The order can't be recorded until this item is linked to a product. */
   isLinkMissing: boolean;
   /** What happened to the items, e.g. "1 returned". */
   notes: Array<ItemNote>;
   /** What staff can do with the item, e.g. a button that links the offer. */
   action?: React.ReactNode;
   vat: PositionVat;
   quantity: number;
   /** Gross price of one unit, in grosze. */
   unitGross: number;
   /** Marks quantities above one; turn off once there's nothing left to type. */
   highlightQuantity: boolean;
   /** None of the items are in the order anymore. */
   isRemoved: boolean;
}) {
   const linked = linkedProducts.length > 0;

   const titleNode = (
      <ItemTitle
         className={cn('block w-full truncate', isRemoved && 'line-through')}
      >
         {href ? (
            <a
               href={href}
               target="_blank"
               rel="noopener noreferrer"
               className="hover:underline"
            >
               {title}
            </a>
         ) : (
            title
         )}
      </ItemTitle>
   );

   return (
      <TableRow className="hover:bg-transparent">
         <TableCell className="px-0">
            <Item size="sm" className="flex-nowrap p-0">
               {kind === 'PRODUCT' && imgSrc ? (
                  <ItemMedia variant="image">
                     <Image src={imgSrc} alt="" width={32} height={32} />
                  </ItemMedia>
               ) : (
                  <ItemMedia
                     variant="icon"
                     className="size-8 rounded-sm bg-muted text-muted-foreground"
                  >
                     {kind === 'DELIVERY' ? <TruckIcon /> : <ImageIcon />}
                  </ItemMedia>
               )}
               <ItemContent className="min-w-0 gap-0.5">
                  {linked ? (
                     <Tooltip>
                        <TooltipTrigger asChild>{titleNode}</TooltipTrigger>
                        <TooltipContent className="flex flex-col gap-1">
                           <span className="font-medium">Records as</span>
                           {linkedProducts.map((item) => (
                              <span key={item.id}>
                                 {item.quantity} × {item.name}
                              </span>
                           ))}
                        </TooltipContent>
                     </Tooltip>
                  ) : (
                     titleNode
                  )}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                     {linked || isLinkMissing ? (
                        <Marker
                           className={cn(
                              'w-auto gap-1 text-xs',
                              !linked && itemNoteTones.danger,
                           )}
                        >
                           <MarkerIcon className="size-3">
                              {linked ? (
                                 <LinkIcon className="size-3" />
                              ) : (
                                 <WarningIcon className="size-3" />
                              )}
                           </MarkerIcon>
                           <MarkerContent>
                              {linked
                                 ? `${linkedProducts.length} WAPRO ${linkedProducts.length === 1 ? 'product' : 'products'}`
                                 : 'Not linked'}
                           </MarkerContent>
                        </Marker>
                     ) : null}
                     {notes.map(({ text, tone }) => (
                        <span
                           key={text}
                           className={cn('text-xs', itemNoteTones[tone])}
                        >
                           {text}
                        </span>
                     ))}
                  </div>
               </ItemContent>
               {action ? <ItemActions>{action}</ItemActions> : null}
            </Item>
         </TableCell>
         <TableCell className="text-center">
            <VatPill vat={vat} />
         </TableCell>
         <TableCell className="text-center">
            <Badge
               // More than one unit is the easiest thing to miss when typing a receipt.
               variant={
                  highlightQuantity && quantity > 1 ? 'default' : 'outline'
               }
               className={cn(
                  pill,
                  'min-w-9 text-base',
                  !(highlightQuantity && quantity > 1) && 'border-transparent',
               )}
            >
               ×{quantity}
            </Badge>
         </TableCell>
         <TableCell
            className={cn(
               'pr-0 text-right text-base font-semibold tabular-nums',
               isRemoved && 'text-muted-foreground line-through',
            )}
         >
            {formatGrosze(unitGross)}
         </TableCell>
      </TableRow>
   );
}
