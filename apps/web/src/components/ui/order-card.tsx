import Image from 'next/image';
import {
   ArrowSquareOutIcon,
   CashRegisterIcon,
   ChatCircleTextIcon,
   CreditCardIcon,
   CopyIcon,
   HandCoinsIcon,
   InvoiceIcon,
   LinkIcon,
   NotePencilIcon,
   ReceiptIcon,
   SealCheckIcon,
   TruckIcon,
   UserIcon,
   WarningIcon,
} from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import currency from 'currency.js';
import { format } from 'date-fns';
import React from 'react';
import type { Address } from '@wae/types';
import type { OfferVat } from '@/entities/offer';
import type { OrderModel, OrderStage } from '@/entities/order';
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

const formatPln = (value: currency.Any) =>
   currency(value, {
      decimal: ',',
      separator: ' ',
      pattern: '# !',
      symbol: 'zł',
   }).format();

/* ------------------------------------------------------------------ */
/* Badges, still used by the receipt card and the repository table.    */
/* ------------------------------------------------------------------ */

export function BadgePaid({
   className,
   ...props
}: React.ComponentProps<typeof Badge>) {
   return (
      <Badge
         className={cn(
            'ml-auto text-sm p-4 bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300',
            className,
         )}
      >
         <SealCheckIcon className="size-4!" />
         Paid
      </Badge>
   );
}

export function BadgePickup({ ...props }: React.ComponentProps<typeof Badge>) {
   return (
      <Badge className="ml-auto p-4 text-sm bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
         <HandCoinsIcon className="size-4!" />
         Pickup
      </Badge>
   );
}

export function BadgeReceiptNumber({
   value,
   ...props
}: React.ComponentProps<typeof Badge> & {
   value: string;
}) {
   return (
      <Badge className="ml-auto p-4 underline font-medium bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300">
         <CopyIcon className="size-4!" />
         {value}
      </Badge>
   );
}

