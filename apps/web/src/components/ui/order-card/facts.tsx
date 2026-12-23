import {
   CreditCardIcon,
   HandCoinsIcon,
   InvoiceIcon,
   ReceiptIcon,
   TruckIcon,
} from '@phosphor-icons/react';
import type { FullOrder } from '@wae/contract';
import type { OrderModel } from '@/entities/order';
import { cn } from '@/lib/utils';
import { Marker, MarkerContent, MarkerIcon } from '../marker';

function DocumentType({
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

function Payment({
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
   PARTIALLY_SHIPPED: 'Partly shipped',
   SHIPPED: 'Shipped',
   PARTIALLY_RETURNED: 'Partly returned',
   RETURNED: 'Returned',
   DELIVERED: 'Delivered by hand',
   CANCELLED: 'Nothing to ship',
};

export const shippingLabel = (status: ShippingStatus) => shippingLabels[status];

function Shipping({ status }: { status: ShippingStatus }) {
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

/** Its document, payment and shipping, one line each. */
export function OrderCardFacts({ order }: { order: OrderModel['original'] }) {
   return (
      <div className="flex flex-col gap-1.5">
         <DocumentType type={order.requiredDocumentType} />
         <Payment type={order.paymentType} />
         {order.fulfillment ? (
            <Shipping status={order.fulfillment.status} />
         ) : null}
      </div>
   );
}
