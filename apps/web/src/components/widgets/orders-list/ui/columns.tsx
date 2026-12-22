import type { DataTableFeatures } from '@/components/ui/data-table/data-table-features';
import type { OrderModel } from '@/entities/order';
import { formatFullname } from '@/entities/order';
import { createColumnHelper } from '@tanstack/react-table';

const columnHelper = createColumnHelper<DataTableFeatures, OrderModel>();

/** One column: everything the search looks through. */
export const columns = columnHelper.columns([
   columnHelper.accessor(
      ({ original }) => {
         const { fulfillment, buyer, externalId, shipments } = original;
         const pickupPoint = fulfillment?.pickupPoint;
         const address =
            pickupPoint?.address ?? fulfillment?.recipient.address;

         return [
            formatFullname(fulfillment?.recipient ?? buyer),
            formatFullname(buyer),
            pickupPoint?.name,
            pickupPoint?.externalId,
            address?.city,
            address?.street,
            address?.postalCode,
            externalId,
            ...shipments.flatMap((s) => s.trackingNumbers.map((n) => n.number)),
         ]
            .filter(Boolean)
            .join(' ');
      },
      { id: 'order' },
   ),
]);
