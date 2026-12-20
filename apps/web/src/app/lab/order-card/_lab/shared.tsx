'use client';

import { useEffect, useRef, useState } from 'react';
import currency from 'currency.js';
import { format } from 'date-fns';
import {
   ArrowSquareOutIcon,
   CheckIcon,
   CopyIcon,
   DotsThreeVerticalIcon,
   InvoiceIcon,
   PackageIcon,
   ProhibitIcon,
   ReceiptIcon,
   SealCheckIcon,
   SpinnerIcon,
   TruckIcon,
   WarningIcon,
   HandCoinsIcon,
   CreditCardIcon,
   LinkIcon,
   CashRegisterIcon,
   ChatCircleTextIcon,
   NotePencilIcon,
} from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Kbd } from '@/components/ui/kbd';
import {
   Tooltip,
   TooltipContent,
   TooltipTrigger,
} from '@/components/ui/tooltip';
import {
   Popover,
   PopoverContent,
   PopoverTrigger,
} from '@/components/ui/popover';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuGroup,
   DropdownMenuItem,
   DropdownMenuLabel,
   DropdownMenuSeparator,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { LabOrder, LabPosition } from './demo-orders';

/* ---------- State ---------- */

export type Stage =
   | 'cancelled'
   | 'blocked'
   | 'needs-number'
   | 'ready'
   | 'recording'
   | 'recorded';

export function getStage(order: LabOrder): Stage {
   if (order.cancelled) {
      return 'cancelled';
   }
   if (order.status === 'RECORDED') {
      return 'recorded';
   }
   if (order.status === 'RECORDING') {
      return 'recording';
   }
   if (getUnlinked(order).length) {
      return 'blocked';
   }
   return getDocumentNumber(order) ? 'ready' : 'needs-number';
}

export const getUnlinked = (order: LabOrder) =>
   order.positions.filter((p) => !p.linkedProducts.length);

export const getDocumentNumber = (order: LabOrder) =>
   order.documentType === 'INVOICE' ? order.invoiceNumber : order.fiscalNumber;

/** One order plus its simulated actions; a card needs nothing else. */
export type Lab = {
   order: LabOrder;
   stage: Stage;
   isSelected: boolean;
   toggleSelected: () => void;
   setNumber: (value: string) => void;
   linkOffer: (positionId: string) => void;
   setDocumentType: (documentType: LabOrder['documentType']) => void;
   cancel: () => void;
   record: () => void;
};

/** Marks a position as linked, the way EditOffer would after mapping it. */
export const linkPosition = (p: LabPosition): LabPosition => ({
   ...p,
   linkedProducts: [{ name: p.title, quantity: 1 }],
});

/** Local, simulated version of the real order actions. */
export function useLabOrder(initial: LabOrder): Lab {
   const [order, setOrder] = useState(initial);
   const [isSelected, setIsSelected] = useState(false);
   const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

   useEffect(() => () => clearTimeout(timer.current), []);

   const patch = (next: Partial<LabOrder>) =>
      setOrder((o) => ({ ...o, ...next }));

   return {
      order,
      stage: getStage(order),
      isSelected,
      toggleSelected: () => setIsSelected((s) => !s),
      setNumber: (value: string) =>
         order.documentType === 'INVOICE'
            ? patch({ invoiceNumber: value || null })
            : patch({ fiscalNumber: Number(value) || null }),
      linkOffer: (positionId: string) =>
         patch({
            positions: order.positions.map((p) =>
               p.id === positionId ? linkPosition(p) : p,
            ),
         }),
      setDocumentType: (documentType: LabOrder['documentType']) =>
         patch({ documentType }),
      cancel: () => patch({ cancelled: true }),
      record: () => {
         patch({ status: 'RECORDING' });
         timer.current = setTimeout(
            () =>
               setOrder((o) => ({
                  ...o,
                  status: 'RECORDED',
                  receiptNumber:
                     o.documentType === 'RECEIPT' ? 'PAR 1194/12/2026' : null,
               })),
            1600,
         );
      },
   };
}

/* ---------- Formatting ---------- */

