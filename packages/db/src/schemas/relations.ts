import { defineRelations } from 'drizzle-orm';
import { channelsTable } from './channels';
import { addressesTable, contactsTable } from './contacts';
import { invoicesTable, receiptsTable } from './documents';
import {
   deliveryMethodsTable,
   fulfillmentsTable,
   pickupPointsTable,
} from './fulfillments';
import { importFailuresTable } from './import-failures';
import { itemsTable, offersTable } from './offers';
import { ordersTable } from './orders';
import { paymentsTable } from './payments';
import { positionsTable } from './positions';
import { productsTable } from './products';
import { refundsTable, returnsTable } from './refunds';
import {
   shipmentPositionsTable,
   shipmentsTable,
   trackingNumbersTable,
} from './shipments';
import { trackedOrdersTable } from './tracked-orders';

const tables = {
   addressesTable,
   channelsTable,
   contactsTable,
   deliveryMethodsTable,
   fulfillmentsTable,
   importFailuresTable,
   invoicesTable,
   itemsTable,
   offersTable,
   ordersTable,
   paymentsTable,
   pickupPointsTable,
   positionsTable,
   productsTable,
   receiptsTable,
   refundsTable,
   returnsTable,
   shipmentPositionsTable,
   shipmentsTable,
   trackedOrdersTable,
   trackingNumbersTable,
};

// `optional: false` marks links that are always there: their type isn't nullable.
export const relations = defineRelations(tables, (r) => ({
   ordersTable: {
      channel: r.one.channelsTable({
         from: r.ordersTable.channelId,
         to: r.channelsTable.id,
         optional: false,
      }),
      buyer: r.one.contactsTable({
         from: r.ordersTable.buyerId,
         to: r.contactsTable.id,
         optional: false,
      }),
      fulfillment: r.one.fulfillmentsTable({
         from: r.ordersTable.id,
         to: r.fulfillmentsTable.orderId,
      }),
      receipt: r.one.receiptsTable({
         from: r.ordersTable.id,
         to: r.receiptsTable.orderId,
      }),
      invoice: r.one.invoicesTable({
         from: r.ordersTable.id,
         to: r.invoicesTable.orderId,
      }),
      // Set when the order's last update failed.
      importFailure: r.one.importFailuresTable({
         from: [r.ordersTable.channelId, r.ordersTable.externalId],
         to: [
            r.importFailuresTable.channelId,
            r.importFailuresTable.externalId,
         ],
      }),
      // Set while the order is fetched again.
      trackedOrder: r.one.trackedOrdersTable({
         from: [r.ordersTable.channelId, r.ordersTable.externalId],
         to: [
            r.trackedOrdersTable.channelId,
            r.trackedOrdersTable.externalId,
         ],
      }),
      positions: r.many.positionsTable(),
      payments: r.many.paymentsTable(),
      shipments: r.many.shipmentsTable(),
      refunds: r.many.refundsTable(),
   },
   positionsTable: {
      order: r.one.ordersTable({
         from: r.positionsTable.orderId,
         to: r.ordersTable.id,
         optional: false,
      }),
      // Only for PRODUCT.
      offer: r.one.offersTable({
         from: r.positionsTable.offerId,
         to: r.offersTable.id,
      }),
      // Only for DELIVERY.
      deliveryMethod: r.one.deliveryMethodsTable({
         from: r.positionsTable.deliveryMethodId,
         to: r.deliveryMethodsTable.id,
      }),
      refunds: r.many.refundsTable(),
      returns: r.many.returnsTable(),
   },
   shipmentsTable: {
      order: r.one.ordersTable({
         from: r.shipmentsTable.orderId,
         to: r.ordersTable.id,
         optional: false,
      }),
      positions: r.many.positionsTable({
         from: r.shipmentsTable.id.through(r.shipmentPositionsTable.shipmentId),
         to: r.positionsTable.id.through(r.shipmentPositionsTable.positionId),
      }),
      trackingNumbers: r.many.trackingNumbersTable(),
   },
   trackingNumbersTable: {
      shipment: r.one.shipmentsTable({
         from: r.trackingNumbersTable.shipmentId,
         to: r.shipmentsTable.id,
         optional: false,
      }),
   },
   refundsTable: {
      order: r.one.ordersTable({
         from: r.refundsTable.orderId,
         to: r.ordersTable.id,
         optional: false,
      }),
      // null = compensation.
      position: r.one.positionsTable({
         from: r.refundsTable.positionId,
         to: r.positionsTable.id,
      }),
   },
   returnsTable: {
      position: r.one.positionsTable({
         from: r.returnsTable.positionId,
         to: r.positionsTable.id,
         optional: false,
      }),
      refund: r.one.refundsTable({
         from: r.returnsTable.refundId,
         to: r.refundsTable.id,
      }),
   },
   trackedOrdersTable: {
      channel: r.one.channelsTable({
         from: r.trackedOrdersTable.channelId,
         to: r.channelsTable.id,
         optional: false,
      }),
      order: r.one.ordersTable({
         from: r.trackedOrdersTable.orderId,
         to: r.ordersTable.id,
      }),
   },
   paymentsTable: {
      order: r.one.ordersTable({
         from: r.paymentsTable.orderId,
         to: r.ordersTable.id,
         optional: false,
      }),
   },
   fulfillmentsTable: {
      order: r.one.ordersTable({
         from: r.fulfillmentsTable.orderId,
         to: r.ordersTable.id,
         optional: false,
      }),
      recipient: r.one.contactsTable({
         from: r.fulfillmentsTable.recipientId,
         to: r.contactsTable.id,
         optional: false,
      }),
      deliveryMethod: r.one.deliveryMethodsTable({
         from: r.fulfillmentsTable.deliveryMethodId,
         to: r.deliveryMethodsTable.id,
         optional: false,
      }),
      pickupPoint: r.one.pickupPointsTable({
         from: r.fulfillmentsTable.pickupPointId,
         to: r.pickupPointsTable.id,
      }),
   },
   contactsTable: {
      address: r.one.addressesTable({
         from: r.contactsTable.addressId,
         to: r.addressesTable.id,
      }),
   },
   pickupPointsTable: {
      address: r.one.addressesTable({
         from: r.pickupPointsTable.addressId,
         to: r.addressesTable.id,
         optional: false,
      }),
   },
   deliveryMethodsTable: {
      channel: r.one.channelsTable({
         from: r.deliveryMethodsTable.channelId,
         to: r.channelsTable.id,
         optional: false,
      }),
      product: r.one.productsTable({
         from: r.deliveryMethodsTable.productId,
         to: r.productsTable.id,
      }),
   },
   importFailuresTable: {
      channel: r.one.channelsTable({
         from: r.importFailuresTable.channelId,
         to: r.channelsTable.id,
         optional: false,
      }),
   },
   receiptsTable: {
      order: r.one.ordersTable({
         from: r.receiptsTable.orderId,
         to: r.ordersTable.id,
         optional: false,
      }),
   },
   invoicesTable: {
      order: r.one.ordersTable({
         from: r.invoicesTable.orderId,
         to: r.ordersTable.id,
         optional: false,
      }),
   },
   offersTable: {
      channel: r.one.channelsTable({
         from: r.offersTable.channelId,
         to: r.channelsTable.id,
         optional: false,
      }),
      items: r.many.itemsTable(),
   },
   itemsTable: {
      offer: r.one.offersTable({
         from: r.itemsTable.offerId,
         to: r.offersTable.id,
         optional: false,
      }),
      product: r.one.productsTable({
         from: r.itemsTable.productId,
         to: r.productsTable.id,
         optional: false,
      }),
   },
}));
