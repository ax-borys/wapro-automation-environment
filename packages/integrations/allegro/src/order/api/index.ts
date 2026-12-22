import { isAllegroMocked } from '../../is-mocked';

export const fetchOrders = isAllegroMocked
   ? (await import('../../mock/allegro')).fetchOrders
   : (await import('./fetch-orders')).fetchOrders;

export const fetchShipments = isAllegroMocked
   ? (await import('../../mock/allegro')).fetchShipments
   : (await import('./fetch-shipments')).fetchShipments;