export const formatPln = (value: currency.Any) =>
   currency(value, {
      decimal: ',',
      separator: ' ',
      pattern: '# !',
      symbol: 'zł',
   }).format();

export const formatDate = (iso: string | null) =>
   iso ? format(new Date(iso), 'd MMM, HH:mm') : '—';

export const recipientName = (order: LabOrder) =>
   order.recipient.firstName && order.recipient.lastName
      ? `${order.recipient.firstName} ${order.recipient.lastName}`
      : order.recipient.companyName;

export const shortId = (externalId: string) => externalId.slice(0, 8);

export const lineGross = (p: LabPosition) =>
   currency(p.priceCents, { fromCents: true });

export const lineNet = (p: LabPosition) => lineGross(p).divide(1 + p.tax / 100);

/** Sums lines with each line's own VAT rate (the current card divides by 1.23). */
export function getTotals(order: LabOrder) {
   const gross = order.positions.reduce(
      (sum, p) => sum.add(lineGross(p)),
      currency(0),
   );
   const net = order.positions.reduce(
      (sum, p) => sum.add(lineNet(p)),
      currency(0),
   );
   const byRate = new Map<number, currency>();
   for (const p of order.positions) {
      const vat = lineGross(p).subtract(lineNet(p));
      byRate.set(p.tax, (byRate.get(p.tax) ?? currency(0)).add(vat));
   }
   return { gross, net, vat: gross.subtract(net), byRate };
}

export const allegroOrderUrl = (externalId: string) =>
   `https://salescenter.allegro.com/orders?query=${externalId}`;

export const allegroOfferUrl = (externalId: string) =>
   `https://salescenter.allegro.com/my-assortment?limit=20&phrase=${externalId}&sellingMode.format=BUY_NOW&context.marketplace=allegro-pl`;

/* ---------- Status ---------- */

export const stageMeta: Record<
   Stage,
   {
      label: string;
      hint: (order: LabOrder) => string;
      dot: string;
      chip: string;
      rail: string;
   }
> = {
   blocked: {
      label: 'Offer not linked',
      hint: (o) => {
         const n = getUnlinked(o).length;
         return `Link ${n} ${n === 1 ? 'offer' : 'offers'} to WAPRO products before recording.`;
      },
      dot: 'bg-red-500',
      chip: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
      rail: 'bg-red-500',
   },
   'needs-number': {
      label: 'Needs number',
      hint: (o) =>
         o.documentType === 'INVOICE'
            ? 'Enter the invoice number issued in WAPRO.'
            : 'Enter the fiscal number printed on the receipt.',
      dot: 'bg-amber-500',
      chip: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
      rail: 'bg-amber-500',
   },
   ready: {
      label: 'Ready to record',
      hint: () => 'Everything is in place. Record it in WAPRO.',
      dot: 'bg-blue-500',
      chip: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
      rail: 'bg-blue-500',
   },
   recording: {
      label: 'Recording…',
      hint: () => 'Saving the document in WAPRO.',
      dot: 'bg-blue-500 animate-pulse',
      chip: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
      rail: 'bg-blue-500 animate-pulse',
   },
   recorded: {
      label: 'Recorded',
      hint: () => 'Document saved in WAPRO.',
      dot: 'bg-green-500',
      chip: 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300',
      rail: 'bg-green-500',
   },
   cancelled: {
      label: 'Cancelled',
      hint: () => 'The buyer cancelled this order. Nothing to record.',
      dot: 'bg-muted-foreground',
      chip: 'bg-muted text-muted-foreground',
      rail: 'bg-muted-foreground/40',
   },
};

export function StatusChip({
   stage,
   className,
}: {
   stage: Stage;
   className?: string;
}) {
   const meta = stageMeta[stage];
   return (
      <span
         className={cn(
            'inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap',
            meta.chip,
            className,
         )}
      >
         <span className={cn('size-1.5 rounded-full', meta.dot)} />
         {meta.label}
      </span>
   );
}

/* ---------- Small atoms ---------- */