export function BadgeFiskalNumber({
   value,
   ...props
}: React.ComponentProps<typeof Badge> & {
   value: number | string;
}) {
   return (
      <Badge className="ml-auto p-4 font-medium bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
         <CashRegisterIcon className="size-4!" />
         {value}
      </Badge>
   );
}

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
   /** Coloured left edge; `invoice` flags orders that need an invoice. */
   rail?: 'invoice';
   /** Fades the card, e.g. for a cancelled order. */
   muted?: boolean;
}) {
   return (
      <Card
         size="sm"
         className={cn(
            'relative grid gap-0 py-0 pl-2 md:grid-cols-[1fr_300px]',
            muted && 'opacity-60',
            className,
         )}
         {...props}
      >
         {rail === 'invoice' ? (
            <span
               aria-hidden
               className="absolute inset-y-0 left-0 w-1.5 bg-violet-500"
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
            'gap-4 border-t bg-muted/40 py-4 md:border-t-0 md:border-l',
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
   href: string;
   className?: string;
}) {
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
            Order{' '}
            <span className="font-mono">
               #{externalId.slice(externalId.length - 8)}
            </span>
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
                  {formatPln(currency(totalGross, { fromCents: true }))}
               </TableCell>
            </TableRow>
         </TableFooter>
      </Table>
   );
}

const pill =
   'h-7 min-w-12 rounded-md px-1.5 text-sm font-semibold tabular-nums';

function OrderCardVat({ vat }: { vat: OfferVat }) {
   if (vat.type === 'unknown') {
      return (
         <Badge
            variant="outline"
            title="Unknown until the offer is linked"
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

export function OrderCardItem({
   kind,
   imgSrc,
   title,
   href,
   linkedProducts,
   linkAction,
   vat,
   quantity,
   unitGross,
   highlightQuantity,
}: {
   kind: 'product' | 'delivery';
   imgSrc: string;
   title: string;
   /** Where the title links to (the offer on Allegro); none for delivery. */
   href?: string;
   /** WAPRO products this item is recorded as; empty when the offer isn't linked. */
   linkedProducts: Array<{ name: string; quantity: number }>;
   /** Shown when the offer isn't linked, e.g. a button that opens EditOffer. */
   linkAction?: React.ReactNode;
   vat: OfferVat;
   quantity: number;
   /** Gross price of one unit, in grosze. */
   unitGross: number;
   /** Marks quantities above one; turn off once there's nothing left to type. */
   highlightQuantity: boolean;
}) {
   const linked = linkedProducts.length > 0;

   const titleNode = (
      <ItemTitle className="block w-full truncate">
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
               {kind === 'delivery' ? (
                  <ItemMedia
                     variant="icon"
                     className="size-8 rounded-sm bg-muted text-muted-foreground"
                  >
                     <TruckIcon />
                  </ItemMedia>
               ) : (
                  <ItemMedia variant="image">
                     <Image src={imgSrc} alt="" width={32} height={32} />
                  </ItemMedia>
               )}
               <ItemContent className="min-w-0 gap-0.5">
                  {linked ? (
                     <Tooltip>
                        <TooltipTrigger asChild>{titleNode}</TooltipTrigger>
                        <TooltipContent className="flex flex-col gap-1">
                           <span className="font-medium">Records as</span>
                           {linkedProducts.map((item) => (
                              <span key={item.name}>
                                 {item.quantity} × {item.name}
                              </span>
                           ))}
                        </TooltipContent>
                     </Tooltip>
                  ) : (
                     titleNode
                  )}
                  <Marker
                     className={cn(
                        'gap-1 text-xs',
                        !linked && 'text-red-600 dark:text-red-400',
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
               </ItemContent>
               {linked ? null : <ItemActions>{linkAction}</ItemActions>}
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
         <TableCell className="pr-0 text-right text-base font-semibold tabular-nums">
            {formatPln(currency(unitGross, { fromCents: true }))}
         </TableCell>
      </TableRow>
   );
}

/* ------------------------------------------------------------------ */
/* Recipient and delivery                                              */
/* ------------------------------------------------------------------ */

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
   preparedAt,
   className,
}: {
   name: string;
   preparedAt: Date | string | null;
   className?: string;
}) {
   return (
      <Item size="xs" className={cn('flex-nowrap p-0', className)}>
         <ItemContent className="min-w-0">
            <ItemTitle>{name}</ItemTitle>
            <ItemDescription>
               Prepared{' '}
               {preparedAt ? format(new Date(preparedAt), 'd MMM, HH:mm') : '—'}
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
   address: Pick<Address, 'street' | 'postalCode' | 'city' | 'countryCode'>;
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
               {address.street}, {address.postalCode} {address.city},{' '}
               {address.countryCode}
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
      hint: (documentType: OrderModel['requiredDocumentType']) => string;
      dot: string;
      chip: string;
   }
> = {
   blocked: {
      label: 'Offer not linked',
      hint: () => 'Link every offer to WAPRO products before recording.',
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
      hint: () => 'The buyer cancelled this order. Nothing to record.',
      dot: 'bg-muted-foreground',
      chip: 'bg-muted text-muted-foreground',
   },
};

export function OrderCardStatus({
   stage,
   documentType,
}: {
   stage: OrderStage;
   documentType: OrderModel['requiredDocumentType'];
}) {
   const meta = stageMeta[stage];

   return (
      <div className="flex flex-col gap-1.5">
         <Badge role="status" className={cn('h-6 gap-1.5 px-2.5', meta.chip)}>
            <span className={cn('size-1.5 rounded-full', meta.dot)} />
            {meta.label}
         </Badge>
         <p className="text-xs text-muted-foreground">
            {meta.hint(documentType)}
         </p>
      </div>
   );
}

export function OrderCardDocumentType({
   type,
}: {
   type: OrderModel['requiredDocumentType'];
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
   method,
}: {
   method: OrderModel['original']['paymentMethod'];
}) {
   const prepaid = method === 'PREPAID';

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

export function OrderCardTotals({
   net,
   vat,
   gross,
}: {
   net: currency | null;
   vat: currency | null;
   gross: currency;
}) {
   const unknown = <span title="Unknown until every offer is linked">—</span>;

   return (
      <dl className="grid grid-cols-2 gap-y-1 text-sm">
         <dt className="text-muted-foreground">Net</dt>
         <dd className="text-right tabular-nums">
            {net ? formatPln(net) : unknown}
         </dd>
         <dt className="text-muted-foreground">VAT</dt>
         <dd className="text-right tabular-nums">
            {vat ? formatPln(vat) : unknown}
         </dd>
         <dt className="font-medium">Gross</dt>
         <dd className="text-right text-lg font-semibold tabular-nums">
            {formatPln(gross)}
         </dd>
      </dl>
   );
}

type Appearance = { icon: React.ReactNode; label: React.ReactNode };

export function OrderCardActionButton({
   status,
   idle,
   pending,
   done,
   shortcut,
   ...props
}: Omit<React.ComponentProps<typeof Button>, 'children'> & {
   status: 'RECORD' | 'RECORDED' | 'RECORDING';
   idle: Appearance;
   pending: Appearance & { spin?: boolean };
   done: Appearance;
   /**
    * Keyboard shortcut badge. Its space is always kept, so the label doesn't
    * jump when the shortcut moves to or from this button.
    */
   shortcut?: { key: string; active: boolean };
}) {
   if (status === 'RECORD') {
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

   const isPending = status === 'RECORDING';
   const { icon, label } = isPending ? pending : done;
   const spin = !!pending.spin;

   return (
      <Button
         variant={isPending ? 'secondary' : 'outline'}
         disabled={isPending}
         className={props.className}
      >
         <Marker role="status">
            <MarkerIcon className={cn(isPending && spin && 'animate-spin')}>
               {icon}
            </MarkerIcon>
            <MarkerContent className={cn(isPending && 'shimmer')}>
               {label}
            </MarkerContent>
         </Marker>
      </Button>
   );
}
