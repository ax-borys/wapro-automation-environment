// Only 'true' turns it on: Boolean('false') would be true as well.
const mockingServiceMode = process.env.ALLEGRO_MOCKING_SERVICE_MODE === 'true';

export const fetchOrders = mockingServiceMode
   ? (await import('../../mock/allegro')).fetchOrders
   : (await import('./fetch-orders')).fetchOrders;

export const fetchShipments = mockingServiceMode
   ? (await import('../../mock/allegro')).fetchShipments
   : (await import('./fetch-shipments')).fetchShipments;
