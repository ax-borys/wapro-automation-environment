import { ChatCircleTextIcon, NotePencilIcon } from '@phosphor-icons/react';
import type { OrderModel } from '@/entities/order';
import { cn } from '@/lib/utils';
import {
   Item,
   ItemContent,
   ItemDescription,
   ItemGroup,
   ItemMedia,
   ItemTitle,
} from '../item';

const noteKinds = {
   buyer: {
      label: 'Buyer',
      Icon: ChatCircleTextIcon,
      className:
         'bg-amber-50 text-amber-950 dark:bg-amber-950/60 dark:text-amber-50 [&_svg]:text-amber-600 dark:[&_svg]:text-amber-400',
   },
   seller: {
      label: 'Your note',
      Icon: NotePencilIcon,
      className:
         'bg-sky-50 text-sky-950 dark:bg-sky-950/60 dark:text-sky-50 [&_svg]:text-sky-600 dark:[&_svg]:text-sky-400',
   },
} as const;

/**
 * The buyer's message from checkout and the seller's own Allegro note, shown in
 * full because they often change what goes into the parcel. Nothing when both
 * are empty.
 */
export function OrderCardNotes({
   order: { buyerNote, sellerNote },
}: {
   order: OrderModel['original'];
}) {
   const notes = (
      [
         ['buyer', buyerNote],
         ['seller', sellerNote],
      ] as const
   ).filter(
      (note): note is readonly [keyof typeof noteKinds, string] => !!note[1],
   );

   if (!notes.length) {
      return null;
   }

   return (
      <ItemGroup
         className={cn('grid gap-2', notes.length > 1 && 'sm:grid-cols-2')}
      >
         {notes.map(([kind, text]) => {
            const { label, Icon, className } = noteKinds[kind];

            return (
               <Item
                  key={kind}
                  size="sm"
                  className={cn('flex-nowrap items-start', className)}
               >
                  <ItemMedia variant="icon">
                     <Icon weight="fill" />
                  </ItemMedia>
                  <ItemContent className="min-w-0">
                     <ItemTitle>{label}</ItemTitle>
                     <ItemDescription className="line-clamp-none wrap-break-word whitespace-pre-line text-current">
                        {text}
                     </ItemDescription>
                  </ItemContent>
               </Item>
            );
         })}
      </ItemGroup>
   );
}
