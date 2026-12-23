import {
   leftQuantity,
   refundNeededQuantity,
   refundedQuantity,
} from '@wae/kernel';
import { formatGrosze } from '@wae/lib';
import type React from 'react';
import type { OrderModel, PositionModel } from '@/entities/order';
import {
   isMissingProduct,
   offerUrl,
   productsOfPosition,
   vatOfPosition,
} from '@/entities/order';
import {
   Table,
   TableBody,
   TableCell,
   TableFooter,
   TableHead,
   TableHeader,
   TableRow,
} from '../table';
import type { ItemNote } from './item-row';
import { ItemRow } from './item-row';

function ItemsTable({
   totalGross,
   children,
}: {
   /** Order total in grosze. */
   totalGross: number;
   children: React.ReactNode;
}) {
   return (
      <Table className="table-fixed">
         <TableHeader>
            <TableRow className="hover:bg-transparent">
               <TableHead className="h-8 px-0 text-[11px] tracking-wide text-muted-foreground uppercase">
                  Item
               </TableHead>
               <TableHead className="h-8 w-20 text-center text-[11px] tracking-wide text-muted-foreground uppercase">
                  VAT
               </TableHead>
               <TableHead className="h-8 w-16 text-center text-[11px] tracking-wide text-muted-foreground uppercase">
                  Qty
               </TableHead>
               <TableHead className="h-8 w-32 pr-0 text-right text-[11px] tracking-wide text-muted-foreground uppercase">
                  Gross / pc
               </TableHead>
            </TableRow>
         </TableHeader>
         <TableBody>{children}</TableBody>
         <TableFooter className="bg-transparent">
            <TableRow className="hover:bg-transparent">
               <TableCell className="px-0" colSpan={3}>
                  Total
               </TableCell>
               <TableCell className="pr-0 text-right text-lg font-bold tabular-nums">
                  {formatGrosze(totalGross)}
               </TableCell>
            </TableRow>
         </TableFooter>
      </Table>
   );
}

/** What happened to the position's items, e.g. "1 returned". */
function notesOf(
   order: OrderModel['original'],
   position: PositionModel,
): Array<ItemNote> {
   const notes: Array<[number, string, ItemNote['tone']]> = [
      // Still in the order: recorded, or held by a parcel.
      [
         refundNeededQuantity(order, position),
         'cancelled on the channel',
         'danger',
      ],
      // The card's quantity is what's left, so say how many there were.
      [position.removedQuantity, `of ${position.quantity} removed`, 'warning'],
      [position.restoredQuantity, 'restored', 'muted'],
      [refundedQuantity(order, position), 'refunded', 'muted'],
      [position.returnedQuantity, 'returned', 'muted'],
   ];

   return notes.flatMap(([count, what, tone]) =>
      count > 0 ? [{ text: `${count} ${what}`, tone }] : [],
   );
}

/**
 * The order's items and delivery. VAT, quantity and unit gross get their own
 * columns, because they are what gets typed into the cash register.
 */
export function OrderCardItems({
   order,
   renderAction,
}: {
   order: OrderModel['original'];
   /** What staff can do with a position, e.g. a button that links the offer. */
   renderAction?: (position: PositionModel) => React.ReactNode;
}) {
   const isPending = order.status === 'PENDING';

   return (
      <ItemsTable totalGross={order.total}>
         {order.positions.map((position) => {
            const left = leftQuantity(position);
            const isRemoved = left === 0;

            return (
               <ItemRow
                  key={position.id}
                  kind={position.kind}
                  imgSrc={position.imgSrc}
                  title={position.title}
                  href={
                     position.offer
                        ? offerUrl(order.channel.type, position.offer.externalId)
                        : undefined
                  }
                  linkedProducts={productsOfPosition(position).map(
                     ({ product, quantity }) => ({
                        id: product.id,
                        name: product.name,
                        quantity,
                     }),
                  )}
                  isLinkMissing={isPending && isMissingProduct(position)}
                  notes={notesOf(order, position)}
                  action={renderAction?.(position)}
                  vat={vatOfPosition(position)}
                  quantity={isRemoved ? position.quantity : left}
                  unitGross={position.unitPrice}
                  highlightQuantity={isPending && !isRemoved}
                  isRemoved={isRemoved}
               />
            );
         })}
      </ItemsTable>
   );
}