export function OrderLink({
   order,
   className,
   full,
}: {
   order: LabOrder;
   className?: string;
   full?: boolean;
}) {
   return (
      <a
         href={allegroOrderUrl(order.externalId)}
         target="_blank"
         rel="noopener noreferrer"
         title={order.externalId}
         className={cn(
            'group inline-flex items-center gap-1 font-medium hover:underline underline-offset-4',
            className,
         )}
      >
         <span>
            Order{' '}
            <span className="font-mono">
               #{full ? order.externalId : shortId(order.externalId)}
            </span>
         </span>
         <ArrowSquareOutIcon className="size-3.5 text-muted-foreground group-hover:text-foreground" />
      </a>
   );
}

export function PaymentLabel({
   order,
   className,
   iconOnly,
}: {
   order: LabOrder;
   className?: string;
   iconOnly?: boolean;
}) {
   const prepaid = order.payment === 'PREPAID';
   const Icon = prepaid ? CreditCardIcon : HandCoinsIcon;
   const label = prepaid ? 'Paid online' : 'Cash on delivery';
   return (
      <span
         title={label}
         className={cn(
            'inline-flex items-center gap-1.5 text-sm',
            prepaid
               ? 'text-muted-foreground'
               : 'text-amber-700 dark:text-amber-300',
            className,
         )}
      >
         <Icon className="size-4" />
         {iconOnly ? null : label}
      </span>
   );
}

export function DocumentLabel({
   order,
   className,
   iconOnly,
}: {
   order: LabOrder;
   className?: string;
   iconOnly?: boolean;
}) {
   const invoice = order.documentType === 'INVOICE';
   const Icon = invoice ? InvoiceIcon : ReceiptIcon;
   const label = invoice ? 'Invoice' : 'Receipt';
   return (
      <span
         title={label}
         className={cn(
            'inline-flex items-center gap-1.5 text-sm',
            invoice
               ? 'text-violet-700 dark:text-violet-300'
               : 'text-muted-foreground',
            className,
         )}
      >
         <Icon className="size-4" />
         {iconOnly ? null : label}
      </span>
   );
}

export function Thumb({
   position,
   className,
}: {
   position: LabPosition;
   className?: string;
}) {
   const Icon = position.kind === 'delivery' ? TruckIcon : PackageIcon;
   return (
      <span
         className={cn(
            'grid size-9 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground ring-1 ring-border',
            className,
         )}
      >
         <Icon className="size-4" />
      </span>
   );
}

/** Product title linking to Allegro, with the linked WAPRO products on hover. */
export function PositionTitle({
   position,
   className,
}: {
   position: LabPosition;
   className?: string;
}) {
   const title =
      position.kind === 'delivery' ? (
         <span className={className}>{position.title}</span>
      ) : (
         <a
            href={allegroOfferUrl(position.offerExternalId)}
            target="_blank"
            rel="noopener noreferrer"
            className={cn('hover:underline underline-offset-4', className)}
         >
            {position.title}
         </a>
      );

   if (!position.linkedProducts.length) {
      return title;
   }

   return (
      <Tooltip>
         <TooltipTrigger asChild>{title}</TooltipTrigger>
         <TooltipContent className="flex flex-col gap-1">
            <span className="font-medium">Records as</span>
            {position.linkedProducts.map((item) => (
               <span key={item.name}>
                  {item.quantity} × {item.name}
               </span>
            ))}
         </TooltipContent>
      </Tooltip>
   );
}

export function LinkedState({ position }: { position: LabPosition }) {
   if (position.kind === 'delivery') {
      return null;
   }
   const linked = !!position.linkedProducts.length;
   return (
      <span
         className={cn(
            'inline-flex items-center gap-1 text-xs',
            linked ? 'text-muted-foreground' : 'text-red-600 dark:text-red-400',
         )}
      >
         {linked ? (
            <LinkIcon className="size-3" />
         ) : (
            <WarningIcon className="size-3" />
         )}
         {linked
            ? `${position.linkedProducts.length} WAPRO ${position.linkedProducts.length === 1 ? 'product' : 'products'}`
            : 'Not linked'}
      </span>
   );
}

