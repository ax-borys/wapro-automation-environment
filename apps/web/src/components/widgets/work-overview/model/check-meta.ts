import type { Icon } from '@phosphor-icons/react';
import {
   ArchiveIcon,
   CloudWarningIcon,
   HandCoinsIcon,
   HourglassLowIcon,
   InvoiceIcon,
   LinkBreakIcon,
   PackageIcon,
   ReceiptIcon,
   WarningCircleIcon,
} from '@phosphor-icons/react';
import type { Tone } from '@/components/ui/tones';
import type { CheckId } from './checks';

type CheckMeta = {
   /** While everything is fine. */
   fineName: string;
   name: string;
   /** Read on after the count: "1 refund to confirm". */
   one: string;
   many: string;
   /** danger = broken, warning = something is missing, info = usual work. */
   tone: Extract<Tone, 'danger' | 'warning' | 'info'>;
   icon: Icon;
   /** Where it's solved, and what staff do there. */
   href: string;
   action: string;
};

const offers = { href: '/integrations/allegro/offers', action: 'See offers' };

export const checkMeta: Record<CheckId, CheckMeta> = {
   sync: {
      fineName: 'Syncing',
      name: 'Not syncing',
      one: 'shop stopped syncing',
      many: 'shops stopped syncing',
      tone: 'danger',
      icon: CloudWarningIcon,
      href: '/integrations/allegro/configuration',
      action: 'Check the account',
   },
   failure: {
      fineName: 'Orders saved',
      name: 'Not saved',
      one: 'order couldn’t be saved',
      many: 'orders couldn’t be saved',
      tone: 'danger',
      icon: WarningCircleIcon,
      href: '/orders/attention',
      action: 'Check unsaved orders',
   },
   unlinked: {
      fineName: 'Products linked',
      name: 'Not linked',
      one: 'order missing a product link',
      many: 'orders missing a product link',
      tone: 'warning',
      icon: LinkBreakIcon,
      href: offers.href,
      action: 'Link products',
   },
   'sold-out': {
      fineName: 'In stock',
      name: 'Out of stock',
      one: 'best seller out of stock',
      many: 'best sellers out of stock',
      tone: 'warning',
      icon: ArchiveIcon,
      ...offers,
   },
   'running-out': {
      fineName: 'Enough stock',
      name: 'Running out',
      one: 'best seller running out',
      many: 'best sellers running out',
      tone: 'warning',
      icon: HourglassLowIcon,
      ...offers,
   },
   refund: {
      fineName: 'Refunds',
      name: 'Refunds',
      one: 'refund to confirm',
      many: 'refunds to confirm',
      tone: 'info',
      icon: HandCoinsIcon,
      href: '/orders/attention',
      action: 'Confirm refunds',
   },
   receipt: {
      fineName: 'Receipts',
      name: 'Receipts',
      one: 'receipt to record',
      many: 'receipts to record',
      tone: 'info',
      icon: ReceiptIcon,
      href: '/orders/pending',
      action: 'Record receipts',
   },
   invoice: {
      fineName: 'Invoices',
      name: 'Invoices',
      one: 'invoice to enter',
      many: 'invoices to enter',
      tone: 'info',
      icon: InvoiceIcon,
      href: '/orders/pending',
      action: 'Enter invoices',
   },
   send: {
      fineName: 'Parcels',
      name: 'To send',
      one: 'order to send',
      many: 'orders to send',
      tone: 'info',
      icon: PackageIcon,
      href: '/orders/pending',
      action: 'See orders to send',
   },
};
