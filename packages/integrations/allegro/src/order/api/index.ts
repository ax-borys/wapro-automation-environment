import { isAllegroMocked } from '../../is-mocked';

export const fetchOrders = isAllegroMocked
   ? (await import('../../mock/allegro')).fetchOrders
   : (await import('./fetch-orders')).fetchOrders;

export const fetchShipments = isAllegroMocked
   ? (await import('../../mock/allegro')).fetchShipments
   : (await import('./fetch-shipments')).fetchShipments;

export const setFulfillment = isAllegroMocked
   ? (await import('../../mock/allegro')).setFulfillment
   : (await import('./set-fulfillment')).setFulfillment;

export const fetchFulfillmentStatus = isAllegroMocked
   ? (await import('../../mock/allegro')).fetchFulfillmentStatus
   : (await import('./fetch-fulfillment-status')).fetchFulfillmentStatus;