export function LinkOfferButton({
   lab,
   position,
   size = 'xs',
}: {
   lab: Lab;
   position: LabPosition;
   size?: 'xs' | 'sm';
}) {
   return (
      <Button
         size={size}
         variant="destructive"
         onClick={() => lab.linkOffer(position.id)}
      >
         <LinkIcon /> Link offer
      </Button>
   );
}

export function CopyValue({
   label,
   value,
   className,
}: {
   label: string;
   value: string;
   className?: string;
}) {
   const [copied, setCopied] = useState(false);
   return (
      <button
         type="button"
         title={`Copy ${label.toLowerCase()}`}
         onClick={() => {
            navigator.clipboard.writeText(value).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
         }}
         className={cn(
            'group inline-flex items-center gap-1.5 rounded-md text-sm hover:text-foreground cursor-pointer',
            className,
         )}
      >
         <span className="text-muted-foreground">{label}</span>
         <span className="font-mono font-medium tabular-nums">{value}</span>
         {copied ? (
            <CheckIcon className="size-3.5 text-green-600" />
         ) : (
            <CopyIcon className="size-3.5 text-muted-foreground opacity-0 group-hover:opacity-100" />
         )}
      </button>
   );
}

export function DocumentNumbers({
   order,
   className,
}: {
   order: LabOrder;
   className?: string;
}) {
   const values = [
      order.fiscalNumber
         ? (['Fiscal', String(order.fiscalNumber)] as const)
         : null,
      order.receiptNumber ? (['Receipt', order.receiptNumber] as const) : null,
      order.invoiceNumber ? (['Invoice', order.invoiceNumber] as const) : null,
   ].filter((v) => v !== null);

   if (!values.length) {
      return null;
   }

   return (
      <div
         className={cn(
            'flex flex-wrap items-center gap-x-4 gap-y-1',
            className,
         )}
      >
         {values.map(([label, value]) => (
            <CopyValue key={label} label={label} value={value} />
         ))}
      </div>
   );
}

export function OrderMenu({ lab }: { lab: Lab }) {
   const { order, stage } = lab;
   const locked = stage === 'recorded' || stage === 'cancelled';
   const invoice = order.documentType === 'INVOICE';
   return (
      <DropdownMenu>
         <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Order actions">
               <DotsThreeVerticalIcon weight="bold" />
            </Button>
         </DropdownMenuTrigger>
         <DropdownMenuContent align="end" className="min-w-44">
            <DropdownMenuGroup>
               <DropdownMenuLabel>Actions</DropdownMenuLabel>
               <DropdownMenuItem
                  disabled={locked}
                  onSelect={() =>
                     lab.setDocumentType(invoice ? 'RECEIPT' : 'INVOICE')
                  }
               >
                  {invoice ? <ReceiptIcon /> : <InvoiceIcon />}
                  {invoice ? 'Require receipt' : 'Require invoice'}
               </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
               variant="destructive"
               disabled={locked}
               onSelect={lab.cancel}
            >
               <ProhibitIcon /> Cancel order
            </DropdownMenuItem>
         </DropdownMenuContent>
      </DropdownMenu>
   );
}

/** Numeric for fiscal numbers, free text for invoice numbers. */
export function NumberInput({
   lab,
   className,
   autoFocus,
   onSaved,
}: {
   lab: Lab;
   className?: string;
   autoFocus?: boolean;
   onSaved?: () => void;
}) {
   const invoice = lab.order.documentType === 'INVOICE';
   const current = getDocumentNumber(lab.order);
   const [value, setValue] = useState(current ? String(current) : '');
   const disabled =
      lab.stage === 'recorded' ||
      lab.stage === 'recording' ||
      lab.stage === 'cancelled';

   return (
      <form
         className={cn('flex items-center gap-2', className)}
         onSubmit={(e) => {
            e.preventDefault();
            lab.setNumber(value.trim());
            onSaved?.();
         }}
      >
         <Input
            autoFocus={autoFocus}
            disabled={disabled}
            inputMode={invoice ? 'text' : 'numeric'}
            placeholder={invoice ? 'FV 123/12/2026' : 'Fiscal no.'}
            aria-label={invoice ? 'Invoice number' : 'Fiscal number'}
            value={value}
            onChange={(e) => {
               if (invoice || /^\d*$/.test(e.target.value)) {
                  setValue(e.target.value);
               }
            }}
            onBlur={() => {
               if (value.trim() !== (current ? String(current) : '')) {
                  lab.setNumber(value.trim());
               }
            }}
            className="h-9 w-36 font-mono tabular-nums"
         />
      </form>
   );
}

