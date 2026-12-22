import Image from 'next/image';
import {
   ArrowSquareOutIcon,
   ChatCircleTextIcon,
   CreditCardIcon,
   HandCoinsIcon,
   ImageIcon,
   InfoIcon,
   InvoiceIcon,
   LinkIcon,
   NotePencilIcon,
   ReceiptIcon,
   TruckIcon,
   WarningIcon,
} from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import React from 'react';
import type { Address, FullOrder } from '@wae/contract';
import { formatGrosze } from '@wae/lib';
import type { OrderStage, PositionVat } from '@/entities/order';
import { Badge } from './badge';
import { Kbd } from '@/components/ui/kbd';
import { Button } from './button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from './card';
import {
   Item,
   ItemGroup,
   ItemActions,
   ItemContent,
   ItemDescription,
   ItemMedia,
   ItemTitle,
} from './item';
import { Marker, MarkerContent, MarkerIcon } from './marker';
import {
   Table,
   TableBody,
   TableCell,
   TableFooter,
   TableHead,
   TableHeader,
   TableRow,
} from './table';
import { Tooltip, TooltipContent, TooltipTrigger } from './tooltip';

/* ------------------------------------------------------------------ */
/* Card layout: what was bought on the left (main), everything needed  */
/* to record it on the right (aside).                                  */
/* ------------------------------------------------------------------ */

export function OrderCard({
   className,
   rail,
   muted,
   children,
   ...props
}: React.ComponentProps<typeof Card> & {
   /** Coloured left edge: needs an invoice, or needs staff to look at it. */
   rail?: 'invoice' | 'attention';
   /** Fades the card, e.g. for a cancelled order. */
   muted?: boolean;
}) {
   return (
      <Card
         size="sm"
         className={cn(
            'relative grid gap-0 py-0 pl-2 lg:grid-cols-[1fr_300px]',
            muted && 'opacity-60',
            className,
         )}
         {...props}
      >
         {rail ? (
            <span
               aria-hidden
               className={cn(
                  'absolute inset-y-0 left-0 w-1.5',
                  rail === 'invoice' ? 'bg-violet-500' : 'bg-red-500',
               )}
            />
         ) : null}
         {children}
      </Card>
   );
}

export function OrderCardMain({
   className,
   ...props
}: React.ComponentProps<typeof CardContent>) {
   return (
      <CardContent className={cn('min-w-0 gap-4 py-4', className)} {...props} />
   );
}

export function OrderCardAside({
   className,
   ...props
}: React.ComponentProps<typeof CardContent>) {
   return (
      <CardContent
         className={cn(
            'gap-4 border-t bg-muted/40 py-4 lg:border-t-0 lg:border-l',
            className,
         )}
         {...props}
      />
   );
}

/** Header row inside the main column, which already has the card's padding. */
export function OrderCardHeader({
   className,
   ...props
}: React.ComponentProps<typeof CardHeader>) {
   return (
      <CardHeader className={cn('items-center px-0', className)} {...props} />
   );
}

export function OrderCardTitle({
   className,
   ...props
}: React.ComponentProps<typeof CardTitle>) {
   return (
      <CardTitle
         className={cn('flex items-center gap-3', className)}
         {...props}
      />
   );
}

export const OrderCardAction = CardAction;

/** "Order #8f2c1a40" linking to the order; the full id shows on hover. */
export function OrderCardLink({
   externalId,
   href,
   className,
}: {
   externalId: string;
   /** None when the channel has no page for it. */
   href?: string;
   className?: string;
}) {
   const label = (
      <>
         Order <span className="font-mono">#{externalId.slice(-8)}</span>
      </>
   );

   if (!href) {
      return (
         <span title={externalId} className={cn('text-base', className)}>
            {label}
         </span>
      );
   }

   return (
      <Button
         asChild
         variant="link"
         className={cn('h-auto px-0 text-base text-foreground', className)}
      >
         <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            title={externalId}
         >
            {label}
            <ArrowSquareOutIcon className="text-muted-foreground" />
         </a>
      </Button>
   );
}

/* ------------------------------------------------------------------ */
/* Items: VAT, quantity and unit gross get their own columns, because  */
/* they are what gets typed into the cash register.                    */
/* ------------------------------------------------------------------ */

