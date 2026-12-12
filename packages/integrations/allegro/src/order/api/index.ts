// Only 'true' turns it on: Boolean('false') would be true as well.
const mockingServiceMode = process.env.ALLEGRO_MOCKING_SERVICE_MODE === 'true';

export const fetchOrders = mockingServiceMode
   ? (await import('./fetch-orders.mock')).fetchOrders
   : (await import('./fetch-orders')).fetchOrders;