export function NumberPopoverButton({ lab }: { lab: Lab }) {
   const [open, setOpen] = useState(false);
   const invoice = lab.order.documentType === 'INVOICE';
   const current = getDocumentNumber(lab.order);
   const disabled =
      lab.stage === 'recorded' ||
      lab.stage === 'recording' ||
      lab.stage === 'cancelled';

   return (
      <Popover open={open} onOpenChange={setOpen}>
         <PopoverTrigger asChild>
            <Button
               variant={
                  current
                     ? 'outline'
                     : lab.stage === 'needs-number'
                       ? 'default'
                       : 'outline'
               }
               disabled={disabled}
            >
               {invoice ? <InvoiceIcon /> : <CashRegisterIcon />}
               {current ? (
                  <span className="font-mono tabular-nums">{current}</span>
               ) : invoice ? (
                  'Invoice no.'
               ) : (
                  'Fiscal no.'
               )}
            </Button>
         </PopoverTrigger>
         <PopoverContent align="end" className="w-64">
            <p className="mb-2 text-sm font-medium">
               {invoice ? 'Invoice number' : 'Fiscal number'}
            </p>
            <NumberInput
               lab={lab}
               autoFocus
               onSaved={() => setOpen(false)}
               className="[&_input]:w-full"
            />
            <p className="mt-2 text-xs text-muted-foreground">
               Press Enter to save.
            </p>
         </PopoverContent>
      </Popover>
   );
}