export function OrderCardItems({
   totalGross,
   children,
   className,
}: {
   /** Order total in grosze. */
   totalGross: number;
   children: React.ReactNode;
   className?: string;
}) {
   return (
      <Table className={cn('table-fixed', className)}>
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

const pill =
   'h-7 min-w-12 rounded-md px-1.5 text-sm font-semibold tabular-nums';

function OrderCardVat({ vat }: { vat: PositionVat }) {
   if (vat.type === 'unknown') {
      return (
         <Badge
            variant="outline"
            title="Unknown until it is linked to a product"
            className={cn(pill, 'border-dashed text-muted-foreground')}
         >
            —
         </Badge>
      );
   }

   if (vat.type === 'mixed') {
      return (
         <Tooltip>
            <TooltipTrigger asChild>
               <Badge
                  variant="outline"
                  tabIndex={0}
                  className={cn(
                     pill,
                     'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200',
                  )}
               >
                  Mixed
               </Badge>
            </TooltipTrigger>
            <TooltipContent>
               Products in this offer have different VAT rates:{' '}
               {vat.rates.map((rate) => `${rate}%`).join(', ')}
            </TooltipContent>
         </Tooltip>
      );
   }

   return (
      <Badge
         variant="outline"
         className={cn(
            pill,
            // Anything but the standard rate is easy to miss on a receipt.
            vat.rate !== 23 &&
               'border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-200',
         )}
      >
         {vat.rate}%
      </Badge>
   );
}

const itemNoteTones = {
   muted: 'text-muted-foreground',
   warning: 'text-amber-700 dark:text-amber-300',
   danger: 'text-red-600 dark:text-red-400',
} as const;

export type OrderCardItemNote = {
   text: string;
   tone: keyof typeof itemNoteTones;
};

export function OrderCardItem({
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
   notes: Array<OrderCardItemNote>;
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
            <OrderCardVat vat={vat} />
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

/* ------------------------------------------------------------------ */
/* Recipient and delivery                                              */
/* ------------------------------------------------------------------ */

const calloutTones = {
   danger: {
      Icon: WarningIcon,
      className:
         'border-destructive/40 bg-destructive/5 [&_[data-slot=item-media]]:text-destructive',
   },
   info: {
      Icon: InfoIcon,
      className: 'border-border bg-muted/50',
   },
} as const;

/** Something staff should know or decide about the order. */
export function OrderCardCallout({
   tone,
   title,
   children,
   action,
}: {
   tone: keyof typeof calloutTones;
   title: string;
   children: React.ReactNode;
   action?: React.ReactNode;
}) {
   const { Icon, className } = calloutTones[tone];

   return (
      <Item
         size="sm"
         role={tone === 'danger' ? 'alert' : undefined}
         className={cn('items-start', className)}
      >
         <ItemMedia variant="icon">
            <Icon />
         </ItemMedia>
         <ItemContent className="min-w-0">
            <ItemTitle>{title}</ItemTitle>
            <ItemDescription className="line-clamp-none wrap-break-word">
               {children}
            </ItemDescription>
         </ItemContent>
         {action ? <ItemActions>{action}</ItemActions> : null}
      </Item>
   );
}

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
   buyerNote,
   sellerNote,
   className,
}: {
   buyerNote: string | null;
   sellerNote: string | null;
   className?: string;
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
         className={cn(
            'grid gap-2',
            notes.length > 1 && 'sm:grid-cols-2',
            className,
         )}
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

export function OrderCardRecipient({
   name,
   placedAt,
   className,
}: {
   name: string;
   placedAt: Date;
   className?: string;
}) {
   return (
      <Item size="xs" className={cn('flex-nowrap p-0', className)}>
         <ItemContent className="min-w-0">
            <ItemTitle>{name}</ItemTitle>
            <ItemDescription>
               Ordered {format(placedAt, 'd MMM, HH:mm')}
            </ItemDescription>
         </ItemContent>
      </Item>
   );
}

export function OrderCardDelivery({
   title,
   address,
   packages,
   className,
}: {
   title: string;
   address: Pick<
      Address,
      'street' | 'postalCode' | 'city' | 'countryCode'
   > | null;
   packages: number;
   className?: string;
}) {
   return (
      <Item size="xs" className={cn('flex-nowrap p-0', className)}>
         <ItemContent className="min-w-0">
            <ItemTitle>
               {title}
               <span className="font-normal text-muted-foreground">
                  · {packages} {packages === 1 ? 'package' : 'packages'}
               </span>
            </ItemTitle>
            <ItemDescription className="line-clamp-1">
               {address
                  ? `${address.street}, ${address.postalCode} ${address.city}, ${address.countryCode}`
                  : 'No address given'}
            </ItemDescription>
         </ItemContent>
      </Item>
   );
}

/* ------------------------------------------------------------------ */
/* Aside: status, document, payment, totals, numbers, actions          */
/* ------------------------------------------------------------------ */

const stageMeta: Record<
   OrderStage,
   {
      label: string;
      hint: (documentType: FullOrder['requiredDocumentType']) => string;
      dot: string;
      chip: string;
   }
> = {
   outdated: {
      label: 'Outdated',
      hint: () => 'The channel changed this order, but the change could not be saved.',
      dot: 'bg-red-500',
      chip: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
   },
   empty: {
      label: 'Nothing to record',
      hint: () => 'The channel removed every item. Restore an item or cancel the order.',
      dot: 'bg-muted-foreground',
      chip: 'bg-muted text-muted-foreground',
   },
   'on-hold': {
      label: 'On hold',
      hint: () => 'Shipping is suspended. Change its status to record the order.',
      dot: 'bg-amber-500',
      chip: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
   },
   unlinked: {
      label: 'Not linked',
      hint: () => 'Link every offer and delivery to WAPRO products first.',
      dot: 'bg-red-500',
      chip: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
   },
   'needs-number': {
      label: 'Needs number',
      hint: (type) =>
         type === 'INVOICE'
            ? 'Enter the invoice number issued in WAPRO.'
            : 'Enter the fiscal number printed on the receipt.',
      dot: 'bg-amber-500',
      chip: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
   },
   ready: {
      label: 'Ready to record',
      hint: () => 'Everything is in place. Record it in WAPRO.',
      dot: 'bg-blue-500',
      chip: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
   },
   recording: {
      label: 'Recording…',
      hint: () => 'Saving the document in WAPRO.',
      dot: 'bg-blue-500 animate-pulse',
      chip: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
   },
   recorded: {
      label: 'Recorded',
      hint: () => 'Document saved in WAPRO.',
      dot: 'bg-green-500',
      chip: 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300',
   },
   cancelled: {
      label: 'Cancelled',
      hint: () => 'Nothing to record.',
      dot: 'bg-muted-foreground',
      chip: 'bg-muted text-muted-foreground',
   },
   'refund-needed': {
      label: 'Refund needed',
      hint: () => 'Items were removed after shipping. Confirm the refund.',
      dot: 'bg-red-500',
      chip: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
   },
   'partially-refunded': {
      label: 'Partly refunded',
      hint: () => 'Some of the money was given back.',
      dot: 'bg-amber-500',
      chip: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
   },
   refunded: {
      label: 'Refunded',
      hint: () => 'All of the money was given back.',
      dot: 'bg-muted-foreground',
      chip: 'bg-muted text-muted-foreground',
   },
};

export function OrderCardStageBadge({
   stage,
   ...props
}: React.ComponentProps<typeof Badge> & { stage: OrderStage }) {
   const { chip, dot, label } = stageMeta[stage];

   return (
      <Badge className={cn('h-6 gap-1.5 px-2.5', chip)} {...props}>
         <span className={cn('size-1.5 rounded-full', dot)} />
         {label}
      </Badge>
   );
}

export function OrderCardStatus({
   stage,
   documentType,
}: {
   stage: OrderStage;
   documentType: FullOrder['requiredDocumentType'];
}) {
   return (
      <div className="flex flex-col gap-1.5">
         <OrderCardStageBadge stage={stage} role="status" />
         <p className="text-xs text-muted-foreground">
            {stageMeta[stage].hint(documentType)}
         </p>
      </div>
   );
}

export function OrderCardDocumentType({
   type,
}: {
   type: FullOrder['requiredDocumentType'];
}) {
   const invoice = type === 'INVOICE';

   return (
      <Marker className={cn(invoice && 'text-violet-700 dark:text-violet-300')}>
         <MarkerIcon>{invoice ? <InvoiceIcon /> : <ReceiptIcon />}</MarkerIcon>
         <MarkerContent>{invoice ? 'Invoice' : 'Receipt'}</MarkerContent>
      </Marker>
   );
}

export function OrderCardPayment({
   type,
}: {
   type: FullOrder['paymentType'];
}) {
   const prepaid = type === 'PREPAID';

   return (
      <Marker className={cn(!prepaid && 'text-amber-700 dark:text-amber-300')}>
         <MarkerIcon>
            {prepaid ? <CreditCardIcon /> : <HandCoinsIcon />}
         </MarkerIcon>
         <MarkerContent>
            {prepaid ? 'Paid online' : 'Cash on delivery'}
         </MarkerContent>
      </Marker>
   );
}

type ShippingStatus = NonNullable<FullOrder['fulfillment']>['status'];

const shippingLabels: Record<ShippingStatus, string> = {
   PENDING: 'Not packed yet',
   PREPARING: 'Being packed',
   READY: 'Ready to ship',
   SUSPENDED: 'On hold',
   SHIPPED: 'Shipped',
   PARTIALLY_RETURNED: 'Partly returned',
   RETURNED: 'Returned',
   DELIVERED: 'Delivered by hand',
   CANCELLED: 'Nothing to ship',
};

export const shippingLabel = (status: ShippingStatus) => shippingLabels[status];

export function OrderCardShipping({ status }: { status: ShippingStatus }) {
   return (
      <Marker
         className={cn(
            status === 'SUSPENDED' && 'text-amber-700 dark:text-amber-300',
         )}
      >
         <MarkerIcon>
            <TruckIcon />
         </MarkerIcon>
         <MarkerContent>{shippingLabel(status)}</MarkerContent>
      </Marker>
   );
}

/** null = not known while something isn't linked to a product. */
const taxAmount = (value: number | null) =>
   value === null ? (
      <span title="Unknown until everything is linked">—</span>
   ) : (
      formatGrosze(value)
   );

/** Amounts in grosze. */
export function OrderCardTotals({
   tax,
   gross,
   refunded,
}: {
   /** Left out once recorded: the document has them. Null = not known yet. */
   tax?: { net: number | null; vat: number | null };
   gross: number;
   refunded: number;
}) {
   return (
      <dl className="grid grid-cols-2 gap-y-1 text-sm">
         {tax ? (
            <>
               <dt className="text-muted-foreground">Net</dt>
               <dd className="text-right tabular-nums">{taxAmount(tax.net)}</dd>
               <dt className="text-muted-foreground">VAT</dt>
               <dd className="text-right tabular-nums">{taxAmount(tax.vat)}</dd>
            </>
         ) : null}
         <dt className="font-medium">Gross</dt>
         <dd className="text-right text-lg font-semibold tabular-nums">
            {formatGrosze(gross)}
         </dd>
         {refunded ? (
            <>
               <dt className="text-muted-foreground">Refunded</dt>
               <dd className="text-right tabular-nums">
                  {formatGrosze(-refunded)}
               </dd>
            </>
         ) : null}
      </dl>
   );
}

type Appearance = { icon: React.ReactNode; label: React.ReactNode };

export function OrderCardActionButton({
   isPending,
   idle,
   pending,
   shortcut,
   ...props
}: Omit<React.ComponentProps<typeof Button>, 'children'> & {
   isPending: boolean;
   idle: Appearance;
   pending: Appearance;
   /**
    * Keyboard shortcut badge. Its space is always kept, so the label doesn't
    * jump when the shortcut moves to or from this button.
    */
   shortcut?: { key: string; active: boolean };
}) {
   if (isPending) {
      return (
         <Button variant="secondary" disabled className={props.className}>
            <Marker role="status">
               <MarkerIcon className="animate-spin">{pending.icon}</MarkerIcon>
               <MarkerContent className="shimmer">
                  {pending.label}
               </MarkerContent>
            </Marker>
         </Button>
      );
   }

   return (
      <Button
         aria-keyshortcuts={shortcut?.active ? shortcut.key : undefined}
         {...props}
      >
         {idle.icon}
         {idle.label}
         {shortcut ? (
            <Kbd
               aria-hidden
               className={cn(
                  'ml-1 bg-primary-foreground/15 text-primary-foreground',
                  !shortcut.active && 'invisible',
               )}
            >
               {shortcut.key}
            </Kbd>
         ) : null}
      </Button>
   );
}