export function RecordButton({
   lab,
   className,
   size,
   shortcut,
}: {
   lab: Lab;
   className?: string;
   size?: 'default' | 'sm' | 'lg';
   /**
    * Keyboard shortcut badge. Its space is always kept so the label doesn't
    * jump when the shortcut moves to or from this button; it shows only when active.
    */
   shortcut?: { key: string; active: boolean };
}) {
   const { stage, order } = lab;
   const invoice = order.documentType === 'INVOICE';

   if (stage === 'cancelled') {
      return (
         <Button variant="ghost" size={size} disabled className={className}>
            <ProhibitIcon /> Cancelled
         </Button>
      );
   }
   if (stage === 'recording') {
      return (
         <Button variant="secondary" size={size} disabled className={className}>
            <SpinnerIcon className="animate-spin" /> Recording…
         </Button>
      );
   }
   if (stage === 'recorded') {
      return (
         <Button
            variant="outline"
            size={size}
            disabled
            className={cn(
               'text-green-700 dark:text-green-300 disabled:opacity-100',
               className,
            )}
         >
            <SealCheckIcon /> Recorded
         </Button>
      );
   }
   return (
      <Button
         size={size}
         disabled={stage !== 'ready'}
         onClick={lab.record}
         className={className}
         aria-keyshortcuts={shortcut?.active ? shortcut.key : undefined}
      >
         {invoice ? <InvoiceIcon /> : <ReceiptIcon />}
         {invoice ? 'Record invoice' : 'Record receipt'}
         {shortcut ? (
            <Kbd
               aria-hidden={!shortcut.active}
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

export function RecipientBlock({
   order,
   className,
}: {
   order: LabOrder;
   className?: string;
}) {
   return (
      <div className={cn('min-w-0', className)}>
         <p className="truncate text-sm font-medium">{recipientName(order)}</p>
         <p className="text-xs text-muted-foreground">
            Prepared {formatDate(order.preparedAt)}
         </p>
      </div>
   );
}

export function DeliveryBlock({
   order,
   className,
   withPackages = true,
}: {
   order: LabOrder;
   className?: string;
   withPackages?: boolean;
}) {
   const { address, pointName } = order.delivery;
   return (
      <div className={cn('min-w-0', className)}>
         <p className="truncate text-sm font-medium">
            {pointName ?? 'Courier delivery'}
            {withPackages ? (
               <span className="ml-2 font-normal text-muted-foreground">
                  · {order.packages}{' '}
                  {order.packages === 1 ? 'package' : 'packages'}
               </span>
            ) : null}
         </p>
         <p className="truncate text-xs text-muted-foreground">
            {address.street}, {address.postalCode} {address.city},{' '}
            {address.countryCode}
         </p>
      </div>
   );
}

/* ---------- Notes ---------- */

const noteKinds = {
   buyer: {
      label: 'Buyer',
      Icon: ChatCircleTextIcon,
      box: 'bg-amber-50 text-amber-950 dark:bg-amber-950/60 dark:text-amber-50',
      icon: 'text-amber-600 dark:text-amber-400',
   },
   seller: {
      label: 'Your note',
      Icon: NotePencilIcon,
      box: 'bg-sky-50 text-sky-950 dark:bg-sky-950/60 dark:text-sky-50',
      icon: 'text-sky-600 dark:text-sky-400',
   },
} as const;

type NoteKind = keyof typeof noteKinds;

const getNotes = (order: LabOrder) =>
   (
      [
         ['buyer', order.buyerNote],
         ['seller', order.sellerNote],
      ] as const
   ).filter((n): n is readonly [NoteKind, string] => !!n[1]?.trim());

function Note({ kind, text }: { kind: NoteKind; text: string }) {
   const { label, Icon, box, icon } = noteKinds[kind];
   const [expanded, setExpanded] = useState(false);
   const long = text.length > 140;

   return (
      <div
         className={cn('flex min-w-0 gap-2 rounded-lg px-3 py-2 text-sm', box)}
      >
         <Icon className={cn('mt-0.5 size-4 shrink-0', icon)} weight="fill" />
         <div className="min-w-0">
            <span className="mr-1.5 font-medium">{label}:</span>
            <span
               className={cn(
                  'whitespace-pre-line',
                  !expanded && long && 'line-clamp-2',
               )}
            >
               {text}
            </span>
            {long ? (
               <button
                  type="button"
                  onClick={() => setExpanded((e) => !e)}
                  className="mt-0.5 block cursor-pointer text-xs font-medium underline underline-offset-2 opacity-70 hover:opacity-100"
               >
                  {expanded ? 'Show less' : 'Show more'}
               </button>
            ) : null}
         </div>
      </div>
   );
}

/** Buyer's checkout message and the seller's own Allegro note; nothing when both are empty. */
export function OrderNotes({
   order,
   className,
   layout = 'stack',
}: {
   order: LabOrder;
   className?: string;
   layout?: 'stack' | 'row';
}) {
   const notes = getNotes(order);
   if (!notes.length) {
      return null;
   }
   return (
      <div
         className={cn(
            'grid gap-2',
            layout === 'row' && notes.length > 1 && 'md:grid-cols-2',
            className,
         )}
      >
         {notes.map(([kind, text]) => (
            <Note key={kind} kind={kind} text={text} />
         ))}
      </div>
   );
}

/** Icon-only version for dense layouts; the text shows on hover or focus. */
export function NotesIndicator({ order }: { order: LabOrder }) {
   const notes = getNotes(order);
   if (!notes.length) {
      return null;
   }
   return (
      <span className="flex items-center gap-1">
         {notes.map(([kind, text]) => {
            const { label, Icon, icon } = noteKinds[kind];
            return (
               <Tooltip key={kind}>
                  <TooltipTrigger asChild>
                     <button
                        type="button"
                        aria-label={`${label} note`}
                        className="grid size-6 cursor-default place-items-center rounded-md hover:bg-muted"
                     >
                        <Icon className={cn('size-4', icon)} weight="fill" />
                     </button>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs whitespace-pre-line">
                     <span className="font-medium">{label}:</span> {text}
                  </TooltipContent>
               </Tooltip>
            );
         })}
      </span>
   );
}
